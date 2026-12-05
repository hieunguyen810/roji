"use client";

import { useEffect, useState } from "react";
import JapanMap from "@/components/JapanMap";
import type { Prefecture } from "@/lib/geo";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type GalleryItem = {
  id: string;
  category: string;
  title_ja: string;
  title_yomi?: string | null;
  contributor?: string[] | null;
  temporal?: string[] | null;
  location?: string[] | null;
  description_ja: string;
  reading_hiragana?: string;
  image_url?: string | null;
  link_url?: string | null;
  database?: string;
  rights?: string;
  geo?: { prefectureIds?: number[]; regionIds?: string[]; layers?: string[] };
};

const CATEGORIES = [
  { id: "all", label: "All", icon: "🖼️" },
  { id: "history", label: "History", icon: "📜" },
  { id: "geography", label: "Geography", icon: "🗾" },
  { id: "literature", label: "Literature", icon: "📖" },
];

const CATEGORY_META: Record<string, { chip: string; accent: string }> = {
  history: { chip: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200", accent: "from-amber-500 to-orange-600" },
  geography: { chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200", accent: "from-emerald-500 to-teal-600" },
  literature: { chip: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200", accent: "from-violet-500 to-fuchsia-600" },
};

export default function GalleryView() {
  const [category, setCategory] = useState("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showReading, setShowReading] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [mapPrefecture, setMapPrefecture] = useState<Prefecture | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (category !== "all") params.set("category", category);
    if (query) params.set("q", query);
    params.set("limit", "60");
    fetch(`${API}/api/v1/explore/gallery?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        setItems(data.items || []);
        setTotal(data.total ?? 0);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category, query]);

  function speak(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  const selectedPrefId = showMap && mapPrefecture ? mapPrefecture.id : null;
  const displayed =
    selectedPrefId === null
      ? items
      : items.filter((g) => g.geo?.prefectureIds?.includes(selectedPrefId));
  const showGrid = !showMap || selectedPrefId !== null;

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 p-6 text-white shadow-lg">
        <div className="absolute -right-8 -top-8 text-[8rem] opacity-20 select-none">🖼️</div>
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-80">
            Gallery
          </p>
          <h2 className="mt-1 text-2xl font-bold sm:text-3xl">
            Japan Search Collection
          </h2>
          <p className="mt-2 max-w-xl text-sm opacity-90">
            Real cultural heritage items from Japan Search — artworks, documents,
            maps, and literary works with images and descriptions for reading practice.
          </p>
        </div>
      </section>

      {/* Filters */}
      <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all " +
                (category === c.id
                  ? "bg-[rgb(var(--color-brand))] text-white shadow-md scale-105"
                  : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
              }
            >
              <span>{c.icon}</span> {c.label}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q);
          }}
        >
          <input
            className="input flex-1 rounded-full"
            placeholder="Search title or description…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className="btn btn-primary btn-sm rounded-full px-5" type="submit">
            Search
          </button>
        </form>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={showReading}
              onChange={(e) => setShowReading(e.target.checked)}
              className="accent-[rgb(var(--color-brand))]"
            />
            Show reading
          </label>
          <button
            type="button"
            aria-pressed={showMap}
            onClick={() => {
              setShowMap((v) => !v);
              setMapPrefecture(null);
            }}
            className={
              "rounded-full px-3 py-1 text-xs font-semibold transition " +
              (showMap
                ? "bg-[rgb(var(--color-brand))] text-white shadow-sm"
                : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
            }
          >
            {showMap ? "一覧に戻る" : "地図で見る"}
          </button>
        </div>
      </div>

      <p className="text-sm text-[rgb(var(--color-fg-muted))]">
        {loading
          ? "Loading…"
          : selectedPrefId === null
            ? `${total} item${total === 1 ? "" : "s"} found`
            : `${mapPrefecture?.nameJa} — ${displayed.length} 件`}
      </p>

      {error && (
        <div className="rounded-xl border border-[rgb(var(--color-danger))] bg-red-50 p-4 text-sm text-[rgb(var(--color-danger))] dark:bg-red-950/30">
          Failed to load gallery: {error}
        </div>
      )}

      {showMap && <JapanMap showDetail={false} onSelectPrefecture={setMapPrefecture} />}

      {showGrid && !loading && !error && displayed.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgb(var(--color-border))] py-16 text-center">
          <span className="text-5xl">🔍</span>
          <p className="mt-3 text-sm text-[rgb(var(--color-fg-muted))]">
            No items found.
          </p>
        </div>
      )}

      {showGrid && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {displayed.map((g) => {
            const isOpen = expanded === g.id;
            const meta = CATEGORY_META[g.category] || CATEGORY_META.history;
            return (
              <article
                key={g.id}
                id={`gallery-${g.id}`}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
              >
              {g.image_url && (
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[rgb(var(--color-bg-subtle))]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={g.image_url}
                    alt={g.title_ja}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div className="absolute left-2 top-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur bg-white/80 ${meta.chip}`}
                    >
                      <span className="capitalize">{g.category}</span>
                    </span>
                  </div>
                </div>
              )}
              <div className="flex flex-1 flex-col p-4">
                <h3 className="font-serif text-base font-bold leading-snug text-[rgb(var(--color-fg))]">
                  {g.title_ja}
                </h3>
                {g.title_yomi && (
                  <p className="text-[10px] text-[rgb(var(--color-fg-subtle))]">
                    {g.title_yomi}
                  </p>
                )}
                {g.contributor && g.contributor.length > 0 && (
                  <p className="mt-1 text-[10px] text-[rgb(var(--color-fg-muted))]">
                    {g.contributor.join("、")}
                  </p>
                )}
                {g.temporal && g.temporal.length > 0 && (
                  <p className="text-[10px] text-[rgb(var(--color-fg-subtle))]">
                    {g.temporal.join(" / ")}
                  </p>
                )}

                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[rgb(var(--color-fg))]">
                  {g.description_ja}
                </p>

                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : g.id)}
                  className="mt-2 inline-flex items-center gap-1 self-start text-xs font-semibold text-[rgb(var(--color-brand))] transition hover:gap-2"
                >
                  {isOpen ? "Hide details ▲" : "Show details ▼"}
                </button>

                {isOpen && (
                  <div className="mt-3 space-y-2 rounded-xl bg-[rgb(var(--color-bg-subtle))] p-3">
                    {showReading && g.reading_hiragana && (
                      <p className="font-serif text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                        {g.reading_hiragana}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => speak(g.description_ja)}
                      className="btn btn-ghost btn-sm rounded-full"
                    >
                      🔊 Read aloud
                    </button>
                    {g.link_url && (
                      <a
                        href={g.link_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm rounded-full"
                      >
                        View source ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
