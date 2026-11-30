"""
Voice / Speech-to-Text / Ollama router for BharatBiz AI.

Endpoints
---------
POST /api/voice/transcribe       – Accept audio upload, run Faster-Whisper, return transcript.
POST /api/voice/parse            – Accept transcript text, run Ollama NLU, return VoiceDraft.
POST /api/voice/drafts/{id}/confirm – Confirm a pending draft → create Transaction.
POST /api/voice/drafts/{id}/cancel  – Cancel a pending draft.
POST /api/voice/tts                 – Convert text reply to MP3 speech audio.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import re
import tempfile
from typing import Optional

import httpx
from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.ai import ollama_json
from app.core import settings
from app.db import get_db
from app.models import Party, Product, StockMovement, Transaction, User, VoiceDraft
from app.security import optional_current_user, optional_business_id
from app.services import whisper_service
from app.services import tts_service
from app.services.business_tools import create_transaction_draft_tool
from app.services.intent_router import detect_intents
from app.services.nlu_helpers import resolve_party_entity

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/voice", tags=["Voice / Whisper STT / Ollama"])

# 25 MB upload limit – protects the server from oversized payloads
MAX_AUDIO_BYTES = 25 * 1024 * 1024

VALID_TRANSACTION_TYPES = {
    "cash_sale",
    "credit_sale",
    "cash_purchase",
    "credit_purchase",
    "expense",
    "sales_return",
    "purchase_return",
}

TRANSACTION_ALIASES = {
    "sale": "cash_sale",
    "credit_given": "credit_sale",
    "purchase": "cash_purchase",
    "payment_received": "customer_payment",
    "payment_made": "supplier_payment",
}


# ---------------------------------------------------------------------------
# Input schemas
# ---------------------------------------------------------------------------

class VoiceIn(BaseModel):
    transcript: str


# ---------------------------------------------------------------------------
# Fallback parser (used when Ollama is unavailable)
# ---------------------------------------------------------------------------

def basic_parse(text: str) -> dict:
    """
    Minimal regex-based fallback parser.
    Detects amount and coarse transaction type from Hindi/Gujarati/English text.
    """
    amount_match = re.search(r"(\d[\d,]*(?:\.\d{1,2})?)", text)
    if not amount_match:
        raise HTTPException(422, "Amount not detected. Please edit the transcript.")

    amount = amount_match.group(1).replace(",", "")
    low = text.casefold()

    if any(w in low for w in ["expense", "kharcha", "kharch", "ખર્ચ"]):
        typ = "expense"
    elif any(w in low for w in ["udhaar", "udhar", "credit", "ઉધાર"]):
        typ = "credit_sale"
    else:
        typ = "cash_sale"

    return {
        "intent": "record_transaction",
        "transaction_type": typ,
        "party_name": None,
        "amount": amount,
        "description": text,
        "payment_mode": "credit" if typ == "credit_sale" else "cash",
    }


# ---------------------------------------------------------------------------
# POST /api/voice/transcribe
# ---------------------------------------------------------------------------

async def _gemini_transcribe_audio(raw_bytes: bytes, mime_type: str, lang_hint: Optional[str]) -> str:
    """Transcribe browser audio via Gemini multimodal API when local Faster-Whisper is absent."""
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise HTTPException(503, "Speech recognition service is not available.")
    model = (settings.GEMINI_MODEL or "gemini-flash-lite-latest").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    lang_note = (
        "Hindi (Devanagari)" if lang_hint == "hi"
        else "Gujarati" if lang_hint == "gu"
        else "English, Hindi, or Gujarati"
    )
    payload = {
        "contents": [
            {
                "parts": [
                    {
                        "text": (
                            f"Transcribe this spoken audio accurately in {lang_note}. "
                            "Return ONLY the exact spoken transcript text with no quotes, labels, or extra commentary. "
                            "If no speech is audible, return an empty string."
                        )
                    },
                    {
                        "inline_data": {
                            "mime_type": mime_type,
                            "data": base64.b64encode(raw_bytes).decode("ascii"),
                        }
                    },
                ]
            }
        ],
        "generationConfig": {"temperature": 0.0, "maxOutputTokens": 256},
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()
    candidates = data.get("candidates") or []
    parts = ((candidates[0].get("content") or {}).get("parts") or []) if candidates else []
    text = " ".join(str(p.get("text") or "") for p in parts).strip()
    return text


@router.post("/transcribe")
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form("hi"),
    u: User = Depends(optional_current_user),
):
    """
    Accept a browser audio upload (WebM/Opus, WAV, MP3, OGG, MP4/M4A),
    run Faster-Whisper (or Gemini multimodal fallback), and return the transcript.

    The temporary file is deleted even if transcription fails.
    """
    # Read the entire upload into memory first so we can enforce the size limit
    # before writing to disk.
    raw = await audio.read()

    if not raw:
        raise HTTPException(400, "Empty audio upload. Please record some audio before submitting.")

    if len(raw) > MAX_AUDIO_BYTES:
        raise HTTPException(
            413,
            f"Audio file is too large (max {MAX_AUDIO_BYTES // (1024 * 1024)} MB).",
        )

    # Derive a safe extension from the original filename – never trust it blindly
    original_name = audio.filename or "recording.webm"
    ext = os.path.splitext(original_name)[1].lower() or ".webm"
    # Only allow known audio extensions
    allowed_exts = {".webm", ".wav", ".mp3", ".mp4", ".m4a", ".ogg", ".opus"}
    if ext not in allowed_exts:
        ext = ".webm"

    req_lang = (language or "").strip().lower().split("-")[0]
    lang: Optional[str] = req_lang if req_lang in ("hi", "gu", "en") else None

    if not whisper_service.is_available():
        mime_map = {
            ".webm": "audio/webm",
            ".wav": "audio/wav",
            ".mp3": "audio/mp3",
            ".mp4": "audio/mp4",
            ".m4a": "audio/mp4",
            ".ogg": "audio/ogg",
            ".opus": "audio/ogg",
        }
        mime_type = (audio.content_type or "").split(";")[0].strip() or mime_map.get(ext, "audio/webm")
        try:
            transcript = await _gemini_transcribe_audio(raw, mime_type, lang)
        except HTTPException:
            raise
        except Exception as exc:
            logger.error("Gemini audio transcription error: %s", exc)
            raise HTTPException(502, "Transcription failed. Please try again.") from exc
        if not transcript:
            raise HTTPException(422, "No speech detected. Please speak clearly and try again.")
        if any("\u0A80" <= ch <= "\u0AFF" for ch in transcript):
            final_lang = "gu"
        elif any("\u0900" <= ch <= "\u097F" for ch in transcript):
            final_lang = "hi"
        else:
            final_lang = lang or "en"
        return {
            "success": True,
            "transcript": transcript,
            "language": final_lang,
            "language_probability": 0.95,
            "low_confidence": False,
            "provider": "gemini",
        }

    tmp_path: Optional[str] = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
            tmp.write(raw)
            tmp_path = tmp.name

        result = await whisper_service.transcribe_audio(tmp_path, language=lang)

        transcript = result["text"]
        if not transcript:
            raise HTTPException(
                422,
                "No speech detected. Please speak clearly and try again.",
            )

        if any("\u0A80" <= ch <= "\u0AFF" for ch in transcript):
            final_lang = "gu"
        elif any("\u0900" <= ch <= "\u097F" for ch in transcript):
            final_lang = "hi"
        elif lang in ("hi", "gu", "en"):
            final_lang = lang
        else:
            raw_det = (result["language"] or "en").lower().split("-")[0]
            final_lang = raw_det if raw_det in ("hi", "gu", "en") else ("hi" if raw_det == "ur" else "en")

        prob = float(result["language_probability"])
        return {
            "success": True,
            "transcript": transcript,
            "language": final_lang,
            "language_probability": prob,
            "low_confidence": prob < 0.55,
            "provider": "faster-whisper",
        }

    except HTTPException:
        raise
    except ValueError as exc:
        # Raised by whisper_service when transcript is empty
        raise HTTPException(422, str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(503, "Speech recognition service error. Please try again.") from exc
    except Exception as exc:  # pylint: disable=broad-except
        logger.error("Transcription error: %s", exc)
        raise HTTPException(502, "Transcription failed. Please try again.") from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass  # Best-effort cleanup


# ---------------------------------------------------------------------------
# POST /api/voice/parse
# ---------------------------------------------------------------------------

@router.post("/parse")
async def parse(
    x: VoiceIn,
    db: Session = Depends(get_db),
    u: User = Depends(optional_current_user),
):
    """
    Unified NLU parser sharing the same intent detection, entity resolution,
    and product price calculation pipeline as chat.
    """
    bid = optional_business_id(u, db)
    tasks = await detect_intents(x.transcript, recent_history=None, has_pending_draft=False)
    task = tasks[0] if tasks else {}
    tx_type = task.get("transaction_type") or task.get("intent") or "cash_sale"
    if tx_type not in VALID_TRANSACTION_TYPES and tx_type not in ("customer_payment", "supplier_payment"):
        fallback = basic_parse(x.transcript)
        tx_type = fallback["transaction_type"]
        amount = fallback["amount"]
        items = []
        party_name = None
        pmode = fallback["payment_mode"]
    else:
        amount = task.get("amount")
        items = task.get("items") or []
        party_name = task.get("party_name")
        pmode = task.get("payment_mode") or ("credit" if "credit" in tx_type else "cash")

    if bid > 0:
        res = create_transaction_draft_tool(
            db,
            bid,
            tx_type,
            amount,
            party_name=party_name,
            description=x.transcript,
            payment_mode=pmode,
            items=items,
            party_type=task.get("party_type"),
            lang=task.get("language") or "en",
        )
        draft = res.get("draft")
        if draft:
            return {
                "draft_id": draft["draft_id"],
                "intent": draft.get("intent", "record_transaction"),
                "transaction_type": draft["transaction_type"],
                "party_name": draft.get("party_name"),
                "party": draft.get("party_name"),
                "amount": draft.get("amount"),
                "items": draft.get("items") or [],
                "description": draft.get("description", x.transcript),
                "payment_mode": draft.get("payment_mode", pmode),
                "original_transcript": x.transcript,
                "status": draft.get("status", "pending_confirmation"),
                "confirmation_required": True,
                "date": draft.get("transaction_date"),
                "missing_fields": draft.get("missing_fields") or [],
                "message": res.get("message"),
            }

    fallback = basic_parse(x.transcript)
    draft = VoiceDraft(
        business_id=bid,
        transcript=x.transcript,
        payload=json.dumps(fallback, ensure_ascii=False),
        status="pending",
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)

    return {
        "draft_id": draft.id,
        "intent": fallback.get("intent", "record_transaction"),
        "transaction_type": fallback["transaction_type"],
        "party_name": None,
        "party": None,
        "amount": fallback["amount"],
        "description": fallback.get("description", x.transcript),
        "payment_mode": fallback.get("payment_mode", "cash"),
        "original_transcript": x.transcript,
        "status": "pending_confirmation",
        "confirmation_required": True,
        "date": None,
        "missing_fields": [],
    }


# ---------------------------------------------------------------------------
# POST /api/voice/drafts/{did}/confirm
# ---------------------------------------------------------------------------

class ConfirmDraftIn(BaseModel):
    transaction_type: Optional[str] = None
    party_name: Optional[str] = None
    party_id: Optional[int] = None
    amount: Optional[float] = None
    description: Optional[str] = None
    payment_mode: Optional[str] = None
    items: Optional[list[dict]] = None


@router.post("/drafts/{did}/confirm")
def confirm(
    did: int,
    overrides: Optional[ConfirmDraftIn] = Body(default=None),
    db: Session = Depends(get_db),
    u: User = Depends(optional_current_user),
):
    """
    Confirm a pending VoiceDraft → create a Transaction.
    Accepts optional inline edits from the dynamic form.
    Idempotent: returns 409 if already processed, preventing duplicate saves.
    """
    bid = optional_business_id(u, db)
    draft = db.query(VoiceDraft).filter_by(id=did, business_id=bid).first()

    if not draft:
        raise HTTPException(404, "Draft not found.")
    if draft.status != "pending":
        raise HTTPException(409, "This draft has already been processed.")

    payload = json.loads(draft.payload)
    if overrides:
        if overrides.transaction_type:
            payload["transaction_type"] = TRANSACTION_ALIASES.get(
                overrides.transaction_type, overrides.transaction_type
            )
        if overrides.party_name is not None:
            payload["party_name"] = overrides.party_name
        if overrides.party_id is not None:
            payload["party_id"] = overrides.party_id
        if overrides.amount is not None:
            payload["amount"] = str(overrides.amount)
            payload["missing_fields"] = [
                f for f in (payload.get("missing_fields") or []) if f not in ("amount", "unit_price")
            ]
        if overrides.description is not None:
            payload["description"] = overrides.description
        if overrides.payment_mode is not None:
            payload["payment_mode"] = overrides.payment_mode
        if overrides.items is not None:
            payload["items"] = overrides.items

    if payload.get("missing_fields"):
        raise HTTPException(422, "Draft is missing required details before confirmation.")

    try:
        amt_val = float(payload.get("amount") or 0)
    except (TypeError, ValueError):
        amt_val = 0
    if amt_val <= 0:
        raise HTTPException(422, "Draft amount must be greater than zero.")

    # Resolve party_id from payload or multilingual name lookup
    party_id: Optional[int] = payload.get("party_id")
    if not party_id and payload.get("party_name"):
        res = resolve_party_entity(db, bid, payload["party_name"])
        if res["status"] == "resolved":
            party_id = res["party"].id

    tx_type = payload["transaction_type"]
    transaction = Transaction(
        business_id=bid,
        party_id=party_id,
        transaction_type=tx_type,
        amount=payload["amount"],
        description=payload.get("description", draft.transcript),
        source="voice",
    )
    db.add(transaction)

    # Update inventory stock & stock movements for item-based drafts
    for it in payload.get("items") or []:
        prod_id = it.get("product_id")
        qty = float(it.get("quantity") or 0)
        if not prod_id or qty <= 0:
            continue
        prod = db.query(Product).filter(Product.id == prod_id, Product.business_id == bid).first()
        if not prod:
            continue
        if tx_type in ("cash_sale", "credit_sale", "purchase_return"):
            prod.stock_qty = max(0.0, float(prod.stock_qty or 0) - qty)
            mv_type = "out"
        elif tx_type in ("cash_purchase", "credit_purchase", "sales_return"):
            prod.stock_qty = float(prod.stock_qty or 0) + qty
            mv_type = "in"
        else:
            continue
        db.add(
            StockMovement(
                business_id=bid,
                product_id=prod.id,
                movement_type=mv_type,
                quantity=qty,
                unit_cost=it.get("unit_price"),
                notes=f"Voice/AI {tx_type} (Draft #{draft.id})",
            )
        )

    draft.status = "confirmed"
    db.commit()
    db.refresh(transaction)

    return {
        "transaction_id": transaction.id,
        "status": "saved",
        "message": "Transaction saved successfully.",
    }


# ---------------------------------------------------------------------------
# POST /api/voice/drafts/{did}/cancel
# ---------------------------------------------------------------------------

@router.post("/drafts/{did}/cancel")
def cancel(
    did: int,
    db: Session = Depends(get_db),
    u: User = Depends(optional_current_user),
):
    """Cancel a pending VoiceDraft without creating a transaction."""
    bid = optional_business_id(u, db)
    draft = db.query(VoiceDraft).filter_by(id=did, business_id=bid).first()

    if not draft:
        raise HTTPException(404, "Draft not found.")

    draft.status = "cancelled"
    db.commit()
    return {"status": "cancelled"}


# ---------------------------------------------------------------------------
# POST /api/voice/tts
# ---------------------------------------------------------------------------

class TTSIn(BaseModel):
    text: str
    language: Optional[str] = "hi"
    gender: Optional[str] = "female"


@router.post("/tts")
async def text_to_speech(
    data: TTSIn,
    u: User = Depends(optional_current_user),
):
    """
    Convert an assistant text reply into MP3 audio using edge-tts
    in the requested language ('hi', 'gu', or 'en').
    """
    text = (data.text or "").strip()
    if not text:
        raise HTTPException(400, "Text is required for speech synthesis.")

    if not tts_service.is_available():
        raise HTTPException(503, "Text-to-speech service is not available.")

    # Normalize language code (e.g. 'ur' -> 'hi' for Hindi/Hindustani)
    lang = (data.language or "en").lower().split("-")[0]
    if lang == "ur":
        lang = "hi"
    if lang not in ("hi", "gu", "en"):
        lang = "en"

    audio_bytes = await tts_service.synthesize(
        text=text,
        language=lang,
        gender=data.gender or "female",
    )
    if not audio_bytes:
        raise HTTPException(502, "Failed to synthesize speech audio.")

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={"Cache-Control": "no-store"},
    )
