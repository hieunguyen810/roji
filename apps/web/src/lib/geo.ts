// Shared types and helpers for the interactive Japan map.
// Kept dependency-free: plain SVG projection and a tiny UI string dictionary.

export type Lang = "ja" | "en" | "vi";
export type Tr = Record<Lang, string>;

export type Region = {
  id: string;
  nameJa: string;
  nameKana: string;
  name: { en: string; vi: string };
  color: string;
  description?: { en: string; vi: string };
  prefectureIds: number[];
};

export type Prefecture = {
  id: number;
  nameJa: string;
  nameKana: string;
  name: { en: string; vi: string };
  regionId: string;
  capitalJa: string;
  capital: { en: string; vi: string };
  description?: { en: string; vi: string };
  areaKm2: number;
  population: number;
  populationAsOf: string;
  climateZone: "subarctic" | "snow" | "temperate" | "subtropical";
  bbox: [number, number, number, number];
  centroid: [number, number];
  path: string;
  facts: {
    terrain: Partial<Tr>;
    climate: Partial<Tr>;
    specialty: Partial<Tr>;
  };
};

export type PrefectureDetail = Prefecture & {
  links: {
    topics: { id: string; titleJa?: string; title?: string }[];
    gallery: { id: string; titleJa?: string }[];
    places: { id: string; titleJa?: string }[];
  };
};

export type GeoPoint = {
  id: string;
  labelJa: string;
  labelKana: string;
  label: { en: string; vi: string };
  lat: number;
  lon: number;
  type: string;
  layers: string[];
  prefectureIds: number[];
  topicIds: string[];
  galleryIds: string[];
};

export type GeoMeta = {
  viewBox: string;
  sources?: string[];
  layers?: string[];
  regions?: number;
  prefectures?: number;
  points?: number;
};

export type GeoLinks = {
  byPrefecture: Record<string, { topicIds: string[]; galleryIds: string[]; placeIds: string[] }>;
  byRegion: Record<string, { topicIds?: string[]; galleryIds?: string[]; placeIds?: string[] }>;
  byLayer: Record<string, { topicIds?: string[]; galleryIds?: string[]; placeIds?: string[] }>;
};

export type SearchResult = {
  type: "region" | "prefecture" | "point" | "topic";
  id: string | number;
  labelJa: string;
  regionId?: string;
  prefectureIds?: number[];
};

