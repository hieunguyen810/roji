"use client";

import { useEffect, useState } from "react";
import { pick, type Lang } from "@/lib/geo";
import { speakJapanese } from "@/lib/speech";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Translated = { ja: string; en: string; vi: string };

type Era = {
  id: string;
  nameJa: string;
  nameKana: string;
  name: { en: string; vi: string };
  epoch: string;
  yearsJa: string;
  years: { en: string; vi: string };
  color: string;
  summary: Translated;
  keyEvents: Translated[];
  topicIds: string[];
  galleryIds: string[];
  grade: string;
};

type LinkedTopic = {
  id: string;
  titleJa?: string;
  title?: string;
  japanese?: string;
  readingHiragana?: string;
  english?: string;
  keyTerms?: { term: string; reading: string; meaning: string }[];
};

type LinkedGallery = {
  id: string;
  titleJa?: string;
  descriptionJa?: string;
  imageUrl?: string | null;
  linkUrl?: string | null;
  readingHiragana?: string;
};

type EraDetail = Era & { topics: LinkedTopic[]; gallery: LinkedGallery[] };

const STRINGS = {
  title: { ja: "時代の流れ", en: "Timeline of Japanese history", vi: "Dòng thời gian lịch sử Nhật Bản" },
  hint: { ja: "時代を選ぶと、本文と資料が表示されます。", en: "Select an era to see its passage and artifacts.", vi: "Chọn một thời kỳ để xem bài đọc và hiện vật." },
  translate: { ja: "訳", en: "Translate", vi: "Dịch" },
  events: { ja: "主な出来事", en: "Key events", vi: "Sự kiện chính" },
  passages: { ja: "関連する本文", en: "Related passages", vi: "Bài đọc liên quan" },
  artifacts: { ja: "関連する資料", en: "Related artifacts", vi: "Hiện vật liên quan" },
  none: { ja: "この時代の資料はまだありません。", en: "No artifacts for this era yet.", vi: "Chưa có hiện vật cho thời kỳ này." },
  noPassage: { ja: "この時代の本文はまだありません。", en: "No passage for this era yet.", vi: "Chưa có bài đọc cho thời kỳ này." },
  original: { ja: "本文", en: "Original", vi: "Nguyên bản" },
  reading: { ja: "読み", en: "Reading", vi: "Cách đọc" },
  translation: { ja: "訳", en: "Translation", vi: "Bản dịch" },
  terms: { ja: "言葉", en: "Key terms", vi: "Từ khóa" },
  source: { ja: "資料を見る ↗", en: "View source ↗", vi: "Xem nguồn ↗" },
  openInGallery: { ja: "ギャラリーで開く →", en: "Open in gallery →", vi: "Mở trong thư viện →" },
  jump: { ja: "一覧で見る ↓", en: "Show in list ↓", vi: "Xem trong danh sách ↓" },
  play: { ja: "読み上げ", en: "Read aloud", vi: "Đọc to" },
  loading: { ja: "時代を読み込み中…", en: "Loading eras…", vi: "Đang tải các thời kỳ…" },
  error: { ja: "時代を読み込めませんでした。", en: "Failed to load eras.", vi: "Không thể tải các thời kỳ." },
  retry: { ja: "再試行", en: "Retry", vi: "Thử lại" },
} satisfies Record<string, Translated>;

function s(key: keyof typeof STRINGS, lang: Lang): string {
  return STRINGS[key][lang];
}

const LANGS: Lang[] = ["ja", "en", "vi"];
const LANG_LABEL: Record<Lang, string> = { ja: "日", en: "EN", vi: "VI" };

type Props = {
  onSelectTopic?: (id: string) => void;
  onSelectGallery?: (id: string) => void;
};

