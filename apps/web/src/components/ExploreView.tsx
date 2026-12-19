"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { speakJapanese, stopSpeech } from "@/lib/speech";
import SceneArt from "./SceneArt";
import { useDiscoveredWords } from "@/lib/useDiscoveredWords";
import CommandPalette, { type PaletteWord } from "./CommandPalette";
import RubyText from "./RubyText";
import SceneMinimap, {
  type MapEdge,
  type MapLandmark,
  type MapNode,
} from "./SceneMinimap";
import type { Errand, LookupDictionary, Scene, SceneMeta, SceneNpc } from "@roji/shared-types";

type Tab = "words" | "errands" | "story";
type WalkPhase = "idle" | "leaving" | "waiting" | "arriving";
type WalkOrigin = { x: number; y: number };

const DEFAULT_SCENE = "street";
const LEAVE_MS = 350;
const ARRIVE_MS = 450;

function motionMs(ms: number): number {
  return typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 60
    : ms;
}

type LightMode = "morning" | "day" | "evening" | "night";
const LIGHT_CYCLE: LightMode[] = ["morning", "day", "evening", "night"];
const LIGHT_META: Record<LightMode, { label: string; icon: string }> = {
  morning: { label: "朝", icon: "🌅" },
  day: { label: "昼", icon: "☀️" },
  evening: { label: "夕", icon: "🌇" },
  night: { label: "夜", icon: "🌙" },
};
const LIGHT_TINT: Record<Exclude<LightMode, "day">, string> = {
  morning: "rgba(255, 186, 110, 0.10)",
  evening: "rgba(255, 110, 50, 0.18)",
  night: "rgba(24, 32, 86, 0.30)",
};
/** Per-place default lighting when nothing is stored (conbini's story is at night). */
const DEFAULT_LIGHT: Partial<Record<string, LightMode>> = { conbini: "night" };

const FALLBACK_ERRANDS: Errand[] = [
  { text: "Find something new in this place and learn its name." },
  { text: "Listen to a conversation and repeat it out loud." },
  { text: "Use one new word in a sentence of your own." },
];

