# AGENTS.md — Roji Project Context

> Read this file first if you are an AI agent working on this repository.
> It captures the project's purpose, architecture, conventions, and current state.

## Project Summary

**Roji (路地)** is a Japanese learning web app. Core idea: an **immersive 2D
virtual walk through Japan**. When you open the app you step into a 2D Japan
(street, school, supermarket, office, shrine, ...). You explore by clicking
objects on screen; each object reveals its Japanese word, reading, meaning, and
usage (click-to-learn) and can be saved to SRS. Traditional study tools (kanji,
grammar, reading texts, SRS review) still exist but are **secondary and
search-driven** (command palette), not the primary UI. Differentiator vs.
Duolingo-style apps: immersion first; the home screen IS a scene, not a
dashboard. Low-resource 2D only (no 3D).

## Current State

- **Phase:** 0 — Foundation & Tooling (scaffolding only).
- **Scope:** Personal-use first; simplified plan in `PLAN.md` (monetization/PWA/launch deferred).
- **Implemented:** Repo scaffold, docker-compose, CI, config, skill file, plan. Backend foundation (SQLite, models, ingest, kanji/words/kana/radicals/NLP endpoints). Frontend pages (kanji, words, kana, radicals).
- **Not yet implemented:** Everything else (data pipeline, reader, SRS, auth, …).
- See `PLAN.md` for the phased roadmap and exit criteria per phase.

## Tech Stack (decided)

- **Frontend:** Next.js 15 (App Router) + TypeScript + Tailwind + shadcn/ui
- **Backend:** FastAPI (Python 3.12), async SQLAlchemy 2.0, Alembic
- **DB:** PostgreSQL 16 + Redis 7
- **NLP:** fugashi + unidic (MeCab), pykakasi, jreadability
- **SRS:** FSRS (`fsrs` Python, `ts-fsrs` frontend)
- **Auth:** Clerk (or Auth.js)
- **Storage:** Cloudflare R2
- **Hosting:** Vercel (web) + Fly.io (api) + Neon (db) + Upstash (redis)
- **Audio:** Web Speech API (MVP) → licensed clips → TTS

## Repo Layout

```
apps/web/        Next.js frontend
apps/api/        FastAPI backend
packages/        Shared code (shared-types)
data/            Japanese datasets (kanji, vocab, texts, stroke-order SVGs)
scripts/         Data ingestion & maintenance
docs/            Architecture notes
.opencode/       OpenCode skills & project config
```

## Conventions

### General
- Monorepo: pnpm workspaces + Turborepo for JS; Python side uses venv + pip (pyproject.toml).
- Never commit secrets. Use `.env` / `.env.local`. `.env.example` is the template.
- All Japanese text in DB stored as UTF-8; normalize with NFC before storage.

### Frontend (apps/web)
- App Router (`src/app/`). Server Components by default; `'use client'` only when needed.
- Styling: Tailwind + shadcn/ui. No MUI.
- Japanese fonts: Noto Sans JP / Noto Serif JP via `next/font` (self-hosted).
- Furigana: render with native `<ruby>`/`<rt>` via `<RubyText>` component.
- State: Zustand (client) + TanStack Query (server).
- Path alias: `@/` → `src/`.

### Backend (apps/api)
- FastAPI with async endpoints. Routers in `app/routers/`.
- Pydantic v2 models for request/response. SQLAlchemy 2.0 async for DB.
- NLP calls are CPU-bound → run in threadpool (`run_in_threadpool`) or Celery.
- Config via `pydantic-settings` reading `.env`.
- Migrations: Alembic. Never edit DB schema by hand.

### Data
- Primary source: `jkindrix/japanese-language-data` (kanji, words, pitch accent, stroke SVGs, JLPT).
- Reading texts: NHK NEWS WEB EASY, Tadoku free books, Aozora Bunko (filtered by difficulty).
- All JLPT levels are community reconstructions (Waller lists) — treat as approximations.
- Stroke-order SVGs from KanjiVG (CC BY-SA).

### Japanese NLP
- Tokenization: `fugashi` + `unidic`. Do NOT build a custom tokenizer.
- Furigana: `pykakasi` + JmdictFurigana lookup for ruby alignment.
- Difficulty scoring: `jreadability`.

## Key Files

| File | Purpose |
|---|---|
| `PLAN.md` | Phased build roadmap with exit criteria |
| `README.md` | Human-facing overview + quick start |
| `docker-compose.yml` | Postgres + Redis for local dev |
| `apps/api/app/main.py` | FastAPI entrypoint |
| `apps/api/app/core/config.py` | Settings (pydantic-settings) |
| `apps/web/src/app/layout.tsx` | Root layout + fonts |
| `.opencode/skills/roji/SKILL.md` | OpenCode skill for this project |
| `.opencode/opencode.json` | OpenCode project config |

## API Conventions

- Base path: `/api/v1`.
- Auth: Bearer token (Clerk JWT) in `Authorization` header.
- Errors: FastAPI default `{detail: ...}`; use HTTPException.
- Pagination: `?limit=&offset=` query params.
- All endpoints documented via OpenAPI (auto from FastAPI).

## Database Conventions

- Tables: snake_case plural (`users`, `srs_cards`, `reading_progress`).
- IDs: UUID v7 (time-ordered) for user-facing entities; serial/bigint for lookup tables.
- Timestamps: `created_at`, `updated_at` (timestamptz, UTC).
- Soft delete via `deleted_at` where needed.

## Testing

- Backend: pytest + httpx (async test client). Tests in `apps/api/tests/`.
- Frontend: Vitest + Testing Library. (To be added in Phase 2.)
- E2E: Playwright. (Phase 8.)

## Things to Avoid

- Don't implement custom Japanese tokenization — use fugashi/MeCab.
- Don't ship Tadoku content in a paid tier (CC BY-NC-ND 4.0).
- Don't block launches on audio licensing — use Web Speech API first.
- Don't add mobile native apps before PWA works.
- Don't store LLM API keys in frontend bundle.

## Useful Commands

```bash
# Infra
docker compose up -d
docker compose down

# Backend
cd apps/api && source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
alembic revision --autogenerate -m "msg"
alembic upgrade head
pytest -q

# Frontend
cd apps/web && pnpm dev
pnpm build && pnpm start
pnpm lint && pnpm typecheck

# Data
python scripts/ingest.py
```

## When in Doubt

- Architecture decisions → check `docs/` and `PLAN.md`.
- "Is this in scope?" → check current phase exit criteria in `PLAN.md`.
- Japanese data questions → see `data/README.md`.
