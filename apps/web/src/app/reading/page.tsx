import Link from "next/link";
import HomeLink from "@/components/HomeLink";
import ListenButton from "@/components/ListenButton";
import { READING_LEVELS, type ReadingSummary } from "@/lib/reading";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

const LEVELS = ["ALL", ...READING_LEVELS];

const LEVEL_META: Record<string, string> = {
  N5: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  N4: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200",
  N3: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  N2: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200",
  N1: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200",
};

export default async function ReadingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; level?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q || "";
  const level = sp.level || "N5";
  const PAGE_SIZE = 10;
  const page = Math.max(1, parseInt(sp.page || "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (level && level.toUpperCase() !== "ALL") params.set("level", level);
  if (q) params.set("q", q);

  const res = await fetch(`${API}/api/v1/learning/readings?${params.toString()}`, {
    cache: "no-store",
  });
  const data = res.ok ? await res.json() : { total: 0, items: [] };
  const items: ReadingSummary[] = data.items || [];

  const total = data.total ?? items.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const mk = (p: number) =>
    `/reading?level=${encodeURIComponent(level)}${q ? `&q=${encodeURIComponent(q)}` : ""}&page=${p}`;

  return (
    <main className="page">
      <HomeLink />

      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-6 text-white shadow-lg">
        <div className="absolute -right-8 -top-8 text-[8rem] opacity-20 select-none">📖</div>
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-80">
            Reading
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Reading Practice</h1>
          <p className="mt-2 max-w-xl text-sm opacity-90">
            Long, multi-paragraph Japanese articles by level. Show furigana, tap any word
            for its meaning, and save new words as you read.
          </p>
        </div>
      </section>

      {/* Search */}
      <form className="mt-6 flex gap-2" action="/reading" method="get">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search title or text…"
          className="input flex-1 rounded-full"
        />
        <input type="hidden" name="level" value={level} />
        <button className="btn btn-primary btn-sm rounded-full px-5" type="submit">
          Search
        </button>
      </form>

      {/* Level pills */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[rgb(var(--color-fg-subtle))]">
          Level
        </span>
        {LEVELS.map((l) => (
          <Link
            key={l}
            href={`/reading?level=${l}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={
              "rounded-full px-3 py-1 text-xs font-semibold transition " +
              (level === l
                ? "bg-[rgb(var(--color-brand))] text-white shadow-md"
                : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
            }
          >
            {l === "ALL" ? "All levels" : l}
          </Link>
        ))}
      </div>

      {/* Pagination */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {page > 1 ? (
          <Link href={mk(page - 1)} className="btn btn-ghost btn-sm rounded-full">
            ← Prev
          </Link>
        ) : (
          <span className="btn btn-ghost btn-sm rounded-full opacity-40">← Prev</span>
        )}
        <span className="text-sm text-[rgb(var(--color-fg-muted))]">
          Page {page} of {totalPages} · {total} articles
        </span>
        {page < totalPages ? (
          <Link href={mk(page + 1)} className="btn btn-primary btn-sm rounded-full">
            Next →
          </Link>
        ) : (
          <span className="btn btn-primary btn-sm rounded-full opacity-40">Next →</span>
        )}
        <form className="ml-2 flex items-center gap-1" action="/reading" method="get">
          <input type="hidden" name="level" value={level} />
          {q && <input type="hidden" name="q" value={q} />}
          <label className="text-xs text-[rgb(var(--color-fg-subtle))]" htmlFor="page-reading">
            Go to
          </label>
          <input
            id="page-reading"
            name="page"
            type="number"
            min={1}
            max={totalPages}
            defaultValue={page}
            className="input w-16 rounded-full text-sm"
          />
          <button className="btn btn-ghost btn-sm rounded-full" type="submit">
            Go
          </button>
        </form>
      </div>

      {items.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgb(var(--color-border))] py-16 text-center">
          <span className="text-5xl">🔍</span>
          <p className="mt-3 text-sm text-[rgb(var(--color-fg-muted))]">
            No reading articles found.
          </p>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {items.map((r) => (
            <li
              key={r.id}
              className="group relative flex flex-col overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 to-teal-600" />
              <div className="flex flex-1 flex-col p-5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {r.level && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        LEVEL_META[r.level] || "bg-[rgb(var(--color-bg-subtle))]"
                      }`}
                    >
                      {r.level}
                    </span>
                  )}
                  {r.has_furigana && (
                    <span className="rounded-full bg-[rgb(var(--color-bg-subtle))] px-2 py-0.5 text-[10px] text-[rgb(var(--color-fg-subtle))]">
                      あ furigana
                    </span>
                  )}
                  <span className="ml-auto text-[10px] text-[rgb(var(--color-fg-subtle))]">
                    {r.char_count ?? r.japanese.replace(/\n/g, "").length} chars ·{" "}
                    {r.paragraph_count ?? 1} paragraphs · ~{r.est_minutes ?? 1} min
                  </span>
                </div>
                <Link href={`/reading/${encodeURIComponent(r.id)}`} className="group/link block">
                  <div className="font-serif text-lg font-bold leading-snug text-[rgb(var(--color-fg))] group-hover/link:text-[rgb(var(--color-brand))]">
                    {r.title_ja}
                  </div>
                  <div className="text-xs text-[rgb(var(--color-fg-muted))]">{r.title_en}</div>
                </Link>
                <p className="mt-3 line-clamp-3 font-serif text-sm leading-relaxed text-[rgb(var(--color-fg))]">
                  {r.japanese.replace(/\n+/g, " ")}
                </p>
                <div className="mt-auto flex items-center gap-2 pt-4">
                  <Link
                    href={`/reading/${encodeURIComponent(r.id)}`}
                    className="btn btn-ghost btn-sm rounded-full"
                  >
                    Read full article →
                  </Link>
                  <ListenButton text={r.japanese} ariaLabel="Listen to article" />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
