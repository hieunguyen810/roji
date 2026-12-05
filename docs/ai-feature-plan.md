# AI Learning Feature Plan — Ollama (Local + Cloud)

> Status: provider foundation and scene-integrated AI (NPC + errands) implemented;
> Conversation Studio (Part B) still planned.
> Aligns with `PLAN.md` Phase 7 (AI Features) but expands it into two concrete
> parts and fixes the provider to **Ollama** (local and/or cloud).
> Personal-use, browser-first, 2D-immersion compatible.

## 0. Decisions captured from planning

| Question | Decision |
|---|---|
| Default Ollama host | **Both (configurable)** via env + runtime toggle (local first, cloud fallback) |
| Conversation history persistence | **Browser-first** (`localStorage`); optional JSON export/import; no required DB/auth |
| Scene-integrated AI v1 scope | **NPC dialogue in scene** + **dynamic errands/quests** (word insights/quizzes deferred to v2) |
| Provider | Ollama native API (`/api/chat`) with OpenAI-compatible fallback not required |
| Cost control | Hard daily request + token caps; caching for non-conversational generations |

Non-goals (v1): image generation, multi-user tenancy, licensed audio, 3D,
server-side conversation storage, automated SRS card creation from AI output
(manual "Save to SRS" only).

---

## 1. Product goals

### Part A — "AI in the World" (scene-integrated)

Make the immersive scene feel alive: objects/NPCs react, speak, and give
contextual tasks instead of only showing static vocab cards.

v1 capabilities:
1. **NPC dialogue** — tap an NPC (or "Talk" affordance) in a scene and chat in
   Japanese about the place, using the scene's vocabulary. NPC stays in
   character, adapts to the learner's level, and gently corrects.
2. **Dynamic errands/quests** — generate 3-5 errands per scene using the scene's
   objects/words (e.g. "Buy milk and ask the price"). Regenerate on demand.

Deferred to v2: per-word AI insights, cloze quizzes, multi-NPC relationships,
time-of-day reactive dialogue.

### Part B — "Conversation Studio"

A focused chat mode for speaking practice, reachable from HUD/search and
optionally seeded by a scene/NPC. Features:
- Streaming replies (low perceived latency).
- Level adaptation (N5..N1) and persona selection (shopkeeper, teacher,
  friend, station staff).
- Gentle correction of the learner's Japanese (original → corrected + reason).
- Furigana on AI Japanese output and TTS playback.
- Manual "Save to SRS" on any word/phrase.
- Daily cap enforcement with clear UI messaging.

Core loop remains: explore scene → discover words → (optional) talk → review.

---

## 2. High-level architecture

```
┌──────────────────────┐         ┌─────────────────────────────┐
│ Next.js (browser)    │  HTTP   │ FastAPI                     │
│  - AiChatPanel       │ ──────► │  /api/v1/ai/*               │
│  - NpcLauncher       │  SSE    │   - provider adapter        │
│  - AiErrands         │ ◄────── │   - rate limit / caps       │
│  - localStorage      │         │   - prompt templates        │
│    (sessions, usage) │         │   - furigana post-process   │
└──────────────────────┘         └──────────────┬──────────────┘
                                                │
                                                ▼
                                    ┌───────────────────────┐
                                    │ Ollama                │
                                    │  local: :11434        │
                                    │  cloud: configured URL│
                                    └───────────────────────┘
```

Principles:
- **Backend owns the provider key and the cap.** Frontend never sees Ollama
  credentials.
- **Browser owns history.** Backend is stateless w.r.t. conversations (v1).
- **Streaming end-to-end** for conversation; non-streaming JSON for errands.
- **Graceful degradation:** if Ollama unavailable, AI affordances hide/disable
  and show a status hint; the rest of the app works.

---

## 3. Ollama provider abstraction

### 3.1 Config (add to `apps/api/app/core/config.py`)

