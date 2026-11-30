"""
Read-only Database-Grounded Business Intelligence Retrieval Tools.

All queries are strictly scoped to the authenticated business_id (bid),
sorted deterministically, and never fabricate missing records.
"""
from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal
from typing import Optional

from sqlalchemy.orm import Session

from app.models import (
    Invoice,
    InvoiceItem,
    Party,
    Payment,
    Product,
    StockMovement,
    Transaction,
)
from app.services.business_tools import (
    _compute_party_balances,
    _dec,
    _fmt_inr,
    _guest_notice,
    _localized_msg,
    _period_bounds,
)
from app.services.nlu_helpers import resolve_party_entity, resolve_product_entity


def get_party_full_details(db: Session, bid: int, party_name: Optional[str], lang: str = "en") -> dict:
    """Search across customers and suppliers for a party and return all DB records or clarify ambiguity."""
    if not bid or bid <= 0:
        return _guest_notice("get_party_full_details")

    if not party_name or not party_name.strip():
        msg = _localized_msg(
            lang,
            hi="कृपया बताएं कि आप किस ग्राहक या सप्लायर की जानकारी चाहते हैं?",
            gu="કૃપા કરીને જણાવો કે તમે કયા ગ્રાહક કે સપ્લાયરની વિગત જોવા માંગો છો?",
            en="Please specify which customer or supplier you would like details for.",
        )
        return {"tool": "get_party_full_details", "status": "needs_clarification", "missing_fields": ["party_name"], "message": msg, "summary": msg}

    res = resolve_party_entity(db, bid, party_name, expected_type=None)
    if res["status"] == "ambiguous":
        choices = ", ".join(f"{m['name']} ({m['party_type']})" for m in res["matches"])
        msg = _localized_msg(
            lang,
            hi=f"'{party_name}' नाम से एक से अधिक खाते मिले हैं: {choices}। कृपया बताएं कि आप किस ग्राहक या सप्लायर के बारे में पूछ रहे हैं?",
            gu=f"'{party_name}' નામના એકથી વધુ ખાતા મળ્યા છે: {choices}. કૃપા કરીને જણાવો કે તમે કયા ગ્રાહક કે સપ્લાયર વિશે પૂછો છો?",
            en=f"Multiple records match '{party_name}': {choices}. Please specify which customer or supplier you mean.",
        )
        return {"tool": "get_party_full_details", "status": "needs_clarification", "matches": res["matches"], "message": msg, "summary": msg}

    if res["status"] == "not_found":
        from app.services.business_tools import create_party_draft_tool

        party_form = create_party_draft_tool(
            db, bid, party_type="customer", party_name=party_name, lang=lang
        )
        msg = _localized_msg(
            lang,
            hi=f"आपके डेटाबेस में '{party_name}' नाम का कोई ग्राहक या सप्लायर नहीं मिला। क्या आप इन्हें नए ग्राहक के रूप में जोड़ना चाहते हैं? नीचे दिए गए फॉर्म से सीधे सेव कर सकते हैं।",
            gu=f"તમારા ડેટાબેઝમાં '{party_name}' નામનો કોઈ ગ્રાહક કે સપ્લાયર મળ્યો નથી. શું તમે તેમને નવા ગ્રાહક તરીકે ઉમેરવા માંગો છો? નીચેના ફોર્મથી સીધા સેવ કરી શકો છો.",
            en=f"No customer or supplier named '{party_name}' was found in your database. Would you like to add them? You can save them directly using the form below.",
        )
        return {
            "tool": "get_party_full_details",
            "status": "not_found",
            "action_type": "open_form",
            "module": "customers",
            "message": msg,
            "summary": msg,
            "draft": party_form.get("draft"),
            "action_route": "/app/customers",
            "action_label": "Open Customers",
        }

    party = res["party"]
    ptype = (party.party_type or "customer").lower()
    balances = _compute_party_balances(db, bid, ptype)
    bal_row = next((b for b in balances if b["party_id"] == party.id), None)
    outstanding = (
        bal_row["payable"] if ptype == "supplier" else bal_row["receivable"]
    ) if bal_row else Decimal("0.00")

    txs = (
        db.query(Transaction)
        .filter(Transaction.business_id == bid, Transaction.party_id == party.id)
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .limit(15)
        .all()
    )
    invs = (
        db.query(Invoice)
        .filter(Invoice.business_id == bid, Invoice.party_id == party.id)
        .order_by(Invoice.invoice_date.desc(), Invoice.created_at.desc())
        .limit(5)
        .all()
    )

    rows = [
        [
            t.transaction_date.isoformat() if t.transaction_date else "-",
            t.transaction_type.replace("_", " ").title(),
            (t.description or "-")[:45],
            _fmt_inr(_dec(t.amount)),
        ]
        for t in txs[:10]
    ]
    bal_label = "Payable Balance" if ptype == "supplier" else "Pending Udhaar (Receivable)"
    route_base = "suppliers" if ptype == "supplier" else "customers"
    summary = _localized_msg(
        lang,
        hi=f"{party.name} ({'सप्लायर' if ptype == 'supplier' else 'ग्राहक'}): कुल {len(txs)} एंट्री दर्ज हैं और बकाया राशि {_fmt_inr(outstanding)} है।",
        gu=f"{party.name} ({'સપ્લાયર' if ptype == 'supplier' else 'ગ્રાહક'}): કુલ {len(txs)} એન્ટ્રી નોંધાયેલી છે અને બાકી રકમ {_fmt_inr(outstanding)} છે.",
        en=f"{party.name} ({ptype.title()}): {len(txs)} recorded entries with balance {_fmt_inr(outstanding)}.",
    )

    return {
        "tool": "get_party_full_details",
        "status": "ok",
        "party_id": party.id,
        "party_name": party.name,
        "party_type": ptype,
        "phone": party.phone or "-",
        "notes": party.notes or "",
        "transaction_count": len(txs),
        "invoice_count": len(invs),
        "outstanding_balance": str(outstanding),
        "summary": summary,
        "kpis": [
            {"label": f"{ptype.title()} Name", "value": party.name},
            {"label": "Phone", "value": party.phone or "-"},
            {"label": bal_label, "value": _fmt_inr(outstanding)},
            {"label": "Total Entries", "value": str(len(txs))},
        ],
        "table": {"columns": ["Date", "Type", "Description", "Amount"], "rows": rows} if rows else None,
        "action_route": f"/app/{route_base}/{party.id}",
        "action_label": f"Open {party.name} Ledger",
    }


