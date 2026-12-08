"use client";

/**
 * Japanese playback through the Web Speech API.
 *
 * Quality is mostly decided by the voice the browser exposes, so we pick a
 * Japanese voice explicitly instead of trusting the default. Long passages are
 * split at sentence/clause boundaries — this both adds natural phrasing pauses
 * and works around browsers that truncate utterances after ~15 seconds.
 */

export type SpeechStyle = "word" | "sentence";

export interface SpeakOptions {
  style?: SpeechStyle;
  rate?: number;
  pitch?: number;
  volume?: number;
  /** Called when this request finishes or is replaced by another request. */
  onEnd?: () => void;
}

const WORD_RATE = 0.85;
const SENTENCE_RATE = 0.98;
const MAX_CHUNK = 110;

// Voices load asynchronously in Chrome/Firefox; refresh when they arrive.
let cachedVoices: SpeechSynthesisVoice[] = [];
let preferredVoice: SpeechSynthesisVoice | null = null;
let voicesLoaded = false;

let generation = 0;
let activeCount = 0;
let pendingTimer: number | null = null;
let watchdogTimer: number | null = null;
let currentOnEnd: (() => void) | null = null;

function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

const PREFERRED_VOICES = [
  /google\s*日本語/i,
  /google.*japanese/i,
  /haruka/i,
  /ayumi/i,
  /kyoko/i,
  /o-ren/i,
  /otoya/i,
  /nanami/i,
  /seiji/i,
  /ichiro/i,
];
const DISFAVORED_VOICES = /espeak|pico|festival|flite/i;

function voiceScore(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.replace("_", "-").toLowerCase();
  if (!lang.startsWith("ja")) return -Infinity;

  let score = 0;
  const preferred = PREFERRED_VOICES.findIndex((re) => re.test(voice.name));
  if (preferred >= 0) score += 200 - preferred * 10;
  if (/neural|online|premium|natural|enhanced/i.test(voice.name)) score += 30;
  if (DISFAVORED_VOICES.test(voice.name)) score -= 200;
  if (voice.localService) score += 5;
  return score;
}

function selectVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const score = voiceScore(voice);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return bestScore > -Infinity ? best : null;
}

function refreshVoices() {
  if (!canSpeak()) return;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;
  cachedVoices = voices;
  preferredVoice = selectVoice(voices);
  voicesLoaded = true;
}

if (canSpeak()) {
  refreshVoices();
  window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
}

function getVoice(): SpeechSynthesisVoice | null {
  if (!voicesLoaded || (!preferredVoice && cachedVoices.length === 0)) refreshVoices();
  return preferredVoice;
}

function finishRequest() {
  const callback = currentOnEnd;
  currentOnEnd = null;
  callback?.();
}

function clearWatchdog() {
  if (watchdogTimer !== null) {
    window.clearTimeout(watchdogTimer);
    watchdogTimer = null;
  }
}

function normalize(text: string): string {
  return text
    .replace(/\s+/g, " ")
    // Stray spaces between Japanese characters create unnatural micro-pauses.
    .replace(
      /(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])\s+(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu,
      ""
    )
    .trim();
}

function chunkText(text: string): string[] {
  const chars = [...text];
  if (chars.length <= MAX_CHUNK) return [text];

  const chunks: string[] = [];
  let buffer = "";
  let length = 0;
  const flush = () => {
    if (buffer.trim()) chunks.push(buffer.trim());
    buffer = "";
    length = 0;
  };

  for (const char of chars) {
    buffer += char;
    length += 1;
    if (/[。！？!?]/.test(char) && length >= 16) flush();
    else if (/[、；;]/.test(char) && length >= MAX_CHUNK * 0.6) flush();
    else if (length >= MAX_CHUNK) flush();
  }
  flush();
  return chunks;
}

function inferStyle(text: string): SpeechStyle {
  return !/[、。！？!?\n]/.test(text) && [...text].length <= 12 ? "word" : "sentence";
}

/** Stop whatever is playing right now. */
export function stopSpeech(): void {
  generation += 1;
  activeCount = 0;
  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  clearWatchdog();
  if (canSpeak()) window.speechSynthesis.cancel();
  finishRequest();
}

/** Read Japanese text aloud with an explicitly chosen voice and natural pacing. */
export function speakJapanese(text: string, options: SpeakOptions = {}): void {
  const prepared = canSpeak() ? normalize(text) : "";
  if (!prepared) {
    options.onEnd?.();
    return;
  }

  // Cancel any in-flight playback and notify whoever owned it.
  stopSpeech();
  const gen = generation;
  currentOnEnd = options.onEnd ?? null;

  const chunks = chunkText(prepared);
  const voice = getVoice();
  const style = options.style ?? inferStyle(prepared);
  const rate = options.rate ?? (style === "word" ? WORD_RATE : SENTENCE_RATE);
  activeCount = chunks.length;

  // Some browsers silently stop without firing onend/onerror. Release the UI
  // after a generous estimate (~8 mora/s) so a button can never get stuck.
  const estimatedMs = Math.max(8000, (prepared.length / (rate * 8)) * 1000 + 4000);
  watchdogTimer = window.setTimeout(() => {
    watchdogTimer = null;
    if (gen !== generation) return;
    activeCount = 0;
    finishRequest();
    window.speechSynthesis.cancel();
  }, estimatedMs);

  // A macrotask lets cancel() settle before new utterances are queued; without
  // it Chrome sometimes drops the first utterance of the new request.
  pendingTimer = window.setTimeout(() => {
    pendingTimer = null;
    if (gen !== generation) return;

    chunks.forEach((part) => {
      const utterance = new SpeechSynthesisUtterance(part);
      utterance.lang = "ja-JP";
      if (voice) utterance.voice = voice;
      utterance.rate = rate;
      utterance.pitch = options.pitch ?? 1;
      utterance.volume = options.volume ?? 1;

      const finish = () => {
        if (gen !== generation) return;
        activeCount = Math.max(0, activeCount - 1);
        if (activeCount === 0) {
          clearWatchdog();
          finishRequest();
        }
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    });
  }, 0);
}
