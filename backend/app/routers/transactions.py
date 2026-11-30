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
def listing(
    search: Optional[str] = None,
    type: Optional[str] = None,
    range: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
    u: User = Depends(current_user),
):
    from datetime import timedelta
    bid = business_id(u, db)
    txs = db.query(Transaction).filter_by(business_id=bid).order_by(Transaction.transaction_date.desc(), Transaction.id.desc()).all()
    party_map = {p.id: p.name for p in db.query(Party).filter_by(business_id=bid).all()}
    today = date.today()

    start_d = None
    end_d = today
    if range == "today":
        start_d = today
    elif range == "week":
        start_d = today - timedelta(days=6)
    elif range == "month":
        start_d = today - timedelta(days=29)
    elif range == "custom" and start_date and end_date:
        try:
            start_d = date.fromisoformat(start_date)
            end_d = date.fromisoformat(end_date)
        except ValueError:
            pass

    q = (search or "").strip().casefold()
    results = []
    for t in txs:
        if start_d and (t.transaction_date < start_d or t.transaction_date > end_d):
            continue
        if type and t.transaction_type != type:
            continue
        p_name = party_map.get(t.party_id, "Walk-in Customer")
        if q and q not in p_name.casefold() and q not in (t.description or "").casefold() and q not in t.transaction_type.casefold():
            continue
        results.append({
            "id": t.id,
            "party_id": t.party_id,
            "party": p_name,
            "date": t.transaction_date.isoformat(),
            "transaction_date": t.transaction_date.isoformat(),
            "transaction_type": t.transaction_type,
            "amount": float(t.amount),
            "description": t.description,
            "payment_mode": "credit" if "credit" in t.transaction_type else "cash",
            "status": "pending" if "credit" in t.transaction_type else "completed",
            "source": t.source,
        })
    return results
@router.post("/{tid}/payments")
def pay(tid:int,x:PayIn,db:Session=Depends(get_db),u:User=Depends(current_user)):
 bid=business_id(u,db); t=db.query(Transaction).filter_by(id=tid,business_id=bid).first()
 if not t: raise HTTPException(404,"Transaction not found")
 paid=sum((p.amount for p in db.query(Payment).filter_by(transaction_id=tid)),Decimal("0"))
 if paid+x.amount>t.amount: raise HTTPException(400,"Payment exceeds transaction amount")
 db.add(Payment(business_id=bid,transaction_id=tid,amount=x.amount,mode=x.payment_mode or x.mode,payment_date=x.date or date.today())); db.commit()
 return {"paid_total":str(paid+x.amount),"outstanding":str(t.amount-paid-x.amount)}
