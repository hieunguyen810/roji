"""Generate an enriched explore-topics dataset (history / geography / literature).

Input:  data/explore/topics_seed.json  (raw passages + metadata)
Output: data/explore/topics.json       (enriched with reading, romaji, kanji, vocab)
        data/explore/by_category/*.json
        data/explore/by_level/*.json
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "japanese-language-data"
SEED = ROOT / "data" / "explore" / "topics_seed.json"
OUT = ROOT / "data" / "explore" / "topics.json"

sys.path.insert(0, str(ROOT / "apps" / "api"))
import fugashi
import jaconv
import pykakasi

# --- indexes ---
kanji_raw = json.load(open(RAW / "core" / "kanji.json", encoding="utf-8"))["kanji"]
words_raw = json.load(open(RAW / "core" / "words.json", encoding="utf-8"))["words"]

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
    }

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

tagger = fugashi.Tagger()
kakasi = pykakasi.kakasi()


def to_hira_token(tok):
    kana = getattr(tok.feature, "kana", None)
    if kana and kana != "*":
        return jaconv.kata2hira(kana)
    return jaconv.kata2hira(tok.surface)


def lookup_word(surface, lemma, reading_hira=None):
    cands = []
    for key in (surface, lemma):
        if key and key in word_index:
            cands.extend(word_index[key])
    if not cands:
        return None
    if reading_hira:
        for info in cands:
            for kf in info.get("kana_forms", []):
                if kf == jaconv.hira2kata(reading_hira) or jaconv.kata2hira(kf) == reading_hira:
                    return info
    return cands[0]


def token_romaji(surface):
    return "".join(item["hepburn"] for item in kakasi.convert(surface))


def build_tokens(japanese):
    toks = []
    for tok in tagger(japanese):
        surf = tok.surface
        if surf.strip() == "":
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


def kanji_in_text(japanese):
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
    return " ".join(t["romaji"] for t in build_tokens(japanese))


def main():
    seed = json.load(open(SEED, encoding="utf-8"))
    topics = []
    for t in seed["topics"]:
        jp = t["japanese"]
        toks = build_tokens(jp)
        entry = dict(t)
        entry["reading_hiragana"] = reading_hiragana(jp)
        entry["romaji"] = romaji(jp)
        entry["kanji"] = kanji_in_text(jp)
        entry["vocabulary"] = toks
        topics.append(entry)

    meta = {
        "name": "Roji Explore Topics",
        "description": "Japanese reading passages on history, geography, and literature, annotated with reading, romaji, translation, key terms, kanji, and vocabulary.",
        "categories": seed["metadata"]["categories"],
        "levels": seed["metadata"]["levels"],
        "count": len(topics),
        "counts_by_category": {c: sum(1 for t in topics if t["category"] == c) for c in seed["metadata"]["categories"]},
        "counts_by_level": {l: sum(1 for t in topics if t["level"] == l) for l in seed["metadata"]["levels"]},
        "sources": ["Original passages written for Roji; kanji/word dictionaries from jkindrix/japanese-language-data"],
        "license": "Passages: project content. Kanji/words CC BY-SA 4.0 (jkindrix).",
        "generated_by": "scripts/generate_explore_dataset.py",
    }
    payload = {"metadata": meta, "topics": topics}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    # by_category
    cat_dir = OUT.parent / "by_category"
    cat_dir.mkdir(exist_ok=True)
    for c in seed["metadata"]["categories"]:
        subset = [t for t in topics if t["category"] == c]
        with open(cat_dir / f"{c}.json", "w", encoding="utf-8") as f:
            json.dump({"metadata": {**meta, "category": c, "count": len(subset)}, "topics": subset}, f, ensure_ascii=False, indent=2)

    # by_level
    lvl_dir = OUT.parent / "by_level"
    lvl_dir.mkdir(exist_ok=True)
    for l in seed["metadata"]["levels"]:
        subset = [t for t in topics if t["level"] == l]
        with open(lvl_dir / f"{l}.json", "w", encoding="utf-8") as f:
            json.dump({"metadata": {**meta, "level": l, "count": len(subset)}, "topics": subset}, f, ensure_ascii=False, indent=2)

    # README
    readme = OUT.parent / "README.md"
    readme.write_text(
        "# Explore Topics Dataset\n\n"
        "Japanese reading passages on history, geography, and literature.\n\n"
        "## Files\n"
        "- `topics.json` — all topics combined.\n"
        "- `by_category/history.json`, `geography.json`, `literature.json`\n"
        "- `by_level/N3.json`, `N2.json`, `N1.json`\n"
        "- `topics_seed.json` — raw seed input.\n\n"
        "## Schema (per topic)\n"
        "- `id`: unique id (EX-<CAT>-#####)\n"
        "- `category`: history | geography | literature\n"
        "- `subcategory`: period | event | overview | region | city | etc.\n"
        "- `level`: JLPT level (N3..N1)\n"
        "- `title_ja`, `title_en`\n"
        "- `japanese`: original passage\n"
        "- `reading_hiragana`: full hiragana reading\n"
        "- `romaji`: space-separated romaji\n"
        "- `english`: English translation\n"
        "- `key_terms`: list of {term, reading, meaning}\n"
        "- `kanji`: kanji breakdown\n"
        "- `vocabulary`: token/morpheme breakdown\n"
        "- `notes`: editorial notes\n\n"
        "## Sources\n"
        "- Passages: original content written for Roji.\n"
        "- Kanji/word dictionaries: jkindrix/japanese-language-data (CC BY-SA 4.0).\n\n"
        "## Notes\n"
        "- JLPT levels are approximate.\n"
        "- Generated by scripts/generate_explore_dataset.py.\n",
        encoding="utf-8",
    )

    print("wrote", len(topics), "topics to", OUT)
    print("by_category:", cat_dir)
    print("by_level:", lvl_dir)


if __name__ == "__main__":
    main()
