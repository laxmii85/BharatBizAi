from fastapi import APIRouter,Depends
from sqlalchemy.orm import Session
from app.db import get_db
from app.models import User
from app.security import current_user,business_id
from app.models import Business
router=APIRouter(tags=["Business profile"])
@router.get("/business-profile")
def get_profile(db:Session=Depends(get_db),u:User=Depends(current_user)):
 b=db.query(Business).filter_by(owner_id=u.id).first()
 return {"business_name":b.name,"business_type":b.name,"state":b.state,"language":b.language}
@router.put("/business-profile")
def update_profile(data:dict,db:Session=Depends(get_db),u:User=Depends(current_user)):
 b=db.query(Business).filter_by(owner_id=u.id).first()
 for src,dst in [("business_name","name"),("name","name"),("state","state"),("language","language")]:
  if data.get(src): setattr(b,dst,data[src])
 db.commit(); return {"business_name":b.name,"state":b.state,"language":b.language}
