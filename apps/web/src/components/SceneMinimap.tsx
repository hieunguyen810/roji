"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";

export type MapNode = {
  id: string;
  name: string;
  nameJa: string;
  x: number;
  y: number;
  objectCount: number;
};
export type MapEdge = { from: string; to: string };
export type MapLandmark = {
  id: string;
  nameJa: string;
  name: string;
  x: number;
  y: number;
  kind: "station" | "park" | "shrine" | "landmark";
  note?: string;
};
type Props = {
  nodes: MapNode[];
  edges: MapEdge[];
  landmarks?: MapLandmark[];
  discovered?: Record<string, string[]>;
  currentId: string;
  onTravel: (id: string) => void;
  disabled?: boolean;
  /** Toggle-button styling; defaults to the light ghost button. */
  buttonClassName?: string;
};

const MAX_WIDTH = 520;
const INFO_WIDTH = 240;
/** Placement of the real-OSM basemap inside the -5..105 SVG viewBox.
 *  Keep in sync with scripts/tokyo_geo.py (MAP_W / MAP_H / MAP_Y). */
const BASEMAP = { x: 0, y: 8.9713, width: 100, height: 82.0574 };
const KEY_LANDMARKS = new Set([
  "shinjuku-station",
  "tokyo-station",
  "sensoji",
  "shibuya-crossing",
  "meiji-jingu",
  "ginza",
  "akihabara",
]);
const kindLabel: Record<MapLandmark["kind"], string> = {
  station: "Station",
  park: "Park",
  shrine: "Shrine",
  landmark: "Landmark",
};

/* --- Label layout -------------------------------------------------------
 * Every map label is placed by a greedy pass: candidates enter in priority
 * order (key landmarks -> current place -> neighbours -> the rest) and each
 * tries below / above / right / left of its pin, keeping the spot with the
 * least pin overlap. A spot is rejected when it would collide with an
 * already-placed label (or leave the viewBox). Labels that cannot be placed,
 * or are held back until zoom >= LABEL_ZOOM, stay invisible until hover.
 */
const LABEL_ZOOM = 1.6;
const LABEL = {
  charW: 0.62, // rough advance width of one CJK glyph in em units
  gap: 0.8, // breathing room between a pin and its side labels
  eps: 0.2, // max tolerated overlap between two label boxes
  min: -4.5, // viewBox is "-5 -5 110 110"; keep labels inside it
  max: 104.5,
  nodeSize: 2.2,
  nodeDy: 4.2,
  nodeR: 2.0,
  lmSize: 1.8,
  lmDy: 3.4,
  lmR: 1.1,
} as const;
/** White halo so labels stay readable over roads, parks and pins. */
const HALO = { stroke: "#fffdf8", strokeWidth: 0.35, paintOrder: "stroke" } as const;

type LabelAnchor = "start" | "middle" | "end";
type LabelBox = readonly [number, number, number, number]; // x0, x1, y0, y1 (glyph bounds)
type LabelPos = { x: number; y: number; anchor: LabelAnchor; shown: boolean };
type LabelCand = {
  key: string;
  x: number;
  y: number;
  text: string;
  size: number;
  dy: number;
  anchor: LabelAnchor;
  r: number; // pin radius the label must avoid
  corners?: ReadonlyArray<readonly [number, number, LabelAnchor]>; // fixed spots (wards)
};

function glyphBox(x: number, y: number, text: string, size: number, anchor: LabelAnchor): LabelBox {
  const w = text.length * size * LABEL.charW;
  const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
  const x1 = anchor === "start" ? x + w : anchor === "end" ? x : x + w / 2;
  // Approximate CJK glyph bounds around the baseline.
  return [x0, x1, y - 0.86 * size, y + 0.14 * size];
}

