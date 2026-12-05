# PLAN.md — Roji Build Roadmap (Immersive Japan, Personal-Use First)

Phased build plan. Adjusted for a single-user/personal-use app that stays easy to
scale up later. Commercial/licensing/monetization concerns are deferred.

**Status:** Phase 0 in progress.

---

## Product Vision

Roji is no longer a "reading app with a library." It is a **virtual walk through
Japan**. When you open the app you *step into* a 2D Japan: a street, a school
classroom, a supermarket aisle, an office, a train platform, a shrine, a
convenience store. The world is rendered with lightweight 2D animation (low
resource use, no 3D). You explore by clicking/tapping objects on screen; each
object reveals its Japanese name, reading, meaning, and usage, and can be saved
to your SRS. Traditional study tools (kanji, grammar, reading texts, SRS
review) still exist, but they are **secondary and search-driven** — reachable
from a search/command palette, not the primary UI.

**Core loop:** explore a scene -> discover words by interacting with objects ->
save -> review (FSRS) -> unlock/visit new scenes.

**Principles:**
- Immersion first: the home screen IS a scene, not a dashboard.
- Low resource: 2D only (sprites/SVG/Canvas 2D), no 3D, no heavy media.
- Click-to-learn: every interactable object has a vocab card (word, reading,
  meaning, JLPT, example, audio).
- Search-gated study: kanji/grammar/reading/texts live behind search; never
  block the immersive experience.
- Local-first: progress in localStorage; optional sync later.

---

## Scope Note

- **Primary user:** you. Optimize for personal learning, not multi-tenant SaaS.
- **Local-first:** progress persists in browser (localStorage) and optionally syncs
  to a single-user backend. No paywall, no Stripe, no onboarding funnel.
- **Audio:** Web Speech API only (no licensed packs).
- **AI:** optional, powered by your own API key, with hard daily caps.
- **Licensing:** Tadoku/NHK content used for personal study only; revisit before
  any public release.
- **Scale-up hooks kept:** monorepo layout, FastAPI routers, SQLAlchemy models,
  and `/api/v1` remain so features can be added later without rewrites.
- **2D only:** no 3D engine, no video. Sprites/SVG/Canvas 2D to keep CPU/GPU low.

---

## Phase 0 — Foundation & Tooling (Week 1)

**Goal:** Repo scaffold + dev environment runnable with one command.

**Deliverables:**
- Monorepo: `apps/web` (Next.js 15), `apps/api` (FastAPI), `packages/`
- `docker-compose.yml` (Postgres 16 + Redis 7) — optional; SQLite fallback OK for solo dev
- Python venv + pip; pnpm
- CI: lint + typecheck + test on PR
- `.env.example` files
- `AGENTS.md`, `README.md`

**Exit criteria:** `docker compose up` (or SQLite) + `pnpm dev` runs both apps;
`/healthz` returns 200.

---

## Phase 1 — Data Pipeline + Search (Week 2)

**Goal:** Enough Japanese data to power object vocab cards and search-gated study.

**Tasks:**
1. Ingest a subset of `jkindrix/japanese-language-data` (approx. 1,000 kanji + 10,000 words)
2. FastAPI endpoints: `/tokenize`, `/furigana`, `/kanji/{char}`, `/words/search`, `/words/{id}`
3. Search index for kanji/grammar/reading (used by command palette)
4. Curate ~20 N5-N3 texts (NHK NEWS WEB EASY + Tadoku) for search-gated reader

**Exit criteria:** `/words/search` returns matches; `/kanji/{char}` returns full
entry; DB has >=1,000 kanji + >=5,000 words; search palette resolves a query.

---

## Phase 2 — Immersive World MVP (Weeks 3-5)  Core

**Goal:** Step into Japan. Explore a 2D scene, click objects, learn words.

**Tasks:**
1. 2D scene engine: lightweight renderer (Canvas 2D or SVG) with layered
   background, sprites, and clickable hotspots. No 3D.
2. Scene data format: JSON describing background, objects (id, sprite, bbox,
   vocab id, optional animation).
3. First locations (4): street (machi), school classroom (kyoushitsu), supermarket
   (suupaa), convenience store (konbini).
4. Object interaction: tap/click -> popover card (word, reading, meaning, JLPT,
   example, audio) + "Save to SRS".
5. Scene navigation: walk between connected scenes (doors/paths) with simple
   transitions (fade/slide).
6. Minimal HUD: scene title, search icon (opens command palette), settings.
7. Progress: discovered words + visited scenes in localStorage.

**Exit criteria:** Walk street -> school -> supermarket; click >=20 distinct objects;
each shows correct vocab card; saved words persist across reloads.

**Milestone:** First internal demo - "stepping into Japan."

---

## Phase 3 — SRS Review System (Week 6)

