"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import RubyText, { type LookupDictionary } from "@/components/RubyText";
import { speakJapanese } from "@/lib/speech";
import type { SavedWord } from "@/lib/useSavedWords";
import type { FuriganaSegment } from "@roji/shared-types";

export type GalleryVocabToken = {
  surface: string;
  reading?: string;
  romaji?: string;
  pos?: string;
  lemma?: string;
  is_kanji?: boolean;
};

export type GalleryItem = {
  id: string;
  category: string;
  title_ja: string;
  title_yomi?: string | null;
  contributor?: string[] | null;
  temporal?: string[] | null;
  location?: string[] | null;
  description_ja: string;
  reading_hiragana?: string;
  romaji?: string;
  image_url?: string | null;
  link_url?: string | null;
  database?: string;
  rights?: string;
  era?: string;
  geo?: { prefectureIds?: number[]; regionIds?: string[]; layers?: string[] };
  vocabulary?: GalleryVocabToken[];
  kanji?: { char: string }[];
};

type Props = {
  item: GalleryItem | null;
  detailLoading: boolean;
  dictionary: LookupDictionary;
  isSaved: (word: string) => boolean;
  onSave: (entry: Omit<SavedWord, "savedAt">) => void;
  onClose: () => void;
};

const RIGHTS_LABELS: Record<string, string> = {
  ccby: "CC BY",
  cc0: "CC0",
  pdm: "Public domain",
  incr: "In copyright",
  nocr_other: "No copyright (other)",
  others: "Other terms",
};

/** Drop placeholder contributors ("-") produced by the upstream crawl. */
export function cleanContributors(contributor?: string[] | null): string[] {
  return (contributor ?? []).map((c) => c.trim()).filter((c) => c && c !== "-");
}

/**
 * Build RubyText segments from the per-token vocabulary shipped with the
 * full gallery record. Tokens concatenate to the description modulo
 * whitespace, so only use them when that invariant holds.
 */
function buildSegments(item: GalleryItem): FuriganaSegment[] | undefined {
  const vocab = item.vocabulary;
  if (!vocab || vocab.length === 0) return undefined;
  const joined = vocab.map((t) => t.surface ?? "").join("");
  const squashed = (s: string) => s.replace(/\s+/g, "");
  if (squashed(joined) !== squashed(item.description_ja)) return undefined;
  return vocab
    .filter((t) => t.surface)
    .map((t) => ({
      ruby: t.surface,
      ...(t.reading && t.reading !== t.surface ? { rt: t.reading } : {}),
      key: t.surface,
      base: t.lemma,
    }));
}

