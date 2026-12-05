"""Generate data/learning/readings.json from the hand-authored source articles.

Add or edit articles in ``data/learning/readings_source.json`` and re-run:

    apps/api/.venv/bin/python scripts/generate_readings.py

Furigana segments, full hiragana readings and a per-article lookup vocabulary
are precomputed with fugashi (MeCab), JMDict and the JMDict-derived dictionary
used by the explore pages. The browser never runs MeCab at runtime.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import fugashi  # noqa: E402

from generate_scene_furigana import (  # noqa: E402
    KANJI,
    build_dictionary as build_scene_dictionary,
    segment_text,
    to_hiragana,
)

SOURCE = ROOT / "data" / "learning" / "readings_source.json"
OUTPUT = ROOT / "data" / "learning" / "readings.json"
WORDS = ROOT / "data" / "raw" / "japanese-language-data" / "core" / "words.json"

JLPT_ORDER = {"N5": 0, "N4": 1, "N3": 2, "N2": 3, "N1": 4}
KATAKANA = re.compile(r"[\u30a1-\u30ff]")
SKIP = re.compile(r"^[\s、。，．！？!?「」『』（）()・：:；;―〜~]+$")

# Human-friendly replacements for JMDict part-of-speech codes.
POS_LABELS = {
    "n": "noun",
    "pn": "pronoun",
    "n-adv": "adverbial noun",
    "n-suf": "noun suffix",
    "n-pref": "noun prefix",
    "v1": "verb",
    "v5k": "verb",
    "v5s": "verb",
    "v5t": "verb",
    "v5n": "verb",
    "v5b": "verb",
    "v5m": "verb",
    "v5r": "verb",
    "v5g": "verb",
    "v5u": "verb",
    "vk": "verb",
    "vs": "verb",
    "vs-i": "verb",
    "vs-s": "verb",
    "vt": "transitive verb",
    "vi": "intransitive verb",
    "adj-i": "adjective",
    "adj-na": "adjective",
    "adj-no": "adjectival noun",
    "adv": "adverb",
    "conj": "conjunction",
    "prt": "particle",
    "exp": "expression",
    "num": "numeral",
    "pref": "prefix",
    "suf": "suffix",
    "int": "interjection",
    "aux": "auxiliary",
    "aux-v": "auxiliary verb",
    "aux-adj": "auxiliary adjective",
}

# Words MeCab leaves unanalysed, plus particles and polite endings. Filled in
# only when neither JMDict nor the sentence vocabulary has an entry.
EXTRA_WORDS: dict[str, tuple[str, str]] = {
    "は": ("particle", "topic marker"),
    "が": ("particle", "subject marker"),
    "を": ("particle", "object marker"),
    "に": ("particle", "to / at / in"),
    "で": ("particle", "at / by / with"),
    "と": ("particle", "and / with / that"),
    "の": ("particle", "of / nominalizer"),
    "も": ("particle", "also"),
    "へ": ("particle", "to (direction)"),
    "や": ("particle", "and (among others)"),
    "か": ("particle", "question marker"),
    "ね": ("particle", "tag question"),
    "よ": ("particle", "emphasis"),
    "な": ("particle", "don't / emphatic"),
    "から": ("particle", "from / because"),
    "まで": ("particle", "until / as far as"),
    "より": ("particle", "than / from"),
    "ので": ("conjunction", "because"),
    "のに": ("conjunction", "although"),
    "ながら": ("conjunction", "while"),
    "たり": ("particle", "and / such as"),
    "です": ("copula", "to be (polite)"),
    "ます": ("auxiliary verb", "polite verb ending"),
    "ました": ("auxiliary verb", "polite past tense"),
    "ません": ("auxiliary verb", "polite negative"),
    "ましょう": ("auxiliary verb", "let's"),
    "だった": ("copula", "was"),
    "れる": ("auxiliary verb", "passive / potential ending"),
    "られ": ("auxiliary verb", "passive / potential ending"),
    "六百": ("numeral", "six hundred"),
    "二百": ("numeral", "two hundred"),
    "三百": ("numeral", "three hundred"),
    "百五十": ("numeral", "one hundred fifty"),
    "四人": ("numeral", "four people"),
    "嵐山": ("noun", "Arashiyama (district in Kyoto)"),
    "金閣": ("noun", "Golden Pavilion (Kinkaku-ji)"),
    "省エネ": ("noun", "energy saving"),
    "セーフティ": ("noun", "safety"),
    "プログラミング": ("noun", "programming"),
    "とりどり": ("noun", "variety / assorted"),
    "化": ("suffix", "-ization / -ification"),
    "つ": ("particle", "and / and then"),
    "揺れ": ("noun", "shake / tremor"),
    "提灯": ("noun", "paper lantern"),
    "積み重なれ": ("verb", "pile up / accumulate"),
    "農作": ("noun", "farming / crop"),
    "農作物": ("noun", "farm produce / crops"),
    "置き換わり": ("noun", "replacement"),
    "仕組み作り": ("noun", "building a system"),
    "支え合う": ("verb", "support each other"),
    "短": ("adjective", "short"),
    "排外": ("noun", "exclusion of outsiders"),
    "リテラシー": ("noun", "literacy"),
    "選び取る": ("verb", "select / choose"),
    "SNS": ("noun", "social networking service"),
    "素養": ("noun", "literacy / knowledge base"),
    "形作る": ("verb", "shape / form"),
}


def load_jmdict() -> dict[str, dict[str, str]]:
    """All common JMDict words, keyed by every kanji and kana writing."""
    entries: dict[str, dict[str, str]] = {}
    data = json.loads(WORDS.read_text(encoding="utf-8"))
    for word in data.get("words", []):
        reading = ""
        for kana in word.get("kana", []):
            if kana.get("common"):
                reading = kana["text"]
                break
        if not reading and word.get("kana"):
            reading = word["kana"][0]["text"]

        senses = word.get("sense") or []
        gloss = ""
        pos: list[str] = []
        if senses:
            first = senses[0]
            texts = [g.get("text", "") for g in first.get("gloss", []) if g.get("text")]
            gloss = "; ".join(texts[:2])
            pos = [
                POS_LABELS.get(p, p)
                for p in first.get("partOfSpeech", [])
                if p not in {"vi", "vt"} or not pos
            ]
        jlpt = word.get("jlpt_waller") or ""

        writings: list[str] = []
        for kana in word.get("kana", []):
            applies = kana.get("appliesToKanji") or ["*"]
            if "*" in applies:
                writings.extend(k.get("text", "") for k in word.get("kanji", []))
            else:
                writings.extend(a for a in applies if a)
            # Kana-only lookups (e.g. これ, そして).
            writings.append(kana.get("text", ""))
        for kanji in word.get("kanji", []):
            writings.append(kanji.get("text", ""))

        for text in writings:
            if not text:
                continue
            entry = entries.setdefault(
                text, {"reading": "", "meaning": "", "jlpt": "", "pos": ""}
            )
            for field, value in (
                ("reading", to_hiragana(reading) if reading else ""),
                ("meaning", gloss),
                ("jlpt", jlpt),
                ("pos", ", ".join(dict.fromkeys(pos))),
            ):
                if value and not entry[field]:
                    entry[field] = value
    return entries


def build_dictionary() -> dict[str, dict[str, str]]:
    """JMDict as the base, with curated explore/sentence data filling gaps."""
    entries = load_jmdict()
    for term, entry in build_scene_dictionary().items():
        cur = entries.setdefault(
            term, {"reading": "", "meaning": "", "jlpt": "", "pos": ""}
        )
        for field, value in entry.items():
            if value and not cur.get(field):
                cur[field] = value
    return entries


def word_reading(word: fugashi.TaggedWord) -> str:
    """Hiragana for native words, katakana preserved for loanwords."""
    kana = getattr(word.feature, "kana", None) or ""
    if KATAKANA.search(word.surface) and not KANJI.search(word.surface):
        return kana
    return to_hiragana(kana)


def polish_segments(segments: list[dict], dictionary: dict) -> list[dict]:
    """Prefer dictionary readings (e.g. わたし over わたくし) in ruby text."""
    for segment in segments:
        ruby = segment.get("ruby", "")
        if not KANJI.search(ruby):
            continue
        known = dictionary.get(segment.get("key") or ruby) or dictionary.get(
            segment.get("base") or "", {}
        )
        if known and known.get("reading"):
            segment["rt"] = to_hiragana(known["reading"])
    return segments


def base_candidates(surface: str, lemma: str) -> list[str]:
    """Guess dictionary forms for MeCab's inflected surfaces."""
    candidates = [lemma]
    if surface.endswith("い"):
        candidates.append(surface[:-1] + "く")
    if surface.endswith("く"):
        candidates.append(surface[:-1] + "い")
    if surface.endswith("っ"):
        candidates += [surface[:-1] + suffix for suffix in ("つ", "る", "う", "く")]
    if surface.endswith("し"):
        candidates += [surface[:-1] + "する", surface[:-1] + "す"]
    if surface.endswith("かっ"):
        candidates.append(surface[:-2] + "い")
    if surface.endswith("けれ"):
        candidates.append(surface[:-2] + "い")
    if surface.endswith("おう"):
        candidates.append(surface[:-2] + "く")
    if surface.endswith("よう"):
        candidates.append(surface[:-2] + "う")
    if surface.endswith("え"):
        candidates.append(surface + "る")
    return [c for c in candidates if c]


