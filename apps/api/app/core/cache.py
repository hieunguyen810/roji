"""Redis-backed caching for frequently-accessed endpoints."""

import json
from typing import Any

from app.core.config import settings

try:
    import aioredis
    REDIS_AVAILABLE = True
except ImportError:
    REDIS_AVAILABLE = False


redis_client = None


async def init_cache():
    """Initialize Redis connection on startup."""
    global redis_client
    if not REDIS_AVAILABLE:
        return
    try:
        redis_client = await aioredis.from_url(settings.REDIS_URL)
        await redis_client.ping()
    except Exception as e:
        print(f"⚠ Redis connection failed: {e}. Caching disabled.")
        redis_client = None


async def close_cache():
    """Close Redis connection on shutdown."""
    global redis_client
    if redis_client:
        await redis_client.close()
        redis_client = None


async def get_cached(key: str) -> Any | None:
    """Get value from cache."""
    if not redis_client:
        return None
    try:
        data = await redis_client.get(key)
        if data:
            return json.loads(data)
    except Exception:
        pass
    return None


async def set_cached(key: str, value: Any, ttl: int = 3600) -> None:
    """Set value in cache with TTL (seconds)."""
    if not redis_client:
        return
    try:
        await redis_client.set(key, json.dumps(value), ex=ttl)
    except Exception:
        pass