```env
# Ollama
OLLAMA_MODE=local                # local | cloud | auto
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_CLOUD_BASE_URL=           # e.g. https://ollama.com or hosted gateway
OLLAMA_API_KEY=                  # only for cloud mode
OLLAMA_MODEL=qwen2.5:7b          # default; user can override per request
OLLAMA_FALLBACK_MODEL=           # optional
OLLAMA_TIMEOUT_SECONDS=60
OLLAMA_KEEP_ALIVE=5m

# Caps / limits
AI_DAILY_REQUEST_CAP=50
AI_DAILY_TOKEN_CAP=20000
AI_MAX_INPUT_CHARS=2000
AI_MAX_OUTPUT_TOKENS=512
AI_TEMPERATURE=0.7

# Caching
AI_CACHE_TTL_SECONDS=86400
```

Model guidance (Japanese quality): prefer `qwen2.5:7b` or `gemma2:9b`;
`llama3.1:8b` is weaker at Japanese. Document in README.

### 3.2 Provider service (`app/services/ai/provider.py`)

```python
class OllamaProvider:
    async def health(self) -> dict: ...
    async def list_models(self) -> list[str]: ...
    async def chat(
        self, messages: list[dict], *, stream: bool = False,
        model: str | None = None, options: dict | None = None,
    ) -> str | AsyncIterator[str]: ...
```

Implementation notes:
- Use `httpx.AsyncClient` (already a dependency via FastAPI test client).
- Native endpoint `POST {base}/api/chat`, body
  `{model, messages, stream, options:{temperature, num_predict}, keep_alive}`.
- Streaming response is **NDJSON** (one JSON object per line) with
  `message.content` deltas and a final `done: true`.
- `auto` mode: probe local `/api/version` with short timeout; if unreachable use
  cloud; if both fail, mark unavailable.
- Cloud mode adds `Authorization: Bearer {OLLAMA_API_KEY}` when key present.
- Wrap calls in `run_in_threadpool`? httpx async is fine; keep async.
- Normalize errors to `AIProviderError` with kind: `unavailable`, `timeout`,
  `model_not_found`, `rate_limited`, `unknown`.

### 3.3 Rate limiting & caps (`app/services/ai/limits.py`)

- Keyed by date (UTC) and a single-user bucket (no user id needed; optional
  `X-Client-Id` for future).
- Store counters in Redis if `REDIS_URL` reachable; fallback to in-memory dict
  (resets on process restart — acceptable for personal dev).
- Track `requests_today`, `tokens_today` (token estimate = chars / 3.5 for JP/EN
  mix, plus output length).
- Dependency `require_ai_quota()` raises `HTTP 429` with
  `{detail, retry_after_seconds, used_requests, cap_requests}` when exceeded.
- Daily reset at 00:00 UTC.

### 3.4 Caching (`app/core/cache.py`)

- Reuse existing `app.core.cache` (Redis) with an `ai:` key prefix.
- Cache only deterministic-ish generations: errands, insights (v2). Key =
  `sha256(model + normalized prompt)`. TTL `AI_CACHE_TTL_SECONDS`.
- Conversation never cached.

---

## 4. Part A — AI in "Step into Japan"

### 4.1 Scene data extensions

Extend scene JSON (no DB change) with optional fields:

```json
{
  "npcs": [
    {
      "id": "shopkeeper",
      "name": "店員",
      "role": "convenience store clerk",
      "persona": "Polite, helpful, uses keigo; speaks slowly for learners.",
      "greeting": "いらっしゃいませ！",
      "bbox": [x, y, w, h]
    }
  ],
  "aiHints": {
    "setting": "A small Japanese convenience store at night.",
    "suggestedTopics": ["buying food", "asking price", "pointing"]
  }
}
```

If `npcs` is missing, the UI offers a generic "Talk to someone here" using a
default persona derived from `scene.name`.

### 4.2 UX

- `ExploreView` renders NPC hotspots (distinct style from object hotspots).
- Clicking NPC opens a bottom drawer / side panel: `AiChatPanel` seeded with
  `{sceneId, npcId, persona, greeting, discoveredWords}`.
