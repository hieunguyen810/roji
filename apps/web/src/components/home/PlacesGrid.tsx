"use client";

import Link from "next/link";
import { useDiscoveredWords } from "@/lib/useDiscoveredWords";

export type HomePlace = {
  id: string;
  name: string;
  nameJa: string;
  background: string;
  total: number;
};

/** Places grid; per-place discovery counts overlay once localStorage has loaded. */
export default function PlacesGrid({ places }: { places: HomePlace[] }) {
  const { countFor, loaded } = useDiscoveredWords();

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {places.map((p) => {
        const done = loaded ? countFor(p.id) : 0;
        const pct = p.total > 0 && done > 0 ? Math.round((done / p.total) * 100) : 0;
        return (
          <Link
            key={p.id}
            href={`/explore?scene=${encodeURIComponent(p.id)}`}
            className="card-interactive group overflow-hidden p-0"
          >
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-[rgb(var(--color-bg-subtle))]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.background}
                alt={p.name}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
              {loaded && done >= p.total && p.total > 0 && (
                <span className="absolute right-2 top-2 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                  ✓ Complete
                </span>
              )}
            </div>
            <div className="space-y-1.5 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-serif text-lg font-bold leading-tight group-hover:text-[rgb(var(--color-brand))]">
                  {p.nameJa}
                </span>
                <span className="text-xs text-[rgb(var(--color-fg-muted))]">{p.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[rgb(var(--color-border))]">
                  <div
                    className="h-full rounded-full bg-[rgb(var(--color-brand))]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-[rgb(var(--color-fg-muted))]">
                  {loaded ? `${done}/${p.total} discovered` : `${p.total} words`}
                </span>
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