def _resolve_customer_or_clarify(db: Session, bid: int, party_name: Optional[str], lang: str):
    if not party_name:
        return None, {
            "tool": "customer_lookup",
            "status": "needs_clarification",
            "missing_fields": ["party_name"],
            "message": _localized_msg(
                lang,
                hi="कृपया ग्राहक का नाम बताएं।",
                gu="કૃપા કરીને ગ્રાહકનું નામ જણાવો.",
                en="Please specify the customer name.",
            ),
        }
    res = resolve_party_entity(db, bid, party_name, expected_type="customer")
    if res["status"] == "resolved":
        return res["party"], None
    if res["status"] == "ambiguous":
        names = ", ".join(m["name"] for m in res["matches"])
        return None, {
            "tool": "customer_lookup",
            "status": "needs_clarification",
            "matches": res["matches"],
            "message": _localized_msg(
                lang,
                hi=f"'{party_name}' नाम से एक से अधिक ग्राहक मिले: {names}। कृपया सही नाम बताएं।",
                gu=f"'{party_name}' નામના એકથી વધુ ગ્રાહકો મળ્યા: {names}. કૃપા કરીને સાચું નામ જણાવો.",
                en=f"Multiple customers match '{party_name}': {names}. Please specify which one.",
            ),
        }
    return None, {
        "tool": "customer_lookup",
        "status": "not_found",
        "message": _localized_msg(
            lang,
            hi=f"मुझे '{party_name}' नाम का कोई ग्राहक डेटाबेस में नहीं मिला।",
            gu=f"ડેટાબેઝમાં '{party_name}' નામનો કોઈ ગ્રાહક મળ્યો નથી.",
            en=f"No customer matching '{party_name}' was found in your records.",
        ),
        "action_route": "/app/customers",
        "action_label": "Open Customers",
    }


