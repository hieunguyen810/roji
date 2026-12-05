"use client";

import { useEffect, useMemo, useState } from "react";
import { pick, type Lang } from "@/lib/geo";
import MathDiagram from "@/components/MathDiagram";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Translated = { ja: string; en: string; vi: string };
type LocalizedName = { en: string; vi: string };

type Concept = {
  termJa: string;
  kana: string;
  term: LocalizedName;
  noteJa: string;
};

type CheckQuestion = {
  q: Translated;
  choices: Translated[];
  answer: number;
  hint: Translated;
};

type MathUnit = {
  id: string;
  grade: string;
  field: string;
  diagramId: string | null;
  nameJa: string;
  nameKana: string;
  name: LocalizedName;
  description: Translated;
  question: Translated;
  example: Translated;
  concepts: Concept[];
  steps: Translated[];
  check: CheckQuestion[];
  topicIds: string[];
  galleryIds: string[];
};

type MathField = { id: string; nameKana: string; name: LocalizedName };
type MathMeta = {
  name: string;
  count: number;
  grades: string[];
  fields: string[];
  diagrams: string[];
  sources: string[];
};

const STRINGS = {
  title: { ja: "算数の探究", en: "Math exploration", vi: "Khám phá toán học" },
  subtitle: {
    ja: "学年や分野を選んで単元を開き、例と解法の手順をのぞいてみよう。",
    en: "Choose a grade and field, then open a unit to see a worked example and its steps.",
    vi: "Chọn khối lớp và lĩnh vực, rồi mở một bài để xem ví dụ và các bước giải.",
  },
  translate: { ja: "訳", en: "Translate", vi: "Dịch" },
  grade: { ja: "学年", en: "Grade", vi: "Khối lớp" },
  field: { ja: "分野", en: "Field", vi: "Lĩnh vực" },
  all: { ja: "すべて", en: "All", vi: "Tất cả" },
  units: { ja: "単元", en: "units", vi: "bài" },
  loading: { ja: "単元を読み込み中…", en: "Loading units…", vi: "Đang tải các bài…" },
  error: { ja: "単元を読み込めませんでした。", en: "Failed to load units.", vi: "Không thể tải các bài." },
  retry: { ja: "再試行", en: "Retry", vi: "Thử lại" },
  empty: {
    ja: "条件に合う単元はありません。",
    en: "No units match these filters.",
    vi: "Không có bài nào phù hợp.",
  },
  question: { ja: "問い", en: "Question", vi: "Câu hỏi" },
  example: { ja: "例", en: "Example", vi: "Ví dụ" },
  steps: { ja: "考え方・手順", en: "How to solve it", vi: "Cách giải" },
  terms: { ja: "用語", en: "Key terms", vi: "Từ khóa" },
  check: { ja: "確認問題", en: "Check your understanding", vi: "Câu hỏi kiểm tra" },
  correct: { ja: "正解！", en: "Correct!", vi: "Đúng!" },
  hint: { ja: "ヒント", en: "Hint", vi: "Gợi ý" },
  tryAgain: { ja: "もう一度", en: "Try again", vi: "Thử lại" },
  detailHint: {
    ja: "単元を選ぶと、例と確認問題がここに表示されます。",
    en: "Select a unit to see its example and quiz here.",
    vi: "Chọn một bài để xem ví dụ và câu hỏi tại đây.",
  },
} satisfies Record<string, Translated>;

function s(key: keyof typeof STRINGS, lang: Lang): string {
  return STRINGS[key][lang];
}

const LANGS: Lang[] = ["ja", "en", "vi"];
const FIELD_COLORS: Record<string, string> = {
  数と計算: "#d97706",
  図形: "#2563eb",
  測定: "#16a34a",
  数量関係: "#7c3aed",
  データ: "#0891b2",
};

function unitName(unit: MathUnit, lang: Lang): string {
  return pick({ ja: unit.nameJa, ...unit.name }, lang, unit.nameJa);
}

