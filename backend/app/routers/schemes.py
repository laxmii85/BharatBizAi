"""
Government Schemes router returning verified Indian MSME schemes and official URLs.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.security import optional_business_id, optional_current_user
from app.services.business_tools import search_government_schemes_tool

router = APIRouter(prefix="/schemes", tags=["Government Schemes"])


@router.get("")
def list_schemes(
    q: str = Query("", description="Optional keyword filter"),
    language: str = Query("en", description="UI language code: en, hi, gu"),
    db: Session = Depends(get_db),
    u: User = Depends(optional_current_user),
):
    bid = optional_business_id(u, db)
    return search_government_schemes_tool(db, bid, query=q, language=language)
