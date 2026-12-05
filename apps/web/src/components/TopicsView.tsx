"use client";

import { useEffect, useState } from "react";
import JapanMap from "@/components/JapanMap";
import HistoryTimeline from "@/components/HistoryTimeline";
import ScienceView from "@/components/ScienceView";
import MathView from "@/components/MathView";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type KeyTerm = { term: string; reading: string; meaning: string };
type Topic = {
  id: string;
  category: string;
  subcategory?: string;
  level: string;
  title_ja: string;
  title_en: string;
  japanese: string;
  reading_hiragana?: string;
  romaji?: string;
  english: string;
  key_terms?: KeyTerm[];
  notes?: string;
};

const CATEGORIES = [
  { id: "all", label: "All", icon: "✨", accent: "from-slate-500 to-slate-600" },
  { id: "history", label: "History", icon: "📜", accent: "from-amber-500 to-orange-600" },
  { id: "geography", label: "Geography", icon: "🗾", accent: "from-emerald-500 to-teal-600" },
  { id: "literature", label: "Literature", icon: "📖", accent: "from-violet-500 to-fuchsia-600" },
  { id: "science", label: "Science", icon: "🔬", accent: "from-cyan-500 to-blue-600" },
  { id: "math", label: "Math", icon: "➗", accent: "from-amber-500 to-yellow-600" },
];

const LEVELS = ["N3", "N2", "N1"];

