"use client";

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import type { FuriganaSegment, LookupDictionary, LookupEntry } from "@roji/shared-types";

// Kept as re-exports so existing consumers can keep importing from this file.
export type { FuriganaSegment, LookupDictionary, LookupEntry };

type Props = {
  text?: string;
  segments?: FuriganaSegment[];
  dictionary: LookupDictionary;
  showFurigana: boolean;
  onSpeak?: (text: string) => void;
  onSave?: (entry: LookupEntry & { word: string }) => void;
  isSaved?: (word: string) => boolean;
};

const PUNCTUATION = /^[\s、。，．！？!?「」『』（）()・：:；;―〜~]+$/;

/** Simple fallback for text that has not been through the furigana generator. */
function fallbackSegments(text: string, dictionary: LookupDictionary): FuriganaSegment[] {
  const chunks = text.match(/[\u4e00-\u9fff]+|[\u3040-\u30ff]+|[^\u4e00-\u9fff\u3040-\u30ff]+/g) || [text];
  return chunks.map((chunk) => {
    const seg: FuriganaSegment = { ruby: chunk, key: chunk };
    if (/[\u4e00-\u9fff]/.test(chunk)) {
      const reading = dictionary[chunk]?.reading;
      if (reading && reading !== chunk) seg.rt = reading;
    }
    return seg;
  });
}

function lookup(segment: FuriganaSegment, dictionary: LookupDictionary): LookupEntry | undefined {
  return (
    dictionary[segment.key || ""] ||
    (segment.base ? dictionary[segment.base] : undefined) ||
    dictionary[segment.ruby]
  );
}

type Popover = { index: number; top: number; left: number };

/** Japanese text with optional furigana; tapping a word shows its reading/meaning. */
export default function RubyText({
  text,
  segments,
  dictionary,
  showFurigana,
  onSpeak,
  onSave,
  isSaved,
}: Props) {
  const [popover, setPopover] = useState<Popover | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!popover) return;
    function closeOnOutside(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setPopover(null);
      }
    }
    function closeOnKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPopover(null);
    }
    function dismiss() {
      setPopover(null);
    }
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnKey);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnKey);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [popover]);

  const parts = segments ?? fallbackSegments(text ?? "", dictionary);
  const active = popover ? parts[popover.index] : undefined;
  const activeEntry = active ? lookup(active, dictionary) : undefined;
  const activeWord = active ? active.key || active.ruby : "";
  const saved = activeWord && isSaved ? isSaved(activeWord) : false;

  function toggle(i: number, event: ReactMouseEvent<HTMLButtonElement>) {
    if (popover?.index === i) {
      setPopover(null);
      return;
    }
    // Fixed positioning with viewport clamping keeps popovers readable even at
    // the edges of a long, multi-paragraph article.
    const rect = event.currentTarget.getBoundingClientRect();
    const width = 224;
    const estimatedHeight = 212;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    const below = rect.bottom + 8;
    const top =
      below + estimatedHeight > window.innerHeight
        ? Math.max(8, rect.top - estimatedHeight - 8)
        : below;
    setPopover({ index: i, top, left });
  }

  return (
    <span ref={rootRef} className="text-ja">
      {parts.map((segment, i) => {
        if (PUNCTUATION.test(segment.ruby)) return <span key={i}>{segment.ruby}</span>;
        const wordSaved = isSaved?.(segment.key || segment.ruby);
        return (
          <span key={i} className="relative inline-block">
            <button
              type="button"
              aria-label={`Look up ${segment.ruby}`}
              aria-expanded={popover?.index === i}
              onClick={(e) => toggle(i, e)}
              className={
                "rounded-sm px-px text-left font-serif hover:bg-[rgb(var(--color-brand-light))] focus:outline-none focus-visible:ring-1 focus-visible:ring-[rgb(var(--color-brand))] " +
                (wordSaved ? "bg-[rgb(var(--color-brand-light))]" : "")
              }
            >
              {showFurigana && segment.rt ? (
                <ruby>
                  {segment.ruby}
                  <rt>{segment.rt}</rt>
                </ruby>
              ) : (
                segment.ruby
              )}
            </button>
          </span>
        );
      })}
      {active && popover && (
        <span
          role="dialog"
          aria-label={`Word: ${activeWord}`}
          style={{ position: "fixed", top: popover.top, left: popover.left, width: "14rem" }}
          className="z-50 block rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 text-left text-xs shadow-xl"
        >
          <span className="flex items-center gap-1">
            <span className="font-serif text-sm font-bold">{activeWord}</span>
            {activeEntry?.jlpt && (
              <span className={`badge badge-${activeEntry.jlpt.toLowerCase()}`}>
                {activeEntry.jlpt}
              </span>
            )}
            <button
              type="button"
              onClick={() => setPopover(null)}
              aria-label="Close lookup"
              className="ml-auto text-[rgb(var(--color-fg-subtle))] hover:text-[rgb(var(--color-fg))]"
            >
              ✕
            </button>
          </span>
          <span className="mt-1 block text-[rgb(var(--color-fg-muted))]">
            <span className="font-semibold">Reading:</span>{" "}
            <span className="font-serif">{activeEntry?.reading || active.rt || "—"}</span>
          </span>
          {activeEntry?.pos && (
            <span className="mt-0.5 block text-[11px] text-[rgb(var(--color-fg-subtle))]">
              {activeEntry.pos}
            </span>
          )}
          <span className="mt-1 block leading-relaxed">
            {activeEntry?.meaning || "No definition in this word list yet."}
          </span>
          <span className="mt-2 flex items-center gap-1">
            {onSpeak && (
              <button
                type="button"
                onClick={() => onSpeak(activeEntry?.reading || active.ruby || activeWord)}
                className="btn btn-ghost btn-sm"
                aria-label="Play word"
              >
                🔊 Listen
              </button>
            )}
            {onSave && (
              <button
                type="button"
                disabled={saved}
                onClick={() =>
                  onSave({
                    ...(activeEntry || {}),
                    reading: activeEntry?.reading || active.rt || "",
                    word: activeWord,
                  })
                }
                className="btn btn-primary btn-sm"
                aria-label={saved ? "Already saved" : "Save word"}
              >
                {saved ? "★ Saved" : "☆ Save"}
              </button>
            )}
          </span>
        </span>
      )}
    </span>
  );
}