def _resolve_supplier_or_clarify(db: Session, bid: int, party_name: Optional[str], lang: str):
    if not party_name:
        return None, {
            "tool": "supplier_lookup",
            "status": "needs_clarification",
            "missing_fields": ["party_name"],
            "message": _localized_msg(
                lang,
                hi="कृपया सप्लायर का नाम बताएं।",
                gu="કૃપા કરીને સપ્લાયરનું નામ જણાવો.",
                en="Please specify the supplier name.",
            ),
        }
    res = resolve_party_entity(db, bid, party_name, expected_type="supplier")
    if res["status"] == "resolved":
        return res["party"], None
    if res["status"] == "ambiguous":
        names = ", ".join(m["name"] for m in res["matches"])
        return None, {
            "tool": "supplier_lookup",
            "status": "needs_clarification",
            "matches": res["matches"],
            "message": _localized_msg(
                lang,
                hi=f"'{party_name}' नाम से एक से अधिक सप्लायर मिले: {names}। कृपया सही नाम बताएं।",
                gu=f"'{party_name}' નામના એકથી વધુ સપ્લાયર મળ્યા: {names}. કૃપા કરીને સાચું નામ જણાવો.",
                en=f"Multiple suppliers match '{party_name}': {names}. Please specify which one.",
            ),
        }
    return None, {
        "tool": "supplier_lookup",
        "status": "not_found",
        "message": _localized_msg(
            lang,
            hi=f"मुझे '{party_name}' नाम का कोई सप्लायर डेटाबेस में नहीं मिला।",
            gu=f"ડેટાબેઝમાં '{party_name}' નામનો કોઈ સપ્લાયર મળ્યો નથી.",
            en=f"No supplier matching '{party_name}' was found in your records.",
        ),
        "action_route": "/app/suppliers",
        "action_label": "Open Suppliers",
    }


# ---------------------------------------------------------------------------
# Customer Intelligence
# ---------------------------------------------------------------------------

def get_customer_last_sale(db: Session, bid: int, party_name: Optional[str], lang: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_customer_last_sale")

    party, err = _resolve_customer_or_clarify(db, bid, party_name, lang)
    if err:
        return err

    latest_tx = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.party_id == party.id,
            Transaction.transaction_type.in_(["cash_sale", "credit_sale"]),
        )
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .first()
    )

    latest_inv = (
        db.query(Invoice)
        .filter(Invoice.business_id == bid, Invoice.party_id == party.id)
        .order_by(Invoice.invoice_date.desc(), Invoice.created_at.desc())
        .first()
    )

    if not latest_tx and not latest_inv:
        msg = _localized_msg(
            lang,
            hi=f"मुझे {party.name} के नाम से कोई बिक्री रिकॉर्ड नहीं मिला।",
            gu=f"મને {party.name} ના નામે કોઈ વેચાણ રેકોર્ડ મળ્યો નથી.",
            en=f"No sales records were found for {party.name}.",
        )
        return {
            "tool": "get_customer_last_sale",
            "status": "no_data",
            "party_id": party.id,
            "party_name": party.name,
            "message": msg,
            "summary": msg,
            "action_route": f"/app/customers/{party.id}",
            "action_label": f"Open {party.name} Ledger",
        }

    balances = _compute_party_balances(db, bid, "customer")
    outstanding = next((b["receivable"] for b in balances if b["party_id"] == party.id), Decimal("0.00"))

    inv_items = []
    if latest_inv and (not latest_tx or (latest_inv.invoice_date and latest_tx.transaction_date and latest_inv.invoice_date >= latest_tx.transaction_date)):
        items = db.query(InvoiceItem).filter(InvoiceItem.invoice_id == latest_inv.id).all()
        inv_items = [
            f"{float(it.quantity):g} x {it.name} @ {_fmt_inr(_dec(it.unit_price))}"
            for it in items
        ]

    if latest_tx:
        sale_date = latest_tx.transaction_date.isoformat() if latest_tx.transaction_date else "-"
        sale_amt = _dec(latest_tx.amount)
        sale_type_label = "Credit Sale (Udhaar)" if latest_tx.transaction_type == "credit_sale" else "Cash Sale"
        sale_desc = latest_tx.description or (", ".join(inv_items) if inv_items else sale_type_label)
        payments = (
            db.query(Payment)
            .filter(Payment.business_id == bid, Payment.transaction_id == latest_tx.id)
            .all()
        )
        paid_amt = sum((_dec(p.amount) for p in payments), Decimal("0.00"))
        pay_mode = payments[-1].mode if payments else ("credit" if latest_tx.transaction_type == "credit_sale" else "cash")
    else:
        sale_date = latest_inv.invoice_date.isoformat() if latest_inv.invoice_date else "-"
        sale_amt = _dec(latest_inv.total)
        sale_type_label = f"Invoice {latest_inv.invoice_number}"
        sale_desc = ", ".join(inv_items) or latest_inv.notes or sale_type_label
        paid_amt = sale_amt if latest_inv.status == "paid" else Decimal("0.00")
        pay_mode = "paid" if latest_inv.status == "paid" else latest_inv.status

    rows = [[sale_date, sale_type_label, sale_desc, _fmt_inr(sale_amt), pay_mode]]
    return {
        "tool": "get_customer_last_sale",
        "status": "ok",
        "party_id": party.id,
        "party_name": party.name,
        "sale_date": sale_date,
        "amount": str(sale_amt),
        "paid_amount": str(paid_amt),
        "payment_mode": pay_mode,
        "description": sale_desc,
        "items": inv_items,
        "outstanding_balance": str(outstanding),
        "kpis": [
            {"label": "Customer", "value": party.name},
            {"label": "Last Sale Date", "value": sale_date},
            {"label": "Sale Amount", "value": _fmt_inr(sale_amt)},
            {"label": "Current Outstanding", "value": _fmt_inr(outstanding)},
        ],
        "table": {"columns": ["Date", "Type", "Details", "Amount", "Mode"], "rows": rows},
        "action_route": f"/app/customers/{party.id}",
        "action_label": f"Open {party.name} Ledger",
    }


