import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import ListenButton from "@/components/ListenButton";
import ContinueCard from "@/components/home/ContinueCard";
import HomeSearch from "@/components/home/HomeSearch";
import PlacesGrid, { type HomePlace } from "@/components/home/PlacesGrid";
import ScenePreview from "@/components/home/ScenePreview";
import type { PaletteWord } from "@/components/CommandPalette";
import type { ReadingSummary } from "@/lib/reading";
import type { Scene, SceneMeta } from "@roji/shared-types";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

const LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;
const PREVIEW_IDS = ["vending-machine", "bicycle", "traffic-signal", "street-lamp"];

type Word = {
  id: number;
  text: string;
  reading: string;
  jlpt: string | null;
  meanings: string[];
};

type Sentence = {
  id?: string;
  level?: string;
  japanese: string;
  reading_hiragana?: string;
  english: string;
};

const STUDY_SECTIONS = [
  { href: "/kanji", label: "漢字", sublabel: "Kanji", color: "from-indigo-500 to-violet-500", desc: "Browse by JLPT level with readings & compounds.", chips: true },
  { href: "/words", label: "単語", sublabel: "Words", color: "from-emerald-500 to-teal-500", desc: "Search 20k+ words and hear examples aloud.", chips: true },
  { href: "/kana", label: "かな", sublabel: "Kana", color: "from-sky-500 to-cyan-500", desc: "Master hiragana & katakana charts.", chips: false },
  { href: "/radicals", label: "部首", sublabel: "Radicals", color: "from-amber-500 to-orange-500", desc: "The building blocks inside kanji.", chips: false },
  { href: "/sentences", label: "文", sublabel: "Sentences", color: "from-rose-500 to-pink-500", desc: "Sentences with grammar & vocab breakdowns.", chips: true },
  { href: "/reading", label: "読", sublabel: "Reading", color: "from-fuchsia-500 to-purple-500", desc: "Graded articles with furigana & tap-to-lookup.", chips: true },
] as const;

