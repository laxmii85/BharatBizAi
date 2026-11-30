from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db import get_db
from app.models import Business, BusinessMember, User
from app.security import current_user, resolve_active_business

router = APIRouter(tags=["Business profile"])


def _serialize_business(b: Business, owner_user_id: str, role: str = "owner") -> dict:
    return {
        "id": b.id,
        "business_id": b.business_id,
        "owner_user_id": owner_user_id,
        "role": role,
        "business_name": b.name,
        "businessName": b.name,
        "business_type": b.business_type or "",
        "businessType": b.business_type or "",
        "category": b.category or "",
        "business_size": b.business_size or "",
        "businessSize": b.business_size or "",
        "address": b.address or "",
        "city": b.city or "",
        "state": b.state or "Gujarat",
        "pin_code": b.pin_code or "",
        "pinCode": b.pin_code or "",
        "gstin": b.gstin or "",
        "business_contact": b.business_contact or "",
        "businessContact": b.business_contact or "",
        "same_as_registered_mobile": bool(b.same_as_registered_mobile),
        "sameAsRegisteredMobile": bool(b.same_as_registered_mobile),
        "preferred_language": b.preferred_language or b.language or "en",
        "preferredLanguage": b.preferred_language or b.language or "en",
        "language": b.language or "hi",
        "years_in_business": b.years_in_business or "",
        "yearsInBusiness": b.years_in_business or "",
        "description": b.description or "",
        "created_at": b.created_at.isoformat() if b.created_at else None,
        "updated_at": b.updated_at.isoformat() if b.updated_at else None,
    }


def _apply_business_updates(b: Business, data: dict) -> None:
    field_map = [
        (("business_name", "businessName", "name"), "name"),
        (("business_type", "businessType"), "business_type"),
        (("category",), "category"),
        (("business_size", "businessSize"), "business_size"),
        (("address",), "address"),
        (("city",), "city"),
        (("state",), "state"),
        (("pin_code", "pinCode"), "pin_code"),
        (("gstin",), "gstin"),
        (("business_contact", "businessContact"), "business_contact"),
        (("preferred_language", "preferredLanguage"), "preferred_language"),
        (("language",), "language"),
        (("years_in_business", "yearsInBusiness"), "years_in_business"),
        (("description",), "description"),
    ]
    for keys, attr in field_map:
        for k in keys:
            if k in data and data[k] is not None:
                val = str(data[k]).strip() if isinstance(data[k], str) else data[k]
                if attr == "name" and not val:
                    continue
                setattr(b, attr, val)
                break
    for bool_key in ("same_as_registered_mobile", "sameAsRegisteredMobile"):
        if bool_key in data and data[bool_key] is not None:
            b.same_as_registered_mobile = bool(data[bool_key])
            break
    if data.get("preferredLanguage") and not data.get("language"):
        b.language = str(data["preferredLanguage"]).strip()[:8] or b.language
    b.updated_at = datetime.utcnow()


@router.patch("/user/profile")
def update_user_profile(
    data: dict,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    new_name = str(data.get("full_name") or data.get("name") or "").strip()
    if not new_name:
        raise HTTPException(422, "Full name is required")
    u.name = new_name[:120]
    u.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(u)
    return {
        "id": u.id,
        "user_id": u.user_id,
        "full_name": u.name,
        "fullName": u.name,
    }


@router.get("/business-profile")
def get_profile(db: Session = Depends(get_db), u: User = Depends(current_user)):
    b = resolve_active_business(u, db)
    member = (
        db.query(BusinessMember)
        .filter(BusinessMember.user_id == u.id, BusinessMember.business_id == b.id)
        .first()
    )
    role = member.role if member else "owner"
    return _serialize_business(b, u.user_id, role)


@router.put("/business-profile")
def update_profile(
    data: dict,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    b = resolve_active_business(u, db)
    _apply_business_updates(b, data)
    db.commit()
    db.refresh(b)
    member = (
        db.query(BusinessMember)
        .filter(BusinessMember.user_id == u.id, BusinessMember.business_id == b.id)
        .first()
    )
    return _serialize_business(b, u.user_id, member.role if member else "owner")


@router.get("/businesses")
def list_user_businesses(
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    memberships = (
        db.query(BusinessMember, Business)
        .join(Business, Business.id == BusinessMember.business_id)
        .filter(BusinessMember.user_id == u.id)
        .order_by(BusinessMember.created_at.asc(), Business.id.asc())
        .all()
    )
    results = []
    seen_ids = set()
    for m, b in memberships:
        seen_ids.add(b.id)
        results.append(_serialize_business(b, u.user_id, m.role))

    # Fallback for any owned business missing a membership row
    owned = db.query(Business).filter(Business.owner_id == u.id).all()
    for b in owned:
        if b.id not in seen_ids:
            results.append(_serialize_business(b, u.user_id, "owner"))

    return {"businesses": results}


@router.post("/businesses")
def create_business(
    data: dict,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    name = str(
        data.get("business_name") or data.get("businessName") or data.get("name") or ""
    ).strip()
    if not name:
        raise HTTPException(422, "Business name is required")

    b = Business(
        owner_id=u.id,
        name=name[:180],
        state=str(data.get("state") or "Gujarat").strip() or "Gujarat",
        language=str(data.get("language") or data.get("preferredLanguage") or "hi").strip()[:8] or "hi",
    )
    _apply_business_updates(b, data)
    db.add(b)
    db.flush()
    db.add(BusinessMember(user_id=u.id, business_id=b.id, role="owner"))
    db.commit()
    db.refresh(b)
    return _serialize_business(b, u.user_id, "owner")
