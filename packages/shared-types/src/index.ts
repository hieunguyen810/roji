// Shared TypeScript types for Roji.
// Generated from FastAPI OpenAPI schema in Phase 1+.

export type JlptLevel = "N5" | "N4" | "N3" | "N2" | "N1";

export interface Kanji {
  character: string;
  level: JlptLevel | null;
  strokes: number;
  meanings: string[];
  onyomi: string[];
  kunyomi: string[];
}

export interface Token {
  surface: string;
  base: string;
  reading: string;
  pos: string;
}

// ── Explore / Places ──────────────────────────────────────────────────────────

export interface FuriganaSegment {
  ruby: string;
  rt?: string;
  key?: string;
  base?: string;
}

export interface LookupEntry {
  reading?: string;
  meaning?: string;
  jlpt?: string;
  pos?: string;
}

export type LookupDictionary = Record<string, LookupEntry>;

export interface DialogueLine {
  speaker: string;
  ja: string;
  en?: string;
}

export interface Errand {
  text: string;
  dialogue?: DialogueLine[];
}

export interface Vocab {
  word: string;
  reading: string;
  meaning: string;
  jlpt: string;
  example: string;
  examples?: string[];
  exampleFurigana?: FuriganaSegment[];
  examplesFurigana?: FuriganaSegment[][];
  dialogue?: DialogueLine[];
  notes?: string;
}

export interface SceneObject {
  id: string;
  label: string;
  /** [x, y, width, height] in the scene's coordinate space. */
  bbox: [number, number, number, number];
  vocab: Vocab;
}

export interface SceneConnection {
  /** Id of the scene this exit leads to. */
  to: string;
  /** Japanese label shown on the hotspot, e.g. "駅へ". */
  label: string;
  bbox: [number, number, number, number];
}

/** A scripted person standing in the scene. Tapping opens a dialogue drawer. */
export interface SceneNpc {
  id: string;
  label: string;
  bbox: [number, number, number, number];
  greetingJa: string;
  greetingEn?: string;
  lines: DialogueLine[];
}

/** Japanese environmental signage overlaid on the art. Clickable when vocab is set. */
export interface SceneSign {
  id: string;
  text: string;
  bbox: [number, number, number, number];
  vertical?: boolean;
  tone?: "dark" | "red" | "paper";
  vocab?: Vocab;
}

export interface Scene {
  id: string;
  name: string;
  nameJa: string;
  width: number;
  height: number;
  background: string;
  connections?: SceneConnection[];
  objects: SceneObject[];
  npcs?: SceneNpc[];
  signs?: SceneSign[];
  story?: string | string[];
  storyFurigana?: FuriganaSegment[][];
  errands?: (string | Errand)[];
}

/** One entry in public/scenes/index.json — everything the chooser needs
 * without fetching every scene file. */
export interface SceneMeta {
  id: string;
  name: string;
  nameJa: string;
  src: string;
  background: string;
}