- `ExploreView` "Errands" tab gains a **"Generate new errands"** button.
  Replaces the errands list; shows spinner; allows "Regenerate".
- Each errand can be expanded to show a short AI dialogue (optional).
- A small status chip shows AI availability (green/gray) and remaining quota.

### 4.3 Endpoints

#### `POST /api/v1/ai/scene/npc`

Request:
```json
{
  "scene_id": "conbini",
  "npc_id": "shopkeeper",
  "persona": "Polite clerk...",
  "setting": "Convenience store at night",
  "user_message": "こんにちは",
  "history": [{"role":"assistant","content":"いらっしゃいませ！"}],
  "discovered_words": ["牛乳", "パン"],
  "level": "N5",
  "model": null
}
```

Response (non-streaming JSON for v1 NPC tap; simpler integration):
```json
{
  "reply_ja": "牛乳は 120 円です。",
  "reply_reading": null,
  "reply_en": "The milk is 120 yen.",
  "correction": null,
  "suggested_words": ["円", "です"],
  "follow_up": "何を お探しですか？"
}
```

Notes:
- v1 keeps NPC replies non-streaming for easier furigana post-processing.
  Streaming upgrade in v2.
- Backend runs `/furigana`-equivalent annotation? Plan: backend returns
  `reply_ja`; frontend calls existing furigana endpoint (or a combined
  `/ai/.../furigana` helper) to render ruby. To reduce round trips, backend may
  include `reply_segments: [{text, reading}]` using the same logic as
  `/furigana`. Reuse service, don't duplicate.

#### `POST /api/v1/ai/scene/errands`

Request:
```json
{"scene_id":"conbini","count":4,"level":"N5","discovered_words":["牛乳"]}
```

Response:
```json
{
  "errands": [
    {
      "text": "Buy milk and ask for a bag.",
      "dialogue": [
        {"speaker":"You","ja":"牛乳を ください。","en":"Milk, please."},
        {"speaker":"Clerk","ja":"袋は いりますか？","en":"Do you need a bag?"}
      ]
    }
  ],
  "cached": false
}
```

Cached by (scene_id, level, hash of discovered_words).

### 4.4 Prompt templates (Part A)

System (NPC):
```
You are {persona}, an NPC in a Japanese learning app.
Setting: {setting}.
The learner's level is {level}. Use vocabulary and grammar at or just above
that level. Keep replies to 1-3 short sentences in Japanese, then a brief
English gloss in parentheses only if helpful.
If the learner writes Japanese, gently correct mistakes in a short note.
Stay in character. Do not break the fourth wall or mention being an AI.
Use these words naturally if relevant: {discovered_words}.
Return JSON only with keys: reply_ja, reply_en, correction, suggested_words,
follow_up.
```

User message wrapped as the learner's utterance. History included as chat
messages. Force JSON via prompt (Ollama supports `format: "json"` option — use
it).

Errands prompt similar, returns JSON array.

---

## 5. Part B — Conversation Studio

### 5.1 Route & components

- Route: `/conversation` (or modal from HUD). Search-gated per plan.
- Component `ConversationView` with:
  - Persona selector (shopkeeper, teacher, friend, station staff, custom).
  - Level selector (N5..N1) default from settings.
  - Chat transcript with streaming assistant messages.
  - Input box (Japanese/English allowed), send, stop, clear.
  - "Save to SRS" on selected text.
  - "Speak" (TTS) per message.
  - Quota chip + settings link.

### 5.2 Streaming endpoint

`POST /api/v1/ai/conversation` (SSE)

Request:
```json
{
  "session_id": "uuid-or-null",
  "persona": "friendly teacher",
  "scene_id": null,
  "level": "N5",
  "user_message": "今日は 何を しましたか？",
  "history": [{"role":"user","content":"..."},{"role":"assistant","content":"..."}],
  "goals": ["past tense", "food vocabulary"],
  "model": null
}
```

