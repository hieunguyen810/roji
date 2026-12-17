"""AI endpoints (Part A: scene-integrated)."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.cache import get_cached, set_cached
from app.core.config import settings
from app.core.db import get_db
from app.services.ai.furigana import segments_for_text
from app.services.ai.limits import get_usage, record_usage, require_quota
from app.services.ai.prompts import (
    errands_system_prompt,
    npc_system_prompt,
    npc_user_content,
    parse_json,
)
from app.services.ai.provider import AIProviderError, provider

router = APIRouter(prefix="/ai", tags=["ai"])


class NpcRequest(BaseModel):
    scene_id: str
    npc_id: str | None = None
    persona: str | None = None
    setting: str | None = None
    user_message: str | None = Field(default=None, max_length=settings.AI_MAX_INPUT_CHARS)
    history: list[dict[str, Any]] = Field(default_factory=list)
    discovered_words: list[str] = Field(default_factory=list)
    level: str = "N5"
    model: str | None = None


class NpcResponse(BaseModel):
    reply_ja: str
    reply_en: str | None = None
    correction: str | None = None
    suggested_words: list[str] = Field(default_factory=list)
    follow_up: str | None = None
    segments: list[dict[str, Any]] = Field(default_factory=list)


class ErrandLine(BaseModel):
    speaker: str
    ja: str
    en: str | None = None


class Errand(BaseModel):
    text: str
    dialogue: list[ErrandLine] = Field(default_factory=list)


class ErrandsRequest(BaseModel):
    scene_id: str
    scene_name: str | None = None
    count: int = Field(default=4, ge=1, le=8)
    level: str = "N5"
    discovered_words: list[str] = Field(default_factory=list)
    instruction: str | None = Field(default=None, max_length=settings.AI_MAX_INPUT_CHARS)
    model: str | None = None


class ErrandsResponse(BaseModel):
    errands: list[Errand]
    cached: bool = False


def _estimate_tokens(text: str) -> int:
    return max(1, len(text) // 3)


@router.get("/health")
async def ai_health():
    h = await provider.health()
    usage = await get_usage()
    h["usage"] = usage
    h["caps"] = {
        "requests": settings.AI_DAILY_REQUEST_CAP,
        "tokens": settings.AI_DAILY_TOKEN_CAP,
    }
    return h


@router.get("/models")
async def ai_models():
    h = await provider.health()
    if not h.get("available"):
        raise HTTPException(status_code=503, detail="ai_unavailable")
    return {"models": h.get("models", [])}


@router.post("/scene/npc", response_model=NpcResponse)
async def scene_npc(body: NpcRequest, db=Depends(get_db)):
    if body.user_message and len(body.user_message) > settings.AI_MAX_INPUT_CHARS:
        raise HTTPException(status_code=422, detail="input too long")

    persona = body.persona or "a friendly local"
    setting = body.setting or f"Scene {body.scene_id}"
    system = npc_system_prompt(persona, setting, body.level, body.discovered_words)
    messages = [{"role": "system", "content": system}] + npc_user_content(
        body.user_message, body.history
    )

    # quota check
    input_text = system + (body.user_message or "")
    est = _estimate_tokens(input_text) + settings.AI_MAX_OUTPUT_TOKENS
    try:
        await require_quota(est)
    except ValueError as e:
        raise HTTPException(
            status_code=429,
            detail={"reason": str(e), "usage": await get_usage()},
        ) from e

    try:
        raw = await provider.chat(messages, model=body.model, options={"format": "json"})
    except AIProviderError as e:
        status = 503 if e.kind in ("unavailable", "timeout") else 400
        if e.kind == "model_not_found":
            raise HTTPException(
                status_code=400,
                detail={"error": "model_not_found", "available": e.available},
            ) from e
        raise HTTPException(status_code=status, detail=e.kind) from e

    data = parse_json(raw)
    reply_ja = data.get("reply_ja") or raw
    reply_en = data.get("reply_en")
    correction = data.get("correction")
    suggested = data.get("suggested_words") or []
    follow_up = data.get("follow_up")

    segs = await segments_for_text(reply_ja, db)

    await record_usage(_estimate_tokens(input_text) + _estimate_tokens(reply_ja))

    return NpcResponse(
        reply_ja=reply_ja,
        reply_en=reply_en,
        correction=correction,
        suggested_words=suggested,
        follow_up=follow_up,
        segments=segs,
    )


@router.post("/scene/errands", response_model=ErrandsResponse)
async def scene_errands(body: ErrandsRequest):
    scene_name = body.scene_name or body.scene_id
    cache_key = (
        "ai:errands:"
        + hashlib.sha256(
            json.dumps(
                {
                    "scene": body.scene_id,
                    "name": scene_name,
                    "count": body.count,
                    "level": body.level,
                    "words": sorted(body.discovered_words),
                    "model": body.model or settings.OLLAMA_MODEL,
                },
                sort_keys=True,
            ).encode()
        ).hexdigest()
    )

    cached = await get_cached(cache_key)
    if cached is not None:
        try:
            return ErrandsResponse(errands=cached.get("errands", []), cached=True)
        except Exception:
            pass

    system = errands_system_prompt(
        scene_name, body.count, body.level, body.discovered_words, body.instruction
    )
    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": f"Generate {body.count} errands now."},
    ]

    est = _estimate_tokens(system) + settings.AI_MAX_OUTPUT_TOKENS
    try:
        await require_quota(est)
    except ValueError as e:
        raise HTTPException(
            status_code=429,
            detail={"reason": str(e), "usage": await get_usage()},
        ) from e

    try:
        raw = await provider.chat(messages, model=body.model, options={"format": "json"})
    except AIProviderError as e:
        status = 503 if e.kind in ("unavailable", "timeout") else 400
        if e.kind == "model_not_found":
            raise HTTPException(
                status_code=400,
                detail={"error": "model_not_found", "available": e.available},
            ) from e
        raise HTTPException(status_code=status, detail=e.kind) from e

    data = parse_json(raw)
    raw_errands = data.get("errands", [])
    errands = []
    for e in raw_errands:
        lines = []
        for d in e.get("dialogue", []) or []:
            lines.append(
                ErrandLine(speaker=d.get("speaker", ""), ja=d.get("ja", ""), en=d.get("en"))
            )
        errands.append(Errand(text=e.get("text", ""), dialogue=lines))

    payload = {"errands": [er.model_dump() for er in errands]}
    await set_cached(cache_key, payload, ttl=settings.AI_CACHE_TTL_SECONDS)
    await record_usage(_estimate_tokens(system) + _estimate_tokens(raw))

    return ErrandsResponse(errands=errands, cached=False)