def get_customer_sales_history(db: Session, bid: int, party_name: Optional[str], period: str = "all", lang: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_customer_sales_history")

    party, err = _resolve_customer_or_clarify(db, bid, party_name, lang)
    if err:
        return err

    q = db.query(Transaction).filter(
        Transaction.business_id == bid,
        Transaction.party_id == party.id,
        Transaction.transaction_type.in_(["cash_sale", "credit_sale", "customer_payment", "sales_return"]),
    )
    if period in ("today", "week", "month", "last_month"):
        start, end, label = _period_bounds(period)
        q = q.filter(Transaction.transaction_date >= start, Transaction.transaction_date <= end)
    else:
        label = "All Time"

    txs = q.order_by(Transaction.transaction_date.desc(), Transaction.id.desc()).limit(15).all()
    if not txs:
        msg = _localized_msg(
            lang,
            hi=f"{party.name} के लिए ({label}) कोई लेन-देन रिकॉर्ड नहीं मिला।",
            gu=f"{party.name} માટે ({label}) કોઈ વ્યવહાર રેકોર્ડ મળ્યો નથી.",
            en=f"No transactions found for {party.name} ({label}).",
        )
        return {
            "tool": "get_customer_sales_history",
            "status": "no_data",
            "party_id": party.id,
            "party_name": party.name,
            "message": msg,
            "summary": msg,
            "action_route": f"/app/customers/{party.id}",
            "action_label": f"Open {party.name} Ledger",
        }

    total_sales = sum(
        (_dec(t.amount) for t in txs if t.transaction_type in ("cash_sale", "credit_sale")),
        Decimal("0.00"),
    )
    total_paid = sum(
        (_dec(t.amount) for t in txs if t.transaction_type == "customer_payment"),
        Decimal("0.00"),
    )
    balances = _compute_party_balances(db, bid, "customer")
    outstanding = next((b["receivable"] for b in balances if b["party_id"] == party.id), Decimal("0.00"))
    rows = [
        [
            t.transaction_date.isoformat() if t.transaction_date else "-",
            t.transaction_type.replace("_", " ").title(),
            (t.description or "-")[:45],
            _fmt_inr(_dec(t.amount)),
        ]
        for t in txs[:10]
    ]
    return {
        "tool": "get_customer_sales_history",
        "status": "ok",
        "party_id": party.id,
        "party_name": party.name,
        "period": label,
        "kpis": [
            {"label": "Customer", "value": party.name},
            {"label": f"Sales ({label})", "value": _fmt_inr(total_sales)},
            {"label": "Payments Logged", "value": _fmt_inr(total_paid)},
            {"label": "Current Outstanding", "value": _fmt_inr(outstanding)},
        ],
        "table": {"columns": ["Date", "Type", "Description", "Amount"], "rows": rows},
        "action_route": f"/app/customers/{party.id}",
        "action_label": f"Open {party.name} Ledger",
    }


def get_customer_payment_history(db: Session, bid: int, party_name: Optional[str], lang: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_customer_payment_history")

    party, err = _resolve_customer_or_clarify(db, bid, party_name, lang)
    if err:
        return err

    direct_payments = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.party_id == party.id,
            Transaction.transaction_type == "customer_payment",
        )
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .limit(10)
        .all()
    )
    linked_payments = (
        db.query(Payment, Transaction)
        .join(Transaction, Transaction.id == Payment.transaction_id)
        .filter(Payment.business_id == bid, Transaction.party_id == party.id)
        .order_by(Payment.payment_date.desc(), Payment.id.desc())
        .limit(10)
        .all()
    )

    entries = []
    for t in direct_payments:
        entries.append((t.transaction_date, t.id, _dec(t.amount), "cash/upi", t.description or "Customer payment"))
    for p, t in linked_payments:
        entries.append((p.payment_date, p.id, _dec(p.amount), p.mode or "cash", f"Against {t.description or 'credit sale'}"))
    entries.sort(key=lambda x: (x[0] or date.min, x[1]), reverse=True)

    if not entries:
        msg = _localized_msg(
            lang,
            hi=f"{party.name} से अभी तक कोई भुगतान (payment) रिकॉर्ड नहीं मिला।",
            gu=f"{party.name} તરફથી હજી સુધી કોઈ ચુકવણી (payment) રેકોર્ડ મળ્યો નથી.",
            en=f"No payment records were found from {party.name}.",
        )
        return {
            "tool": "get_customer_payment_history",
            "status": "no_data",
            "party_id": party.id,
            "party_name": party.name,
            "message": msg,
            "summary": msg,
            "action_route": f"/app/customers/{party.id}",
            "action_label": f"Open {party.name} Ledger",
        }

    latest_date, _, latest_amt, latest_mode, _ = entries[0]
    total_rec = sum((e[2] for e in entries), Decimal("0.00"))
    rows = [[d.isoformat() if d else "-", _fmt_inr(amt), mode, desc[:40]] for d, _, amt, mode, desc in entries[:10]]
    return {
        "tool": "get_customer_payment_history",
        "status": "ok",
        "party_id": party.id,
        "party_name": party.name,
        "last_payment_date": latest_date.isoformat() if latest_date else "-",
        "last_payment_amount": str(latest_amt),
        "kpis": [
            {"label": "Customer", "value": party.name},
            {"label": "Last Payment Date", "value": latest_date.isoformat() if latest_date else "-"},
            {"label": "Last Payment Amount", "value": _fmt_inr(latest_amt)},
            {"label": "Recent Payments Total", "value": _fmt_inr(total_rec)},
        ],
        "table": {"columns": ["Date", "Amount", "Mode", "Notes"], "rows": rows},
        "action_route": f"/app/customers/{party.id}",
        "action_label": f"Open {party.name} Ledger",
    }


