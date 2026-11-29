"""
Deterministic Business Tool Layer for BharatBiz AI Digital Business Manager.

All financial math uses Decimal (never floating-point). Every query is strictly
scoped to the authenticated user's `business_id`. Financial write tools only
create pending drafts for explicit user confirmation.
"""
from __future__ import annotations

import json
import logging
from datetime import date, datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import (
    Business,
    Invoice,
    InvoiceItem,
    Party,
    Payment,
    Product,
    StockMovement,
    Transaction,
    VoiceDraft,
)

logger = logging.getLogger(__name__)

TWO_PLACES = Decimal("0.01")


def _dec(val: Any) -> Decimal:
    try:
        return Decimal(str(val or 0)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    except Exception:
        return Decimal("0.00")


def _fmt_inr(val: Decimal) -> str:
    return f"₹{val:,.2f}"


def _period_bounds(period: Optional[str]) -> tuple[date, date, str]:
    today = date.today()
    p = (period or "month").lower().strip()
    if p in ("today", "day", "daily"):
        return today, today, "Today"
    if p in ("week", "weekly", "7d"):
        return today - timedelta(days=6), today, "Last 7 Days"
    if p in ("last_month", "prev_month", "previous_month"):
        first_this = today.replace(day=1)
        last_prev = first_this - timedelta(days=1)
        return last_prev.replace(day=1), last_prev, last_prev.strftime("%B %Y")
    if p in ("all", "all_time"):
        return date(2000, 1, 1), today, "All Time"
    return today.replace(day=1), today, today.strftime("%B %Y")


def _guest_notice(topic: str) -> dict:
    return {
        "tool": topic,
        "status": "guest_restricted",
        "requires_registration": True,
        "summary": (
            "Private business records (sales, khata balances, expenses, inventory, and invoices) "
            "are only available for registered accounts. Please sign in with your mobile number."
        ),
        "kpis": [],
        "evidence": [],
        "action_route": "/login",
        "action_label": "Sign in / Register",
    }


# ---------------------------------------------------------------------------
# 1. Business Data Analysis (Sales, Expenses, Profit)
# ---------------------------------------------------------------------------

def get_sales_summary(db: Session, bid: int, period: str = "month") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_sales_summary")

    start_d, end_d, label = _period_bounds(period)
    txs = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.transaction_date >= start_d,
            Transaction.transaction_date <= end_d,
        )
        .all()
    )
    cash_sales = sum((_dec(t.amount) for t in txs if t.transaction_type == "cash_sale"), Decimal("0.00"))
    credit_sales = sum((_dec(t.amount) for t in txs if t.transaction_type == "credit_sale"), Decimal("0.00"))
    sales_returns = sum((_dec(t.amount) for t in txs if t.transaction_type == "sales_return"), Decimal("0.00"))
    total_sales = cash_sales + credit_sales - sales_returns

    purchases = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_purchase", "credit_purchase")),
        Decimal("0.00"),
    )

    return {
        "tool": "get_sales_summary",
        "status": "ok" if txs else "no_data",
        "period": label,
        "cash_sales": str(cash_sales),
        "credit_sales": str(credit_sales),
        "sales_returns": str(sales_returns),
        "total_sales": str(total_sales),
        "total_purchases": str(purchases),
        "transaction_count": len(txs),
        "kpis": [
            {"label": f"Total Sales ({label})", "value": _fmt_inr(total_sales)},
            {"label": "Cash Sales", "value": _fmt_inr(cash_sales)},
            {"label": "Credit Sales", "value": _fmt_inr(credit_sales)},
        ],
        "evidence": [
            {"label": "Period", "detail": f"{start_d.isoformat()} to {end_d.isoformat()}"},
            {"label": "Transactions", "detail": str(len(txs))},
        ],
        "action_route": "/app/dashboard",
        "action_label": "Open Dashboard",
        "note": "Credit sales are revenue billed on credit and not yet cash received.",
    }


def get_expense_summary(db: Session, bid: int, period: str = "month") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_expense_summary")

    start_d, end_d, label = _period_bounds(period)
    txs = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.transaction_type == "expense",
            Transaction.transaction_date >= start_d,
            Transaction.transaction_date <= end_d,
        )
        .order_by(Transaction.transaction_date.desc())
        .all()
    )
    total_expenses = sum((_dec(t.amount) for t in txs), Decimal("0.00"))
    rows = [
        [t.transaction_date.isoformat(), t.description or "Expense", _fmt_inr(_dec(t.amount))]
        for t in txs[:8]
    ]

    return {
        "tool": "get_expense_summary",
        "status": "ok" if txs else "no_data",
        "period": label,
        "total_expenses": str(total_expenses),
        "expense_count": len(txs),
        "kpis": [
            {"label": f"Total Expenses ({label})", "value": _fmt_inr(total_expenses)},
            {"label": "Expense Entries", "value": str(len(txs))},
        ],
        "table": {"columns": ["Date", "Description", "Amount"], "rows": rows} if rows else None,
        "evidence": [{"label": "Period", "detail": f"{start_d.isoformat()} to {end_d.isoformat()}"}],
        "action_route": "/app/transactions",
        "action_label": "View Transactions",
    }


