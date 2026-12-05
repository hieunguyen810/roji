import json

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import get_cached, set_cached
from app.core.db import get_db
from app.models import Conjugation, Sentence, Word, WordRelation, WordSentence

router = APIRouter(prefix="/words", tags=["words"])


def _row_to_dict(w: Word) -> dict:
    return {
        "id": w.id,
        "external_id": w.external_id,
        "text": w.text,
        "reading": w.reading,
        "jlpt": w.jlpt,
        "frequency": w.frequency,
        "pos": json.loads(w.pos or "[]"),
        "meanings": json.loads(w.meanings or "[]"),
        "examples": json.loads(w.examples or "[]"),
    }


@router.get("/search")
async def search_words(
    q: str = Query(..., min_length=1),
    level: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """Search words. Not cached since it's user-driven."""
    stmt = select(Word)
    if level:
        stmt = stmt.where(Word.jlpt == level)
    stmt = stmt.where(Word.text.contains(q) | Word.reading.contains(q))
    stmt = stmt.offset(offset).limit(limit)
    res = await db.execute(stmt)
    return [_row_to_dict(w) for w in res.scalars().all()]


@router.get("")
async def list_words(
    level: str | None = Query(None),
    pos: str | None = Query(None),
    sort: str = Query("frequency"),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """List words by level. Cached with 1-hour TTL."""
    cache_key = f"words:level={level},pos={pos},sort={sort},limit={limit},offset={offset}"
    
    # Try cache first
    cached = await get_cached(cache_key)
    if cached is not None:
        return cached
    
    # Query database
    stmt = select(Word)
    if level:
        stmt = stmt.where(Word.jlpt == level)
    if pos:
        stmt = stmt.where(Word.pos.contains(pos))
    if sort == "frequency":
        stmt = stmt.order_by(Word.frequency.is_(None), Word.frequency, Word.id)
    elif sort == "alpha":
        stmt = stmt.order_by(Word.text, Word.reading)
    stmt = stmt.offset(offset).limit(limit)
    res = await db.execute(stmt)
    
    result = [_row_to_dict(w) for w in res.scalars().all()]
    
    # Cache for 1 hour
    await set_cached(cache_key, result, ttl=3600)
    return result


@router.get("/{word_id}")
async def get_word(word_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Word).where(Word.id == word_id))
    w = res.scalar_one_or_none()
    if w is None:
        raise HTTPException(status_code=404, detail="word not found")
    d = _row_to_dict(w)
    # pitch accents
    from app.models import PitchAccent

    pres = await db.execute(
        select(PitchAccent).where(PitchAccent.word == w.text, PitchAccent.reading == w.reading)
    )
    d["pitch_accents"] = [
        {"pitch_positions": json.loads(p.pitch_positions or "[]"), "mora_count": p.mora_count}
        for p in pres.scalars().all()
    ]
    return d


@router.get("/{word_id}/related")
async def word_related(word_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Word).where(Word.id == word_id))
    w = res.scalar_one_or_none()
    if w is None:
        raise HTTPException(status_code=404, detail="word not found")
    ext = w.external_id
    if not ext:
        return []
    res2 = await db.execute(
        select(WordRelation).where(
            (WordRelation.source_id == ext) | (WordRelation.target_id == ext)
        )
    )
    out = []
    for r in res2.scalars().all():
        other_id = r.target_id if r.source_id == ext else r.source_id
        other_text = r.target_text if r.source_id == ext else r.source_text
        out.append(
            {
                "id": other_id,
                "text": other_text,
                "relation": r.relation,
            }
        )
    return out


@router.get("/{word_id}/conjugations")
async def word_conjugations(word_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Word).where(Word.id == word_id))
    w = res.scalar_one_or_none()
    if w is None:
        raise HTTPException(status_code=404, detail="word not found")
    # match conjugation by external id or dictionary form
    stmt = select(Conjugation)
    if w.external_id:
        stmt = stmt.where(Conjugation.external_id == w.external_id)
    else:
        stmt = stmt.where(Conjugation.dictionary_form == w.text)
    res2 = await db.execute(stmt)
    rows = res2.scalars().all()
    if not rows:
        # fallback by text
        res3 = await db.execute(select(Conjugation).where(Conjugation.dictionary_form == w.text))
        rows = res3.scalars().all()
    return [
        {
            "dictionary_form": c.dictionary_form,
            "reading": c.reading,
            "word_class": c.word_class,
            "forms": json.loads(c.forms or "{}"),
        }
        for c in rows
    ]


@router.get("/{word_id}/sentences")
async def word_sentences(
    word_id: int,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    """Fetch word sentences with optimized joins."""
    res = await db.execute(select(Word).where(Word.id == word_id))
    w = res.scalar_one_or_none()
    if w is None:
        raise HTTPException(status_code=404, detail="word not found")
    if not w.external_id:
        return []
    
    # Get sentence IDs with offset/limit
    res2 = await db.execute(
        select(WordSentence)
        .where(WordSentence.word_external_id == w.external_id)
        .offset(offset)
        .limit(limit)
    )
    sids = [r.sentence_source_id for r in res2.scalars().all()]
    
    if not sids:
        return []
    
    # Single query to fetch all sentences (instead of N+1)
    res3 = await db.execute(select(Sentence).where(Sentence.source_id.in_(sids)))
    by_src = {s.source_id: s for s in res3.scalars().all()}
    
    # Preserve order from sentence IDs
    out = []
    for sid in sids:
        s = by_src.get(sid)
        if s is None:
            continue
        out.append({"source_id": s.source_id, "japanese": s.japanese, "english": s.english})
    return out


@router.get("/by-external/{external_id}")
async def get_word_by_external(external_id: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Word).where(Word.external_id == external_id))
    w = res.scalar_one_or_none()
    if w is None:
        raise HTTPException(status_code=404, detail="word not found")
    return {"id": w.id, "external_id": w.external_id, "text": w.text, "reading": w.reading}
