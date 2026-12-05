"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import ListenButton from "@/components/ListenButton";
import RubyText, { type LookupDictionary } from "@/components/RubyText";
import type { Reading, ReadingParagraph } from "@/lib/reading";
import { useSavedWords } from "@/lib/useSavedWords";

function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ja-JP";
  utterance.rate = 0.9;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

export default function ReadingArticle({ reading }: { reading: Reading }) {
  const [showFurigana, setShowFurigana] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const [showHiragana, setShowHiragana] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const { saved, isSaved, toggle, remove, clear } = useSavedWords();

  const dictionary = useMemo<LookupDictionary>(() => {
    const entries: LookupDictionary = {};
    for (const word of reading.vocabulary ?? []) {
      const { surface, reading: wordReading, meaning, jlpt, pos } = word;
      if (!surface) continue;
      entries[surface] = {
        reading: wordReading,
        meaning: meaning,
        jlpt: jlpt,
        pos: pos,
      };
    }
    return entries;
  }, [reading.vocabulary]);

  const paragraphs: ReadingParagraph[] =
    reading.paragraphs?.length
      ? reading.paragraphs
      : [
          {
            ja: reading.japanese,
            en: reading.english,
            hiragana: reading.reading_hiragana,
          },
        ];

  const length = reading.char_count || reading.japanese.replace(/\n/g, "").length;
  const minutes = reading.est_minutes || Math.max(1, Math.round(length / 400));

  return (
    <div className="card p-5 md:p-8">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {reading.level && (
          <span className={`badge badge-${reading.level.toLowerCase()}`}>{reading.level}</span>
        )}
        <span className="text-xs text-subtle">{reading.id}</span>
        <span className="text-xs text-subtle">·</span>
        <span className="text-xs text-subtle">{length} characters</span>
        <span className="text-xs text-subtle">·</span>
        <span className="text-xs text-subtle">
          {reading.paragraph_count || paragraphs.length} paragraphs
        </span>
        <span className="text-xs text-subtle">·</span>
        <span className="text-xs text-subtle">~{minutes} min</span>
      </div>
      <h1 className="mb-1 font-serif text-2xl font-bold md:text-3xl">{reading.title_ja}</h1>
      <p className="mb-5 text-sm text-muted">{reading.title_en}</p>

      {/* Reader controls */}
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-[rgb(var(--color-bg-subtle))] p-2">
        <button
          type="button"
          onClick={() => setShowFurigana((v) => !v)}
          aria-pressed={showFurigana}
          className={`btn btn-sm rounded-full ${showFurigana ? "btn-primary" : "btn-ghost"}`}
          title="Show or hide furigana above kanji"
        >
          あ Furigana {showFurigana ? "on" : "off"}
        </button>
        <button
          type="button"
          onClick={() => setShowTranslation((v) => !v)}
          aria-pressed={showTranslation}
          className={`btn btn-sm rounded-full ${showTranslation ? "btn-primary" : "btn-ghost"}`}
        >
          EN Translation {showTranslation ? "on" : "off"}
        </button>
        <button
          type="button"
          onClick={() => setShowHiragana((v) => !v)}
          aria-pressed={showHiragana}
          className={`btn btn-sm rounded-full ${showHiragana ? "btn-primary" : "btn-ghost"}`}
        >
          文 Hiragana {showHiragana ? "on" : "off"}
        </button>
        <ListenButton text={reading.japanese} ariaLabel="Listen to full article" />
        <button
          type="button"
          onClick={() => setShowSaved((v) => !v)}
          aria-expanded={showSaved}
          className="btn btn-ghost btn-sm ml-auto rounded-full"
        >
          ★ My words ({saved.length})
        </button>
      </div>

      <p className="mb-6 text-xs text-subtle">
        Tap any word to see its reading and meaning. Tap ☆ to save it to your word list.
      </p>

      {/* Saved words panel */}
      {showSaved && (
        <section className="mb-8 rounded-xl border border-[rgb(var(--color-border))] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">My saved words</h2>
            {saved.length > 0 && (
              <button type="button" onClick={clear} className="btn btn-ghost btn-sm">
                Clear all
              </button>
            )}
          </div>
          {saved.length === 0 ? (
            <p className="text-sm text-muted">
              No words saved yet. Tap a word in the passage, then press ☆ Save.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {saved.map((word) => (
                <li
                  key={word.word}
                  className="flex items-start gap-2 rounded-lg bg-[rgb(var(--color-bg-subtle))] p-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/words?q=${encodeURIComponent(word.word)}`}
                        className="font-serif text-sm font-bold hover:text-[rgb(var(--color-brand))]"
                      >
                        {word.word}
                      </Link>
                      {word.jlpt && (
                        <span className={`badge badge-${word.jlpt.toLowerCase()}`}>
                          {word.jlpt}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      <span className="font-serif">{word.reading || "—"}</span>
                      {word.meaning ? ` · ${word.meaning}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(word.word)}
                    aria-label={`Remove ${word.word}`}
                    className="btn btn-ghost btn-sm px-2"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Article body */}
      <article className="space-y-8">
        {paragraphs.map((paragraph, i) => (
          <section key={i}>
            <div className="mb-1 flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-subtle">
                Paragraph {i + 1}
              </span>
              <button
                type="button"
                onClick={() => speak(paragraph.ja)}
                aria-label={`Listen to paragraph ${i + 1}`}
                className="text-xs text-subtle transition hover:text-[rgb(var(--color-brand))]"
              >
                🔊
              </button>
            </div>
            <div className="font-serif text-lg leading-loose md:text-xl">
              <RubyText
                text={paragraph.ja}
                segments={paragraph.furigana}
                dictionary={dictionary}
                showFurigana={showFurigana}
                onSpeak={speak}
                onSave={(entry) => toggle({ ...entry, source: reading.id })}
                isSaved={isSaved}
              />
            </div>
            {showHiragana && paragraph.hiragana && (
              <div className="mt-2 rounded-lg bg-[rgb(var(--color-bg-subtle))] p-3 font-serif text-sm leading-loose text-muted">
                {paragraph.hiragana}
              </div>
            )}
            {showTranslation && paragraph.en && (
              <div className="mt-3 border-l-2 border-[rgb(var(--color-brand-light))] pl-3 text-sm leading-relaxed text-muted">
                {paragraph.en}
              </div>
            )}
          </section>
        ))}
      </article>
    </div>
  );
}
