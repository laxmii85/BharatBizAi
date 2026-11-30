from __future__ import annotations

from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Party, Transaction, User
from app.security import business_id, current_user
from app.services.business_tools import _compute_party_balances

router = APIRouter(prefix="/parties", tags=["Khata"])


class PartyIn(BaseModel):
    name: str
    phone: Optional[str] = None
    party_type: str = "customer"
    notes: Optional[str] = None


@router.post("")
def create(x: PartyIn, db: Session = Depends(get_db), u: User = Depends(current_user)):
    if x.party_type not in ("customer", "supplier", "both"):
        raise HTTPException(422, "Invalid party type")
    p = Party(business_id=business_id(u, db), **x.model_dump())
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


@router.get("")
def listing(
    type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    bid = business_id(u, db)
    balances = {b["party_id"]: b for b in _compute_party_balances(db, bid)}
    parties = db.query(Party).filter_by(business_id=bid).order_by(Party.name.asc()).all()

    results = []
    q = (search or "").strip().casefold()
    for p in parties:
        if type and p.party_type not in (type, "both"):
            continue
        if q and q not in p.name.casefold() and q not in (p.phone or "").casefold():
            continue
        b = balances.get(p.id, {})
        bal = b.get("payable", Decimal("0")) if p.party_type == "supplier" else b.get("receivable", Decimal("0"))
        results.append({
            "id": p.id,
            "business_id": p.business_id,
            "name": p.name,
            "phone": p.phone,
            "party_type": p.party_type,
            "notes": p.notes,
            "outstanding_balance": float(bal),
            "last_transaction_date": b.get("last_transaction_date"),
        })
    return results


@router.get("/{pid}/ledger")
def ledger(pid: int, db: Session = Depends(get_db), u: User = Depends(current_user)):
    bid = business_id(u, db)
    p = db.query(Party).filter_by(id=pid, business_id=bid).first()
    if not p:
        raise HTTPException(404, "Party not found")
    txs = (
        db.query(Transaction)
        .filter_by(party_id=pid, business_id=bid)
        .order_by(Transaction.transaction_date.asc(), Transaction.id.asc())
        .all()
    )
    running = Decimal("0.00")
    entries = []
    for t in txs:
        amt = Decimal(str(t.amount))
        debit = amt if t.transaction_type in ("credit_sale", "credit_purchase") else Decimal("0.00")
        credit = amt if t.transaction_type in ("customer_payment", "supplier_payment") else Decimal("0.00")
        running += debit - credit
        entries.append({
            "id": t.id,
            "transaction_id": t.id,
            "date": t.transaction_date.isoformat(),
            "type": t.transaction_type,
            "amount": str(t.amount),
            "debit": float(debit),
            "credit": float(credit),
            "running_balance": float(max(Decimal("0.00"), running)),
            "payment_mode": "credit" if debit > 0 else "cash",
            "description": t.description,
        })
    return {"party": p.name, "outstanding_balance": float(max(Decimal("0.00"), running)), "entries": entries}
