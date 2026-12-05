import type { FuriganaSegment, LookupEntry } from "@/components/RubyText";

export type ReadingLevel = "N5" | "N4" | "N3" | "N2" | "N1";

export type ReadingVocab = LookupEntry & { surface: string };

export type ReadingParagraph = {
  ja: string;
  en?: string;
  hiragana?: string;
  furigana?: FuriganaSegment[];
};

/** Lightweight shape returned by GET /learning/readings. */
export type ReadingSummary = {
  id: string;
  level: ReadingLevel;
  title_ja: string;
  title_en: string;
  japanese: string;
  reading_hiragana?: string;
  english: string;
  char_count?: number;
  paragraph_count?: number;
  est_minutes?: number;
  has_furigana?: boolean;
};

/** Full article returned by GET /learning/readings/{id}. */
export type Reading = ReadingSummary & {
  paragraphs?: ReadingParagraph[];
  vocabulary?: ReadingVocab[];
};

export const READING_LEVELS: ReadingLevel[] = ["N5", "N4", "N3", "N2", "N1"];
