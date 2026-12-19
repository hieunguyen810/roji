import Link from "next/link";
import HomeLink from "@/components/HomeLink";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Kanji = {
  character: string;
  stroke_count: number | null;
  grade: number | null;
  jlpt: string | null;
  frequency: number | null;
  radical_classical: number | null;
  radical_components: string[];
  meanings_en: string[];
  readings_on: string[];
  readings_kun: string[];
  han_viet?: string[];
  nanori: string[];
  stroke_order_url: string;
};

type Compound = {
  id: number;
  text: string;
  reading: string;
  meaning: string | null;
  jlpt: string | null;
};

type Word = {
  id: number;
  text: string;
  reading: string;
  jlpt: string | null;
  meanings: string[];
};

type Sentence = {
  source_id: string;
  japanese: string;
  english: string | null;
};

async function fetchJSON<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function KanjiDetailPage({
  params,
}: {
  params: Promise<{ char: string }>;
}) {
  const p = await params;
  const ch = decodeURIComponent(p.char);

  const [k, compounds, words, sentences] = await Promise.all([
    fetchJSON<Kanji>(`${API}/api/v1/kanji/${encodeURIComponent(ch)}`),
    fetchJSON<Compound[]>(`${API}/api/v1/kanji/${encodeURIComponent(ch)}/compounds?limit=30`),
    fetchJSON<Word[]>(`${API}/api/v1/kanji/${encodeURIComponent(ch)}/words?limit=30`),
    fetchJSON<Sentence[]>(`${API}/api/v1/kanji/${encodeURIComponent(ch)}/sentences?limit=20`),
  ]);

  if (!k) {
    return (
      <main className="page">
        <div className="empty-state">
          <span className="empty-state-icon">?</span>
          <p className="empty-state-text">Kanji not found: {ch}</p>
          <Link href="/kanji" className="btn btn-ghost btn-sm mt-2">
            ← Back to Kanji
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page-wide">
      <HomeLink />

      {/* Hero card */}
      <div className="card mb-8 p-6 md:p-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr,2fr]">
          {/* Character + stroke order */}
          <div className="flex flex-col items-center gap-4">
            <div className="break-all text-7xl font-serif leading-none sm:text-9xl">{k.character}</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${API}${k.stroke_order_url}`}
              alt={`stroke order for ${k.character}`}
              className="h-40 w-40 max-w-full border border-[rgb(var(--color-border))] rounded-lg bg-white p-2 sm:h-48 sm:w-48"
              loading="lazy"
            />
            <div className="text-sm text-[rgb(var(--color-fg-muted))]">
              {k.stroke_count != null ? `${k.stroke_count} strokes` : "Unknown"}
            </div>
          </div>

          {/* Info grid */}
          <div className="space-y-4">
            {/* Meta tags */}
            <div className="flex flex-wrap gap-2">
              {k.jlpt && <span className={`badge badge-${k.jlpt.toLowerCase()}`}>{k.jlpt}</span>}
              {k.grade && <span className="badge bg-blue-100 text-blue-700">Grade {k.grade}</span>}
              {k.frequency != null && (
                <span className="badge bg-gray-100 text-gray-700">Rank {k.frequency}</span>
              )}
            </div>

            {/* Meanings */}
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                Meanings
              </h2>
              <p className="text-lg">{k.meanings_en.join(", ") || "—"}</p>
            </section>

            {/* Readings */}
            <div className="grid grid-cols-2 gap-4">
              <section className="min-w-0">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                  On&apos;yomi
                </h2>
                <p className="break-all text-base font-mono">{k.readings_on.join("、") || "—"}</p>
              </section>
              <section className="min-w-0">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                  Kun&apos;yomi
                </h2>
                <p className="break-all text-base font-mono">{k.readings_kun.join("、") || "—"}</p>
              </section>
            </div>

            {/* Han-Viet */}
            {k.han_viet && k.han_viet.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                  Han-Viet
                </h2>
                <p className="text-base font-mono">{k.han_viet.join(", ")}</p>
              </section>
            )}

            {/* Nanori */}
            {k.nanori.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                  Nanori (Names)
                </h2>
                <p className="text-base font-mono">{k.nanori.join("、")}</p>
              </section>
            )}

            {/* Radical components */}
            {k.radical_components.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                  Radical Components
                </h2>
                <div className="flex flex-wrap gap-1">
                  {k.radical_components.map((rc, i) => (
                    <span key={i} className="badge bg-gray-100 text-gray-700 text-base">
                      {rc}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Words section */}
      <section className="mb-8">
        <h2 className="text-2xl font-semibold mb-4">
          Words using this kanji
          <span className="text-sm text-[rgb(var(--color-fg-muted))] ml-2">
            ({words?.length ?? 0})
          </span>
        </h2>
        {!words || words.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">語</span>
            <p className="empty-state-text">No words found.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {words.slice(0, 30).map((w) => (
              <Link
                key={w.id}
                href={`/words/${w.id}`}
                className="card-interactive flex flex-col gap-2 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xl font-serif">{w.text}</span>
                  {w.jlpt && (
                    <span className={`badge badge-${w.jlpt.toLowerCase()} flex-shrink-0`}>
                      {w.jlpt}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[rgb(var(--color-fg-muted))]">{w.reading}</p>
                <p className="text-sm line-clamp-2">{w.meanings.slice(0, 2).join("; ")}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Compounds section */}
      <section className="mb-8">
        <h2 className="text-2xl font-semibold mb-4">
          Compounds
          <span className="text-sm text-[rgb(var(--color-fg-muted))] ml-2">
            ({compounds?.length ?? 0})
          </span>
        </h2>
        {!compounds || compounds.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">字</span>
            <p className="empty-state-text">No compounds found.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {compounds.slice(0, 30).map((c) => (
              <div key={c.id} className="card p-4">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <span className="text-lg font-serif">{c.text}</span>
                  {c.jlpt && (
                    <span className={`badge badge-${c.jlpt.toLowerCase()} flex-shrink-0`}>
                      {c.jlpt}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[rgb(var(--color-fg-muted))] mb-1">{c.reading}</p>
                {c.meaning && (
                  <p className="text-sm line-clamp-2">{c.meaning}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Example sentences */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">
          Example sentences
          <span className="text-sm text-[rgb(var(--color-fg-muted))] ml-2">
            ({sentences?.length ?? 0})
          </span>
        </h2>
        {!sentences || sentences.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">文</span>
            <p className="empty-state-text">No example sentences found.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sentences.map((s) => (
              <div key={s.source_id} className="card p-4">
                <p className="text-lg font-serif leading-relaxed mb-2 text-ja">
                  {s.japanese}
                </p>
                {s.english && (
                  <p className="text-sm text-[rgb(var(--color-fg-muted))]">{s.english}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