export default function HistoryTimeline({ onSelectTopic, onSelectGallery }: Props) {
  const [eras, setEras] = useState<Era[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EraDetail | null>(null);
  const [lang, setLang] = useState<Lang>("ja");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`${API}/api/v1/explore/history/eras`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: { items?: Era[] }) => {
        if (cancelled) return;
        const items = data.items ?? [];
        setEras(items);
        setSelectedId((prev) => prev ?? items[0]?.id ?? null);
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
  }, [reload]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    fetch(`${API}/api/v1/explore/history/eras/${selectedId}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: EraDetail) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  function cycleLang() {
    setLang((prev) => LANGS[(LANGS.indexOf(prev) + 1) % LANGS.length]);
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-6 text-sm text-[rgb(var(--color-fg-muted))]">
        {s("loading", lang)}
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-2xl border border-[rgb(var(--color-danger))] bg-red-50 p-6 text-sm text-[rgb(var(--color-danger))] dark:bg-red-950/30">
        {s("error", lang)} <span className="opacity-70">{error}</span>
        <button type="button" onClick={() => setReload((n) => n + 1)} className="btn btn-ghost btn-sm ml-3">
          {s("retry", lang)}
        </button>
      </div>
    );
  }

  const epochs = Array.from(new Set(eras.map((e) => e.epoch)));
  const era = detail;

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold font-serif text-[rgb(var(--color-fg))]">{s("title", lang)}</h3>
            <p className="mt-1 text-xs text-[rgb(var(--color-fg-muted))]">{s("hint", lang)}</p>
          </div>
          <button
            type="button"
            onClick={cycleLang}
            aria-label={s("translate", lang)}
            className="rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] px-3 py-1 text-xs font-semibold text-[rgb(var(--color-fg-muted))] transition hover:text-[rgb(var(--color-brand))]"
          >
            {s("translate", lang)} · {LANG_LABEL[lang]}
          </button>
        </div>

        <div className="mt-4 space-y-3 overflow-x-auto pb-2">
          {epochs.map((epoch) => (
            <div key={epoch} className="flex items-center gap-2">
              <span className="w-12 shrink-0 text-[10px] font-bold tracking-widest text-[rgb(var(--color-fg-subtle))]">
                {epoch}
              </span>
              <div className="flex gap-2">
                {eras.filter((e) => e.epoch === epoch).map((e) => {
                  const active = e.id === selectedId;
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setSelectedId(e.id)}
                      aria-pressed={active}
                      className={
                        "relative w-32 shrink-0 overflow-hidden rounded-xl border p-2.5 text-left transition-all " +
                        (active
                          ? "border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))] shadow-md"
                          : "border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] hover:shadow-sm")
                      }
                    >
                      <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: e.color }} />
                      <span className="mt-1 block truncate font-serif text-sm font-bold text-[rgb(var(--color-fg))]">
                        {lang === "ja" ? e.nameJa : pick(e.name, lang, e.nameJa)}
                      </span>
                      {lang !== "en" && (
                        <span className="block truncate text-[10px] font-medium text-[rgb(var(--color-brand))]">
                          {e.name.en}
                        </span>
                      )}
                      <span className="mt-0.5 block truncate text-[10px] text-[rgb(var(--color-fg-muted))]">
                        {lang === "ja" ? e.yearsJa : pick(e.years, lang, e.yearsJa)}
                      </span>
                      {(e.topicIds.length > 0 || e.galleryIds.length > 0) && (
                        <span className="mt-1 block text-[10px] text-[rgb(var(--color-brand))]">
                          {e.topicIds.length + e.galleryIds.length} 件
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {era && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="space-y-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: era.color }} />
              <div>
                <h4 className="font-serif text-2xl font-bold text-[rgb(var(--color-fg))]">
                  {lang === "ja" ? era.nameJa : pick(era.name, lang, era.nameJa)}
                </h4>
                {lang !== "en" && (
                  <p className="text-sm font-medium text-[rgb(var(--color-brand))]">{era.name.en}</p>
                )}
                <p className="text-xs text-[rgb(var(--color-fg-muted))]">
                  {lang === "ja" ? era.yearsJa : pick(era.years, lang, era.yearsJa)} · {era.epoch}
                </p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-[rgb(var(--color-fg))]">
              {lang === "ja" ? era.summary.ja : pick(era.summary, lang, era.summary.ja)}
            </p>
            {lang !== "en" && (
              <p className="rounded-md bg-[rgb(var(--color-bg-subtle))] p-2.5 text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                {era.summary.en}
              </p>
            )}
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                {s("events", lang)}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {era.keyEvents.map((ev, i) => (
                  <span key={i} className="rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] px-2.5 py-1 text-xs text-[rgb(var(--color-fg))]">
                    {lang === "ja" ? ev.ja : pick(ev, lang, ev.ja)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5 shadow-sm">
              <h4 className="text-sm font-bold text-[rgb(var(--color-fg))]">{s("passages", lang)}</h4>
              {era.topics.length === 0 ? (
                <p className="text-xs text-[rgb(var(--color-fg-muted))]">{s("noPassage", lang)}</p>
              ) : (
                era.topics.map((topic) => (
                  <article key={topic.id} className="rounded-xl bg-[rgb(var(--color-bg-subtle))] p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h5 className="font-serif text-base font-bold text-[rgb(var(--color-fg))]">
                          {topic.titleJa}
                        </h5>
                        {lang !== "ja" && <p className="text-xs text-[rgb(var(--color-fg-muted))]">{topic.title}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => topic.japanese && speakJapanese(topic.japanese)}
                        className="shrink-0 rounded-full p-1.5 text-[rgb(var(--color-fg-muted))] hover:text-[rgb(var(--color-brand))]"
                        aria-label={s("play", lang)}
                      >
                        🔊
                      </button>
                    </div>
                    <p className="mt-2 font-serif text-sm leading-relaxed text-[rgb(var(--color-fg))]">{topic.japanese}</p>
                    {lang !== "ja" && topic.readingHiragana && (
                      <p className="mt-2 text-xs text-[rgb(var(--color-fg-muted))]">
                        <span className="font-semibold">{s("reading", lang)}:</span> {topic.readingHiragana}
                      </p>
                    )}
                    {lang !== "ja" && (
                      <p className="mt-2 text-sm leading-relaxed text-[rgb(var(--color-fg-muted))]">
                        <span className="font-semibold">{s("translation", lang)}:</span> {topic.english}
                      </p>
                    )}
                    {topic.keyTerms && topic.keyTerms.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {topic.keyTerms.map((kt, i) => (
                          <span key={i} className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2 py-1 text-[11px]">
                            <span className="font-serif font-semibold">{kt.term}</span>
                            <span className="ml-1 text-[rgb(var(--color-fg-muted))]">{kt.reading}</span>
                            {lang !== "ja" && <span className="ml-1 text-[rgb(var(--color-fg-muted))]">· {kt.meaning}</span>}
                          </span>
                        ))}
                      </div>
                    )}
                    {onSelectTopic && (
                      <button
                        type="button"
                        onClick={() => onSelectTopic(topic.id)}
                        className="mt-3 text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline"
                      >
                        {s("jump", lang)}
                      </button>
                    )}
                  </article>
                ))
              )}
            </div>

            <div className="space-y-3 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5 shadow-sm">
              <h4 className="text-sm font-bold text-[rgb(var(--color-fg))]">{s("artifacts", lang)}</h4>
              {era.gallery.length === 0 ? (
                <p className="text-xs text-[rgb(var(--color-fg-muted))]">{s("none", lang)}</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {era.gallery.map((g) => (
                    <article key={g.id} className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]">
                      {g.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={g.imageUrl} alt={g.titleJa} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                      )}
                      <div className="p-3">
                        <h5 className="font-serif text-sm font-bold text-[rgb(var(--color-fg))]">{g.titleJa}</h5>
                        {g.descriptionJa && (
                          <p className="mt-1 line-clamp-3 text-xs text-[rgb(var(--color-fg-muted))]">{g.descriptionJa}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {onSelectGallery && (
                            <button
                              type="button"
                              onClick={() => onSelectGallery(g.id)}
                              className="text-[11px] font-semibold text-[rgb(var(--color-brand))] hover:underline"
                            >
                              {s("openInGallery", lang)}
                              <span className="sr-only">: {g.titleJa}</span>
                            </button>
                          )}
                          {g.linkUrl && (
                            <a href={g.linkUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] font-semibold text-[rgb(var(--color-brand))] hover:underline">
                              {s("source", lang)}
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
