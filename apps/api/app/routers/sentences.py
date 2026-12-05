from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models import Sentence

router = APIRouter(prefix="/sentences", tags=["sentences"])


def _row_to_dict(s: Sentence) -> dict:
    return {"source_id": s.source_id, "japanese": s.japanese, "english": s.english}


@router.get("")
async def list_sentences(
    q: str | None = Query(None),
    min_len: int | None = Query(None),
    max_len: int | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Sentence)
    if q:
        stmt = stmt.where(Sentence.japanese.contains(q) | Sentence.english.contains(q))
    res = await db.execute(stmt.offset(offset).limit(limit))
    rows = res.scalars().all()
    # post-filter length in python (SQLite length function)
    out = []
    for s in rows:
        if min_len is not None and len(s.japanese) < min_len:
            continue
        if max_len is not None and len(s.japanese) > max_len:
            continue
        out.append(_row_to_dict(s))
    return out


@router.get("/{source_id}")
async def get_sentence(source_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Sentence).where(Sentence.source_id == source_id))
    s = res.scalar_one_or_none()
    if s is None:
        raise HTTPException(status_code=404, detail="sentence not found")
    return _row_to_dict(s)
