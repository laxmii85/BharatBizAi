from contextvars import ContextVar
from datetime import datetime, timedelta
from typing import Optional
from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.db import get_db
from app.models import User, Business, BusinessMember
from app.core import settings

active_business_uuid_var: ContextVar[Optional[str]] = ContextVar(
    "active_business_uuid", default=None
)
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def hashpw(p):
    return pwd.hash(p)


def checkpw(p, h):
    return pwd.verify(p, h)


def make_token(uid):
    return jwt.encode(
        {"sub": str(uid), "exp": datetime.utcnow() + timedelta(days=1)},
        settings.SECRET_KEY,
        algorithm="HS256",
    )


def current_user(token: str = Depends(oauth), db: Session = Depends(get_db)):
    if not token:
        raise HTTPException(401, "Authentication required")
    try:
        uid = int(jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])["sub"])
    except (JWTError, ValueError, KeyError):
        raise HTTPException(401, "Invalid token")
    u = db.get(User, uid)
    if not u:
        raise HTTPException(401, "User not found")
    return u


def optional_current_user(
    token: Optional[str] = Depends(oauth), db: Session = Depends(get_db)
):
    """Return the authenticated user or None for guest/anonymous access."""
    if not token:
        return None
    try:
        uid = int(jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])["sub"])
    except (JWTError, ValueError, KeyError):
        return None
    return db.get(User, uid)


def resolve_active_business(
    u: User, db: Session, requested_uuid: Optional[str] = None
) -> Business:
    """Resolve and authorize the user's active Business via membership."""
    target_uuid = (
        requested_uuid if requested_uuid is not None else active_business_uuid_var.get()
    )
    if target_uuid:
        b = db.query(Business).filter(Business.business_id == target_uuid.strip()).first()
        if not b:
            raise HTTPException(403, "Unauthorized business access")
        member = (
            db.query(BusinessMember)
            .filter(BusinessMember.user_id == u.id, BusinessMember.business_id == b.id)
            .first()
        )
        if not member and b.owner_id != u.id:
            raise HTTPException(403, "Unauthorized business access")
        return b

    member = (
        db.query(BusinessMember)
        .filter(BusinessMember.user_id == u.id)
        .order_by(BusinessMember.created_at.asc(), BusinessMember.id.asc())
        .first()
    )
    if member:
        b = db.get(Business, member.business_id)
        if b:
            return b

    b = (
        db.query(Business)
        .filter(Business.owner_id == u.id)
        .order_by(Business.id.asc())
        .first()
    )
    if not b:
        raise HTTPException(400, "Business profile missing")
    return b


def business_id(u, db):
    return resolve_active_business(u, db).id


def optional_business_id(u, db):
    """Return the active business id for the user, or 0 for guest users."""
    if u is None:
        return 0
    try:
        return resolve_active_business(u, db).id
    except HTTPException as exc:
        if exc.status_code == 403:
            raise
        return 0

