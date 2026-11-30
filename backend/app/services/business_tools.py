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
from app.services.nlu_helpers import resolve_party_entity, resolve_product_entity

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
        res = resolve_party_entity(db, bid, party_name, expected_type="customer")
        if res["status"] == "resolved":
            matched = [b for b in balances if b["party_id"] == res["party"].id]
        elif res["status"] == "ambiguous":
            names = ", ".join(m["name"] for m in res["matches"])
            return {
                "tool": "get_customer_balance",
                "status": "needs_clarification",
                "message": f"Multiple customers match '{party_name}': {names}. Please specify which one.",
                "kpis": [],
                "action_route": "/app/customers",
                "action_label": "Open Customers",
            }
        else:
            matched = []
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
        res = resolve_party_entity(db, bid, party_name, expected_type="supplier")
        if res["status"] == "resolved":
            matched = [b for b in balances if b["party_id"] == res["party"].id]
        elif res["status"] == "ambiguous":
            names = ", ".join(m["name"] for m in res["matches"])
            return {
                "tool": "get_supplier_balance",
                "status": "needs_clarification",
                "message": f"Multiple suppliers match '{party_name}': {names}. Please specify which one.",
                "kpis": [],
                "action_route": "/app/suppliers",
                "action_label": "Open Suppliers",
            }
        else:
            matched = []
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


def _localized_msg(lang: str, hi: str, gu: str, en: str) -> str:
    l = (lang or "en").lower().split("-")[0]
    if l == "hi":
        return hi
    if l == "gu":
        return gu
    return en


def clarify_transaction_direction_tool(
    party_name: Optional[str],
    amount: Any,
    lang: str = "en",
) -> dict:
    amt = _dec(amount)
    pname = party_name or "party"
    amt_str = _fmt_inr(amt) if amt > 0 else ""
    msg = _localized_msg(
        lang,
        hi=f"क्या आपने {pname} को {amt_str} दिए हैं (खर्च/भुगतान) या {pname} से {amt_str} प्राप्त हुए हैं?",
        gu=f"શું તમે {pname} ને {amt_str} આપ્યા છે (ખર્ચ/ચુકવણી) કે {pname} પાસેથી {amt_str} મળ્યા છે?",
        en=f"Did you pay {amt_str} to {pname}, or did you receive {amt_str} from {pname}?",
    )
    return {
        "tool": "clarify_transaction_direction",
        "status": "needs_clarification",
        "missing_fields": ["transaction_direction"],
        "message": msg,
        "summary": msg,
    }