def lookup_entry(
    surface: str, lemma: str, word: fugashi.TaggedWord, dictionary: dict
) -> dict[str, str]:
    result: dict[str, str] = {}
    for candidate in [surface, *base_candidates(surface, lemma)]:
        known = dictionary.get(candidate) or {}
        for field in ("reading", "meaning", "jlpt", "pos"):
            if known.get(field) and not result.get(field):
                result[field] = known[field]
        if result.get("meaning"):
            break
    if not result.get("meaning"):
        for candidate in [surface, lemma, *base_candidates(surface, lemma)]:
            reading, meaning = EXTRA_WORDS.get(candidate, ("", ""))
            if meaning:
                result.setdefault("meaning", meaning)
                result.setdefault("pos", reading)
                break
    if not result.get("reading"):
        result["reading"] = word_reading(word)
    return result


def vocabulary_for(
    texts: list[str],
    segments: list[list[dict]],
    dictionary: dict,
    tagger: fugashi.Tagger,
) -> list[dict[str, str]]:
    """Every word in the article, with reading, meaning, JLPT level and POS."""
    entries: dict[str, dict[str, str]] = {}

    for text in texts:
        for word in tagger(text):
            surface = word.surface
            if not surface or SKIP.match(surface):
                continue
            lemma = getattr(word.feature, "lemma", None) or surface
            entry = lookup_entry(surface, lemma, word, dictionary)
            entries[surface] = {
                "surface": surface,
                "reading": entry.get("reading", ""),
                "meaning": entry.get("meaning", ""),
                "jlpt": entry.get("jlpt", ""),
                "pos": entry.get("pos", ""),
            }

    # Merged multi-token words from the furigana pass must be lookupable too.
    for paragraph in segments:
        for segment in paragraph:
            key = segment.get("key") or segment.get("ruby", "")
            if not key or SKIP.match(key) or key in entries:
                continue
            known = dictionary.get(key, {})
            entries[key] = {
                "surface": key,
                "reading": segment.get("rt") or known.get("reading", ""),
                "meaning": known.get("meaning", ""),
                "jlpt": known.get("jlpt", ""),
                "pos": known.get("pos", ""),
            }

    return sorted(
        entries.values(),
        key=lambda e: (
            0 if e["meaning"] else 1,
            JLPT_ORDER.get(e["jlpt"], 9),
            -len(e["surface"]),
            e["surface"],
        ),
    )


