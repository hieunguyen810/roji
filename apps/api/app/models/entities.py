"""SQLAlchemy models for Roji (SQLite-first, portable to Postgres)."""

from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Kanji(Base):
    __tablename__ = "kanji"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    character: Mapped[str] = mapped_column(String(4), unique=True, index=True)
    unicode: Mapped[str | None] = mapped_column(String(8), nullable=True)
    stroke_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    grade: Mapped[int | None] = mapped_column(Integer, nullable=True)
    jlpt: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)
    frequency: Mapped[int | None] = mapped_column(Integer, nullable=True)
    radical_classical: Mapped[int | None] = mapped_column(Integer, nullable=True)
    radical_components: Mapped[str] = mapped_column(Text, default="[]")
    meanings_en: Mapped[str] = mapped_column(Text, default="[]")
    readings_on: Mapped[str] = mapped_column(Text, default="[]")
    readings_kun: Mapped[str] = mapped_column(Text, default="[]")
    nanori: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Word(Base):
    __tablename__ = "words"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    external_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    text: Mapped[str] = mapped_column(String(64), index=True)
    reading: Mapped[str] = mapped_column(String(128), index=True)
    jlpt: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)
    frequency: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    pos: Mapped[str] = mapped_column(Text, default="[]")
    meanings: Mapped[str] = mapped_column(Text, default="[]")
    examples: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    __table_args__ = (UniqueConstraint("text", "reading", name="uq_word_text_reading"),)


class Kana(Base):
    __tablename__ = "kana"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    character: Mapped[str] = mapped_column(String(4), unique=True, index=True)
    script: Mapped[str] = mapped_column(String(16))
    romaji: Mapped[str] = mapped_column(String(16))
    kana_type: Mapped[str] = mapped_column(String(32))
    stroke_count: Mapped[int | None] = mapped_column(Integer, nullable=True)


class Radical(Base):
    __tablename__ = "radicals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    character: Mapped[str] = mapped_column(String(4), unique=True, index=True)
    strokes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    classical_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    meaning: Mapped[str | None] = mapped_column(String(64), nullable=True)


class Sentence(Base):
    __tablename__ = "sentences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    japanese: Mapped[str] = mapped_column(Text)
    english: Mapped[str | None] = mapped_column(Text, nullable=True)


class Grammar(Base):
    __tablename__ = "grammar"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    pattern_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    pattern: Mapped[str] = mapped_column(Text)
    level: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)
    meaning_en: Mapped[str | None] = mapped_column(Text, nullable=True)
    examples: Mapped[str] = mapped_column(Text, default="[]")
    formation: Mapped[str | None] = mapped_column(Text, nullable=True)
    formation_notes: Mapped[str] = mapped_column(Text, default="[]")
    formality: Mapped[str | None] = mapped_column(String(32), nullable=True)
    related: Mapped[str] = mapped_column(Text, default="[]")


class PitchAccent(Base):
    __tablename__ = "pitch_accents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    word: Mapped[str] = mapped_column(String(64), index=True)
    reading: Mapped[str] = mapped_column(String(128), index=True)
    pitch_positions: Mapped[str] = mapped_column(Text, default="[]")
    mora_count: Mapped[int | None] = mapped_column(Integer, nullable=True)


class Furigana(Base):
    __tablename__ = "furigana"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    text: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    reading: Mapped[str] = mapped_column(String(256))
    segments: Mapped[str] = mapped_column(Text, default="[]")


class Compound(Base):
    __tablename__ = "compounds"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    external_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    text: Mapped[str] = mapped_column(String(64), index=True)
    reading: Mapped[str] = mapped_column(String(128), index=True)
    meaning: Mapped[str | None] = mapped_column(Text, nullable=True)
    kanji_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    kanji_sequence: Mapped[str] = mapped_column(Text, default="[]")
    jlpt: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)


class CompoundKanjiMap(Base):
    """Normalized index for fast kanji→compounds lookups."""
    __tablename__ = "compound_kanji_map"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kanji: Mapped[str] = mapped_column(String(4), index=True)
    compound_id: Mapped[int] = mapped_column(Integer, ForeignKey("compounds.id"), index=True)


class WordRelation(Base):
    __tablename__ = "word_relations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_id: Mapped[str] = mapped_column(String(32), index=True)
    source_text: Mapped[str] = mapped_column(String(64), index=True)
    target_id: Mapped[str] = mapped_column(String(32), index=True)
    target_text: Mapped[str] = mapped_column(String(64), index=True)
    relation: Mapped[str] = mapped_column(String(32), index=True)


class KanjiSentence(Base):
    __tablename__ = "kanji_sentences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kanji: Mapped[str] = mapped_column(String(4), index=True)
    sentence_source_id: Mapped[str] = mapped_column(String(64), index=True)


class WordSentence(Base):
    __tablename__ = "word_sentences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    word_external_id: Mapped[str] = mapped_column(String(32), index=True)
    sentence_source_id: Mapped[str] = mapped_column(String(64), index=True)


class Expression(Base):
    __tablename__ = "expressions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    external_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    text: Mapped[str] = mapped_column(String(128), index=True)
    reading: Mapped[str] = mapped_column(String(256), index=True)
    meanings: Mapped[str] = mapped_column(Text, default="[]")
    common: Mapped[bool] = mapped_column(Boolean, default=False)
    jlpt: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)


class CounterWord(Base):
    __tablename__ = "counter_words"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    external_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    text: Mapped[str] = mapped_column(String(32), index=True)
    reading: Mapped[str] = mapped_column(String(64), index=True)
    meanings: Mapped[str] = mapped_column(Text, default="[]")
    jlpt: Mapped[str | None] = mapped_column(String(4), nullable=True, index=True)


class Conjugation(Base):
    __tablename__ = "conjugations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    external_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    dictionary_form: Mapped[str] = mapped_column(String(64), index=True)
    reading: Mapped[str] = mapped_column(String(128), index=True)
    word_class: Mapped[str | None] = mapped_column(String(32), nullable=True)
    forms: Mapped[str] = mapped_column(Text, default="{}")
