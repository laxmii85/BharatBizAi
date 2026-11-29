"""
AI Business Advisor router – answers business questions using Ollama.

Supports guest mode (no login required), multi-turn conversation history,
language-aware responses (Hindi, Gujarati, English), and dynamic
context-aware follow-up question generation.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.ai import ollama_chat
from app.db import get_db
from app.models import Transaction, User
from app.security import optional_business_id, optional_current_user
from app.services.followup_service import generate_follow_up_questions

router = APIRouter(prefix="/ai", tags=["Local Ollama Business Advisor"])


class QueryIn(BaseModel):
    question: Optional[str] = ""
    query: Optional[str] = ""
    language: Optional[str] = "en"
    is_guest: Optional[bool] = False
    conversation_id: Optional[str] = None
    business_context: Optional[dict] = None
    recent_history: Optional[list[dict]] = None
    previous_suggestions: Optional[list[str]] = None


LANGUAGE_INSTRUCTIONS = {
    "hi": "IMPORTANT: You MUST reply entirely in Hindi (Devanagari script). Do NOT use English except for standard acronyms like GST.",
    "gu": "IMPORTANT: You MUST reply entirely in Gujarati (Gujarati script). Do NOT use English except for standard acronyms like GST.",
    "en": "Reply in clear, simple English.",
}


def build_business_context(db: Session, bid: int) -> tuple[str, list[dict], dict]:
    """Build grounded business summary context and evidence from recorded transactions."""
    if bid and bid > 0:
        ts = db.query(Transaction).filter_by(business_id=bid).all()
        sales = sum(
            (t.amount for t in ts if t.transaction_type in ("cash_sale", "credit_sale")),
            Decimal("0"),
        )
        expenses = sum(
            (t.amount for t in ts if t.transaction_type == "expense"),
            Decimal("0"),
        )
        purchases = sum(
            (t.amount for t in ts if t.transaction_type in ("cash_purchase", "credit_purchase")),
            Decimal("0"),
        )
        context = (
            f"Business records summary: sales=₹{sales}; expenses=₹{expenses}; "
            f"purchases=₹{purchases}; transaction_count={len(ts)}. "
            "Do not invent facts. If asked for unavailable detail, say it is not present in records."
        )
        evidence = [
            {"label": "Recorded sales", "detail": str(sales), "value": str(sales)},
            {"label": "Recorded expenses", "detail": str(expenses), "value": str(expenses)},
            {"label": "Recorded purchases", "detail": str(purchases), "value": str(purchases)},
        ]
        totals = {"sales": sales, "expenses": expenses, "purchases": purchases}
        return context, evidence, totals

    context = (
        "The user is in guest/demo mode. No real business data is available. "
        "Answer general business advice and GST/accounting questions helpfully. "
        "If the user asks about specific personal business data (their sales, expenses, etc.), "
        "politely tell them they need to register and add transactions first."
    )
    return context, [], {}


def _ollama_unavailable_fallback(lang: str, bid: int, totals: dict) -> str:
    if bid and bid > 0:
        sales = totals.get("sales", Decimal("0"))
        purchases = totals.get("purchases", Decimal("0"))
        expenses = totals.get("expenses", Decimal("0"))
        if lang == "hi":
            return (
                f"आपकी दर्ज बिक्री: ₹{sales:,.2f}, खरीदी: ₹{purchases:,.2f}, "
                f"खर्चे: ₹{expenses:,.2f}। Ollama उपलब्ध नहीं है; "
                "डेटाबेस सारांश दिखा रहे हैं।"
            )
        if lang == "gu":
            return (
                f"તમારું નોંધાયેલ વેચાણ: ₹{sales:,.2f}, ખરીદી: ₹{purchases:,.2f}, "
                f"ખર્ચ: ₹{expenses:,.2f}. Ollama ઉપલબ્ધ નથી; "
                "ડેટાબેઝ સારાંશ બતાવી રહ્યા છીએ."
            )
        return (
            f"Recorded totals: sales ₹{sales:,.2f}, purchases ₹{purchases:,.2f}, "
            f"expenses ₹{expenses:,.2f}. Ollama is unavailable; "
            "showing deterministic database summary."
        )

    if lang == "hi":
        return (
            "आपका स्वागत है! अभी AI सेवा उपलब्ध नहीं है और कोई व्यापार डेटा दर्ज नहीं है। "
            "कृपया कुछ समय बाद पुनः प्रयास करें।"
        )
    if lang == "gu":
        return (
            "આપનું સ્વાગત છે! હાલમાં AI સેવા ઉપલબ્ધ નથી અને કોઈ વ્યાપાર ડેટા નોંધાયેલ નથી. "
            "કૃપા કરીને થોડા સમય પછી ફરી પ્રયાસ કરો."
        )
    return (
        "Welcome! The AI service is temporarily unavailable and no business data is recorded yet. "
        "Please try again shortly."
    )


async def generate_advisor_reply(
    question: str,
    lang: str,
    db: Session,
    bid: int,
    history: Optional[list[dict]] = None,
    previous_suggestions: Optional[list[str]] = None,
) -> dict:
    """
    Generate an AI answer using Ollama (with conversation history & business context)
    and dynamically generate 3 contextual follow-up questions.
    """
    q = (question or "").strip()
    if not q:
        raise HTTPException(422, "Question cannot be empty.")

    norm_lang = (lang or "en").lower().split("-")[0]
    if norm_lang not in LANGUAGE_INSTRUCTIONS:
        norm_lang = "en"
    lang_instruction = LANGUAGE_INSTRUCTIONS[norm_lang]

    context, evidence, totals = build_business_context(db, bid)

    system_prompt = (
        "You are BharatBiz AI, a helpful Indian small-business assistant. "
        "Answer using only supplied business facts when available. "
        "Distinguish sales from cash received and revenue from profit. "
        "Keep answers concise and practical. "
        f"{lang_instruction}\n\n{context}"
    )

    messages: list[dict] = [{"role": "system", "content": system_prompt}]
    for item in (history or [])[-8:]:
        role = item.get("role")
        content = str(item.get("content", "")).strip()
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": q})

    try:
        answer = await ollama_chat(messages)
        status = "ok"
    except Exception:
        answer = _ollama_unavailable_fallback(norm_lang, bid, totals)
        status = "ollama_unavailable"

    # Generate 3 dynamic contextual follow-up questions; never fail the main reply if this fails
    follow_up_questions: list[str] = []
    if status == "ok" and answer:
        follow_up_questions = await generate_follow_up_questions(
            user_message=q,
            assistant_response=answer,
            recent_history=history,
            previous_suggestions=previous_suggestions,
            business_context=context,
            language=norm_lang,
        )

    return {
        "success": True,
        "status": status,
        "answer": answer,
        "reply": answer,
        "language": norm_lang,
        "evidence": evidence,
        "follow_up_questions": follow_up_questions,
        "follow_ups": follow_up_questions,
    }


@router.post("/query")
async def ask(
    data: QueryIn,
    db: Session = Depends(get_db),
    u: User = Depends(optional_current_user),
):
    q = (data.question or data.query or "").strip()
    lang = data.language or "en"
    bid = optional_business_id(u, db)
    return await generate_advisor_reply(
        question=q,
        lang=lang,
        db=db,
        bid=bid,
        history=data.recent_history,
        previous_suggestions=data.previous_suggestions,
    )
