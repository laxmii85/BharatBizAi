"""
Singleton Faster-Whisper transcription service for BharatBiz AI.

The WhisperModel is loaded once at module import time and reused across
all requests. Transcription is offloaded to a thread-pool executor so the
FastAPI async event loop is never blocked.
"""
from __future__ import annotations

import asyncio
import logging
import os
from functools import partial
from typing import Optional

from app.core import settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Singleton model – loaded once, reused across all requests
# ---------------------------------------------------------------------------
_model = None
_model_load_error: Optional[str] = None


def _load_model():
    """Import faster-whisper and create the WhisperModel singleton."""
    global _model, _model_load_error
    try:
        from faster_whisper import WhisperModel  # type: ignore

        logger.info(
            "Loading Whisper model '%s' on device='%s' compute_type='%s'...",
            settings.WHISPER_MODEL,
            settings.WHISPER_DEVICE,
            settings.WHISPER_COMPUTE_TYPE,
        )
        _model = WhisperModel(
            settings.WHISPER_MODEL,
            device=settings.WHISPER_DEVICE,
            compute_type=settings.WHISPER_COMPUTE_TYPE,
            cpu_threads=8,
        )
        logger.info("Whisper model loaded successfully.")
    except ImportError:
        _model_load_error = (
            "faster-whisper is not installed. "
            "Run: pip install -r requirements-ai.txt"
        )
        logger.warning(_model_load_error)
    except Exception as exc:  # pylint: disable=broad-except
        _model_load_error = f"Whisper model failed to load: {exc}"
        logger.error(_model_load_error)


# Load at import time (happens once per worker process)
_load_model()


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def _sync_transcribe(audio_path: str, language: Optional[str]) -> dict:
    """
    Blocking transcription – intended to be called via run_in_executor only.

    Parameters
    ----------
    audio_path:
        Absolute path to the temporary audio file.
    language:
        ISO-639-1 language code ('hi', 'gu', 'en') or None for auto-detect.

    Returns
    -------
    dict with keys: text, language, language_probability
    """
    if _model is None:
        raise RuntimeError(
            _model_load_error or "Whisper model is not available."
        )

    segments, info = _model.transcribe(
        audio_path,
        language=language,
        beam_size=1,
        condition_on_previous_text=False,
        no_speech_threshold=0.6,
        compression_ratio_threshold=2.0,
        vad_filter=True,
        vad_parameters={"threshold": 0.35, "min_speech_duration_ms": 150},
        task="transcribe",
    )

    # `segments` is a generator – materialise it inside this thread
    transcript = " ".join(seg.text.strip() for seg in segments).strip()

    return {
        "text": transcript,
        "language": info.language,
        "language_probability": float(info.language_probability),
    }


async def transcribe_audio(
    audio_path: str,
    language: Optional[str] = None,
) -> dict:
    """
    Async wrapper – runs transcription in a thread pool so the event loop
    is not blocked.

    Parameters
    ----------
    audio_path:
        Absolute path to the temporary audio file.
    language:
        ISO-639-1 code or None for auto-detect.

    Returns
    -------
    dict with keys: text, language, language_probability

    Raises
    ------
    RuntimeError  – if the model could not be loaded.
    ValueError    – if no speech was detected.
    """
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None, partial(_sync_transcribe, audio_path, language)
    )

    if not result["text"]:
        raise ValueError("No speech detected in the audio.")

    return result


def is_available() -> bool:
    """Return True if the Whisper model loaded successfully."""
    return _model is not None
