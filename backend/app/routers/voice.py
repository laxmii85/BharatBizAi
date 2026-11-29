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

import json
import logging
import os
import re
import tempfile
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.ai import ollama_json
from app.db import get_db
from app.models import Party, Transaction, User, VoiceDraft
from app.security import optional_current_user, optional_business_id
from app.services import whisper_service
from app.services import tts_service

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

@router.post("/transcribe")
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form("hi"),
    u: User = Depends(optional_current_user),
):
    """
    Accept a browser audio upload (WebM/Opus, WAV, MP3, OGG, MP4/M4A),
    run Faster-Whisper transcription in a thread pool, and return the transcript.

    The temporary file is deleted even if transcription fails.
    """
    if not whisper_service.is_available():
        raise HTTPException(
            503,
            "Speech recognition service is not available. "
            "Install faster-whisper: pip install -r requirements-ai.txt",
        )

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

    lang: Optional[str] = None if language in ("auto", "") else language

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

        prob = float(result["language_probability"])
        return {
            "success": True,
            "transcript": transcript,
            "language": result["language"],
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
    Send a transcript to Ollama for NLU extraction.
    Falls back to regex parser if Ollama is unavailable.
    Creates and returns a VoiceDraft (status=pending) for user confirmation.
    """
    fallback = basic_parse(x.transcript)

    system_prompt = (
        "You are a business transaction parser for small Indian shops. "
        "Extract a transaction from Hindi, Gujarati, or English text. "
        "Return ONLY valid JSON with these exact keys: "
        "intent, transaction_type, party_name, amount, description, payment_mode. "
        "transaction_type must be one of: cash_sale, credit_sale, cash_purchase, "
        "credit_purchase, expense, sales_return, purchase_return. "
        "amount must be a numeric string (no currency symbol). "
        "party_name can be null if not mentioned. "
        "Do not invent values. If uncertain, use the fallback values provided."
    )

    try:
        parsed = await ollama_json(system_prompt, x.transcript, fallback=fallback)

        # Resolve aliases (e.g. frontend "credit_given" → "credit_sale")
        typ = TRANSACTION_ALIASES.get(
            parsed.get("transaction_type", ""),
            parsed.get("transaction_type", ""),
        )
        if typ not in VALID_TRANSACTION_TYPES:
            parsed = fallback
        elif not parsed.get("amount"):
            parsed = fallback
        else:
            parsed["transaction_type"] = typ

    except Exception:  # pylint: disable=broad-except
        parsed = fallback

    bid = optional_business_id(u, db)
    draft = VoiceDraft(
        business_id=bid,
        transcript=x.transcript,
        payload=json.dumps(parsed, ensure_ascii=False),
        status="pending",
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)

    party_name = parsed.get("party_name")

    return {
        "draft_id": draft.id,
        "intent": parsed.get("intent", "record_transaction"),
        "transaction_type": parsed["transaction_type"],
        "party_name": party_name,
        "party": party_name,
        "amount": parsed["amount"],
        "description": parsed.get("description", x.transcript),
        "payment_mode": parsed.get("payment_mode", "cash"),
        "original_transcript": x.transcript,
        "status": "pending_confirmation",
        "confirmation_required": True,
        "date": None,
        "missing_fields": [],
    }


# ---------------------------------------------------------------------------
# POST /api/voice/drafts/{did}/confirm
# ---------------------------------------------------------------------------

@router.post("/drafts/{did}/confirm")
def confirm(
    did: int,
    db: Session = Depends(get_db),
    u: User = Depends(optional_current_user),
):
    """
    Confirm a pending VoiceDraft → create a Transaction.
    Idempotent: returns 409 if already processed, preventing duplicate saves.
    """
    bid = optional_business_id(u, db)
    draft = db.query(VoiceDraft).filter_by(id=did, business_id=bid).first()

    if not draft:
        raise HTTPException(404, "Draft not found.")
    if draft.status != "pending":
        raise HTTPException(409, "This draft has already been processed.")

    payload = json.loads(draft.payload)

    # Resolve party_id from name if present
    party_id: Optional[int] = None
    if payload.get("party_name"):
        party = (
            db.query(Party)
            .filter(
                Party.business_id == bid,
                Party.name.ilike(payload["party_name"]),
            )
            .first()
        )
        if party:
            party_id = party.id

    transaction = Transaction(
        business_id=bid,
        party_id=party_id,
        transaction_type=payload["transaction_type"],
        amount=payload["amount"],
        description=payload.get("description", draft.transcript),
        source="voice",
    )
    db.add(transaction)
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
