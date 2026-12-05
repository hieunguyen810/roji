"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import RubyText from "./RubyText";
import type { LookupDictionary, Scene, SceneMeta } from "@roji/shared-types";

type Tab = "words" | "errands" | "story";

const DEFAULT_SCENE = "street";
const TRANSITION_MS = 180;

export default function ExploreView() {
  const [manifest, setManifest] = useState<SceneMeta[] | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [sceneId, setSceneId] = useState(DEFAULT_SCENE);
  const [scene, setScene] = useState<Scene | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("words");
  const [openErrand, setOpenErrand] = useState<number | null>(null);
  const [showFurigana, setShowFurigana] = useState(true);
  const [dictionary, setDictionary] = useState<LookupDictionary>({});
  const [activeHotspot, setActiveHotspot] = useState<string | null>(null);
  const [hotspotPopover, setHotspotPopover] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  } | null>(null);
  const hotspotPopoverRef = useRef<HTMLDivElement>(null);
  const [navigating, setNavigating] = useState(false);
  const navTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const urlReady = useRef(false);

  const closeHotspot = useCallback(() => {
    setActiveHotspot(null);
    setHotspotPopover(null);
  }, []);

  const sceneMeta = manifest?.find((s) => s.id === sceneId);
  const sceneSrc = sceneMeta?.src;

  useEffect(() => {
    let cancelled = false;
    fetch("/scenes/index.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: SceneMeta[]) => {
        if (!cancelled) setManifest(data);
      })
      .catch((e) => {
        if (!cancelled) setManifestError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Deep link: ?scene=<id> picks the starting place.
  useEffect(() => {
    if (!manifest) return;
    const requested = new URLSearchParams(window.location.search).get("scene");
    if (requested && manifest.some((s) => s.id === requested)) {
      const url = new URL(window.location.href);
      url.searchParams.set("scene", requested);
      window.history.replaceState({ rojiScene: requested }, "", url);
      setSceneId(requested);
    }
  }, [manifest]);

  // Keep the address bar in sync so reload, share and Back work while walking.
  useEffect(() => {
    if (!urlReady.current) {
      urlReady.current = true;
      return;
    }
    const url = new URL(window.location.href);
    if (url.searchParams.get("scene") === sceneId) return;
    url.searchParams.set("scene", sceneId);
    window.history.pushState({ rojiScene: sceneId }, "", url);
  }, [sceneId]);

  useEffect(() => {
    function onPopState() {
      const requested = new URLSearchParams(window.location.search).get("scene");
      setSceneId(requested || DEFAULT_SCENE);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    return () => {
      if (navTimer.current) clearTimeout(navTimer.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/scenes/dictionary.json")
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: { entries?: LookupDictionary }) => {
        if (!cancelled) setDictionary(data.entries ?? {});
      })
      .catch(() => {
        if (!cancelled) setDictionary({});
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!sceneSrc) return;
    setScene(null);
    setError(null);
    setTab("words");
    setOpenErrand(null);
    closeHotspot();
    let cancelled = false;
    fetch(sceneSrc)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: Scene) => {
        if (!cancelled) setScene(data);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [sceneSrc, closeHotspot]);

  useEffect(() => {
    if (!activeHotspot) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeHotspot();
    }
    function onPointerDown(e: MouseEvent) {
      if (hotspotPopoverRef.current?.contains(e.target as Node)) return;
      closeHotspot();
    }
    function dismiss() {
      closeHotspot();
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [activeHotspot, closeHotspot]);

  const goTo = useCallback(
    (target: string) => {
      if (target === sceneId || navigating) return;
      closeHotspot();
      setNavigating(true);
      navTimer.current = setTimeout(() => {
        setSceneId(target);
        setNavigating(false);
        navTimer.current = null;
      }, TRANSITION_MS);
    },
    [sceneId, navigating, closeHotspot]
  );

  function speak(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.rate = 0.9;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  if (manifestError) {
    return <div className="empty-state text-sm">Failed to load places: {manifestError}</div>;
  }
  if (!manifest) {
    return <div className="empty-state text-sm">Loading places…</div>;
  }

  const allDialogue: { speaker: string; ja: string; en?: string }[] = [];
  scene?.objects.forEach((o) => {
    o.vocab.dialogue?.forEach((d) => allDialogue.push(d));
  });

  const hotspots = (scene?.objects || []).filter(
    (o) => o.bbox && !(o.bbox[0] === 0 && o.bbox[1] === 0 && o.bbox[2] === 0 && o.bbox[3] === 0)
  );
  const connections = scene?.connections ?? [];
  const activeObject = scene?.objects.find((o) => o.id === activeHotspot);
  const nameFor = (id: string) => manifest.find((s) => s.id === id)?.name ?? id;
  const nameJaFor = (id: string) => manifest.find((s) => s.id === id)?.nameJa ?? id;

  function openHotspot(id: string, element: HTMLElement) {
    const rect = element.getBoundingClientRect();
    const width = 240; // w-60
    const estimatedHeight = 200;
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const spaceAbove = rect.top - 16;
    const below = spaceBelow >= estimatedHeight || spaceBelow >= spaceAbove;
    const top = below ? rect.bottom + 8 : Math.max(8, rect.top - estimatedHeight - 8);
    const maxHeight = below
      ? Math.max(120, window.innerHeight - top - 8)
      : Math.max(120, rect.top - 8);
    const left = Math.max(
      8,
      Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8)
    );
    setHotspotPopover({ top, left, maxHeight });
    setActiveHotspot(id);
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      {/* Left: scene chooser (fast travel) */}
      <aside className="lg:w-56 shrink-0">
        <div className="card space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
            Choose a place
          </p>
          <ul className="space-y-1">
            {manifest.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={navigating}
                  onClick={() => goTo(s.id)}
                  className={
                    "w-full rounded-md px-3 py-2 text-left text-sm transition disabled:opacity-60 " +
                    (s.id === sceneId
                      ? "bg-[rgb(var(--color-brand-light))] text-[rgb(var(--color-brand))] font-semibold"
                      : "hover:bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg))]")
                  }
                >
                  <span className="block font-serif">{s.nameJa}</span>
                  <span className="text-xs text-[rgb(var(--color-fg-muted))]">{s.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Center: scene image with vocab + exit hotspots */}
      <main className="flex-1 min-w-0">
        {error && (
          <div className="flex h-64 items-center justify-center text-sm text-[rgb(var(--color-danger))]">
            Failed to load scene: {error}
          </div>
        )}
        {!error && !scene && (
          <div className="flex h-64 items-center justify-center text-sm text-[rgb(var(--color-fg-muted))]">
            Loading scene…
          </div>
        )}
        {scene && (
          <div
            key={scene.id}
            className={
              "scene-enter space-y-3 transition-opacity duration-200 motion-reduce:transition-none " +
              (navigating ? "pointer-events-none opacity-0" : "opacity-100")
            }
          >
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="text-xl font-bold">{scene.nameJa}</h2>
                <p className="text-xs text-[rgb(var(--color-fg-muted))]">{scene.name}</p>
              </div>
            </div>

            {connections.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[rgb(var(--color-fg-subtle))]">Nearby</span>
                {connections.map((c) => (
                  <button
                    key={c.to}
                    type="button"
                    disabled={navigating}
                    onClick={() => goTo(c.to)}
                    title={`Go to ${nameFor(c.to)}`}
                    className="rounded-full border border-[rgb(var(--color-border))] px-2 py-0.5 text-xs text-[rgb(var(--color-fg-muted))] transition hover:border-[rgb(var(--color-brand))] hover:text-[rgb(var(--color-brand))] disabled:opacity-60"
                  >
                    → <span className="font-serif">{nameJaFor(c.to)}</span>
                  </button>
                ))}
              </div>
            )}

            <div
              className="relative w-full overflow-hidden rounded-xl border border-[rgb(var(--color-border))] shadow-[var(--shadow-card)]"
              style={{ aspectRatio: `${scene.width} / ${scene.height}` }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={scene.background}
                alt={scene.name}
                className="absolute inset-0 h-full w-full object-cover select-none"
                draggable={false}
                onClick={closeHotspot}
              />
              {hotspots.map((o) => {
                const [bx, by, bw, bh] = o.bbox;
                const left = ((bx + bw / 2) / scene.width) * 100;
                const top = ((by + bh / 2) / scene.height) * 100;
                const widthPct = (bw / scene.width) * 100;
                const heightPct = (bh / scene.height) * 100;
                const open = activeHotspot === o.id;
                return (
                  <Fragment key={o.id}>
                    <button
                      type="button"
                      aria-label={o.label}
                      aria-expanded={open}
                      title={o.label}
                      disabled={navigating}
                      onClick={(e) =>
                        open ? closeHotspot() : openHotspot(o.id, e.currentTarget)
                      }
                      className={
                        "group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border border-white/60 bg-white/10 transition hover:border-white hover:bg-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 " +
                        (open ? "border-white bg-white/30 ring-2 ring-white" : "")
                      }
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        width: `max(${widthPct}%, 28px)`,
                        height: `max(${heightPct}%, 28px)`,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-white/90 shadow transition-transform group-hover:scale-125 group-focus:scale-125"
                      />
                      <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 font-serif text-[11px] text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                        {o.label}
                      </span>
                    </button>
                  </Fragment>
                );
              })}

              {connections.map((c) => {
                const [bx, by, bw, bh] = c.bbox;
                const left = ((bx + bw / 2) / scene.width) * 100;
                const top = ((by + bh / 2) / scene.height) * 100;
                const widthPct = (bw / scene.width) * 100;
                const heightPct = (bh / scene.height) * 100;
                return (
                  <button
                    key={c.to}
                    type="button"
                    disabled={navigating}
                    onClick={() => goTo(c.to)}
                    aria-label={`Go to ${nameFor(c.to)}`}
                    title={`${c.label} — go to ${nameFor(c.to)}`}
                    className="group absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border border-dashed border-emerald-300/80 bg-emerald-950/45 text-sm font-bold text-white shadow transition hover:border-emerald-100 hover:bg-emerald-700/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 disabled:opacity-60 motion-reduce:transition-none"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      width: `max(${widthPct}%, 28px)`,
                      height: `max(${heightPct}%, 28px)`,
                    }}
                  >
                    <span aria-hidden="true">→</span>
                    <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/75 px-1.5 py-0.5 font-serif text-[11px] text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                      {c.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Right: activity panel */}
      <aside className="lg:w-96 shrink-0">
        <div className="card space-y-3 lg:sticky lg:top-4">
          {/* tabs */}
          <div className="flex gap-1 border-b border-[rgb(var(--color-border))] pb-2">
            {(["words", "errands", "story"] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={
                  "rounded-md px-3 py-1.5 text-xs font-semibold transition " +
                  (tab === t
                    ? "bg-[rgb(var(--color-brand-light))] text-[rgb(var(--color-brand))]"
                    : "text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-bg-subtle))]")
                }
              >
                {t === "words" && "Words"}
                {t === "errands" && "Errands"}
                {t === "story" && "Story"}
              </button>
            ))}
          </div>

          {/* Reading aids: furigana toggle + tap-to-lookup hint */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowFurigana((v) => !v)}
              aria-pressed={showFurigana}
              className={
                "rounded-md px-2 py-1 text-xs font-semibold transition " +
                (showFurigana
                  ? "bg-[rgb(var(--color-brand-light))] text-[rgb(var(--color-brand))]"
                  : "text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-bg-subtle))]")
              }
            >
              <span className="font-serif">あ</span> Furigana {showFurigana ? "on" : "off"}
            </button>
            <span className="text-[11px] text-[rgb(var(--color-fg-subtle))]">
              Tap any word for its reading and meaning
            </span>
          </div>

          {tab === "words" && (
            <div className="space-y-3">
              {scene?.objects.map((o) => (
                <div key={o.id} className="rounded-md border border-[rgb(var(--color-border))] p-3 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-lg font-serif font-bold">{o.vocab.word}</span>
                      <span className="ml-2 text-sm text-[rgb(var(--color-fg-muted))]">
                        {o.vocab.reading}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`badge badge-${o.vocab.jlpt.toLowerCase()}`}>
                        {o.vocab.jlpt}
                      </span>
                      <button
                        type="button"
                        onClick={() => speak(o.vocab.word)}
                        className="btn btn-ghost btn-sm"
                        aria-label="Play word"
                      >
                        🔊
                      </button>
                    </div>
                  </div>
                  <p className="text-sm">{o.vocab.meaning}</p>
                  <p className="text-xs text-[rgb(var(--color-fg-muted))]">
                    <span className="font-semibold">Example:</span>{" "}
                    <RubyText
                      text={o.vocab.example}
                      segments={o.vocab.exampleFurigana}
                      dictionary={dictionary}
                      showFurigana={showFurigana}
                      onSpeak={speak}
                    />
                  </p>
                  {o.vocab.examples && o.vocab.examples.length > 0 && (
                    <ul className="space-y-1 text-xs text-[rgb(var(--color-fg-muted))]">
                      {o.vocab.examples.map((ex, i) => (
                        <li key={i} className="flex items-start gap-1">
                          <button
                            type="button"
                            onClick={() => speak(ex)}
                            className="shrink-0"
                            aria-label="Play example"
                          >
                            🔊
                          </button>
                          <RubyText
                            text={ex}
                            segments={o.vocab.examplesFurigana?.[i]}
                            dictionary={dictionary}
                            showFurigana={showFurigana}
                            onSpeak={speak}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {o.vocab.dialogue && o.vocab.dialogue.length > 0 && (
                    <div className="space-y-1 rounded-md bg-[rgb(var(--color-bg-subtle))] p-2 text-xs">
                      {o.vocab.dialogue.map((line, i) => (
                        <div key={i} className="flex gap-2">
                          <span className="shrink-0 font-semibold text-[rgb(var(--color-brand))]">
                            {line.speaker}:
                          </span>
                          <span className="flex-1 font-serif">{line.ja}</span>
                          <button
                            type="button"
                            onClick={() => speak(line.ja)}
                            className="shrink-0"
                            aria-label="Play line"
                          >
                            🔊
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {o.vocab.notes && (
                    <p className="text-xs italic text-[rgb(var(--color-fg-muted))]">
                      {o.vocab.notes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === "errands" && (
            <div className="space-y-2 text-sm">
              {(scene?.errands && scene.errands.length > 0 ? scene.errands : [
                { text: "Explore this place and note new words." },
                { text: "Listen to the dialogue and repeat after it." },
                { text: "Try using one new word in a sentence." },
              ]).map((raw, i) => {
                const e = typeof raw === "string" ? { text: raw } : raw;
                const isOpen = openErrand === i;
                return (
                  <div key={i} className="rounded-md bg-[rgb(var(--color-bg-subtle))]">
                    <button
                      type="button"
                      onClick={() => setOpenErrand(isOpen ? null : i)}
                      className="flex w-full items-start gap-2 p-2 text-left"
                    >
                      <span className="shrink-0 font-bold text-[rgb(var(--color-brand))]">
                        {i + 1}.
                      </span>
                      <span className="flex-1">{e.text}</span>
                      {e.dialogue && e.dialogue.length > 0 && (
                        <span className="shrink-0 text-xs text-[rgb(var(--color-fg-subtle))]">
                          {isOpen ? "▲" : "▼"}
                        </span>
                      )}
                    </button>
                    {isOpen && e.dialogue && e.dialogue.length > 0 && (
                      <div className="space-y-2 border-t border-[rgb(var(--color-border))] p-2">
                        {e.dialogue.map((line, j) => (
                          <div key={j} className="flex gap-2">
                            <span className="shrink-0 font-semibold text-[rgb(var(--color-brand))]">
                              {line.speaker}:
                            </span>
                            <div className="flex-1">
                              <p className="font-serif">{line.ja}</p>
                              {line.en && (
                                <p className="text-xs text-[rgb(var(--color-fg-muted))]">{line.en}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => speak(line.ja)}
                              className="shrink-0 text-xs"
                              aria-label="Play line"
                            >
                              🔊
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === "story" && (
            <div className="space-y-3 text-sm leading-relaxed">
              {(scene?.story
                ? Array.isArray(scene.story)
                  ? scene.story
                  : [scene.story]
                : [
                    "You arrive at this place for the first time. Look around, listen, and learn the words people use here.",
                  ]
              ).map((paragraph, i) => (
                <p key={i}>
                  <RubyText
                    text={paragraph}
                    segments={scene?.storyFurigana?.[i]}
                    dictionary={dictionary}
                    showFurigana={showFurigana}
                    onSpeak={speak}
                  />
                </p>
              ))}
            </div>
          )}
        </div>
      </aside>

      {activeObject && hotspotPopover && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={hotspotPopoverRef}
            role="dialog"
            aria-label={activeObject.vocab.word}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: hotspotPopover.top,
              left: hotspotPopover.left,
              width: 240,
              maxHeight: hotspotPopover.maxHeight,
              overflowY: "auto",
            }}
            className="z-50 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 text-left shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-serif text-base font-bold">{activeObject.vocab.word}</p>
                <p className="text-xs text-[rgb(var(--color-fg-muted))]">
                  {activeObject.vocab.reading}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {activeObject.vocab.jlpt && (
                  <span className={`badge badge-${activeObject.vocab.jlpt.toLowerCase()}`}>
                    {activeObject.vocab.jlpt}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => speak(activeObject.vocab.word)}
                  className="btn btn-ghost btn-sm px-1.5"
                  aria-label="Play word"
                >
                  🔊
                </button>
                <button
                  type="button"
                  onClick={closeHotspot}
                  className="px-1 text-xs text-[rgb(var(--color-fg-subtle))] hover:text-[rgb(var(--color-fg))]"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-xs">{activeObject.vocab.meaning}</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[rgb(var(--color-fg-muted))]">
              <RubyText
                text={activeObject.vocab.example}
                segments={activeObject.vocab.exampleFurigana}
                dictionary={dictionary}
                showFurigana={showFurigana}
                onSpeak={speak}
              />
            </p>
          </div>,
          document.body
        )}
    </div>
  );
}
