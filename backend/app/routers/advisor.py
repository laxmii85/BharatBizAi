"""
AI Business Advisor router – answers business questions using Ollama.

Supports guest mode (no login required), multi-turn conversation history,
language-aware responses (Hindi, Gujarati, English), and dynamic
context-aware follow-up question generation.
"""
from __future__ import annotations

from decimal import Decimal
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.ai import ollama_chat
from app.db import get_db
from app.models import Transaction, User
from app.security import optional_business_id, optional_current_user
from app.services.followup_service import generate_follow_up_questions
from app.services.intent_router import detect_intents, execute_business_tools_plan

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
    "hi": "IMPORTANT: You MUST reply ONLY in Hindi (Devanagari script). Never reply in English or Gujarati.",
    "gu": "IMPORTANT: You MUST reply ONLY in Gujarati (Gujarati script, ગુજરાતી). Never reply in Hindi or English.",
    "en": "IMPORTANT: You MUST reply ONLY in clear, simple English. Never reply in Hindi or Gujarati.",
}

LANGUAGE_REMINDERS = {
    "hi": "[Strictly reply ONLY in Hindi Devanagari script (हिंदी).]",
    "gu": "[Strictly reply ONLY in Gujarati script (ગુજરાતી). Do NOT use Hindi or English sentences.]",
    "en": "[Strictly reply ONLY in English.]",
}


