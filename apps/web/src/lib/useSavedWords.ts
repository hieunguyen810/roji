"use client";

import { useCallback, useEffect, useState } from "react";

export type SavedWord = {
  word: string;
  reading?: string;
  meaning?: string;
  jlpt?: string;
  pos?: string;
  source?: string;
  savedAt?: number;
};

const KEY = "roji:saved-words";

/** Local-first word list shared by the reader (and available to other pages). */
export function useSavedWords() {
  const [saved, setSaved] = useState<SavedWord[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSaved(parsed);
      }
    } catch {
      // Corrupt or unavailable storage should never break the reader.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // Ignore quota / privacy-mode errors.
    }
  }, [saved, loaded]);

  const isSaved = useCallback((word: string) => saved.some((w) => w.word === word), [saved]);

  const toggle = useCallback((entry: Omit<SavedWord, "savedAt">) => {
    setSaved((prev) =>
      prev.some((w) => w.word === entry.word)
        ? prev.filter((w) => w.word !== entry.word)
        : [{ ...entry, savedAt: Date.now() }, ...prev]
    );
  }, []);

  const remove = useCallback((word: string) => {
    setSaved((prev) => prev.filter((w) => w.word !== word));
  }, []);

  const clear = useCallback(() => setSaved([]), []);

  return { saved, isSaved, toggle, remove, clear, loaded };
}
