---
name: roji
description: Project context and conventions for the Roji (路地) Japanese learning web app. Use when working on any part of this codebase — frontend (Next.js), backend (FastAPI), data pipeline, SRS, kanji studio, or AI features. Captures architecture decisions, data sources, conventions, and the phased build plan.
---

# Roji (路地) — Project Skill

## What this project is

A Japanese learning web app built as an **immersive 2D virtual walk through
Japan**. When you open the app you step into a 2D Japan (street, school,
supermarket, office, shrine, ...). You explore by clicking objects on screen;
each object reveals its Japanese word, reading, meaning, and usage
(click-to-learn) and can be saved to SRS. Traditional study tools (kanji,
grammar, reading texts, SRS review) still exist but are **secondary and
search-driven** (command palette), not the primary UI. Differentiator:
immersion first; the home screen IS a scene, not a dashboard. 2D only (no 3D),
low resource.

## Read these first

- `AGENTS.md` — full project context, conventions, tech stack.
- `PLAN.md` — phased roadmap with exit criteria.
- `README.md` — human overview + quick start.

## Tech stack (decided, do not re-litigate)

- Frontend: Next.js 15 (App Router) + TS + Tailwind + shadcn/ui
- Backend: FastAPI (Python 3.12), async SQLAlchemy 2.0, Alembic
- DB: Postgres 16 + Redis 7
- NLP: fugashi + unidic (MeCab), pykakasi, jreadability — **never build a custom tokenizer**
- SRS: FSRS
- Auth: Clerk (or Auth.js)

## Hard rules

1. Never implement custom Japanese tokenization — use fugashi/MeCab.
2. Tadoku free books are CC BY-NC-ND 4.0 → free tier only; never in paid tier.
3. Don't block launches on audio licensing — Web Speech API first.
4. No mobile native apps before PWA works.
5. Never store LLM API keys in frontend bundle.
6. All JLPT levels are community reconstructions (Waller lists) — approximate only.
7. Japanese text stored as UTF-8, NFC-normalized.

## Current phase

Phase 0 — Foundation & Tooling. See `PLAN.md` for exit criteria.

## Data sources (primary)

- Kanji/vocab/pitch accent/strokes: `jkindrix/japanese-language-data`
- JLPT lists + grammar + examples: OpenJLPT
- Furigana alignment: JmdictFurigana
- Reading texts: NHK NEWS WEB EASY, Tadoku free books, Aozora Bunko (difficulty-filtered)
- Stroke order: KanjiVG

## Conventions quick-ref

- Frontend: App Router, Server Components default, `'use client'` only when needed, `@/` → `src/`, Tailwind + shadcn.
- Backend: routers in `app/routers/`, Pydantic v2, async SQLAlchemy, migrations via Alembic.
- DB: snake_case plural tables, UUID v7 for user entities, timestamptz UTC.
- API base: `/api/v1`, Bearer auth, `?limit=&offset=` pagination.
- Tests: pytest + httpx (backend), Vitest (frontend, Phase 2+).

## When starting work

1. Check current phase in `PLAN.md` and its exit criteria.
2. Check `AGENTS.md` for conventions before adding new patterns.
3. Prefer editing existing files over creating new ones.
4. Run `docker compose up -d` for local infra before backend dev.