def build_business_context(db: Session, bid: int) -> tuple[str, list[dict], dict]:
    """Build grounded business summary context and evidence from recorded transactions."""
    if bid and bid > 0:
        from app.models import Party, Product
        from app.services.business_tools import _compute_party_balances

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
        cust_balances = _compute_party_balances(db, bid, "customer")
        supp_balances = _compute_party_balances(db, bid, "supplier")
        total_rec = sum((b["receivable"] for b in cust_balances), Decimal("0.00"))
        total_pay = sum((b["payable"] for b in supp_balances), Decimal("0.00"))
        top_dues = sorted(
            [b for b in cust_balances if b["receivable"] > 0],
            key=lambda x: x["receivable"],
            reverse=True,
        )[:5]
        top_dues_str = ", ".join(f"{b['name']}: ₹{b['receivable']:,.0f}" for b in top_dues) or "None"
        prods = db.query(Product).filter_by(business_id=bid).all()
        low_stock_cnt = sum(1 for p in prods if (p.stock_qty or 0) <= (p.low_stock_threshold or 5))

        context = (
            f"Business records summary: sales=₹{sales}; expenses=₹{expenses}; "
            f"purchases=₹{purchases}; transaction_count={len(ts)}; "
            f"customers={len(cust_balances)}; suppliers={len(supp_balances)}; "
            f"total_customer_receivables=₹{total_rec}; total_supplier_payables=₹{total_pay}; "
            f"top_udhaar_customers=[{top_dues_str}]; products={len(prods)}; low_stock_products={low_stock_cnt}. "
            "Do not invent facts. If asked for unavailable detail, say it is not present in records."
        )
        evidence = [
            {"label": "Recorded sales", "detail": str(sales), "value": str(sales)},
            {"label": "Recorded expenses", "detail": str(expenses), "value": str(expenses)},
            {"label": "Recorded purchases", "detail": str(purchases), "value": str(purchases)},
            {"label": "Customer receivables", "detail": str(total_rec), "value": str(total_rec)},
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


_HINGLISH_MARKERS = (
    "kya", "hai", "hain", "bhai", "baki", "baaki", "udhaar", "udhar", "kitna", "kitni",
    "kaise", "kab", "mera", "meri", "mere", "uska", "uski", "usne", "batao", "bataiye",
    "kharcha", "bikri", "becha", "kharida", "diya", "diye", "liya", "mila", "rupaye",
    "che", "ketlu", "ketli", "shun", "kyare", "tamne", "mane", "vechan", "khata",
)


def _infer_response_language(q: str, fallback_lang: str) -> str:
    if any("\u0A80" <= ch <= "\u0AFF" for ch in q):
        return "gu"
    if any("\u0900" <= ch <= "\u097F" for ch in q):
        return "hi"
    low = f" {q.casefold()} "
    if any(f" {m} " in low for m in _HINGLISH_MARKERS):
        fb = (fallback_lang or "hi").lower().split("-")[0]
        return fb if fb in ("hi", "gu") else "hi"
    # Pure ASCII English text without Hinglish/Gujlish markers -> reply in English
    if q.isascii() and any(ch.isalpha() for ch in q):
        return "en"
    fb = (fallback_lang or "en").lower().split("-")[0]
    return fb if fb in LANGUAGE_INSTRUCTIONS else "en"


async def generate_advisor_reply(
    question: str,
    lang: str,
    db: Session,
    bid: int,
    history: Optional[list[dict]] = None,
    previous_suggestions: Optional[list[str]] = None,
    pending_draft_id: Optional[int] = None,
    module_context: Optional[str] = None,
) -> dict:
    """
    Central Digital Business Manager pipeline:
    Multi-intent detection -> Tool validation & execution -> Verified DB result ->
    Gemini natural-language explanation -> Dynamic follow-up questions.
    """
    q = (question or "").strip()
    if not q:
        raise HTTPException(422, "Question cannot be empty.")

    norm_lang = _infer_response_language(q, lang)
    lang_instruction = LANGUAGE_INSTRUCTIONS[norm_lang]

    tasks = await detect_intents(q, recent_history=history, has_pending_draft=bool(pending_draft_id))
    intent_name = ", ".join(t.get("intent", "general_business_question") for t in tasks)
    tool_result = execute_business_tools_plan(tasks, q, db, bid, pending_draft_id=pending_draft_id)

    # If the user asked a general question from a specific module (e.g. /app/schemes),
    # ground the response in that module's live data automatically.
    if tool_result is None and module_context:
        mod = module_context.strip().lower()
        fallback_intent_map = {
            "schemes": "scheme_information",
            "products": "inventory_report",
            "khata": "customer_outstanding",
            "customers": "customer_outstanding",
            "suppliers": "supplier_outstanding",
            "invoices": "invoice_history",
            "transactions": "latest_sales",
            "dashboard": "business_summary",
            "insights": "business_summary",
        }
        mapped_intent = fallback_intent_map.get(mod)
        if mapped_intent:
            tool_result = execute_business_tools_plan(
                [{"intent": mapped_intent, "language": norm_lang, "period": "month"}],
                q,
                db,
                bid,
                pending_draft_id=pending_draft_id,
            )
            intent_name = mapped_intent

    context, base_evidence, totals = build_business_context(db, bid)

    if tool_result is not None:
        tool_json = json.dumps(tool_result, ensure_ascii=False, default=str)
        grounding_block = (
            f"Detected intent: {intent_name}\n"
            f"VERIFIED BACKEND TOOL RESULT (use ONLY these exact figures, do NOT invent any numbers):\n{tool_json[:2800]}"
        )
    else:
        grounding_block = f"Detected intent: {intent_name}\n{context}"

    system_prompt = (
        "You are BharatBiz AI – Digital Business Manager for Indian small businesses. "
        "Explain the verified backend tool result clearly and concisely. "
        "Never invent sales, expenses, stock, or balances. "
        "Distinguish sales from cash received, revenue from profit, and receivables from payables. "
        f"{lang_instruction}\n\n{grounding_block}"
    )

    messages: list[dict] = [{"role": "system", "content": system_prompt}]
    for item in (history or [])[-8:]:
        role = item.get("role")
        content = str(item.get("content", "")).strip()
        if role in ("user", "assistant") and content:
            messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": f"{q}\n\n{LANGUAGE_REMINDERS[norm_lang]}"})

    try:
        answer = await ollama_chat(messages)
        status = tool_result.get("status", "ok") if tool_result else "ok"
    except Exception:
        if tool_result and tool_result.get("summary"):
            answer = tool_result["summary"]
            status = tool_result.get("status", "ok")
        elif tool_result and tool_result.get("message"):
            answer = tool_result["message"]
            status = tool_result.get("status", "ok")
        elif tool_result and tool_result.get("kpis"):
            kpi_text = "; ".join(f"{k['label']}: {k['value']}" for k in tool_result["kpis"])
            answer = f"Summary: {kpi_text}."
            status = tool_result.get("status", "ok")
        else:
            answer = _ollama_unavailable_fallback(norm_lang, bid, totals)
            status = "ollama_unavailable"

    follow_up_questions: list[str] = []
    if answer and status != "ollama_unavailable":
        follow_up_questions = await generate_follow_up_questions(
            user_message=q,
            assistant_response=answer,
            recent_history=history,
            previous_suggestions=previous_suggestions,
            business_context=grounding_block[:900],
            language=norm_lang,
        )

    evidence = (tool_result.get("evidence") if tool_result else None) or base_evidence
    draft_obj = tool_result.get("draft") if tool_result else None
    return {
        "success": True,
        "status": status,
        "intent": intent_name,
        "action_type": (tool_result.get("action_type") if tool_result else None)
        or (draft_obj.get("action_type") if isinstance(draft_obj, dict) else None),
        "module": (tool_result.get("module") if tool_result else None)
        or (draft_obj.get("module") if isinstance(draft_obj, dict) else None),
        "draft_id": draft_obj.get("draft_id") if isinstance(draft_obj, dict) else None,
        "missing_fields": (tool_result.get("missing_fields") if tool_result else None)
        or (draft_obj.get("missing_fields") if isinstance(draft_obj, dict) else None),
        "requires_confirmation": bool(draft_obj),
        "answer": answer,
        "reply": answer,
        "language": norm_lang,
        "kpis": tool_result.get("kpis") if tool_result else None,
        "table": tool_result.get("table") if tool_result else None,
        "evidence": evidence,
        "action_route": tool_result.get("action_route") if tool_result else None,
        "action_label": tool_result.get("action_label") if tool_result else None,
        "sources": tool_result.get("sources") if tool_result else None,
        "invoice_preview": tool_result.get("invoice_preview") if tool_result else None,
        "draft": tool_result.get("draft") if tool_result else None,
        "navigation_action": tool_result.get("navigation_action") if tool_result else None,
        "report_download_url": tool_result.get("report_download_url") if tool_result else None,
        "pdf_download_url": tool_result.get("pdf_download_url") if tool_result else None,
        "sections": tool_result.get("sections") if tool_result else None,
        "requires_registration": bool(tool_result.get("requires_registration")) if tool_result else False,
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
