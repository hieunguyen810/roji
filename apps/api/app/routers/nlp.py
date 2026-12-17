import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models import Furigana, PitchAccent

router = APIRouter(prefix="/nlp", tags=["nlp"])


class TextIn(BaseModel):
    text: str


@router.post("/tokenize")
async def tokenize(body: TextIn):
    try:
        import fugashi
    except ImportError:
        raise HTTPException(status_code=501, detail="fugashi not installed") from None
    tagger = fugashi.Tagger()
    out = []
    for word in tagger(body.text):
        feat = word.feature
        reading = getattr(feat, "kana", None) or getattr(feat, "reading", None) or ""
        base = getattr(feat, "lemma", None) or word.surface
        pos = getattr(feat, "pos1", None) or ""
        out.append(
            {
                "surface": word.surface,
                "base": base,
                "reading": reading,
                "pos": pos,
            }
        )
    return {"tokens": out}


@router.post("/furigana")
async def furigana(body: TextIn, db: AsyncSession = Depends(get_db)):
    try:
        import fugashi
    except ImportError:
        raise HTTPException(status_code=501, detail="fugashi not installed") from None
    tagger = fugashi.Tagger()
    segments = []
    for word in tagger(body.text):
        surf = word.surface
        # Prefer JmdictFurigana alignment from DB
        res = await db.execute(select(Furigana).where(Furigana.text == surf))
        f = res.scalar_one_or_none()
        if f is not None:
            import json as _json

            segs = _json.loads(f.segments or "[]")
            if segs:
                for s in segs:
                    segments.append(s)
                continue
        feat = word.feature
        reading = getattr(feat, "kana", None) or getattr(feat, "reading", None) or ""
        if any("\u4e00" <= ch <= "\u9fff" for ch in surf) and reading and reading != surf:
            segments.append({"ruby": surf, "rt": reading})
        else:
            segments.append({"ruby": surf})
    return {"segments": segments}


@router.get("/pitch-accent/{word}")
async def pitch_accent(word: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(PitchAccent).where(PitchAccent.word == word))
    rows = res.scalars().all()
    if not rows:
        raise HTTPException(status_code=404, detail="not found")
    return [
        {
            "word": r.word,
            "reading": r.reading,
            "pitch_positions": json.loads(r.pitch_positions or "[]"),
            "mora_count": r.mora_count,
        }
        for r in rows
    ]
