"""
Dynamic context-aware follow-up question generator using local Ollama.
"""
from __future__ import annotations

import json
import logging
from typing import Optional

import httpx

from app.core import settings

logger = logging.getLogger(__name__)

FOLLOWUP_SYSTEM_PROMPT = """You are a contextual follow-up question generator for BharatBiz AI, an AI business assistant for Indian small businesses.

Generate exactly 3 useful follow-up questions based on the user's latest message, the assistant's latest answer, and recent conversation history.

Rules:
1. Every question must be directly relevant to the current conversation.
2. Questions should naturally extend the user's latest query.
3. Do not generate unrelated generic business questions.
4. Avoid repeating questions already asked or suggested recently.
5. Match the user's language:
   - Hindi conversation (hi) -> Hindi suggestions (Devanagari script).
   - Gujarati conversation (gu) -> Gujarati suggestions (Gujarati script).
   - English conversation (en) -> English suggestions.
6. Keep questions short and conversational.
7. Suggest practical questions that a shopkeeper or small business owner would actually ask.
8. Do not invent business figures, transactions, or financial information.
9. If the conversation is about GST, suggest GST-related questions.
10. If the conversation is about sales, suggest sales-related questions.
11. If the conversation is about expenses, suggest expense-related questions.
12. If the conversation is about customer payments, suggest ledger and outstanding-payment questions.
13. If the conversation is about invoices, suggest invoice-related questions.

Return only valid JSON:
{
  "follow_up_questions": [
    "Question 1",
    "Question 2",
    "Question 3"
  ]
}"""

LANG_LABELS = {
    "hi": "Hindi (Devanagari script)",
    "gu": "Gujarati (Gujarati script)",
    "en": "English",
}


async def generate_follow_up_questions(
    user_message: str,
    assistant_response: str,
    recent_history: Optional[list[dict]] = None,
    previous_suggestions: Optional[list[str]] = None,
    business_context: str = "",
    language: str = "en",
) -> list[str]:
    """
    Generate up to 3 contextual follow-up questions via local Ollama.
    Returns [] on any failure so the main AI response is never lost.
    """
    clean_user = (user_message or "").strip()
    clean_assistant = (assistant_response or "").strip()
    if not clean_user or not clean_assistant:
        return []

    lang_code = (language or "en").lower().split("-")[0]
    if lang_code not in LANG_LABELS:
        lang_code = "en"

    history_lines = []
    for msg in (recent_history or [])[-8:]:
        role = msg.get("role", "user")
        content = str(msg.get("content", "")).strip()
        if content:
            history_lines.append(f"{role}: {content[:240]}")

    prev_set = {str(q).strip().casefold() for q in (previous_suggestions or []) if str(q).strip()}
    prev_text = "\n".join(f"- {q}" for q in (previous_suggestions or [])[-6:])

    prompt_parts = [
        f"Target Language: {LANG_LABELS[lang_code]} (code: {lang_code})",
    ]
    if business_context:
        prompt_parts.append(f"Business Context:\n{business_context[:400]}")
    if history_lines:
        prompt_parts.append("Recent Conversation:\n" + "\n".join(history_lines))
    if prev_text:
        prompt_parts.append(f"Previously Suggested Questions (DO NOT REPEAT):\n{prev_text}")

    prompt_parts.append(f"Latest User Message:\n{clean_user}")
    prompt_parts.append(f"Latest Assistant Response:\n{clean_assistant[:600]}")
    prompt_parts.append(
        'Return ONLY valid JSON with key "follow_up_questions" containing an array of EXACTLY 3 distinct short questions in the target language.'
    )

    payload = {
        "model": settings.OLLAMA_MODEL,
        "stream": False,
        "format": "json",
        "options": {"temperature": 0.4, "num_predict": 120},
        "messages": [
            {"role": "system", "content": FOLLOWUP_SYSTEM_PROMPT},
            {"role": "user", "content": "\n\n".join(prompt_parts)},
        ],
    }

    try:
        timeout = min(float(settings.OLLAMA_TIMEOUT), 35.0)
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(
                f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat",
                json=payload,
            )
            resp.raise_for_status()
            raw_content = resp.json().get("message", {}).get("content", "")

        parsed = json.loads(raw_content)
        candidates = parsed.get("follow_up_questions")
        if not isinstance(candidates, list):
            candidates = []

        results: list[str] = []
        seen = set(prev_set)
        seen.add(clean_user.casefold())

        for item in candidates:
            q = str(item or "").strip()
            if not q or len(q) < 4:
                continue
            key = q.casefold()
            if key in seen:
                continue
            seen.add(key)
            results.append(q)
            if len(results) == 3:
                break

        if len(results) < 3:
            for q in _contextual_topup(clean_user, clean_assistant, lang_code):
                if q.casefold() not in seen:
                    seen.add(q.casefold())
                    results.append(q)
                    if len(results) == 3:
                        break

        return results

    except Exception as exc:
        logger.warning("Dynamic follow-up generation failed (returning empty): %s", exc)
        return []


