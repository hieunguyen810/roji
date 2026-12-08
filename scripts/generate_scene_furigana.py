"""Precompute furigana + lookup data for /explore Places scenes.

Run with the API virtualenv (fugashi is installed there):

    apps/api/.venv/bin/python scripts/generate_scene_furigana.py

Outputs:
  apps/web/public/scenes/dictionary.json     term -> reading / meaning / JLPT
  apps/web/public/scenes/index.json          scene registry for the Places chooser
  <scene>.json                               adds storyFurigana, exampleFurigana,
                                             examplesFurigana

The frontend only needs to fetch the JSON files; it never calls MeCab at runtime.
"""
from __future__ import annotations

import json
import random
import re
from pathlib import Path

import fugashi

ROOT = Path(__file__).resolve().parents[1]
SCENES = ROOT / "apps/web/public/scenes"
DATA = ROOT / "data"
RAW_WORDS = DATA / "raw/japanese-language-data/core/words.json"
GLOSS_DATA = DATA / "explore/scene-glosses.json"
MAP_DATA = DATA / "explore/scene-map.json"
NON_SCENE_FILES = {"dictionary.json", "index.json", "map.json", "vocab-index.json"}

KANJI = re.compile(r"[\u4e00-\u9fff]")
MAX_MERGE = 6  # longest dictionary word (in tokens) we will merge across

# Stable chooser / walk order for the Places tab. Unknown ids sort last.
PLACE_ORDER = [
    "street", "conbini", "school", "hospital", "bank", "restaurant",
    "station", "park", "shrine", "office", "home", "library",
    "postoffice", "onsen",
]


def to_hiragana(value: str) -> str:
    """Convert katakana readings from MeCab into hiragana."""
    out = []
    for ch in value:
        code = ord(ch)
        out.append(chr(code - 0x60) if 0x30A1 <= code <= 0x30F6 else ch)
    return "".join(out)


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def empty_entry() -> dict[str, str]:
    return {"reading": "", "meaning": "", "jlpt": "", "pos": ""}


def build_word_index() -> dict[str, dict[str, str]]:
    """Surface -> English gloss from the raw JMDict word list.

    The sentence/topics datasets cover ~2,000 words, but the scenes use many
    more surface forms (inflected verbs, loanwords, counters). Indexing the raw
    data lets us give those a real definition instead of a reading-only entry.
    """
    index: dict[str, dict[str, str]] = {}
    for word in load_json(RAW_WORDS).get("words", []):
        kanji_forms = [k["text"] for k in word.get("kanji", []) if k.get("text")]
        kana_forms = [k["text"] for k in word.get("kana", []) if k.get("text")]
        glosses = [
            g["text"]
            for sense in word.get("sense", [])
            for g in sense.get("gloss", [])
            if g.get("lang") == "eng" and g.get("text")
        ]
        info = {
            "meaning": "; ".join(dict.fromkeys(glosses[:2])),
            "reading": kana_forms[0] if kana_forms else "",
            "jlpt": word.get("jlpt_waller") or "",
            "pos": ",".join((word.get("sense") or [{}])[0].get("partOfSpeech", [])),
        }
        for form in kanji_forms + kana_forms:
            cur = index.setdefault(form, empty_entry())
            for field, value in info.items():
                if value and not cur[field]:
                    cur[field] = value
    return index


def apply_glosses(
    dictionary: dict, glosses: dict, skip: set[str] = (), overwrite_meaning: bool = False
) -> None:
    """Fill definitions from a secondary source.

    With `overwrite_meaning` the source wins (used for curated scene glosses);
    otherwise existing meanings are kept. Terms in `skip` are never touched so
    scene vocabulary stays authoritative for object cards.
    """
    for term, info in glosses.items():
        if term in skip:
            continue
        cur = dictionary.setdefault(term, empty_entry())
        if info.get("meaning") and (overwrite_meaning or not cur["meaning"]):
            cur["meaning"] = info["meaning"]
        for field in ("reading", "jlpt", "pos"):
            if info.get(field) and not cur[field]:
                cur[field] = info[field]


