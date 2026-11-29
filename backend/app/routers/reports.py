"""
Business Report Generator & CSV Export router.
"""
from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Transaction, User
from app.security import business_id, current_user
from app.services.business_tools import _period_bounds, generate_business_report_tool

router = APIRouter(prefix="/reports", tags=["Business Reports"])


@router.get("/summary")
def report_summary(
    period: str = Query("month"),
    report_type: str = Query("summary"),
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    bid = business_id(u, db)
    return generate_business_report_tool(db, bid, report_type=report_type, period=period)


@router.get("/export")
def export_report_csv(
    period: str = Query("month"),
    format: str = Query("csv"),
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    fmt = (format or "csv").lower().strip()
    bid = business_id(u, db)
    start_d, end_d, _label = _period_bounds(period)
    txs = (
        db.query(Transaction)
        .filter(
            Transaction.business_id == bid,
            Transaction.transaction_date >= start_d,
            Transaction.transaction_date <= end_d,
        )
        .order_by(Transaction.transaction_date.desc())
        .all()
    )

    if fmt == "pdf":
        from fpdf import FPDF  # type: ignore

        pdf = FPDF()
        pdf.add_page()
        pdf.set_font("Helvetica", "B", 15)
        pdf.cell(0, 10, f"BharatBiz AI - Business Report ({_label})", ln=True)
        pdf.set_font("Helvetica", "", 10)
        pdf.cell(0, 7, f"Period: {start_d.isoformat()} to {end_d.isoformat()} | Transactions: {len(txs)}", ln=True)
        pdf.ln(4)

        pdf.set_font("Helvetica", "B", 10)
        pdf.cell(28, 8, "Date", border=1)
        pdf.cell(38, 8, "Type", border=1)
        pdf.cell(32, 8, "Amount (INR)", border=1)
        pdf.cell(92, 8, "Description", border=1, ln=True)

        pdf.set_font("Helvetica", "", 9)
        for t in txs[:60]:
            desc = (t.description or "").encode("latin-1", "replace").decode("latin-1")[:45]
            pdf.cell(28, 7, t.transaction_date.isoformat(), border=1)
            pdf.cell(38, 7, t.transaction_type[:18], border=1)
            pdf.cell(32, 7, f"{t.amount}", border=1)
            pdf.cell(92, 7, desc, border=1, ln=True)

        pdf_bytes = bytes(pdf.output())
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="bharatbiz_report_{period}.pdf"'},
        )

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["ID", "Date", "Type", "Amount (INR)", "Description", "Source"])
    for t in txs:
        writer.writerow([t.id, t.transaction_date.isoformat(), t.transaction_type, str(t.amount), t.description, t.source])

    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="bharatbiz_report_{period}.csv"'},
    )
