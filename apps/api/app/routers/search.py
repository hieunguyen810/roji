import json

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models import Expression, Grammar, Kanji, Word

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def global_search(
    q: str = Query(..., min_length=1),
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    results = {"kanji": [], "words": [], "grammar": [], "expressions": []}

    kres = await db.execute(select(Kanji).where(Kanji.character.contains(q)).limit(limit))
    results["kanji"] = [
        {"character": k.character, "meanings_en": json.loads(k.meanings_en or "[]"), "jlpt": k.jlpt}
        for k in kres.scalars().all()
    ]

    wres = await db.execute(
        select(Word).where(Word.text.contains(q) | Word.reading.contains(q)).limit(limit)
    )
    results["words"] = [
        {
            "id": w.id,
            "text": w.text,
            "reading": w.reading,
            "meanings": json.loads(w.meanings or "[]"),
            "jlpt": w.jlpt,
        }
        for w in wres.scalars().all()
    ]

    gres = await db.execute(
        select(Grammar)
        .where(Grammar.pattern.contains(q) | Grammar.meaning_en.contains(q))
        .limit(limit)
    )
    results["grammar"] = [
        {"id": g.pattern_id, "pattern": g.pattern, "meaning_en": g.meaning_en, "level": g.level}
        for g in gres.scalars().all()
    ]

    eres = await db.execute(
        select(Expression)
        .where(Expression.text.contains(q) | Expression.reading.contains(q))
        .limit(limit)
    )
    results["expressions"] = [
        {
            "text": e.text,
            "reading": e.reading,
            "meanings": json.loads(e.meanings or "[]"),
            "jlpt": e.jlpt,
        }
        for e in eres.scalars().all()
    ]

    return results