def build_dictionary() -> dict[str, dict[str, str]]:
    entries: dict[str, dict[str, str]] = {}

    def add(term, reading, meaning, jlpt="", pos="", overwrite=False):
        term = (term or "").strip()
        if not term:
            return
        cur = entries.setdefault(term, {"reading": "", "meaning": "", "jlpt": "", "pos": ""})
        for field, value in (
            ("reading", reading),
            ("meaning", meaning),
            ("jlpt", jlpt),
            ("pos", pos),
        ):
            if value and (overwrite or not cur[field]):
                cur[field] = value

    # Grammar-sentence vocabulary: ~2,000 words with readings and meanings.
    sentences = load_json(DATA / "learning/sentences.json")
    for sentence in sentences.get("sentences", []):
        for item in sentence.get("vocabulary", []):
            dic = item.get("dictionary") or {}
            pos_list = dic.get("pos") or []
            meaning = dic.get("meaning_en") or ""
            # JMDict gives the noun sense for particles (は = "feather"); prefer
            # a neutral gloss when the item is used as a particle.
            if item.get("pos") == "助詞" or any(p.startswith("prt") for p in pos_list):
                meaning = "particle"
            add(
                item.get("surface") or dic.get("term"),
                item.get("reading") or dic.get("reading"),
                meaning,
                dic.get("jlpt") or "",
                ",".join(pos_list),
            )

    # Explore topic key terms and vocabulary.
    topics = load_json(DATA / "explore/topics.json")
    for topic in topics.get("topics", []):
        for term in topic.get("key_terms", []):
            add(term.get("term"), term.get("reading"), term.get("meaning"))
        for item in topic.get("vocabulary", []):
            dic = item.get("dictionary") or {}
            add(
                item.get("surface"),
                item.get("reading") or dic.get("reading"),
                dic.get("meaning_en") or "",
                dic.get("jlpt") or "",
                ",".join(dic.get("pos") or []),
            )

    # Scene vocabulary is the most relevant source for these pages -> override.
    for path in sorted(SCENES.glob("*.json")):
        if path.name in NON_SCENE_FILES:
            continue
        scene = load_json(path)
        for obj in scene.get("objects", []):
            vocab = obj.get("vocab", {})
            add(
                vocab.get("word"),
                vocab.get("reading"),
                vocab.get("meaning"),
                vocab.get("jlpt") or "",
                overwrite=True,
            )
    return entries


def collect_readings(texts, dictionary: dict, tagger) -> None:
    """Make sure every kanji word in the scenes has at least a reading to show."""
    for text in texts:
        for word in tagger(text):
            surface = word.surface
            kana = to_hiragana(getattr(word.feature, "kana", None) or "")
            if surface and KANJI.search(surface) and kana:
                entry = dictionary.setdefault(surface, empty_entry())
                if not entry["reading"]:
                    entry["reading"] = kana


def segment_text(text: str, dictionary: dict, tagger) -> list[dict[str, str]]:
    tokens = []
    for word in tagger(text):
        feature = word.feature
        tokens.append(
            {
                "surface": word.surface,
                "kana": to_hiragana(getattr(feature, "kana", None) or ""),
                "lemma": getattr(feature, "lemma", None) or word.surface,
            }
        )

    segments: list[dict[str, str]] = []
    i = 0
    while i < len(tokens):
        end = None
        # Prefer a dictionary word spanning several MeCab tokens, so tappable
        # units match the vocabulary learners see in the word list.
        for j in range(min(i + MAX_MERGE, len(tokens)), i, -1):
            surface = "".join(t["surface"] for t in tokens[i:j])
            if j > i + 1 and KANJI.search(surface) and surface in dictionary:
                end = j
                break
        if end is not None:
            surface = "".join(t["surface"] for t in tokens[i:end])
            kana = "".join(t["kana"] for t in tokens[i:end])
            seg = {"ruby": surface, "key": surface}
            if KANJI.search(surface) and kana and kana != surface:
                seg["rt"] = kana
            segments.append(seg)
            i = end
            continue

        token = tokens[i]
        seg = {"ruby": token["surface"], "key": token["surface"]}
        if token["lemma"] and token["lemma"] != token["surface"] and token["lemma"] in dictionary:
            seg["base"] = token["lemma"]
        if KANJI.search(token["surface"]) and token["kana"] and token["kana"] != token["surface"]:
            seg["rt"] = token["kana"]
        segments.append(seg)
        i += 1
    return segments


