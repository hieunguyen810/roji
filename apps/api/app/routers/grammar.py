import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models import Grammar, Sentence

router = APIRouter(prefix="/grammar", tags=["grammar"])


def _row_to_dict(g: Grammar) -> dict:
    return {
        "id": g.pattern_id,
        "pattern": g.pattern,
        "level": g.level,
        "meaning_en": g.meaning_en,
        "formation": g.formation,
        "formation_notes": json.loads(g.formation_notes or "[]"),
        "formality": g.formality,
        "related": json.loads(g.related or "[]"),
        "examples": json.loads(g.examples or "[]"),
    }


@router.get("")
async def list_grammar(
    level: str | None = Query(None),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Grammar)
    if level:
        stmt = stmt.where(Grammar.level == level)
    stmt = stmt.offset(offset).limit(limit)
    res = await db.execute(stmt)
    return [_row_to_dict(g) for g in res.scalars().all()]


@router.get("/{pattern_id}")
async def get_grammar(pattern_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Grammar).where(Grammar.pattern_id == pattern_id))
    g = res.scalar_one_or_none()
    if g is None:
        raise HTTPException(status_code=404, detail="grammar not found")
    return _row_to_dict(g)


@router.get("/{pattern_id}/sentences")
async def grammar_sentences(
    pattern_id: str,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    # grammar-to-sentences cross-ref
    import json as _json
    from pathlib import Path

    raw = {}
    try:
        p = (
            Path(__file__).resolve().parents[4]
            / "data"
            / "raw"
            / "japanese-language-data"
            / "cross-refs"
            / "grammar-to-sentences.json"
        )
        raw = _json.load(open(p, encoding="utf-8")).get("mapping", {})
    except Exception:
        raw = {}
    sids = raw.get(pattern_id, [])
    sids = sids[offset : offset + limit]
    if not sids:
        return []
    res = await db.execute(select(Sentence).where(Sentence.source_id.in_(sids)))
    by_src = {s.source_id: s for s in res.scalars().all()}
    out = []
    for sid in sids:
        s = by_src.get(sid)
        if s is None:
            continue
        out.append({"source_id": s.source_id, "japanese": s.japanese, "english": s.english})
    return out
