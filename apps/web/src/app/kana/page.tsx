import HomeLink from "@/components/HomeLink";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Kana = {
  character: string;
  script: string;
  romaji: string;
  type: string;
  stroke_count: number | null;
};

export default async function KanaPage() {
  const res = await fetch(`${API}/api/v1/kana`, { cache: "no-store" });
  const kana: Kana[] = res.ok ? await res.json() : [];
  const hira = kana.filter((k) => k.script === "hiragana");
  const kata = kana.filter((k) => k.script === "katakana");

  const baseHira = hira.filter((k) => k.type === "base");
  const baseKata = kata.filter((k) => k.type === "base");

  return (
    <main className="page">
      <HomeLink />

      <div className="section-header">
        <h1 className="section-title">Japanese Kana</h1>
        <p className="section-desc">
          Master both hiragana and katakana, the two phonetic writing systems of Japanese.
        </p>
      </div>

      {/* Hiragana */}
      <section className="mb-10">
        <h2 className="text-xl font-semibold mb-4 text-[rgb(var(--color-fg))]">
          ひらがな (Hiragana)
        </h2>
        {baseHira.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">あ</span>
            <p className="empty-state-text">No hiragana found.</p>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
            {baseHira.map((k) => (
              <div
                key={k.character}
                className="card-interactive flex flex-col items-center gap-1 p-3 hover:shadow-raised"
              >
                <span className="text-3xl font-serif leading-none">{k.character}</span>
                <span className="text-xs text-[rgb(var(--color-fg-subtle))] font-mono">
                  {k.romaji}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Katakana */}
      <section>
        <h2 className="text-xl font-semibold mb-4 text-[rgb(var(--color-fg))]">
          カタカナ (Katakana)
        </h2>
        {baseKata.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon">ア</span>
            <p className="empty-state-text">No katakana found.</p>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
            {baseKata.map((k) => (
              <div
                key={k.character}
                className="card-interactive flex flex-col items-center gap-1 p-3 hover:shadow-raised"
              >
                <span className="text-3xl font-serif leading-none">{k.character}</span>
                <span className="text-xs text-[rgb(var(--color-fg-subtle))] font-mono">
                  {k.romaji}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
