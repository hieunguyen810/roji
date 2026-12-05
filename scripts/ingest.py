"""Ingest japanese-language-data into SQLite (personal-use)."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API_DIR = ROOT / "apps" / "api"
sys.path.insert(0, str(API_DIR))

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.models import (
    Base,
    Compound,
    Conjugation,
    CounterWord,
    Expression,
    Furigana,
    Grammar,
    Kanji,
    KanjiSentence,
    Kana,
    PitchAccent,
    Radical,
    Sentence,
    Word,
    WordRelation,
    WordSentence,
)

RAW = ROOT / "data" / "raw" / "japanese-language-data"
DB_PATH = API_DIR / "roji.db"
DATABASE_URL = f"sqlite:///{DB_PATH}"


def load(rel):
    with open(RAW / rel, encoding="utf-8") as f:
        return json.load(f)


def build_frequency_map():
    # Prefer wikipedia (MeCab-ish, reliable) then subtitles.
    freq = {}
    for src in ("enrichment/frequency-wikipedia.json", "enrichment/frequency-subtitles.json"):
        try:
            data = load(src)["entries"]
        except Exception:
            continue
        for e in data:
            key = (e.get("text"), e.get("reading"))
            if key not in freq and e.get("rank") is not None:
                freq[key] = e.get("rank")
    return freq


def ingest_kanji(session: Session):
    data = load("core/kanji.json")["kanji"]
    jlpt = {}
    for c in load("enrichment/jlpt-classifications.json")["classifications"]:
        if c.get("kind") == "kanji":
            jlpt[c["text"]] = c.get("level")
    count = 0
    for k in data:
        ch = k["character"]
        kanji = Kanji(
            character=ch,
            unicode=k.get("unicode"),
            stroke_count=k.get("stroke_count"),
            grade=k.get("grade"),
            jlpt=jlpt.get(ch) or k.get("jlpt_waller"),
            frequency=k.get("frequency"),
            radical_classical=(k.get("radical") or {}).get("classical"),
            radical_components=json.dumps(k.get("radical_components") or []),
            meanings_en=json.dumps((k.get("meanings") or {}).get("en", [])),
            readings_on=json.dumps(k.get("readings", {}).get("on", [])),
            readings_kun=json.dumps(k.get("readings", {}).get("kun", [])),
            nanori=json.dumps(k.get("nanori") or []),
        )
        session.add(kanji)
        count += 1
    session.commit()
    print(f"kanji: {count}")


def ingest_words(session: Session):
    data = load("core/words.json")["words"]
    jlpt = {}
    for c in load("enrichment/jlpt-classifications.json")["classifications"]:
        if c.get("kind") == "vocab":
            jlpt[c.get("text")] = c.get("level")
    freq_map = build_frequency_map()
    count = 0
    seen = set()
    for w in data:
        kanji_forms = w.get("kanji") or []
        kana_forms = w.get("kana") or []
        text = kanji_forms[0]["text"] if kanji_forms else (kana_forms[0]["text"] if kana_forms else "")
        reading = kana_forms[0]["text"] if kana_forms else ""
        if (text, reading) in seen:
            continue
        seen.add((text, reading))
        senses = w.get("sense") or []
        meanings = []
        pos = set()
        examples = []
        for s in senses:
            for p in s.get("partOfSpeech", []):
                pos.add(p)
            for g in s.get("gloss", []):
                if g.get("lang") == "eng":
                    meanings.append(g.get("text"))
            for e in s.get("examples", []):
                examples.append({"ja": e.get("japanese"), "en": e.get("english")})
        freq = freq_map.get((text, reading))
        word = Word(
            external_id=w.get("id"),
            text=text,
            reading=reading,
            jlpt=jlpt.get(text) or w.get("jlpt_waller"),
            frequency=freq,
            pos=json.dumps(sorted(pos)),
            meanings=json.dumps(meanings),
            examples=json.dumps(examples),
        )
        session.add(word)
        count += 1
    session.commit()
    print(f"words: {count}")


def ingest_kana(session: Session):
    data = load("core/kana.json")["kana"]
    count = 0
    for k in data:
        kana = Kana(
            character=k["character"],
            script=k["script"],
            romaji=k["romaji"],
            kana_type=k["type"],
            stroke_count=k.get("stroke_count"),
        )
        session.add(kana)
        count += 1
    session.commit()
    print(f"kana: {count}")


def ingest_radicals(session: Session):
    data = load("core/radicals.json")
    count = 0
    for r in data.get("radicals", []):
        rad = Radical(
            character=r["radical"],
            strokes=r.get("stroke_count"),
            classical_number=r.get("classical_number"),
            meaning=(r.get("meanings") or [None])[0] if r.get("meanings") else None,
        )
        session.add(rad)
        count += 1
    session.commit()
    print(f"radicals: {count}")


def ingest_sentences(session: Session):
    data = load("corpus/sentences.json")["sentences"]
    count = 0
    for s in data:
        sent = Sentence(
            source_id=s["id"],
            japanese=s["japanese"],
            english=s.get("english"),
        )
        session.add(sent)
        count += 1
    session.commit()
    print(f"sentences: {count}")


def ingest_grammar(session: Session):
    data = load("grammar/grammar.json")["grammar_points"]
    count = 0
    for g in data:
        gr = Grammar(
            pattern_id=g["id"],
            pattern=g["pattern"],
            level=g.get("level"),
            meaning_en=g.get("meaning_en"),
            examples=json.dumps(g.get("examples", [])),
            formation=g.get("formation"),
            formation_notes=json.dumps(g.get("formation_notes", [])),
            formality=g.get("formality"),
            related=json.dumps(g.get("related", [])),
        )
        session.add(gr)
        count += 1
    session.commit()
    print(f"grammar: {count}")


def ingest_pitch(session: Session):
    data = load("enrichment/pitch-accent.json")["entries"]
    count = 0
    for e in data:
        pa = PitchAccent(
            word=e["word"],
            reading=e["reading"],
            pitch_positions=json.dumps(e.get("pitch_positions", [])),
            mora_count=e.get("mora_count"),
        )
        session.add(pa)
        count += 1
    session.commit()
    print(f"pitch_accents: {count}")


def ingest_furigana(session: Session):
    data = load("enrichment/furigana.json")["entries"]
    count = 0
    seen = set()
    for e in data:
        if e["text"] in seen:
            continue
        seen.add(e["text"])
        f = Furigana(
            text=e["text"],
            reading=e["reading"],
            segments=json.dumps(e.get("segments", [])),
        )
        session.add(f)
        count += 1
    session.commit()
    print(f"furigana: {count}")


def ingest_compounds(session: Session):
    data = load("enrichment/jukugo-compounds.json")["compounds"]
    count = 0
    for c in data:
        comp = Compound(
            external_id=c.get("word_id"),
            text=c.get("text"),
            reading=c.get("reading"),
            meaning=c.get("meaning"),
            kanji_count=c.get("kanji_count"),
            kanji_sequence=json.dumps(c.get("kanji_sequence", [])),
            jlpt=c.get("jlpt_waller"),
        )
        session.add(comp)
        count += 1
    session.commit()
    print(f"compounds: {count}")


def ingest_word_relations(session: Session):
    data = load("cross-refs/word-relations.json")["relations"]
    count = 0
    for r in data:
        wr = WordRelation(
            source_id=r["source_id"],
            source_text=r["source_text"],
            target_id=r["target_id"],
            target_text=r["target_text"],
            relation=r["relation"],
        )
        session.add(wr)
        count += 1
    session.commit()
    print(f"word_relations: {count}")


def ingest_kanji_sentences(session: Session):
    data = load("cross-refs/kanji-to-sentences.json")["mapping"]
    count = 0
    for kanji, sids in data.items():
        for sid in sids:
            session.add(KanjiSentence(kanji=kanji, sentence_source_id=sid))
            count += 1
    session.commit()
    print(f"kanji_sentences: {count}")


def ingest_word_sentences(session: Session):
    data = load("cross-refs/word-to-sentences.json")["mapping"]
    count = 0
    for wid, sids in data.items():
        for sid in sids:
            session.add(WordSentence(word_external_id=wid, sentence_source_id=sid))
            count += 1
    session.commit()
    print(f"word_sentences: {count}")


def ingest_expressions(session: Session):
    data = load("grammar/expressions.json")["expressions"]
    count = 0
    for e in data:
        meanings = e.get("meanings") or []
        expr = Expression(
            external_id=e.get("id"),
            text=e.get("text"),
            reading=e.get("reading"),
            meanings=json.dumps(meanings),
            common=bool(e.get("common")),
            jlpt=e.get("jlpt_waller"),
        )
        session.add(expr)
        count += 1
    session.commit()
    print(f"expressions: {count}")


def ingest_counter_words(session: Session):
    data = load("enrichment/counter-words.json")["counter_words"]
    count = 0
    for c in data:
        cw = CounterWord(
            external_id=c.get("word_id"),
            text=c.get("text"),
            reading=c.get("reading"),
            meanings=json.dumps(c.get("meanings", [])),
            jlpt=c.get("jlpt_waller"),
        )
        session.add(cw)
        count += 1
    session.commit()
    print(f"counter_words: {count}")


def ingest_conjugations(session: Session):
    data = load("grammar/conjugations.json")["entries"]
    count = 0
    for c in data:
        conj = Conjugation(
            external_id=c.get("id"),
            dictionary_form=c.get("dictionary_form"),
            reading=c.get("reading"),
            word_class=c.get("class"),
            forms=json.dumps(c.get("forms", {})),
        )
        session.add(conj)
        count += 1
    session.commit()
    print(f"conjugations: {count}")


def main():
    if DB_PATH.exists():
        DB_PATH.unlink()
    engine = create_engine(DATABASE_URL, echo=False)
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        ingest_kanji(session)
        ingest_words(session)
        ingest_kana(session)
        ingest_radicals(session)
        ingest_sentences(session)
        ingest_grammar(session)
        ingest_pitch(session)
        ingest_furigana(session)
        ingest_compounds(session)
        ingest_word_relations(session)
        ingest_kanji_sentences(session)
        ingest_word_sentences(session)
        ingest_expressions(session)
        ingest_counter_words(session)
        ingest_conjugations(session)
    print(f"Done. DB at {DB_PATH}")


if __name__ == "__main__":
    main()
