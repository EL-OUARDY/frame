"use client";

import { useEffect, useRef, useState } from "react";

const MINIMUM_LOGO_DURATION_MS = 1200;

export function useWorkspaceLoading(ready: boolean) {
  const [phase, setPhase] = useState<"loading" | "revealing" | "ready">("loading");
  const mountedAt = useRef<number | null>(null);

  useEffect(() => { mountedAt.current ??= performance.now(); }, []);

  useEffect(() => {
    if (!ready) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false;
    let frame = 0;
    let revealTimer = 0;
    let introTimer = 0;
    let fontTimer = 0;
    const elapsed = performance.now() - (mountedAt.current ?? performance.now());
    const intro = new Promise<void>((resolve) => {
      introTimer = window.setTimeout(resolve, Math.max(0, MINIMUM_LOGO_DURATION_MS - elapsed));
    });
    const fonts = new Promise<void>((resolve) => {
      // A slow or unavailable font must never leave the workspace behind the logo.
      fontTimer = window.setTimeout(resolve, 1200);
      document.fonts.ready.then(() => resolve(), () => resolve());
    });
    void Promise.all([intro, fonts]).then(() => {
      if (cancelled) return;
      window.clearTimeout(fontTimer);
      frame = requestAnimationFrame(() => {
        if (reducedMotion) {
          setPhase("ready");
          return;
        }
        setPhase("revealing");
        revealTimer = window.setTimeout(() => setPhase("ready"), 300);
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(introTimer);
      window.clearTimeout(fontTimer);
      window.clearTimeout(revealTimer);
    };
  }, [ready]);

  return phase;
}
