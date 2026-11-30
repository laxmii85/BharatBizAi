from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Party, Transaction, User
from app.security import business_id, current_user
from app.services.business_tools import _compute_party_balances

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _resolve_dates(range_name: str, start_date: Optional[str], end_date: Optional[str]) -> tuple[date, date]:
    today = date.today()
    r = (range_name or "month").lower().strip()
    if r == "today":
        return today, today
    if r == "week":
        return today - timedelta(days=6), today
    if r == "custom" and start_date and end_date:
        try:
            return date.fromisoformat(start_date), date.fromisoformat(end_date)
        except ValueError:
            pass
    if r == "all":
        return date(2000, 1, 1), today
    return today - timedelta(days=29), today


@router.get("/summary")
def summary(
    range: str = Query("month"),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    bid = business_id(u, db)
    start_d, end_d = _resolve_dates(range, start_date, end_date)

    all_txs = (
        db.query(Transaction)
        .filter(Transaction.business_id == bid)
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .all()
    )
    ts = [t for t in all_txs if start_d <= t.transaction_date <= end_d]

    sales = sum((Decimal(str(t.amount)) for t in ts if t.transaction_type in ("cash_sale", "credit_sale")), Decimal("0"))
    expenses = sum((Decimal(str(t.amount)) for t in ts if t.transaction_type == "expense"), Decimal("0"))
    purchases = sum((Decimal(str(t.amount)) for t in ts if t.transaction_type in ("cash_purchase", "credit_purchase")), Decimal("0"))

    cust_balances = _compute_party_balances(db, bid, "customer")
    supp_balances = _compute_party_balances(db, bid, "supplier")
    total_receivable = sum((b["receivable"] for b in cust_balances), Decimal("0"))
    total_payable = sum((b["payable"] for b in supp_balances), Decimal("0"))

    # Group chart series by date label (up to 7 buckets)
    buckets: dict[str, dict[str, float]] = {}
    for t in reversed(ts):
        lbl = t.transaction_date.strftime("%d %b")
        if lbl not in buckets:
            buckets[lbl] = {"sales": 0.0, "expenses": 0.0}
        if t.transaction_type in ("cash_sale", "credit_sale"):
            buckets[lbl]["sales"] += float(t.amount)
        elif t.transaction_type == "expense":
            buckets[lbl]["expenses"] += float(t.amount)

    bucket_items = list(buckets.items())[-7:]
    sales_series = [{"label": lbl, "amount": vals["sales"]} for lbl, vals in bucket_items]
    expenses_series = [{"label": lbl, "amount": vals["expenses"]} for lbl, vals in bucket_items]
    comparison_series = [
        {"label": lbl, "sales": vals["sales"], "expenses": vals["expenses"]}
        for lbl, vals in bucket_items
    ]

    party_map = {p.id: p.name for p in db.query(Party).filter(Party.business_id == bid).all()}
    recent_transactions = [
        {
            "id": t.id,
            "date": t.transaction_date.isoformat(),
            "transaction_type": t.transaction_type,
            "party": party_map.get(t.party_id, "Walk-in Customer"),
            "description": t.description,
            "amount": float(t.amount),
            "payment_mode": "credit" if "credit" in t.transaction_type else "cash",
            "status": "pending" if "credit" in t.transaction_type else "completed",
        }
        for t in ts[:5]
    ]

    return {
        "kpis": {
            "total_sales": float(sales),
            "total_expenses": float(expenses),
            "customer_receivable": float(total_receivable),
            "supplier_payable": float(total_payable),
        },
        "sales_series": sales_series,
        "expenses_series": expenses_series,
        "comparison_series": comparison_series,
        "recent_transactions": recent_transactions,
        "total_sales": str(sales),
        "total_purchases": str(purchases),
        "total_expenses": str(expenses),
        "transaction_count": len(ts),
        "party_count": len(party_map),
        "margin_proxy": str(sales - purchases - expenses),
        "note": "Not audited accounting profit.",
    }
