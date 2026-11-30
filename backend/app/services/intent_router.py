"""
Centralized Multi-Intent Conversational AI Orchestrator for BharatBiz AI.

Supports:
- Structured JSON intent & entity extraction via local Ollama (Hindi, Gujarati, English)
- Pydantic validation of extracted quantities, amounts, and items
- Multilingual number & unit normalization
- Database entity resolution (customers, suppliers, products)
- Safe draft-confirmation workflow and read-only analytics routing
"""
from __future__ import annotations

import json
import logging
import re
from typing import Any, Optional

import httpx
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core import settings
from app.services import business_tools
from app.services.nlu_helpers import (
    PRODUCT_ALIAS_GROUPS,
    normalize_multilingual_numbers,
)

logger = logging.getLogger(__name__)

VALID_INTENTS = {
    # Customer & Khata
    "create_customer",
    "update_customer",
    "customer_outstanding",
    "customer_balance",
    "customer_ledger",
    "customer_payment",
    "record_customer_payment",
    "credit_sale",
    "record_credit_sale",
    # Supplier & Purchase
    "create_supplier",
    "supplier_outstanding",
    "supplier_balance",
    "supplier_payment",
    "cash_purchase",
    "credit_purchase",
    # Transactions & Expenses
    "cash_sale",
    "expense",
    "record_expense",
    "sales_return",
    "purchase_return",
    # Inventory
    "create_product",
    "update_product",
    "stock_in",
    "stock_out",
    "stock_adjustment",
    "low_stock_report",
    "low_stock_analysis",
    "inventory_report",
    "inventory_lookup",
    # Invoice
    "create_invoice",
    "invoice_creation",
    "invoice_status",
    "customer_invoice_history",
    # Business Analytics
    "sales_analytics",
    "expense_analytics",
    "purchase_analytics",
    "profit_analytics",
    "profit_analysis",
    "business_summary",
    "daily_briefing",
    "top_selling_products",
    "product_performance",
    "customer_performance",
    # Government & Guidance
    "scheme_information",
    "government_scheme_lookup",
    "compliance_guidance",
    "business_advice",
    "business_growth_advice",
    "gst_calculation",
    "business_report",
    # Navigation & Multi-turn Draft Control
    "navigate_module",
    "draft_correction",
    "confirm_pending_draft",
    "cancel_pending_draft",
    "clarify_direction",
    "clarification_required",
    "unsupported_request",
    "general_question",
    "general_business_question",
}