const CATEGORY_META: Record<string, { icon: string; accent: string; chip: string }> = {
  history: { icon: "📜", accent: "from-amber-500 to-orange-600", chip: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  geography: { icon: "🗾", accent: "from-emerald-500 to-teal-600", chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" },
  literature: { icon: "📖", accent: "from-violet-500 to-fuchsia-600", chip: "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200" },
  science: { icon: "🔬", accent: "from-cyan-500 to-blue-600", chip: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200" },
  math: { icon: "➗", accent: "from-amber-500 to-yellow-600", chip: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
};

const LEVEL_META: Record<string, string> = {
  N3: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  N2: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200",
  N1: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200",
};

export default function TopicsView() {
  const [category, setCategory] = useState("all");
  const [level, setLevel] = useState<string>("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [topics, setTopics] = useState<Topic[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showReading, setShowReading] = useState(false);
  const [showEnglish, setShowEnglish] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    // Science and math have their own datasets and visual views; the legacy
    // topic list has no science/math passages, so skip that fetch entirely.
    if (category === "science" || category === "math") {
      setTopics([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    const params = new URLSearchParams();
    if (category !== "all") params.set("category", category);
    if (level) params.set("level", level);
    if (query) params.set("q", query);
    params.set("limit", "100");
    fetch(`${API}/api/v1/explore/topics?${params.toString()}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        setTopics(data.items || []);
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
  }, [category, level, query]);

  function speak(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  // Select a topic from the map or timeline: expand its card and scroll to it.
  function selectTopic(id: string) {
    if (!topics.some((t) => t.id === id)) return;
    setExpanded(id);
    window.setTimeout(() => {
      document.getElementById(`topic-${id}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 0);
  }

  const activeCat = CATEGORIES.find((c) => c.id === category) || CATEGORIES[0];

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section
        className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${activeCat.accent} p-6 text-white shadow-lg`}
      >
        <div className="absolute -right-8 -top-8 text-[8rem] opacity-20 select-none">
          {activeCat.icon}
        </div>
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-80">
            Explore · Topics
          </p>
          <h2 className="mt-1 text-2xl font-bold sm:text-3xl">
            {category === "all"
              ? "Discover Japan"
              : `${activeCat.label} of Japan`}
          </h2>
          <p className="mt-2 max-w-xl text-sm opacity-90">
            Read short passages on Japanese history, geography, and literature.
            Tap a card to expand the full text, reading, translation, and key terms.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {CATEGORIES.filter((c) => c.id !== "all").map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-medium backdrop-blur"
              >
                <span>{c.icon}</span> {c.label}
              </span>
            ))}
          </div>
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

        {category !== "science" && category !== "math" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[rgb(var(--color-fg-subtle))]">
              Level
            </span>
            <button
              type="button"
              onClick={() => setLevel("")}
              className={
                "rounded-full px-3 py-1 text-xs font-semibold transition " +
                (level === ""
                  ? "bg-[rgb(var(--color-brand-light))] text-[rgb(var(--color-brand))]"
                  : "text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-bg-subtle))]")
              }
            >
              All
            </button>
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLevel(l)}
                className={
                  "rounded-full px-3 py-1 text-xs font-semibold transition " +
                  (level === l
                    ? "bg-[rgb(var(--color-brand-light))] text-[rgb(var(--color-brand))]"
                    : "text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-bg-subtle))]")
                }
              >
                {l}
              </button>
            ))}
          </div>
        )}

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q);
          }}
        >
          <input
            className="input flex-1 rounded-full"
            placeholder="Search title or text…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className="btn btn-primary btn-sm rounded-full px-5" type="submit">
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-4 text-xs">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showReading}
              onChange={(e) => setShowReading(e.target.checked)}
              className="accent-[rgb(var(--color-brand))]"
            />
            Show reading
          </label>
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showEnglish}
              onChange={(e) => setShowEnglish(e.target.checked)}
              className="accent-[rgb(var(--color-brand))]"
            />
            Show translation
          </label>
        </div>
      </div>

      {category !== "science" && category !== "math" && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-[rgb(var(--color-fg-muted))]">
            {loading ? "Loading topics…" : `${total} topic${total === 1 ? "" : "s"} found`}
          </p>
        </div>
      )}

      {category !== "science" && category !== "math" && error && (
        <div className="rounded-xl border border-[rgb(var(--color-danger))] bg-red-50 p-4 text-sm text-[rgb(var(--color-danger))] dark:bg-red-950/30">
          Failed to load topics: {error}
        </div>
      )}

      {category !== "science" && category !== "math" && !loading && !error && topics.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgb(var(--color-border))] py-16 text-center">
          <span className="text-5xl">🔍</span>
          <p className="mt-3 text-sm text-[rgb(var(--color-fg-muted))]">
            No topics found. Try a different filter or search.
          </p>
        </div>
      )}

      {category === "history" && <HistoryTimeline onSelectTopic={selectTopic} />}

      {category === "geography" && <JapanMap onSelectTopic={selectTopic} />}

      {category === "science" && <ScienceView />}

      {category === "math" && <MathView />}

      {category !== "science" && category !== "math" && (
      <div className="grid gap-4 sm:grid-cols-2">
        {topics.map((t) => {
          const isOpen = expanded === t.id;
          const meta = CATEGORY_META[t.category] || CATEGORY_META.history;
          return (
            <article
              key={t.id}
              id={`topic-${t.id}`}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
            >
              {/* accent bar */}
              <div className={`h-1.5 w-full bg-gradient-to-r ${meta.accent}`} />

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${meta.chip}`}
                      >
                        <span>{meta.icon}</span>
                        <span className="capitalize">{t.category}</span>
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${LEVEL_META[t.level] || ""}`}
                      >
                        {t.level}
                      </span>
                    </div>
                    <h3 className="font-serif text-lg font-bold leading-snug text-[rgb(var(--color-fg))]">
                      {t.title_ja}
                    </h3>
                    <p className="text-xs text-[rgb(var(--color-fg-muted))]">
                      {t.title_en}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speak(t.japanese)}
                    className="shrink-0 rounded-full p-2 text-[rgb(var(--color-fg-muted))] transition hover:bg-[rgb(var(--color-bg-subtle))] hover:text-[rgb(var(--color-brand))]"
                    aria-label="Play passage"
                  >
                    🔊
                  </button>
                </div>

                <p className="mt-3 line-clamp-3 font-serif text-sm leading-relaxed text-[rgb(var(--color-fg))]">
                  {t.japanese}
                </p>

                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : t.id)}
                  className="mt-3 inline-flex items-center gap-1 self-start text-xs font-semibold text-[rgb(var(--color-brand))] transition hover:gap-2"
                >
                  {isOpen ? "Hide details ▲" : "Show details ▼"}
                </button>

                {isOpen && (
                  <div className="mt-3 space-y-3 rounded-xl bg-[rgb(var(--color-bg-subtle))] p-4">
                    {showReading && t.reading_hiragana && (
                      <p className="font-serif text-sm leading-relaxed text-[rgb(var(--color-fg-muted))]">
                        {t.reading_hiragana}
                      </p>
                    )}
                    {showEnglish && (
                      <p className="text-sm leading-relaxed text-[rgb(var(--color-fg-muted))]">
                        {t.english}
                      </p>
                    )}
                    {t.key_terms && t.key_terms.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                          Key terms
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {t.key_terms.map((kt, i) => (
                            <span
                              key={i}
                              className="inline-flex flex-col rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2.5 py-1.5 text-xs shadow-sm"
                            >
                              <span className="font-serif font-semibold text-[rgb(var(--color-fg))]">
                                {kt.term}
                              </span>
                              <span className="text-[10px] text-[rgb(var(--color-fg-muted))]">
                                {kt.reading} · {kt.meaning}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {t.notes && (
                      <p className="text-xs italic text-[rgb(var(--color-fg-muted))]">
                        {t.notes}
                      </p>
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