def get_profit_summary(db: Session, bid: int, period: str = "month") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_profit_summary")

    start_d, end_d, label = _period_bounds(period)
    txs = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.transaction_date >= start_d,
            Transaction.transaction_date <= end_d,
        )
        .all()
    )
    sales = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_sale", "credit_sale")),
        Decimal("0.00"),
    ) - sum((_dec(t.amount) for t in txs if t.transaction_type == "sales_return"), Decimal("0.00"))
    purchases = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_purchase", "credit_purchase")),
        Decimal("0.00"),
    ) - sum((_dec(t.amount) for t in txs if t.transaction_type == "purchase_return"), Decimal("0.00"))
    expenses = sum((_dec(t.amount) for t in txs if t.transaction_type == "expense"), Decimal("0.00"))
    cash_sales = sum((_dec(t.amount) for t in txs if t.transaction_type == "cash_sale"), Decimal("0.00"))
    net_proxy = sales - purchases - expenses

    return {
        "tool": "get_profit_summary",
        "status": "ok" if txs else "no_data",
        "period": label,
        "revenue_sales": str(sales),
        "cash_sales_received": str(cash_sales),
        "purchases": str(purchases),
        "expenses": str(expenses),
        "operating_margin_proxy": str(net_proxy),
        "kpis": [
            {"label": f"Revenue / Sales ({label})", "value": _fmt_inr(sales)},
            {"label": "Purchases + Expenses", "value": _fmt_inr(purchases + expenses)},
            {"label": "Estimated Margin", "value": _fmt_inr(net_proxy)},
        ],
        "evidence": [
            {"label": "Note", "detail": "Estimated operating margin = Sales - Purchases - Expenses (not audited net profit; excludes opening/closing stock valuation)."},
        ],
        "action_route": "/app/dashboard",
        "action_label": "Open Dashboard",
    }


# ---------------------------------------------------------------------------
# 2. Digital Khata & Party Balances (Customers & Suppliers)
# ---------------------------------------------------------------------------

def _compute_party_balances(db: Session, bid: int, party_type: Optional[str] = None) -> list[dict]:
    q = db.query(Party).filter(Party.business_id == bid)
    if party_type:
        q = q.filter(Party.party_type.in_([party_type, "both"]))
    parties = q.all()
    if not parties:
        return []

    txs = db.query(Transaction).filter(Transaction.business_id == bid).all()
    payments = db.query(Payment).filter(Payment.business_id == bid).all()

    paid_by_tx: dict[int, Decimal] = {}
    for p in payments:
        paid_by_tx[p.transaction_id] = paid_by_tx.get(p.transaction_id, Decimal("0.00")) + _dec(p.amount)

    results = []
    for party in parties:
        p_txs = [t for t in txs if t.party_id == party.id]
        credit_given = Decimal("0.00")
        payments_received = Decimal("0.00")
        credit_taken = Decimal("0.00")
        payments_made = Decimal("0.00")
        last_date: Optional[date] = None

        for t in p_txs:
            amt = _dec(t.amount)
            if not last_date or (t.transaction_date and t.transaction_date > last_date):
                last_date = t.transaction_date
            if t.transaction_type == "credit_sale":
                credit_given += amt
                payments_received += paid_by_tx.get(t.id, Decimal("0.00"))
            elif t.transaction_type == "customer_payment":
                payments_received += amt
            elif t.transaction_type == "credit_purchase":
                credit_taken += amt
                payments_made += paid_by_tx.get(t.id, Decimal("0.00"))
            elif t.transaction_type == "supplier_payment":
                payments_made += amt

        receivable = max(Decimal("0.00"), credit_given - payments_received)
        payable = max(Decimal("0.00"), credit_taken - payments_made)
        results.append({
            "party_id": party.id,
            "name": party.name,
            "phone": party.phone,
            "party_type": party.party_type,
            "receivable": receivable,
            "payable": payable,
            "last_transaction_date": last_date.isoformat() if last_date else None,
            "transaction_count": len(p_txs),
        })
    return results


def get_customer_balance(db: Session, bid: int, party_name: Optional[str] = None) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_customer_balance")

    balances = _compute_party_balances(db, bid, "customer")
    if party_name:
        needle = party_name.strip().casefold()
        matched = [b for b in balances if needle in b["name"].casefold()]
        if not matched:
            return {
                "tool": "get_customer_balance",
                "status": "not_found",
                "message": f"No customer matching '{party_name}' was found in your records.",
                "kpis": [],
                "action_route": "/app/customers",
                "action_label": "Open Customers",
            }
        b = matched[0]
        return {
            "tool": "get_customer_balance",
            "status": "ok",
            "party_id": b["party_id"],
            "party_name": b["name"],
            "receivable": str(b["receivable"]),
            "last_transaction_date": b["last_transaction_date"],
            "kpis": [
                {"label": f"{b['name']} Pending Receivable", "value": _fmt_inr(b["receivable"])},
                {"label": "Entries", "value": str(b["transaction_count"])},
            ],
            "action_route": f"/app/customers/{b['party_id']}",
            "action_label": f"Open {b['name']} Ledger",
        }

    total_rec = sum((b["receivable"] for b in balances), Decimal("0.00"))
    outstanding = sorted([b for b in balances if b["receivable"] > 0], key=lambda x: x["receivable"], reverse=True)
    rows = [[b["name"], _fmt_inr(b["receivable"]), b["last_transaction_date"] or "-"] for b in outstanding[:10]]
    return {
        "tool": "get_customer_balance",
        "status": "ok" if balances else "no_data",
        "total_receivables": str(total_rec),
        "customer_count": len(balances),
        "outstanding_count": len(outstanding),
        "kpis": [
            {"label": "Total Customer Receivables", "value": _fmt_inr(total_rec)},
            {"label": "Customers with Pending Balance", "value": str(len(outstanding))},
        ],
        "table": {"columns": ["Customer", "Pending Balance", "Last Activity"], "rows": rows} if rows else None,
        "action_route": "/app/khata",
        "action_label": "Open Digital Khata",
    }


