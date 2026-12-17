"""Ollama provider client (local + cloud)."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator

import httpx

from app.core.config import settings


class AIProviderError(Exception):
    def __init__(self, kind: str, message: str = "", available: list[str] | None = None):
        super().__init__(message)
        self.kind = kind
        self.message = message
        self.available = available or []


def _candidate_bases() -> list[tuple[str, str | None]]:
    """Return list of (base_url, api_key) to try, in priority order."""
    mode = (settings.OLLAMA_MODE or "local").lower()
    local = (settings.OLLAMA_BASE_URL or "").rstrip("/")
    cloud = (settings.OLLAMA_CLOUD_BASE_URL or "").rstrip("/")
    key = settings.OLLAMA_API_KEY or None

    if mode == "cloud":
        bases = [(cloud or local, key)]
    elif mode == "auto":
        bases = []
        if local:
            bases.append((local, None))
        if cloud:
            bases.append((cloud, key))
        if not bases and local:
            bases.append((local, None))
    else:  # local
        bases = [(local, None)]
    # de-dupe while preserving order
    seen = set()
    out = []
    for b, k in bases:
        if not b or b in seen:
            continue
        seen.add(b)
        out.append((b, k))
    return out


class OllamaProvider:
    def __init__(self):
        self._timeout = settings.OLLAMA_TIMEOUT_SECONDS

    async def health(self) -> dict:
        for base, _key in _candidate_bases():
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    r = await client.get(f"{base}/api/version")
                    if r.status_code == 200:
                        models = await self._list_models(client, base)
                        return {
                            "available": True,
                            "mode": settings.OLLAMA_MODE,
                            "base": base,
                            "model": settings.OLLAMA_MODEL,
                            "models": models,
                        }
            except Exception:
                continue
        return {
            "available": False,
            "mode": settings.OLLAMA_MODE,
            "base": None,
            "model": settings.OLLAMA_MODEL,
            "models": [],
        }

    async def _list_models(self, client: httpx.AsyncClient, base: str) -> list[str]:
        try:
            r = await client.get(f"{base}/api/tags", timeout=5.0)
            if r.status_code == 200:
                data = r.json()
                return [m.get("name") for m in data.get("models", []) if m.get("name")]
        except Exception:
            pass
        return []

    def _headers(self, key: str | None) -> dict:
        if key:
            return {"Authorization": f"Bearer {key}"}
        return {}

    def _options(self, overrides: dict | None) -> dict:
        opts = {
            "temperature": settings.AI_TEMPERATURE,
            "num_predict": settings.AI_MAX_OUTPUT_TOKENS,
        }
        if overrides:
            opts.update(overrides)
        return opts

    async def chat(
        self,
        messages: list[dict],
        *,
        stream: bool = False,
        model: str | None = None,
        options: dict | None = None,
    ) -> str | AsyncIterator[str]:
        model = model or settings.OLLAMA_MODEL
        # Resolve a missing model to a fallback instead of failing hard.
        try:
            h = await self.health()
            available = h.get("models", []) or []
            if available and model not in available:
                if settings.OLLAMA_FALLBACK_MODEL and settings.OLLAMA_FALLBACK_MODEL in available:
                    model = settings.OLLAMA_FALLBACK_MODEL
                else:
                    model = available[0]
        except Exception:
            pass
        opts = self._options(options)
        last_err: Exception | None = None
        for base, key in _candidate_bases():
            try:
                if stream:
                    return self._stream_chat(base, key, model, messages, opts)
                return await self._chat_nonstream(base, key, model, messages, opts)
            except (
                httpx.ConnectError,
                httpx.ConnectTimeout,
                httpx.ReadTimeout,
                httpx.TimeoutException,
            ) as e:
                last_err = e
                continue
            except AIProviderError:
                raise
        raise AIProviderError("unavailable", str(last_err) if last_err else "no base available")

    async def _chat_nonstream(
        self, base: str, key: str | None, model: str, messages: list[dict], opts: dict
    ) -> str:
        payload = {
            "model": model,
            "messages": messages,
            "stream": False,
            "options": opts,
            "keep_alive": settings.OLLAMA_KEEP_ALIVE,
        }
        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                r = await client.post(
                    f"{base}/api/chat",
                    json=payload,
                    headers=self._headers(key),
                )
        except httpx.TimeoutException as e:
            raise AIProviderError("timeout", str(e)) from e
        except httpx.HTTPError as e:
            raise AIProviderError("unavailable", str(e)) from e

        if r.status_code == 404:
            raise AIProviderError("model_not_found", r.text, await self._safe_models(base))
        if r.status_code >= 400:
            raise AIProviderError("unknown", f"HTTP {r.status_code}: {r.text}")
        try:
            data = r.json()
        except Exception as e:
            raise AIProviderError("unknown", str(e)) from e
        msg = data.get("message", {}).get("content")
        if msg is None:
            raise AIProviderError("unknown", "empty response")
        return msg

    async def _stream_chat(
        self, base: str, key: str | None, model: str, messages: list[dict], opts: dict
    ) -> AsyncIterator[str]:
        payload = {
            "model": model,
            "messages": messages,
            "stream": True,
            "options": opts,
            "keep_alive": settings.OLLAMA_KEEP_ALIVE,
        }

        async def gen() -> AsyncIterator[str]:
            try:
                async with httpx.AsyncClient(timeout=self._timeout) as client:
                    async with client.stream(
                        "POST",
                        f"{base}/api/chat",
                        json=payload,
                        headers=self._headers(key),
                    ) as response:
                        if response.status_code == 404:
                            raise AIProviderError(
                                "model_not_found", await response.aread().decode(errors="ignore")
                            )
                        if response.status_code >= 400:
                            body = await response.aread()
                            raise AIProviderError(
                                "unknown",
                                f"HTTP {response.status_code}: {body.decode(errors='ignore')}",
                            )
                        async for line in response.aiter_lines():
                            if not line.strip():
                                continue
                            try:
                                obj = json.loads(line)
                            except json.JSONDecodeError:
                                continue
                            content = obj.get("message", {}).get("content")
                            if content:
                                yield content
                            if obj.get("done"):
                                break
            except httpx.TimeoutException as e:
                raise AIProviderError("timeout", str(e)) from e
            except httpx.HTTPError as e:
                raise AIProviderError("unavailable", str(e)) from e

        return gen()

    async def _safe_models(self, base: str) -> list[str]:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                return await self._list_models(client, base)
        except Exception:
            return []


provider = OllamaProvider()
