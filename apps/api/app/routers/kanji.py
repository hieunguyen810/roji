import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import get_cached, set_cached
from app.core.db import get_db
from app.models import Compound, CompoundKanjiMap, Kanji, KanjiSentence, Sentence, Word

router = APIRouter(prefix="/kanji", tags=["kanji"])


RAW_KANJI_PATH = (
    Path(__file__).resolve().parents[4]
    / "data"
    / "raw"
    / "japanese-language-data"
    / "core"
    / "kanji.json"
)
_HAN_VIET_CACHE = None

def _han_viet_map() -> dict:
    global _HAN_VIET_CACHE
    if _HAN_VIET_CACHE is not None:
        return _HAN_VIET_CACHE
    out = {}
    try:
        with open(RAW_KANJI_PATH, encoding="utf-8") as f:
            data = json.load(f).get("kanji", [])
        for k in data:
            out[k["character"]] = k.get("readings_cjk", {}).get("vietnamese", [])
    except Exception:
        out = {}
    _HAN_VIET_CACHE = out
    return out


def _row_to_dict(k: Kanji) -> dict:
    return {
        "character": k.character,
        "unicode": k.unicode,
        "stroke_count": k.stroke_count,
        "grade": k.grade,
        "jlpt": k.jlpt,
        "frequency": k.frequency,
        "radical_classical": k.radical_classical,
        "radical_components": json.loads(k.radical_components or "[]"),
        "meanings_en": json.loads(k.meanings_en or "[]"),
        "readings_on": json.loads(k.readings_on or "[]"),
        "readings_kun": json.loads(k.readings_kun or "[]"),
        "han_viet": _han_viet_map().get(k.character, []),
        "nanori": json.loads(k.nanori or "[]"),
        "stroke_order_url": f"/static/stroke-order/{k.character}.svg",
    }


@router.get("/{character}")
async def get_kanji(character: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Kanji).where(Kanji.character == character))
    k = res.scalar_one_or_none()
    if k is None:
        raise HTTPException(status_code=404, detail="kanji not found")
    return _row_to_dict(k)


@router.get("")
async def list_kanji(
    level: str | None = Query(None),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """List kanji by level. Cached with 1-hour TTL."""
    cache_key = f"kanji:level={level},limit={limit},offset={offset}"
    
    # Try cache first
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached
    
    # Query database
    stmt = select(Kanji)
    if level:
        stmt = stmt.where(Kanji.jlpt == level)
    stmt = stmt.order_by(Kanji.frequency.is_(None), Kanji.frequency).offset(offset).limit(limit)
    res = await db.execute(stmt)
    
    result = [_row_to_dict(k) for k in res.scalars().all()]
    
    # Cache for 1 hour (data is relatively stable)
    await set_cached(cache_key, result, ttl=3600)
    return result


@router.get("/search")
async def search_kanji(
    q: str = Query(..., min_length=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Kanji).where(Kanji.character.contains(q)).limit(limit)
    res = await db.execute(stmt)
    return [_row_to_dict(k) for k in res.scalars().all()]


@router.get("/{character}/compounds")
async def kanji_compounds(
    character: str,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """Fetch compounds containing this kanji using normalized index."""
    # Use index to find compound IDs, then fetch compound data in one query
    res = await db.execute(
        select(CompoundKanjiMap.compound_id)
        .where(CompoundKanjiMap.kanji == character)
        .offset(offset)
        .limit(limit)
    )
    compound_ids = [r[0] for r in res.fetchall()]
    
    if not compound_ids:
        return []
    
    # Fetch compounds in a single query
    res2 = await db.execute(
        select(Compound)
        .where(Compound.id.in_(compound_ids))
        .order_by(Compound.id)
    )
    
    return [
        {
            "id": c.id,
            "text": c.text,
            "reading": c.reading,
            "meaning": c.meaning,
            "kanji_count": c.kanji_count,
            "kanji_sequence": json.loads(c.kanji_sequence or "[]"),
            "jlpt": c.jlpt,
        }
        for c in res2.scalars().all()
    ]


@router.get("/{character}/words")
async def kanji_words(
    character: str,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    # kanji-to-words cross-ref is keyed by JMdict id; join via Word.external_id
    raw = {}
    try:
        p = (
            Path(__file__).resolve().parents[4]
            / "data"
            / "raw"
            / "japanese-language-data"
            / "cross-refs"
            / "kanji-to-words.json"
        )
        with open(p, encoding="utf-8") as f:
            raw = json.load(f).get("mapping", {})
    except Exception:
        raw = {}
    ids = raw.get(character, [])
    if not ids:
        return []
    res = await db.execute(select(Word).where(Word.external_id.in_(ids)))
    rows = res.scalars().all()
    # preserve order of ids
    by_ext = {w.external_id: w for w in rows}
    out = []
    for wid in ids:
        w = by_ext.get(wid)
        if w is None:
            continue
        out.append(
            {
                "id": w.id,
                "text": w.text,
                "reading": w.reading,
                "jlpt": w.jlpt,
                "frequency": w.frequency,
                "meanings": json.loads(w.meanings or "[]"),
            }
        )
    return out[offset : offset + limit]


@router.get("/{character}/sentences")
async def kanji_sentences(
    character: str,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    res = await db.execute(
        select(KanjiSentence).where(KanjiSentence.kanji == character).offset(offset).limit(limit)
    )
    sids = [r.sentence_source_id for r in res.scalars().all()]
    if not sids:
        return []
    res2 = await db.execute(select(Sentence).where(Sentence.source_id.in_(sids)))
    by_src = {s.source_id: s for s in res2.scalars().all()}
    out = []
    for sid in sids:
        s = by_src.get(sid)
        if s is None:
            continue
        out.append({"source_id": s.source_id, "japanese": s.japanese, "english": s.english})
    return out
