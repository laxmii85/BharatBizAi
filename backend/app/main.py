from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from app.core import settings
from app.db import Base, engine, run_safe_migrations
from app import models
from app.security import active_business_uuid_var
from app.routers import auth, parties, transactions, voice, dashboard, advisor, imports, profile, chat, products, invoices, insights, schemes, reports

Base.metadata.create_all(bind=engine)
run_safe_migrations()

app = FastAPI(title=settings.APP_NAME)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip().rstrip("/") for x in settings.CORS_ORIGINS.split(",") if x.strip()],
    allow_origin_regex=r"^https://.*\.vercel\.app$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def bind_active_business_context(request: Request, call_next):
    raw_bid = request.headers.get("x-business-id")
    token = active_business_uuid_var.set(raw_bid.strip() if raw_bid else None)
    try:
        return await call_next(request)
    finally:
        active_business_uuid_var.reset(token)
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
