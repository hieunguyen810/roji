import json

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models import Expression

router = APIRouter(prefix="/expressions", tags=["expressions"])


def _row_to_dict(e: Expression) -> dict:
    return {
        "id": e.id,
        "text": e.text,
        "reading": e.reading,
        "meanings": json.loads(e.meanings or "[]"),
        "common": e.common,
        "jlpt": e.jlpt,
    }


@router.get("")
async def list_expressions(
    q: str | None = Query(None),
    level: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Expression)
    if level:
        stmt = stmt.where(Expression.jlpt == level)
    if q:
        stmt = stmt.where(Expression.text.contains(q) | Expression.reading.contains(q))
    stmt = stmt.offset(offset).limit(limit)
    res = await db.execute(stmt)
    return [_row_to_dict(e) for e in res.scalars().all()]