SSE events:
```
event: token
data: {"text": "今日は..."}

event: meta
data: {"corrections":[{"original":"...","corrected":"...","reason":"..."}],
        "new_words":["..."],"follow_up":"..."}

event: done
data: {"request_id":"...","tokens_used":123}

event: error
data: {"kind":"...","message":"..."}
```

Implementation:
- Backend streams Ollama deltas as `token` events.
- After stream completes, backend makes one lightweight non-streaming call? To
  avoid extra latency/cost, instruct the model to append a delimited feedback
  block in the same response:
  ```
  ...Japanese reply...
  <<<META>>>
  {"corrections": [...], "new_words": [...], "follow_up": "..."}
  ```
  Backend parses the delimiter while streaming: tokens before delimiter stream as
  `token`; after delimiter buffer silently; on done parse and emit `meta`.
  Frontend never sees the raw meta block.
- Token counting estimate on completion; update quota.

### 5.3 Corrections & furigana

- Frontend renders assistant Japanese with furigana by calling the existing
  furigana service after the stream completes (batch the full text). Show a
  loading hint; fall back to plain text if unavailable.
- Corrections shown in a collapsible "Feedback" panel beneath the reply.

### 5.4 Browser-first persistence

`localStorage` schema:
```ts
// key: "roji.ai.settings"
{ mode: "local"|"cloud"|"auto", model: string, level: string,
  dailyRequestCap: number, dailyTokenCap: number, enabled: boolean }

// key: "roji.ai.sessions"
[{ id, createdAt, persona, level, sceneId?, messages: [
     { role, content, createdAt, tokens? } ], ... }]

// key: "roji.ai.usage"
{ date: "YYYY-MM-DD", requests: number, tokens: number }
```

- Cap the stored history (e.g. last 50 sessions / 500 messages) with LRU
  eviction to avoid quota issues.
- Export/import all AI data as JSON from Settings.

Backend tracks only daily quota (in-memory/Redis) for enforcement; no message
storage.

---

## 6. Backend design

### 6.1 Files to add/modify

```
apps/api/app/
├── core/config.py                    # + Ollama/cap settings (modify)
├── routers/ai.py                     # new: endpoints above
├── services/ai/
│   ├── __init__.py
│   ├── provider.py                   # Ollama client
│   ├── prompts.py                    # templates + JSON schemas
│   ├── limits.py                     # daily caps
│   └── furigana.py                   # reuse existing furigana logic (wrapper)
├── main.py                           # register ai router (modify)
└── tests/test_ai.py                  # new
```

No DB schema changes for v1 (browser-first). Usage counters in Redis/memory.

### 6.2 Auth

- Reuse existing auth dependency if present; for personal dev, endpoints work
  anonymously. Add a soft `get_optional_user` dependency so future Clerk
  integration doesn't break routes.
- CORS already allows localhost:3000.

### 6.3 Error handling

- Provider unavailable → `503 {detail:"ai_unavailable"}`.
- Over cap → `429` with usage payload.
- Invalid input → `422` (Pydantic).
- Model not found → `400 {detail:"model_not_found", available:[...]}`.
- Timeouts → `504`.

Frontend maps these to friendly messages and disables AI affordances.

---

## 7. Frontend design

### 7.1 Files to add/modify

```
apps/web/src/
├── lib/ai/
│   ├── client.ts                     # fetch + SSE helpers
│   ├── store.ts                      # Zustand: settings, sessions, usage
│   └── types.ts
├── components/
│   ├── AiChatPanel.tsx               # reusable streaming chat
│   ├── AiStatusChip.tsx
│   ├── AiErrands.tsx
│   └── NpcHotspot.tsx
├── app/conversation/page.tsx         # new route
└── components/ExploreView.tsx  # integrate (modify)
```

### 7.2 Streaming client

```ts
async function streamConversation(req, onToken, onMeta, onDone, onError, signal) {
  const res = await fetch("/api/v1/ai/conversation", { method:"POST", body: JSON.stringify(req), signal });
  const reader = res.body!.getReader();
  // parse SSE frames
}
```

