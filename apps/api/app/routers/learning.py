import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/learning", tags=["learning"])

DATA_PATH = Path(__file__).resolve().parents[4] / "data" / "learning" / "sentences.json"
READINGS_PATH = Path(__file__).resolve().parents[4] / "data" / "learning" / "readings.json"


@lru_cache(maxsize=1)
def _load() -> list[dict]:
    if not DATA_PATH.exists():
        return []
    with open(DATA_PATH, encoding="utf-8") as f:
        payload = json.load(f)
    return payload.get("sentences", [])


@lru_cache(maxsize=1)
def _load_readings() -> list[dict]:
    if not READINGS_PATH.exists():
        return []
    with open(READINGS_PATH, encoding="utf-8") as f:
        payload = json.load(f)
    return payload.get("readings", [])


@router.get("/sentences")
async def list_learning_sentences(
    level: str | None = Query(None),
    q: str | None = Query(None),
    limit: int = Query(30, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    items = _load()
    if level:
        items = [s for s in items if (s.get("level") or "").upper() == level.upper()]
    if q:
        ql = q.lower()
        items = [
            s
            for s in items
            if ql in (s.get("japanese") or "").lower()
            or ql in (s.get("english") or "").lower()
            or ql in (s.get("reading_hiragana") or "").lower()
        ]
    total = len(items)
    page = items[offset : offset + limit]
    return {"total": total, "items": page}


def _reading_summary(reading: dict) -> dict:
    """List cards need metadata, not the full furigana/vocabulary payload."""
    ja = reading.get("japanese") or ""
    paragraphs = reading.get("paragraphs") or []
    length = len(ja.replace("\n", ""))
    return {
        "id": reading.get("id"),
        "level": reading.get("level"),
        "title_ja": reading.get("title_ja"),
        "title_en": reading.get("title_en"),
        "japanese": ja,
        "reading_hiragana": reading.get("reading_hiragana", ""),
        "english": reading.get("english", ""),
        "char_count": reading.get("char_count", length),
        "paragraph_count": reading.get("paragraph_count", len(paragraphs) or 1),
        "est_minutes": max(1, round(length / 400)),
        "has_furigana": bool(paragraphs and paragraphs[0].get("furigana")),
    }


@router.get("/readings")
async def list_learning_readings(
    level: str | None = Query(None),
    q: str | None = Query(None),
    limit: int = Query(20, ge=1, le=200),
    offset: int = Query(0, ge=0),
):
    items = _load_readings()
    if level and level.upper() != "ALL":
        items = [r for r in items if (r.get("level") or "").upper() == level.upper()]
    if q:
        ql = q.lower()
        items = [
            r
            for r in items
            if ql in (r.get("japanese") or "").lower()
            or ql in (r.get("english") or "").lower()
            or ql in (r.get("title_ja") or "").lower()
            or ql in (r.get("title_en") or "").lower()
        ]
    total = len(items)
    page = items[offset : offset + limit]
    return {
        "total": total,
        "items": [_reading_summary(r) for r in page],
        "levels": ["N5", "N4", "N3", "N2", "N1"],
    }


@router.get("/readings/{rid}")
async def get_learning_reading(rid: str):
    for r in _load_readings():
        if r.get("id") == rid:
            return r
    raise HTTPException(status_code=404, detail="reading not found")


@router.get("/sentences/{sid}")
async def get_learning_sentence(sid: str):
    for s in _load():
        if s.get("id") == sid:
            return s
    raise HTTPException(status_code=404, detail="sentence not found")
