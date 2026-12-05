"""Daily usage caps for AI features."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from app.core.cache import redis_client
from app.core.config import settings

_MEMORY: dict[str, dict] = {}


def _today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def _empty() -> dict:
    return {"date": _today(), "requests": 0, "tokens": 0}


async def get_usage() -> dict:
    key = f"ai:usage:{_today()}"
    if redis_client is not None:
        try:
            raw = await redis_client.get(key)
            if raw:
                data = json.loads(raw)
                if data.get("date") == _today():
                    return data
        except Exception:
            pass
    mem = _MEMORY.get("usage")
    if mem and mem.get("date") == _today():
        return dict(mem)
    return _empty()


async def _save_usage(data: dict) -> None:
    key = f"ai:usage:{_today()}"
    if redis_client is not None:
        try:
            await redis_client.set(key, json.dumps(data), ex=86400 * 2)
            return
        except Exception:
            pass
    _MEMORY["usage"] = dict(data)


async def require_quota(estimated_tokens: int) -> dict:
    usage = await get_usage()
    if usage["date"] != _today():
        usage = _empty()
    if usage["requests"] + 1 > settings.AI_DAILY_REQUEST_CAP:
        raise ValueError("request_cap")
    if usage["tokens"] + estimated_tokens > settings.AI_DAILY_TOKEN_CAP:
        raise ValueError("token_cap")
    return usage


async def record_usage(tokens: int) -> dict:
    usage = await get_usage()
    if usage["date"] != _today():
        usage = _empty()
    usage["requests"] += 1
    usage["tokens"] += max(0, tokens)
    usage["date"] = _today()
    await _save_usage(usage)
    return usage