function labelOptions(c: LabelCand): Array<{ x: number; y: number; anchor: LabelAnchor; box: LabelBox }> {
  if (c.corners) {
    return c.corners.map(([x, y, anchor]) => ({ x, y, anchor, box: glyphBox(x, y, c.text, c.size, anchor) }));
  }
  const hw = (c.text.length * c.size * LABEL.charW) / 2;
  return [
    { x: c.x, y: c.y + c.dy, anchor: c.anchor },
    { x: c.x, y: c.y - c.dy, anchor: c.anchor },
    { x: c.x + c.r + hw + LABEL.gap, y: c.y, anchor: c.anchor },
    { x: c.x - c.r - hw - LABEL.gap, y: c.y, anchor: c.anchor },
  ].map((o) => ({ ...o, box: glyphBox(o.x, o.y, c.text, c.size, o.anchor) }));
}

/** Approximate overlap area between a pin circle and a label box. */
function circleRectArea(cx: number, cy: number, r: number, box: LabelBox): number {
  const [x0, x1, y0, y1] = box;
  const n = 14;
  let hits = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = x0 + ((i + 0.5) * (x1 - x0)) / n;
      const y = y0 + ((j + 0.5) * (y1 - y0)) / n;
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) hits++;
    }
  }
  return (hits / (n * n)) * (x1 - x0) * (y1 - y0);
}

