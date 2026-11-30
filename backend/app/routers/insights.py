"""
Business Growth Insights router backed by deterministic DB analysis.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.security import business_id, current_user
from app.services.business_tools import get_business_recommendations

router = APIRouter(prefix="/insights", tags=["Business Insights"])


@router.get("")
def list_insights(
    language: str = Query("en", description="UI language code: en, hi, gu"),
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    bid = business_id(u, db)
    return get_business_recommendations(db, bid, language=language)
