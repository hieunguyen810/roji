"use client";

import { useEffect, useRef, useState } from "react";
import JapanMap from "@/components/JapanMap";
import GalleryDetail, {
  cleanContributors,
  type GalleryItem,
} from "@/components/GalleryDetail";
import type { LookupDictionary } from "@/components/RubyText";
import type { Prefecture } from "@/lib/geo";
import { speakJapanese } from "@/lib/speech";
import { useSavedWords } from "@/lib/useSavedWords";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
const PAGE_SIZE = 20;

const CATEGORIES = [
  { id: "all", label: "All", icon: "🖼️", accent: "from-slate-600 to-slate-800" },
  { id: "history", label: "History", icon: "📜", accent: "from-amber-500 to-orange-600" },
  { id: "geography", label: "Geography", icon: "🗾", accent: "from-emerald-500 to-teal-600" },
  { id: "literature", label: "Literature", icon: "📖", accent: "from-violet-500 to-fuchsia-600" },
];

const CATEGORY_META: Record<string, { chip: string }> = {
  history: { chip: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  geography: { chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" },
  literature: { chip: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200" },
};

type Props = {
  openRequest?: { id: string; nonce: number } | null;
};

export default function GalleryView({ openRequest }: Props) {
  const [category, setCategory] = useState("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [prefectureId, setPrefectureId] = useState<number | null>(null);
  const [prefectureName, setPrefectureName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, GalleryItem>>({});
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [dictionary, setDictionary] = useState<LookupDictionary>({});
  const [brokenImages, setBrokenImages] = useState<Set<string>>(new Set());
  const [paramsReady, setParamsReady] = useState(false);
  const scrollPendingId = useRef<string | null>(null);

  const { isSaved, toggle } = useSavedWords();

  // Read deep-link params (?category=&q=&gallery=&prefecture=) once on mount.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const cat = sp.get("category");
    if (cat && CATEGORIES.some((c) => c.id === cat)) setCategory(cat);
    const qv = sp.get("q");
    if (qv) {
      setQ(qv);
      setQuery(qv);
    }
    const gid = sp.get("gallery");
    if (gid) {
      setSelectedId(gid);
      scrollPendingId.current = gid;
    }
    const pref = Number(sp.get("prefecture"));
    if (Number.isInteger(pref) && pref > 0) {
      setPrefectureId(pref);
      setShowMap(true);
    }
    setParamsReady(true);
  }, []);

  // Keep the address bar in sync so reload/share/Back preserve gallery state.
  useEffect(() => {
    if (!paramsReady) return;
    const url = new URL(window.location.href);
    if (category === "all") url.searchParams.delete("category");
    else url.searchParams.set("category", category);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (selectedId) url.searchParams.set("gallery", selectedId);
    else url.searchParams.delete("gallery");
    if (prefectureId !== null) url.searchParams.set("prefecture", String(prefectureId));
    else url.searchParams.delete("prefecture");
    window.history.replaceState({}, "", url);
  }, [paramsReady, category, query, selectedId, prefectureId]);

  // A related-gallery click from the map/timeline asks us to open an item.
  useEffect(() => {
    if (!openRequest) return;
    setSelectedId(openRequest.id);
    scrollPendingId.current = openRequest.id;
  }, [openRequest]);

  // Debounce the search box into the applied query.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const v = q.trim();
      setQuery((prev) => (prev === v ? prev : v));
    }, 300);
    return () => window.clearTimeout(t);
  }, [q]);

  // Filter changes restart pagination.
  useEffect(() => {
    setPage(1);
  }, [category, query, prefectureId]);

  // Category counts for the filter chips.
  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/v1/explore/gallery/meta`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.counts_by_category) setCounts(data.counts_by_category);
      })
      .catch(() => {
        // Counts are decorative; the gallery works without them.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Scene dictionary gives tap-to-lookup popovers meanings/JLPT (as in ExploreView).
  useEffect(() => {
    let cancelled = false;
    fetch("/scenes/dictionary.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setDictionary(data?.entries ?? {});
      })
      .catch(() => {
        if (!cancelled) setDictionary({});
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Paginated list fetch; page 1 replaces, later pages append.
  useEffect(() => {
    const controller = new AbortController();
    const isFirstPage = page === 1;
    if (isFirstPage) setLoading(true);
    else setLoadingMore(true);
    setError(null);
    const params = new URLSearchParams();
    if (category !== "all") params.set("category", category);
    if (query) params.set("q", query);
    if (prefectureId !== null) params.set("prefecture", String(prefectureId));
    params.set("limit", String(PAGE_SIZE));
    params.set("offset", String((page - 1) * PAGE_SIZE));
    fetch(`${API}/api/v1/explore/gallery?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        const fetched: GalleryItem[] = data.items || [];
        setTotal(data.total ?? 0);
        setItems((prev) => {
          if (isFirstPage) return fetched;
          const seen = new Set(prev.map((i) => i.id));
          return [...prev, ...fetched.filter((i) => !seen.has(i.id))];
        });
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        setError(String(e));
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setLoadingMore(false);
      });
    return () => controller.abort();
  }, [category, query, prefectureId, page, reloadKey]);

  // Fetch the full record (with vocabulary/kanji) the first time an item opens.
  useEffect(() => {
    if (!selectedId || details[selectedId]) return;
    let cancelled = false;
    const id = selectedId;
    setDetailLoadingId(id);
    fetch(`${API}/api/v1/explore/gallery/${encodeURIComponent(id)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: GalleryItem) => {
        if (!cancelled) setDetails((prev) => ({ ...prev, [id]: data }));
      })
      .catch(() => {
        // Unknown id (e.g. stale deep link): close so the modal can't strand.
        if (!cancelled) setSelectedId((cur) => (cur === id ? null : cur));
      })
      .finally(() => {
        if (!cancelled) setDetailLoadingId((cur) => (cur === id ? null : cur));
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, details]);

  // Scroll a deep-linked/requested card into view once it is rendered.
  useEffect(() => {
    const id = scrollPendingId.current;
    if (!id || !selectedId) return;
    const el = document.getElementById(`gallery-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      scrollPendingId.current = null;
    }
  }, [items, selectedId]);

  const selectedItem = selectedId
    ? (details[selectedId] ?? items.find((i) => i.id === selectedId) ?? null)
    : null;

  const activeCat = CATEGORIES.find((c) => c.id === category) || CATEGORIES[0];
  const hasMore = items.length < total;
  const totalCount =
    counts === null ? null : Object.values(counts).reduce((a, b) => a + b, 0);

  function countFor(id: string): number | null {
    if (id === "all") return totalCount;
    return counts?.[id] ?? null;
  }

  function handleSelectPrefecture(p: Prefecture | null) {
    setPrefectureId(p ? p.id : null);
    setPrefectureName(p?.nameJa ?? "");
  }

  function clearFilters() {
    setCategory("all");
    setQ("");
    setQuery("");
    setPrefectureId(null);
    setPrefectureName("");
    setShowMap(false);
  }

  function markImageBroken(id: string) {
    setBrokenImages((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${activeCat.accent} p-6 text-white shadow-lg`}
      >
        <div className="absolute -right-8 -top-8 text-[8rem] opacity-20 select-none" aria-hidden="true">
          🖼️
        </div>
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
            Open an item to read it with furigana and save words to your list.
          </p>
        </div>
      </section>

      {/* Filters */}
      <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {CATEGORIES.map((c) => {
            const n = countFor(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={category === c.id}
                onClick={() => setCategory(c.id)}
                className={
                  "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all " +
                  (category === c.id
                    ? "bg-[rgb(var(--color-brand))] text-white shadow-md scale-105"
                    : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
                }
              >
                <span aria-hidden="true">{c.icon}</span> {c.label}
                {n !== null && <span className="opacity-80 tabular-nums">({n})</span>}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1">
          <label htmlFor="gallery-search" className="sr-only">
            Search gallery title or description
          </label>
          <input
            id="gallery-search"
            className="input w-full rounded-full pr-10"
            placeholder="Search title, reading, place, or era…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-1 text-sm text-[rgb(var(--color-fg-muted))] hover:text-[rgb(var(--color-fg))]"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {prefectureId !== null ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[rgb(var(--color-brand-light))] px-3 py-1 text-xs font-semibold text-[rgb(var(--color-brand))]">
              📍 {prefectureName || `Prefecture ${prefectureId}`}
              <button
                type="button"
                onClick={() => handleSelectPrefecture(null)}
                aria-label="Clear prefecture filter"
                className="ml-0.5 rounded-full px-0.5 hover:text-white"
              >
                ✕
              </button>
            </span>
          ) : (
            <span className="text-xs text-[rgb(var(--color-fg-subtle))]">
              Tip: open an item, then tap any word to look it up and save it.
            </span>
          )}
          <button
            type="button"
            aria-pressed={showMap}
            onClick={() => {
              setShowMap((v) => !v);
              if (showMap) handleSelectPrefecture(null);
            }}
            className={
              "rounded-full px-3 py-1 text-xs font-semibold transition " +
              (showMap
                ? "bg-[rgb(var(--color-brand))] text-white shadow-sm"
                : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
            }
          >
            {showMap ? "Hide map" : "Filter by map"}
          </button>
        </div>
      </div>

      <p className="text-sm text-[rgb(var(--color-fg-muted))]" aria-live="polite">
        {loading && items.length === 0
          ? "Loading…"
          : `${items.length} of ${total} item${total === 1 ? "" : "s"} found`}
      </p>

      {error && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[rgb(var(--color-danger))] bg-red-50 p-4 text-sm text-[rgb(var(--color-danger))] dark:bg-red-950/30">
          <span>Failed to load gallery: {error}</span>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setReloadKey((k) => k + 1);
            }}
            className="btn btn-ghost btn-sm rounded-full"
          >
            Retry
          </button>
        </div>
      )}

      {showMap && (
        <JapanMap
          showDetail={false}
          onSelectPrefecture={handleSelectPrefecture}
          onSelectGallery={(id) => setSelectedId(id)}
        />
      )}

      {loading && items.length === 0 && !error ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-sm"
            >
              <div className="aspect-[4/3] w-full animate-pulse bg-[rgb(var(--color-bg-subtle))]" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded bg-[rgb(var(--color-bg-subtle))]" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-[rgb(var(--color-bg-subtle))]" />
                <div className="h-3 w-full animate-pulse rounded bg-[rgb(var(--color-bg-subtle))]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        !loading &&
        !error &&
        items.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgb(var(--color-border))] py-16 text-center">
            <span className="text-5xl" aria-hidden="true">🔍</span>
            <p className="mt-3 text-sm text-[rgb(var(--color-fg-muted))]">
              No items found. Try a different filter or search.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="btn btn-primary btn-sm mt-4 rounded-full px-5"
            >
              Clear filters
            </button>
          </div>
        )
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((g) => {
          const meta = CATEGORY_META[g.category] || CATEGORY_META.history;
          const contributors = cleanContributors(g.contributor);
          const imageOk = Boolean(g.image_url) && !brokenImages.has(g.id);
          return (
            <article
              key={g.id}
              id={`gallery-${g.id}`}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[rgb(var(--color-bg-subtle))]">
                {imageOk ? (
                  <button
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    aria-label={`Open ${g.title_ja}`}
                    aria-haspopup="dialog"
                    className="block h-full w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--color-brand))]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={g.image_url ?? undefined}
                      alt={g.title_ja}
                      loading="lazy"
                      decoding="async"
                      onError={() => markImageBroken(g.id)}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    aria-label={`Open ${g.title_ja}`}
                    aria-haspopup="dialog"
                    className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2 bg-[rgb(var(--color-bg-subtle))] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--color-brand))]"
                  >
                    <span aria-hidden="true" className="text-5xl opacity-50">🖼️</span>
                    <span className="px-4 text-center font-serif text-sm font-bold text-[rgb(var(--color-fg-muted))] line-clamp-2">
                      {g.title_ja}
                    </span>
                  </button>
                )}
                <div className="pointer-events-none absolute left-2 top-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur bg-white/80 ${meta.chip}`}
                  >
                    <span className="capitalize">{g.category}</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    aria-haspopup="dialog"
                    className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-brand))]"
                  >
                    <h3 className="font-serif text-base font-bold leading-snug text-[rgb(var(--color-fg))] hover:text-[rgb(var(--color-brand))]">
                      {g.title_ja}
                    </h3>
                  </button>
                  <button
                    type="button"
                    onClick={() => speakJapanese(g.description_ja)}
                    className="shrink-0 rounded-full p-1.5 text-[rgb(var(--color-fg-muted))] transition hover:bg-[rgb(var(--color-bg-subtle))] hover:text-[rgb(var(--color-brand))]"
                    aria-label={`Listen to ${g.title_ja}`}
                    title="Read aloud"
                  >
                    <span aria-hidden="true">🔊</span>
                  </button>
                </div>
                {g.title_yomi && (
                  <p className="text-[10px] text-[rgb(var(--color-fg-subtle))]">{g.title_yomi}</p>
                )}
                {contributors.length > 0 && (
                  <p className="mt-1 text-[10px] text-[rgb(var(--color-fg-muted))]">
                    {contributors.join("、")}
                  </p>
                )}
                {g.temporal && g.temporal.length > 0 && (
                  <p className="text-[10px] text-[rgb(var(--color-fg-subtle))]">
                    {g.temporal.join(" / ")}
                  </p>
                )}
                {g.location && g.location.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {g.location.filter(Boolean).map((loc) => (
                      <span
                        key={loc}
                        className="rounded-full bg-[rgb(var(--color-bg-subtle))] px-2 py-0.5 text-[10px] font-semibold text-[rgb(var(--color-fg-muted))]"
                      >
                        📍 {loc}
                      </span>
                    ))}
                  </div>
                )}

                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[rgb(var(--color-fg))]">
                  {g.description_ja}
                </p>

                <div className="mt-auto flex items-center gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedId(g.id)}
                    aria-haspopup="dialog"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[rgb(var(--color-brand))] transition hover:gap-2"
                  >
                    Open &amp; read →
                  </button>
                  {g.link_url && (
                    <a
                      href={g.link_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-auto text-[11px] font-semibold text-[rgb(var(--color-brand))] hover:underline"
                    >
                      Source ↗
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {hasMore && !error && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={loadingMore || loading}
            onClick={() => setPage((p) => p + 1)}
            className="btn btn-primary rounded-full px-6 disabled:opacity-60"
          >
            {loadingMore ? "Loading…" : `Load more (${items.length} of ${total})`}
          </button>
        </div>
      )}

      <GalleryDetail
        item={selectedItem}
        detailLoading={detailLoadingId === selectedId}
        dictionary={dictionary}
        isSaved={isSaved}
        onSave={toggle}
        onClose={() => setSelectedId(null)}
      />
    </div>
  );
}
