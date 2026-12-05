import Link from "next/link";
import { redirect } from "next/navigation";
import HomeLink from "@/components/HomeLink";
import ListenButton from "@/components/ListenButton";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type WordExample = { ja: string; en: string };
type Word = {
  id: number;
  text: string;
  reading: string;
  jlpt: string | null;
  frequency: number | null;
  meanings: string[];
  examples?: WordExample[];
};

const LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;

function dayOfYear(d = new Date()): number {
  const start = new Date(d.getFullYear(), 0, 0);
  const diff = d.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export default async function WordsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; level?: string; sort?: string; eid?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q || "";
  const level = sp.level || "";
  const sort = sp.sort || "frequency";
  const eid = sp.eid || "";
  if (eid) {
    let resolvedId: number | null = null;
    try {
      const r = await fetch(`${API}/api/v1/words/by-external/${encodeURIComponent(eid)}`, { cache: "no-store" });
      if (r.ok) {
        const w = await r.json();
        if (w?.id != null) resolvedId = w.id;
      }
    } catch {
      // fall through
    }
    if (resolvedId != null) redirect(`/words/${resolvedId}`);
  }

  let words: Word[] = [];
  if (q) {
    const res = await fetch(
      `${API}/api/v1/words/search?q=${encodeURIComponent(q)}&limit=40${level ? `&level=${level}` : ""}`,
      { cache: "no-store" }
    );
    words = res.ok ? await res.json() : [];
  } else {
    const params = new URLSearchParams({ limit: "120", sort });
    if (level) params.set("level", level);
    const res = await fetch(`${API}/api/v1/words?${params.toString()}`, {
      cache: "no-store",
    });
    words = res.ok ? await res.json() : [];
  }

  // Recommended for today: deterministic rotation by date.
  const recommended: Word[] = [];
  if (!q && words.length > 0) {
    const pool = [...words].sort((a, b) => (a.frequency ?? 9999) - (b.frequency ?? 9999));
    const n = Math.min(6, pool.length);
    const offset = words.length > n ? (dayOfYear() * 7) % (words.length - n + 1) : 0;
    recommended.push(...pool.slice(offset, offset + n));
  }

  // Group by level when showing all.
  const grouped: Record<string, Word[]> = {};
  for (const w of words) {
    const key = w.jlpt || "Other";
    (grouped[key] ??= []).push(w);
  }

  return (
    <main className="page">
      <HomeLink />
      <div className="section-header">
        <h1 className="section-title">Words</h1>
        <p className="section-desc">
          Browse Japanese words by JLPT level. Tap the speaker to hear any example.
        </p>
      </div>

      {/* Search */}
      <form className="mb-6 flex flex-col sm:flex-row gap-2" action="/words" method="get">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search Japanese or reading…"
          className="input flex-1"
        />
        {level && <input type="hidden" name="level" value={level} />}
        <button className="btn btn-primary whitespace-nowrap">Search</button>
      </form>

      {/* Level tabs */}
      <div className="tab-group mb-6" role="tablist" aria-label="JLPT level">
        <Link
          href={`/words${q ? `?q=${encodeURIComponent(q)}` : ""}`}
          role="tab"
          aria-selected={!level}
          data-active={!level}
          className="tab"
        >
          All
        </Link>
        {LEVELS.map((l) => (
          <Link
            key={l}
            href={`/words?level=${l}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            role="tab"
            aria-selected={level === l}
            data-active={level === l}
            className={`tab badge-${l.toLowerCase()}`}
          >
            {l}
          </Link>
        ))}
      </div>

      {/* Sort */}
      {!q && (
        <div className="mb-4 flex gap-2 text-sm">
          <span className="text-muted">Sort:</span>
          <Link
            href={`/words?${level ? `level=${level}&` : ""}sort=frequency`}
            className={sort === "frequency" ? "font-semibold text-[rgb(var(--color-brand))]" : "text-muted"}
          >
            Frequency
          </Link>
          <Link
            href={`/words?${level ? `level=${level}&` : ""}sort=alpha`}
            className={sort === "alpha" ? "font-semibold text-[rgb(var(--color-brand))]" : "text-muted"}
          >
            A–Z
          </Link>
        </div>
      )}

      {/* Recommended for today */}
      {!q && recommended.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">Recommended for today</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {recommended.map((w) => (
              <WordCard key={`rec-${w.id}`} w={w} highlight />
            ))}
          </div>
        </section>
      )}

      {/* Categorized by level */}
      {!q && !level ? (
        <div className="space-y-8">
          {LEVELS.map((l) => {
            const items = grouped[l] || [];
            if (items.length === 0) return null;
            return (
              <section key={l}>
                <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
                  <span className={`badge badge-${l.toLowerCase()}`}>{l}</span>
                  <span className="text-sm text-muted">{items.length} words</span>
                </h2>
                <ul className="space-y-2">
                  {items.map((w) => (
                    <li key={w.id}>
                      <WordCard w={w} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {grouped["Other"] && grouped["Other"].length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Other</h2>
              <ul className="space-y-2">
                {grouped["Other"].map((w) => (
                  <li key={w.id}>
                    <WordCard w={w} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {words.map((w) => (
            <li key={w.id}>
              <WordCard w={w} />
            </li>
          ))}
        </ul>
      )}

      {words.length === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon">語</span>
          <p className="empty-state-text">
            {q ? "No results." : "No words found."}
          </p>
        </div>
      )}
    </main>
  );
}

function WordCard({ w, highlight = false }: { w: Word; highlight?: boolean }) {
  const ex = w.examples && w.examples.length > 0 ? w.examples[0] : null;
  return (
    <div className={`card ${highlight ? "ring-1 ring-[rgb(var(--color-brand)/0.4)] border-[rgb(var(--color-brand)/0.5)]" : ""}`}>
      <Link href={`/words/${w.id}`} className="block mb-3">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-2">
          <span className="text-lg sm:text-xl font-serif leading-tight">{w.text}</span>
          <div className="flex flex-wrap items-center gap-2">
            {w.jlpt && <span className={`badge badge-${w.jlpt.toLowerCase()}`}>{w.jlpt}</span>}
            {w.frequency != null && (
              <span className="text-xs text-subtle whitespace-nowrap">rank {w.frequency}</span>
            )}
          </div>
        </div>
        <div className="text-sm text-muted mb-1">{w.reading}</div>
        <div className="text-sm line-clamp-2">{w.meanings.slice(0, 3).join("; ")}</div>
      </Link>
      {ex && (
        <div className="flex items-start gap-2 rounded-md bg-[rgb(var(--color-bg-subtle))] p-3 border border-[rgb(var(--color-border))]">
          <div className="flex-1 min-w-0">
            <div className="font-serif text-sm leading-relaxed">{ex.ja}</div>
            <div className="text-xs text-muted mt-1">{ex.en}</div>
          </div>
          <ListenButton text={ex.ja} ariaLabel="Listen to example" />
        </div>
      )}
    </div>
  );
}