"use client";

import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

function subscribeToFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

const serverSnapshot = () => false;

export function usePresentation(targetRef: RefObject<HTMLElement | null>) {
  const [isEntering, setIsEntering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pendingEntry = useRef<Promise<boolean> | null>(null);
  const mounted = useRef(false);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const getSnapshot = useCallback(() => {
    const target = targetRef.current;
    return target !== null && target.ownerDocument.fullscreenElement === target;
  }, [targetRef]);
  const isPresenting = useSyncExternalStore(subscribeToFullscreen, getSnapshot, serverSnapshot);

  const dismissError = useCallback(() => {
    if (mounted.current) setError(null);
  }, []);

  const enter = useCallback((): Promise<boolean> => {
    if (!mounted.current) return Promise.resolve(false);
    if (pendingEntry.current) return pendingEntry.current;
    if (getSnapshot()) return Promise.resolve(true);
    const target = targetRef.current;
    if (!target || typeof target.requestFullscreen !== "function") {
      setError("Fullscreen is unavailable in this browser.");
      return Promise.resolve(false);
    }

    setError(null);
    setIsEntering(true);
    let request: Promise<void>;
    try {
      // Make the native request in the click handler while user activation is live.
      request = target.requestFullscreen();
    } catch {
      setError("The browser could not start fullscreen.");
      setIsEntering(false);
      return Promise.resolve(false);
    }
    pendingEntry.current = request.then(
      () => mounted.current && getSnapshot(),
      () => {
        if (mounted.current) setError("The browser could not start fullscreen.");
        return false;
      },
    ).finally(() => {
      pendingEntry.current = null;
      if (mounted.current) setIsEntering(false);
    });
    return pendingEntry.current;
  }, [getSnapshot, targetRef]);

  const exit = useCallback(async (): Promise<void> => {
    const target = targetRef.current;
    if (!mounted.current || !target || target.ownerDocument.fullscreenElement !== target) return;
    try {
      await target.ownerDocument.exitFullscreen();
    } catch {
      if (mounted.current && getSnapshot()) setError("Press Escape to exit fullscreen.");
    }
  }, [getSnapshot, targetRef]);

  return { isPresenting, isEntering, error, dismissError, enter, exit };
}
