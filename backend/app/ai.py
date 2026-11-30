import json
import re
from typing import Optional

import httpx
from app.core import settings

_GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
_HTTP_CLIENT: Optional[httpx.AsyncClient] = None


def _get_client() -> httpx.AsyncClient:
    global _HTTP_CLIENT
    if _HTTP_CLIENT is None or _HTTP_CLIENT.is_closed:
        _HTTP_CLIENT = httpx.AsyncClient(timeout=20.0)
    return _HTTP_CLIENT


def _strip_json_fences(raw: str) -> str:
    txt = (raw or "").strip()
    if txt.startswith("```"):
        txt = re.sub(r"^```(?:json)?\s*", "", txt)
        txt = re.sub(r"\s*```$", "", txt)
    return txt.strip()


async def _gemini_generate(
    messages: list[dict],
    *,
    json_mode: bool = False,
    temperature: float = 0.2,
    max_tokens: int = 512,
    timeout: Optional[float] = None,
) -> str:
    system_parts: list[dict] = []
    contents: list[dict] = []
    for msg in messages:
        role = msg.get("role", "user")
        text = str(msg.get("content") or "").strip()
        if not text:
            continue
        if role == "system":
            system_parts.append({"text": text})
        else:
            gemini_role = "model" if role == "assistant" else "user"
            contents.append({"role": gemini_role, "parts": [{"text": text}]})

    if not contents:
        contents = [{"role": "user", "parts": [{"text": "Hello"}]}]

    gen_cfg: dict = {
        "temperature": temperature,
        "maxOutputTokens": max_tokens,
        "thinkingConfig": {"thinkingBudget": 0},
    }
    if json_mode:
        gen_cfg["responseMimeType"] = "application/json"

    body: dict = {
        "contents": contents,
        "generationConfig": gen_cfg,
    }
    if system_parts:
        body["systemInstruction"] = {"parts": system_parts}

    primary = (settings.GEMINI_MODEL or "gemini-flash-lite-latest").strip()
    candidates_models = []
    for m in (primary, "gemini-flash-lite-latest", "gemini-3.1-flash-lite", "gemini-flash-latest"):
        if m and m not in candidates_models:
            candidates_models.append(m)

    effective_timeout = timeout or 15.0
    client = _get_client()
    last_exc = None
    data = {}
    for model in candidates_models:
        url = f"{_GEMINI_BASE}/{model}:generateContent?key={settings.GEMINI_API_KEY.strip()}"
        try:
            r = await client.post(url, json=body, timeout=effective_timeout)
            if r.status_code == 400 and "thinkingConfig" in gen_cfg:
                gen_cfg_no_think = {k: v for k, v in gen_cfg.items() if k != "thinkingConfig"}
                body_retry = {**body, "generationConfig": gen_cfg_no_think}
                r = await client.post(url, json=body_retry, timeout=effective_timeout)
            if r.status_code in (404, 429, 500, 503):
                last_exc = httpx.HTTPStatusError(
                    f"HTTP {r.status_code}", request=r.request, response=r
                )
                continue
            r.raise_for_status()
            data = r.json()
            last_exc = None
            break
        except Exception as exc:
            last_exc = exc
            continue
    if last_exc is not None:
        raise last_exc

    candidates = data.get("candidates") or []
    if not candidates:
        return ""
    parts = candidates[0].get("content", {}).get("parts") or []
    return "".join(str(p.get("text") or "") for p in parts if not p.get("thought")).strip()


async def ollama_json(
    system_prompt: str,
    user_prompt: str,
    fallback: Optional[dict] = None,
    timeout: Optional[float] = None,
):
    try:
        if settings.GEMINI_API_KEY:
            raw = await _gemini_generate(
                [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                json_mode=True,
                temperature=0.1,
                max_tokens=1500,
                timeout=timeout,
            )
            return json.loads(_strip_json_fences(raw))

        payload = {
            "model": settings.OLLAMA_MODEL,
            "stream": False,
            "format": "json",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        async with httpx.AsyncClient(timeout=timeout or settings.OLLAMA_TIMEOUT) as client:
            r = await client.post(
                f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat", json=payload
            )
            r.raise_for_status()
            content = r.json().get("message", {}).get("content", "")
            return json.loads(_strip_json_fences(content))
    except Exception:
        if fallback is not None:
            return fallback
        raise


async def ollama_text(system_prompt: str, user_prompt: str):
    if settings.GEMINI_API_KEY:
        return await _gemini_generate(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            json_mode=False,
            temperature=0.3,
            max_tokens=512,
        )

    payload = {
        "model": settings.OLLAMA_MODEL,
        "stream": False,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=settings.OLLAMA_TIMEOUT) as client:
        r = await client.post(
            f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat", json=payload
        )
        r.raise_for_status()
        return r.json().get("message", {}).get("content", "")


async def ollama_chat(messages: list[dict], timeout: Optional[float] = None) -> str:
    """Send a multi-turn conversation message list to Gemini (or Ollama fallback) and return reply."""
    if settings.GEMINI_API_KEY:
        return await _gemini_generate(
            messages,
            json_mode=False,
            temperature=0.25,
            max_tokens=1500,
            timeout=timeout,
        )

    payload = {
        "model": settings.OLLAMA_MODEL,
        "stream": False,
        "options": {"num_predict": 240},
        "messages": messages,
    }
    effective_timeout = timeout or settings.OLLAMA_TIMEOUT
    async with httpx.AsyncClient(timeout=effective_timeout) as client:
        r = await client.post(
            f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/chat", json=payload
        )
        r.raise_for_status()
        return r.json().get("message", {}).get("content", "")