def _contextual_topup(user_msg: str, assistant_msg: str, lang: str) -> list[str]:
    """Topic-matched backup questions used only if Ollama returns fewer than 3 items."""
    text = f"{user_msg} {assistant_msg}".casefold()

    if any(k in text for k in ("gst", "जीएसटी", "જીએસટી", "tax", "टैक्स", "ટેક્સ")):
        pool = {
            "hi": [
                "18% GST जोड़ने के बाद कुल कीमत कितनी होगी?",
                "GST सहित पक्का बिल कैसे बनाएं?",
                "इनपुट टैक्स क्रेडिट (ITC) कैसे क्लेम करें?",
                "अलग-अलग सामान पर GST दरें क्या हैं?",
            ],
            "gu": [
                "18% GST ઉમેર્યા પછી કુલ કિંમત કેટલી થશે?",
                "GST સાથેનું પાકું બિલ કેવી રીતે બનાવવું?",
                "ઇનપુટ ટેક્સ ક્રેડિટ (ITC) કેવી રીતે મેળવવું?",
                "અલગ-અલગ સામાન પર GST દર શું છે?",
            ],
            "en": [
                "What will the total price be after adding 18% GST?",
                "How do I create a GST-compliant invoice?",
                "How can I claim Input Tax Credit (ITC)?",
                "Which GST slab applies to my products?",
            ],
        }
    elif any(k in text for k in ("invoice", "bill", "बिल", "બિલ", "चालान")):
        pool = {
            "hi": [
                "बिल में GST अलग से कैसे दिखाएं?",
                "ग्राहक को WhatsApp पर बिल कैसे भेजें?",
                "क्रेडिट नोट या रिटर्न बिल कैसे बनाएं?",
            ],
            "gu": [
                "બિલમાં GST અલગથી કેવી રીતે બતાવવું?",
                "ગ્રાહકને બિલ કેવી રીતે મોકલવું?",
                "રિટર્ન કે ક્રેડિટ નોટ કેવી રીતે બનાવવી?",
            ],
            "en": [
                "How do I show CGST and SGST separately on an invoice?",
                "What details are mandatory on a GST invoice?",
                "How do I issue a credit note for returned goods?",
            ],
        }
    elif any(k in text for k in ("expense", "kharch", "kharcha", "खर्च", "ખર્ચ")):
        pool = {
            "hi": [
                "इस महीने का सबसे बड़ा खर्च किस मद में हुआ?",
                "पिछले महीने से खर्च कितना बढ़ा या घटा?",
                "दुकान के रोज़मर्रा के खर्च कैसे कम करें?",
            ],
            "gu": [
                "આ મહિનાનો સૌથી મોટો ખર્ચ કયા ખાતામાં થયો?",
                "ગયા મહિના કરતાં ખર્ચ વધ્યો કે ઘટ્યો?",
                "દુકાનના દૈનિક ખર્ચ કેવી રીતે ઘટાડવા?",
            ],
            "en": [
                "Which category had the highest expense this month?",
                "How do my expenses compare to last month?",
                "How can I reduce recurring shop expenses?",
            ],
        }
    elif any(k in text for k in ("udhaar", "udhar", "payment", "mila", "baaki", "रुपये", "ઉધાર", "બાકી", "પૈસા")):
        pool = {
            "hi": [
                "किस ग्राहक का सबसे ज़्यादा पैसा बाकी है?",
                "उधार वसूली के लिए रिमाइंडर कैसे भेजें?",
                "ग्राहक का पूरा खाता लेजर दिखाएं?",
            ],
            "gu": [
                "કયા ગ્રાહકના સૌથી વધુ પૈસા બાકી છે?",
                "બાકી ઉઘરાણી માટે રિમાઇન્ડર કેવી રીતે મોકલવું?",
                "ગ્રાહકનું પૂરું ખાતાવહી (લેજર) બતાવો?",
            ],
            "en": [
                "Which customers have the highest pending balance?",
                "How do I send payment reminders to credit customers?",
                "Show the complete ledger summary for this party?",
            ],
        }
    elif any(k in text for k in ("sale", "sales", "बिक्री", "वेचाण", "વેચાણ")):
        pool = {
            "hi": [
                "नकद बिक्री और उधार बिक्री में कितना अंतर है?",
                "इस हफ्ते की कुल बिक्री कितनी रही?",
                "बिक्री के मुकाबले शुद्ध मुनाफा कितना है?",
            ],
            "gu": [
                "રોકડ વેચાણ અને ઉધાર વેચાણમાં કેટલો તફાવત છે?",
                "આ અઠવાડિયાનું કુલ વેચાણ કેટલું રહ્યું?",
                "વેચાણ સામે ચોખ્ખો નફો કેટલો છે?",
            ],
            "en": [
                "How much of my sales were cash vs credit?",
                "What were my total sales this week?",
                "How does my profit compare to total sales?",
            ],
        }
    else:
        pool = {
            "hi": [
                "आज की कुल बिक्री और खर्च का सारांश बताएं?",
                "मेरा शुद्ध मुनाफा कैसे बढ़ाया जा सकता है?",
                "इस महीने का कैश फ्लो कैसा रहा?",
            ],
            "gu": [
                "આજના કુલ વેચાણ અને ખર્ચનો સારાંશ બતાવો?",
                "મારો ચોખ્ખો નફો કેવી રીતે વધારી શકાય?",
                "આ મહિનાનો કેશ ફ્લો કેવો રહ્યો?",
            ],
            "en": [
                "Show a summary of today's sales and expenses?",
                "How can I improve my net profit margin?",
                "How is my cash flow looking this month?",
            ],
        }

    return pool.get(lang, pool["en"])
