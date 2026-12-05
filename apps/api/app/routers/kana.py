from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import get_cached, set_cached
from app.core.db import get_db
from app.models import Kana

router = APIRouter(prefix="/kana", tags=["kana"])


@router.get("")
async def list_kana(
    script: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """List all kana. Cached permanently since data doesn't change."""
    # Use cache key based on script filter
    cache_key = f"kana:{script or 'all'}"
    
    # Try cache first
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached
    
    # Query database
    stmt = select(Kana)
    if script:
        stmt = stmt.where(Kana.script == script)
    stmt = stmt.order_by(Kana.id)
    res = await db.execute(stmt)
    rows = res.scalars().all()
    
    result = [
        {
            "character": k.character,
            "script": k.script,
            "romaji": k.romaji,
            "type": k.kana_type,
            "stroke_count": k.stroke_count,
        }
        for k in rows
    ]
    
    # Cache forever (data is static)
    await set_cached(cache_key, result, ttl=86400 * 30)
    return result
