"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CLIMATE_ZONES,
  latLonToSvg,
  pick,
  t,
  type GeoLinks,
  type GeoMeta,
  type GeoPoint,
  type Lang,
  type Prefecture,
  type PrefectureDetail,
  type Region,
  type SearchResult,
  type UIKey,
} from "@/lib/geo";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
const LAYERS = ["地形", "気候", "名産"] as const;
type Layer = (typeof LAYERS)[number];

const LAYER_UI: Record<Layer, UIKey> = {
  地形: "terrain",
  気候: "climate",
  名産: "specialty",
};

const RESULT_UI: Record<SearchResult["type"], UIKey> = {
  region: "regions",
  prefecture: "prefectures",
  point: "point",
  topic: "topic",
};

type MapData = {
  meta: GeoMeta;
  regions: Region[];
  prefectures: Prefecture[];
  points: GeoPoint[];
  links: GeoLinks;
};

type Props = {
  showDetail?: boolean;
  onSelectTopic?: (id: string) => void;
  onSelectGallery?: (id: string) => void;
  onSelectPlace?: (id: string) => void;
  onSelectPrefecture?: (p: Prefecture | null) => void;
};

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API}/api/v1/explore/geo/${path}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

function ChipGroup({
  title,
  items,
  empty,
  onSelect,
}: {
  title: string;
  items: { id: string; label: string }[];
  empty: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
        {title}
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-[rgb(var(--color-fg-muted))]">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect?.(item.id)}
              className="rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[11px] transition hover:bg-[rgb(var(--color-brand-light))] hover:text-[rgb(var(--color-brand))]"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function JapanMap({
  showDetail = true,
  onSelectTopic,
  onSelectGallery,
  onSelectPlace,
  onSelectPrefecture,
}: Props) {
  const [data, setData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [lang, setLang] = useState<Lang>("ja");
  const [activeRegion, setActiveRegion] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [layers, setLayers] = useState<Record<Layer, boolean>>({
    地形: true,
    気候: false,
    名産: false,
  });
  const [highlightedPoint, setHighlightedPoint] = useState<string | null>(null);

  const [searchText, setSearchText] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [detail, setDetail] = useState<PrefectureDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Keep the callback fresh without re-running the detail effect on every render.
  const onSelectPrefectureRef = useRef(onSelectPrefecture);
  onSelectPrefectureRef.current = onSelectPrefecture;

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchJson<GeoMeta>("meta", controller.signal),
      fetchJson<{ items: Region[] }>("regions", controller.signal),
      fetchJson<{ items: Prefecture[] }>("prefectures", controller.signal),
      fetchJson<{ items: GeoPoint[] }>("points", controller.signal),
      fetchJson<GeoLinks>("links", controller.signal),
    ])
      .then(([meta, regions, prefectures, points, links]) => {
        if (cancelled) return;
        setData({
          meta,
          regions: regions.items || [],
          prefectures: prefectures.items || [],
          points: points.items || [],
          links,
        });
      })
      .catch((e: unknown) => {
        if (!cancelled && !(e instanceof DOMException && e.name === "AbortError")) {
          setError(String(e));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadKey]);

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null);
      setDetailError(null);
      setDetailLoading(false);
      onSelectPrefectureRef.current?.(null);
      return;
    }
    const base = data?.prefectures.find((p) => p.id === selectedId) ?? null;
    if (!showDetail) {
      setDetail(null);
      setDetailError(null);
      setDetailLoading(false);
      onSelectPrefectureRef.current?.(base);
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    fetchJson<PrefectureDetail>(`prefectures/${selectedId}`, controller.signal)
      .then((result) => {
        if (cancelled) return;
        setDetail(result);
        onSelectPrefectureRef.current?.(result);
      })
      .catch((e: unknown) => {
        if (cancelled || (e instanceof DOMException && e.name === "AbortError")) return;
        setDetailError(String(e));
        if (base) onSelectPrefectureRef.current?.(base);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedId, showDetail, data, reloadKey]);

  useEffect(() => {
    const q = searchText.trim();
    if (!q) {
      setResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    setSearchError(null);
    const timer = window.setTimeout(() => {
      fetchJson<{ items: SearchResult[] }>(`search?q=${encodeURIComponent(q)}`, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) setResults(res.items || []);
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          setResults([]);
          setSearchError(String(e));
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchText]);

  const regionById = useMemo(
    () => new Map((data?.regions || []).map((r) => [r.id, r])),
    [data]
  );
  const activeLayerSet = useMemo(
    () => new Set(LAYERS.filter((layer) => layers[layer])),
    [layers]
  );
  const visiblePoints = useMemo(
    () =>
      (data?.points || []).filter((p) =>
        p.layers.some((layer) => activeLayerSet.has(layer as Layer))
      ),
    [data, activeLayerSet]
  );

  function cycleLang() {
    setLang((current) => (current === "ja" ? "en" : current === "en" ? "vi" : "ja"));
  }

  function drillRegion(id: string | null) {
    setActiveRegion(id);
    setSelectedId(null);
    setHighlightedPoint(null);
  }

  function selectPrefecture(id: number, regionId?: string) {
    setSelectedId(id);
    setHighlightedPoint(null);
    if (regionId) setActiveRegion(regionId);
  }

  function selectResult(result: SearchResult) {
    if (result.type === "region") {
      drillRegion(String(result.id));
      return;
    }
    if (result.type === "prefecture") {
      const id = Number(result.id);
      if (!Number.isNaN(id)) {
        selectPrefecture(id, result.regionId || data?.prefectures.find((p) => p.id === id)?.regionId);
      }
      return;
    }
    if (result.type === "point") {
      const point = data?.points.find((p) => p.id === result.id);
      setHighlightedPoint(String(result.id));
      if (point) {
        setLayers((current) => {
          const next = { ...current };
          point.layers.forEach((layer) => {
            if ((LAYERS as readonly string[]).includes(layer)) next[layer as Layer] = true;
          });
          return next;
        });
      }
      const ids = result.prefectureIds || point?.prefectureIds || [];
      if (ids.length > 0) {
        const first = data?.prefectures.find((p) => p.id === ids[0]);
        selectPrefecture(ids[0], first?.regionId);
      }
      return;
    }
    if (result.type === "topic") {
      onSelectTopic?.(String(result.id));
      const ids = result.prefectureIds || [];
      if (ids.length > 0) {
        const first = data?.prefectures.find((p) => p.id === ids[0]);
        selectPrefecture(ids[0], first?.regionId);
      }
    }
  }

  const activeRegionData = activeRegion ? regionById.get(activeRegion) : undefined;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[rgb(var(--color-fg))]">{t("title", lang)}</h3>
        <button
          type="button"
          onClick={cycleLang}
          aria-label={t("switchLanguage", lang)}
          title={t("switchLanguage", lang)}
          className="rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2.5 py-1 text-[11px] font-semibold text-[rgb(var(--color-fg-muted))] transition hover:bg-[rgb(var(--color-brand-light))] hover:text-[rgb(var(--color-brand))]"
        >
          <span className="font-serif">訳</span> <span className="opacity-70">{lang}</span>
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-[rgb(var(--color-danger))] bg-red-50 p-5 text-center text-sm text-[rgb(var(--color-danger))] dark:bg-red-950/30">
          <p>{t("loadError", lang)}</p>
          <p className="mt-1 text-xs opacity-80">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="btn btn-ghost btn-sm mt-3 rounded-full"
          >
            {t("retry", lang)}
          </button>
        </div>
      ) : !data || (loading && data === null) ? (
        <div className="flex h-48 items-center justify-center rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))] text-sm text-[rgb(var(--color-fg-muted))]">
          {t("loading", lang)}
        </div>
      ) : (
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="min-w-0 flex-1 space-y-3">
            {/* Breadcrumb + region drill-down */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <button
                type="button"
                onClick={() => drillRegion(null)}
                className={
                  "font-semibold transition hover:text-[rgb(var(--color-brand))] " +
                  (activeRegion ? "text-[rgb(var(--color-fg-muted))]" : "text-[rgb(var(--color-brand))]")
                }
              >
                {t("japan", lang)}
              </button>
              {activeRegionData && (
                <>
                  <span aria-hidden="true" className="text-[rgb(var(--color-fg-subtle))]">
                    ›
                  </span>
                  <span className="font-serif font-semibold text-[rgb(var(--color-fg))]">
                    {pick(activeRegionData.name, lang, activeRegionData.nameJa)}
                  </span>
                  <button
                    type="button"
                    onClick={() => drillRegion(null)}
                    className="rounded-full border border-[rgb(var(--color-border))] px-2 py-0.5 text-[11px] text-[rgb(var(--color-fg-muted))] transition hover:bg-[rgb(var(--color-bg-subtle))]"
                  >
                    {t("back", lang)}
                  </button>
                </>
              )}
            </div>

            {activeRegionData?.description?.en && (
              <p className="mt-1 text-[11px] leading-relaxed text-[rgb(var(--color-fg-muted))]">
                {activeRegionData.description.en}
              </p>
            )}

            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("regions", lang)}>
              {data.regions.map((region) => {
                const active = activeRegion === region.id;
                return (
                  <button
                    key={region.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => drillRegion(active ? null : region.id)}
                    className={
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition " +
                      (active
                        ? "bg-[rgb(var(--color-brand))] text-white shadow-sm"
                        : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: region.color }}
                    />
                    {pick(region.name, lang, region.nameJa)}
                  </button>
                );
              })}
            </div>

            {/* Search */}
            <form className="relative" onSubmit={(e) => e.preventDefault()}>
              <div className="flex gap-2">
                <input
                  className="input flex-1 rounded-full"
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={t("searchPlaceholder", lang)}
                  aria-label={t("search", lang)}
                />
                <button className="btn btn-primary btn-sm rounded-full px-4" type="submit">
                  {t("search", lang)}
                </button>
              </div>
              {searchText.trim() && (
                <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-1 shadow-lg">
                  {searching ? (
                    <li className="px-3 py-2 text-xs text-[rgb(var(--color-fg-muted))]">
                      {t("searching", lang)}
                    </li>
                  ) : searchError ? (
                    <li className="px-3 py-2 text-xs text-[rgb(var(--color-danger))]">
                      {t("searchError", lang)}
                    </li>
                  ) : results.length === 0 ? (
                    <li className="px-3 py-2 text-xs text-[rgb(var(--color-fg-muted))]">
                      {t("noResults", lang)}
                    </li>
                  ) : (
                    results.map((result, i) => (
                      <li key={`${result.type}-${result.id}-${i}`}>
                        <button
                          type="button"
                          onClick={() => {
                            selectResult(result);
                            setSearchText("");
                            setResults([]);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs transition hover:bg-[rgb(var(--color-brand-light))]"
                        >
                          <span className="shrink-0 rounded bg-[rgb(var(--color-bg-subtle))] px-1.5 py-0.5 text-[10px] text-[rgb(var(--color-fg-muted))]">
                            {t(RESULT_UI[result.type], lang)}
                          </span>
                          <span className="truncate font-serif text-[rgb(var(--color-fg))]">
                            {result.labelJa}
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </form>

            {/* Layer toggles */}
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("layers", lang)}>
              <span className="mr-1 text-[11px] font-semibold text-[rgb(var(--color-fg-subtle))]">
                {t("layers", lang)}
              </span>
              {LAYERS.map((layer) => (
                <button
                  key={layer}
                  type="button"
                  aria-pressed={layers[layer]}
                  onClick={() => setLayers((current) => ({ ...current, [layer]: !current[layer] }))}
                  className={
                    "rounded-full px-3 py-1 text-[11px] font-semibold transition " +
                    (layers[layer]
                      ? "bg-[rgb(var(--color-brand))] text-white shadow-sm"
                      : "bg-[rgb(var(--color-bg-subtle))] text-[rgb(var(--color-fg-muted))] hover:bg-[rgb(var(--color-border))]")
                  }
                >
                  {t(LAYER_UI[layer], lang)}
                </button>
              ))}
              {layers.気候 && (
                <span className="ml-1 flex flex-wrap items-center gap-1">
                  {(Object.keys(CLIMATE_ZONES) as (keyof typeof CLIMATE_ZONES)[]).map((zone) => (
                    <span
                      key={zone}
                      className="inline-flex items-center gap-1 text-[10px] text-[rgb(var(--color-fg-muted))]"
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block h-2 w-2 rounded-sm"
                        style={{ backgroundColor: CLIMATE_ZONES[zone].color }}
                      />
                      {CLIMATE_ZONES[zone].label[lang]}
                    </span>
                  ))}
                </span>
              )}
            </div>

            {/* Map */}
            <div className="overflow-hidden rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-bg-subtle))]">
              <svg
                viewBox={data.meta.viewBox || "0 0 900 960"}
                role="group"
                aria-label={t("title", lang)}
                className="block h-auto w-full"
              >
                {data.prefectures.map((pref) => {
                  const region = regionById.get(pref.regionId);
                  const dimmed = activeRegion !== null && pref.regionId !== activeRegion;
                  const selected = selectedId === pref.id;
                  const hovered = hoveredId === pref.id;
                  const fill = layers.気候
                    ? CLIMATE_ZONES[pref.climateZone].color
                    : region?.color || "#d6d3d1";
                  return (
                    <path
                      key={pref.id}
                      d={pref.path}
                      fill={fill}
                      stroke={selected || hovered ? "#1d4ed8" : "#ffffff"}
                      strokeWidth={selected ? 2.6 : hovered ? 2 : 0.7}
                      tabIndex={0}
                      role="button"
                      aria-label={`${pref.nameJa}${selected ? " ✓" : ""}`}
                      aria-pressed={selected}
                      className={
                        "cursor-pointer outline-none transition-opacity duration-150 " +
                        (dimmed ? "opacity-20" : "opacity-100")
                      }
                      onClick={() => selectPrefecture(pref.id, pref.regionId)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          selectPrefecture(pref.id, pref.regionId);
                        }
                      }}
                      onMouseEnter={() => setHoveredId(pref.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onFocus={() => setHoveredId(pref.id)}
                      onBlur={() => setHoveredId(null)}
                    />
                  );
                })}

                {layers.名産 &&
                  data.prefectures.map((pref) => {
                    if (activeRegion && pref.regionId !== activeRegion) return null;
                    const label = pick(pref.facts?.specialty, lang);
                    if (!label) return null;
                    return (
                      <text
                        key={`specialty-${pref.id}`}
                        x={pref.centroid[0]}
                        y={pref.centroid[1]}
                        textAnchor="middle"
                        fontSize={9}
                        fill="#1f2937"
                        stroke="#ffffff"
                        strokeWidth={2.4}
                        paintOrder="stroke"
                        className="pointer-events-none font-serif"
                      >
                        {label}
                      </text>
                    );
                  })}

                {visiblePoints.map((point) => {
                  if (
                    activeRegion &&
                    point.prefectureIds.length > 0 &&
                    !point.prefectureIds.some(
                      (id) => regionById.get(activeRegion)?.prefectureIds.includes(id)
                    )
                  ) {
                    return null;
                  }
                  const [x, y] = latLonToSvg(point.lat, point.lon);
                  const highlight = highlightedPoint === point.id;
                  return (
                    <g key={point.id} className="pointer-events-none">
                      <circle
                        cx={x}
                        cy={y}
                        r={highlight ? 6 : 3.5}
                        fill={highlight ? "#dc2626" : "#2563eb"}
                        stroke="#ffffff"
                        strokeWidth={1.4}
                      />
                      <text
                        x={x + 6}
                        y={y + 3}
                        fontSize={11}
                        fill={highlight ? "#b91c1c" : "#111827"}
                        stroke="#ffffff"
                        strokeWidth={2.6}
                        paintOrder="stroke"
                        className="font-serif"
                      >
                        {pick(point.label, lang, point.labelJa)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {showDetail && (
            <aside className="w-full shrink-0 lg:w-72">
              <div className="card space-y-3 lg:sticky lg:top-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--color-fg-subtle))]">
                  {t("detail", lang)}
                </p>
                {detailLoading ? (
                  <p className="text-xs text-[rgb(var(--color-fg-muted))]">
                    {t("detailLoading", lang)}
                  </p>
                ) : detailError ? (
                  <div className="text-xs text-[rgb(var(--color-danger))]">
                    <p>{t("detailError", lang)}</p>
                    <p className="mt-1 opacity-80">{detailError}</p>
                  </div>
                ) : !detail ? (
                  <p className="text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                    {t("detailHint", lang)}
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <h4 className="font-serif text-lg font-bold text-[rgb(var(--color-fg))]">
                        {pick(detail.name, lang, detail.nameJa)}
                      </h4>
                      {lang !== "en" && (
                        <p className="text-xs font-medium text-[rgb(var(--color-brand))]">
                          {detail.name.en}
                        </p>
                      )}
                      <p className="text-[11px] text-[rgb(var(--color-fg-subtle))]">
                        {detail.nameKana}
                      </p>
                      <p className="mt-0.5 text-xs text-[rgb(var(--color-fg-muted))]">
                        {regionById.has(detail.regionId)
                          ? pick(regionById.get(detail.regionId)?.name, lang, regionById.get(detail.regionId)?.nameJa)
                          : detail.regionId}
                      </p>
                      {detail.description?.en && (
                        <p className="mt-2 rounded-md bg-[rgb(var(--color-bg-subtle))] p-2 text-xs leading-relaxed text-[rgb(var(--color-fg-muted))]">
                          {detail.description.en}
                        </p>
                      )}
                    </div>

                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                      <dt className="font-semibold text-[rgb(var(--color-fg-subtle))]">
                        {t("capital", lang)}
                      </dt>
                      <dd className="font-serif text-[rgb(var(--color-fg))]">
                        {pick(detail.capital, lang, detail.capitalJa)}
                      </dd>
                      <dt className="font-semibold text-[rgb(var(--color-fg-subtle))]">
                        {t("area", lang)}
                      </dt>
                      <dd className="text-[rgb(var(--color-fg))]">
                        {detail.areaKm2.toLocaleString("ja-JP")} km²
                      </dd>
                      <dt className="font-semibold text-[rgb(var(--color-fg-subtle))]">
                        {t("population", lang)}
                      </dt>
                      <dd className="text-[rgb(var(--color-fg))]">
                        {detail.population.toLocaleString("ja-JP")} 人
                      </dd>
                    </dl>

                    <div className="space-y-1.5">
                      {(["terrain", "climate", "specialty"] as const).map((key) => (
                        <div key={key} className="rounded-md bg-[rgb(var(--color-bg-subtle))] p-2">
                          <p className="text-[10px] font-bold text-[rgb(var(--color-fg-subtle))]">
                            {t(key, lang)}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-[rgb(var(--color-fg))]">
                            {pick(detail.facts?.[key], lang) || t("none", lang)}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-2 border-t border-[rgb(var(--color-border))] pt-3">
                      <ChipGroup
                        title={t("relatedTopics", lang)}
                        empty={t("none", lang)}
                        items={(detail.links?.topics || []).map((item) => ({
                          id: item.id,
                          label: pick(
                            { ja: item.titleJa, en: item.title, vi: item.title },
                            lang,
                            item.titleJa
                          ),
                        }))}
                        onSelect={onSelectTopic}
                      />
                      <ChipGroup
                        title={t("relatedGallery", lang)}
                        empty={t("none", lang)}
                        items={(detail.links?.gallery || []).map((item) => ({
                          id: item.id,
                          label: item.titleJa || item.id,
                        }))}
                        onSelect={onSelectGallery}
                      />
                      <ChipGroup
                        title={t("relatedPlaces", lang)}
                        empty={t("none", lang)}
                        items={(detail.links?.places || []).map((item) => ({
                          id: item.id,
                          label: item.titleJa || item.id,
                        }))}
                        onSelect={onSelectPlace}
                      />
                    </div>
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      )}

      <p className="text-[10px] text-[rgb(var(--color-fg-subtle))]">{t("credit", lang)}</p>
    </section>
  );
}
