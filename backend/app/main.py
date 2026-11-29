from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core import settings
from app.db import Base, engine, run_safe_migrations
from app import models
from app.routers import auth, parties, transactions, voice, dashboard, advisor, imports, profile, chat, products, invoices, insights, schemes, reports

Base.metadata.create_all(bind=engine)
run_safe_migrations()

app = FastAPI(title=settings.APP_NAME)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.CORS_ORIGINS.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
for r in [
    auth.router,
    parties.router,
    transactions.router,
    voice.router,
    dashboard.router,
    advisor.router,
    imports.router,
    profile.router,
    chat.router,
    products.router,
    invoices.router,
    insights.router,
    schemes.router,
    reports.router,
]:
    app.include_router(r, prefix="/api")
@app.get("/health")
def health(): return {"status":"ok"}