/** UI strings shown by the map. Japanese is always the default. */
export const UI = {
  title: { ja: "日本地図", en: "Map of Japan", vi: "Bản đồ Nhật Bản" },
  switchLanguage: {
    ja: "表示言語を切り替える",
    en: "Switch display language",
    vi: "Đổi ngôn ngữ hiển thị",
  },
  loading: { ja: "地図を読み込み中…", en: "Loading map…", vi: "Đang tải bản đồ…" },
  loadError: { ja: "地図を読み込めませんでした", en: "Could not load the map", vi: "Không thể tải bản đồ" },
  retry: { ja: "再読み込み", en: "Retry", vi: "Thử lại" },
  japan: { ja: "日本", en: "Japan", vi: "Nhật Bản" },
  back: { ja: "戻る", en: "Back", vi: "Quay lại" },
  regions: { ja: "地方", en: "Regions", vi: "Vùng" },
  layers: { ja: "レイヤー", en: "Layers", vi: "Lớp" },
  terrain: { ja: "地形", en: "Terrain", vi: "Địa hình" },
  climate: { ja: "気候", en: "Climate", vi: "Khí hậu" },
  specialty: { ja: "名産", en: "Specialty", vi: "Đặc sản" },
  searchPlaceholder: {
    ja: "地名・地形・トピックを検索",
    en: "Search places, features, topics",
    vi: "Tìm địa danh, địa hình, chủ đề",
  },
  search: { ja: "検索", en: "Search", vi: "Tìm" },
  searching: { ja: "検索中…", en: "Searching…", vi: "Đang tìm…" },
  noResults: { ja: "該当なし", en: "No results", vi: "Không có kết quả" },
  searchError: { ja: "検索できませんでした", en: "Search failed", vi: "Tìm kiếm thất bại" },
  prefectures: { ja: "都道府県", en: "Prefectures", vi: "Các tỉnh" },
  point: { ja: "地点", en: "Place", vi: "Địa điểm" },
  topic: { ja: "トピック", en: "Topic", vi: "Chủ đề" },
  detail: { ja: "詳細", en: "Details", vi: "Chi tiết" },
  detailHint: {
    ja: "地図上の都道府県を選んでください",
    en: "Select a prefecture on the map",
    vi: "Chọn một tỉnh trên bản đồ",
  },
  detailLoading: { ja: "詳細を読み込み中…", en: "Loading details…", vi: "Đang tải chi tiết…" },
  detailError: { ja: "詳細を読み込めませんでした", en: "Could not load details", vi: "Không thể tải chi tiết" },
  capital: { ja: "県庁所在地", en: "Capital", vi: "Thủ phủ" },
  area: { ja: "面積", en: "Area", vi: "Diện tích" },
  population: { ja: "人口", en: "Population", vi: "Dân số" },
  relatedTopics: { ja: "関連トピック", en: "Related topics", vi: "Chủ đề liên quan" },
  relatedGallery: { ja: "関連資料", en: "Related items", vi: "Tư liệu liên quan" },
  relatedPlaces: { ja: "関連する場所", en: "Related places", vi: "Địa điểm liên quan" },
  none: { ja: "なし", en: "None", vi: "Không có" },
  credit: {
    ja: "出典: 地球地図日本 (Global Map Japan)",
    en: "Source: Global Map Japan",
    vi: "Nguồn: Global Map Japan",
  },
} as const satisfies Record<string, Tr>;

export type UIKey = keyof typeof UI;

export function t(key: UIKey, lang: Lang): string {
  return UI[key][lang];
}

/** Pick a translation, falling back to Japanese then to any available value. */
export function pick(tr: Partial<Tr> | undefined, lang: Lang, jaFallback = ""): string {
  if (!tr) return jaFallback;
  if (lang === "ja") return tr.ja || jaFallback || tr.en || tr.vi || "";
  return tr[lang] || jaFallback || tr.ja || tr.en || tr.vi || "";
}

export const CLIMATE_ZONES: Record<Prefecture["climateZone"], { color: string; label: Tr }> = {
  subarctic: {
    color: "#8fbcd4",
    label: { ja: "亜寒帯", en: "Subarctic", vi: "Ôn đới lạnh" },
  },
  snow: {
    color: "#a6b9d6",
    label: { ja: "豪雪", en: "Heavy snow", vi: "Tuyết rơi nhiều" },
  },
  temperate: {
    color: "#a9c98f",
    label: { ja: "温帯", en: "Temperate", vi: "Ôn đới" },
  },
  subtropical: {
    color: "#e3c47a",
    label: { ja: "亜熱帯", en: "Subtropical", vi: "Nhiệt đới phụ" },
  },
};

// lon/lat -> SVG coordinates in the 900 x 960 prefecture viewBox.
const LON_MIN = 122.933493;
const LAT_MAX = 45.557331;
const LON_MAX = 145.8;
const LAT_MIN = 24.4;
const MID_LAT = 34.99;
const COS_MID = Math.cos((MID_LAT * Math.PI) / 180);
const MAP_W = (LON_MAX - LON_MIN) * COS_MID;
const MAP_H = LAT_MAX - LAT_MIN;
const SCALE = Math.min(880 / MAP_W, 880 / MAP_H);
const OFFSET_X = (900 - MAP_W * SCALE) / 2;
const OFFSET_Y = (960 - MAP_H * SCALE) / 2;

export function latLonToSvg(lat: number, lon: number): [number, number] {
  return [
    (lon - LON_MIN) * COS_MID * SCALE + OFFSET_X,
    (LAT_MAX - lat) * SCALE + OFFSET_Y,
  ];
}