def get_supplier_balance(db: Session, bid: int, party_name: Optional[str] = None) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_supplier_balance")

    balances = _compute_party_balances(db, bid, "supplier")
    if party_name:
        needle = party_name.strip().casefold()
        matched = [b for b in balances if needle in b["name"].casefold()]
        if not matched:
            return {
                "tool": "get_supplier_balance",
                "status": "not_found",
                "message": f"No supplier matching '{party_name}' was found in your records.",
                "kpis": [],
                "action_route": "/app/suppliers",
                "action_label": "Open Suppliers",
            }
        b = matched[0]
        return {
            "tool": "get_supplier_balance",
            "status": "ok",
            "party_id": b["party_id"],
            "party_name": b["name"],
            "payable": str(b["payable"]),
            "kpis": [{"label": f"{b['name']} Payable", "value": _fmt_inr(b["payable"])}],
            "action_route": f"/app/suppliers/{b['party_id']}",
            "action_label": f"Open {b['name']} Ledger",
        }

    total_pay = sum((b["payable"] for b in balances), Decimal("0.00"))
    outstanding = sorted([b for b in balances if b["payable"] > 0], key=lambda x: x["payable"], reverse=True)
    rows = [[b["name"], _fmt_inr(b["payable"]), b["last_transaction_date"] or "-"] for b in outstanding[:10]]
    return {
        "tool": "get_supplier_balance",
        "status": "ok" if balances else "no_data",
        "total_payables": str(total_pay),
        "outstanding_count": len(outstanding),
        "kpis": [
            {"label": "Total Supplier Payables", "value": _fmt_inr(total_pay)},
            {"label": "Suppliers Pending", "value": str(len(outstanding))},
        ],
        "table": {"columns": ["Supplier", "Payable", "Last Activity"], "rows": rows} if rows else None,
        "action_route": "/app/suppliers",
        "action_label": "Open Suppliers",
    }


def create_transaction_draft_tool(
    db: Session,
    bid: int,
    transaction_type: str,
    amount: Any,
    party_name: Optional[str] = None,
    description: str = "",
    payment_mode: str = "cash",
) -> dict:
    """Create a pending VoiceDraft for explicit user confirmation. Never posts directly."""
    if not bid or bid <= 0:
        return _guest_notice("create_transaction_draft")

    amt = _dec(amount)
    if amt <= 0:
        return {
            "tool": "create_transaction_draft",
            "status": "needs_clarification",
            "missing_fields": ["amount"],
            "message": "Please specify a valid positive amount for this transaction.",
        }

    resolved_party = None
    if party_name:
        needle = party_name.strip().casefold()
        parties = db.query(Party).filter(Party.business_id == bid).all()
        for p in parties:
            if needle in p.name.casefold():
                resolved_party = p
                break

    payload = {
        "intent": "record_transaction",
        "transaction_type": transaction_type,
        "party_name": resolved_party.name if resolved_party else party_name,
        "party_id": resolved_party.id if resolved_party else None,
        "amount": str(amt),
        "description": description or f"{transaction_type} of {_fmt_inr(amt)}",
        "payment_mode": payment_mode or ("credit" if "credit" in transaction_type else "cash"),
        "transaction_date": date.today().isoformat(),
    }

    draft = VoiceDraft(
        business_id=bid,
        transcript=description or f"{transaction_type} {amt}",
        payload=json.dumps(payload, ensure_ascii=False),
        status="pending",
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)

    missing = []
    if transaction_type in ("credit_sale", "customer_payment", "credit_purchase", "supplier_payment") and not payload["party_name"]:
        missing.append("party_name")

    return {
        "tool": "create_transaction_draft",
        "status": "needs_clarification" if missing else "pending_confirmation",
        "draft": {
            "draft_id": draft.id,
            "status": "needs_clarification" if missing else "pending_confirmation",
            "missing_fields": missing,
            **payload,
        },
    }


# ---------------------------------------------------------------------------
# 3. Inventory Management
# ---------------------------------------------------------------------------

