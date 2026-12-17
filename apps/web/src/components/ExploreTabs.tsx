"use client";

import { useCallback, useEffect, useState } from "react";
import ExploreView from "@/components/ExploreView";
import TopicsView from "@/components/TopicsView";
import GalleryView from "@/components/GalleryView";

type Mode = "places" | "topics" | "gallery";

const MODES: Mode[] = ["places", "topics", "gallery"];

export default function ExploreTabs() {
  const [mode, setMode] = useState<Mode>("places");
  const [ready, setReady] = useState(false);
  const [galleryOpenRequest, setGalleryOpenRequest] = useState<{
    id: string;
    nonce: number;
  } | null>(null);

  // Deep link: ?tab=places|topics|gallery picks the starting tab.
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab && (MODES as string[]).includes(tab)) setMode(tab as Mode);
    setReady(true);
  }, []);

  // Keep the address bar in sync (other components manage their own params).
  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", mode);
    window.history.replaceState({}, "", url);
  }, [ready, mode]);

  // Related-gallery chips in the map/timeline: switch to Gallery and open the item.
  const openGalleryItem = useCallback((id: string) => {
    setMode("gallery");
    setGalleryOpenRequest((prev) => ({ id, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const tabs: { id: Mode; label: string; icon: string }[] = [
    { id: "places", label: "Places", icon: "🏙️" },
    { id: "topics", label: "Topics", icon: "📚" },
    { id: "gallery", label: "Gallery", icon: "🖼️" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-[rgb(var(--color-border))] pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={mode === t.id}
            onClick={() => setMode(t.id)}
            className={
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-all " +
              (mode === t.id
                ? "bg-[rgb(var(--color-brand))] text-white shadow-md"
                : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
            }
          >
            <span aria-hidden="true">{t.icon}</span> {t.label}
          </button>
        ))}
      </div>
      {mode === "places" ? (
        <ExploreView />
      ) : mode === "topics" ? (
        <TopicsView onSelectGallery={openGalleryItem} />
      ) : (
        <GalleryView openRequest={galleryOpenRequest} />
      )}
    </div>
  );
}
