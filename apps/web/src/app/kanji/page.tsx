import Link from "next/link";
import HomeLink from "@/components/HomeLink";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Kanji = {
  character: string;
  stroke_count: number | null;
  jlpt: string | null;
  meanings_en: string[];
  readings_on: string[];
  readings_kun: string[];
  han_viet?: string[];
};

const LEVELS = ["N5", "N4", "N3", "N2", "N1"] as const;

export default async function KanjiPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string }>;
}) {
  const sp = await searchParams;
  const level = sp.level || "N5";
  const res = await fetch(`${API}/api/v1/kanji?level=${level}&limit=100`, {
    cache: "no-store",
  });
  const kanji: Kanji[] = res.ok ? await res.json() : [];

  return (
    <main className="page">
      <HomeLink />

      <div className="section-header">
        <h1 className="section-title">Kanji</h1>
        <p className="section-desc">
          Browse kanji by JLPT level. Click a character to see full details,
          words, compounds and example sentences.
        </p>
      </div>

      {/* Level tabs */}
      <div className="tab-group mb-6" role="tablist" aria-label="JLPT level">
        {LEVELS.map((l) => (
          <Link
            key={l}
            href={`/kanji?level=${l}`}
            role="tab"
            aria-selected={level === l}
            data-active={level === l}
            className={`tab badge-${l.toLowerCase()} ${level === l ? "ring-2 ring-[rgb(var(--color-brand))]" : ""}`}
          >
            {l}
          </Link>
        ))}
      </div>

      {/* Grid */}
      {kanji.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">漢</span>
          <p className="empty-state-text">No kanji found for {level}.</p>
        </div>
      ) : (
        <div className="kanji-grid">
          {kanji.map((k) => (
            <Link
              key={k.character}
              href={`/kanji/${encodeURIComponent(k.character)}`}
              className="kanji-cell group"
            >
              <span className="kanji-char group-hover:text-[rgb(var(--color-brand))] transition-colors">
                {k.character}
              </span>
              {k.stroke_count != null && (
                <span className="text-[9px] text-[rgb(var(--color-fg-subtle))]">
                  {k.stroke_count}画
                </span>
              )}
              <span className="kanji-meaning">
                {k.meanings_en.slice(0, 2).join(", ")}
              </span>
              {k.han_viet && k.han_viet.length > 0 && (
                <span className="text-[9px] text-[rgb(var(--color-brand))]">
                  {k.han_viet.slice(0, 2).join(", ")}
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
