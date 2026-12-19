"use client";

import { useEffect, useState } from "react";

/**
 * Renders a scene SVG inline (instead of <img>) so its layers can be
 * parallaxed and animated with CSS. The SVGs are self-authored static
 * files; we still strip scripts/handlers/external refs before injecting.
 * Falls back to a plain <img> until the inline markup arrives.
 * Ambient CSS animations pause while the tab is hidden.
 */

const cache = new Map<string, string>();

function sanitizeSvg(raw: string): string | null {
  const doc = new DOMParser().parseFromString(raw, "image/svg+xml");
  if (doc.querySelector("parsererror")) return null;
  doc.querySelectorAll("script, foreignObject, animate, animateTransform, set, image").forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim();
      if (name.startsWith("on")) el.removeAttribute(attr.name);
      else if ((name === "href" || name === "xlink:href") && !value.startsWith("#")) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return new XMLSerializer().serializeToString(doc.documentElement);
}

export default function SceneArt({
  src,
  label,
  onClick,
}: {
  src: string;
  label: string;
  onClick?: () => void;
}) {
  const [markup, setMarkup] = useState<string | null>(() => cache.get(src) ?? null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cached = cache.get(src);
    if (cached) {
      setMarkup(cached);
      return;
    }
    setMarkup(null);
    fetch(src)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((raw) => {
        if (cancelled) return;
        const clean = sanitizeSvg(raw);
        if (clean) cache.set(src, clean);
        setMarkup(clean);
      })
      .catch(() => {
        if (!cancelled) setMarkup(null);
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    function onVisibility() {
      setPaused(document.hidden);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return (
    <div
      role="img"
      aria-label={label}
      onClick={onClick}
      className={`scene-art absolute inset-0 ${paused ? "scene-paused" : ""}`}
    >
      {markup ? (
        <div
          className="absolute inset-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: markup }}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={label}
          className="absolute inset-0 h-full w-full object-cover select-none"
          draggable={false}
        />
      )}
    </div>
  );
}