export default function ExploreView({
  onSwitchTab,
}: {
  /** Switch the surrounding /explore tab (Topics/Gallery) from the scene HUD. */
  onSwitchTab?: (tab: "topics" | "gallery") => void;
}) {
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
    width: number;
    maxHeight: number;
  } | null>(null);
  const hotspotPopoverRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<WalkPhase>("idle");
  const [walkOrigin, setWalkOrigin] = useState<WalkOrigin>({ x: 50, y: 50 });
  const [arrived, setArrived] = useState(false);
  const navigating = phase !== "idle";
  const navTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arriveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fromSceneRef = useRef<string>(DEFAULT_SCENE);
  const urlReady = useRef(false);
  const { discovered, markDiscovered, countFor } = useDiscoveredWords();
  const [mapNodes, setMapNodes] = useState<MapNode[]>([]);
  const [mapEdges, setMapEdges] = useState<MapEdge[]>([]);
  const [mapLandmarks, setMapLandmarks] = useState<MapLandmark[]>([]);
  const [vocabIndex, setVocabIndex] = useState<PaletteWord[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeNpcId, setActiveNpcId] = useState<string | null>(null);
  const [activeSignId, setActiveSignId] = useState<string | null>(null);
  const [lightMode, setLightMode] = useState<LightMode>("day");
  const closePalette = useCallback(() => setPaletteOpen(false), []);
  const openPanel = useCallback((t: Tab) => {
    setTab(t);
    setPanelOpen(true);
  }, []);
  const pendingHotspot = useRef<string | null>(null);

  const closeHotspot = useCallback(() => {
    setActiveHotspot(null);
    setHotspotPopover(null);
    setActiveSignId(null);
    setActiveNpcId(null);
    stopSpeech();
  }, []);

  const closeNpc = useCallback(() => {
    setActiveNpcId(null);
    stopSpeech();
  }, []);

  const openNpc = useCallback((npc: SceneNpc) => {
    setActiveHotspot(null);
    setHotspotPopover(null);
    setActiveSignId(null);
    setActiveNpcId(npc.id);
    // Opening tap is a user gesture, so the greeting can speak right away.
    speakJapanese(npc.greetingJa);
  }, []);

  const popoverStyleFor = useCallback((element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    const width = Math.min(240, window.innerWidth - 16);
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
    return { top, left, width, maxHeight };
  }, []);

  const openHotspot = useCallback(
    (id: string, element: HTMLElement) => {
      setHotspotPopover(popoverStyleFor(element));
      setActiveSignId(null);
      setActiveNpcId(null);
      setActiveHotspot(id);
      markDiscovered(sceneId, id);
    },
    [popoverStyleFor, markDiscovered, sceneId]
  );

  const openSign = useCallback(
    (id: string, element: HTMLElement) => {
      setHotspotPopover(popoverStyleFor(element));
      setActiveHotspot(null);
      setActiveNpcId(null);
      setActiveSignId(id);
    },
    [popoverStyleFor]
  );

  const focusHotspot = useCallback(
    (id: string) => {
      const element = document.getElementById(`roji-hotspot-${id}`);
      if (!element) return;
      element.scrollIntoView({ block: "center" });
      openHotspot(id, element);
    },
    [openHotspot]
  );

  // Remember the last place visited so the home page can offer "Continue".
  useEffect(() => {
    try {
      window.localStorage.setItem("roji:last-scene", sceneId);
    } catch {
      // Ignore quota / privacy-mode errors.
    }
  }, [sceneId]);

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

  // Day/night lighting per place (persisted); places fall back to a default.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        `roji:scene-light:${sceneId}`
      ) as LightMode | null;
      setLightMode(
        saved && (LIGHT_CYCLE as string[]).includes(saved)
          ? saved
          : (DEFAULT_LIGHT[sceneId] ?? "day")
      );
    } catch {
      setLightMode(DEFAULT_LIGHT[sceneId] ?? "day");
    }
  }, [sceneId]);

  const cycleLight = useCallback(() => {
    setLightMode((cur) => {
      const next = LIGHT_CYCLE[(LIGHT_CYCLE.indexOf(cur) + 1) % LIGHT_CYCLE.length];
      try {
        window.localStorage.setItem(`roji:scene-light:${sceneId}`, next);
      } catch {
        // Ignore quota / privacy-mode errors.
      }
      return next;
    });
  }, [sceneId]);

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
        setMapLandmarks(map.landmarks ?? []);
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
    if (!scene || phase !== "idle") return;
    const id = pendingHotspot.current;
    if (!id) return;
    pendingHotspot.current = null;
    const raf = window.requestAnimationFrame(() => focusHotspot(id));
    return () => window.cancelAnimationFrame(raf);
  }, [scene, phase, focusHotspot]);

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
      if (arriveTimer.current) clearTimeout(arriveTimer.current);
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
        if (!cancelled) {
          setError(String(e));
          setPhase((p) => (p === "waiting" ? "idle" : p));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sceneSrc, closeHotspot]);

  useEffect(() => {
    if (!activeHotspot && !activeSignId) return;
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
  }, [activeHotspot, activeSignId, closeHotspot]);

  // Walk-through transition: push into the exit (leaving) -> darkness while
  // the next scene loads (waiting) -> settle in at the reciprocal entrance
  // (arriving). Origin defaults to centre for map/fast-travel hops.
  const goTo = useCallback(
    (target: string, origin?: WalkOrigin) => {
      if (target === sceneId || navigating) return;
      closeHotspot();
      setPanelOpen(false);
      fromSceneRef.current = sceneId;
      setWalkOrigin(origin ?? { x: 50, y: 50 });
      setArrived(false);
      setPhase("leaving");
      navTimer.current = setTimeout(() => {
        setSceneId(target);
        setPhase("waiting");
        navTimer.current = null;
      }, motionMs(LEAVE_MS));
    },
    [sceneId, navigating, closeHotspot]
  );

  // waiting -> arriving: pick the entrance this scene provides back to the
  // place we came from. No timers/rafs here — a cleanup in this effect would
  // run the moment phase flips to "arriving" and cancel them (dead UI bug).
  useEffect(() => {
    if (!scene || phase !== "waiting") return;
    const back = scene.connections?.find((c) => c.to === fromSceneRef.current);
    if (back) {
      const [bx, by, bw, bh] = back.bbox;
      setWalkOrigin({
        x: ((bx + bw / 2) / scene.width) * 100,
        y: ((by + bh / 2) / scene.height) * 100,
      });
    }
    setArrived(false);
    setPhase("arriving");
  }, [scene, phase]);

  // arriving: settle in, then back to idle. Cleanup only runs when leaving
  // "arriving" (timer already fired) or on unmount, so it cannot strand the
  // phase — and with it every disabled hotspot/exit — mid-transition.
  useEffect(() => {
    if (phase !== "arriving") return;
    let innerRaf: number | undefined;
    const raf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => setArrived(true));
    });
    arriveTimer.current = setTimeout(() => {
      setPhase("idle");
      setArrived(false);
      arriveTimer.current = null;
    }, motionMs(ARRIVE_MS));
    return () => {
      window.cancelAnimationFrame(raf);
      if (innerRaf !== undefined) window.cancelAnimationFrame(innerRaf);
      if (arriveTimer.current) clearTimeout(arriveTimer.current);
    };
  }, [phase]);

  // Esc closes the activity drawer (the hotspot effect above closes popovers).
  useEffect(() => {
    if (!panelOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPanelOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [panelOpen]);

  // Esc closes the NPC conversation drawer.
  useEffect(() => {
    if (!activeNpcId) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeNpc();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [activeNpcId, closeNpc]);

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
    return (
      <div className="flex h-dvh items-center justify-center bg-[#171310] px-4 text-center text-sm text-red-300">
        Failed to load places: {manifestError}
      </div>
    );
  }
  if (!manifest) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#171310] text-sm text-white/70">
        Loading places…
      </div>
    );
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
  const activeSign = scene?.signs?.find((s) => s.id === activeSignId);
  const activeNpc = scene?.npcs?.find((n) => n.id === activeNpcId);
  const popoverVocab = activeObject?.vocab ?? activeSign?.vocab;
  const nameFor = (id: string) => manifest.find((s) => s.id === id)?.name ?? id;
  const nameJaFor = (id: string) => manifest.find((s) => s.id === id)?.nameJa ?? id;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#171310]">
      {/* Stage: the place fills the viewport; HUD and drawer float above it */}
      <div
        className="scene-stage-bg absolute inset-0 flex items-center justify-center"
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
          const rect = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty(
            "--plx",
            (((e.clientX - rect.left) / rect.width) * 2 - 1).toFixed(3)
          );
          e.currentTarget.style.setProperty(
            "--ply",
            (((e.clientY - rect.top) / rect.height) * 2 - 1).toFixed(3)
          );
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.setProperty("--plx", "0");
          e.currentTarget.style.setProperty("--ply", "0");
        }}
      >
        {error && (
          <div className="flex flex-col items-center gap-3 px-4 text-center">
            <p className="text-sm text-red-300">Failed to load scene: {error}</p>
            <Link href="/" className="hud-chip">
              ← Back home
            </Link>
          </div>
        )}
        {!error && !scene && (
          <div aria-busy="true" className="flex items-center gap-2 text-sm text-white/70">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white/70" aria-hidden="true" />
            Loading scene…
          </div>
        )}
        {scene && (
          <div
            key={scene.id}
            className={
              `relative overflow-hidden shadow-2xl light-${lightMode} ` +
              (phase === "leaving" ? "walk-leave" : phase === "arriving" ? "walk-arrive" : "")
            }
            style={{
              width: `min(100%, calc(100dvh * ${(scene.width / scene.height).toFixed(4)}))`,
              aspectRatio: `${scene.width} / ${scene.height}`,
              transformOrigin: `${walkOrigin.x}% ${walkOrigin.y}%`,
              transform:
                phase === "leaving"
                  ? "scale(1.14)"
                  : phase === "arriving"
                    ? arrived
                      ? "scale(1)"
                      : "scale(1.06)"
                    : undefined,
              opacity: phase === "leaving" ? 0 : phase === "arriving" ? (arrived ? 1 : 0) : 1,
            }}
          >
              <SceneArt src={scene.background} label={scene.name} onClick={closeHotspot} />
              {lightMode !== "day" && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[5]"
                  style={{ background: LIGHT_TINT[lightMode] }}
                />
              )}
              {scene.signs?.map((s) => {
                const [bx, by, bw, bh] = s.bbox;
                const left = ((bx + bw / 2) / scene.width) * 100;
                const top = ((by + bh / 2) / scene.height) * 100;
                const widthPct = (bw / scene.width) * 100;
                const heightPct = (bh / scene.height) * 100;
                const toneClass =
                  s.tone === "paper"
                    ? "text-[#fff8ee]"
                    : s.tone === "red"
                      ? "text-[#b91c1c]"
                      : "text-[#2b2320]";
                const content = (
                  <span
                    className={`font-serif font-bold leading-none ${toneClass}`}
                    style={{
                      fontSize: "clamp(10px, 2.4vw, 34px)",
                      textShadow:
                        s.tone === "paper"
                          ? "0 1px 3px rgb(0 0 0 / 0.55)"
                          : "0 1px 2px rgb(255 248 238 / 0.8)",
                      ...(s.vertical
                        ? { writingMode: "vertical-rl" as const, letterSpacing: "0.18em" }
                        : {}),
                    }}
                  >
                    {s.text}
                  </span>
                );
                const style = {
                  left: `${left}%`,
                  top: `${top}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                };
                return s.vocab ? (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={s.vocab.word}
                    title={s.vocab.word}
                    onClick={(e) => {
                      e.stopPropagation();
                      openSign(s.id, e.currentTarget);
                    }}
                    className="absolute z-[6] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    style={style}
                  >
                    {content}
                  </button>
                ) : (
                  <div
                    key={s.id}
                    aria-hidden="true"
                    className="pointer-events-none absolute z-[6] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center"
                    style={style}
                  >
                    {content}
                  </div>
                );
              })}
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
                      onClick={(e) => {
                        e.stopPropagation();
                        if (open) closeHotspot();
                        else openHotspot(o.id, e.currentTarget);
                      }}
                      className={
                        "group absolute z-10 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-60 " +
                        (open ? "bg-white/10 ring-2 ring-white" : "hover:bg-white/10")
                      }
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        width: `max(${widthPct}%, 40px)`,
                        height: `max(${heightPct}%, 40px)`,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-white/70 shadow transition group-hover:scale-150 group-hover:bg-white group-focus:scale-150"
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
                    onClick={(e) => {
                      e.stopPropagation();
                      goTo(c.to, { x: left, y: top });
                    }}
                    aria-label={`Go to ${nameFor(c.to)}`}
                    title={`${c.label} — go to ${nameFor(c.to)}`}
                    className="group absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-end justify-center focus:outline-none disabled:opacity-60"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      width: `max(${widthPct}%, 40px)`,
                      height: `max(${heightPct}%, 40px)`,
                    }}
                  >
                    {/* Threshold step at the foot of the door/path this exit anchors to */}
                    <span className="mb-1 flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-100/70 bg-emerald-950/70 px-2 py-0.5 font-serif text-[11px] font-bold text-white shadow backdrop-blur transition group-hover:bg-emerald-700/85 group-focus-visible:ring-2 group-focus-visible:ring-white">
                      <span aria-hidden="true">→</span>
                      {c.label}
                    </span>
                  </button>
                );
              })}
              {scene.npcs?.map((n) => {
                const [bx, by, bw, bh] = n.bbox;
                const left = ((bx + bw / 2) / scene.width) * 100;
                const top = ((by + bh / 2) / scene.height) * 100;
                const widthPct = (bw / scene.width) * 100;
                const heightPct = (bh / scene.height) * 100;
                return (
                  <button
                    key={n.id}
                    type="button"
                    disabled={navigating}
                    onClick={(e) => {
                      e.stopPropagation();
                      openNpc(n);
                    }}
                    aria-label={`Talk to ${n.label}`}
                    title={n.label}
                    className="group absolute z-[15] flex -translate-x-1/2 -translate-y-1/2 items-end justify-center focus:outline-none disabled:opacity-60"
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      width: `max(${widthPct}%, 44px)`,
                      height: `max(${heightPct}%, 44px)`,
                    }}
                  >
                    <span className="mb-1 flex items-center gap-1 whitespace-nowrap rounded-full border border-black/15 bg-white/90 px-2 py-0.5 font-serif text-[11px] font-bold text-[#2b2320] shadow backdrop-blur transition group-hover:bg-white group-focus-visible:ring-2 group-focus-visible:ring-white">
                      <span aria-hidden="true">💬</span>
                      {n.label}
                    </span>
                  </button>
                );
              })}
          </div>
        )}
      </div>

      {/* Floating HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <Link href="/" className="hud-chip" aria-label="Back to home">
            ← <span className="font-serif text-sm leading-none">路</span>
          </Link>
          {scene && (
            <div className="hud-chip cursor-default hover:bg-black/45">
              <div className="leading-tight">
                <p className="font-serif text-sm font-bold">{scene.nameJa}</p>
                <p className="hidden text-[10px] font-normal text-white/60 sm:block">{scene.name}</p>
              </div>
            </div>
          )}
        </div>
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
          {mapNodes.length > 0 && (
            <SceneMinimap
              nodes={mapNodes}
              edges={mapEdges}
              landmarks={mapLandmarks}
              discovered={discovered}
              currentId={sceneId}
              onTravel={goTo}
              disabled={navigating}
              buttonClassName="hud-chip"
            />
          )}
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="hud-chip"
            aria-label="Search places and words"
          >
            <span aria-hidden="true" className="text-sm leading-none">
              ⌕
            </span>
            <span className="hidden sm:inline">Search</span>
            <kbd className="ml-0.5 hidden rounded border border-white/30 px-1 text-[10px] text-white/70 sm:inline">
              ⌘K
            </kbd>
          </button>
          {scene && (
            <span className="hud-chip cursor-default tabular-nums hover:bg-black/45">
              {countFor(sceneId)}/{hotspots.length} found
            </span>
          )}
          <button
            type="button"
            onClick={cycleLight}
            className="hud-chip"
            aria-label={`Lighting ${LIGHT_META[lightMode].label}. Change lighting`}
            title={`Lighting: ${LIGHT_META[lightMode].label}`}
          >
            <span aria-hidden="true">{LIGHT_META[lightMode].icon}</span>
            <span className="hidden sm:inline">{LIGHT_META[lightMode].label}</span>
          </button>
          <span className="mx-0.5 hidden h-5 w-px bg-white/25 sm:block" aria-hidden="true" />
          {(["words", "errands", "story"] as Tab[]).map((t) => {
            const active = panelOpen && tab === t;
            const count =
              t === "words" ? (scene?.objects.length ?? 0) : t === "errands" ? errands.length : null;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={active}
                onClick={() => (active ? setPanelOpen(false) : openPanel(t))}
                className="hud-chip capitalize"
              >
                {t}
                {count !== null && <span className="tabular-nums opacity-70">{count}</span>}
              </button>
            );
          })}
          {onSwitchTab && (
            <>
              <button
                type="button"
                onClick={() => onSwitchTab("topics")}
                className="hud-chip"
                aria-label="Open topics"
              >
                <span aria-hidden="true">📚</span>
                <span className="hidden sm:inline">Topics</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab("gallery")}
                className="hud-chip"
                aria-label="Open gallery"
              >
                <span aria-hidden="true">🖼️</span>
                <span className="hidden sm:inline">Gallery</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile / tablet fast travel; desktop uses the map in the HUD. */}
      <details className="absolute left-3 top-[4.75rem] z-30 lg:hidden">
        <summary className="hud-chip list-none cursor-pointer [&::-webkit-details-marker]:hidden">
          Choose a place <span className="font-normal">({manifest.length})</span>
        </summary>
        <div className="absolute left-0 top-full mt-2 flex w-72 max-w-[calc(100vw-24px)] flex-wrap gap-1.5 rounded-xl border border-white/20 bg-black/65 p-2 shadow-xl backdrop-blur">
          {manifest.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={navigating}
              onClick={(e) => {
                goTo(s.id);
                e.currentTarget.closest("details")?.removeAttribute("open");
              }}
              className={
                "rounded-full px-2.5 py-1 text-xs transition disabled:opacity-60 " +
                (s.id === sceneId
                  ? "bg-white font-semibold text-black"
                  : "border border-white/30 text-white hover:bg-white/15")
              }
            >
              <span className="font-serif">{s.nameJa}</span>
            </button>
          ))}
        </div>
      </details>

      {/* Nearby exits, as a quiet quick-travel strip (doors in the art are primary) */}
      {scene && connections.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3">
          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/20 bg-black/45 px-2 py-1 backdrop-blur">
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-white/55">
              Nearby
            </span>
            {connections.map((c) => {
              const [bx, by, bw, bh] = c.bbox;
              return (
                <button
                  key={c.to}
                  type="button"
                  disabled={navigating}
                  onClick={() =>
                    goTo(c.to, {
                      x: ((bx + bw / 2) / scene.width) * 100,
                      y: ((by + bh / 2) / scene.height) * 100,
                    })
                  }
                  title={`Go to ${nameFor(c.to)}`}
                  className="shrink-0 rounded-full px-2 py-0.5 text-xs text-white/85 transition hover:bg-white/15 hover:text-white disabled:opacity-60"
                >
                  → <span className="font-serif">{nameJaFor(c.to)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Activity drawer: bottom sheet on mobile, side drawer on desktop */}
      {panelOpen && (
        <>
          <button
            type="button"
            aria-label="Close panel"
            className="fixed inset-0 z-[35] bg-black/35 lg:hidden"
            onClick={() => setPanelOpen(false)}
          />
          <aside
            role="dialog"
            aria-label="Scene activity"
            className="drawer-enter fixed inset-x-0 bottom-0 z-40 max-h-[74dvh] overflow-y-auto rounded-t-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-2xl sm:inset-x-auto sm:right-0 sm:top-0 sm:h-full sm:max-h-none sm:w-[420px] sm:rounded-none sm:border-y-0 sm:border-r-0"
          >
            <div className="space-y-3 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                  {scene ? `${scene.nameJa} · Activity` : "Activity"}
                </p>
                <button
                  autoFocus
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  aria-label="Close panel"
                  className="rounded-full border border-[rgb(var(--color-border))] px-2 py-0.5 text-xs text-[rgb(var(--color-fg-muted))] transition hover:bg-[rgb(var(--color-bg-subtle))] hover:text-[rgb(var(--color-fg))]"
                >
                  ✕ Close
                </button>
              </div>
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
        </>
      )}

      {/* NPC conversation drawer (scripted lines; AI wiring is Pilot C) */}
      {activeNpc && (
        <>
          <button
            type="button"
            aria-label="Close conversation"
            className="fixed inset-0 z-[35] bg-black/25 lg:hidden"
            onClick={closeNpc}
          />
          <div
            role="dialog"
            aria-label={activeNpc.label}
            className="drawer-enter fixed inset-x-0 bottom-0 z-40 max-h-[72dvh] overflow-y-auto rounded-t-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[400px] sm:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-sm font-bold">
                <span aria-hidden="true">💬</span>
                <span className="font-serif">{activeNpc.label}</span>
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowFurigana((v) => !v)}
                  aria-pressed={showFurigana}
                  className="rounded-md px-2 py-1 text-xs font-semibold text-[rgb(var(--color-brand))] transition hover:bg-[rgb(var(--color-brand-light))]"
                >
                  <span className="font-serif">あ</span> Furigana {showFurigana ? "on" : "off"}
                </button>
                <button
                  autoFocus
                  type="button"
                  onClick={closeNpc}
                  aria-label="Close conversation"
                  className="rounded-full border border-[rgb(var(--color-border))] px-2 py-0.5 text-xs text-[rgb(var(--color-fg-muted))] transition hover:bg-[rgb(var(--color-bg-subtle))] hover:text-[rgb(var(--color-fg))]"
                >
                  ✕
                </button>
              </div>
            </div>
            <p className="mt-3 font-serif text-base leading-relaxed">
              <RubyText
                text={activeNpc.greetingJa}
                dictionary={dictionary}
                showFurigana={showFurigana}
                onSpeak={speakJapanese}
              />
            </p>
            {activeNpc.greetingEn && (
              <p className="mt-1 text-xs text-[rgb(var(--color-fg-muted))]">
                {activeNpc.greetingEn}
              </p>
            )}
            <div className="mt-3 space-y-2">
              {activeNpc.lines.map((line, i) => (
                <div
                  key={i}
                  className={
                    "flex items-start gap-2 rounded-lg border p-2.5 " +
                    (line.speaker === "あなた"
                      ? "border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))]"
                      : "border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))]")
                  }
                >
                  <span className="shrink-0 rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[10px] font-semibold text-[rgb(var(--color-brand))]">
                    {line.speaker}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-sm leading-relaxed">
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
                  <button
                    type="button"
                    onClick={() => speakJapanese(line.ja)}
                    aria-label="Play line"
                    className="btn btn-ghost btn-sm shrink-0 px-1.5 text-xs"
                  >
                    🔊
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => speakJapanese(activeNpc.lines.map((l) => l.ja).join(" "))}
              className="btn btn-ghost btn-sm mt-3 w-full"
            >
              ▶ Play conversation
            </button>
          </div>
        </>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={closePalette}
        places={manifest}
        currentPlaceId={sceneId}
        vocab={vocabIndex}
        onGoPlace={goTo}
        onOpenWord={openPaletteWord}
      />

      {popoverVocab && hotspotPopover && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={hotspotPopoverRef}
            role="dialog"
            aria-label={popoverVocab.word}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: hotspotPopover.top,
              left: hotspotPopover.left,
              width: hotspotPopover.width,
              maxHeight: hotspotPopover.maxHeight,
              overflowY: "auto",
            }}
            className="z-50 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 text-left shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-serif text-base font-bold">{popoverVocab.word}</p>
                <p className="text-xs text-[rgb(var(--color-fg-muted))]">
                  {popoverVocab.reading}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {popoverVocab.jlpt && (
                  <span className={`badge badge-${popoverVocab.jlpt.toLowerCase()}`}>
                    {popoverVocab.jlpt}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => speakJapanese(popoverVocab.word)}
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
            <p className="mt-1.5 text-xs">{popoverVocab.meaning}</p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[rgb(var(--color-fg-muted))]">
              <RubyText
                text={popoverVocab.example}
                segments={popoverVocab.exampleFurigana}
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
