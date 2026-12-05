"""Lightweight furigana segmentation for AI output (reuses fugashi)."""

from __future__ import annotations

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Furigana


async def segments_for_text(text: str, db: AsyncSession | None = None) -> list[dict[str, Any]]:
    try:
        import fugashi
    except ImportError:
        return [{"ruby": text}]

    tagger = fugashi.Tagger()
    segments: list[dict[str, Any]] = []
    for word in tagger(text):
        surf = word.surface
        # Prefer DB alignment when available
        if db is not None:
            res = await db.execute(select(Furigana).where(Furigana.text == surf))
            f = res.scalar_one_or_none()
            if f is not None:
                segs = json.loads(f.segments or "[]")
                if segs:
                    segments.extend(segs)
                    continue
        feat = word.feature
        reading = getattr(feat, "kana", None) or getattr(feat, "reading", None) or ""
        if any("\u4e00" <= ch <= "\u9fff" for ch in surf) and reading and reading != surf:
            segments.append({"ruby": surf, "rt": reading})
        else:
            segments.append({"ruby": surf})
    return segments