# ---------------------------------------------------------------------------
# Supplier Intelligence
# ---------------------------------------------------------------------------

def get_supplier_last_purchase(db: Session, bid: int, party_name: Optional[str], lang: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_supplier_last_purchase")

    party, err = _resolve_supplier_or_clarify(db, bid, party_name, lang)
    if err:
        return err

    txs = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.party_id == party.id,
            Transaction.transaction_type.in_(["cash_purchase", "credit_purchase", "supplier_payment"]),
        )
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .limit(10)
        .all()
    )
    if not txs:
        msg = _localized_msg(
            lang,
            hi=f"मुझे {party.name} से कोई खरीद रिकॉर्ड नहीं मिला।",
            gu=f"મને {party.name} પાસેથી કોઈ ખરીદી રેકોર્ડ મળ્યો નથી.",
            en=f"No purchase records were found for supplier {party.name}.",
        )
        return {"tool": "get_supplier_last_purchase", "status": "no_data", "party_name": party.name, "message": msg, "summary": msg}

    balances = _compute_party_balances(db, bid, "supplier")
    payable = next((b["payable"] for b in balances if b["party_id"] == party.id), Decimal("0.00"))
    latest = txs[0]
    rows = [
        [t.transaction_date.isoformat() if t.transaction_date else "-", t.transaction_type.replace("_", " ").title(), (t.description or "-")[:40], _fmt_inr(_dec(t.amount))]
        for t in txs
    ]
    return {
        "tool": "get_supplier_last_purchase",
        "status": "ok",
        "party_id": party.id,
        "party_name": party.name,
        "last_date": latest.transaction_date.isoformat() if latest.transaction_date else "-",
        "last_amount": str(_dec(latest.amount)),
        "payable_balance": str(payable),
        "kpis": [
            {"label": "Supplier", "value": party.name},
            {"label": "Last Activity", "value": latest.transaction_date.isoformat() if latest.transaction_date else "-"},
            {"label": "Last Amount", "value": _fmt_inr(_dec(latest.amount))},
            {"label": "Outstanding Payable", "value": _fmt_inr(payable)},
        ],
        "table": {"columns": ["Date", "Type", "Details", "Amount"], "rows": rows},
        "action_route": f"/app/suppliers/{party.id}",
        "action_label": f"Open {party.name} Ledger",
    }


