# Roji (路地) — Japanese Learning Web App

> Step into Japan. Learn by exploring.

A web app that teaches Japanese by **immersing you in a 2D Japan** — walk a
street, a school, a supermarket, an office; click any object to learn its
Japanese word, reading, meaning, and usage. Traditional study tools (kanji,
grammar, reading, SRS) are still available but secondary and search-driven.
2D only, low resource.

## Status

**Current phase:** Phase 0 — Foundation & Tooling (scaffolding). See PLAN.md (immersive Japan vision).

See [`PLAN.md`](./PLAN.md) for the phased roadmap and [`AGENTS.md`](./AGENTS.md) for AI-agent context.

## Quick Start

```bash
# 1. Clone & env
cp .env.example .env
cp apps/web/.env.local.example apps/web/.env.local

# 2. Start infra
docker compose up -d

# 3. Backend
cd apps/api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# 4. Frontend (new terminal)
cd apps/web
pnpm install
pnpm dev
```

Open http://localhost:3000 (web) and http://localhost:8000/docs (API).

## Repo Layout

```
roji/
├── apps/
│   ├── web/          # Next.js 15 frontend
│   └── api/          # FastAPI backend (Python)
├── packages/
│   └── shared-types/ # TS types generated from OpenAPI
├── data/             # Japanese datasets (kanji, vocab, texts)
├── scripts/          # Data ingestion & maintenance
├── docs/             # Architecture notes
├── .opencode/        # OpenCode skills & config
├── AGENTS.md         # AI-agent context (read this first)
└── PLAN.md           # Phased build plan
```

## License

Code: MIT. Data: see `data/README.md` (mostly CC BY-SA 4.0).
