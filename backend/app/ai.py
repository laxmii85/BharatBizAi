import json
import os
from typing import Optional

import httpx
from app.core import settings

async def ollama_json(system_prompt: str, user_prompt: str, fallback: Optional[dict] = None):
    payload={"model": settings.OLLAMA_MODEL, "stream": False, "format":"json", "messages":[{"role":"system","content":system_prompt},{"role":"user","content":user_prompt}]}
    try:
        async with httpx.AsyncClient(timeout=settings.OLLAMA_TIMEOUT) as client:
            r=await client.post(f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat",json=payload)
            r.raise_for_status()
            content=r.json().get("message",{}).get("content","")
            return json.loads(content)
    except Exception:
        if fallback is not None: return fallback
        raise

async def ollama_text(system_prompt: str, user_prompt: str):
    payload={"model":settings.OLLAMA_MODEL,"stream":False,"messages":[{"role":"system","content":system_prompt},{"role":"user","content":user_prompt}]}
    async with httpx.AsyncClient(timeout=settings.OLLAMA_TIMEOUT) as client:
        r=await client.post(f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat",json=payload)
        r.raise_for_status()
        return r.json().get("message",{}).get("content","")


async def ollama_chat(messages: list[dict], timeout: Optional[float] = None) -> str:
    """Send a multi-turn conversation message list to Ollama and return the assistant reply."""
    payload = {
        "model": settings.OLLAMA_MODEL,
        "stream": False,
        "options": {"num_predict": 240},
        "messages": messages,
    }
    effective_timeout = timeout or settings.OLLAMA_TIMEOUT
    async with httpx.AsyncClient(timeout=effective_timeout) as client:
        r = await client.post(f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat", json=payload)
        r.raise_for_status()
        return r.json().get("message", {}).get("content", "")
