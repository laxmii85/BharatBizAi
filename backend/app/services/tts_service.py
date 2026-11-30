"""
Text-to-Speech service using edge-tts (free Microsoft Edge TTS).

Supports Hindi, Gujarati, and English with natural-sounding voices.
"""
from __future__ import annotations

import asyncio
import io
import logging
import tempfile
import os
from typing import Optional

logger = logging.getLogger(__name__)

# Voice mapping for supported languages
VOICE_MAP = {
    "hi": "hi-IN-SwaraNeural",       # Hindi female
    "hi-male": "hi-IN-MadhurNeural",  # Hindi male
    "gu": "gu-IN-DhwaniNeural",       # Gujarati female
    "gu-male": "gu-IN-NiranjanNeural", # Gujarati male
    "en": "en-IN-NeerjaNeural",       # English (Indian) female
    "en-male": "en-IN-PrabhatNeural", # English (Indian) male
}

_edge_tts_available = False

try:
    import edge_tts  # type: ignore
    _edge_tts_available = True
except ImportError:
    logger.warning(
        "edge-tts is not installed. TTS will be unavailable. "
        "Install with: pip install edge-tts"
    )


def is_available() -> bool:
    """Return True if edge-tts is installed."""
    return _edge_tts_available


async def synthesize(
    text: str,
    language: str = "hi",
    gender: str = "female",
) -> Optional[bytes]:
    """
    Convert text to speech audio (MP3 bytes).

    Parameters
    ----------
    text : str
        The text to convert to speech.
    language : str
        Language code: 'hi', 'gu', or 'en'.
    gender : str
        'female' or 'male'.

    Returns
    -------
    bytes or None
        MP3 audio bytes, or None if TTS is unavailable.
    """
    if not _edge_tts_available:
        return None

    # Select voice
    voice_key = f"{language}-{gender}" if gender == "male" else language
    voice = VOICE_MAP.get(voice_key, VOICE_MAP.get(language, VOICE_MAP["en"]))

    # Strip markdown symbols and keep spoken summary concise for fast synthesis
    import re
    clean = re.sub(r"[*_`#>\[\]]+", " ", text or "").strip()
    clean = re.sub(r"\s+", " ", clean)
    if len(clean) > 450:
        cut = clean[:450]
        last_punct = max(cut.rfind("।"), cut.rfind("."), cut.rfind("?"))
        clean = cut[: last_punct + 1] if last_punct > 120 else cut

    try:
        communicate = edge_tts.Communicate(clean, voice, rate="+10%")

        # Collect audio chunks into memory
        audio_chunks = []
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_chunks.append(chunk["data"])

        if not audio_chunks:
            logger.warning("TTS produced no audio for text: %s...", text[:50])
            return None

        return b"".join(audio_chunks)

    except Exception as exc:
        logger.error("TTS synthesis failed: %s", exc)
        return None