**Goal:** Discovered words become reviewable flashcards (FSRS).

**Tasks:**
1. SRS card model + FSRS integration (localStorage -> DB optional)
2. Review screen `/review` (Again/Hard/Good/Easy), reachable via search/HUD
3. Due queue + rating endpoints
4. Card types: recognition + sentence cloze (sentence from object usage)
5. Daily review cap + new-card limit settings

**Exit criteria:** 30 saved words -> review loop works; ratings persist; next-day due
queue correct.

---

## Phase 4 — More Japan (Weeks 7-8)

**Goal:** Expand the world; add progression.

**Tasks:**
1. New locations: train platform (eki), office (kaisha), shrine (jinja), restaurant
   (resutoran), home (ie).
2. Object density: >=40 interactables per location.
3. Progression: unlock locations by discovering N words / completing "visits";
   simple quest list ("find 5 foods in the supermarket").
4. Time-of-day / weather variants (static swaps, low cost).
5. Mini-map / location selector for fast travel.

**Exit criteria:** >=8 locations, >=300 interactable objects total, progression
unlocks work, quests completable.

---

## Phase 5 — Audio (Week 9, minimal)

**Goal:** Hear pronunciation.

**Tasks:**
1. Web Speech API playback for word + sentence (object usage example)
2. Audio player (speed control, repeat) in vocab card
3. Scene ambient SFX optional (muted by default, low volume)

**Exit criteria:** Every word has audio; latency <300ms.

---

## Phase 6 — Search-Gated Study Tools (Weeks 10-11)

**Goal:** Traditional study (kanji, grammar, reading, kanji studio) available on demand.

**Tasks:**
1. Command palette (Cmd/Ctrl+K) -> search kanji/words/grammar/texts
2. Kanji detail page (meanings, readings, JLPT, strokes) + stroke-order animation
3. Radical explorer
4. Reader page `/read/[id]` with furigana toggle, word popover, save to SRS
5. Library page (filter by level, search)
6. Kanji SRS deck

**Exit criteria:** Search finds any kanji/word; stroke animation for >=1,000 kanji;
read an N5 text end-to-end via search.

---

## Phase 7 — AI Features (Week 12, optional, Ollama)

**Goal:** Two AI features powered by Ollama (local and/or cloud): (A) AI inside
the immersive scenes (NPC dialogue + dynamic errands), and (B) a Conversation
Studio for speaking practice. Personal model, daily caps, browser-first history.

**Tasks:**
1. Provider foundation: config + Ollama client (local/cloud/auto) + health endpoint + daily caps (see `docs/ai-feature-plan.md`)
2. Part A: scene JSON `npcs` support, NPC hotspots, chat drawer, dynamic errands generation + caching
3. Part B: `/conversation` route, streaming SSE, corrections, furigana, TTS, localStorage persistence
4. Settings: model selector, level, caps, export/import; status chip

**Exit criteria:** 3-turn NPC exchange in ≥2 scenes; errands generate; 10-turn
conversation works; history persists across reload; caps enforced; works with
local Ollama.

---

## Phase 8 — Polish (Week 13)

**Goal:** Usable daily driver.

**Tasks:**
1. Settings page (furigana mode, daily goals, review caps, scene quality)
2. Keyboard shortcuts for review and scene navigation
3. Basic backup/export of progress (JSON) incl. discovered words + scene state
4. Performance pass (Lighthouse >=80, 2D scenes <=60fps on low-end)
5. Accessibility: keyboard navigation of hotspots, alt text

**Explicitly out of scope (for now):** paywall/Stripe, PWA/offline, SEO, launch
marketing, mobile native apps, licensed audio packs, multi-user tenancy, 3D.

---

## Dependency Graph

```
Phase 0 -> Phase 1 -> Phase 2 (immersive core) -> Phase 3 (SRS)
                              |
                              |---> Phase 4 (more Japan)
                              |---> Phase 5 (audio)
                              '---> Phase 6 (search-gated study)
                                       |
                                       v
                                  Phase 7 (AI, optional)
                                       |
                                       v
                                  Phase 8 (polish)
Phase 4 (auth) can be inserted anywhere after Phase 3.
```

## Minimum Viable Scope (3 weeks)

If scope must shrink further: Phases 0-3 only - 4 scenes + clickable objects +
vocab cards + SRS + localStorage + Web Speech audio. Everything else follows.

---

## 2D / Performance Notes

- Renderer: prefer Canvas 2D with sprite sheets; SVG acceptable for simple scenes.
  Avoid WebGL-heavy engines unless needed; keep bundle small.
- Asset budget: <=2 MB per scene, lazy-load scenes, cache in IndexedDB.
- Animations: CSS/Canvas requestAnimationFrame, cap at 30-60fps, pause when
  tab hidden.
- No autoplay video; static ambient loops (CSS) only.
