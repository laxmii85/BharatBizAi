import csv,io,json
from decimal import Decimal
from datetime import date
from fastapi import APIRouter,Depends,UploadFile,File,HTTPException
from sqlalchemy.orm import Session
from app.db import get_db
from app.models import ImportBatch,Transaction,User
from app.security import current_user,business_id
router=APIRouter(prefix="/uploads",tags=["CSV Import"])
ALLOWED={"cash_sale","credit_sale","cash_purchase","credit_purchase","expense"}
@router.post("")
async def preview(file:UploadFile=File(...),db:Session=Depends(get_db),u:User=Depends(current_user)):
 if not file.filename.lower().endswith(".csv"): raise HTTPException(415,"CSV only in this MVP")
 try: reader=csv.DictReader(io.StringIO((await file.read()).decode("utf-8-sig")))
 except UnicodeDecodeError: raise HTTPException(400,"CSV must be UTF-8")
 if not reader.fieldnames or not {"transaction_type","amount"}.issubset(reader.fieldnames): raise HTTPException(422,"Required columns: transaction_type,amount")
 good=[]; bad=[]
 for i,r in enumerate(reader,2):
  try:
   a=Decimal(r["amount"]); typ=r["transaction_type"].strip()
   if a<=0 or typ not in ALLOWED: raise ValueError()
   dt=date.fromisoformat(r["transaction_date"]) if r.get("transaction_date") else date.today()
   good.append({"transaction_type":typ,"amount":str(a),"description":r.get("description",""),"date":dt.isoformat()})
  except Exception: bad.append({"row":i,"reason":"Invalid amount/type/date"})
 b=ImportBatch(business_id=business_id(u,db),filename=file.filename,preview=json.dumps(good)); db.add(b); db.commit(); db.refresh(b)
 return {"batch_id":b.id,"valid_rows":good,"rejected_rows":bad,"status":"preview"}
@router.post("/{bid}/confirm")
def confirm(bid:int,db:Session=Depends(get_db),u:User=Depends(current_user)):
 b=db.query(ImportBatch).filter_by(id=bid,business_id=business_id(u,db)).first()
 if not b: raise HTTPException(404,"Batch not found")
 if b.status!="preview": raise HTTPException(409,"Batch already imported")
 rows=json.loads(b.preview)
 for r in rows: db.add(Transaction(business_id=b.business_id,transaction_type=r["transaction_type"],amount=Decimal(r["amount"]),description=r["description"],transaction_date=date.fromisoformat(r["date"]),source="import"))
 b.status="imported"; db.commit(); return {"status":"imported","count":len(rows)}
