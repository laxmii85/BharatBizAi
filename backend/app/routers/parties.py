from fastapi import APIRouter,Depends,HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from app.db import get_db
from app.models import Party,User,Transaction,Payment
from app.security import current_user,business_id
router=APIRouter(prefix="/parties",tags=["Khata"])
class PartyIn(BaseModel):
 name:str
 phone:str|None=None
 party_type:str="customer"
 notes:str|None=None
@router.post("")
def create(x:PartyIn,db:Session=Depends(get_db),u:User=Depends(current_user)):
 if x.party_type not in ("customer","supplier","both"): raise HTTPException(422,"Invalid party type")
 p=Party(business_id=business_id(u,db),**x.model_dump()); db.add(p); db.commit(); db.refresh(p); return p
@router.get("")
def listing(db:Session=Depends(get_db),u:User=Depends(current_user)):
 return db.query(Party).filter_by(business_id=business_id(u,db)).all()
@router.get("/{pid}/ledger")
def ledger(pid:int,db:Session=Depends(get_db),u:User=Depends(current_user)):
 bid=business_id(u,db); p=db.query(Party).filter_by(id=pid,business_id=bid).first()
 if not p: raise HTTPException(404,"Party not found")
 txs=db.query(Transaction).filter_by(party_id=pid,business_id=bid).all()
 return {"party":p.name,"entries":[{"id":t.id,"date":t.transaction_date,"type":t.transaction_type,"amount":str(t.amount),"description":t.description} for t in txs]}
