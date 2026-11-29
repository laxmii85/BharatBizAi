from datetime import datetime,timedelta
from typing import Optional
from jose import jwt,JWTError
from passlib.context import CryptContext
from fastapi import Depends,HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from app.db import get_db
from app.models import User,Business
from app.core import settings
pwd=CryptContext(schemes=["bcrypt"],deprecated="auto")
oauth=OAuth2PasswordBearer(tokenUrl="/api/auth/login",auto_error=False)
def hashpw(p): return pwd.hash(p)
def checkpw(p,h): return pwd.verify(p,h)
def make_token(uid): return jwt.encode({"sub":str(uid),"exp":datetime.utcnow()+timedelta(days=1)},settings.SECRET_KEY,algorithm="HS256")
def current_user(token:str=Depends(oauth),db:Session=Depends(get_db)):
 if not token: raise HTTPException(401,"Authentication required")
 try: uid=int(jwt.decode(token,settings.SECRET_KEY,algorithms=["HS256"])["sub"])
 except (JWTError,ValueError,KeyError): raise HTTPException(401,"Invalid token")
 u=db.get(User,uid)
 if not u: raise HTTPException(401,"User not found")
 return u
def optional_current_user(token:Optional[str]=Depends(oauth),db:Session=Depends(get_db)):
 """Return the authenticated user or None for guest/anonymous access."""
 if not token: return None
 try: uid=int(jwt.decode(token,settings.SECRET_KEY,algorithms=["HS256"])["sub"])
 except (JWTError,ValueError,KeyError): return None
 return db.get(User,uid)
def business_id(u,db):
 b=db.query(Business).filter_by(owner_id=u.id).first()
 if not b: raise HTTPException(400,"Business profile missing")
 return b.id
def optional_business_id(u,db):
 """Return the business id for the user, or 0 for guest users."""
 if u is None: return 0
 b=db.query(Business).filter_by(owner_id=u.id).first()
 return b.id if b else 0

