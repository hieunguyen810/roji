"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useDiscoveredWords } from "@/lib/useDiscoveredWords";
import { useSavedWords } from "@/lib/useSavedWords";
import type { HomePlace } from "./PlacesGrid";

/**
 * "Continue your walk" strip. Renders a skeleton until both localStorage
 * hooks have loaded so server and first client render always match.
 */
export default function ContinueCard({
  places,
  totalWords,
}: {
  places: HomePlace[];
  totalWords: number;
}) {
  const { countFor, loaded: discoveredLoaded } = useDiscoveredWords();
  const { saved, loaded: savedLoaded } = useSavedWords();
  const [lastSceneId, setLastSceneId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("roji:last-scene");
      if (raw && places.some((p) => p.id === raw)) setLastSceneId(raw);
    } catch {
      // Ignore unavailable storage.
    }
  }, [places]);

  if (!discoveredLoaded || !savedLoaded) {
    return (
      <section aria-label="Your progress" className="card">
        <div className="h-5 w-40 animate-pulse rounded bg-[rgb(var(--color-bg-subtle))]" aria-hidden="true" />
        <div className="mt-3 h-4 w-64 max-w-full animate-pulse rounded bg-[rgb(var(--color-bg-subtle))]" aria-hidden="true" />
      </section>
    );
  }

  const totalDiscovered = places.reduce((sum, p) => sum + countFor(p.id), 0);
  const visited = places.filter((p) => countFor(p.id) > 0).length;
  const lastPlace = lastSceneId ? places.find((p) => p.id === lastSceneId) : undefined;
  const hasProgress = totalDiscovered > 0 || saved.length > 0 || lastPlace;
  const pct = totalWords > 0 ? Math.round((totalDiscovered / totalWords) * 100) : 0;
  const recentSaved = saved.slice(0, 3);

  return (
    <section aria-label="Your progress" className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">
            {hasProgress ? "Continue your walk" : "Start your walk"}
          </h2>
          <p className="mt-0.5 text-sm text-[rgb(var(--color-fg-muted))]">
            {hasProgress
              ? `You've discovered ${totalDiscovered} of ${totalWords} words across ${visited} place${visited === 1 ? "" : "s"}.`
              : `Tap objects in ${places.length} places to discover ${totalWords} words.`}
          </p>
        </div>
        {lastPlace ? (
          <Link
            href={`/explore?scene=${encodeURIComponent(lastPlace.id)}`}
            className="btn btn-primary btn-sm whitespace-nowrap"
          >
            Continue in <span className="font-serif">{lastPlace.nameJa}</span> →
          </Link>
        ) : (
          <Link href="/explore" className="btn btn-primary btn-sm whitespace-nowrap">
            Step into Japan →
          </Link>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-[rgb(var(--color-border))]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={totalWords}
          aria-valuenow={totalDiscovered}
          aria-label="Words discovered"
        >
          <div
            className="h-full rounded-full bg-[rgb(var(--color-brand))] transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="shrink-0 text-xs tabular-nums text-[rgb(var(--color-fg-muted))]">
          {totalDiscovered}/{totalWords} · {pct}%
        </span>
      </div>

      {saved.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-[rgb(var(--color-fg-muted))]">
            ★ {saved.length} saved word{saved.length === 1 ? "" : "s"}
            {recentSaved.length > 0 ? " — recent:" : ""}
          </span>
          {recentSaved.map((w) => (
            <span
              key={w.word}
              className="rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] px-2 py-0.5"
            >
              <span className="font-serif font-semibold">{w.word}</span>
              {w.reading ? <span className="text-[rgb(var(--color-fg-muted))]"> · {w.reading}</span> : null}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