- Use `AbortController` for "Stop".
- Auto-scroll transcript; keep input enabled after done.

### 7.3 Furigana rendering

- Reuse `<RubyText>` component (to be created if missing) for assistant
  messages. If furigana service fails, render plain text.
- TTS via Web Speech API (existing pattern in `ExploreView`).

### 7.4 State & caching

- TanStack Query for errands generation (mutation).
- Zustand for settings/sessions/usage (persisted to localStorage via middleware).

---

## 8. Security & privacy

- API keys only in backend env; never shipped to client.
- Input cap (`AI_MAX_INPUT_CHARS`) and output cap.
- System prompts are server-side templates; user input is always a `user`
  message — no string interpolation of user text into system prompt.
- No content logging by default; log request metadata (model, tokens, latency)
  only. Add `AI_LOG_CONTENT=false` (default false).
- Rate caps prevent runaway local/cloud usage.
- CORS restricted to known origins; tighten in prod.

---

## 9. Performance & cost

- Local Ollama: keep model loaded (`keep_alive`), cap `num_predict` (default 512).
- Pause AI requests when tab hidden (optional).
- Cache errands/insights; conversation uncached.
- Streaming reduces time-to-first-token.
- Asset/perf budgets unaffected (text only).

---

## 10. Testing plan

Backend (`apps/api/tests/test_ai.py`):
- Mock Ollama via `httpx.MockTransport` (no real model needed).
- Test: health (available/unavailable), cap enforcement (429), JSON parsing for
  NPC/errands, SSE streaming frames, delimiter/meta parsing, input validation,
  cache hit/miss.
- Test provider `auto` fallback logic with mocked probes.

Frontend (Vitest, to be added):
- `AiChatPanel`: renders streamed tokens, stop button, quota exceeded state.
- `AiErrands`: generate/regenerate, loading, error.
- Store persistence to localStorage.

Manual smoke (requires local Ollama):
- `ollama pull qwen2.5:7b`
- Run API + web; open scene → NPC chat → 5 turns; generate errands; check
  furigana + TTS; verify cap triggers.

---

## 11. Phasing & exit criteria

### Phase 7.0 — Provider foundation
- Config + provider service + health endpoint + tests.
- Exit: `/api/v1/ai/health` reports local/cloud status; mocked tests pass.

### Phase 7.1 — Part A (scene NPC + errands)
- Scene JSON npc support, hotspots, chat drawer, errands generation, caching.
- Exit: in ≥2 scenes, tap NPC and hold a 3-turn exchange; generate errands;
  responses use scene words; works offline with local Ollama.

### Phase 7.2 — Part B (Conversation Studio)
- `/conversation` route, streaming, corrections, furigana, TTS, persistence.
- Exit: 10-turn conversation; corrections render; history persists across
  reload; cap enforced.

### Phase 7.3 — Polish
- Settings, export/import, status chip, accessibility, perf pass.
- Exit: Lighthouse ≥80; keyboard navigation of NPC hotspots; documented model
  setup.

---

## 12. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Weak Japanese quality from small models | Recommend `qwen2.5:7b`/`gemma2:9b`; make model configurable; prompt forces JSON + level |
| Ollama not running | Health probe + disabled UI + clear setup hint |
| Streaming parsing fragility | Strict NDJSON/SSE parsers with tests; fallback to non-streaming |
| Cap bypass via restart (in-memory) | Use Redis when available; document limitation |
| Prompt injection | User input never interpolated into system prompt; JSON mode |
| localStorage size growth | LRU eviction + export/import |
| Furigana latency after stream | Batch once on completion; show plain text meanwhile |

---

## 13. Open questions

1. Should NPC replies in Part A be streaming in v1? (Plan: no, for simpler
   furigana; revisit if latency is poor.)
2. Default persona list and level detection (manual vs. inferred from SRS
   stats)? (Plan: manual selector + remembered last choice.)
3. Should AI-generated errands be savable as a "quest log" with completion
   tracking? (Plan: v2.)
