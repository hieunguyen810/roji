# Explore — Places scene data

Each `*.json` file here is one place shown in the **Places** tab of `/explore`.
`ExploreView.tsx` fetches these files directly from `/scenes/` — the backend is
not involved. The chooser and the walk graph are driven by `index.json`, which
is **generated**: add a JSON file plus its SVG background, then run the scripts
below. No TypeScript edits are needed.

Backgrounds are self-contained flat-vector SVG files (`<id>-bg.svg`). The SVG
is the source of truth for hotspot geometry — see `docs/scene-art-style.md`.

Walk between places using the green `→` exit hotspots on the scene image or the
"Nearby" chips above it. The selected place is kept in `?scene=<id>` so reload,
Back and sharing work.

## Scene shape

```jsonc
{
  "id": "shrine",                       // unique id (match the registry id)
  "name": "Shinto Shrine",              // English display name
  "nameJa": "神社",                      // Japanese display name
  "width": 960, "height": 540,         // background aspect ratio
  "background": "/scenes/shrine-bg.svg",
  "connections": [ /* SceneConnection[] */ ],  // walkable exits
  "objects": [ /* SceneObject[] */ ],
  "story": ["paragraph 1", "paragraph 2"],  // string or string[]
  "errands": [ /* Errand[] */ ]
}
```

### `connections[]` → `SceneConnection`

```jsonc
{ "to": "station", "label": "駅へ", "bbox": [4, 4, 140, 52] }
```

`to` is the **id** of another place (must exist in `index.json`), `label` is the
Japanese text shown on hover, and `bbox` is `[x, y, w, h]` like an object. Aim
for edge strips so exits don't cover vocabulary hotspots; add the reverse exit
in the target scene too. Every scene currently has 3–7 connections.

### `objects[]` → `SceneObject`

```jsonc
{
  "id": "torii",              // unique within the scene; used as React key
  "label": "鳥居",             // Japanese label
  "bbox": [360, 60, 240, 220], // [x, y, w, h]; synced from the SVG group's data-bbox
  "vocab": {
    "word": "鳥居", "reading": "とりい", "meaning": "torii gate",
    "jlpt": "N4",             // N5 / N4 / N3 / N2 / N1
    "example": "赤い鳥居をくぐる。",
    "examples": ["..."],      // optional extra example sentences
    "exampleFurigana": [      // generated: segments for the example
      { "ruby": "横断歩道", "rt": "おうだんほどう", "key": "横断歩道" }
    ],
    "examplesFurigana": [/* one segment array per examples[] item */],
    "dialogue": [             // optional short exchange
      { "speaker": "友人", "ja": "...", "en": "..." }
    ],
    "notes": "..."            // optional learner note
  }
}
```

### Furigana / tap-to-lookup fields (generated)

`storyFurigana`, `exampleFurigana` and `examplesFurigana` are precomputed by
`scripts/generate_scene_furigana.py`. Each text is split into segments of
`{ ruby, rt?, key?, base? }`: `rt` is the hiragana reading shown above kanji,
`key`/`base` are used to look up the meaning in `dictionary.json`. The frontend
renders these with native `<ruby>` via `RubyText.tsx`; no MeCab runs in the
browser. Scenes without generated segments still render plain text with a
simple fallback splitter.

`word`, `reading`, `meaning`, `jlpt` and `example` are required — the Words tab
reads them unconditionally.

### `errands[]` → `Errand`

```jsonc
{
  "text": "鳥居をくぐって参道を歩く。",
  "dialogue": [
    { "speaker": "友人", "ja": "...", "en": "..." }
  ]
}
```

A plain string is also accepted. Each place currently has **8 errands**.

### `story`

A single string or an array of Japanese paragraphs. Longer stories use the
array form so each paragraph renders separately. All 16 places have stories of
roughly 240–290 characters. `storyFurigana` holds one segment array per
paragraph.

`dictionary.json` maps ~1,200 terms (only terms used in these scenes) to
`reading`, `meaning`, `jlpt` and `pos`. Meanings come from the learning/topics
datasets, the raw JMDict word list, and curated overrides in
`data/explore/scene-glosses.json` (for inflected forms and loanwords). Regenerate
both it and the segment fields after editing any Japanese text:

```bash
python scripts/sync_scene_bboxes.py          # SVG data-bbox -> scene JSON
apps/api/.venv/bin/python scripts/generate_scene_furigana.py
python scripts/validate_scenes.py
```

It also writes `map.json` (minimap nodes and connections plus contextual
districts, parks, river, bridges, transit lines, 22 non-explorable landmarks and
deterministically generated minor streets/building blocks — curated layout in
`data/explore/scene-map.json`) and `vocab-index.json` (every object word, used by
the /explore command palette).

The generator also writes `index.json` (the registry used by the chooser, the
"Nearby" chips, the geo cross-links and the API's place-name lookup). The
validator checks ids, required fields, connection targets, SVG groups and
bboxes; it runs in CI. Use an object `bbox` of `[0, 0, 0, 0]` for vocabulary
that should appear only in the word list, not on the image.

## Artwork

Backgrounds are original, self-contained flat-vector SVGs at 960×540 — no
third-party photo attribution is needed. Each interactive object is a group with
`id="<object-id>" data-bbox="x,y,w,h"`; `sync_scene_bboxes.py` copies those
values into the JSON so hotspots can never drift from the drawing. Follow
`docs/scene-art-style.md` for palette, stroke width and level of detail.

## Current places

16 places: street, conbini, supermarket, school, hospital, bank, restaurant,
station, airport, park, shrine, office, home, library, postoffice, onsen.
