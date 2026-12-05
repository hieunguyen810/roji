import HomeLink from "@/components/HomeLink";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

type Radical = {
  character: string;
  strokes: number | null;
  classical_number: number | null;
  meaning: string | null;
};

export default async function RadicalsPage() {
  const res = await fetch(`${API}/api/v1/radicals`, { cache: "no-store" });
  const radicals: Radical[] = res.ok ? await res.json() : [];

  return (
    <main className="page">
      <HomeLink />

      <div className="section-header">
        <h1 className="section-title">Kanji Radicals</h1>
        <p className="section-desc">
          Learn the fundamental building blocks that make up kanji characters.
        </p>
      </div>

      {radicals.length === 0 ? (
        <div className="empty-state">
          <span className="empty-state-icon">部</span>
          <p className="empty-state-text">No radicals found.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8">
          {radicals.map((r) => (
            <div
              key={r.character}
              className="card-interactive flex flex-col items-center gap-1 p-3 group hover:shadow-raised"
            >
              <span className="text-3xl font-serif leading-none group-hover:text-[rgb(var(--color-brand))]">
                {r.character}
              </span>
              <div className="flex flex-col items-center gap-0.5 text-center">
                {r.classical_number != null && (
                  <span className="text-[10px] font-semibold text-[rgb(var(--color-fg-subtle))]">
                    No. {r.classical_number}
                  </span>
                )}
                {r.strokes != null && (
                  <span className="text-[10px] text-[rgb(var(--color-fg-subtle))]">
                    {r.strokes}画
                  </span>
                )}
              </div>
              {r.meaning && (
                <span className="text-[9px] text-[rgb(var(--color-fg-subtle))] line-clamp-2">
                  {r.meaning}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