def main() -> None:
    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    dictionary = build_dictionary()
    tagger = fugashi.Tagger()

    readings = []
    for article in source.get("readings", []):
        paragraphs: list[str] = article["paragraphs"]
        translations: list[str] = article.get("translations", [])
        japanese = "\n\n".join(paragraphs)
        all_segments = [
            polish_segments(segment_text(text, dictionary, tagger), dictionary)
            for text in paragraphs
        ]
        reading = {
            "id": article["id"],
            "level": article["level"],
            "title_ja": article["title_ja"],
            "title_en": article["title_en"],
            "japanese": japanese,
            "reading_hiragana": "\n\n".join(hiragana_for(p, tagger) for p in paragraphs),
            "english": "\n\n".join(translations),
            "paragraphs": [
                {
                    "ja": text,
                    "en": translations[i] if i < len(translations) else "",
                    "hiragana": hiragana_for(text, tagger),
                    "furigana": all_segments[i],
                }
                for i, text in enumerate(paragraphs)
            ],
            "vocabulary": vocabulary_for(paragraphs, all_segments, dictionary, tagger),
            "char_count": len(japanese.replace("\n", "")),
            "paragraph_count": len(paragraphs),
        }
        readings.append(reading)

    payload = {
        "metadata": {
            "count": len(readings),
            "description": "Japanese reading passages for reading practice, by JLPT level.",
            "generated_by": "scripts/generate_readings.py",
            "source": "data/learning/readings_source.json",
        },
        "readings": readings,
    }
    OUTPUT.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    for r in readings:
        words = r["vocabulary"]
        defined = sum(1 for w in words if w["meaning"])
        print(
            f"{r['id']} {r['title_ja']}: {r['paragraph_count']} paragraphs, "
            f"{r['char_count']} chars, {defined}/{len(words)} words defined"
        )
    print(f"Wrote {OUTPUT.relative_to(ROOT)} ({len(readings)} articles)")


def hiragana_for(text: str, tagger: fugashi.Tagger) -> str:
    return "".join(word_reading(w) or w.surface for w in tagger(text))


if __name__ == "__main__":
    main()
