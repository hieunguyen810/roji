"use client";

import { useCallback, useEffect, useState } from "react";

/** place id -> object ids the learner has opened at least once. */
type Discovered = Record<string, string[]>;

const KEY = "roji:discovered";

/** Local-first discovery tracking for the immersive places. */
export function useDiscoveredWords() {
  const [discovered, setDiscovered] = useState<Discovered>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const clean: Discovered = {};
        for (const [place, ids] of Object.entries(parsed)) {
          if (Array.isArray(ids)) {
            clean[place] = ids.filter((id): id is string => typeof id === "string");
          }
        }
        setDiscovered(clean);
      }
    } catch {
      // Corrupt or unavailable storage should never break the page.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(discovered));
    } catch {
      // Ignore quota / privacy-mode errors.
    }
  }, [discovered, loaded]);

  const markDiscovered = useCallback((placeId: string, objectId: string) => {
    setDiscovered((prev) => {
      const ids = prev[placeId] ?? [];
      if (ids.includes(objectId)) return prev;
      return { ...prev, [placeId]: [...ids, objectId] };
    });
  }, []);

  const isDiscovered = useCallback(
    (placeId: string, objectId: string) => (discovered[placeId] ?? []).includes(objectId),
    [discovered]
  );

  const countFor = useCallback(
    (placeId: string) => discovered[placeId]?.length ?? 0,
    [discovered]
  );

  return { discovered, isDiscovered, markDiscovered, countFor, loaded };
}
