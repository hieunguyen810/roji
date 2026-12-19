"use client";

import { useState } from "react";
import Link from "next/link";
import ListenButton from "@/components/ListenButton";
import type { SceneObject } from "@roji/shared-types";

type Props = {
  sceneId: string;
  name: string;
  nameJa: string;
  width: number;
  height: number;
  background: string;
  objects: SceneObject[];
};

/**
 * Hero teaser: a real scene background with tappable hotspots.
 * Selecting one shows its vocab card below the image (no portal needed).
 */
export default function ScenePreview({ sceneId, name, nameJa, width, height, background, objects }: Props) {
  const [activeId, setActiveId] = useState<string | null>(objects[0]?.id ?? null);
  const active = objects.find((o) => o.id === activeId) ?? objects[0];

  return (
    <div className="space-y-3">
      <div
        className="relative w-full overflow-hidden rounded-xl border border-[rgb(var(--color-border))] shadow-[var(--shadow-card)]"
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={background}
          alt={name}
          className="absolute inset-0 h-full w-full select-none object-cover"
          draggable={false}
        />
        {objects.map((o) => {
          const [bx, by, bw, bh] = o.bbox;
          const left = ((bx + bw / 2) / width) * 100;
          const top = ((by + bh / 2) / height) * 100;
          const isActive = active?.id === o.id;
          return (
            <button
              key={o.id}
              type="button"
              aria-label={o.label}
              aria-pressed={isActive}
              title={o.label}
              onClick={() => setActiveId(o.id)}
              className={
                "group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white " +
                (isActive
                  ? "border-white bg-white/40 ring-2 ring-white"
                  : "border-white/70 bg-white/15 hover:bg-white/30")
              }
              style={{ left: `${left}%`, top: `${top}%`, width: 40, height: 40 }}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 animate-pulse rounded-full bg-white shadow motion-reduce:animate-none"
              />
              <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 font-serif text-[11px] text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                {o.label}
              </span>
            </button>
          );
        })}
      </div>

      {active ? (
        <div className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface)/0.9)] p-3 text-left shadow-[var(--shadow-card)] backdrop-blur">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="font-serif text-base font-bold">{active.vocab.word}</span>
              <span className="ml-2 text-sm text-[rgb(var(--color-fg-muted))]">
                {active.vocab.reading}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {active.vocab.jlpt && (
                <span className={`badge badge-${active.vocab.jlpt.toLowerCase()}`}>
                  {active.vocab.jlpt}
                </span>
              )}
              <ListenButton text={active.vocab.word} ariaLabel="Listen to word" />
            </div>
          </div>
          <p className="mt-1 text-sm">{active.vocab.meaning}</p>
          <p className="mt-1 flex items-start gap-2 text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
            <span className="min-w-0 flex-1">
              <span className="font-semibold">Example:</span>{" "}
              <span className="font-serif">{active.vocab.example}</span>
            </span>
            <ListenButton text={active.vocab.example} ariaLabel="Listen to example" />
          </p>
          <p className="mt-2 text-right">
            <Link
              href={`/explore?scene=${encodeURIComponent(sceneId)}`}
              className="text-xs font-semibold text-[rgb(var(--color-brand))] hover:underline"
            >
              Explore {nameJa} ({name}) →
            </Link>
          </p>
        </div>
      ) : null}
    </div>
  );
}