function dayOfYear(d = new Date()): number {
  const start = new Date(d.getFullYear(), 0, 0);
  const diff = d.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

async function readSceneJson<T>(file: string): Promise<T | null> {
  try {
    const raw = await readFile(path.join(process.cwd(), "public", "scenes", file), "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function fetchApi<T>(pathname: string): Promise<T | null> {
  try {
    const res = await fetch(`${API}${pathname}`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

function pickByDay<T>(items: T[] | null | undefined): T | null {
  if (!items?.length) return null;
  return items[dayOfYear() % items.length];
}

export default async function Home() {
  const [manifest, vocabData, street] = await Promise.all([
    readSceneJson<SceneMeta[]>("index.json"),
    readSceneJson<{ items: PaletteWord[] }>("vocab-index.json"),
    readSceneJson<Scene>("street.json"),
  ]);

  const places: SceneMeta[] = manifest ?? [];
  const vocab: PaletteWord[] = vocabData?.items ?? [];
  const totalWords = vocab.length;

  const totalsByPlace = new Map<string, number>();
  for (const v of vocab) totalsByPlace.set(v.placeId, (totalsByPlace.get(v.placeId) ?? 0) + 1);

  const homePlaces: HomePlace[] = places.map((p) => ({
    id: p.id,
    name: p.name,
    nameJa: p.nameJa,
    background: p.background,
    total: totalsByPlace.get(p.id) ?? 0,
  }));

  const hotspots = (street?.objects ?? []).filter(
    (o) => o.bbox && !(o.bbox[0] === 0 && o.bbox[1] === 0 && o.bbox[2] === 0 && o.bbox[3] === 0),
  );
  const previewObjects = [
    ...PREVIEW_IDS.map((id) => hotspots.find((o) => o.id === id)).filter(Boolean),
    ...hotspots.filter((o) => !PREVIEW_IDS.includes(o.id)),
  ]
    .filter((o): o is NonNullable<typeof o> => Boolean(o))
    .slice(0, 3);

  const [words, sentencesData, readingsData] = await Promise.all([
    fetchApi<Word[]>("/api/v1/words?level=N5&sort=frequency&limit=12"),
    fetchApi<{ items: Sentence[] }>("/api/v1/learning/sentences?level=N5&limit=30"),
    fetchApi<{ items: ReadingSummary[] }>("/api/v1/learning/readings?level=N5&limit=10"),
  ]);
  const todayWord = pickByDay(words);
  const todaySentence = pickByDay(sentencesData?.items);
  const todayReading = pickByDay(readingsData?.items);
  const hasToday = Boolean(todayWord || todaySentence || todayReading);

  return (
    <main className="page-wide">
      {/* Hero: step into Japan */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[rgb(var(--color-brand-light))] via-[rgb(var(--color-bg))] to-[rgb(var(--color-bg-subtle))] px-6 py-10 sm:px-10 sm:py-12">
        <div className="relative z-10 grid items-center gap-8 lg:grid-cols-2">
          <div className="space-y-4 text-center lg:text-left">
            <p className="text-xs font-semibold tracking-widest uppercase text-[rgb(var(--color-brand))]">
              Roji · 路地 — an immersive walk through Japan
            </p>
            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
              Step into Japan.
              <br />
              <span className="bg-gradient-to-r from-[rgb(var(--color-brand))] to-violet-500 bg-clip-text text-transparent">
                Learn its words.
              </span>
            </h1>
            <p className="mx-auto max-w-md text-[rgb(var(--color-fg-muted))] lg:mx-0">
              Walk {places.length || "16"} places — streets, stations, shrines, schools.
              Click anything to learn its word, reading, meaning, and example.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <Link href="/explore" className="btn btn-primary btn-lg">
                Step into Japan →
              </Link>
              <HomeSearch
                places={places.map((p) => ({ id: p.id, name: p.name, nameJa: p.nameJa }))}
                vocab={vocab}
              />
            </div>
            {places.length > 0 && totalWords > 0 && (
              <p className="text-xs text-[rgb(var(--color-fg-subtle))]">
                {places.length} places · {totalWords} words to discover · tap a dot to try it
              </p>
            )}
          </div>

          {street && previewObjects.length > 0 ? (
            <ScenePreview
              sceneId={street.id}
              name={street.name}
              nameJa={street.nameJa}
              width={street.width}
              height={street.height}
              background={street.background}
              objects={previewObjects}
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex aspect-[16/10] items-center justify-center rounded-xl border border-dashed border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] font-serif text-6xl text-[rgb(var(--color-fg-subtle))]"
            >
              路
            </div>
          )}
        </div>
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[rgb(var(--color-brand)/0.15)] blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-violet-400/20 blur-3xl" />
      </section>

      {/* Continue / progress */}
      <div className="mt-8">
        <ContinueCard places={homePlaces} totalWords={totalWords} />
      </div>

      {/* Today rail — hidden gracefully when the API is unreachable */}
      {hasToday && (
        <section aria-label="Today" className="mt-10">
          <h2 className="section-title mb-1">Today</h2>
          <p className="section-desc mb-4">A word, a sentence, and a short read — refreshed daily.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {todayWord && (
              <article className="card space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                  Word of the day
                </p>
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/words/${todayWord.id}`} className="min-w-0 hover:text-[rgb(var(--color-brand))]">
                    <span className="font-serif text-2xl font-bold leading-tight">{todayWord.text}</span>
                    <span className="block text-sm text-[rgb(var(--color-fg-muted))]">{todayWord.reading}</span>
                  </Link>
                  <ListenButton text={todayWord.text} ariaLabel="Listen to word of the day" />
                </div>
                {todayWord.jlpt && <span className={`badge badge-${todayWord.jlpt.toLowerCase()}`}>{todayWord.jlpt}</span>}
                <p className="line-clamp-2 text-sm">{todayWord.meanings.slice(0, 3).join("; ")}</p>
              </article>
            )}
            {todaySentence && (
              <article className="card space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                  Sentence of the day
                </p>
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 font-serif text-base leading-relaxed">{todaySentence.japanese}</p>
                  <ListenButton text={todaySentence.japanese} ariaLabel="Listen to sentence of the day" />
                </div>
                {todaySentence.reading_hiragana && (
                  <p className="text-sm text-[rgb(var(--color-fg-muted))]">{todaySentence.reading_hiragana}</p>
                )}
                <p className="text-sm">{todaySentence.english}</p>
                <Link href="/sentences?level=N5" className="inline-block text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline">
                  More sentences →
                </Link>
              </article>
            )}
            {todayReading && (
              <article className="card space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                  Reading pick
                </p>
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/reading/${encodeURIComponent(todayReading.id)}`} className="min-w-0 hover:text-[rgb(var(--color-brand))]">
                    <span className="font-serif text-base font-bold leading-snug">{todayReading.title_ja}</span>
                    <span className="block text-xs text-[rgb(var(--color-fg-muted))]">{todayReading.title_en}</span>
                  </Link>
                  <ListenButton text={todayReading.title_ja} ariaLabel="Listen to reading title" />
                </div>
                <p className="line-clamp-3 font-serif text-sm leading-relaxed">
                  {todayReading.japanese.replace(/\n+/g, " ")}
                </p>
                <p className="text-[11px] text-[rgb(var(--color-fg-subtle))]">
                  {todayReading.level}
                  {todayReading.est_minutes ? ` · ~${todayReading.est_minutes} min` : ""}
                  {todayReading.has_furigana ? " · furigana" : ""}
                </p>
                <Link href={`/reading/${encodeURIComponent(todayReading.id)}`} className="inline-block text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline">
                  Read →
                </Link>
              </article>
            )}
          </div>
        </section>
      )}

      {/* Places */}
      {places.length > 0 && (
        <section aria-label="Places" className="mt-12">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="section-title">Choose a place</h2>
              <p className="section-desc mt-1">
                {places.length} places · {totalWords} words to discover. Progress saves on this device.
              </p>
            </div>
            <Link href="/explore" className="text-sm font-semibold text-[rgb(var(--color-brand))] hover:underline">
              Open in Explore →
            </Link>
          </div>
          <PlacesGrid places={homePlaces} />
        </section>
      )}

      {/* Study tools (secondary, search-gated in spirit) */}
      <section aria-label="Study tools" className="mt-12">
        <h2 className="section-title mb-1">Study tools</h2>
        <p className="section-desc mb-4">
          Traditional study, on demand — pick a level or start from search (⌘K).
        </p>
        <nav aria-label="Study sections" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {STUDY_SECTIONS.map((s) => (
            <div key={s.href} className="card-interactive group relative overflow-hidden p-0">
              <div
                aria-hidden="true"
                className={`absolute inset-0 bg-gradient-to-br ${s.color} opacity-0 transition-opacity duration-300 group-hover:opacity-10`}
              />
              <div className="relative flex flex-col items-center gap-1.5 px-3 py-5 text-center">
                <Link href={s.href} className="flex flex-col items-center gap-1.5" aria-label={s.sublabel}>
                  <span className={`bg-gradient-to-br ${s.color} bg-clip-text text-4xl font-serif text-transparent`}>
                    {s.label}
                  </span>
                  <span className="text-xs font-medium text-[rgb(var(--color-fg-subtle))]">{s.sublabel}</span>
                </Link>
                <p className="text-[11px] leading-snug text-[rgb(var(--color-fg-muted))]">{s.desc}</p>
                {s.chips && (
                  <span className="mt-1 flex flex-wrap justify-center gap-1">
                    {LEVELS.map((l) => (
                      <Link
                        key={l}
                        href={`${s.href}?level=${l}`}
                        className={`badge badge-${l.toLowerCase()} transition hover:ring-1 hover:ring-[rgb(var(--color-brand))]`}
                        aria-label={`${s.sublabel} ${l}`}
                      >
                        {l}
                      </Link>
                    ))}
                  </span>
                )}
              </div>
            </div>
          ))}
        </nav>
      </section>
    </main>
  );
}
