"""
Centralized Multi-Intent Conversational AI Orchestrator for BharatBiz AI.

Supports:
- Single-intent and multi-intent voice/text planning
- Daily business briefing
- Voice-driven navigation (strict route allowlist)
- Multi-turn pending draft correction, confirmation, and cancellation
- Deterministic business tool execution
"""
from __future__ import annotations

import json
import logging
import re
from typing import Any, Optional

import httpx
from sqlalchemy.orm import Session

from app.core import settings
from app.services import business_tools

logger = logging.getLogger(__name__)

VALID_INTENTS = {
    "sales_analytics",
    "expense_analytics",
    "profit_analysis",
    "customer_balance",
    "supplier_balance",
    "record_credit_sale",
    "record_customer_payment",
    "record_expense",
    "draft_correction",
    "confirm_pending_draft",
    "cancel_pending_draft",
    "inventory_lookup",
    "low_stock_analysis",
    "product_performance",
    "invoice_creation",
    "gst_calculation",
    "business_report",
    "business_growth_advice",
    "government_scheme_lookup",
    "daily_briefing",
    "navigate_module",
    "general_business_question",
}

INTENT_SYSTEM_PROMPT = """You are the intent planner for BharatBiz AI, a voice-first Business Operating System for Indian small businesses.
A user message (in Hindi, Gujarati, or English) may contain ONE or MULTIPLE requests.

Allowed intents:
- sales_analytics (today's/weekly/monthly sales or purchases)
- expense_analytics (expenses or costs)
- profit_analysis (profit, margin, revenue vs cost)
- customer_balance (how much a customer owes, receivables, overdue payments, ledger)
- supplier_balance (how much is owed to a supplier, payables)
- record_credit_sale (new credit sale / udhaar given to a customer)
- record_customer_payment (new payment received from a customer)
- record_expense (new shop/business expense)
- draft_correction (updating or deducting advance payment on a currently pending transaction draft)
- confirm_pending_draft (user says yes / haan / confirm / save to an active pending draft)
- cancel_pending_draft (user says no / nahi / cancel to an active pending draft)
- inventory_lookup (current stock or inventory value)
- low_stock_analysis (low stock or out-of-stock products)
- product_performance (top-selling, fast-moving, or slow-moving products)
- invoice_creation (create an invoice or bill for a customer)
- gst_calculation (calculate GST amount/total on an amount)
- business_report (daily/weekly/monthly business report or PDF)
- business_growth_advice (how to grow business or get recommendations)
- government_scheme_lookup (Mudra, Udyam, MSME, SVANidhi, government schemes)
- daily_briefing (daily business briefing / summary of today + yesterday + dues + low stock)
- navigate_module (user asks to open/go to a section: dashboard, khata, customers, suppliers, transactions, inventory/products, insights, invoices, schemes, settings)
- general_business_question (general how-to or advisory question)

Return ONLY valid JSON:
{
  "tasks": [
    {
      "intent": "<one of the allowed intents>",
      "period": "today" | "week" | "month" | "last_month" | "all",
      "party_name": "<customer or supplier name if mentioned, else null>",
      "product_name": "<product name if mentioned, else null>",
      "target_module": "<module name if navigate_module, else null>",
      "amount": <numeric amount if mentioned, else null>,
      "advance_paid": <numeric advance amount if draft_correction, else null>,
      "gst_rate": <numeric GST rate if mentioned, else null>,
      "inclusive": false,
      "supply_type": "intrastate" | "interstate"
    }
  ]
}"""