# ---------------------------------------------------------------------------
# Sales, Purchases, Inventory & Invoices Intelligence
# ---------------------------------------------------------------------------

def get_latest_sales_tool(db: Session, bid: int, limit: int = 10, lang: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_latest_sales")

    txs = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.transaction_type.in_(["cash_sale", "credit_sale"]),
        )
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .limit(limit)
        .all()
    )
    if not txs:
        msg = _localized_msg(lang, "अभी तक कोई बिक्री दर्ज नहीं है।", "હજી સુધી કોઈ વેચાણ નોંધાયેલ નથી.", "No sales transactions recorded yet.")
        return {"tool": "get_latest_sales", "status": "no_data", "message": msg, "summary": msg}

    party_map = {p.id: p.name for p in db.query(Party).filter(Party.business_id == bid).all()}
    total = sum((_dec(t.amount) for t in txs), Decimal("0.00"))
    rows = [
        [
            t.transaction_date.isoformat() if t.transaction_date else "-",
            party_map.get(t.party_id, "Walk-in"),
            t.transaction_type.replace("_", " ").title(),
            _fmt_inr(_dec(t.amount)),
        ]
        for t in txs
    ]
    return {
        "tool": "get_latest_sales",
        "status": "ok",
        "kpis": [
            {"label": "Recent Sales Shown", "value": str(len(txs))},
            {"label": "Total Value", "value": _fmt_inr(total)},
        ],
        "table": {"columns": ["Date", "Customer", "Type", "Amount"], "rows": rows},
        "action_route": "/app/transactions",
        "action_label": "Open Transactions",
    }


def get_purchase_summary_tool(db: Session, bid: int, period: str = "month", lang: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_purchase_summary")

    start, end, label = _period_bounds(period)
    txs = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.transaction_type.in_(["cash_purchase", "credit_purchase"]),
            Transaction.transaction_date >= start,
            Transaction.transaction_date <= end,
        )
        .order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .all()
    )
    total = sum((_dec(t.amount) for t in txs), Decimal("0.00"))
    party_map = {p.id: p.name for p in db.query(Party).filter(Party.business_id == bid).all()}
    rows = [
        [t.transaction_date.isoformat(), party_map.get(t.party_id, "Supplier"), (t.description or "-")[:35], _fmt_inr(_dec(t.amount))]
        for t in txs[:10]
    ]
    return {
        "tool": "get_purchase_summary",
        "status": "ok" if txs else "no_data",
        "period": label,
        "kpis": [
            {"label": f"Purchases ({label})", "value": _fmt_inr(total)},
            {"label": "Purchase Entries", "value": str(len(txs))},
        ],
        "table": {"columns": ["Date", "Supplier", "Description", "Amount"], "rows": rows} if rows else None,
        "action_route": "/app/transactions",
        "action_label": "Open Transactions",
    }


