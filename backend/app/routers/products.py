"""
Products / Inventory router for BharatBiz AI.
"""
from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Product, StockMovement, User
from app.security import business_id, current_user

router = APIRouter(prefix="/products", tags=["Products & Inventory"])


class ProductIn(BaseModel):
    name: str
    sku: Optional[str] = None
    category: str = "General"
    unit: str = "pcs"
    selling_price: Decimal = Field(ge=0, default=Decimal("0.00"))
    cost_price: Optional[Decimal] = Field(ge=0, default=None)
    gst_rate: Decimal = Field(ge=0, le=28, default=Decimal("0.00"))
    stock_qty: Decimal = Field(ge=0, default=Decimal("0.00"))
    low_stock_threshold: Decimal = Field(ge=0, default=Decimal("5.00"))


class StockAdjustIn(BaseModel):
    movement_type: str  # in | out | adjustment
    quantity: Decimal = Field(gt=0)
    unit_cost: Optional[Decimal] = None
    notes: str = ""


def _serialize_product(p: Product) -> dict:
    qty = Decimal(str(p.stock_qty or 0))
    thresh = Decimal(str(p.low_stock_threshold or 0))
    return {
        "id": p.id,
        "business_id": p.business_id,
        "name": p.name,
        "sku": p.sku,
        "category": p.category,
        "unit": p.unit,
        "selling_price": float(p.selling_price or 0),
        "cost_price": float(p.cost_price) if p.cost_price is not None else None,
        "gst_rate": float(p.gst_rate or 0),
        "stock_qty": float(qty),
        "low_stock_threshold": float(thresh),
        "is_low_stock": qty <= thresh,
        "is_out_of_stock": qty <= 0,
    }


@router.get("")
def list_products(db: Session = Depends(get_db), u: User = Depends(current_user)):
    bid = business_id(u, db)
    items = db.query(Product).filter(Product.business_id == bid).order_by(Product.name.asc()).all()
    return {"items": [_serialize_product(p) for p in items]}


@router.post("")
def create_product(x: ProductIn, db: Session = Depends(get_db), u: User = Depends(current_user)):
    bid = business_id(u, db)
    clean_name = x.name.strip()
    if not clean_name:
        raise HTTPException(422, "Product name is required.")
    p = Product(
        business_id=bid,
        name=clean_name,
        sku=x.sku,
        category=x.category,
        unit=x.unit,
        selling_price=x.selling_price,
        cost_price=x.cost_price,
        gst_rate=x.gst_rate,
        stock_qty=x.stock_qty,
        low_stock_threshold=x.low_stock_threshold,
    )
    db.add(p)
    db.flush()
    if x.stock_qty > 0:
        db.add(
            StockMovement(
                business_id=bid,
                product_id=p.id,
                movement_type="in",
                quantity=x.stock_qty,
                unit_cost=x.cost_price,
                notes="Opening stock",
            )
        )
    db.commit()
    db.refresh(p)
    return _serialize_product(p)


@router.post("/{pid}/adjust")
def adjust_stock(pid: int, x: StockAdjustIn, db: Session = Depends(get_db), u: User = Depends(current_user)):
    bid = business_id(u, db)
    p = db.query(Product).filter(Product.id == pid, Product.business_id == bid).first()
    if not p:
        raise HTTPException(404, "Product not found.")
    if x.movement_type not in ("in", "out", "adjustment"):
        raise HTTPException(422, "Invalid movement_type.")

    cur = Decimal(str(p.stock_qty or 0))
    if x.movement_type == "in":
        nxt = cur + x.quantity
    elif x.movement_type == "out":
        nxt = max(Decimal("0.00"), cur - x.quantity)
    else:
        nxt = x.quantity

    p.stock_qty = nxt
    p.updated_at = datetime.utcnow()
    db.add(
        StockMovement(
            business_id=bid,
            product_id=p.id,
            movement_type=x.movement_type,
            quantity=x.quantity,
            unit_cost=x.unit_cost,
            notes=x.notes,
        )
    )
    db.commit()
    db.refresh(p)
    return _serialize_product(p)
