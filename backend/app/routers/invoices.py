"""
Invoices & Billing router for BharatBiz AI (deterministic Decimal math).
"""
from __future__ import annotations

from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Invoice, InvoiceItem, Party, User
from app.security import business_id, current_user

router = APIRouter(prefix="/invoices", tags=["Invoices & Billing"])

TWO_PLACES = Decimal("0.01")


class InvoiceItemIn(BaseModel):
    name: str
    product_id: Optional[int] = None
    quantity: Decimal = Field(gt=0, default=Decimal("1"))
    unit_price: Decimal = Field(ge=0)
    tax_rate: Decimal = Field(ge=0, le=28, default=Decimal("0"))


class InvoiceCreateIn(BaseModel):
    customer_name: str
    customer_phone: Optional[str] = None
    party_id: Optional[int] = None
    invoice_date: date = date.today()
    status: str = "issued"
    notes: str = ""
    items: list[InvoiceItemIn]


def _serialize_invoice(inv: Invoice, items: list[InvoiceItem]) -> dict:
    return {
        "id": inv.id,
        "invoice_number": inv.invoice_number,
        "date": inv.invoice_date.isoformat() if inv.invoice_date else None,
        "customer_name": inv.customer_name,
        "customer_phone": inv.customer_phone,
        "status": inv.status,
        "subtotal": float(inv.subtotal or 0),
        "tax_amount": float(inv.tax_amount or 0),
        "total": float(inv.total or 0),
        "items": [
            {
                "id": it.id,
                "name": it.name,
                "quantity": float(it.quantity),
                "unit_price": float(it.unit_price),
                "tax_rate": float(it.tax_rate),
                "line_total": float(it.line_total),
            }
            for it in items
        ],
    }


@router.get("")
def list_invoices(db: Session = Depends(get_db), u: User = Depends(current_user)):
    bid = business_id(u, db)
    invs = db.query(Invoice).filter(Invoice.business_id == bid).order_by(Invoice.created_at.desc()).all()
    inv_ids = [i.id for i in invs]
    items_by_inv: dict[str, list[InvoiceItem]] = {}
    if inv_ids:
        for it in db.query(InvoiceItem).filter(InvoiceItem.invoice_id.in_(inv_ids)).all():
            items_by_inv.setdefault(it.invoice_id, []).append(it)
    return {"items": [_serialize_invoice(i, items_by_inv.get(i.id, [])) for i in invs]}


@router.post("")
def create_invoice(x: InvoiceCreateIn, db: Session = Depends(get_db), u: User = Depends(current_user)):
    bid = business_id(u, db)
    if not x.items:
        raise HTTPException(422, "At least one invoice item is required.")
    if x.status not in ("draft", "issued", "paid"):
        raise HTTPException(422, "Invalid invoice status.")
    if x.party_id and not db.query(Party).filter(Party.id == x.party_id, Party.business_id == bid).first():
        raise HTTPException(404, "Customer party not found.")

    subtotal = Decimal("0.00")
    tax_amount = Decimal("0.00")
    built_items: list[InvoiceItem] = []

    for raw in x.items:
        line_sub = (raw.quantity * raw.unit_price).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        line_tax = (line_sub * raw.tax_rate / Decimal("100")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        line_tot = (line_sub + line_tax).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        subtotal += line_sub
        tax_amount += line_tax
        built_items.append(
            InvoiceItem(
                product_id=raw.product_id,
                name=raw.name.strip(),
                quantity=raw.quantity,
                unit_price=raw.unit_price,
                tax_rate=raw.tax_rate,
                line_subtotal=line_sub,
                line_tax=line_tax,
                line_total=line_tot,
            )
        )

    grand_total = (subtotal + tax_amount).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    count = db.query(Invoice).filter(Invoice.business_id == bid).count()
    inv_num = f"INV-{x.invoice_date.year}-{count + 1:03d}"

    inv = Invoice(
        business_id=bid,
        party_id=x.party_id,
        invoice_number=inv_num,
        customer_name=x.customer_name.strip(),
        customer_phone=x.customer_phone,
        invoice_date=x.invoice_date,
        status=x.status,
        subtotal=subtotal,
        tax_amount=tax_amount,
        total=grand_total,
        notes=x.notes,
    )
    db.add(inv)
    db.flush()
    for it in built_items:
        it.invoice_id = inv.id
        db.add(it)
    db.commit()
    db.refresh(inv)
    return _serialize_invoice(inv, built_items)


@router.patch("/{invoice_id}/status")
def update_invoice_status(invoice_id: str, data: dict, db: Session = Depends(get_db), u: User = Depends(current_user)):
    bid = business_id(u, db)
    inv = db.query(Invoice).filter(Invoice.id == invoice_id, Invoice.business_id == bid).first()
    if not inv:
        raise HTTPException(404, "Invoice not found.")
    new_status = str(data.get("status", "")).strip()
    if new_status not in ("draft", "issued", "paid", "cancelled"):
        raise HTTPException(422, "Invalid status.")
    inv.status = new_status
    db.commit()
    items = db.query(InvoiceItem).filter(InvoiceItem.invoice_id == inv.id).all()
    return _serialize_invoice(inv, items)


@router.get("/{invoice_id}/pdf")
def export_invoice_pdf(invoice_id: str, db: Session = Depends(get_db), u: User = Depends(current_user)):
    from fpdf import FPDF  # type: ignore

    bid = business_id(u, db)
    inv = db.query(Invoice).filter(Invoice.id == invoice_id, Invoice.business_id == bid).first()
    if not inv:
        raise HTTPException(404, "Invoice not found.")
    items = db.query(InvoiceItem).filter(InvoiceItem.invoice_id == inv.id).all()

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, f"Invoice {inv.invoice_number}", ln=True)
    pdf.set_font("Helvetica", "", 11)
    pdf.cell(0, 7, f"Customer: {inv.customer_name.encode('latin-1', 'replace').decode('latin-1')}", ln=True)
    pdf.cell(0, 7, f"Date: {inv.invoice_date.isoformat()} | Status: {inv.status.upper()}", ln=True)
    pdf.ln(5)

    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(80, 8, "Item", border=1)
    pdf.cell(25, 8, "Qty", border=1)
    pdf.cell(30, 8, "Price", border=1)
    pdf.cell(20, 8, "GST%", border=1)
    pdf.cell(35, 8, "Total", border=1, ln=True)

    pdf.set_font("Helvetica", "", 10)
    for it in items:
        pdf.cell(80, 7, it.name.encode("latin-1", "replace").decode("latin-1")[:38], border=1)
        pdf.cell(25, 7, str(it.quantity), border=1)
        pdf.cell(30, 7, str(it.unit_price), border=1)
        pdf.cell(20, 7, f"{it.tax_rate}%", border=1)
        pdf.cell(35, 7, str(it.line_total), border=1, ln=True)

    pdf.ln(4)
    pdf.set_font("Helvetica", "B", 11)
    pdf.cell(0, 7, f"Subtotal: INR {inv.subtotal}   |   Tax: INR {inv.tax_amount}   |   Grand Total: INR {inv.total}", ln=True)

    return Response(
        content=bytes(pdf.output()),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{inv.invoice_number}.pdf"'},
    )
