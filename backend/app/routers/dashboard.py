from fastapi import APIRouter,Depends
from sqlalchemy.orm import Session
from decimal import Decimal
from app.db import get_db
from app.models import Transaction,Party,User
from app.security import current_user,business_id
router=APIRouter(prefix="/dashboard",tags=["Dashboard"])
@router.get("/summary")
def summary(db:Session=Depends(get_db),u:User=Depends(current_user)):
 bid=business_id(u,db); ts=db.query(Transaction).filter_by(business_id=bid).all()
 sales=sum((t.amount for t in ts if t.transaction_type in ("cash_sale","credit_sale")),Decimal("0"))
 expenses=sum((t.amount for t in ts if t.transaction_type=="expense"),Decimal("0"))
 purchases=sum((t.amount for t in ts if t.transaction_type in ("cash_purchase","credit_purchase")),Decimal("0"))
 return {"total_sales":str(sales),"total_purchases":str(purchases),"total_expenses":str(expenses),"transaction_count":len(ts),"party_count":db.query(Party).filter_by(business_id=bid).count(),"margin_proxy":str(sales-purchases-expenses),"note":"Not audited accounting profit."}
