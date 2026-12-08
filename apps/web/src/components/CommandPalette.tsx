"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";

export type PalettePlace = { id: string; name: string; nameJa: string };
export type PaletteWord = {
  word: string;
  reading: string;
  meaning: string;
  jlpt: string;
  placeId: string;
  objectId: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  places: PalettePlace[];
  currentPlaceId: string;
  vocab: PaletteWord[];
  onGoPlace: (id: string) => void;
  onOpenWord: (placeId: string, objectId: string) => void;
};

type Result =
  | { kind: "place"; id: string; label: string; sub: string; badge: string }
  | { kind: "word"; placeId: string; objectId: string; label: string; sub: string; badge: string }
  | { kind: "link"; href: string; label: string; sub: string; badge: string };

/** Fold katakana to hiragana so either input style matches the same entry. */
function fold(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

export default function CommandPalette({
  open,
  onClose,
  places,
  currentPlaceId,
  vocab,
  onGoPlace,
  onOpenWord,
}: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelected(0);
    const focus = window.setTimeout(() => inputRef.current?.focus(), 0);
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focus);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const placeNames = useMemo(
    () => new Map(places.map((p) => [p.id, p.nameJa])),
    [places]
  );

  const { groups, flat } = useMemo(() => {
    const q = fold(query.trim());
    const score = (text: string) => {
      const t = fold(text);
      if (!q) return 1;
      if (t === q) return 0;
      if (t.startsWith(q)) return 1;
      return t.includes(q) ? 2 : -1;
    };
    const best = (...values: number[]) => {
      const valid = values.filter((v) => v >= 0);
      return valid.length ? Math.min(...valid) : -1;
    };

    const placeResults: Result[] = places
      .map((p) => ({ p, s: best(score(p.nameJa), score(p.name), score(p.id)) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s)
      .slice(0, 6)
      .map(({ p }) => ({
        kind: "place" as const,
        id: p.id,
        label: p.nameJa,
        sub: p.name,
        badge: p.id === currentPlaceId ? "Here" : "Place",
      }));

    const wordResults: Result[] = vocab
      .map((v) => ({
        v,
        s: best(score(v.word), score(v.reading), score(v.meaning), score(v.jlpt)),
      }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s)
      .slice(0, 8)
      .map(({ v }) => ({
        kind: "word" as const,
        placeId: v.placeId,
        objectId: v.objectId,
        label: v.word,
        sub: [v.reading, v.meaning].filter(Boolean).join(" — "),
        badge: v.jlpt || placeNames.get(v.placeId) || "Word",
      }));

    const groups: { title: string; items: Result[] }[] = [
      { title: "Places", items: placeResults },
      { title: "Words", items: wordResults },
    ];

    if (q) {
      const encoded = encodeURIComponent(query.trim());
      groups.push({
        title: "More",
        items: [
          {
            kind: "link",
            href: `/words?q=${encoded}`,
            label: `Search all words: ${query.trim()}`,
            sub: "Open the word list",
            badge: "Words",
          },
          {
            kind: "link",
            href: `/reading?q=${encoded}`,
            label: `Search readings: ${query.trim()}`,
            sub: "Open the reading library",
            badge: "Reading",
          },
        ],
      });
    }

    return { groups, flat: groups.flatMap((g) => g.items) };
  }, [query, places, vocab, currentPlaceId, placeNames]);

  useEffect(() => {
    setSelected(0);
  }, [query]);

  if (!open || typeof document === "undefined") return null;

  function activate(result: Result) {
    if (result.kind === "place") onGoPlace(result.id);
    else if (result.kind === "word") onOpenWord(result.placeId, result.objectId);
    else router.push(result.href);
    onClose();
  }

  function onInputKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => (flat.length ? (s + 1) % flat.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => (flat.length ? (s - 1 + flat.length) % flat.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const result = flat[selected];
      if (result) activate(result);
    }
  }

  let index = -1;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center bg-black/40 p-4 pt-[10vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search places and words"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[rgb(var(--color-border))] px-3">
          <span aria-hidden="true" className="text-sm text-[rgb(var(--color-fg-subtle))]">
            ⌕
          </span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search places, words, meanings…"
            aria-label="Search places and words"
            className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-[rgb(var(--color-fg-subtle))]"
          />
          <kbd className="rounded border border-[rgb(var(--color-border))] px-1.5 py-0.5 text-[10px] text-[rgb(var(--color-fg-subtle))]">
            esc
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {flat.length === 0 && (
            <p className="px-2 py-6 text-center text-sm text-[rgb(var(--color-fg-muted))]">
              No matches for “{query}”
            </p>
          )}
          {groups.map((group) =>
            group.items.length === 0 ? null : (
              <div key={group.title} className="mb-2">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))]">
                  {group.title}
                </p>
                {group.items.map((result) => {
                  index += 1;
                  const i = index;
                  return (
                    <button
                      key={`${result.kind}-${i}`}
                      type="button"
                      onMouseEnter={() => setSelected(i)}
                      onClick={() => activate(result)}
                      className={
                        "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition " +
                        (selected === i
                          ? "bg-[rgb(var(--color-brand-light))]"
                          : "hover:bg-[rgb(var(--color-bg-subtle))]")
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] font-serif text-xs text-[rgb(var(--color-brand))]"
                      >
                        {result.kind === "place" ? "⌖" : result.kind === "word" ? "語" : "→"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-serif text-sm font-semibold">
                          {result.label}
                        </span>
                        <span className="block truncate text-[11px] text-[rgb(var(--color-fg-muted))]">
                          {result.sub}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[rgb(var(--color-bg-subtle))] px-2 py-0.5 text-[10px] text-[rgb(var(--color-fg-muted))]">
                        {result.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          )}
        </div>

        <div className="border-t border-[rgb(var(--color-border))] px-3 py-2 text-[11px] text-[rgb(var(--color-fg-subtle))]">
          ↑↓ navigate · ↵ open · esc close
        </div>
      </div>
    </div>,
    document.body
  );
}