class ExtractedItem(BaseModel):
    product_name: str
    quantity: float = 1.0
    unit: Optional[str] = None
    unit_price: Optional[float] = None

    @field_validator("quantity")
    @classmethod
    def check_positive_qty(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Quantity must be positive")
        return v

    @field_validator("unit_price")
    @classmethod
    def check_positive_price(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v <= 0:
            return None
        return v


class ExtractedTask(BaseModel):
    intent: str
    transaction_type: Optional[str] = None
    language: Optional[str] = None
    period: str = "month"
    party_name: Optional[str] = None
    party_type: Optional[str] = None
    product_name: Optional[str] = None
    items: list[ExtractedItem] = Field(default_factory=list)
    target_module: Optional[str] = None
    amount: Optional[float] = None
    advance_paid: Optional[float] = None
    payment_mode: Optional[str] = None
    gst_rate: Optional[float] = None
    inclusive: bool = False
    supply_type: str = "intrastate"
    missing_fields: list[str] = Field(default_factory=list)
    clarification_question: Optional[str] = None

    @field_validator("amount", "advance_paid")
    @classmethod
    def check_non_negative_amt(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v <= 0:
            return None
        return v


INTENT_SYSTEM_PROMPT = """You are the structured NLU intent & entity extractor for BharatBiz AI, a voice-first Business Operating System for Indian small businesses.
Users speak in Hindi, Gujarati, English, or Hinglish/Gujlish (including informal speech).

Allowed intents:
- credit_sale (sold goods on credit / udhaar / ઉધારમાં વેચી / उधार बेचे)
- cash_sale (sold goods for cash/UPI / રોકડે વેચાણ / नकद बेचा)
- customer_payment (received money from a customer / ગ્રાહક પાસેથી મળ્યા / ग्राहक से प्राप्त हुए)
- cash_purchase (bought stock for cash / ખરીદી / खरीदे)
- credit_purchase (bought stock on credit from a supplier / ઉધાર ખરીદી)
- supplier_payment (paid money to a supplier / સપ્લાયરને ચૂકવ્યા)
- expense (shop/transport/rent/electricity expense / ખર્ચ / खर्च)
- sales_return / purchase_return
- clarify_direction (ambiguous payment like "Ramesh ko 500 diye" where it is unclear if paid or received, or expense vs loan)
- draft_correction (answering a pending draft question such as unit price "40 रुपये" or advance payment)
- confirm_pending_draft (yes / haan / confirm / save / હા / કર દો)
- cancel_pending_draft (no / nahi / cancel / રદ)
- customer_outstanding / customer_ledger (how much customer owes, bakaya, બાકી)
- supplier_outstanding (how much owed to supplier)
- inventory_report (stock check for a product or all products / સ્ટોક / स्टॉक)
- low_stock_report (low stock items)
- top_selling_products (best selling / fast-moving products)
- sales_analytics / expense_analytics / purchase_analytics / profit_analytics / business_summary / customer_performance
- create_invoice / invoice_status / customer_invoice_history
- create_customer / update_customer / create_supplier / create_product / update_product / stock_in / stock_out / stock_adjustment
- scheme_information (Mudra, Udyam, MSME, SVANidhi, government schemes)
- gst_calculation / business_report / business_advice / compliance_guidance
- navigate_module (ONLY when user explicitly asks to open/go to a page like "open khata")
- general_question / clarification_required / unsupported_request

CRITICAL RULES:
1. Never invent missing prices or amounts. If user says "2 kg potato sold on credit" without price, leave amount=null and put unit_price in missing_fields.
2. Convert Hindi/Gujarati number words (બે=2, दो=2, વીસ=20, बीस=20) to numeric values.
3. Extract items array when product + quantity are mentioned: [{"product_name": "બટાકા", "quantity": 2, "unit": "kg", "unit_price": null}].
4. Do NOT route a sale/purchase/expense command to navigate_module or sales_analytics!

Return ONLY valid JSON:
{
  "tasks": [
    {
      "intent": "<allowed intent>",
      "transaction_type": "<credit_sale|cash_sale|customer_payment|cash_purchase|credit_purchase|supplier_payment|expense|null>",
      "language": "hi" | "gu" | "en",
      "period": "today" | "week" | "month" | "last_month" | "all",
      "party_name": "<customer or supplier name if mentioned, else null>",
      "party_type": "customer" | "supplier" | null,
      "product_name": "<product name if single lookup, else null>",
      "items": [
        {"product_name": "<name>", "quantity": 2, "unit": "kg", "unit_price": null}
      ],
      "target_module": "<module if navigate_module, else null>",
      "amount": null,
      "advance_paid": null,
      "payment_mode": "credit" | "cash" | "upi" | "bank" | null,
      "gst_rate": null,
      "inclusive": false,
      "supply_type": "intrastate" | "interstate",
      "missing_fields": []
    }
  ]
}"""

_UNIT_PATTERNS = {
    "kg": ("kg", "kilo", "kilogram", "kilograms", "किलो", "કિલો", "કિલોગ્રામ"),
    "gm": ("gm", "gram", "grams", "ग्राम", "ગ્રામ"),
    "ltr": ("l", "ltr", "litre", "liter", "litres", "liters", "लीटर", "લિટર"),
    "pcs": ("pcs", "pc", "piece", "pieces", "packet", "pack", "नग", "પીસ", "પેકેટ"),
}


def _detect_lang(text: str) -> str:
    if any("\u0A80" <= ch <= "\u0AFF" for ch in text):
        return "gu"
    if any("\u0900" <= ch <= "\u097F" for ch in text):
        return "hi"
    return "en"


def _extract_items_heuristic(norm_text: str) -> list[dict]:
    """Extract (quantity, unit, product_name) from normalized multilingual text."""
    low = norm_text.casefold()
    found_product = None
    for group in PRODUCT_ALIAS_GROUPS:
        for alias in group:
            if alias in low:
                found_product = alias
                break
        if found_product:
            break
    if not found_product:
        return []

    qty = 1.0
    unit = None
    unit_words = [u for variants in _UNIT_PATTERNS.values() for u in variants]
    unit_regex = "|".join(re.escape(w) for w in sorted(unit_words, key=len, reverse=True))
    m = re.search(rf"(\d+(?:\.\d+)?)\s*({unit_regex})\b", low, re.IGNORECASE)
    if m:
        qty = float(m.group(1))
        raw_unit = m.group(2).lower()
        for canonical, variants in _UNIT_PATTERNS.items():
            if raw_unit in variants:
                unit = canonical
                break
    else:
        nums = re.findall(r"(\d+(?:\.\d+)?)", norm_text)
        if nums:
            qty = float(nums[0])

    return [{"product_name": found_product, "quantity": qty, "unit": unit, "unit_price": None}]


def _extract_party_heuristic(text: str) -> Optional[str]:
    patterns = [
        r"([A-Za-z\u0900-\u097F\u0A80-\u0AFF]+(?:\s+[A-Za-z\u0900-\u097F\u0A80-\u0AFF]+)?)\s*(?:ને|को|से|પાસેથી|to|from)\b",
        r"(?:to|from)\s+([A-Za-z]+(?:\s+[A-Za-z]+)?)",
    ]
    skip = {"મેં", "मैंने", "i", "we", "me", "आज", "આજ", "today", "transport", "ट्रांसपोर्ट"}
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            cand = m.group(1).strip()
            if cand.casefold() not in skip and len(cand) >= 2:
                return cand
    return None


def _fallback_single_intent(text: str, has_pending_draft: bool = False) -> dict:
    norm_text = normalize_multilingual_numbers(text or "")
    low = norm_text.strip().casefold()
    lang = _detect_lang(text or "")
    nums = re.findall(r"(\d[\d,]*(?:\.\d{1,2})?)", norm_text)
    first_num = float(nums[0].replace(",", "")) if nums else None

    if has_pending_draft:
        if low in ("yes", "y", "haan", "ha", "हाँ", "हा", "हां", "confirm", "save", "ok", "okay", "ठीक है", "कर दो", "સેવ કરો", "હા"):
            return {"intent": "confirm_pending_draft", "language": lang}
        if low in ("no", "n", "nahi", "नहीं", "cancel", "रद्द", "ना", "રદ"):
            return {"intent": "cancel_pending_draft", "language": lang}
        if any(w in low for w in ("pehle hi", "advance", "पहले ही", "આપી દીધા")) and first_num:
            return {"intent": "draft_correction", "advance_paid": first_num, "language": lang}
        # Direct numeric answer to a missing price/amount clarification (e.g., "40 रुपये" or "₹40")
        if first_num and len(low.split()) <= 5 and not any(
            w in low for w in ("sale", "udhaar", "udhar", "उधार", "ઉધાર", "stock", "expense", "ખર્ચ", "खर्च")
        ):
            return {"intent": "draft_correction", "amount": first_num, "language": lang}

    period = "month"
    if any(w in low for w in ("today", "aaj", "आज", "આજ")):
        period = "today"
    elif any(w in low for w in ("last month", "pichle mahine", "पिछले महीने", "ગયા મહિને")):
        period = "last_month"
    elif any(w in low for w in ("week", "hafte", "हफ्ते", "અઠવાડિયા")):
        period = "week"

    if any(w in low for w in ("briefing", "ब्रीफिंग", "બ્રીફिंग")):
        return {"intent": "business_summary", "period": "today", "language": lang}

    if len(low.split()) <= 5 and not any(w in low for w in ("low stock", "list", "report", "बकाया", "बिक्री", "खर्च")) and any(w in low for w in ("खोलो", "दिखाओ", "open ", "go to", "जाओ", "ખોલો")):
        for mod in ("khata", "customers", "suppliers", "transactions", "inventory", "products", "insights", "invoices", "schemes", "settings", "dashboard"):
            if mod in low:
                return {"intent": "navigate_module", "target_module": mod, "language": lang}

    if any(w in low for w in ("scheme", "mudra", "udyam", "msme", "svanidhi", "yojana", "योजना", "યોજના")):
        return {"intent": "scheme_information", "period": period, "language": lang}

    if any(w in low for w in ("gst", "जीएसटी", "જીએસટી")) and first_num:
        rate = float(nums[1].replace(",", "")) if len(nums) > 1 else 18.0
        return {"intent": "gst_calculation", "amount": first_num, "gst_rate": rate, "language": lang}

    if any(w in low for w in ("report", "रिपोर्ट", "રિપોર્ટ", "pdf")):
        return {"intent": "business_report", "period": period, "language": lang}

    if any(w in low for w in ("invoice", "बिल बना", "બિલ બનાવ")):
        return {"intent": "create_invoice", "amount": first_num, "period": period, "language": lang}

    if any(w in low for w in ("low stock", "कम है", "stock kam", "ખૂટી", "ઓછો સ્ટોક")):
        return {"intent": "low_stock_report", "period": period, "language": lang}

    if any(w in low for w in ("selling", "demand", "ज्यादा बिक", "सबसे ज्यादा", "बिक रहा", "नहीं बिका", "સૌથી વધુ")):
        return {"intent": "top_selling_products", "period": period, "language": lang}

    items = _extract_items_heuristic(norm_text)
    party_name = _extract_party_heuristic(text or "")

    if any(w in low for w in ("stock", "inventory", "स्टॉक", "इन्वेंटरी", "સ્ટોક")):
        pname = items[0]["product_name"] if items else None
        return {"intent": "inventory_report", "product_name": pname, "period": period, "language": lang}

    if any(w in low for w in ("profit", "मुनाफा", "નફો", "margin")):
        return {"intent": "profit_analytics", "period": period, "language": lang}

    # Read-only analytics questions
    is_question = "?" in low or any(w in low for w in ("कितनी", "कितना", "કેટલું", "કેટલી", "how much", "what is", "total"))
    if is_question:
        if any(w in low for w in ("baaki", "bakaya", "बकाया", "बाकी", "owes", "બાકી", "लेजर", "ledger")):
            if any(w in low for w in ("supplier", "सप्लायर", "વેપારી")):
                return {"intent": "supplier_outstanding", "party_name": party_name, "period": period, "language": lang}
            return {"intent": "customer_outstanding", "party_name": party_name, "period": period, "language": lang}
        if any(w in low for w in ("expense", "खर्च", "ખર્ચ", "kharcha")):
            return {"intent": "expense_analytics", "period": period, "language": lang}
        if any(w in low for w in ("sale", "sales", "बिक्री", "વેચાણ", "vechan")):
            return {"intent": "sales_analytics", "period": period, "language": lang}

    # Action intents: Credit Sale
    if any(w in low for w in ("udhaar", "udhar", "उधार", "ઉધાર", "credit")) and (
        items or first_num or any(w in low for w in ("વેચી", "बेचे", "sold", "sale", "diya", "diye", "આપ્યા"))
    ):
        return {
            "intent": "credit_sale",
            "transaction_type": "credit_sale",
            "party_name": party_name,
            "party_type": "customer",
            "items": items,
            "amount": None if items else first_num,
            "payment_mode": "credit",
            "language": lang,
        }

    # Customer payment received
    if any(w in low for w in ("प्राप्त", "मिला", "मिले", "મળ્યા", "મળ્યું", "received")) and first_num:
        return {
            "intent": "customer_payment",
            "transaction_type": "customer_payment",
            "party_name": party_name,
            "party_type": "customer",
            "amount": first_num,
            "payment_mode": "cash",
            "language": lang,
        }

    # Purchase from supplier
    if any(w in low for w in ("खरीद", "ખરીદ", "bought", "purchase")):
        is_credit = any(w in low for w in ("उधार", "ઉધાર", "credit"))
        tx_type = "credit_purchase" if is_credit else "cash_purchase"
        return {
            "intent": tx_type,
            "transaction_type": tx_type,
            "party_name": party_name,
            "party_type": "supplier",
            "items": items,
            "amount": None if items else first_num,
            "payment_mode": "credit" if is_credit else "cash",
            "language": lang,
        }

    # Expense
    if any(w in low for w in ("expense", "खर्च", "ખર્ચ", "kharcha", "spent")) and first_num:
        return {
            "intent": "expense",
            "transaction_type": "expense",
            "amount": first_num,
            "payment_mode": "cash",
            "language": lang,
        }

    # Ambiguous "X ko Y rupaye diye"
    if party_name and first_num and any(w in low for w in ("दिए", "દિયે", "આપ્યા", "diye", "paid")):
        return {
            "intent": "clarify_direction",
            "party_name": party_name,
            "amount": first_num,
            "language": lang,
        }

    if any(w in low for w in ("supplier", "सप्लायर", "વેપારી", "payable")):
        return {"intent": "supplier_outstanding", "party_name": party_name, "period": period, "language": lang}

    if any(w in low for w in ("baaki", "bakaya", "बकाया", "बाकी", "owes", "બાકી", "लेजर", "ledger")):
        return {"intent": "customer_outstanding", "party_name": party_name, "period": period, "language": lang}

    if any(w in low for w in ("grow", "बढ़", "વધાર", "recommend", "advice", "improve")):
        return {"intent": "business_advice", "period": period, "language": lang}

    if any(w in low for w in ("sale", "sales", "बिक्री", "વેચાણ", "vechan")):
        return {"intent": "sales_analytics", "period": period, "language": lang}

    return {"intent": "general_question", "period": period, "language": lang}


def _fallback_multi_intent_detect(text: str, has_pending_draft: bool = False) -> list[dict]:
    parts = [p.strip() for p in re.split(r",|;| और | and | અને ", text or "") if p.strip()]
    if len(parts) <= 1:
        return [_fallback_single_intent(text, has_pending_draft=has_pending_draft)]

    tasks = []
    seen_intents = set()
    for part in parts[:4]:
        item = _fallback_single_intent(part, has_pending_draft=has_pending_draft)
        if item["intent"] not in ("general_question", "general_business_question") and item["intent"] not in seen_intents:
            seen_intents.add(item["intent"])
            tasks.append(item)

    return tasks or [_fallback_single_intent(text, has_pending_draft=has_pending_draft)]


def _validate_tasks(raw_tasks: list[Any]) -> list[dict]:
    validated: list[dict] = []
    for raw in raw_tasks:
        if not isinstance(raw, dict):
            continue
        intent = raw.get("intent")
        if intent not in VALID_INTENTS:
            continue
        try:
            model = ExtractedTask.model_validate(raw)
            validated.append(model.model_dump())
        except Exception:
            continue
    return validated[:4]


async def detect_intents(
    text: str,
    recent_history: Optional[list[dict]] = None,
    has_pending_draft: bool = False,
) -> list[dict]:
    """Detect structured intents & entities via fast deterministic rules or Ollama JSON."""
    fast_tasks = _fallback_multi_intent_detect(text, has_pending_draft=has_pending_draft)

    # Fast-path only for unambiguous non-entity read-only / confirm / cancel / nav commands
    unambiguous_fast = {
        "confirm_pending_draft",
        "cancel_pending_draft",
        "draft_correction",
        "navigate_module",
        "business_summary",
        "daily_briefing",
        "low_stock_report",
        "low_stock_analysis",
        "top_selling_products",
        "product_performance",
        "scheme_information",
        "government_scheme_lookup",
        "business_report",
        "gst_calculation",
    }
    if all(t.get("intent") in unambiguous_fast for t in fast_tasks):
        return fast_tasks

    # For transactions, entity lookups, or open queries, run structured Ollama JSON extraction
    norm_hint = normalize_multilingual_numbers(text or "")
    history_snippet = "\n".join(
        f"{m.get('role', 'user')}: {str(m.get('content', ''))[:160]}"
        for m in (recent_history or [])[-4:]
    )
    extra = f"Active pending transaction draft exists: {has_pending_draft}\nNormalized numbers hint: {norm_hint}\n"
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
        valid_tasks = _validate_tasks(raw_tasks)
        if valid_tasks:
            # Merge deterministic items if LLM missed them on item-based commands
            for idx, task in enumerate(valid_tasks):
                if not task.get("items") and idx < len(fast_tasks) and fast_tasks[idx].get("items"):
                    task["items"] = fast_tasks[idx]["items"]
                if not task.get("party_name") and idx < len(fast_tasks) and fast_tasks[idx].get("party_name"):
                    task["party_name"] = fast_tasks[idx]["party_name"]
            return valid_tasks
        return fast_tasks
    except Exception as exc:
        logger.warning("Ollama intent planner fallback triggered: %s", exc)
        return fast_tasks


def _execute_single_task(
    intent_data: dict,
    user_text: str,
    db: Session,
    bid: int,
    pending_draft_id: Optional[int] = None,
) -> Optional[dict]:
    intent = intent_data.get("intent", "general_question")
    period = intent_data.get("period") or "month"
    party_name = intent_data.get("party_name")
    party_type = intent_data.get("party_type")
    product_name = intent_data.get("product_name")
    items = intent_data.get("items") or []
    amount = intent_data.get("amount")
    lang = intent_data.get("language") or _detect_lang(user_text)

    if intent in ("sales_analytics", "purchase_analytics"):
        return business_tools.get_sales_summary(db, bid, period=period)
    if intent == "expense_analytics":
        return business_tools.get_expense_summary(db, bid, period=period)
    if intent in ("profit_analytics", "profit_analysis"):
        return business_tools.get_profit_summary(db, bid, period=period)
    if intent in ("customer_outstanding", "customer_balance", "customer_ledger", "customer_performance"):
        return business_tools.get_customer_balance(db, bid, party_name=party_name)
    if intent in ("supplier_outstanding", "supplier_balance"):
        return business_tools.get_supplier_balance(db, bid, party_name=party_name)

    if intent == "clarify_direction":
        return business_tools.clarify_transaction_direction_tool(party_name, amount, lang=lang)

    if intent in (
        "credit_sale", "record_credit_sale", "cash_sale",
        "customer_payment", "record_customer_payment",
        "cash_purchase", "credit_purchase", "supplier_payment",
        "expense", "record_expense", "sales_return", "purchase_return",
    ):
        tx_map = {
            "record_credit_sale": "credit_sale",
            "record_customer_payment": "customer_payment",
            "record_expense": "expense",
        }
        tx_type = tx_map.get(intent, intent)
        pmode = intent_data.get("payment_mode") or ("credit" if "credit" in tx_type else "cash")
        return business_tools.create_transaction_draft_tool(
            db,
            bid,
            tx_type,
            amount,
            party_name=party_name,
            description=user_text,
            payment_mode=pmode,
            items=items,
            party_type=party_type,
            lang=lang,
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

    if intent in ("inventory_report", "inventory_lookup"):
        pname = product_name or (items[0]["product_name"] if items else None)
        return business_tools.get_inventory_summary(db, bid, product_name=pname)
    if intent in ("low_stock_report", "low_stock_analysis"):
        return business_tools.get_low_stock_products(db, bid)
    if intent in ("top_selling_products", "product_performance"):
        return business_tools.get_product_performance(db, bid)

    if intent in ("create_invoice", "invoice_creation"):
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
    if intent in ("business_advice", "business_growth_advice"):
        return business_tools.get_business_recommendations(db, bid)
    if intent in ("scheme_information", "government_scheme_lookup", "compliance_guidance"):
        return business_tools.search_government_schemes_tool(db, bid, query=user_text)
    if intent in ("business_summary", "daily_briefing"):
        return business_tools.get_daily_business_briefing(db, bid)
    if intent == "navigate_module":
        return business_tools.resolve_navigation_action(intent_data.get("target_module") or user_text)

    if intent in ("create_customer", "update_customer"):
        return business_tools.create_party_draft_tool(
            db, bid, party_type="customer", party_name=party_name, notes=user_text, lang=lang
        )
    if intent in ("create_supplier", "update_supplier"):
        return business_tools.create_party_draft_tool(
            db, bid, party_type="supplier", party_name=party_name, notes=user_text, lang=lang
        )
    if intent in ("create_product", "update_product"):
        pname = product_name or (items[0]["product_name"] if items else None)
        return business_tools.create_product_draft_tool(
            db,
            bid,
            product_name=pname,
            selling_price=amount,
            stock_qty=items[0]["quantity"] if items else None,
            unit=(items[0].get("unit") if items else None) or "pcs",
            lang=lang,
        )
    if intent in ("stock_in", "stock_out", "stock_adjustment"):
        mv = "in" if intent == "stock_in" else ("out" if intent == "stock_out" else "adjustment")
        pname = product_name or (items[0]["product_name"] if items else None)
        qty = items[0]["quantity"] if items else amount
        unit = items[0].get("unit") if items else None
        return business_tools.create_inventory_draft_tool(
            db, bid, movement_type=mv, product_name=pname, quantity=qty, unit=unit, reason=user_text, lang=lang
        )
    if intent in ("invoice_status", "customer_invoice_history", "invoice_lookup"):
        return business_tools.resolve_navigation_action("invoices")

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
            executed.append((task.get("intent", "general_question"), res))

    if not executed:
        return None

    if len(executed) == 1:
        return executed[0][1]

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
            action_label = res["action_label"]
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