def _fallback_single_intent(text: str, has_pending_draft: bool = False) -> dict:
    low = (text or "").strip().casefold()
    nums = re.findall(r"(\d[\d,]*(?:\.\d{1,2})?)", text or "")
    first_num = nums[0].replace(",", "") if nums else None

    if has_pending_draft:
        if low in ("yes", "y", "haan", "ha", "हाँ", "हा", "हां", "confirm", "save", "ok", "okay", "ठीक है", "कर दो", "સેવ કરો", "હા"):
            return {"intent": "confirm_pending_draft"}
        if low in ("no", "n", "nahi", "नहीं", "cancel", "रद्द", "ना", "રદ"):
            return {"intent": "cancel_pending_draft"}
        if any(w in low for w in ("pehle hi", "advance", "पहले ही", "दे दिए", "આપી દીધા")) and first_num:
            return {"intent": "draft_correction", "advance_paid": first_num}

    period = "month"
    if any(w in low for w in ("today", "aaj", "आज", "આજ")):
        period = "today"
    elif any(w in low for w in ("last month", "pichle mahine", "पिछले महीने", "ગયા મહિને")):
        period = "last_month"
    elif any(w in low for w in ("week", "hafte", "हफ्ते", "અઠવાડિયા")):
        period = "week"

    if any(w in low for w in ("briefing", "ब्रीफिंग", "બ્રીફિંગ")):
        return {"intent": "daily_briefing", "period": "today"}

    if len(low.split()) <= 5 and not any(w in low for w in ("low stock", "list", "report", "बकाया", "बिक्री", "खर्च")) and any(w in low for w in ("खोलो", "दिखाओ", "open ", "go to", "जाओ", "ખોલો")):
        for mod in ("khata", "customers", "suppliers", "transactions", "inventory", "products", "insights", "invoices", "schemes", "settings", "dashboard"):
            if mod in low:
                return {"intent": "navigate_module", "target_module": mod}

    if any(w in low for w in ("scheme", "mudra", "udyam", "msme", "svanidhi", "yojana", "योजना", "યોજના")):
        return {"intent": "government_scheme_lookup", "period": period}

    if any(w in low for w in ("gst", "जीएसटी", "જીએસટી")) and first_num:
        rate = nums[1].replace(",", "") if len(nums) > 1 else "18"
        return {"intent": "gst_calculation", "amount": first_num, "gst_rate": rate}

    if any(w in low for w in ("report", "रिपोर्ट", "રિપોર્ટ", "pdf")):
        return {"intent": "business_report", "period": period}

    if any(w in low for w in ("invoice", "बिल बना", "બિલ બનાવ")):
        return {"intent": "invoice_creation", "amount": first_num, "period": period}

    if any(w in low for w in ("low stock", "कम है", "stock kam", "ખૂટી", "ઓછો સ્ટોક")):
        return {"intent": "low_stock_analysis", "period": period}

    if any(w in low for w in ("selling", "demand", "बिक रहा", "नहीं बिका", "વેચાય")):
        return {"intent": "product_performance", "period": period}

    if any(w in low for w in ("stock", "inventory", "स्टॉक", "इन्वेंटरी", "સ્ટોક")):
        return {"intent": "inventory_lookup", "period": period}

    if any(w in low for w in ("profit", "मुनाफा", "નફો", "margin")):
        return {"intent": "profit_analysis", "period": period}

    if any(w in low for w in ("expense", "खर्च", "ખર્ચ", "kharcha")):
        return {"intent": "expense_analytics", "period": period}

    if any(w in low for w in ("supplier", "सप्लायर", "વેપારી", "payable")):
        return {"intent": "supplier_balance", "period": period}

    if any(w in low for w in ("baaki", "bakaya", "बकाया", "बाकी", "owes", "બાકી", "लेजर", "ledger")):
        return {"intent": "customer_balance", "period": period}

    if any(w in low for w in ("udhaar", "udhar", "उधार", "ઉધાર")) and first_num:
        return {"intent": "record_credit_sale", "amount": first_num}

    if any(w in low for w in ("grow", "बढ़", "વધાર", "recommend", "advice", "improve")):
        return {"intent": "business_growth_advice", "period": period}

    if any(w in low for w in ("sale", "sales", "बिक्री", "વેચાણ", "vechan")):
        return {"intent": "sales_analytics", "period": period}

    return {"intent": "general_business_question", "period": period}


