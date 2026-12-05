"use client";

import { useState } from "react";
import ExploreView from "@/components/ExploreView";
import TopicsView from "@/components/TopicsView";
import GalleryView from "@/components/GalleryView";

export default function ExploreTabs() {
  const [mode, setMode] = useState<"places" | "topics" | "gallery">("places");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-[rgb(var(--color-border))] pb-2">
        <button
          type="button"
          onClick={() => setMode("places")}
          className={
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all " +
            (mode === "places"
              ? "bg-[rgb(var(--color-brand))] text-white shadow-md"
              : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
          }
        >
          🏙️ Places
        </button>
        <button
          type="button"
          onClick={() => setMode("topics")}
          className={
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all " +
            (mode === "topics"
              ? "bg-[rgb(var(--color-brand))] text-white shadow-md"
              : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
          }
        >
          📚 Topics
        </button>
        <button
          type="button"
          onClick={() => setMode("gallery")}
          className={
            "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all " +
            (mode === "gallery"
              ? "bg-[rgb(var(--color-brand))] text-white shadow-md"
              : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
          }
        >
          🖼️ Gallery
        </button>
      </div>
      {mode === "places" ? (
        <ExploreView />
      ) : mode === "topics" ? (
        <TopicsView />
      ) : (
        <GalleryView />
      )}
    </div>
  );
}
