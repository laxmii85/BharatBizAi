from fastapi import APIRouter,Depends,HTTPException
from sqlalchemy.orm import Session
from app.db import get_db
from app.models import User,Business,BusinessMember
from app.security import hashpw,checkpw,make_token,current_user
from pydantic import BaseModel,EmailStr
router=APIRouter(prefix="/auth",tags=["Auth"])
class Register(BaseModel):
 name:str
 email:EmailStr
 password:str
 business_name:str="My Business"
class Login(BaseModel):
 email:EmailStr
 password:str
@router.post("/register")
def register(x:Register,db:Session=Depends(get_db)):
 if len(x.password)<8: raise HTTPException(422,"Password must contain at least 8 characters")
 if db.query(User).filter_by(email=x.email).first(): raise HTTPException(409,"Email already exists")
 u=User(name=x.name,email=x.email,password_hash=hashpw(x.password)); db.add(u); db.flush()
 b=Business(owner_id=u.id,name=x.business_name); db.add(b); db.flush()
 db.add(BusinessMember(user_id=u.id,business_id=b.id,role="owner")); db.commit()
 return {"access_token":make_token(u.id),"token_type":"bearer"}
@router.post("/login")
def login(x:Login,db:Session=Depends(get_db)):
 u=db.query(User).filter_by(email=x.email).first()
 if not u or not checkpw(x.password,u.password_hash): raise HTTPException(401,"Incorrect credentials")
 return {"access_token":make_token(u.id),"token_type":"bearer"}
@router.get("/me")
def me(u: User = Depends(current_user)):
    digits = u.mobile_number[-10:] if u.mobile_number else None
    return {
        "id": u.id,
        "user_id": u.user_id,
        "name": u.name,
        "fullName": u.name,
        "email": u.email,
        "phone": u.mobile_number,
        "mobileDigits": digits,
        "mobile_verified": bool(u.mobile_verified),
    }


@router.post("/logout")
def logout_endpoint(u: User = Depends(current_user)):
    """Client clears token on logout; server retains all user data and chat history."""
    return {"status": "logged_out"}


# Demo OTP compatibility for the supplied frontend. Replace with an SMS provider before production.
from datetime import datetime, timedelta
import secrets

_otp_store = {}


def normalize_mobile(phone: str) -> tuple[str, str]:
    """Normalize an Indian mobile number to ('+91XXXXXXXXXX', 'XXXXXXXXXX')."""
    digits = "".join(c for c in str(phone or "") if c.isdigit())
    if len(digits) < 10:
        raise HTTPException(422, "Valid 10-digit mobile number required")
    last10 = digits[-10:]
    return f"+91{last10}", last10


@router.post("/request-otp")
def request_otp(data: dict, db: Session = Depends(get_db)):
    normalized_phone, last10 = normalize_mobile(data.get("phone", ""))
    legacy_email = f"91{last10}@phone.bharatbiz.local"
    alt_legacy_email = f"{last10}@phone.bharatbiz.local"
    existing_user = (
        db.query(User).filter(User.mobile_number == normalized_phone).first()
        or db.query(User).filter(User.email.in_([legacy_email, alt_legacy_email])).first()
    )
    raw_name = str(data.get("full_name") or "").strip()
    name = raw_name or (existing_user.name if existing_user else "Business Owner")
    otp = f"{secrets.randbelow(900000) + 100000}"
    _otp_store[normalized_phone] = {
        "otp_hash": hashpw(otp),
        "expires": datetime.utcnow() + timedelta(minutes=5),
        "name": name,
    }
    return {
        "message": "Demo OTP generated. SMS delivery is not configured.",
        "demo_otp": otp,
        "expires_in": 300,
        "is_existing_user": bool(existing_user),
    }


@router.post("/verify-otp")
def verify_otp(data: dict, db: Session = Depends(get_db)):
    normalized_phone, last10 = normalize_mobile(data.get("phone", ""))
    otp = str(data.get("otp", "")).strip()
    item = _otp_store.get(normalized_phone)
    if not item or item["expires"] < datetime.utcnow() or not checkpw(otp, item["otp_hash"]):
        raise HTTPException(401, "Invalid or expired OTP")

    legacy_email = f"91{last10}@phone.bharatbiz.local"
    alt_legacy_email = f"{last10}@phone.bharatbiz.local"
    user = (
        db.query(User).filter(User.mobile_number == normalized_phone).first()
        or db.query(User).filter(User.email.in_([legacy_email, alt_legacy_email])).first()
    )

    is_new_user = False
    if not user:
        is_new_user = True
        user = User(
            name=item["name"],
            email=legacy_email,
            password_hash=hashpw(secrets.token_urlsafe(24)),
            mobile_number=normalized_phone,
            mobile_verified=True,
        )
        db.add(user)
        db.flush()
        biz = Business(owner_id=user.id, name=f"{item['name']} Business")
        db.add(biz)
        db.flush()
        db.add(BusinessMember(user_id=user.id, business_id=biz.id, role="owner"))
        db.commit()
        db.refresh(user)
    else:
        changed = False
        if user.mobile_number != normalized_phone:
            user.mobile_number = normalized_phone
            changed = True
        if not user.mobile_verified:
            user.mobile_verified = True
            changed = True
        # Ensure existing user has a membership row for their business if missing
        existing_biz = db.query(Business).filter(Business.owner_id == user.id).first()
        if existing_biz:
            has_member = (
                db.query(BusinessMember)
                .filter(
                    BusinessMember.user_id == user.id,
                    BusinessMember.business_id == existing_biz.id,
                )
                .first()
            )
            if not has_member:
                db.add(BusinessMember(user_id=user.id, business_id=existing_biz.id, role="owner"))
                changed = True
        if changed:
            db.commit()
            db.refresh(user)

    _otp_store.pop(normalized_phone, None)
    return {
        "access_token": make_token(user.id),
        "token_type": "bearer",
        "is_new_user": is_new_user,
        "user": {
            "id": user.id,
            "user_id": user.user_id,
            "fullName": user.name,
            "phone": user.mobile_number,
            "mobileDigits": last10,
            "mobile_verified": True,
        },
    }