def _fallback_multi_intent_detect(text: str, has_pending_draft: bool = False) -> list[dict]:
    parts = [p.strip() for p in re.split(r",|;| और | and | અને ", text or "") if p.strip()]
    if len(parts) <= 1:
        return [_fallback_single_intent(text, has_pending_draft=has_pending_draft)]

    tasks = []
    seen_intents = set()
    for part in parts[:4]:
        item = _fallback_single_intent(part, has_pending_draft=has_pending_draft)
        if item["intent"] != "general_business_question" and item["intent"] not in seen_intents:
            seen_intents.add(item["intent"])
            tasks.append(item)

    return tasks or [_fallback_single_intent(text, has_pending_draft=has_pending_draft)]


async def detect_intents(
    text: str,
    recent_history: Optional[list[dict]] = None,
    has_pending_draft: bool = False,
) -> list[dict]:
    """Detect one or more intents & structured arguments via Ollama, with deterministic fallback."""
    history_snippet = "\n".join(
        f"{m.get('role', 'user')}: {str(m.get('content', ''))[:160]}"
        for m in (recent_history or [])[-4:]
    )
    extra = f"Active pending transaction draft exists: {has_pending_draft}\n"
    user_prompt = (
        f"{extra}Recent context:\n{history_snippet}\n\nUser message:\n{text}"
        if history_snippet
        else f"{extra}User message:\n{text}"
    )

    payload = {
        "model": settings.OLLAMA_MODEL,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.1},
        "messages": [
            {"role": "system", "content": INTENT_SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    }

    try:
        timeout = min(float(settings.OLLAMA_TIMEOUT), 22.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat",
                json=payload,
            )
            resp.raise_for_status()
            raw = resp.json().get("message", {}).get("content", "")
        parsed = json.loads(raw)
        raw_tasks = parsed.get("tasks") if isinstance(parsed.get("tasks"), list) else [parsed]
        valid_tasks = [t for t in raw_tasks if isinstance(t, dict) and t.get("intent") in VALID_INTENTS]
        return valid_tasks[:4] if valid_tasks else _fallback_multi_intent_detect(text, has_pending_draft)
    except Exception as exc:
        logger.warning("Ollama intent planner fallback triggered: %s", exc)
        return _fallback_multi_intent_detect(text, has_pending_draft)


def _execute_single_task(
    intent_data: dict,
    user_text: str,
    db: Session,
    bid: int,
    pending_draft_id: Optional[int] = None,
) -> Optional[dict]:
    intent = intent_data.get("intent", "general_business_question")
    period = intent_data.get("period") or "month"
    party_name = intent_data.get("party_name")
    product_name = intent_data.get("product_name")
    amount = intent_data.get("amount")

    if intent == "sales_analytics":
        return business_tools.get_sales_summary(db, bid, period=period)
    if intent == "expense_analytics":
        return business_tools.get_expense_summary(db, bid, period=period)
    if intent == "profit_analysis":
        return business_tools.get_profit_summary(db, bid, period=period)
    if intent == "customer_balance":
        return business_tools.get_customer_balance(db, bid, party_name=party_name)
    if intent == "supplier_balance":
        return business_tools.get_supplier_balance(db, bid, party_name=party_name)
    if intent == "record_credit_sale":
        return business_tools.create_transaction_draft_tool(
            db, bid, "credit_sale", amount, party_name=party_name, description=user_text, payment_mode="credit"
        )
    if intent == "record_customer_payment":
        return business_tools.create_transaction_draft_tool(
            db, bid, "customer_payment", amount, party_name=party_name, description=user_text, payment_mode="cash"
        )
    if intent == "record_expense":
        return business_tools.create_transaction_draft_tool(
            db, bid, "expense", amount, party_name=party_name, description=user_text, payment_mode="cash"
        )
    if intent == "draft_correction" and pending_draft_id:
        return business_tools.apply_draft_correction_tool(
            db,
            bid,
            draft_id=pending_draft_id,
            advance_paid=intent_data.get("advance_paid"),
            new_amount=amount,
            party_name=party_name,
        )
    if intent == "confirm_pending_draft" and pending_draft_id:
        return {"tool": "confirm_pending_draft", "status": "confirm_requested", "draft_id": pending_draft_id}
    if intent == "cancel_pending_draft" and pending_draft_id:
        return {"tool": "cancel_pending_draft", "status": "cancel_requested", "draft_id": pending_draft_id}
    if intent == "inventory_lookup":
        return business_tools.get_inventory_summary(db, bid, product_name=product_name)
    if intent == "low_stock_analysis":
        return business_tools.get_low_stock_products(db, bid)
    if intent == "product_performance":
        return business_tools.get_product_performance(db, bid)
    if intent == "invoice_creation":
        return business_tools.create_invoice_draft_tool(
            db, bid, customer_name=party_name, amount_hint=amount
        )
    if intent == "gst_calculation" and amount:
        return business_tools.calculate_gst_tool(
            amount=amount,
            gst_rate=intent_data.get("gst_rate") or 18,
            supply_type=intent_data.get("supply_type") or "intrastate",
            inclusive=bool(intent_data.get("inclusive", False)),
        )
    if intent == "business_report":
        res = business_tools.generate_business_report_tool(db, bid, period=period)
        if res.get("status") == "ok":
            res["pdf_download_url"] = f"/api/reports/export?period={period}&format=pdf"
        return res
    if intent == "business_growth_advice":
        return business_tools.get_business_recommendations(db, bid)
    if intent == "government_scheme_lookup":
        return business_tools.search_government_schemes_tool(db, bid, query=user_text)
    if intent == "daily_briefing":
        return business_tools.get_daily_business_briefing(db, bid)
    if intent == "navigate_module":
        return business_tools.resolve_navigation_action(intent_data.get("target_module") or user_text)

    return None


def execute_business_tools_plan(
    tasks: list[dict],
    user_text: str,
    db: Session,
    bid: int,
    pending_draft_id: Optional[int] = None,
) -> Optional[dict]:
    """Execute 1 or more planned tasks and merge structured outputs cleanly."""
    executed: list[tuple[str, dict]] = []
    for task in tasks:
        res = _execute_single_task(task, user_text, db, bid, pending_draft_id=pending_draft_id)
        if res is not None:
            executed.append((task.get("intent", "general_business_question"), res))

    if not executed:
        return None

    if len(executed) == 1:
        return executed[0][1]

    # Combine multiple independent tool results into one structured response
    combined_kpis: list[dict] = []
    combined_evidence: list[dict] = []
    combined_sources: list[dict] = []
    sections: list[dict] = []
    first_table = None
    action_route = None
    action_label = None
    report_download_url = None
    pdf_download_url = None
    requires_registration = False

    for intent_name, res in executed:
        sections.append({"intent": intent_name, "tool": res.get("tool"), "data": res})
        for k in res.get("kpis") or []:
            if len(combined_kpis) < 6:
                combined_kpis.append(k)
        for ev in res.get("evidence") or []:
            combined_evidence.append(ev)
        for src in res.get("sources") or []:
            combined_sources.append(src)
        if first_table is None and res.get("table"):
            first_table = res["table"]
        if not action_route and res.get("action_route"):
            action_route = res["action_route"]
            action_label = res.get("action_label")
        if res.get("report_download_url"):
            report_download_url = res["report_download_url"]
        if res.get("pdf_download_url"):
            pdf_download_url = res["pdf_download_url"]
        if res.get("requires_registration"):
            requires_registration = True

    return {
        "tool": "multi_intent_orchestrator",
        "status": "guest_restricted" if requires_registration else "ok",
        "requires_registration": requires_registration,
        "sections": sections,
        "kpis": combined_kpis,
        "table": first_table,
        "evidence": combined_evidence[:6],
        "sources": combined_sources or None,
        "action_route": action_route,
        "action_label": action_label,
        "report_download_url": report_download_url,
        "pdf_download_url": pdf_download_url,
    }