export default function GalleryDetail({
  item,
  detailLoading,
  dictionary,
  isSaved,
  onSave,
  onClose,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [showFurigana, setShowFurigana] = useState(true);
  const [showHiragana, setShowHiragana] = useState(false);
  const [imageBroken, setImageBroken] = useState(false);

  useEffect(() => {
    setImageBroken(false);
  }, [item?.id]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && !dialog.open) {
      dialog.showModal();
    } else if (!item && dialog.open) {
      dialog.close();
    }
  }, [item]);

  const segments = useMemo(() => (item ? buildSegments(item) : undefined), [item]);

  const mergedDictionary = useMemo<LookupDictionary>(() => {
    const merged: LookupDictionary = { ...dictionary };
    for (const t of item?.vocabulary ?? []) {
      if (!t.surface) continue;
      merged[t.surface] = {
        ...merged[t.surface],
        ...(t.reading ? { reading: t.reading } : {}),
        ...(t.pos ? { pos: t.pos } : {}),
      };
    }
    return merged;
  }, [dictionary, item]);

  const kanjiChars = useMemo(() => {
    const seen = new Set<string>();
    for (const k of item?.kanji ?? []) {
      if (k.char) seen.add(k.char);
    }
    return [...seen];
  }, [item]);

  const contributors = cleanContributors(item?.contributor);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="gallery-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="w-[min(94vw,56rem)] max-h-[90vh] overflow-y-auto rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-0 text-[rgb(var(--color-fg))] shadow-xl backdrop:bg-black/60"
    >
      {item && (
        <div className="relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            ✕
          </button>

          {item.image_url && !imageBroken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.image_url}
              alt={item.title_ja}
              onError={() => setImageBroken(true)}
              className="max-h-[48vh] w-full bg-[rgb(var(--color-bg-subtle))] object-contain"
            />
          ) : (
            <div className="flex h-32 items-center justify-center bg-[rgb(var(--color-bg-subtle))]">
              <span aria-hidden="true" className="text-4xl">🖼️</span>
            </div>
          )}

          <div className="space-y-4 p-5 sm:p-6">
            <div>
              <h3 id="gallery-detail-title" className="font-serif text-xl font-bold leading-snug sm:text-2xl">
                {item.title_ja}
              </h3>
              {item.title_yomi && (
                <p className="mt-1 font-serif text-sm text-[rgb(var(--color-fg-muted))]">{item.title_yomi}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full bg-[rgb(var(--color-bg-subtle))] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[rgb(var(--color-fg-muted))]">
                  {item.category}
                </span>
                {item.era && (
                  <span className="rounded-full bg-[rgb(var(--color-bg-subtle))] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[rgb(var(--color-fg-muted))]">
                    {item.era}
                  </span>
                )}
                {item.location?.filter(Boolean).map((loc) => (
                  <span
                    key={loc}
                    className="rounded-full bg-[rgb(var(--color-brand-light))] px-2.5 py-0.5 text-[11px] font-semibold text-[rgb(var(--color-brand))]"
                  >
                    📍 {loc}
                  </span>
                ))}
              </div>
              {contributors.length > 0 && (
                <p className="mt-2 text-xs text-[rgb(var(--color-fg-muted))]">
                  {contributors.join("、")}
                </p>
              )}
              {item.temporal && item.temporal.length > 0 && (
                <p className="text-xs text-[rgb(var(--color-fg-subtle))]">
                  {item.temporal.join(" / ")}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFurigana((v) => !v)}
                aria-pressed={showFurigana}
                className="btn btn-ghost btn-sm rounded-full"
                style={
                  showFurigana
                    ? { backgroundColor: "rgb(var(--color-brand))", color: "#fff" }
                    : undefined
                }
              >
                <span className="font-serif">あ</span> Furigana {showFurigana ? "on" : "off"}
              </button>
              <button
                type="button"
                onClick={() => setShowHiragana((v) => !v)}
                aria-pressed={showHiragana}
                className="btn btn-ghost btn-sm rounded-full"
                style={
                  showHiragana
                    ? { backgroundColor: "rgb(var(--color-brand))", color: "#fff" }
                    : undefined
                }
              >
                <span className="font-serif">文</span> Hiragana
              </button>
              <button
                type="button"
                onClick={() => speakJapanese(item.title_ja)}
                className="btn btn-ghost btn-sm rounded-full"
                aria-label="Listen to title"
              >
                🔊 Title
              </button>
              <button
                type="button"
                onClick={() => speakJapanese(item.description_ja)}
                className="btn btn-ghost btn-sm rounded-full"
                aria-label="Listen to description"
              >
                🔊 Description
              </button>
              {detailLoading && (
                <span className="text-xs text-[rgb(var(--color-fg-muted))]">Loading details…</span>
              )}
            </div>

            <div>
              <p className="font-serif text-base leading-loose sm:text-lg">
                <RubyText
                  text={item.description_ja}
                  segments={segments}
                  dictionary={mergedDictionary}
                  showFurigana={showFurigana}
                  onSpeak={speakJapanese}
                  onSave={(entry) => onSave({ ...entry, source: item.id })}
                  isSaved={isSaved}
                />
              </p>
              <p className="mt-2 text-[11px] text-[rgb(var(--color-fg-subtle))]">
                Tap any word to see its reading and meaning. Tap ☆ to save it to your word list.
              </p>
            </div>

            {showHiragana && item.reading_hiragana && (
              <p className="rounded-xl bg-[rgb(var(--color-bg-subtle))] p-4 font-serif text-sm leading-loose text-[rgb(var(--color-fg-muted))]">
                {item.reading_hiragana}
              </p>
            )}

            {kanjiChars.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                  Kanji in this text
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {kanjiChars.slice(0, 80).map((ch) => (
                    <Link
                      key={ch}
                      href={`/kanji/${encodeURIComponent(ch)}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] font-serif text-sm font-bold transition hover:border-[rgb(var(--color-brand))] hover:text-[rgb(var(--color-brand))]"
                    >
                      {ch}
                    </Link>
                  ))}
                  {kanjiChars.length > 80 && (
                    <span className="self-center text-[11px] text-[rgb(var(--color-fg-subtle))]">
                      +{kanjiChars.length - 80} more
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-[rgb(var(--color-border))] pt-4 text-xs text-[rgb(var(--color-fg-muted))]">
              {item.database && <span>Source database: {item.database}</span>}
              {item.rights && (
                <span>· Rights: {RIGHTS_LABELS[item.rights] ?? item.rights}</span>
              )}
              {item.link_url && (
                <a
                  href={item.link_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm ml-auto rounded-full"
                >
                  View source ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
