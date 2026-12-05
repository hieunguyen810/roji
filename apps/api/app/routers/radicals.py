import json

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import get_cached, set_cached
from app.core.db import get_db
from app.models import Kanji, Radical

router = APIRouter(prefix="/radicals", tags=["radicals"])


@router.get("")
async def list_radicals(db: AsyncSession = Depends(get_db)):
    """List all radicals. Cached permanently since data doesn't change."""
    cache_key = "radicals:all"
    
    # Try cache first
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached
    
    # Query database
    res = await db.execute(select(Radical).order_by(Radical.classical_number))
    rows = res.scalars().all()
    
    result = [
        {
            "character": r.character,
            "strokes": r.strokes,
            "classical_number": r.classical_number,
            "meaning": r.meaning,
        }
        for r in rows
    ]
    
    # Cache forever (data is static)
    await set_cached(cache_key, result, ttl=86400 * 30)
    return result


@router.get("/{character}/kanji")
async def kanji_for_radical(character: str, db: AsyncSession = Depends(get_db)):
    """Find kanji that use this radical. Cached with 1-day TTL."""
    cache_key = f"radical_kanji:{character}"
    
    # Try cache first
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached
    
    # Find radical's kanji via radical_components contains character
    res = await db.execute(select(Kanji))
    out = []
    for k in res.scalars().all():
        comps = json.loads(k.radical_components or "[]")
        if character in comps:
            out.append(k.character)
    
    result = {"radical": character, "kanji": out[:200]}
    await set_cached(cache_key, result, ttl=86400)
    return result

