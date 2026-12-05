import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models import Compound

router = APIRouter(prefix="/compounds", tags=["compounds"])


def _row_to_dict(c: Compound) -> dict:
    return {
        "id": c.id,
        "text": c.text,
        "reading": c.reading,
        "meaning": c.meaning,
        "kanji_count": c.kanji_count,
        "kanji_sequence": json.loads(c.kanji_sequence or "[]"),
        "jlpt": c.jlpt,
    }


@router.get("")
async def list_compounds(
    kanji: str | None = Query(None),
    level: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Compound)
    if level:
        stmt = stmt.where(Compound.jlpt == level)
    res = await db.execute(stmt)
    rows = res.scalars().all()
    out = []
    for c in rows:
        seq = json.loads(c.kanji_sequence or "[]")
        if kanji and kanji not in seq:
            continue
        out.append(_row_to_dict(c))
    return out[offset : offset + limit]


@router.get("/{compound_id}")
async def get_compound(compound_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Compound).where(Compound.id == compound_id))
    c = res.scalar_one_or_none()
    if c is None:
        raise HTTPException(status_code=404, detail="compound not found")
    return _row_to_dict(c)
