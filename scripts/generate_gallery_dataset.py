"""Generate a gallery dataset from crawled Japan Search metadata.

Input:  data/explore/jpsearch_raw.json
Output: data/explore/gallery.json (+ by_category)
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "explore" / "jpsearch_raw.json"
OUT = ROOT / "data" / "explore" / "gallery.json"

sys.path.insert(0, str(ROOT / "apps" / "api"))
import fugashi
import jaconv
import pykakasi

tagger = fugashi.Tagger()
kakasi = pykakasi.kakasi()


def to_hira_token(tok):
    kana = getattr(tok.feature, "kana", None)
    if kana and kana != "*":
        return jaconv.kata2hira(kana)
    return jaconv.kata2hira(tok.surface)


def reading_hiragana(text):
    return "".join(to_hira_token(t) for t in tagger(text) if t.surface.strip() != "")


def romaji(text):
    return " ".join("".join(item["hepburn"] for item in kakasi.convert(tok.surface)) for tok in tagger(text) if tok.surface.strip() != "")


def clean_html(text):
    if not text:
        return text
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def build_tokens(text):
    toks = []
    for tok in tagger(text):
        surf = tok.surface
        if surf.strip() == "":
            continue
        reading = to_hira_token(tok)
        lemma = getattr(tok.feature, "lemma", surf) or surf
        pos = getattr(tok.feature, "pos1", "")
        toks.append({
            "surface": surf,
            "reading": reading,
            "romaji": "".join(item["hepburn"] for item in kakasi.convert(surf)),
            "pos": pos,
            "lemma": lemma,
            "is_kanji": any("\u4e00" <= c <= "\u9fff" for c in surf),
        })
    return toks


def kanji_in_text(text):
    seen = []
    for ch in text:
        if "\u4e00" <= ch <= "\u9fff" and ch not in seen:
            seen.append(ch)
    return [{"char": ch} for ch in seen]


def main():
    raw = json.load(open(RAW, encoding="utf-8"))
    items = raw["items"]

    # prefer items with a usable description
    by_cat = {"history": [], "geography": [], "literature": []}
    for it in items:
        desc = it.get("description")
        img = (it.get("thumbnailUrl") or it.get("contentsUrl") or [None])[0]
        if not img:
            continue
        if not desc or len(desc) < 30:
            continue
        by_cat.setdefault(it["category"], []).append(it)

    selected = []
    for cat in ("history", "geography", "literature"):
        # sort by description length desc, take 20
        cands = sorted(by_cat[cat], key=lambda x: len(x.get("description") or ""), reverse=True)
        selected.extend(cands[:20])

    gallery = []
    for it in selected:
        desc = clean_html(it["description"])
        text = desc
        entry = {
            "id": "JP-" + it["id"],
            "source_id": it["id"],
            "category": it["category"],
            "title_ja": clean_html(it["title"]),
            "title_yomi": it.get("titleYomi"),
            "contributor": it.get("contributor"),
            "temporal": it.get("temporal"),
            "location": it.get("location"),
            "description_ja": desc,
            "reading_hiragana": reading_hiragana(text),
            "romaji": romaji(text),
            "image_url": (it.get("thumbnailUrl") or it.get("contentsUrl") or [None])[0],
            "link_url": it.get("linkUrl"),
            "database": it.get("database"),
            "rights": it.get("rights"),
            "vocabulary": build_tokens(text),
            "kanji": kanji_in_text(text),
        }
        gallery.append(entry)

    meta = {
        "name": "Roji Japan Search Gallery",
        "description": "Cultural heritage items and descriptions crawled from Japan Search (jpsearch.go.jp), annotated for reading practice.",
        "categories": ["history", "geography", "literature"],
        "count": len(gallery),
        "counts_by_category": {c: sum(1 for g in gallery if g["category"] == c) for c in ("history", "geography", "literature")},
        "source": "Japan Search (jpsearch.go.jp) Web API",
        "license": "Metadata and content rights vary per item; check each item's rights/link. Used for personal study.",
        "generated_by": "scripts/generate_gallery_dataset.py",
    }
    payload = {"metadata": meta, "items": gallery}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    # by_category
    cat_dir = OUT.parent / "by_category"
    cat_dir.mkdir(exist_ok=True)
    for c in ("history", "geography", "literature"):
        subset = [g for g in gallery if g["category"] == c]
        with open(cat_dir / f"gallery_{c}.json", "w", encoding="utf-8") as f:
            json.dump({"metadata": {**meta, "category": c, "count": len(subset)}, "items": subset}, f, ensure_ascii=False, indent=2)

    print("wrote", len(gallery), "gallery items to", OUT)


if __name__ == "__main__":
    main()
