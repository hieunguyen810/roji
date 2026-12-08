"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { speakJapanese } from "@/lib/speech";
import { useDiscoveredWords } from "@/lib/useDiscoveredWords";
import CommandPalette, { type PaletteWord } from "./CommandPalette";
import RubyText from "./RubyText";
import SceneMinimap, {
  type MapDistrict,
  type MapEdge,
  type MapLandmark,
  type MapNode,
  type MapPark,
  type MapPoint,
  type MapRect,
  type MapTransit,
} from "./SceneMinimap";
import type { Errand, LookupDictionary, Scene, SceneMeta } from "@roji/shared-types";

type Tab = "words" | "errands" | "story";

const DEFAULT_SCENE = "street";
const TRANSITION_MS = 180;

const FALLBACK_ERRANDS: Errand[] = [
  { text: "Find something new in this place and learn its name." },
  { text: "Listen to a conversation and repeat it out loud." },
  { text: "Use one new word in a sentence of your own." },
];

export default function ExploreView() {
  const [manifest, setManifest] = useState<SceneMeta[] | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [sceneId, setSceneId] = useState(DEFAULT_SCENE);
  const [scene, setScene] = useState<Scene | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("words");
  const [openDialogues, setOpenDialogues] = useState<Set<number>>(new Set());
  const [doneErrands, setDoneErrands] = useState<Set<number>>(new Set());
  const [errandsLoaded, setErrandsLoaded] = useState(false);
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
  const { discovered, markDiscovered, countFor } = useDiscoveredWords();
  const [mapNodes, setMapNodes] = useState<MapNode[]>([]);
  const [mapEdges, setMapEdges] = useState<MapEdge[]>([]);
  const [mapDistricts, setMapDistricts] = useState<MapDistrict[]>([]);
  const [mapParks, setMapParks] = useState<MapPark[]>([]);
  const [mapBlocks, setMapBlocks] = useState<MapRect[]>([]);
  const [mapLandmarks, setMapLandmarks] = useState<MapLandmark[]>([]);
  const [mapMinorRoads, setMapMinorRoads] = useState<MapPoint[][]>([]);
  const [mapBridges, setMapBridges] = useState<MapPoint[]>([]);
  const [mapTransit, setMapTransit] = useState<MapTransit[]>([]);
  const [mapRoads, setMapRoads] = useState<MapPoint[][]>([]);
  const [mapRiver, setMapRiver] = useState<MapPoint[]>([]);
  const [mapRail, setMapRail] = useState<MapPoint[]>([]);
  const [vocabIndex, setVocabIndex] = useState<PaletteWord[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const pendingHotspot = useRef<string | null>(null);

  const closeHotspot = useCallback(() => {
    setActiveHotspot(null);
    setHotspotPopover(null);
  }, []);

  const openHotspot = useCallback((id: string, element: HTMLElement) => {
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
    markDiscovered(sceneId, id);
  }, [markDiscovered, sceneId]);

  const focusHotspot = useCallback(
    (id: string) => {
      const element = document.getElementById(`roji-hotspot-${id}`);
      if (!element) return;
      element.scrollIntoView({ block: "center" });
      openHotspot(id, element);
    },
    [openHotspot]
  );

  // Errand check-offs are local-first, one checklist per place.
  const errandKey = `roji:errands:${sceneId}`;
  useEffect(() => {
    setErrandsLoaded(false);
    try {
      const raw = window.localStorage.getItem(errandKey);
      const saved = raw ? JSON.parse(raw) : [];
      setDoneErrands(new Set(Array.isArray(saved) ? saved : []));
    } catch {
      setDoneErrands(new Set());
    }
    setErrandsLoaded(true);
  }, [errandKey]);

  useEffect(() => {
    if (!errandsLoaded) return;
    try {
      window.localStorage.setItem(errandKey, JSON.stringify([...doneErrands]));
    } catch {
      // Ignore quota / privacy-mode errors.
    }
  }, [doneErrands, errandsLoaded, errandKey]);

  function toggleErrand(index: number) {
    setDoneErrands((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function toggleDialogue(index: number) {
    setOpenDialogues((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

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

  // Minimap graph and palette index are tiny static files.
  useEffect(() => {
    let cancelled = false;
    Promise.all([fetch("/scenes/map.json"), fetch("/scenes/vocab-index.json")])
      .then(async ([mapRes, vocabRes]) => {
        if (!mapRes.ok || !vocabRes.ok) throw new Error("HTTP error");
        const map = await mapRes.json();
        const vocab = await vocabRes.json();
        if (cancelled) return;
        setMapNodes(map.nodes ?? []);
        setMapEdges(map.edges ?? []);
        setMapDistricts(map.districts ?? []);
        setMapParks(map.parks ?? []);
        setMapBlocks(map.blocks ?? []);
        setMapLandmarks(map.landmarks ?? []);
        setMapMinorRoads(map.minorRoads ?? []);
        setMapBridges(map.bridges ?? []);
        setMapTransit(map.transit ?? []);
        setMapRoads(map.roads ?? []);
        setMapRiver(map.river ?? []);
        setMapRail(map.rail ?? []);
        setVocabIndex(vocab.items ?? []);
      })
      .catch(() => {
        // The rest of the page works without these extras.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!scene) return;
    const id = pendingHotspot.current;
    if (!id) return;
    pendingHotspot.current = null;
    window.requestAnimationFrame(() => focusHotspot(id));
  }, [scene, focusHotspot]);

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
    setOpenDialogues(new Set());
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

  function openPaletteWord(placeId: string, objectId: string) {
    setPaletteOpen(false);
    if (placeId === sceneId) {
      focusHotspot(objectId);
      return;
    }
    pendingHotspot.current = objectId;
    goTo(placeId);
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
  const errands: Errand[] = (scene?.errands?.length ? scene.errands : FALLBACK_ERRANDS).map((e) =>
    typeof e === "string" ? { text: e } : e
  );
  const doneCount = errands.filter((_, i) => doneErrands.has(i)).length;
  const hasDialogues = errands.some((e) => (e.dialogue?.length ?? 0) > 0);
  const activeObject = scene?.objects.find((o) => o.id === activeHotspot);
  const nameFor = (id: string) => manifest.find((s) => s.id === id)?.name ?? id;
  const nameJaFor = (id: string) => manifest.find((s) => s.id === id)?.nameJa ?? id;

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
      {/* Center: scene image with vocab + exit hotspots */}
      <main className="min-w-0 flex-1">
        {/* Mobile / tablet fast travel; desktop uses the map button in the header. */}
        <details className="card mb-3 lg:hidden">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
            Choose a place <span className="font-normal normal-case tracking-normal">({manifest.length})</span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {manifest.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={navigating}
                onClick={() => goTo(s.id)}
                className={
                  "rounded-full border px-2.5 py-1 text-xs transition disabled:opacity-60 " +
                  (s.id === sceneId
                    ? "border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))] font-semibold text-[rgb(var(--color-brand))]"
                    : "border-[rgb(var(--color-border))] text-[rgb(var(--color-fg-muted))] hover:border-[rgb(var(--color-brand))]")
                }
              >
                <span className="font-serif">{s.nameJa}</span>
              </button>
            ))}
          </div>
        </details>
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
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[rgb(var(--color-fg-subtle))]">
                  Now exploring
                </p>
                <h2 className="text-2xl font-bold">{scene.nameJa}</h2>
                <p className="text-xs text-[rgb(var(--color-fg-muted))]">{scene.name}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {mapNodes.length > 0 && (
                  <SceneMinimap
                    nodes={mapNodes}
                    edges={mapEdges}
                    districts={mapDistricts}
                    parks={mapParks}
                    blocks={mapBlocks}
                    landmarks={mapLandmarks}
                    minorRoads={mapMinorRoads}
                    bridges={mapBridges}
                    transit={mapTransit}
                    roads={mapRoads}
                    river={mapRiver}
                    rail={mapRail}
                    discovered={discovered}
                    currentId={sceneId}
                    onTravel={goTo}
                    disabled={navigating}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="btn btn-ghost btn-sm gap-1.5"
                >
                  <span aria-hidden="true" className="text-sm leading-none">
                    ⌕
                  </span>
                  Search
                  <kbd className="ml-0.5 rounded border border-[rgb(var(--color-border))] px-1 text-[10px] text-[rgb(var(--color-fg-subtle))]">
                    ⌘K
                  </kbd>
                </button>
                <span className="rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2.5 py-1 text-[11px] text-[rgb(var(--color-fg-muted))]">
                  {countFor(sceneId)}/{hotspots.length} discovered
                </span>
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
                      id={`roji-hotspot-${o.id}`}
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
      <aside className="shrink-0 lg:w-[360px] xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:w-[420px] xl:overflow-y-auto">
        <div className="card space-y-3">
          {/* tabs */}
          <div
            role="tablist"
            aria-label="Activity"
            className="grid grid-cols-3 gap-1 rounded-lg bg-[rgb(var(--color-bg-subtle))] p-1"
          >
            {(["words", "errands", "story"] as Tab[]).map((t) => {
              const active = tab === t;
              const count =
                t === "words" ? (scene?.objects.length ?? 0) : t === "errands" ? errands.length : null;
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t)}
                  className={
                    "flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-semibold transition " +
                    (active
                      ? "bg-[rgb(var(--color-surface))] text-[rgb(var(--color-brand))] shadow-[var(--shadow-card)]"
                      : "text-[rgb(var(--color-fg-muted))] hover:text-[rgb(var(--color-fg))]")
                  }
                >
                  <span>{t === "words" ? "Words" : t === "errands" ? "Errands" : "Story"}</span>
                  {count !== null && (
                    <span
                      className={
                        "rounded-full px-1.5 text-[10px] tabular-nums " +
                        (active
                          ? "bg-[rgb(var(--color-brand-light))]"
                          : "border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]")
                      }
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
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
                        onClick={() => speakJapanese(o.vocab.word)}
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
                      onSpeak={speakJapanese}
                    />
                  </p>
                  {o.vocab.examples && o.vocab.examples.length > 0 && (
                    <ul className="space-y-1 text-xs text-[rgb(var(--color-fg-muted))]">
                      {o.vocab.examples.map((ex, i) => (
                        <li key={i} className="flex items-start gap-1">
                          <button
                            type="button"
                            onClick={() => speakJapanese(ex)}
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
                            onSpeak={speakJapanese}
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
                            onClick={() => speakJapanese(line.ja)}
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
            <div className="space-y-3">
              <div className="rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                      Errands
                    </p>
                    <p className="mt-0.5 text-[11px] text-[rgb(var(--color-fg-muted))]">
                      Little missions to try in this place.
                    </p>
                  </div>
                  <span className="text-sm font-bold tabular-nums text-[rgb(var(--color-brand))]">
                    {doneCount}/{errands.length}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--color-border))]">
                  <div
                    className="h-full rounded-full bg-[rgb(var(--color-brand))] transition-[width] duration-300"
                    style={{ width: `${errands.length ? (doneCount / errands.length) * 100 : 0}%` }}
                  />
                </div>
                {doneCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setDoneErrands(new Set())}
                    className="mt-2 text-[11px] text-[rgb(var(--color-fg-muted))] underline underline-offset-2 hover:text-[rgb(var(--color-brand))]"
                  >
                    Reset checklist
                  </button>
                )}
              </div>

              {hasDialogues && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[rgb(var(--color-fg-subtle))]">
                    Tap a word for its meaning
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenDialogues(new Set(errands.map((_, i) => i)))}
                      className="text-[11px] font-semibold text-[rgb(var(--color-brand))] hover:underline"
                    >
                      Expand all
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenDialogues(new Set())}
                      className="text-[11px] text-[rgb(var(--color-fg-muted))] hover:underline"
                    >
                      Collapse all
                    </button>
                  </div>
                </div>
              )}

              <ol className="space-y-2">
                {errands.map((e, i) => {
                  const done = doneErrands.has(i);
                  const isOpen = openDialogues.has(i);
                  const lines = e.dialogue ?? [];
                  return (
                    <li
                      key={i}
                      className={
                        "rounded-lg border p-3 transition-colors " +
                        (done
                          ? "border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))]"
                          : "border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))]")
                      }
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleErrand(i)}
                          aria-pressed={done}
                          aria-label={`Mark errand ${i + 1} as ${done ? "not done" : "done"}`}
                          className={
                            "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition " +
                            (done
                              ? "border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand))] text-white"
                              : "border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-fg-muted))] hover:border-[rgb(var(--color-brand))]")
                          }
                        >
                          {done ? "✓" : i + 1}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <p
                              className={
                                "text-ja text-sm leading-relaxed " +
                                (done ? "text-[rgb(var(--color-fg-muted))]" : "")
                              }
                            >
                              <RubyText
                                text={e.text}
                                dictionary={dictionary}
                                showFurigana={showFurigana}
                                onSpeak={speakJapanese}
                              />
                            </p>
                            <button
                              type="button"
                              onClick={() => speakJapanese(e.text)}
                              aria-label="Play errand"
                              className="btn btn-ghost btn-sm shrink-0 px-2 py-1 text-xs"
                            >
                              🔊
                            </button>
                          </div>

                          {lines.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleDialogue(i)}
                                aria-expanded={isOpen}
                                className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-[rgb(var(--color-brand))] hover:underline"
                              >
                                <span>{isOpen ? "Hide" : "Show"} dialogue</span>
                                <span className="text-[rgb(var(--color-fg-subtle))]">
                                  · {lines.length} lines
                                </span>
                                <span aria-hidden="true">{isOpen ? "▲" : "▼"}</span>
                              </button>
                              {isOpen && (
                                <div className="mt-2 space-y-2 border-t border-[rgb(var(--color-border))] pt-2">
                                  {lines.map((line, j) => (
                                    <div
                                      key={j}
                                      className="rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-2"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="rounded-full bg-[rgb(var(--color-brand-light))] px-2 py-0.5 text-[10px] font-semibold text-[rgb(var(--color-brand))]">
                                          {line.speaker}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => speakJapanese(line.ja)}
                                          aria-label="Play line"
                                          className="text-xs text-[rgb(var(--color-fg-muted))] hover:text-[rgb(var(--color-brand))]"
                                        >
                                          🔊
                                        </button>
                                      </div>
                                      <p className="mt-1 text-ja text-[13px] leading-relaxed">
                                        <RubyText
                                          text={line.ja}
                                          dictionary={dictionary}
                                          showFurigana={showFurigana}
                                          onSpeak={speakJapanese}
                                        />
                                      </p>
                                      {line.en && (
                                        <p className="mt-0.5 text-[11px] text-[rgb(var(--color-fg-muted))]">
                                          {line.en}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                                  <button
                                    type="button"
                                    onClick={() => speakJapanese(lines.map((l) => l.ja).join(" "))}
                                    className="btn btn-ghost btn-sm w-full"
                                  >
                                    ▶ Play conversation
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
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
                    onSpeak={speakJapanese}
                  />
                </p>
              ))}
            </div>
          )}
        </div>
      </aside>

      <CommandPalette
        open={paletteOpen}
        onClose={closePalette}
        places={manifest}
        currentPlaceId={sceneId}
        vocab={vocabIndex}
        onGoPlace={goTo}
        onOpenWord={openPaletteWord}
      />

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
                  onClick={() => speakJapanese(activeObject.vocab.word)}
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
                onSpeak={speakJapanese}
              />
            </p>
          </div>,
          document.body
        )}
    </div>
  );
}