def get_inventory_summary(db: Session, bid: int, product_name: Optional[str] = None) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_inventory_summary")

    q = db.query(Product).filter(Product.business_id == bid)
    if product_name:
        products = [p for p in q.all() if product_name.strip().casefold() in p.name.casefold()]
    else:
        products = q.order_by(Product.name.asc()).all()

    if not products:
        return {
            "tool": "get_inventory_summary",
            "status": "no_data",
            "message": "No matching products found in your Inventory.",
            "kpis": [],
            "action_route": "/app/products",
            "action_label": "Open Inventory",
        }

    total_value = Decimal("0.00")
    has_cost = True
    low_stock = []
    out_of_stock = []
    rows = []

    for p in products:
        qty = _dec(p.stock_qty)
        thresh = _dec(p.low_stock_threshold)
        if p.cost_price is not None:
            total_value += qty * _dec(p.cost_price)
        else:
            has_cost = False
        if qty <= 0:
            out_of_stock.append(p.name)
        elif qty <= thresh:
            low_stock.append(p.name)
        rows.append([p.name, f"{qty} {p.unit}", _fmt_inr(_dec(p.selling_price)), "Low" if qty <= thresh else "OK"])

    return {
        "tool": "get_inventory_summary",
        "status": "ok",
        "product_count": len(products),
        "low_stock_count": len(low_stock),
        "out_of_stock_count": len(out_of_stock),
        "inventory_cost_value": str(total_value.quantize(TWO_PLACES)) if has_cost else None,
        "kpis": [
            {"label": "Total Products", "value": str(len(products))},
            {"label": "Low Stock Items", "value": str(len(low_stock) + len(out_of_stock))},
            {
                "label": "Inventory Cost Value",
                "value": _fmt_inr(total_value.quantize(TWO_PLACES)) if has_cost else "Cost price missing on some items",
            },
        ],
        "table": {"columns": ["Product", "Stock", "Selling Price", "Status"], "rows": rows[:10]},
        "action_route": "/app/products",
        "action_label": "Open Products / Inventory",
    }


def get_low_stock_products(db: Session, bid: int) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_low_stock_products")

    products = db.query(Product).filter(Product.business_id == bid).all()
    alerts = [p for p in products if _dec(p.stock_qty) <= _dec(p.low_stock_threshold)]
    rows = [
        [p.name, f"{_dec(p.stock_qty)} {p.unit}", f"{_dec(p.low_stock_threshold)} {p.unit}", "Out of Stock" if _dec(p.stock_qty) <= 0 else "Low Stock"]
        for p in alerts[:10]
    ]
    return {
        "tool": "get_low_stock_products",
        "status": "ok" if products else "no_data",
        "low_stock_count": len(alerts),
        "kpis": [
            {"label": "Low / Out-of-Stock Products", "value": str(len(alerts))},
            {"label": "Total Products Tracked", "value": str(len(products))},
        ],
        "table": {"columns": ["Product", "Current Stock", "Reorder Level", "Status"], "rows": rows} if rows else None,
        "action_route": "/app/products",
        "action_label": "Manage Inventory",
    }


def get_product_performance(db: Session, bid: int) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_product_performance")

    since = datetime.utcnow() - timedelta(days=30)
    products = db.query(Product).filter(Product.business_id == bid).all()
    if not products:
        return {
            "tool": "get_product_performance",
            "status": "no_data",
            "message": "No products recorded yet in Inventory.",
            "kpis": [],
            "action_route": "/app/products",
            "action_label": "Add Products",
        }

    movements = (
        db.query(StockMovement)
        .filter(
            StockMovement.business_id == bid,
            StockMovement.movement_type == "out",
            StockMovement.created_at >= since,
        )
        .all()
    )
    sold_by_pid: dict[int, Decimal] = {}
    for m in movements:
        sold_by_pid[m.product_id] = sold_by_pid.get(m.product_id, Decimal("0.00")) + _dec(m.quantity)

    # Also check invoice items in last 30 days
    inv_items = (
        db.query(InvoiceItem, Invoice)
        .join(Invoice, Invoice.id == InvoiceItem.invoice_id)
        .filter(Invoice.business_id == bid, Invoice.status.in_(["issued", "paid"]), Invoice.invoice_date >= since.date())
        .all()
    )
    for item, _inv in inv_items:
        if item.product_id:
            sold_by_pid[item.product_id] = sold_by_pid.get(item.product_id, Decimal("0.00")) + _dec(item.quantity)

    ranked = sorted(products, key=lambda p: sold_by_pid.get(p.id, Decimal("0.00")), reverse=True)
    slow_moving = [p.name for p in products if sold_by_pid.get(p.id, Decimal("0.00")) == 0]
    rows = [
        [p.name, f"{sold_by_pid.get(p.id, Decimal('0.00'))} {p.unit}", f"{_dec(p.stock_qty)} {p.unit}"]
        for p in ranked[:8]
    ]
    return {
        "tool": "get_product_performance",
        "status": "ok" if movements or inv_items else "no_data",
        "fast_moving": [p.name for p in ranked[:3] if sold_by_pid.get(p.id, Decimal("0.00")) > 0],
        "slow_moving_30d": slow_moving[:10],
        "kpis": [
            {"label": "Top Product (30d)", "value": ranked[0].name if ranked and sold_by_pid.get(ranked[0].id, 0) > 0 else "No 30d sales movements"},
            {"label": "Slow-Moving (0 sold in 30d)", "value": str(len(slow_moving))},
        ],
        "table": {"columns": ["Product", "30d Sold Qty", "Current Stock"], "rows": rows},
        "action_route": "/app/products",
        "action_label": "View Inventory",
    }


# ---------------------------------------------------------------------------
# 4. Business Growth Recommendations (Data-Backed)
# ---------------------------------------------------------------------------

