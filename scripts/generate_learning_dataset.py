"""Generate a learning-oriented sentence dataset from existing raw data.

Output: data/learning/sentences.json
Each sentence includes: level, japanese, reading (hiragana), romaji, english,
grammar point details, kanji breakdown, vocabulary/token breakdown.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "japanese-language-data"
OUT = ROOT / "data" / "learning" / "sentences.json"

import sys
sys.path.insert(0, str(ROOT / "apps" / "api"))
# use venv python when run; fugashi/pykakasi imported here
import fugashi
import jaconv
import pykakasi

def load(rel):
    with open(RAW / rel, encoding="utf-8") as f:
        return json.load(f)

# --- indexes ---
words_raw = load("core/words.json")["words"]
kanji_raw = load("core/kanji.json")["kanji"]
grammar_raw = load("grammar/grammar.json")["grammar_points"]

word_index = {}
for w in words_raw:
    kanji_forms = [k["text"] for k in w.get("kanji", [])]
    kana_forms = [k["text"] for k in w.get("kana", [])]
    sense = (w.get("sense") or [{}])[0]
    gloss = ""
    if sense.get("gloss"):
        gloss = sense["gloss"][0].get("text", "")
    pos = sense.get("partOfSpeech") or []
    info = {
        "id": w.get("id"),
        "term": (kanji_forms[0] if kanji_forms else (kana_forms[0] if kana_forms else "")),
        "reading": (kana_forms[0] if kana_forms else ""),
        "pos": pos,
        "gloss": gloss,
        "jlpt": w.get("jlpt_waller"),
        "kana_forms": kana_forms,
    }
    for form in kanji_forms + kana_forms:
        if form:
            word_index.setdefault(form, []).append(info)

kanji_index = {}
for k in kanji_raw:
    ch = k["character"]
    kanji_index[ch] = {
        "char": ch,
        "stroke_count": k.get("stroke_count"),
        "grade": k.get("grade"),
        "jlpt": k.get("jlpt_waller"),
        "meanings_en": k.get("meanings", {}).get("en", []),
        "readings_on": k.get("readings", {}).get("on", []),
        "readings_kun": k.get("readings", {}).get("kun", []),
        "han_viet": k.get("readings_cjk", {}).get("vietnamese", []),
        "radical_components": k.get("radical_components", []),
    }

tagger = fugashi.Tagger()
kakasi = pykakasi.kakasi()

def to_hira_token(tok):
    kana = getattr(tok.feature, "kana", None)
    if kana and kana != "*":
        return jaconv.kata2hira(kana)
    # fallback pykakasi
    return jaconv.kata2hira(tok.surface)

JLPT_RANK = {"N5": 1, "N4": 2, "N3": 3, "N2": 4, "N1": 5}

def lookup_word(surface, lemma, reading_hira=None):
    cands = []
    for key in (surface, lemma):
        if key and key in word_index:
            cands.extend(word_index[key])
    if not cands:
        return None
    # prefer candidate whose kana form matches token reading
    if reading_hira:
        reading_kata = jaconv.hira2kata(reading_hira)
        for info in cands:
            for kf in info.get("kana_forms", []):
                if kf == reading_kata or jaconv.kata2hira(kf) == reading_hira:
                    return info
    return cands[0]

def token_romaji(surface):
    return "".join(item["hepburn"] for item in kakasi.convert(surface))

def build_tokens(japanese):
    toks = []
    for tok in tagger(japanese):
        surf = tok.surface
        if surf.strip() == "" :
            continue
        reading = to_hira_token(tok)
        lemma = getattr(tok.feature, "lemma", surf) or surf
        pos = getattr(tok.feature, "pos1", "")
        winfo = lookup_word(surf, lemma, reading)
        token_obj = {
            "surface": surf,
            "reading": reading,
            "romaji": token_romaji(surf),
            "pos": pos,
            "lemma": lemma,
            "is_kanji": any("\u4e00" <= c <= "\u9fff" for c in surf),
        }
        if winfo:
            token_obj["dictionary"] = {
                "id": winfo["id"],
                "term": winfo["term"],
                "reading": winfo["reading"],
                "pos": winfo["pos"],
                "meaning_en": winfo["gloss"],
                "jlpt": winfo["jlpt"],
            }
        toks.append(token_obj)
    return toks

def kanji_in_sentence(japanese):
    seen = []
    for ch in japanese:
        if "\u4e00" <= ch <= "\u9fff" and ch not in seen:
            seen.append(ch)
    out = []
    for ch in seen:
        info = kanji_index.get(ch)
        if info:
            out.append(info)
        else:
            out.append({"char": ch})
    return out

def reading_hiragana(japanese):
    return "".join(to_hira_token(t) for t in tagger(japanese) if t.surface.strip() != "")

def romaji(japanese):
    return "".join(item["hepburn"] for item in kakasi.convert(japanese))

# --- build ---
sentences = []
counter = 1
seen_jp = set()
for gp in grammar_raw:
    level = gp.get("level")
    gid = gp.get("id")
    pattern = gp.get("pattern")
    meaning_en = gp.get("meaning_en")
    meaning_detailed = gp.get("meaning_detailed")
    formation = gp.get("formation")
    formation_notes = gp.get("formation_notes", [])
    formality = gp.get("formality")
    related = gp.get("related", [])
    for ex in gp.get("examples", []):
        jp = ex.get("japanese", "").strip()
        en = ex.get("english", "").strip()
        if not jp:
            continue
        if jp in seen_jp:
            continue
        seen_jp.add(jp)
        sid = f"LS-{level}-{counter:05d}"
        counter += 1
        toks = build_tokens(jp)
        # computed level from kanji + vocab
        ranks = []
        for k in kanji_in_sentence(jp):
            if k.get("jlpt") in JLPT_RANK:
                ranks.append(JLPT_RANK[k["jlpt"]])
        for t in toks:
            jlpt = (t.get("dictionary") or {}).get("jlpt")
            if jlpt in JLPT_RANK:
                ranks.append(JLPT_RANK[jlpt])
        computed_rank = max(ranks) if ranks else JLPT_RANK.get(level, 3)
        computed_level = {v: k for k, v in JLPT_RANK.items()}[computed_rank]
        entry = {
            "id": sid,
            "source_grammar_id": gid,
            "level": level,
            "computed_level": computed_level,
            "japanese": jp,
            "reading_hiragana": reading_hiragana(jp),
            "romaji": " ".join(t["romaji"] for t in toks),
            "romaji_compact": romaji(jp),
            "english": en,
            "grammar": {
                "pattern": pattern,
                "meaning_en": meaning_en,
                "meaning_detailed": meaning_detailed,
                "formation": formation,
                "formation_notes": formation_notes,
                "formality": formality,
                "related_patterns": related,
            },
            "kanji": kanji_in_sentence(jp),
            "vocabulary": toks,
        }
        sentences.append(entry)

# metadata
meta = {
    "name": "Roji Learning Sentences",
    "description": "Japanese sentences (primarily grammar-point examples) annotated with reading, romaji, translation, grammar usage, kanji breakdown, and vocabulary/token breakdown.",
    "levels": ["N5", "N4", "N3", "N2", "N1"],
    "count": len(sentences),
    "sources": [
        "jkindrix/japanese-language-data (grammar, kanji, words)",
        "grammar examples original (review_status draft)",
    ],
    "license": "Grammar facts non-copyrightable; kanji/words CC BY-SA 4.0 (jkindrix).",
    "generated_by": "scripts/generate_learning_dataset.py",
}

OUT.parent.mkdir(parents=True, exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    json.dump({"metadata": meta, "sentences": sentences}, f, ensure_ascii=False, indent=2)

# per-level files
by_level = OUT.parent / "by_level"
by_level.mkdir(exist_ok=True)
for lvl in ["N5","N4","N3","N2","N1"]:
    subset = [s for s in sentences if s["level"] == lvl]
    with open(by_level / f"{lvl}.json", "w", encoding="utf-8") as f:
        json.dump({"metadata": {**meta, "level": lvl, "count": len(subset)}, "sentences": subset}, f, ensure_ascii=False, indent=2)

# README
readme = OUT.parent / "README.md"
readme.write_text("""# Learning Dataset

Japanese sentences for learning, with full annotations.

## Files
- `sentences.json` — all levels combined (N5..N1).
- `by_level/N5.json` ... `by_level/N1.json` — per JLPT level.

## Schema (per sentence)
- `id`: unique id
- `level`: JLPT level (N5..N1)
- `japanese`: original sentence
- `reading_hiragana`: full hiragana reading
- `romaji`: Hepburn romaji
- `english`: English translation
- `grammar`: grammar point used (pattern, meaning, formation, notes, formality, related)
- `kanji`: list of kanji chars with meanings, readings, stroke count, JLPT
- `vocabulary`: token/morpheme breakdown with POS, reading, dictionary meaning, JLPT

## Sources
- Grammar points & examples: jkindrix/japanese-language-data (grammar.json)
- Kanji/word dictionaries: jkindrix/japanese-language-data
- Reading/romaji generated with fugashi + pykakasi

## Notes
- JLPT levels are community reconstructions (Waller lists), approximate.
- Grammar examples are draft review status upstream.
""", encoding="utf-8")

print("wrote", len(sentences), "sentences to", OUT)
print("per-level files in", by_level)
