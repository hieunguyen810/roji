import Link from "next/link";
import HomeLink from "@/components/HomeLink";
import ListenButton from "@/components/ListenButton";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Kanji = {
  char?: string;
  character?: string;
  stroke_count?: number | null;
  jlpt?: string | null;
  meanings_en?: string[];
  readings_on?: string[];
  readings_kun?: string[];
  han_viet?: string[];
};
type Vocab = {
  surface: string;
  reading: string;
  pos: string;
  lemma?: string;
  dictionary?: {
    id?: string;
    meaning_en?: string;
    jlpt?: string | null;
  };
};
type Grammar = {
  pattern?: string;
  meaning_en?: string;
  meaning_detailed?: string;
  formation?: string;
  formation_notes?: string[];
  formality?: string;
  related_patterns?: string[];
};
type Sentence = {
  id: string;
  level: string;
  japanese: string;
  reading_hiragana?: string;
  romaji?: string;
  english: string;
  grammar?: Grammar;
  kanji?: Kanji[];
  vocabulary?: Vocab[];
};

const LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;

const LEVEL_META: Record<string, string> = {
  N5: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  N4: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200",
  N3: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  N2: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200",
  N1: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200",
};

export default async function SentencesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; level?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q || "";
  const level = sp.level || "N5";
  const PAGE_SIZE = 40;
  const page = Math.max(1, parseInt(sp.page || "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (level) params.set("level", level);
  if (q) params.set("q", q);

  const res = await fetch(`${API}/api/v1/learning/sentences?${params.toString()}`, {
    cache: "no-store",
  });
  const data = res.ok ? await res.json() : { total: 0, items: [] };
  const sentences: Sentence[] = data.items || [];

  const total = data.total ?? sentences.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const mk = (p: number) =>
    `/sentences?level=${encodeURIComponent(level)}${q ? `&q=${encodeURIComponent(q)}` : ""}&page=${p}`;

  return (
    <main className="page">
      <HomeLink />

      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 p-6 text-white shadow-lg">
        <div className="absolute -right-8 -top-8 text-[8rem] opacity-20 select-none">✍️</div>
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] opacity-80">
            Sentences
          </p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Sentence Study</h1>
          <p className="mt-2 max-w-xl text-sm opacity-90">
            Learn Japanese sentences by level. Each includes reading, translation,
            grammar, kanji and vocabulary breakdown.
          </p>
        </div>
      </section>

      {/* Search */}
      <form className="mt-6 flex gap-2" action="/sentences" method="get">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search Japanese or English…"
          className="input flex-1 rounded-full"
        />
        {level && <input type="hidden" name="level" value={level} />}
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
            href={`/sentences?level=${l}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            className={
              "rounded-full px-3 py-1 text-xs font-semibold transition " +
              (level === l
                ? "bg-[rgb(var(--color-brand))] text-white shadow-md"
                : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
            }
          >
            {l}
          </Link>
        ))}
      </div>

      {/* Pagination top */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {page > 1 ? (
          <Link href={mk(page - 1)} className="btn btn-ghost btn-sm rounded-full">
            ← Prev
          </Link>
        ) : (
          <span className="btn btn-ghost btn-sm rounded-full opacity-40">← Prev</span>
        )}
        <span className="text-sm text-[rgb(var(--color-fg-muted))]">
          Page {page} of {totalPages} · {total} sentences
        </span>
        {page < totalPages ? (
          <Link href={mk(page + 1)} className="btn btn-primary btn-sm rounded-full">
            Next →
          </Link>
        ) : (
          <span className="btn btn-primary btn-sm rounded-full opacity-40">Next →</span>
        )}
        <form className="flex items-center gap-1 ml-2" action="/sentences" method="get">
          <input type="hidden" name="level" value={level} />
          {q && <input type="hidden" name="q" value={q} />}
          <label className="text-xs text-[rgb(var(--color-fg-subtle))]" htmlFor="page-sentences">
            Go to
          </label>
          <input
            id="page-sentences"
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

      <p className="mt-2 text-sm text-[rgb(var(--color-fg-muted))]">{total} sentences</p>

      {sentences.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgb(var(--color-border))] py-16 text-center">
          <span className="text-5xl">🔍</span>
          <p className="mt-3 text-sm text-[rgb(var(--color-fg-muted))]">No sentences found.</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-4">
          {sentences.map((s) => (
            <li
              key={s.id}
              className="group relative overflow-hidden rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-sm transition-all duration-200 hover:shadow-lg"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-violet-500 to-fuchsia-600" />
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="font-serif text-xl leading-relaxed text-[rgb(var(--color-fg))]">
                      {s.japanese}
                    </div>
                    {s.reading_hiragana && (
                      <div className="mt-1 text-sm text-[rgb(var(--color-fg-muted))]">
                        {s.reading_hiragana}
                      </div>
                    )}
                    {s.romaji && (
                      <div className="text-xs text-[rgb(var(--color-fg-subtle))]">{s.romaji}</div>
                    )}
                    <div className="mt-2 text-sm text-[rgb(var(--color-fg))]">{s.english}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    {s.level && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          LEVEL_META[s.level] || "bg-[rgb(var(--color-bg-subtle))]"
                        }`}
                      >
                        {s.level}
                      </span>
                    )}
                    <ListenButton text={s.japanese} ariaLabel="Listen to sentence" />
                  </div>
                </div>

                {s.grammar && (
                  <div className="mt-4 rounded-xl bg-[rgb(var(--color-bg-subtle))] p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[rgb(var(--color-fg))]">
                        {s.grammar.pattern}
                      </span>
                      {s.grammar.formality && (
                        <span className="rounded-full bg-[rgb(var(--color-surface))] px-2.5 py-0.5 text-[10px] font-medium text-[rgb(var(--color-fg-muted))]">
                          {s.grammar.formality}
                        </span>
                      )}
                    </div>
                    {s.grammar.meaning_en && (
                      <div className="mt-1 text-sm text-[rgb(var(--color-fg-muted))]">
                        {s.grammar.meaning_en}
                      </div>
                    )}
                    <details className="mt-2 text-sm">
                      <summary className="cursor-pointer text-[rgb(var(--color-brand))] font-medium">
                        Grammar details
                      </summary>
                      <div className="mt-2 space-y-1 text-[rgb(var(--color-fg-muted))]">
                        {s.grammar.meaning_detailed && <p>{s.grammar.meaning_detailed}</p>}
                        {s.grammar.formation && (
                          <p>
                            <span className="font-medium text-[rgb(var(--color-fg))]">
                              Formation:{" "}
                            </span>
                            {s.grammar.formation}
                          </p>
                        )}
                        {s.grammar.formation_notes && s.grammar.formation_notes.length > 0 && (
                          <ul className="list-disc pl-5">
                            {s.grammar.formation_notes.map((n, i) => (
                              <li key={i}>{n}</li>
                            ))}
                          </ul>
                        )}
                        {s.grammar.related_patterns && s.grammar.related_patterns.length > 0 && (
                          <p className="text-xs text-[rgb(var(--color-fg-subtle))]">
                            Related: {s.grammar.related_patterns.join(", ")}
                          </p>
                        )}
                      </div>
                    </details>
                  </div>
                )}

                {s.kanji && s.kanji.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-medium text-[rgb(var(--color-brand))]">
                      Kanji ({s.kanji.length})
                    </summary>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {s.kanji.map((k, i) => {
                        const ch = k.char || k.character || "";
                        return (
                          <div
                            key={`${ch}-${i}`}
                            className="min-w-[72px] rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] p-2 text-center shadow-sm"
                          >
                            <Link
                              href={`/kanji/${encodeURIComponent(ch)}`}
                              className="text-2xl font-serif hover:text-[rgb(var(--color-brand))]"
                            >
                              {ch}
                            </Link>
                            <div className="text-xs text-[rgb(var(--color-fg-muted))]">
                              {(k.meanings_en || []).slice(0, 2).join(", ")}
                            </div>
                            <div className="text-[10px] text-[rgb(var(--color-fg-subtle))]">
                              {(k.readings_on || []).slice(0, 2).join(" ")}
                            </div>
                            {k.han_viet && k.han_viet.length > 0 && (
                              <div className="text-[10px] text-[rgb(var(--color-brand))]">
                                HV: {k.han_viet.slice(0, 2).join(", ")}
                              </div>
                            )}
                            {k.jlpt && (
                              <span
                                className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  LEVEL_META[k.jlpt] || "bg-[rgb(var(--color-bg-subtle))]"
                                }`}
                              >
                                {k.jlpt}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </details>
                )}

                {s.vocabulary && s.vocabulary.length > 0 && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-sm font-medium text-[rgb(var(--color-brand))]">
                      Vocabulary ({s.vocabulary.length})
                    </summary>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[32rem] text-sm">
                        <thead>
                          <tr className="text-left text-xs text-[rgb(var(--color-fg-subtle))]">
                            <th className="py-1 pr-2">Word</th>
                            <th className="py-1 pr-2">Reading</th>
                            <th className="py-1 pr-2">POS</th>
                            <th className="py-1 pr-2">Meaning</th>
                            <th className="py-1">JLPT</th>
                          </tr>
                        </thead>
                        <tbody>
                          {s.vocabulary
                            .filter((v) => v.surface.trim() && !/^[。、！？\s]+$/.test(v.surface))
                            .map((v, i) => (
                              <tr
                                key={`${v.surface}-${i}`}
                                className="border-t border-[rgb(var(--color-border))]"
                              >
                                <td className="py-1 pr-2 font-serif">
                                  {v.dictionary?.id ? (
                                    <Link
                                      href={`/words?eid=${encodeURIComponent(v.dictionary.id)}`}
                                      className="hover:text-[rgb(var(--color-brand))]"
                                    >
                                      {v.surface}
                                    </Link>
                                  ) : (
                                    <Link
                                      href={`/words?q=${encodeURIComponent(v.surface)}`}
                                      className="hover:text-[rgb(var(--color-brand))]"
                                    >
                                      {v.surface}
                                    </Link>
                                  )}
                                </td>
                                <td className="py-1 pr-2 text-[rgb(var(--color-fg-muted))]">
                                  {v.reading}
                                </td>
                                <td className="py-1 pr-2 text-xs text-[rgb(var(--color-fg-subtle))]">
                                  {v.pos}
                                </td>
                                <td className="py-1 pr-2">
                                  {v.dictionary?.meaning_en || "—"}
                                </td>
                                <td className="py-1">
                                  {v.dictionary?.jlpt && (
                                    <span
                                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                        LEVEL_META[v.dictionary.jlpt] ||
                                        "bg-[rgb(var(--color-bg-subtle))]"
                                      }`}
                                    >
                                      {v.dictionary.jlpt}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