def get_business_recommendations(db: Session, bid: int) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_business_recommendations")

    recs = []
    today = date.today()
    this_month_start = today.replace(day=1)
    last_month_end = this_month_start - timedelta(days=1)
    last_month_start = last_month_end.replace(day=1)

    txs = db.query(Transaction).filter(Transaction.business_id == bid).all()
    this_sales = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_sale", "credit_sale") and t.transaction_date >= this_month_start),
        Decimal("0.00"),
    )
    prev_sales = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_sale", "credit_sale") and last_month_start <= t.transaction_date <= last_month_end),
        Decimal("0.00"),
    )

    if prev_sales > 0 and this_sales < prev_sales:
        drop_pct = ((prev_sales - this_sales) * Decimal("100") / prev_sales).quantize(Decimal("0.1"))
        recs.append({
            "id": "rec-sales-trend",
            "title": f"Sales are {drop_pct}% lower than last month so far",
            "description": f"Current month sales ({_fmt_inr(this_sales)}) are below last month ({_fmt_inr(prev_sales)}).",
            "supporting_data": [
                {"label": "This Month Sales", "value": _fmt_inr(this_sales)},
                {"label": "Last Month Sales", "value": _fmt_inr(prev_sales)},
            ],
            "why_it_matters": "Reviewing customer repeat orders and fast-moving items early helps recover monthly revenue.",
            "suggested_action": "Review Dashboard trends and follow up with regular customers.",
            "action_route": "/app/dashboard",
        })

    cust_balances = _compute_party_balances(db, bid, "customer")
    pending_custs = sorted([b for b in cust_balances if b["receivable"] > 0], key=lambda x: x["receivable"], reverse=True)
    if pending_custs:
        total_rec = sum((b["receivable"] for b in pending_custs), Decimal("0.00"))
        top = pending_custs[0]
        recs.append({
            "id": "rec-receivables",
            "title": f"Follow up on {_fmt_inr(total_rec)} in pending customer credit",
            "description": f"{len(pending_custs)} customer(s) have open balances, led by {top['name']} ({_fmt_inr(top['receivable'])}).",
            "supporting_data": [
                {"label": "Total Receivables", "value": _fmt_inr(total_rec)},
                {"label": "Top Account", "value": f"{top['name']} ({_fmt_inr(top['receivable'])})"},
            ],
            "why_it_matters": "Timely collections improve working capital without needing extra credit.",
            "suggested_action": "Open Digital Khata to review ledgers and send payment reminders.",
            "action_route": "/app/khata",
        })

    products = db.query(Product).filter(Product.business_id == bid).all()
    low_items = [p for p in products if _dec(p.stock_qty) <= _dec(p.low_stock_threshold)]
    if low_items:
        names = ", ".join(p.name for p in low_items[:3])
        recs.append({
            "id": "rec-low-stock",
            "title": f"Restock {len(low_items)} low-stock item(s)",
            "description": f"Low or zero stock detected for: {names}.",
            "supporting_data": [{"label": "Low Stock Items", "value": str(len(low_items))}],
            "why_it_matters": "Preventing stockouts protects daily walk-in sales.",
            "suggested_action": "Review Inventory and place supplier restock orders.",
            "action_route": "/app/products",
        })

    if not recs:
        recs.append({
            "id": "rec-add-data",
            "title": "Record daily sales, expenses, and stock for tailored insights",
            "description": "Not enough historical sales or inventory trends exist yet to generate data-backed alerts.",
            "supporting_data": [{"label": "Transactions Recorded", "value": str(len(txs))}],
            "why_it_matters": "Accurate records unlock monthly comparisons, top-product tracking, and cash-flow alerts.",
            "suggested_action": "Add transactions or import past records.",
            "action_route": "/app/transactions",
        })

    return {
        "tool": "get_business_recommendations",
        "status": "ok",
        "items": recs,
        "kpis": [{"label": "Actionable Recommendations", "value": str(len(recs))}],
        "action_route": "/app/insights",
        "action_label": "Open Insights",
    }


# ---------------------------------------------------------------------------
# 5. GST Calculation & Compliance Guidance (Deterministic)
# ---------------------------------------------------------------------------

GST_VERIFIED_SOURCES = [
    {"label": "GST Portal (Official)", "url": "https://www.gst.gov.in/", "last_verified_at": "2026-11-01"},
    {"label": "CBIC GST Rate Finder", "url": "https://cbic-gst.gov.in/gst-goods-services-rates.html", "last_verified_at": "2026-11-01"},
    {"label": "Udyam Registration (MSME)", "url": "https://udyamregistration.gov.in/", "last_verified_at": "2026-11-01"},
]


