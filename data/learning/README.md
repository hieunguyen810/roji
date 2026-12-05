# Learning Dataset

Japanese sentences for learning, with full annotations.

## Files
- `sentences.json` — all levels combined (N5..N1).
- `by_level/N5.json` ... `by_level/N1.json` — per JLPT level.
- `readings_source.json` — hand-authored articles (id, level, title, paragraphs, translations).
- `readings.json` — generated articles with furigana and lookup vocabulary.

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

## Reading articles

Edit `readings_source.json` (each article has 3 paragraphs and matching
translations), then regenerate the API payload:

```bash
apps/api/.venv/bin/python scripts/generate_readings.py
```

Restart the API after regenerating (`_load_readings` is cached in-process).

Lookup data is drawn from `data/raw/japanese-language-data/core/words.json`
(JMDict, ~23k common words) plus the sentence/explore vocabulary and a small
glossary for particles, numerals and inflected forms. This gives every word in
an article a reading and definition.

`readings.json` adds generated fields on top of the source: `japanese`,
`reading_hiragana`, `english`, `paragraphs` (each with `ja`, `en`, `hiragana`,
`furigana` segments), `vocabulary` (surface → reading/meaning/JLPT/POS),
`char_count` and `paragraph_count`. The reader uses these to show furigana and
let learners tap any word for its meaning.

## Sources
- Grammar points & examples: jkindrix/japanese-language-data (grammar.json)
- Kanji/word dictionaries: jkindrix/japanese-language-data
- Reading/romaji generated with fugashi + pykakasi

## Notes
- JLPT levels are community reconstructions (Waller lists), approximate.
- Grammar examples are draft review status upstream.