def generate_map_detail(parks: list[dict]) -> tuple[list[list[list[float]]], list[dict]]:
    """Deterministic minor streets and building blocks for a paper-map look."""
    rng = random.Random(42)
    minor_roads: list[list[list[float]]] = []
    for base in range(5, 96, 7):
        jitter = [rng.uniform(-0.8, 0.8) for _ in range(3)]
        minor_roads.append([
            [base + jitter[0], 3],
            [base + jitter[1], 50],
            [base + jitter[2], 97],
        ])
        jitter = [rng.uniform(-0.8, 0.8) for _ in range(3)]
        minor_roads.append([
            [3, base + jitter[0]],
            [50, base + jitter[1]],
            [97, base + jitter[2]],
        ])

    def in_park(x: float, y: float) -> bool:
        return any(
            p["x"] - 1 <= x <= p["x"] + p["w"] + 1
            and p["y"] - 1 <= y <= p["y"] + p["h"] + 1
            for p in parks
        )

    blocks: list[dict] = []
    for x in range(4, 95, 7):
        for y in range(4, 95, 7):
            if x > 76 or in_park(x + 3, y + 3):
                continue
            for _ in range(rng.choice((1, 2))):
                w = rng.uniform(1.6, 3.4)
                h = rng.uniform(1.6, 3.4)
                bx = x + rng.uniform(1.2, 3.6) - w / 2
                by = y + rng.uniform(1.2, 3.6) - h / 2
                if in_park(bx + w / 2, by + h / 2):
                    continue
                blocks.append({
                    "x": round(bx, 1),
                    "y": round(by, 1),
                    "w": round(w, 1),
                    "h": round(h, 1),
                })
    return minor_roads, blocks


def write_map_data(manifest: list[dict], scene_paths: list[Path]) -> None:
    """Write the small browser-side datasets for the minimap and command palette."""
    source = load_json(MAP_DATA)
    positions = source.get("positions", {})
    minor_roads, blocks = generate_map_detail(source.get("parks", []))
    missing = [m["id"] for m in manifest if m["id"] not in positions]
    if missing:
        raise SystemExit(f"scene-map.json has no position for: {', '.join(missing)}")

    scene_data = [load_json(path) for path in scene_paths]
    # Only objects placed on the scene can actually be discovered by tapping.
    object_counts = {
        s["id"]: sum(
            1
            for obj in s.get("objects", [])
            if obj.get("bbox") and not all(v == 0 for v in obj["bbox"][:4])
        )
        for s in scene_data
    }
    nodes = [
        {
            "id": m["id"],
            "name": m.get("name", ""),
            "nameJa": m.get("nameJa", ""),
            "x": positions[m["id"]]["x"],
            "y": positions[m["id"]]["y"],
            "objectCount": object_counts.get(m["id"], 0),
        }
        for m in manifest
    ]

    edge_pairs: set[tuple[str, str]] = set()
    vocab: list[dict] = []
    for scene in scene_data:
        for conn in scene.get("connections", []):
            target = conn.get("to")
            if target:
                edge_pairs.add(tuple(sorted((scene["id"], target))))
        for obj in scene.get("objects", []):
            v = obj.get("vocab") or {}
            if not v.get("word"):
                continue
            vocab.append({
                "word": v["word"],
                "reading": v.get("reading", ""),
                "meaning": v.get("meaning", ""),
                "jlpt": v.get("jlpt", ""),
                "placeId": scene["id"],
                "objectId": obj.get("id", ""),
            })
    edges = [{"from": a, "to": b} for a, b in sorted(edge_pairs)]

    for name, payload in (
        ("map.json", {
            "metadata": {
                "name": "Roji Places minimap",
                "nodeCount": len(nodes),
                "edgeCount": len(edges),
                "landmarkCount": len(source.get("landmarks", [])),
                "blockCount": len(blocks),
            },
            "nodes": nodes,
            "edges": edges,
            "districts": source.get("districts", []),
            "parks": source.get("parks", []),
            "bridges": source.get("bridges", []),
            "transit": source.get("transit", []),
            "landmarks": source.get("landmarks", []),
            "river": source.get("river", []),
            "rail": source.get("rail", []),
            "roads": source.get("roads", []),
            "minorRoads": minor_roads,
            "blocks": blocks,
        }),
        ("vocab-index.json", {
            "metadata": {"name": "Roji Places vocabulary index", "count": len(vocab)},
            "items": vocab,
        }),
    ):
        (SCENES / name).write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    print(
        f"map.json: {len(nodes)} places, {len(edges)} connections, "
        f"{len(source.get('landmarks', []))} landmarks, {len(blocks)} blocks"
    )
    print(f"vocab-index.json: {len(vocab)} words")