def create_transaction_draft_tool(
    db: Session,
    bid: int,
    transaction_type: str,
    amount: Any,
    party_name: Optional[str] = None,
    description: str = "",
    payment_mode: str = "cash",
    items: Optional[list[dict]] = None,
    party_type: Optional[str] = None,
    lang: str = "en",
) -> dict:
    """Create a pending VoiceDraft for explicit user confirmation. Never posts directly."""
    if not bid or bid <= 0:
        return _guest_notice("create_transaction_draft")

    expected_party_type = party_type
    if not expected_party_type:
        if transaction_type in ("credit_sale", "cash_sale", "customer_payment", "sales_return"):
            expected_party_type = "customer"
        elif transaction_type in ("credit_purchase", "cash_purchase", "supplier_payment", "purchase_return"):
            expected_party_type = "supplier"

    resolved_party = None
    if party_name:
        party_res = resolve_party_entity(db, bid, party_name, expected_type=expected_party_type)
        if party_res["status"] == "resolved":
            resolved_party = party_res["party"]
        elif party_res["status"] == "ambiguous":
            names = ", ".join(m["name"] for m in party_res["matches"])
            msg = _localized_msg(
                lang,
                hi=f"'{party_name}' नाम से एक से अधिक खाते मिले: {names}। कृपया सही नाम बताएं।",
                gu=f"'{party_name}' નામના એકથી વધુ ખાતા મળ્યા: {names}. કૃપા કરીને સાચું નામ જણાવો.",
                en=f"Multiple parties match '{party_name}': {names}. Please specify which one.",
            )
            return {
                "tool": "create_transaction_draft",
                "status": "needs_clarification",
                "missing_fields": ["party_name"],
                "matches": party_res["matches"],
                "message": msg,
                "summary": msg,
            }
        elif party_res["status"] == "not_found" and transaction_type in (
            "credit_sale", "customer_payment", "credit_purchase", "supplier_payment"
        ):
            ptype_target = "supplier" if expected_party_type == "supplier" else "customer"
            party_form = create_party_draft_tool(
                db, bid, party_type=ptype_target, party_name=party_name, lang=lang
            )
            msg = _localized_msg(
                lang,
                hi=f"'{party_name}' नाम का {'सप्लायर' if ptype_target == 'supplier' else 'ग्राहक'} डेटाबेस में नहीं मिला। क्या आप इसे नए {'सप्लायर' if ptype_target == 'supplier' else 'ग्राहक'} के रूप में जोड़ना चाहते हैं? नीचे दिए गए फॉर्म से जोड़ें।",
                gu=f"'{party_name}' નામનો {'સપ્લાયર' if ptype_target == 'supplier' else 'ગ્રાહક'} ડેટાબેઝમાં મળ્યો નથી. શું તમે તેને નવા {'સપ્લાયર' if ptype_target == 'supplier' else 'ગ્રાહક'} તરીકે ઉમેરવા માંગો છો? નીચેના ફોર્મથી ઉમેરો.",
                en=f"{ptype_target.title()} '{party_name}' was not found in your database. Would you like to add them using the form below?",
            )
            return {
                "tool": "create_transaction_draft",
                "status": "needs_clarification",
                "missing_fields": ["party_name"],
                "action_type": "open_form",
                "module": party_form.get("module"),
                "draft": party_form.get("draft"),
                "message": msg,
                "summary": msg,
            }

    resolved_items: list[dict] = []
    missing: list[str] = []
    computed_total = Decimal("0.00")
    missing_price_product = None

    if items and isinstance(items, list):
        is_purchase = transaction_type in ("cash_purchase", "credit_purchase", "purchase_return")
        for raw_item in items:
            if not isinstance(raw_item, dict):
                continue
            pname = str(raw_item.get("product_name") or "").strip()
            qty = _dec(raw_item.get("quantity") or 0)
            if qty <= 0:
                msg = _localized_msg(
                    lang,
                    hi="कृपया सही मात्रा (0 से अधिक) बताएं।",
                    gu="કૃપા કરીને સાચો જથ્થો (0 થી વધુ) જણાવો.",
                    en="Please provide a valid positive quantity.",
                )
                return {
                    "tool": "create_transaction_draft",
                    "status": "needs_clarification",
                    "missing_fields": ["quantity"],
                    "message": msg,
                    "summary": msg,
                }
            unit = str(raw_item.get("unit") or "").strip()
            explicit_price = _dec(raw_item.get("unit_price") or 0)

            prod_res = resolve_product_entity(db, bid, pname)
            if prod_res["status"] == "not_found":
                prod_form = create_product_draft_tool(
                    db, bid, product_name=pname, unit=unit or "pcs", lang=lang
                )
                msg = _localized_msg(
                    lang,
                    hi=f"'{pname}' आपकी इन्वेंटरी में नहीं मिला। क्या आप इसे नए प्रोडक्ट के रूप में जोड़ना चाहते हैं? नीचे दिए गए फॉर्म से जोड़ें।",
                    gu=f"'{pname}' તમારી ઇન્વેન્ટરીમાં મળ્યું નથી. શું તમે તેને નવા પ્રોડક્ટ તરીકે ઉમેરવા માંગો છો? નીચેના ફોર્મથી ઉમેરો.",
                    en=f"Product '{pname}' was not found in your inventory. Would you like to add it using the form below?",
                )
                return {
                    "tool": "create_transaction_draft",
                    "status": "needs_clarification",
                    "missing_fields": ["product_name"],
                    "action_type": "open_form",
                    "module": "products",
                    "draft": prod_form.get("draft"),
                    "message": msg,
                    "summary": msg,
                }
            if prod_res["status"] == "ambiguous":
                names = ", ".join(m["name"] for m in prod_res["matches"])
                msg = _localized_msg(
                    lang,
                    hi=f"'{pname}' के लिए एक से अधिक प्रोडक्ट मिले: {names}। कृपया सही प्रोडक्ट चुनें।",
                    gu=f"'{pname}' માટે એકથી વધુ પ્રોડક્ટ મળ્યા: {names}. કૃપા કરીને સાચો પ્રોડક્ટ પસંદ કરો.",
                    en=f"Multiple products match '{pname}': {names}. Please specify which one.",
                )
                return {
                    "tool": "create_transaction_draft",
                    "status": "needs_clarification",
                    "missing_fields": ["product_name"],
                    "matches": prod_res["matches"],
                    "message": msg,
                    "summary": msg,
                }

            prod = prod_res["product"]
            db_price = _dec(prod.cost_price if is_purchase else prod.selling_price)
            unit_price = explicit_price if explicit_price > 0 else db_price
            final_unit = unit or prod.unit or "pcs"

            if unit_price <= 0:
                missing_price_product = prod.name
                if "unit_price" not in missing:
                    missing.append("unit_price")
                resolved_items.append(
                    {
                        "product_id": prod.id,
                        "product_name": prod.name,
                        "quantity": float(qty),
                        "unit": final_unit,
                        "unit_price": None,
                        "line_total": None,
                    }
                )
            else:
                line_total = (qty * unit_price).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                computed_total += line_total
                resolved_items.append(
                    {
                        "product_id": prod.id,
                        "product_name": prod.name,
                        "quantity": float(qty),
                        "unit": final_unit,
                        "unit_price": float(unit_price),
                        "line_total": float(line_total),
                    }
                )

    amt = computed_total if computed_total > 0 else _dec(amount)
    if amt <= 0 and "unit_price" not in missing:
        msg = _localized_msg(
            lang,
            hi=f"कितने रुपये का लेन-देन दर्ज करना है?",
            gu=f"કેટલા રૂપિયાનો વ્યવહાર નોંધવો છે?",
            en="Please specify the amount for this transaction.",
        )
        return {
            "tool": "create_transaction_draft",
            "status": "needs_clarification",
            "missing_fields": ["amount"],
            "message": msg,
            "summary": msg,
        }

    if transaction_type in ("credit_sale", "customer_payment", "credit_purchase", "supplier_payment") and not (
        resolved_party or party_name
    ):
        missing.append("party_name")

    if resolved_items and "unit_price" not in missing:
        item_desc = ", ".join(
            f"{it['quantity']:g} {it['unit']} {it['product_name']} @ ₹{it['unit_price']:g}"
            for it in resolved_items
        )
        final_desc = f"{item_desc} ({transaction_type.replace('_', ' ')})"
    else:
        final_desc = description or f"{transaction_type} of {_fmt_inr(amt)}"

    if transaction_type in ("cash_sale", "credit_sale", "sales_return"):
        form_type, module_name = "sales", "sales"
    elif transaction_type in ("cash_purchase", "credit_purchase", "purchase_return"):
        form_type, module_name = "purchase", "purchases"
    elif transaction_type == "customer_payment":
        form_type, module_name = "customer_payment", "khata"
    elif transaction_type == "supplier_payment":
        form_type, module_name = "supplier_payment", "suppliers"
    else:
        form_type, module_name = "expense", "expenses"

    existing_balance = None
    if resolved_party:
        balances = _compute_party_balances(db, bid, expected_party_type)
        for bal in balances:
            if bal["party_id"] == resolved_party.id:
                existing_balance = float(
                    bal["payable"] if expected_party_type == "supplier" else bal["receivable"]
                )
                break

    payload = {
        "intent": "record_transaction",
        "form_type": form_type,
        "module": module_name,
        "action_type": "open_form",
        "transaction_type": transaction_type,
        "party_name": resolved_party.name if resolved_party else party_name,
        "party_id": resolved_party.id if resolved_party else None,
        "existing_balance": existing_balance,
        "amount": str(amt) if amt > 0 else "0",
        "items": resolved_items,
        "description": final_desc,
        "payment_mode": payment_mode or ("credit" if "credit" in transaction_type else "cash"),
        "transaction_date": date.today().isoformat(),
        "date": date.today().isoformat(),
        "missing_fields": missing,
    }

    draft = VoiceDraft(
        business_id=bid,
        transcript=description or final_desc,
        payload=json.dumps(payload, ensure_ascii=False),
        status="pending",
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)

    clarification_msg = None
    if "unit_price" in missing and missing_price_product:
        clarification_msg = _localized_msg(
            lang,
            hi=f"{missing_price_product} का selling price उपलब्ध नहीं है। प्रति यूनिट कितनी कीमत रखनी है?",
            gu=f"{missing_price_product} ની વેચાણ કિંમત ઉપલબ્ધ નથી. પ્રતિ યુનિટ કેટલી કિંમત રાખવી છે?",
            en=f"Selling price for {missing_price_product} is not set. What unit price should be used?",
        )

    return {
        "tool": "create_transaction_draft",
        "status": "needs_clarification" if missing else "pending_confirmation",
        "message": clarification_msg,
        "summary": clarification_msg,
        "draft": {
            "draft_id": draft.id,
            "status": "needs_clarification" if missing else "pending_confirmation",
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
        res = resolve_product_entity(db, bid, product_name)
        if res["status"] == "resolved":
            products = [res["product"]]
        elif res["status"] == "ambiguous":
            ids = {m["id"] for m in res["matches"]}
            products = [p for p in q.all() if p.id in ids]
        else:
            products = []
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

def get_business_recommendations(db: Session, bid: int, language: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_business_recommendations")

    from app.services.i18n_content import localize_recommendation

    recs = []
    rec_ctx = {}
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
        rec_ctx["rec-sales-trend"] = {
            "drop_pct": drop_pct,
            "this_sales": _fmt_inr(this_sales),
            "prev_sales": _fmt_inr(prev_sales),
        }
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
        rec_ctx["rec-receivables"] = {
            "total_rec": _fmt_inr(total_rec),
            "pending_count": len(pending_custs),
            "top_name": top["name"],
            "top_val": _fmt_inr(top["receivable"]),
        }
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
        rec_ctx["rec-low-stock"] = {"low_count": len(low_items), "names": names}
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
        rec_ctx["rec-add-data"] = {"tx_count": len(txs)}
        recs.append({
            "id": "rec-add-data",
            "title": "Record daily sales, expenses, and stock for tailored insights",
            "description": "Not enough historical sales or inventory trends exist yet to generate data-backed alerts.",
            "supporting_data": [{"label": "Transactions Recorded", "value": str(len(txs))}],
            "why_it_matters": "Accurate records unlock monthly comparisons, top-product tracking, and cash-flow alerts.",
            "suggested_action": "Add transactions or import past records.",
            "action_route": "/app/transactions",
        })

    localized_recs = [localize_recommendation(r, language, rec_ctx.get(r["id"], {})) for r in recs]

    return {
        "tool": "get_business_recommendations",
        "status": "ok",
        "items": localized_recs,
        "kpis": [{"label": "Actionable Recommendations", "value": str(len(localized_recs))}],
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
            parsed_items = [{"name": "Goods / Services", "quantity": 1, "unit": "pcs", "unit_price": str(amt), "tax_rate": 0}]

    resolved_rows = []
    for raw_it in parsed_items:
        iname = str(raw_it.get("name") or raw_it.get("product_name") or "").strip()
        qty = float(raw_it.get("quantity") or 1)
        prod_res = resolve_product_entity(db, bid, iname) if iname else {"status": "not_found"}
        prod = prod_res.get("product") if prod_res.get("status") == "resolved" else None
        price = float(raw_it.get("unit_price") or (prod.selling_price if prod else 0) or 0)
        tax = float(raw_it.get("tax_rate") or (prod.gst_rate if prod else 0) or 0)
        resolved_rows.append(
            {
                "product_id": prod.id if prod else None,
                "name": prod.name if prod else (iname or "Item"),
                "quantity": qty,
                "unit": raw_it.get("unit") or (prod.unit if prod else "pcs"),
                "unit_price": price,
                "tax_rate": tax,
            }
        )

    if not resolved_rows:
        resolved_rows = [{"product_id": None, "name": "", "quantity": 1, "unit": "pcs", "unit_price": 0, "tax_rate": 0}]

    invoice_draft = {
        "draft_id": f"invoice-{int(datetime.utcnow().timestamp() * 1000)}",
        "form_type": "invoice",
        "module": "invoices",
        "action_type": "open_form",
        "intent": "create_invoice",
        "party_id": party.id if party else None,
        "customer_name": party.name if party else clean_customer,
        "customer_phone": party.phone if party else "",
        "invoice_date": date.today().isoformat(),
        "items": resolved_rows,
        "notes": "",
        "status": "pending_confirmation",
        "missing_fields": [],
    }
    return {
        "tool": "create_invoice_draft",
        "status": "pending_confirmation",
        "action_type": "open_form",
        "module": "invoices",
        "message": f"I've opened the Invoice Draft form for '{invoice_draft['customer_name']}'. You can edit items, rates, and GST before saving.",
        "summary": f"Invoice Draft ready for {invoice_draft['customer_name']}.",
        "draft": invoice_draft,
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
        "id": "scheme-udyam",
        "name": "Udyam Registration (MSME)",
        "ministry": "Ministry of Micro, Small and Medium Enterprises (MSME)",
        "category": "MSME Registration",
        "description": "Free, paperless official government registration for Micro, Small, and Medium Enterprises, enabling MSME recognition and access to priority sector lending.",
        "target_beneficiaries": "Micro, small, and medium enterprises in manufacturing, trading, or services in India.",
        "eligibility": "Proprietors, partnerships, or companies operating an eligible micro/small/medium enterprise with Aadhaar and PAN.",
        "potential_benefits": "Official MSME Udyam Certificate, priority sector bank lending eligibility, and protection against delayed payments.",
        "required_documents": [
            "Aadhaar number of proprietor / authorized signatory",
            "PAN number",
            "Business bank account details",
            "GSTIN (if applicable)",
        ],
        "application_process": "Register online free of cost on the official Udyam portal using Aadhaar OTP verification.",
        "official_url": "https://udyamregistration.gov.in/",
        "source_url": "https://udyamregistration.gov.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active / Applications available",
        "relevant_business_categories": ["Retail", "Wholesale", "Manufacturing", "Services"],
        "preliminary_match_status": "potential_match",
        "preliminary_match_note": "Relevant for retail grocery micro-enterprises seeking official MSME recognition. Complete registration directly on udyamregistration.gov.in.",
    },
    {
        "id": "scheme-mudra",
        "name": "Pradhan Mantri MUDRA Yojana (PMMY)",
        "ministry": "Ministry of Finance, Government of India",
        "category": "Micro-Enterprise Credit",
        "description": "Collateral-free micro-credit loans (Shishu, Kishore, Tarun) through scheduled commercial banks, RRBs, NBFCs, and MFIs for non-corporate small businesses.",
        "target_beneficiaries": "Non-corporate, non-farm small/micro enterprises including retail shops, traders, and service units.",
        "eligibility": "Indian small business owners with a viable business plan and satisfactory credit assessment by the lending institution.",
        "potential_benefits": "Collateral-free working capital or term loan facility subject to bank underwriting and lender terms.",
        "required_documents": [
            "Aadhaar Card & PAN Card",
            "Proof of shop/business address",
            "Bank account statements",
            "Quotations or working capital requirement details",
        ],
        "application_process": "Apply through a participating bank/NBFC branch or the JanSamarth / official MUDRA channels.",
        "official_url": "https://www.mudra.org.in/",
        "source_url": "https://www.mudra.org.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active scheme / application window to be checked",
        "relevant_business_categories": ["Retail", "Trading", "Manufacturing", "Services"],
        "preliminary_match_status": "potential_match",
        "preliminary_match_note": "Relevant micro-enterprise credit option for a retail grocery store, subject to bank assessment. Approval is not guaranteed.",
    },
    {
        "id": "scheme-cgtmse",
        "name": "Credit Guarantee Scheme for Micro & Small Enterprises (CGTMSE)",
        "ministry": "Ministry of MSME & SIDBI",
        "category": "Credit Guarantee",
        "description": "Provides credit guarantee cover to Member Lending Institutions (banks/NBFCs) for collateral-free loans extended to eligible Micro and Small Enterprises.",
        "target_beneficiaries": "New and existing Micro and Small Enterprises seeking collateral-free bank credit.",
        "eligibility": "MSEs meeting lender norms and CGTMSE coverage guidelines through a participating Member Lending Institution.",
        "potential_benefits": "Enables banks to extend collateral-free credit facilities backed by CGTMSE guarantee (not a direct cash subsidy).",
        "required_documents": [
            "Udyam Registration Certificate",
            "KYC (Aadhaar / PAN)",
            "Business financial statements / bank statements",
        ],
        "application_process": "Routed directly by your lending bank/NBFC when applying for a collateral-free MSE loan.",
        "official_url": "https://www.cgtmse.in/",
        "source_url": "https://www.cgtmse.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active scheme / application window to be checked",
        "relevant_business_categories": ["Retail", "Manufacturing", "Services"],
        "preliminary_match_status": "potential_match",
        "preliminary_match_note": "Credit guarantee mechanism used by banks for MSE loans rather than a direct subsidy. Check coverage with your bank.",
    },
    {
        "id": "scheme-gjcgs",
        "name": "Gujarat Credit Guarantee Scheme (GjCGS) / CGTMSE Hybrid",
        "ministry": "CGTMSE & Government of Gujarat",
        "category": "State Credit Guarantee",
        "description": "State-supported credit guarantee framework operated in coordination with CGTMSE to strengthen collateral-free credit access for eligible Gujarat MSEs.",
        "target_beneficiaries": "Eligible Micro and Small Enterprises located in Gujarat.",
        "eligibility": "Gujarat-based MSEs applying through participating Member Lending Institutions as per active state/CGTMSE norms.",
        "potential_benefits": "Additional credit guarantee support for eligible Gujarat MSE borrowers (subject to lender and scheme guidelines).",
        "required_documents": [
            "Udyam Registration (Gujarat address)",
            "KYC & bank statements",
            "Loan application through participating bank",
        ],
        "application_process": "Verify active Gujarat guarantee coverage and apply through a participating bank in Gujarat.",
        "official_url": "https://www.cgtmse.in/",
        "source_url": "https://www.cgtmse.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active scheme / application window to be checked",
        "relevant_business_categories": ["Retail", "Manufacturing", "Services"],
        "preliminary_match_status": "potential_match",
        "preliminary_match_note": "Potentially relevant for Ahmedabad/Gujarat MSEs seeking bank credit; confirm current applicability with your bank and cgtmse.in.",
    },
    {
        "id": "scheme-pmegp",
        "name": "Prime Minister's Employment Generation Programme (PMEGP)",
        "ministry": "Ministry of MSME (implemented via KVIC)",
        "category": "New Enterprise Subsidy",
        "description": "Credit-linked subsidy programme for setting up new self-employment micro-enterprises in manufacturing and eligible service/business sectors.",
        "target_beneficiaries": "Individuals above 18 years establishing a NEW micro-enterprise project.",
        "eligibility": "Principally for new projects (existing units that have already availed subsidy or are established retail shops are generally not eligible unless meeting specific guidelines).",
        "potential_benefits": "Margin money subsidy on project cost for eligible new enterprises, subject to KVIC/bank approval.",
        "required_documents": [
            "Aadhaar & PAN",
            "Detailed Project Report (DPR)",
            "Educational / EDP training certificates (if applicable)",
        ],
        "application_process": "Apply online on the official PMEGP e-Portal.",
        "official_url": "https://pmegp.msme.gov.in/",
        "source_url": "https://pmegp.msme.gov.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active scheme / application window to be checked",
        "relevant_business_categories": ["New Manufacturing", "New Services"],
        "preliminary_match_status": "review_needed",
        "preliminary_match_note": "PMEGP is principally for setting up NEW micro-enterprise projects, not automatically an existing retail grocery shop.",
    },
    {
        "id": "scheme-pmfme",
        "name": "Pradhan Mantri Formalisation of Micro Food Processing Enterprises (PMFME)",
        "ministry": "Ministry of Food Processing Industries (MoFPI)",
        "category": "Food Processing",
        "description": "Supports upgradation and formalisation of micro food-processing enterprises through credit-linked capital subsidy, branding, and technical support.",
        "target_beneficiaries": "Existing or new micro food-processing units (e.g., spice grinding, flour mill, pickle/papad manufacturing, dairy processing).",
        "eligibility": "Enterprises actively engaged in eligible food processing activities (pure retail grocery trading without processing does not qualify).",
        "potential_benefits": "Credit-linked subsidy and capacity-building support for qualifying food-processing units.",
        "required_documents": [
            "Udyam Registration & FSSAI registration/license",
            "KYC & bank details",
            "Food processing project proposal",
        ],
        "application_process": "Check current state nodal agency window and apply via the official MoFPI / PMFME portal.",
        "official_url": "https://mofpi.gov.in/schemes/pmfme",
        "source_url": "https://mofpi.gov.in/schemes/pmfme",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active scheme / application window to be checked",
        "relevant_business_categories": ["Food Processing"],
        "preliminary_match_status": "review_needed",
        "preliminary_match_note": "Relevant primarily to eligible food-processing units; an ordinary grocery retailer without food-processing activity may not qualify.",
    },
    {
        "id": "scheme-vishwakarma",
        "name": "PM Vishwakarma Scheme",
        "ministry": "Ministry of MSME, Government of India",
        "category": "Artisan & Craft Support",
        "description": "End-to-end support for traditional artisans and craftspeople across 18 designated trades including carpentry, tailoring, blacksmithing, and pottery.",
        "target_beneficiaries": "Self-employed traditional artisans and craftspeople working with hands and tools in designated trades.",
        "eligibility": "Restricted to 18 notified traditional artisan/craft trades; general retail shopkeeping is not a covered trade.",
        "potential_benefits": "Skill training, toolkit incentive, and collateral-free credit support for eligible artisans.",
        "required_documents": [
            "Aadhaar Card",
            "Mobile number & Bank details",
            "Ration card / family details",
        ],
        "application_process": "Register through Common Service Centres (CSC) on the PM Vishwakarma portal.",
        "official_url": "https://pmvishwakarma.gov.in/",
        "source_url": "https://pmvishwakarma.gov.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active scheme / application window to be checked",
        "relevant_business_categories": ["Traditional Artisans"],
        "preliminary_match_status": "review_needed",
        "preliminary_match_note": "Applies only to 18 designated traditional artisan trades, not general grocery retailing.",
    },
    {
        "id": "scheme-zed",
        "name": "MSME Sustainable (ZED) Certification Scheme",
        "ministry": "Ministry of MSME, Government of India",
        "category": "Quality & Sustainability Certification",
        "description": "Encourages manufacturing MSMEs to adopt Zero Defect Zero Effect practices with Bronze, Silver, and Gold certification tiers and certification cost subsidies.",
        "target_beneficiaries": "Udyam-registered manufacturing MSMEs.",
        "eligibility": "Requires active Udyam Registration in the manufacturing sector.",
        "potential_benefits": "Subsidy on ZED certification cost and quality/environmental compliance recognition.",
        "required_documents": [
            "Udyam Registration (Manufacturing NIC code)",
            "ZED Pledge confirmation",
        ],
        "application_process": "Take the ZED Pledge and apply online on zed.msme.gov.in.",
        "official_url": "https://zed.msme.gov.in/",
        "source_url": "https://zed.msme.gov.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active / Applications available",
        "relevant_business_categories": ["Manufacturing"],
        "preliminary_match_status": "review_needed",
        "preliminary_match_note": "Designed for Udyam-registered manufacturing MSMEs; pure retail grocery stores are generally not eligible.",
    },
    {
        "id": "scheme-gujarat-ic",
        "name": "Gujarat MSME & Industries Commissionerate Schemes",
        "ministry": "Industries & Mines Department, Government of Gujarat",
        "category": "Gujarat State MSME Portal",
        "description": "Official portal for Gujarat state MSME policies, Government Resolutions (GRs), Market Development Assistance, and technology/digitalization support.",
        "target_beneficiaries": "Gujarat-based manufacturing, value-addition, and specified service MSMEs.",
        "eligibility": "Core industrial capital/interest subsidies target manufacturing & specified services; pure B2C retail trading is generally excluded unless covered by a specific GR.",
        "potential_benefits": "Access to official Gujarat GRs, Market Development Assistance, and state-level MSME support programs.",
        "required_documents": [
            "Udyam Registration (Gujarat)",
            "PAN, GSTIN & Business address proof",
        ],
        "application_process": "Please verify active scheme windows and Government Resolutions directly on the official Gujarat Industries Commissionerate portal.",
        "official_url": "https://ic.gujarat.gov.in/",
        "source_url": "https://msme.gujarat.gov.in/",
        "last_verified_at": "2026-11-30",
        "availability_status": "Active scheme / application window to be checked",
        "relevant_business_categories": ["Manufacturing", "Services", "MSMEs in Gujarat"],
        "preliminary_match_status": "review_needed",
        "preliminary_match_note": "Verify on official portal: standard Gujarat industrial subsidies exclude standalone retail shops, though specific digital or vendor programs may apply.",
    },
]


def search_government_schemes_tool(db: Session, bid: int, query: str = "", language: str = "en") -> dict:
    from app.services.i18n_content import localize_scheme

    biz = db.query(Business).filter(Business.id == bid).first() if bid and bid > 0 else None
    q = (query or "").casefold()
    matched = [
        s for s in VERIFIED_SCHEMES
        if not q or any(
            w in (s["name"] + " " + s["description"] + " " + s["category"] + " " + s["ministry"]).casefold()
            for w in q.split() if len(w) > 2
        )
    ] or VERIFIED_SCHEMES

    localized_items = [localize_scheme(s, language) for s in matched]

    return {
        "tool": "search_government_schemes",
        "status": "ok",
        "business_name": biz.name if biz else None,
        "business_state": biz.state if biz else "Gujarat",
        "items": localized_items,
        "sources": [
            {"label": s["name"], "url": s["official_url"], "last_verified_at": s["last_verified_at"]}
            for s in localized_items[:5]
        ],
        "evidence": [
            {"label": "Disclaimer", "detail": "Shows preliminary applicability only; verify current window and eligibility on the official government portal."},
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

def create_party_draft_tool(
    db: Session,
    bid: int,
    party_type: str = "customer",
    party_name: Optional[str] = None,
    phone: Optional[str] = None,
    notes: str = "",
    lang: str = "en",
) -> dict:
    """Return a structured Customer or Supplier form draft for in-chat confirmation."""
    if not bid or bid <= 0:
        return _guest_notice(f"create_{party_type}")

    clean_type = "supplier" if party_type == "supplier" else "customer"
    missing = [] if (party_name or "").strip() else ["name"]
    draft_id = f"party-{clean_type}-{int(datetime.utcnow().timestamp() * 1000)}"
    draft = {
        "draft_id": draft_id,
        "form_type": clean_type,
        "module": "suppliers" if clean_type == "supplier" else "customers",
        "action_type": "open_form",
        "intent": f"create_{clean_type}",
        "party_type": clean_type,
        "name": (party_name or "").strip(),
        "phone": (phone or "").strip(),
        "email": "",
        "address": "",
        "notes": notes or "",
        "status": "needs_clarification" if missing else "pending_confirmation",
        "missing_fields": missing,
    }
    msg = _localized_msg(
        lang,
        hi=f"{'सप्लायर' if clean_type == 'supplier' else 'ग्राहक'} जोड़ने का फॉर्म नीचे तैयार है। कृपया विवरण जांचें और सेव करें।",
        gu=f"{'સપ્લાયર' if clean_type == 'supplier' else 'ગ્રાહક'} ઉમેરવાનું ફોર્મ નીચે તૈયાર છે. કૃપા કરીને વિગતો તપાસીને સેવ કરો.",
        en=f"I've opened the Add {clean_type.title()} form below. Please review and confirm to save.",
    )
    return {
        "tool": f"create_{clean_type}_draft",
        "status": draft["status"],
        "action_type": "open_form",
        "module": draft["module"],
        "message": msg,
        "summary": msg,
        "draft": draft,
    }


def create_product_draft_tool(
    db: Session,
    bid: int,
    product_name: Optional[str] = None,
    selling_price: Optional[Any] = None,
    cost_price: Optional[Any] = None,
    stock_qty: Optional[Any] = None,
    unit: str = "pcs",
    gst_rate: Optional[Any] = None,
    lang: str = "en",
) -> dict:
    """Return a structured Add Product form draft for in-chat confirmation."""
    if not bid or bid <= 0:
        return _guest_notice("create_product")

    missing = [] if (product_name or "").strip() else ["name"]
    draft_id = f"product-{int(datetime.utcnow().timestamp() * 1000)}"
    draft = {
        "draft_id": draft_id,
        "form_type": "product",
        "module": "products",
        "action_type": "open_form",
        "intent": "create_product",
        "name": (product_name or "").strip(),
        "category": "General",
        "selling_price": str(_dec(selling_price)) if selling_price else "",
        "cost_price": str(_dec(cost_price)) if cost_price else "",
        "stock_qty": str(_dec(stock_qty)) if stock_qty else "0",
        "unit": unit or "pcs",
        "gst_rate": str(_dec(gst_rate)) if gst_rate else "0",
        "low_stock_threshold": "5",
        "status": "needs_clarification" if missing else "pending_confirmation",
        "missing_fields": missing,
    }
    msg = _localized_msg(
        lang,
        hi="नया प्रोडक्ट जोड़ने का फॉर्म नीचे तैयार है। कृपया कीमत और स्टॉक जांचकर सेव करें।",
        gu="નવો પ્રોડક્ટ ઉમેરવાનું ફોર્મ નીચે તૈયાર છે. કૃપા કરીને કિંમત અને સ્ટોક તપાસીને સેવ કરો.",
        en="I've opened the Add Product form below. Please review the details and confirm to save.",
    )
    return {
        "tool": "create_product_draft",
        "status": draft["status"],
        "action_type": "open_form",
        "module": "products",
        "message": msg,
        "summary": msg,
        "draft": draft,
    }


def create_inventory_draft_tool(
    db: Session,
    bid: int,
    movement_type: str = "adjustment",
    product_name: Optional[str] = None,
    quantity: Optional[Any] = None,
    unit: Optional[str] = None,
    reason: str = "",
    lang: str = "en",
) -> dict:
    """Return a structured Inventory Stock Movement form draft for in-chat confirmation."""
    if not bid or bid <= 0:
        return _guest_notice("inventory_adjustment")

    resolved_prod = None
    if product_name:
        res = resolve_product_entity(db, bid, product_name)
        if res["status"] == "resolved":
            resolved_prod = res["product"]

    missing = []
    if not resolved_prod:
        missing.append("product_id")
    qty_val = _dec(quantity)
    if qty_val <= 0:
        missing.append("quantity")

    draft_id = f"inv-{int(datetime.utcnow().timestamp() * 1000)}"
    draft = {
        "draft_id": draft_id,
        "form_type": "inventory",
        "module": "inventory",
        "action_type": "open_form",
        "intent": f"stock_{movement_type}" if movement_type in ("in", "out") else "stock_adjustment",
        "product_id": resolved_prod.id if resolved_prod else None,
        "product_name": resolved_prod.name if resolved_prod else (product_name or ""),
        "current_stock": float(resolved_prod.stock_qty or 0) if resolved_prod else None,
        "movement_type": movement_type if movement_type in ("in", "out", "adjustment") else "adjustment",
        "quantity": str(qty_val) if qty_val > 0 else "",
        "unit": unit or (resolved_prod.unit if resolved_prod else "pcs"),
        "notes": reason or "",
        "date": date.today().isoformat(),
        "status": "needs_clarification" if missing else "pending_confirmation",
        "missing_fields": missing,
    }
    msg = _localized_msg(
        lang,
        hi="इन्वेंटरी स्टॉक अपडेट फॉर्म नीचे तैयार है। कृपया विवरण जांचकर कन्फर्म करें।",
        gu="ઇન્વેન્ટરી સ્ટોક અપડેટ ફોર્મ નીચે તૈયાર છે. કૃપા કરીને વિગતો તપાસીને કન્ફર્મ કરો.",
        en="I've opened the Inventory Stock Movement form below. Please review and confirm.",
    )
    return {
        "tool": "create_inventory_draft",
        "status": draft["status"],
        "action_type": "open_form",
        "module": "inventory",
        "message": msg,
        "summary": msg,
        "draft": draft,
    }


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
    missing_fields = list(payload.get("missing_fields") or [])
    orig_amount = _dec(payload.get("amount", 0))

    # Handle multi-turn unit_price clarification on pending item drafts
    if "unit_price" in missing_fields and new_amount is not None and _dec(new_amount) > 0:
        unit_price_val = _dec(new_amount)
        items = payload.get("items") or []
        total = Decimal("0.00")
        for it in items:
            if it.get("unit_price") is None:
                it["unit_price"] = float(unit_price_val)
                line_total = (_dec(it.get("quantity", 1)) * unit_price_val).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                it["line_total"] = float(line_total)
            total += _dec(it.get("line_total") or 0)
        payload["items"] = items
        payload["amount"] = str(total if total > 0 else unit_price_val)
        payload["missing_fields"] = [f for f in missing_fields if f != "unit_price"]
        if items:
            item_desc = ", ".join(
                f"{it['quantity']:g} {it['unit']} {it['product_name']} @ ₹{it['unit_price']:g}"
                for it in items
            )
            payload["description"] = f"{item_desc} ({payload.get('transaction_type', '').replace('_', ' ')})"
    else:
        if new_amount is not None and _dec(new_amount) > 0:
            orig_amount = _dec(new_amount)
            payload["missing_fields"] = [f for f in missing_fields if f != "amount"]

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

    final_missing = list(payload.get("missing_fields") or [])
    draft_status = "needs_clarification" if final_missing else "pending_confirmation"
    payload["missing_fields"] = final_missing

    draft.payload = json.dumps(payload, ensure_ascii=False)
    db.commit()
    db.refresh(draft)

    return {
        "tool": "apply_draft_correction",
        "status": draft_status,
        "draft": {
            "draft_id": draft.id,
            "status": draft_status,
            **payload,
        },
    }