/** Interactive city map in the scene header — opens as a floating card. */
export default function SceneMinimap({
  nodes,
  edges,
  landmarks = [],
  discovered = {},
  currentId,
  onTravel,
  disabled,
  buttonClassName = "btn btn-ghost btn-sm gap-1.5",
}: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: MAX_WIDTH, maxHeight: 560 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [routeMode, setRouteMode] = useState(false);
  const [routeTarget, setRouteTarget] = useState<string | null>(null);
  const [info, setInfo] = useState<{ landmark: MapLandmark; top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const dragStart = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    unit: number;
    pointerId: number;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRouteMode(false);
    setRouteTarget(null);
    setInfo(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (cardRef.current?.contains(e.target as Node)) return;
      if (infoRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (info) setInfo(null);
        else setOpen(false);
      }
    }
    function dismiss() {
      setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open, info]);

  useEffect(() => {
    if (!info) return;
    function onPointerDown(e: MouseEvent) {
      if (infoRef.current?.contains(e.target as Node)) return;
      setInfo(null);
    }
    function dismiss() {
      setInfo(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [info]);

  function toggle(event: ReactMouseEvent<HTMLButtonElement>) {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const width = Math.min(MAX_WIDTH, window.innerWidth - 16);
    const estimatedHeight = 640;
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    const below = rect.bottom + 8;
    const top =
      below + estimatedHeight > window.innerHeight
        ? Math.max(8, rect.top - estimatedHeight - 8)
        : below;
    setPos({ top, left, width, maxHeight: Math.max(220, window.innerHeight - top - 8) });
    setOpen(true);
  }

  function travel(id: string) {
    setOpen(false);
    if (id !== currentId && !disabled) onTravel(id);
  }

  function handleNode(node: MapNode) {
    if (dragged.current) return;
    if (routeMode) {
      setRouteTarget(node.id === currentId ? null : node.id);
      return;
    }
    travel(node.id);
  }

  function openLandmark(landmark: MapLandmark, element: SVGElement) {
    if (dragged.current) return;
    const rect = element.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - INFO_WIDTH - 8));
    const below = rect.bottom + 8;
    const top = below + 170 > window.innerHeight ? Math.max(8, rect.top - 178) : below;
    setInfo({ landmark, top, left });
  }

  function onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      unit: 110 / rect.width,
      pointerId: e.pointerId,
    };
    dragged.current = false;
  }

  function onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    const start = dragStart.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 4 && !dragged.current) {
      dragged.current = true;
      e.currentTarget.setPointerCapture(start.pointerId);
    }
    if (dragged.current) {
      setPan({ x: start.panX + dx * start.unit, y: start.panY + dy * start.unit });
    }
  }

  function onPointerUp(e: ReactPointerEvent<SVGSVGElement>) {
    dragStart.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  const neighbours = new Set(
    edges.flatMap((e) => (e.from === currentId ? [e.to] : e.to === currentId ? [e.from] : []))
  );
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const nameFor = (id: string) => byId.get(id)?.nameJa ?? id;

  const adjacency = useMemo(() => {
    const graph = new Map<string, string[]>();
    for (const edge of edges) {
      if (!graph.has(edge.from)) graph.set(edge.from, []);
      if (!graph.has(edge.to)) graph.set(edge.to, []);
      graph.get(edge.from)!.push(edge.to);
      graph.get(edge.to)!.push(edge.from);
    }
    return graph;
  }, [edges]);

  const route = useMemo(() => {
    if (!routeTarget) return [];
    if (routeTarget === currentId) return [currentId];
    const queue = [currentId];
    const previous = new Map<string, string>();
    const seen = new Set([currentId]);
    while (queue.length) {
      const current = queue.shift()!;
      for (const next of adjacency.get(current) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        previous.set(next, current);
        if (next === routeTarget) {
          const path = [next];
          let step = next;
          while (previous.has(step)) {
            step = previous.get(step)!;
            path.unshift(step);
          }
          return path;
        }
        queue.push(next);
      }
    }
    return [];
  }, [routeTarget, currentId, adjacency]);

  const labelLayout = useMemo(() => {
    const positions = new Map<string, LabelPos>();
    const pins: Array<[number, number, number]> = [
      ...nodes.map((n) => [n.x, n.y, LABEL.nodeR] as [number, number, number]),
      ...landmarks.map((l) => [l.x, l.y, LABEL.lmR] as [number, number, number]),
    ];
    const placed: LabelBox[] = [];

    const place = (candidates: LabelCand[], shown: boolean) => {
      for (const candidate of candidates) {
        let best: { x: number; y: number; anchor: LabelAnchor; box: LabelBox } | null = null;
        let bestScore = Infinity;
        for (const option of labelOptions(candidate)) {
          const [x0, x1, y0, y1] = option.box;
          if (x0 < LABEL.min || x1 > LABEL.max || y0 < LABEL.min || y1 > LABEL.max) continue;
          let blocked = false;
          for (const box of placed) {
            if (
              Math.min(x1, box[1]) - Math.max(x0, box[0]) > LABEL.eps &&
              Math.min(y1, box[3]) - Math.max(y0, box[2]) > LABEL.eps
            ) {
              blocked = true;
              break;
            }
          }
          if (blocked) continue;
          let score = 0;
          for (const [px, py, pr] of pins) score += circleRectArea(px, py, pr, option.box);
          if (score < bestScore) {
            bestScore = score;
            best = option;
          }
        }
        if (best) {
          placed.push(best.box);
          positions.set(candidate.key, { x: best.x, y: best.y, anchor: best.anchor, shown });
        } else {
          // No clean spot: keep the default one, reveal it on hover only.
          const [first] = labelOptions(candidate);
          positions.set(candidate.key, { x: first.x, y: first.y, anchor: first.anchor, shown: false });
        }
      }
    };

    const byNode = new Map(nodes.map((n) => [n.id, n]));
    const current = byNode.get(currentId);
    const neighbourIds = new Set(
      edges.flatMap((e) => (e.from === currentId ? [e.to] : e.to === currentId ? [e.from] : []))
    );
    const neighbourNodes = [...neighbourIds]
      .filter((id) => id !== currentId && byNode.has(id))
      .map((id) => byNode.get(id)!)
      .sort((a, b) => {
        if (!current) return 0;
        const da = (a.x - current.x) ** 2 + (a.y - current.y) ** 2;
        const db = (b.x - current.x) ** 2 + (b.y - current.y) ** 2;
        return da - db;
      });
    const neighbourSet = new Set(neighbourNodes.map((n) => n.id));
    const otherNodes = nodes.filter((n) => n.id !== currentId && !neighbourSet.has(n.id));
    const keyLandmarks = landmarks.filter((l) => KEY_LANDMARKS.has(l.id));
    const otherLandmarks = landmarks.filter((l) => !KEY_LANDMARKS.has(l.id));
    const detailed = zoom >= LABEL_ZOOM;

    const nodeCand = (n: MapNode): LabelCand => ({
      key: `node:${n.id}`,
      x: n.x,
      y: n.y,
      text: n.nameJa,
      size: LABEL.nodeSize,
      dy: LABEL.nodeDy,
      anchor: "middle",
      r: LABEL.nodeR,
    });
    const lmCand = (l: MapLandmark): LabelCand => ({
      key: `lm:${l.id}`,
      x: l.x,
      y: l.y,
      text: l.nameJa,
      size: LABEL.lmSize,
      dy: LABEL.lmDy,
      anchor: "middle",
      r: LABEL.lmR,
    });
    const hiddenNodes = otherNodes.map(nodeCand);
    const hiddenLandmarks = otherLandmarks.map(lmCand);
    place(
      [
        ...keyLandmarks.map(lmCand),
        ...(current ? [nodeCand(current)] : []),
        ...neighbourNodes.map(nodeCand),
        ...(detailed ? [...hiddenNodes, ...hiddenLandmarks] : []),
      ],
      true
    );
    if (!detailed) place([...hiddenNodes, ...hiddenLandmarks], false);

    return positions;
  }, [nodes, edges, landmarks, currentId, zoom]);

  return (
    <>
      <button
        type="button"
        aria-label="Open map of places"
        aria-expanded={open}
        onClick={toggle}
        className={buttonClassName}
      >
        <span aria-hidden="true" className="text-sm leading-none">
          ⌖
        </span>
        Map
      </button>

      {open && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={cardRef}
            role="dialog"
            aria-label="Map of places"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              overflowY: "auto",
            }}
            className="z-50 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold">Map of Tokyo</p>
                <p className="text-[11px] text-[rgb(var(--color-fg-muted))]">
                  {routeMode ? "Pick a destination to preview a route" : "Drag to pan · coloured pins are explorable"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close map"
                className="px-1 text-xs text-[rgb(var(--color-fg-subtle))] hover:text-[rgb(var(--color-fg))]"
              >
                ✕
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setRouteMode((v) => !v);
                  setRouteTarget(null);
                }}
                aria-pressed={routeMode}
                className={
                  "rounded-md border px-2 py-1 text-[11px] font-semibold transition " +
                  (routeMode
                    ? "border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))] text-[rgb(var(--color-brand))]"
                    : "border-[rgb(var(--color-border))] text-[rgb(var(--color-fg-muted))] hover:text-[rgb(var(--color-fg))]")
                }
              >
                ↗ Route
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(1, Math.round((z - 0.25) * 100) / 100))}
                  aria-label="Zoom out"
                  className="btn btn-ghost btn-sm h-6 w-6 p-0"
                >
                  −
                </button>
                <span className="w-9 text-center text-[10px] tabular-nums text-[rgb(var(--color-fg-muted))]">
                  {zoom.toFixed(2)}×
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
                  aria-label="Zoom in"
                  className="btn btn-ghost btn-sm h-6 w-6 p-0"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                    setRouteTarget(null);
                    setInfo(null);
                  }}
                  className="btn btn-ghost btn-sm px-2 py-1 text-[10px]"
                >
                  Reset
                </button>
              </div>
            </div>

            <svg
              viewBox="-5 -5 110 110"
              className="mt-2 aspect-square w-full cursor-grab touch-none rounded-lg border border-[rgb(var(--color-border))] bg-[#f7f3ea] active:cursor-grabbing"
              role="img"
              aria-label="Map of places and landmarks in Tokyo"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            >
              <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
                {/* Real OSM basemap: streets, rail, river, parks, labels.
                    Kept inside the pan/zoom group so it tracks the pin layer. */}
                <image
                  href="/maps/tokyo-base.svg"
                  x={BASEMAP.x}
                  y={BASEMAP.y}
                  width={BASEMAP.width}
                  height={BASEMAP.height}
                  preserveAspectRatio="none"
                />

                {/* Walkable connections */}
                {edges.map((edge, i) => {
                  const a = byId.get(edge.from);
                  const b = byId.get(edge.to);
                  if (!a || !b) return null;
                  const active = edge.from === currentId || edge.to === currentId;
                  return (
                    <line
                      key={i}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="rgb(var(--color-brand))"
                      strokeWidth={active ? 0.7 : 0.35}
                      opacity={active ? 0.7 : 0.25}
                    />
                  );
                })}

                {/* Shortest route, when previewing */}
                {route.slice(1).map((id, i) => {
                  const a = byId.get(route[i]);
                  const b = byId.get(id);
                  if (!a || !b) return null;
                  return (
                    <line
                      key={`route-${i}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="rgb(var(--color-brand))"
                      strokeWidth={1.4}
                      strokeDasharray="3 1.5"
                      opacity={0.95}
                    />
                  );
                })}

                {/* Landmarks: context and info cards */}
                {landmarks.map((lm) => {
                  const fill =
                    lm.kind === "station"
                      ? "#4f46e5"
                      : lm.kind === "park"
                        ? "#16a34a"
                        : lm.kind === "shrine"
                          ? "#dc2626"
                          : "#78716c";
                  const label = labelLayout.get(`lm:${lm.id}`);
                  return (
                    <g
                      key={lm.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`About ${lm.name}`}
                      onClick={(e) => openLandmark(lm, e.currentTarget)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openLandmark(lm, e.currentTarget);
                        }
                      }}
                      className="group cursor-help focus:outline-none"
                      opacity={0.85}
                    >
                      <title>{`${lm.nameJa} — ${lm.name}`}</title>
                      {lm.kind === "station" ? (
                        <rect
                          x={lm.x - 0.9}
                          y={lm.y - 0.9}
                          width={1.8}
                          height={1.8}
                          rx={0.35}
                          fill="#fffdf8"
                          stroke={fill}
                          strokeWidth={0.45}
                        />
                      ) : (
                        <circle cx={lm.x} cy={lm.y} r={1.0} fill={fill} />
                      )}
                      {label && (
                        <text
                          x={label.x}
                          y={label.y}
                          textAnchor={label.anchor}
                          fontSize={1.8}
                          className={`font-serif transition-opacity ${
                            label.shown
                              ? ""
                              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                          }`}
                          fill="#57534e"
                          {...HALO}
                        >
                          {lm.nameJa}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Explorable places, styled by discovery progress */}
                {nodes.map((node) => {
                  const isCurrent = node.id === currentId;
                  const isNeighbour = neighbours.has(node.id);
                  const found = discovered[node.id]?.length ?? 0;
                  const total = node.objectCount ?? 0;
                  const allFound = total > 0 && found >= total;
                  const partlyFound = found > 0 && !allFound;
                  const fill = isCurrent
                    ? "rgb(var(--color-brand))"
                    : allFound
                      ? "rgb(var(--color-success))"
                      : partlyFound
                        ? "rgb(var(--color-brand-light))"
                        : "rgb(var(--color-surface))";
                  const stroke = isCurrent
                    ? "rgb(var(--color-brand))"
                    : allFound
                      ? "rgb(var(--color-success))"
                      : partlyFound
                        ? "rgb(var(--color-brand))"
                        : "rgb(var(--color-fg-subtle))";
                  const label = labelLayout.get(`node:${node.id}`);
                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Go to ${node.name}${found ? `, ${found} of ${total} found` : ""}`}
                      aria-current={isCurrent ? "location" : undefined}
                      onClick={() => handleNode(node)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleNode(node);
                        }
                      }}
                      className="group cursor-pointer focus:outline-none"
                    >
                      <title>{`${node.nameJa} — ${node.name} (${found}/${total} found)`}</title>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={isCurrent ? 2.6 : isNeighbour ? 2.2 : 1.8}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isCurrent || allFound || partlyFound ? 0.7 : 0.5}
                        opacity={isCurrent || isNeighbour || found > 0 ? 1 : 0.8}
                      />
                      {isCurrent && (
                        <circle cx={node.x} cy={node.y} r={0.8} fill="rgb(var(--color-surface))" />
                      )}
                      {label && (
                        <text
                          x={label.x}
                          y={label.y}
                          textAnchor={label.anchor}
                          fontSize={2.2}
                          className={`font-serif transition-opacity ${
                            label.shown
                              ? ""
                              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                          }`}
                          fontWeight={isCurrent ? 700 : 600}
                          fill={
                            isCurrent
                              ? "rgb(var(--color-brand))"
                              : allFound
                                ? "rgb(var(--color-success))"
                                : isNeighbour || partlyFound
                                  ? "rgb(var(--color-fg))"
                                  : "rgb(var(--color-fg-muted))"
                          }
                          {...HALO}
                        >
                          {node.nameJa}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Map chrome stays fixed while the map is panned / zoomed. */}
              <text
                x={50}
                y={55}
                textAnchor="middle"
                fontSize={13}
                letterSpacing={3}
                className="font-serif"
                fill="#8b8172"
                opacity={0.07}
                {...HALO}
              >
                TOKYO
              </text>
              <g transform="translate(5 5)">
                <circle cx={0} cy={0} r={3.8} fill="#fffdf8" stroke="#a8a097" strokeWidth={0.3} />
                <path d="M0 -3 L1.1 1 L0 0.3 L-1.1 1 Z" fill="#b91c1c" />
                <text x={0} y={-4.8} textAnchor="middle" fontSize={2.6} fill="#57534e" {...HALO}>
                  N
                </text>
              </g>
              <g transform="translate(76 98)">
                <line x1={0} y1={0} x2={14} y2={0} stroke="#57534e" strokeWidth={0.5} />
                <line x1={0} y1={-1.2} x2={0} y2={1.2} stroke="#57534e" strokeWidth={0.5} />
                <line x1={14} y1={-1.2} x2={14} y2={1.2} stroke="#57534e" strokeWidth={0.5} />
                <text x={7} y={-2} textAnchor="middle" fontSize={2.4} fill="#57534e" {...HALO}>
                  2 km
                </text>
              </g>
            </svg>

            {routeTarget && (
              <div className="mt-2 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold">
                    {routeTarget === currentId
                      ? "You are already here"
                      : `Route to ${nameFor(routeTarget)} · ${Math.max(0, route.length - 1)} stops`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRouteTarget(null)}
                    className="text-[10px] text-[rgb(var(--color-fg-muted))] hover:text-[rgb(var(--color-brand))]"
                  >
                    Clear
                  </button>
                </div>
                {routeTarget !== currentId && (
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {route.map((id, i) => (
                      <span
                        key={id}
                        className="rounded-full bg-[rgb(var(--color-surface))] px-2 py-0.5 font-serif text-[10px] text-[rgb(var(--color-fg-muted))]"
                      >
                        {i > 0 && <span aria-hidden="true">→ </span>}
                        {nameFor(id)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[rgb(var(--color-fg-muted))]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[rgb(var(--color-brand))]" /> Here
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[rgb(var(--color-success))]" /> All found
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full border border-[rgb(var(--color-brand))] bg-[rgb(var(--color-brand-light))]" /> Some found
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full border border-[rgb(var(--color-fg-subtle))] bg-[rgb(var(--color-surface))]" /> Not found
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[rgb(var(--color-fg-subtle))] opacity-60" /> Landmark
              </span>
            </div>
            <p className="mt-2 text-[10px] text-[rgb(var(--color-fg-subtle))]">
              Basemap © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline hover:text-[rgb(var(--color-brand))]">OpenStreetMap contributors</a> (ODbL)
            </p>
          </div>,
          document.body
        )}

      {info && typeof document !== "undefined" &&
        createPortal(
          <div
            ref={infoRef}
            role="dialog"
            aria-label={info.landmark.name}
            style={{ position: "fixed", top: info.top, left: info.left, width: INFO_WIDTH }}
            className="z-[60] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="rounded-full bg-[rgb(var(--color-brand-light))] px-2 py-0.5 text-[10px] font-semibold text-[rgb(var(--color-brand))]">
                {kindLabel[info.landmark.kind]}
              </span>
              <button
                type="button"
                onClick={() => setInfo(null)}
                aria-label="Close landmark details"
                className="px-1 text-xs text-[rgb(var(--color-fg-subtle))] hover:text-[rgb(var(--color-fg))]"
              >
                ✕
              </button>
            </div>
            <p className="mt-2 font-serif text-base font-bold">{info.landmark.nameJa}</p>
            <p className="text-xs text-[rgb(var(--color-fg-muted))]">{info.landmark.name}</p>
            {info.landmark.note && (
              <p className="mt-2 text-[11px] leading-relaxed text-[rgb(var(--color-fg-muted))]">
                {info.landmark.note}
              </p>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
