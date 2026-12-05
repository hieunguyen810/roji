# Data Directory

Japanese datasets used by Roji. Most are downloaded by `scripts/ingest.py`.

## Sources & Licenses

| Data | Source | License |
|---|---|---|
| Kanji, words, pitch accent, stroke SVGs | [jkindrix/japanese-language-data](https://github.com/jkindrix/japanese-language-data) | CC BY-SA 4.0 |
| JLPT lists, grammar, examples | [OpenJLPT](https://github.com/evanclan/OpenJLPT) | CC BY-SA 4.0 |
| Furigana alignment | [JmdictFurigana](https://github.com/Doublevil/JmdictFurigana) | (check upstream) |
| Stroke order SVGs | [KanjiVG](https://kanjivg.tagaini.net/) | CC BY-SA 3.0 |
| Reading texts | NHK NEWS WEB EASY, Tadoku free books, Aozora Bunko | Mixed — see PLAN.md risks |

## Layout

- `raw/` — downloaded source files (gitignored)
- `processed/` — normalized JSON ready for DB load (gitignored)
- `stroke-order/` — KanjiVG SVGs (gitignored; downloaded by ingest)

## Notes

- Tadoku free books are CC BY-NC-ND 4.0 → free tier only, never paid.
- Aozora texts are pre-modern; best for N3+.
- All JLPT levels are community reconstructions.
