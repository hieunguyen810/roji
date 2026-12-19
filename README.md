# Roji (路地) — Japanese Learning Web App

> Step into Japan. Learn by exploring.

A web app that teaches Japanese by **immersing you in a 2D Japan** — walk a
street, a school, a supermarket, an office; click any object to learn its
Japanese word, reading, meaning, and usage. Traditional study tools (kanji,
grammar, reading, SRS) are still available but secondary and search-driven.
2D only, low resource.

## Status

**Immersive explore is implemented** (see [`PLAN.md`](./PLAN.md) for the phased
roadmap and [`AGENTS.md`](./AGENTS.md) for AI-agent context):

- **16 explorable places** (`/explore?scene=<id>`): street （渋谷の街）, conbini,
  supermarket, school, hospital, bank, restaurant, station, airport, park,
  shrine, office, home, library, postoffice, onsen — 168 placed object
  hotspots in total, each with vocab, example sentences, and TTS audio.
- **Full-bleed immersive stage**: the scene fills the viewport with a floating
  HUD (place name, map, search ⌘K, discovered count, lighting, panel toggles).
  Words/Errands/Story live in an on-demand drawer (bottom sheet / side drawer),
  not a permanent side panel.
- **Walk, don't teleport**: exits anchor to drawn doors/thresholds/paths and
  clicking one pushes the camera through it, settling in at the matching
  entrance of the next place (the `?scene=` URL stays in sync with Back).
- **Living pilot scenes** (`street`, `conbini`, `station`): inline layered SVG
  with mouse parallax, ambient motion (drifting clouds, cycling traffic light,
  flickering light, swaying departure board…), scripted people to talk to
  （店員， 駅員， pedestrians — dialogue drawer with furigana + TTS), Japanese
  signage overlays, and a day/night lighting cycle （朝/昼/夕/夜 per place,
  persisted; conbini defaults to night).
- **Detailed, grounded objects in all 16 scenes**: functional details (coin
  slots, visors, shelf price rails, pantographs, hinges…), flat contact
  shadows, and objects resting on the floor/shelf line of their depth plane —
  see `docs/scene-art-style.md`.
- Search-gated study tools (kanji, words, kana, radicals, sentences, reading)
  and home-page scene previews/deep links.


## Immersive Scenes

Scene data lives in `apps/web/public/scenes/`:

- `<id>.json` — name, size, background, `connections[]` (exits with door/path
  `bbox`), `objects[]` (hotspot `bbox` + vocab), optional `npcs[]` (scripted
  people: greeting + dialogue lines) and `signs[]` (signage overlays,
  optionally clickable vocab), `story`, `errands`.
- `<id>-bg.svg` — flat-vector artwork (960×540). The SVG is the source of
  truth for hotspot geometry: every clickable object is
  `<g id="<object-id>" data-bbox="x,y,w,h">`.
- `index.json`, `map.json`, `vocab-index.json`, `dictionary.json` — generated
  registries (manifest, minimap graph, palette index, lookup dictionary).

After editing artwork or scene JSON, re-sync and validate:

```bash
python scripts/sync_scene_bboxes.py   # SVG data-bbox -> objects[].bbox
python scripts/validate_scenes.py     # references, bboxes, NPC/sign fields, art rules
```

Key frontend pieces: `apps/web/src/components/ExploreView.tsx` (stage, HUD,
drawer, walk transitions), `SceneArt.tsx` (inline layered SVG + parallax/
ambient hooks), `SceneMinimap.tsx` (Tokyo map), `SiteHeader.tsx` (hidden on
`/explore` for immersion), types in `packages/shared-types/src/index.ts`
(`Scene`, `SceneNpc`, `SceneSign`).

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
Go straight to a place: http://localhost:3000/explore?scene=conbini

## Repo Layout

```
roji/
├── apps/
│   ├── web/          # Next.js 15 frontend (incl. public/scenes artwork)
│   └── api/          # FastAPI backend (Python)
├── packages/
│   └── shared-types/ # TS types generated from OpenAPI
├── data/             # Japanese datasets (kanji, vocab, texts)
├── scripts/          # Data ingestion & maintenance (scene sync/validation)
├── docs/             # Architecture notes, scene art style, AI plan
├── .opencode/        # OpenCode skills & config
├── AGENTS.md         # AI-agent context (read this first)
└── PLAN.md           # Phased build plan
```

## License

Code: MIT. Data: see `data/README.md` (mostly CC BY-SA 4.0).