function fieldName(field: MathField, lang: Lang): string {
  return pick({ ja: field.id, ...field.name }, lang, field.id);
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API}/api/v1/explore/math/${path}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

function FieldDot({ field }: { field: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2 w-2 shrink-0 rounded-full"
      style={{ backgroundColor: FIELD_COLORS[field] ?? "#64748b" }}
    />
  );
}

export default function MathView() {
  const [units, setUnits] = useState<MathUnit[]>([]);
  const [fields, setFields] = useState<MathField[]>([]);
  const [meta, setMeta] = useState<MathMeta | null>(null);
  const [grade, setGrade] = useState("");
  const [field, setField] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lang, setLang] = useState<Lang>("ja");
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchJson<{ items: MathUnit[] }>("units", controller.signal),
      fetchJson<{ items: MathField[] }>("fields", controller.signal),
      fetchJson<MathMeta>("meta", controller.signal),
    ])
      .then(([unitData, fieldData, metaData]) => {
        if (cancelled) return;
        const items = unitData.items ?? [];
        setUnits(items);
        setFields(fieldData.items ?? []);
        setMeta(metaData);
        setSelectedId((prev) => prev ?? items[0]?.id ?? null);
      })
      .catch((e: unknown) => {
        if (!cancelled && !(e instanceof DOMException && e.name === "AbortError")) {
          setError(String(e));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadKey]);

  const visibleUnits = useMemo(
    () =>
      units.filter(
        (u) => (!grade || u.grade === grade) && (!field || u.field === field)
      ),
    [units, grade, field]
  );
  const selected =
    visibleUnits.find((u) => u.id === selectedId) ?? visibleUnits[0] ?? null;
  const grades = meta?.grades?.length ? meta.grades : ["小学5年", "小学6年"];

  function cycleLang() {
    setLang((current) => LANGS[(LANGS.indexOf(current) + 1) % LANGS.length]);
  }

  function selectUnit(id: string) {
    setSelectedId(id);
    setAnswers({});
  }

  function resetAnswer(questionIndex: number) {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[questionIndex];
      return next;
    });
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xl" aria-hidden="true">➗</span>
              <h3 className="font-serif text-lg font-bold text-[rgb(var(--color-fg))]">
                {s("title", lang)}
              </h3>
            </div>
            <p className="mt-1 text-xs text-[rgb(var(--color-fg-muted))]">
              {s("subtitle", lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={cycleLang}
            aria-label={s("translate", lang)}
            title={s("translate", lang)}
            className="rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] px-2.5 py-1 text-[11px] font-semibold text-[rgb(var(--color-fg-muted))] transition hover:bg-[rgb(var(--color-brand-light))] hover:text-[rgb(var(--color-brand))]"
          >
            <span className="font-serif">訳</span> <span className="opacity-70">{lang}</span>
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={s("grade", lang)}>
            <span className="mr-1 text-[11px] font-semibold text-[rgb(var(--color-fg-subtle))]">
              {s("grade", lang)}
            </span>
            {["", ...grades].map((g) => (
              <button
                key={g || "all-grade"}
                type="button"
                aria-pressed={grade === g}
                onClick={() => setGrade(g)}
                className={
                  "rounded-full px-3 py-1 text-[11px] font-semibold transition " +
                  (grade === g
                    ? "bg-[rgb(var(--color-brand))] text-white shadow-sm"
                    : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
                }
              >
                {g || s("all", lang)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={s("field", lang)}>
            <span className="mr-1 text-[11px] font-semibold text-[rgb(var(--color-fg-subtle))]">
              {s("field", lang)}
            </span>
            {[{ id: "", name: { en: "", vi: "" }, nameKana: "" } as MathField, ...fields].map((f) => (
              <button
                key={f.id || "all-field"}
                type="button"
                aria-pressed={field === f.id}
                onClick={() => setField(f.id)}
                className={
                  "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition " +
                  (field === f.id
                    ? "bg-[rgb(var(--color-brand))] text-white shadow-sm"
                    : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
                }
              >
                {f.id && <FieldDot field={f.id} />}
                {f.id ? fieldName(f, lang) : s("all", lang)}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-[rgb(var(--color-fg-subtle))]">
            {visibleUnits.length} {s("units", lang)}
          </p>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-[rgb(var(--color-danger))] bg-red-50 p-6 text-sm text-[rgb(var(--color-danger))] dark:bg-red-950/30">
          {s("error", lang)} <span className="opacity-70">{error}</span>
          <button
            type="button"
            onClick={() => setReloadKey((n) => n + 1)}
            className="btn btn-ghost btn-sm ml-3"
          >
            {s("retry", lang)}
          </button>
        </div>
      ) : loading ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] text-sm text-[rgb(var(--color-fg-muted))]">
          {s("loading", lang)}
        </div>
      ) : visibleUnits.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[rgb(var(--color-border))] py-12 text-center text-sm text-[rgb(var(--color-fg-muted))]">
          {s("empty", lang)}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          {/* Unit cards */}
          <div className="grid content-start gap-2 sm:grid-cols-2 xl:grid-cols-1">
            {visibleUnits.map((unit) => {
              const active = selected?.id === unit.id;
              const badge = fields.find((f) => f.id === unit.field);
              return (
                <button
                  key={unit.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectUnit(unit.id)}
                  className={
                    "rounded-xl border p-3 text-left transition-all " +
                    (active
                      ? "border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))] shadow-md"
                      : "border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] hover:-translate-y-0.5 hover:shadow-sm")
                  }
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FieldDot field={unit.field} />
                    <span className="text-[10px] font-semibold text-[rgb(var(--color-fg-muted))]">
                      {badge ? fieldName(badge, lang) : unit.field}
                    </span>
                    <span className="rounded-full bg-[rgb(var(--color-bg-subtle))] px-2 py-0.5 text-[10px] text-[rgb(var(--color-fg-muted))]">
                      {unit.grade}
                    </span>
                  </div>
                  <h4 className="mt-1.5 font-serif text-base font-bold leading-snug text-[rgb(var(--color-fg))]">
                    {unitName(unit, lang)}
                  </h4>
                  <p className="text-[11px] font-medium text-[rgb(var(--color-brand))]">
                    {unit.name.en}
                  </p>
                  <p className="mt-2 font-serif text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                    {pick(unit.question, lang, unit.question.ja)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Detail */}
          <div className="card space-y-4">
            {!selected ? (
              <p className="text-xs text-[rgb(var(--color-fg-muted))]">{s("detailHint", lang)}</p>
            ) : (
              <>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FieldDot field={selected.field} />
                    <span className="text-[10px] font-semibold text-[rgb(var(--color-fg-muted))]">
                      {fields.find((f) => f.id === selected.field)?.id ?? selected.field}
                    </span>
                    <span className="rounded-full bg-[rgb(var(--color-bg-subtle))] px-2 py-0.5 text-[10px] text-[rgb(var(--color-fg-muted))]">
                      {selected.grade}
                    </span>
                  </div>
                  <h4 className="mt-2 font-serif text-2xl font-bold leading-tight text-[rgb(var(--color-fg))]">
                    {selected.nameJa}
                  </h4>
                  <p className="text-sm font-medium text-[rgb(var(--color-brand))]">
                    {selected.name.en}
                  </p>
                  {lang === "vi" && (
                    <p className="font-serif text-xs text-[rgb(var(--color-fg-muted))]">
                      {selected.name.vi}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-[rgb(var(--color-fg-subtle))]">
                    {selected.nameKana}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-serif text-sm leading-relaxed text-[rgb(var(--color-fg))]">
                    {selected.description.ja}
                  </p>
                  <p className="rounded-md bg-[rgb(var(--color-bg-subtle))] p-2.5 text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                    {selected.description.en}
                  </p>
                  {lang === "vi" && (
                    <p className="font-serif text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                      {selected.description.vi}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border-l-4 border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-brand))]">
                    {s("question", lang)}
                  </p>
                  <p className="mt-1 font-serif text-base font-bold leading-snug text-[rgb(var(--color-fg))]">
                    {pick(selected.question, lang, selected.question.ja)}
                  </p>
                </div>

                <div className="rounded-xl border-l-4 border-amber-500 bg-amber-50 p-3 dark:bg-amber-950/30">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    {s("example", lang)}
                  </p>
                  <p className="mt-1 font-serif text-base font-bold leading-snug text-[rgb(var(--color-fg))]">
                    {selected.example.ja}
                  </p>
                  {lang !== "ja" && (
                    <p className="mt-1 text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                      {pick(selected.example, lang, selected.example.ja)}
                    </p>
                  )}
                </div>

                {selected.diagramId && (
                  <div className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-white p-2 dark:bg-white/95">
                    <MathDiagram id={selected.diagramId} />
                  </div>
                )}

                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                    {s("steps", lang)}
                  </p>
                  <ol className="space-y-1.5">
                    {selected.steps.map((step, i) => (
                      <li key={i} className="flex gap-2 text-xs leading-relaxed text-[rgb(var(--color-fg))]">
                        <span className="shrink-0 font-bold text-[rgb(var(--color-brand))]">{i + 1}.</span>
                        <span>{pick(step, lang, step.ja)}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                    {s("terms", lang)}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.concepts.map((concept, i) => (
                      <span
                        key={i}
                        title={concept.noteJa}
                        className="inline-flex flex-col rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] px-2.5 py-1.5"
                      >
                        <span className="font-serif text-xs font-bold text-[rgb(var(--color-fg))]">
                          {concept.termJa}
                          <span className="ml-1 font-normal text-[rgb(var(--color-fg-muted))]">
                            {concept.kana}
                          </span>
                        </span>
                        <span className="text-[10px] text-[rgb(var(--color-brand))]">
                          {lang === "vi" ? concept.term.vi : concept.term.en}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 border-t border-[rgb(var(--color-border))] pt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                    {s("check", lang)}
                  </p>
                  {selected.check.map((question, qi) => {
                    const chosen = answers[qi];
                    const correct = chosen === question.answer;
                    return (
                      <div key={qi} className="rounded-xl bg-[rgb(var(--color-bg-subtle))] p-3">
                        <p className="font-serif text-sm font-semibold leading-snug text-[rgb(var(--color-fg))]">
                          {qi + 1}. {pick(question.q, lang, question.q.ja)}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5" role="group">
                          {question.choices.map((choice, ci) => {
                            const active = chosen === ci;
                            const state = active ? (correct ? "correct" : "wrong") : "idle";
                            return (
                              <button
                                key={ci}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setAnswers((prev) => ({ ...prev, [qi]: ci }))}
                                className={
                                  "rounded-full border px-3 py-1 text-xs font-medium transition " +
                                  (state === "correct"
                                    ? "border-emerald-500 bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                                    : state === "wrong"
                                    ? "border-rose-500 bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200"
                                    : "border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-fg))] hover:bg-[rgb(var(--color-brand-light))]")
                                }
                              >
                                {pick(choice, lang, choice.ja)}
                              </button>
                            );
                          })}
                        </div>
                        {chosen !== undefined &&
                          (correct ? (
                            <p className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                              「{s("correct", lang)}」
                            </p>
                          ) : (
                            <div className="mt-2 space-y-1 rounded-md bg-white/70 p-2 text-xs text-[rgb(var(--color-fg-muted))] dark:bg-white/5">
                              <p>
                                <span className="font-bold">{s("hint", lang)}:</span>{" "}
                                {pick(question.hint, lang, question.hint.ja)}
                              </p>
                              <button
                                type="button"
                                onClick={() => resetAnswer(qi)}
                                className="font-semibold text-[rgb(var(--color-brand))] hover:underline"
                              >
                                ↻ {s("tryAgain", lang)}
                              </button>
                            </div>
                          ))}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
