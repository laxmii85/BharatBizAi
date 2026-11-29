from fastapi import APIRouter,Depends,HTTPException
from sqlalchemy.orm import Session
from typing import Optional
from pydantic import BaseModel,Field
from decimal import Decimal
from datetime import date
from app.db import get_db
from app.models import Transaction,Payment,Party,User
from app.security import current_user,business_id
router=APIRouter(prefix="/transactions",tags=["Transactions"])
TYPES={"cash_sale","credit_sale","cash_purchase","credit_purchase","expense","sales_return","purchase_return"}
class TxIn(BaseModel):
 party_id:Optional[int]=None
 transaction_type:str
 amount:Decimal=Field(gt=0)
 description:str=""
 transaction_date:date=date.today()
class PayIn(BaseModel):
 amount:Decimal=Field(gt=0)
 mode:str="cash"
 payment_mode:Optional[str]=None
 date:Optional[date]=None
 description:Optional[str]=None
 party_id:Optional[int]=None
@router.post("")
def create(x:TxIn,db:Session=Depends(get_db),u:User=Depends(current_user)):
 bid=business_id(u,db)
 aliases={"sale":"cash_sale","credit_given":"credit_sale","purchase":"cash_purchase","payment_received":"customer_payment","payment_made":"supplier_payment"}
 typ=aliases.get(x.transaction_type,x.transaction_type)
 if typ not in TYPES and typ not in {"customer_payment","supplier_payment"}: raise HTTPException(422,"Invalid transaction type")
 if x.party_id and not db.query(Party).filter_by(id=x.party_id,business_id=bid).first(): raise HTTPException(404,"Party not found")
 payload=x.model_dump(); payload["transaction_type"]=typ; t=Transaction(business_id=bid,**payload); db.add(t); db.commit(); db.refresh(t); return t
@router.get("")
def listing(db:Session=Depends(get_db),u:User=Depends(current_user)):
 return db.query(Transaction).filter_by(business_id=business_id(u,db)).order_by(Transaction.transaction_date.desc()).all()
@router.post("/{tid}/payments")
def pay(tid:int,x:PayIn,db:Session=Depends(get_db),u:User=Depends(current_user)):
 bid=business_id(u,db); t=db.query(Transaction).filter_by(id=tid,business_id=bid).first()
 if not t: raise HTTPException(404,"Transaction not found")
 paid=sum((p.amount for p in db.query(Payment).filter_by(transaction_id=tid)),Decimal("0"))
 if paid+x.amount>t.amount: raise HTTPException(400,"Payment exceeds transaction amount")
 db.add(Payment(business_id=bid,transaction_id=tid,amount=x.amount,mode=x.payment_mode or x.mode,payment_date=x.date or date.today())); db.commit()
 return {"paid_total":str(paid+x.amount),"outstanding":str(t.amount-paid-x.amount)}
