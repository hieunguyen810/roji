import Link from "next/link";
import ListenButton from "@/components/ListenButton";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Word = {
  id: number;
  text: string;
  reading: string;
  jlpt: string | null;
  frequency: number | null;
  pos: string[];
  meanings: string[];
  examples: { ja: string; en: string }[];
  pitch_accents: { pitch_positions: number[]; mora_count: number | null }[];
};

type Conjugation = {
  dictionary_form: string;
  reading: string;
  word_class: string | null;
  forms: Record<string, string>;
};

type Related = { id: string; text: string; relation: string };

type Sentence = { source_id: string; japanese: string; english: string | null };

async function fetchJSON<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default async function WordDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = await params;
  const id = p.id;

  const [word, conjugations, related, sentences] = await Promise.all([
    fetchJSON<Word>(`${API}/api/v1/words/${id}`),
    fetchJSON<Conjugation[]>(`${API}/api/v1/words/${id}/conjugations`),
    fetchJSON<Related[]>(`${API}/api/v1/words/${id}/related`),
    fetchJSON<Sentence[]>(`${API}/api/v1/words/${id}/sentences?limit=20`),
  ]);

  const uniqueSentences =
    sentences && word
      ? sentences.filter(
          (s) => !word.examples?.some((e) => e.ja === s.japanese)
        )
      : sentences ?? [];

  if (!word) {
    return (
      <main className="page">
        <div className="empty-state">
          <span className="empty-state-icon">?</span>
          <p className="empty-state-text">Word not found.</p>
          <Link href="/words" className="btn btn-ghost btn-sm mt-2">
            ← Back to Words
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page-wide">
      {/* Back button */}
      <Link
        href="/words"
        className="btn btn-ghost btn-sm mb-6 inline-flex"
        aria-label="Go back to words"
      >
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path d="M8 1L1 8l7 7M1 8h14" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Back to Words
      </Link>

      {/* Hero card */}
      <div className="card mb-8 p-6 md:p-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr,2fr]">
          {/* Text + listening */}
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[rgb(var(--color-fg-subtle))] mb-2">
                Japanese Word
              </p>
              <div className="flex min-w-0 items-center gap-3">
                <div className="min-w-0 break-all text-4xl font-serif leading-tight sm:text-5xl">{word.text}</div>
                <ListenButton text={word.text} ariaLabel="Listen to word pronunciation" />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[rgb(var(--color-fg-subtle))] mb-2">
                Reading
              </p>
              <div className="flex min-w-0 items-center gap-3">
                <div className="min-w-0 break-all text-xl font-mono text-[rgb(var(--color-fg-muted))] sm:text-2xl">
                  {word.reading}
                </div>
                <ListenButton text={word.reading} ariaLabel="Listen to reading" />
              </div>
            </div>
          </div>

          {/* Info section */}
          <div className="space-y-4">
            {/* Meta badges */}
            <div className="flex flex-wrap gap-2">
              {word.jlpt && (
                <span className={`badge badge-${word.jlpt.toLowerCase()}`}>
                  {word.jlpt}
                </span>
              )}
              {word.frequency != null && (
                <span className="badge bg-gray-100 text-gray-700">
                  Rank {word.frequency}
                </span>
              )}
            </div>

            {/* POS */}
            {word.pos.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                  Part of Speech
                </h2>
                <p className="text-sm text-[rgb(var(--color-fg-muted))]">
                  {word.pos.join(", ")}
                </p>
              </section>
            )}

            {/* Meanings */}
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-2">
                Meanings
              </h2>
              <ul className="space-y-1">
                {word.meanings.map((m, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <span className="text-[rgb(var(--color-fg-subtle))]">{i + 1}.</span>
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Pitch accent */}
            {word.pitch_accents && word.pitch_accents.length > 0 && (
              <section>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))] mb-1">
                  Pitch Accent
                </h2>
                <div className="text-sm space-y-1">
                  {word.pitch_accents.map((pa, i) => (
                    <div key={i} className="text-[rgb(var(--color-fg-muted))]">
                      {pa.mora_count} morae · positions: {pa.pitch_positions.join(", ")}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Examples from JMdict */}
      {word.examples && word.examples.length > 0 && (
        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-4">
            Examples from Dictionary
            <span className="text-sm text-[rgb(var(--color-fg-muted))] ml-2">
              ({word.examples.length})
            </span>
          </h2>
          <div className="space-y-3">
            {word.examples.slice(0, 10).map((e, i) => (
              <div key={i} className="card p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="font-serif text-lg leading-relaxed flex-1">
                    {e.ja}
                  </div>
                  <ListenButton text={e.ja} ariaLabel={`Listen to example ${i + 1}`} />
                </div>
                <div className="text-sm text-[rgb(var(--color-fg-muted))]">
                  {e.en}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Example sentences from corpus */}
      {uniqueSentences.length > 0 && (
        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-4">
            Sentences from Corpus
            <span className="text-sm text-[rgb(var(--color-fg-muted))] ml-2">
              ({uniqueSentences.length})
            </span>
          </h2>
          <div className="space-y-3">
            {uniqueSentences.map((s) => (
              <div key={s.source_id} className="card p-4">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="font-serif text-lg leading-relaxed flex-1 text-ja">
                    {s.japanese}
                  </div>
                  <ListenButton text={s.japanese} ariaLabel="Listen to sentence" />
                </div>
                {s.english && (
                  <div className="text-sm text-[rgb(var(--color-fg-muted))]">
                    {s.english}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Conjugations */}
      {conjugations && conjugations.length > 0 && (
        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-4">
            Conjugations
            <span className="text-sm text-[rgb(var(--color-fg-muted))] ml-2">
              ({conjugations.length})
            </span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {conjugations.map((c, i) => (
              <div key={i} className="card p-4">
                <div className="text-sm text-[rgb(var(--color-fg-muted))] mb-3 pb-3 border-b border-[rgb(var(--color-border))]">
                  <div className="font-semibold">{c.word_class}</div>
                  <div className="font-mono text-xs">{c.reading}</div>
                </div>
                <div className="space-y-2 text-sm">
                  {Object.entries(c.forms).slice(0, 6).map(([form, val]) => (
                    <div key={form} className="flex gap-2">
                      <span className="font-semibold text-[rgb(var(--color-fg-subtle))] w-20 flex-shrink-0">
                        {form}
                      </span>
                      <span className="min-w-0 break-all font-mono">{val}</span>
                    </div>
                  ))}
                  {Object.entries(c.forms).length > 6 && (
                    <div className="text-xs text-[rgb(var(--color-fg-subtle))]">
                      +{Object.entries(c.forms).length - 6} more
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Related words */}
      {related && related.length > 0 && (
        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-4">
            Related Words
            <span className="text-sm text-[rgb(var(--color-fg-muted))] ml-2">
              ({related.length})
            </span>
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {related.map((r, i) => (
              <div
                key={i}
                className="card p-3 flex items-center justify-between"
                title={`Related: ${r.relation}`}
              >
                <span className="font-serif text-lg">{r.text}</span>
                <span className="text-xs px-2 py-1 bg-[rgb(var(--color-bg-subtle))] rounded text-[rgb(var(--color-fg-subtle))]">
                  {r.relation}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Empty state message */}
      {!word.examples && !uniqueSentences && !conjugations && !related && (
        <div className="empty-state">
          <span className="empty-state-icon">📚</span>
          <p className="empty-state-text">No additional data available for this word.</p>
        </div>
      )}
    </main>
  );
}