def main() -> None:
    dictionary = build_dictionary()
    tagger = fugashi.Tagger()
    word_index = build_word_index()
    curated = load_json(GLOSS_DATA).get("entries", {})

    # Gather the text that can appear on these pages.
    all_texts = []
    scene_vocab = set()
    for path in sorted(SCENES.glob("*.json")):
        if path.name in NON_SCENE_FILES:
            continue
        scene = load_json(path)
        story = scene.get("story") or []
        all_texts.extend(story if isinstance(story, list) else [story])
        for obj in scene.get("objects", []):
            vocab = obj["vocab"]
            scene_vocab.add(vocab.get("word", ""))
            all_texts.append(vocab.get("example", ""))
            all_texts.extend(vocab.get("examples", []))
    all_texts = [t for t in all_texts if t]

    # First pass: make sure every kanji token has at least a reading.
    collect_readings(all_texts, dictionary, tagger)

    # Fill real definitions: the full word list covers inflected forms and
    # loanwords the sentence dataset misses; curated glosses fix senses that
    # depend on the scene context. Scene vocab stays authoritative.
    apply_glosses(dictionary, word_index)
    apply_glosses(dictionary, curated, skip={t for t in scene_vocab if t}, overwrite_meaning=True)

    # Build furigana before pruning so every lookup key (including multi-token
    # merges and lemma bases) survives into the browser dictionary.
    needed = set(scene_vocab)
    for text in all_texts:
        for word in tagger(text):
            needed.add(word.surface)
            lemma = getattr(word.feature, "lemma", None)
            if lemma:
                needed.add(lemma)

    scene_paths = [
        p for p in sorted(SCENES.glob("*.json"))
        if p.name not in NON_SCENE_FILES
    ]
    segments_by_scene: dict[Path, dict] = {}
    for path in scene_paths:
        scene = load_json(path)
        story = scene.get("story") or []
        story_texts = story if isinstance(story, list) else [story]
        seg = {
            "story": [segment_text(t, dictionary, tagger) for t in story_texts],
            "objects": [],
        }
        for obj in scene.get("objects", []):
            vocab = obj["vocab"]
            seg["objects"].append({
                "example": segment_text(vocab.get("example", ""), dictionary, tagger),
                "examples": [
                    segment_text(ex, dictionary, tagger) for ex in vocab.get("examples", [])
                ],
            })
        segments_by_scene[path] = seg
        all_segments = list(seg["story"])
        for obj_seg in seg["objects"]:
            all_segments.append(obj_seg["example"])
            all_segments.extend(obj_seg["examples"])
        for segments in all_segments:
            for segment in segments:
                for key in ("key", "base", "ruby"):
                    if segment.get(key):
                        needed.add(segment[key])

    # Keep only entries that can actually appear on these pages; the full
    # JMDict-derived set is ~3x larger and would be dead weight in the browser.
    dictionary = {k: v for k, v in dictionary.items() if k in needed}

    dict_path = SCENES / "dictionary.json"
    dict_path.write_text(
        json.dumps(
            {
                "metadata": {
                    "name": "Roji Places lookup dictionary",
                    "count": len(dictionary),
                    "sources": [
                        "data/learning/sentences.json (JMDict-derived)",
                        "data/explore/topics.json",
                        "data/raw/japanese-language-data/core/words.json (JMDict glosses)",
                        "data/explore/scene-glosses.json (curated)",
                        "scene vocab",
                    ],
                },
                "entries": dictionary,
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    manifest: list[dict] = []
    for path in scene_paths:
        scene = load_json(path)
        manifest.append({
            "id": scene["id"],
            "name": scene.get("name", ""),
            "nameJa": scene.get("nameJa", ""),
            "src": f"/scenes/{path.name}",
            "background": f"/scenes/{path.stem}-bg.svg",
        })
        seg = segments_by_scene[path]
        scene["storyFurigana"] = seg["story"]
        for obj, obj_seg in zip(scene.get("objects", []), seg["objects"]):
            vocab = obj["vocab"]
            vocab["exampleFurigana"] = obj_seg["example"]
            vocab["examplesFurigana"] = obj_seg["examples"]

        path.write_text(json.dumps(scene, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        n = sum(len(s) for s in scene["storyFurigana"])
        print(f"{path.name}: {n} story segments")

    manifest.sort(key=lambda m: (
        PLACE_ORDER.index(m["id"]) if m["id"] in PLACE_ORDER else len(PLACE_ORDER),
        m["id"],
    ))
    (SCENES / "index.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"index.json: {len(manifest)} places")
    write_map_data(manifest, scene_paths)

    print(f"dictionary.json: {len(dictionary)} entries")


if __name__ == "__main__":
    main()