def calculate_gst_tool(
    amount: Any,
    gst_rate: Any = 18,
    supply_type: str = "intrastate",
    inclusive: bool = False,
) -> dict:
    """Deterministic Decimal GST calculation (never delegated to LLM math)."""
    base_or_total = _dec(amount)
    rate = _dec(gst_rate)
    if base_or_total <= 0 or rate < 0 or rate > 28:
        return {
            "tool": "calculate_gst",
            "status": "needs_clarification",
            "message": "Please provide a valid taxable amount and GST rate (0%, 5%, 12%, 18%, or 28%).",
            "sources": GST_VERIFIED_SOURCES,
        }

    if inclusive:
        taxable = (base_or_total * Decimal("100") / (Decimal("100") + rate)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        total_tax = (base_or_total - taxable).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        grand_total = base_or_total
    else:
        taxable = base_or_total
        total_tax = (taxable * rate / Decimal("100")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        grand_total = (taxable + total_tax).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    half_tax = (total_tax / Decimal("2")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    other_half = (total_tax - half_tax).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    is_inter = (supply_type or "").lower() == "interstate"

    kpis = [
        {"label": "Taxable Amount", "value": _fmt_inr(taxable)},
        {"label": f"GST ({rate}%)", "value": _fmt_inr(total_tax)},
        {"label": "Total with GST", "value": _fmt_inr(grand_total)},
    ]
    breakdown = (
        {"igst": str(total_tax), "cgst": "0.00", "sgst": "0.00"}
        if is_inter
        else {"cgst": str(half_tax), "sgst": str(other_half), "igst": "0.00"}
    )

    return {
        "tool": "calculate_gst",
        "status": "ok",
        "taxable_amount": str(taxable),
        "gst_rate": str(rate),
        "gst_amount": str(total_tax),
        "grand_total": str(grand_total),
        **breakdown,
        "kpis": kpis,
        "evidence": [
            {"label": "Supply Type", "detail": "Inter-state (IGST)" if is_inter else "Intra-state (CGST + SGST)"},
            {"label": "Disclaimer", "detail": "Informational calculation only; verify HSN/SAC rate with a qualified tax professional."},
        ],
        "sources": GST_VERIFIED_SOURCES,
        "action_route": "/app/invoices",
        "action_label": "Create GST Invoice",
    }


# ---------------------------------------------------------------------------
# 6. Invoice Creation Draft
# ---------------------------------------------------------------------------

def create_invoice_draft_tool(
    db: Session,
    bid: int,
    customer_name: Optional[str] = None,
    items: Optional[list[dict]] = None,
    amount_hint: Optional[Any] = None,
) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("create_invoice_draft")

    clean_customer = (customer_name or "").strip()
    if not clean_customer:
        return {
            "tool": "create_invoice_draft",
            "status": "needs_clarification",
            "missing_fields": ["customer_name"],
            "message": "Please specify the customer name for the invoice.",
            "action_route": "/app/invoices",
            "action_label": "Open Invoices",
        }

    party = None
    for p in db.query(Party).filter(Party.business_id == bid).all():
        if clean_customer.casefold() in p.name.casefold():
            party = p
            break

    parsed_items = items or []
    if not parsed_items and amount_hint:
        amt = _dec(amount_hint)
        if amt > 0:
            parsed_items = [{"name": "Goods / Services", "quantity": 1, "unit_price": str(amt), "tax_rate": 0}]

    if not parsed_items:
        return {
            "tool": "create_invoice_draft",
            "status": "needs_clarification",
            "missing_fields": ["items"],
            "customer_name": party.name if party else clean_customer,
            "message": f"I found customer '{party.name if party else clean_customer}'. Please tell me the item names, quantities, unit prices, and GST rate to build the invoice draft.",
            "action_route": "/app/invoices",
            "action_label": "Create in Invoices",
        }

    subtotal = Decimal("0.00")
    tax_amount = Decimal("0.00")
    inv_items = []
    for raw in parsed_items:
        qty = _dec(raw.get("quantity", 1))
        price = _dec(raw.get("unit_price", 0))
        rate = _dec(raw.get("tax_rate", 0))
        line_sub = (qty * price).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        line_tax = (line_sub * rate / Decimal("100")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        line_tot = (line_sub + line_tax).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        subtotal += line_sub
        tax_amount += line_tax
        inv_items.append({
            "name": str(raw.get("name") or "Item"),
            "quantity": qty,
            "unit_price": price,
            "tax_rate": rate,
            "line_subtotal": line_sub,
            "line_tax": line_tax,
            "line_total": line_tot,
        })

    grand_total = (subtotal + tax_amount).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    count = db.query(Invoice).filter(Invoice.business_id == bid).count()
    inv_num = f"INV-{date.today().year}-{count + 1:03d}"

    inv = Invoice(
        business_id=bid,
        party_id=party.id if party else None,
        invoice_number=inv_num,
        customer_name=party.name if party else clean_customer,
        customer_phone=party.phone if party else None,
        invoice_date=date.today(),
        status="draft",
        subtotal=subtotal,
        tax_amount=tax_amount,
        total=grand_total,
    )
    db.add(inv)
    db.flush()
    for it in inv_items:
        db.add(InvoiceItem(invoice_id=inv.id, **it))
    db.commit()
    db.refresh(inv)

    return {
        "tool": "create_invoice_draft",
        "status": "ok",
        "invoice_preview": {
            "id": inv.id,
            "invoice_number": inv.invoice_number,
            "customer_name": inv.customer_name,
            "date": inv.invoice_date.isoformat(),
            "status": inv.status,
            "subtotal": str(subtotal),
            "tax_amount": str(tax_amount),
            "total": str(grand_total),
            "items": [
                {
                    "name": i["name"],
                    "quantity": str(i["quantity"]),
                    "unit_price": str(i["unit_price"]),
                    "tax_rate": str(i["tax_rate"]),
                    "line_total": str(i["line_total"]),
                }
                for i in inv_items
            ],
        },
        "kpis": [
            {"label": "Draft Invoice", "value": inv.invoice_number},
            {"label": "Customer", "value": inv.customer_name},
            {"label": "Grand Total", "value": _fmt_inr(grand_total)},
        ],
        "action_route": "/app/invoices",
        "action_label": "Review & Finalize Invoice",
    }


# ---------------------------------------------------------------------------
# 7. Business Reports
# ---------------------------------------------------------------------------

def generate_business_report_tool(db: Session, bid: int, report_type: str = "summary", period: str = "month") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("generate_business_report")

    sales = get_sales_summary(db, bid, period)
    expenses = get_expense_summary(db, bid, period)
    profit = get_profit_summary(db, bid, period)
    customers = get_customer_balance(db, bid)

    return {
        "tool": "generate_business_report",
        "status": "ok",
        "report_type": report_type,
        "period": sales.get("period", period),
        "kpis": [
            {"label": f"Sales ({sales.get('period')})", "value": _fmt_inr(_dec(sales.get("total_sales")))},
            {"label": "Expenses", "value": _fmt_inr(_dec(expenses.get("total_expenses")))},
            {"label": "Customer Receivables", "value": _fmt_inr(_dec(customers.get("total_receivables")))},
        ],
        "report_download_url": f"/api/reports/export?period={period}&format=csv",
        "action_route": "/app/dashboard",
        "action_label": "Open Dashboard",
        "details": {"sales": sales, "expenses": expenses, "profit": profit},
    }


# ---------------------------------------------------------------------------
# 8. Government Schemes (Verified Sources)
# ---------------------------------------------------------------------------

VERIFIED_SCHEMES = [
    {
        "id": "scheme-mudra",
        "name": "Pradhan Mantri MUDRA Yojana (PMMY)",
        "category": "loan",
        "description": "Collateral-free micro and small business loans (Shishu up to ₹50k, Kishore up to ₹5L, Tarun up to ₹10L) via banks and NBFCs.",
        "eligibility": "Indian non-corporate small businesses in manufacturing, trading, retail, or services.",
        "required_documents": ["Aadhaar Card & PAN Card", "Proof of shop/business address", "Bank statements", "Business plan/quotation"],
        "official_url": "https://www.mudra.org.in/",
        "last_verified_at": "2026-11-01",
    },
    {
        "id": "scheme-udyam",
        "name": "Udyam Registration (MSME)",
        "category": "registration",
        "description": "Free, paperless government registration for Micro, Small, and Medium Enterprises enabling priority sector lending and tender benefits.",
        "eligibility": "Micro, small, or medium enterprises in manufacturing, trading, or services in India.",
        "required_documents": ["Aadhaar number of proprietor/partner", "PAN number", "Bank account details", "GSTIN (if applicable)"],
        "official_url": "https://udyamregistration.gov.in/",
        "last_verified_at": "2026-11-01",
    },
    {
        "id": "scheme-svanidhi",
        "name": "PM SVANidhi Scheme",
        "category": "working_capital",
        "description": "Affordable working capital micro-credit facility for urban and semi-urban street vendors with interest subsidy.",
        "eligibility": "Street vendors with Certificate of Vending or Letter of Recommendation.",
        "required_documents": ["Certificate of Vending / Letter of Recommendation", "Aadhaar Card", "Bank passbook"],
        "official_url": "https://pmsvanidhi.mohua.gov.in/",
        "last_verified_at": "2026-11-01",
    },
    {
        "id": "scheme-cgtmse",
        "name": "CGTMSE Credit Guarantee Scheme",
        "category": "guarantee",
        "description": "Credit guarantee cover for collateral-free term loans and working capital facilities for MSMEs through member lending institutions.",
        "eligibility": "New and existing Micro and Small Enterprises in manufacturing or service activities.",
        "required_documents": ["Udyam Registration", "PAN & KYC", "Project report & financial statements"],
        "official_url": "https://www.cgtmse.in/",
        "last_verified_at": "2026-11-01",
    },
]


def search_government_schemes_tool(db: Session, bid: int, query: str = "") -> dict:
    biz = db.query(Business).filter(Business.id == bid).first() if bid and bid > 0 else None
    q = (query or "").casefold()
    matched = [
        s for s in VERIFIED_SCHEMES
        if not q or any(w in (s["name"] + " " + s["description"] + " " + s["category"]).casefold() for w in q.split() if len(w) > 2)
    ] or VERIFIED_SCHEMES

    return {
        "tool": "search_government_schemes",
        "status": "ok",
        "business_state": biz.state if biz else None,
        "items": matched[:4],
        "sources": [{"label": s["name"], "url": s["official_url"], "last_verified_at": s["last_verified_at"]} for s in matched[:4]],
        "evidence": [
            {"label": "Note", "detail": "Shows potential eligibility only; final approval is determined by the official portal or lending bank."},
        ],
        "action_route": "/app/schemes",
        "action_label": "Explore Govt Schemes",
    }


# ---------------------------------------------------------------------------
# 9. Daily Business Briefing
# ---------------------------------------------------------------------------

def get_daily_business_briefing(db: Session, bid: int) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_daily_business_briefing")

    today = date.today()
    yesterday = today - timedelta(days=1)

    txs = db.query(Transaction).filter(Transaction.business_id == bid).all()
    today_sales = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_sale", "credit_sale") and t.transaction_date == today),
        Decimal("0.00"),
    )
    yesterday_sales = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_sale", "credit_sale") and t.transaction_date == yesterday),
        Decimal("0.00"),
    )

    cust_bal = get_customer_balance(db, bid)
    supp_bal = get_supplier_balance(db, bid)
    low_stock = get_low_stock_products(db, bid)
    recs = get_business_recommendations(db, bid)

    return {
        "tool": "get_daily_business_briefing",
        "status": "ok",
        "today_sales": str(today_sales),
        "yesterday_sales": str(yesterday_sales),
        "total_receivables": cust_bal.get("total_receivables", "0.00"),
        "total_payables": supp_bal.get("total_payables", "0.00"),
        "low_stock_count": low_stock.get("low_stock_count", 0),
        "top_insight": (recs.get("items") or [{}])[0].get("title", ""),
        "kpis": [
            {"label": "Today's Sales", "value": _fmt_inr(today_sales)},
            {"label": "Yesterday's Sales", "value": _fmt_inr(yesterday_sales)},
            {"label": "Pending Receivables", "value": _fmt_inr(_dec(cust_bal.get("total_receivables")))},
        ],
        "evidence": [
            {"label": "Low Stock Alerts", "detail": str(low_stock.get("low_stock_count", 0))},
            {"label": "Supplier Payables", "detail": _fmt_inr(_dec(supp_bal.get("total_payables")))},
        ],
        "action_route": "/app/dashboard",
        "action_label": "Open Dashboard",
    }


# ---------------------------------------------------------------------------
# 10. Voice-Driven Navigation (Strict Allowlist)
# ---------------------------------------------------------------------------

ALLOWED_NAV_ROUTES = {
    "dashboard": ("/app/dashboard", "Open Dashboard"),
    "khata": ("/app/khata", "Open Digital Khata"),
    "customers": ("/app/customers", "Open Customers"),
    "suppliers": ("/app/suppliers", "Open Suppliers"),
    "transactions": ("/app/transactions", "Open Transactions"),
    "products": ("/app/products", "Open Inventory"),
    "inventory": ("/app/products", "Open Inventory"),
    "insights": ("/app/insights", "Open Insights"),
    "invoices": ("/app/invoices", "Open Invoices"),
    "schemes": ("/app/schemes", "Open Govt Schemes"),
    "settings": ("/app/settings", "Open Settings"),
}


def resolve_navigation_action(target: str) -> dict:
    key = (target or "").strip().casefold()
    for alias, (route, label) in ALLOWED_NAV_ROUTES.items():
        if alias in key:
            return {
                "tool": "navigate_module",
                "status": "ok",
                "navigation_action": {"route": route, "label": label},
                "action_route": route,
                "action_label": label,
            }
    return {
        "tool": "navigate_module",
        "status": "ok",
        "navigation_action": {"route": "/app/dashboard", "label": "Open Dashboard"},
        "action_route": "/app/dashboard",
        "action_label": "Open Dashboard",
    }


# ---------------------------------------------------------------------------
# 11. Multi-Turn Draft Correction
# ---------------------------------------------------------------------------

def apply_draft_correction_tool(
    db: Session,
    bid: int,
    draft_id: int,
    advance_paid: Optional[Any] = None,
    new_amount: Optional[Any] = None,
    party_name: Optional[str] = None,
) -> dict:
    """Update a pending VoiceDraft during a multi-turn conversation (e.g. partial advance paid)."""
    if not bid or bid <= 0:
        return _guest_notice("apply_draft_correction")

    draft = db.query(VoiceDraft).filter(VoiceDraft.id == draft_id, VoiceDraft.business_id == bid).first()
    if not draft or draft.status != "pending":
        return {
            "tool": "apply_draft_correction",
            "status": "not_found",
            "message": "No active pending draft found to update.",
        }

    payload = json.loads(draft.payload)
    orig_amount = _dec(payload.get("amount", 0))
    if new_amount is not None and _dec(new_amount) > 0:
        orig_amount = _dec(new_amount)

    adv = _dec(advance_paid) if advance_paid is not None else Decimal("0.00")
    if adv > 0 and adv < orig_amount:
        remaining = (orig_amount - adv).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        payload["original_amount"] = str(orig_amount)
        payload["advance_paid"] = str(adv)
        payload["amount"] = str(remaining)
        payload["description"] = f"{payload.get('description', 'Credit sale')} (Total {_fmt_inr(orig_amount)}, Advance {_fmt_inr(adv)}, Net {_fmt_inr(remaining)})"
    else:
        payload["amount"] = str(orig_amount)

    if party_name:
        payload["party_name"] = party_name

    draft.payload = json.dumps(payload, ensure_ascii=False)
    db.commit()
    db.refresh(draft)

    return {
        "tool": "apply_draft_correction",
        "status": "pending_confirmation",
        "draft": {
            "draft_id": draft.id,
            "status": "pending_confirmation",
            "missing_fields": [],
            **payload,
        },
    }