def get_stock_movement_history_tool(db: Session, bid: int, product_name: Optional[str] = None, lang: str = "en") -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_stock_movement_history")

    q = db.query(StockMovement).filter(StockMovement.business_id == bid)
    prod_map = {p.id: p for p in db.query(Product).filter(Product.business_id == bid).all()}
    if product_name:
        res = resolve_product_entity(db, bid, product_name)
        if res["status"] == "resolved":
            q = q.filter(StockMovement.product_id == res["product"].id)

    moves = q.order_by(StockMovement.created_at.desc(), StockMovement.id.desc()).limit(15).all()
    if not moves:
        msg = _localized_msg(lang, "कोई स्टॉक मूवमेंट रिकॉर्ड नहीं मिला।", "કોઈ સ્ટોક મૂવમેન્ટ રેકોર્ડ મળ્યો નથી.", "No stock movement history found.")
        return {"tool": "get_stock_movement_history", "status": "no_data", "message": msg, "summary": msg}

    rows = [
        [
            m.created_at.date().isoformat() if m.created_at else "-",
            prod_map[m.product_id].name if m.product_id in prod_map else f"#{m.product_id}",
            m.movement_type.upper(),
            f"{float(m.quantity):g}",
            (m.notes or "-")[:35],
        ]
        for m in moves[:10]
    ]
    return {
        "tool": "get_stock_movement_history",
        "status": "ok",
        "kpis": [{"label": "Movements Shown", "value": str(len(moves))}],
        "table": {"columns": ["Date", "Product", "Type", "Qty", "Notes"], "rows": rows},
        "action_route": "/app/products",
        "action_label": "Open Inventory",
    }


def get_invoice_history_tool(
    db: Session,
    bid: int,
    customer_name: Optional[str] = None,
    unpaid_only: bool = False,
    lang: str = "en",
) -> dict:
    if not bid or bid <= 0:
        return _guest_notice("get_invoice_history")

    q = db.query(Invoice).filter(Invoice.business_id == bid)
    if customer_name:
        party, err = _resolve_customer_or_clarify(db, bid, customer_name, lang)
        if err and err["status"] == "ambiguous":
            return err
        if party:
            q = q.filter(Invoice.party_id == party.id)
        else:
            q = q.filter(Invoice.customer_name.ilike(f"%{customer_name.strip()}%"))
    if unpaid_only:
        q = q.filter(Invoice.status.in_(["draft", "issued"]))

    invs = q.order_by(Invoice.invoice_date.desc(), Invoice.created_at.desc()).limit(15).all()
    if not invs:
        msg = _localized_msg(lang, "कोई इनवॉइस रिकॉर्ड नहीं मिला।", "કોઈ ઇન્વોઇસ રેકોર્ડ મળ્યો નથી.", "No matching invoices found.")
        return {"tool": "get_invoice_history", "status": "no_data", "message": msg, "summary": msg, "action_route": "/app/invoices", "action_label": "Open Invoices"}

    total = sum((_dec(i.total) for i in invs), Decimal("0.00"))
    rows = [
        [i.invoice_number, i.customer_name, i.invoice_date.isoformat() if i.invoice_date else "-", _fmt_inr(_dec(i.total)), i.status.title()]
        for i in invs[:10]
    ]
    return {
        "tool": "get_invoice_history",
        "status": "ok",
        "kpis": [
            {"label": "Invoices Found", "value": str(len(invs))},
            {"label": "Total Invoice Value", "value": _fmt_inr(total)},
        ],
        "table": {"columns": ["Invoice #", "Customer", "Date", "Total", "Status"], "rows": rows},
        "action_route": "/app/invoices",
        "action_label": "Open Invoices",
    }
