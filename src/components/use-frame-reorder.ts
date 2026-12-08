"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

type Axis = "horizontal" | "vertical";

type Drag = {
  id: string;
  beforeId: string | null;
  afterId: string | null;
  offset: number;
};

type Gesture = {
  id: string;
  pointerId: number;
  button: HTMLButtonElement;
  axis: Axis;
  startX: number;
  startY: number;
  startScroll: number;
  x: number;
  y: number;
  active: boolean;
  frame: number;
};

export function useFrameReorder(
  stripRef: RefObject<HTMLDivElement | null>,
  onMove: (id: string, toIndex: number) => void,
  orderKey: string,
  axis: Axis = "horizontal",
) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const suppressedPointerRef = useRef<number | null>(null);
  const clickTimerRef = useRef<number | undefined>(undefined);

  const clearClickSuppression = useCallback(() => {
    window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = undefined;
    suppressedPointerRef.current = null;
  }, []);

  const cancel = useCallback((updateState = true) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    gestureRef.current = null;
    cancelAnimationFrame(gesture.frame);
    if (gesture.button.hasPointerCapture(gesture.pointerId)) {
      gesture.button.releasePointerCapture(gesture.pointerId);
    }
    if (updateState) setDrag(null);
  }, []);

  const position = useCallback((gesture: Gesture) => {
    const strip = stripRef.current;
    if (!strip || !gesture.button.isConnected) return null;
    const cards = Array.from(strip.querySelectorAll<HTMLElement>("[data-slide-id]"));
    const fromIndex = cards.findIndex((card) => card.dataset.slideId === gesture.id);
    if (fromIndex < 0) return null;
    const remaining = cards.filter((card) => card.dataset.slideId !== gesture.id);
    const bounds = strip.getBoundingClientRect();
    const horizontal = gesture.axis === "horizontal";
    const pointer = horizontal ? gesture.x : gesture.y;
    const inside = gesture.x >= bounds.left && gesture.x <= bounds.right && gesture.y >= bounds.top && gesture.y <= bounds.bottom;
    const nextIndex = remaining.findIndex((card) => {
      const rect = card.getBoundingClientRect();
      return pointer < (horizontal ? rect.left + rect.width / 2 : rect.top + rect.height / 2);
    });
    const toIndex = nextIndex < 0 ? remaining.length : nextIndex;
    return {
      fromIndex,
      toIndex,
      inside,
      drag: {
        id: gesture.id,
        beforeId: inside ? remaining[toIndex]?.dataset.slideId ?? null : null,
        afterId: inside && toIndex === remaining.length ? remaining[toIndex - 1]?.dataset.slideId ?? null : null,
        offset: pointer - (horizontal ? gesture.startX : gesture.startY) + (horizontal ? strip.scrollLeft : strip.scrollTop) - gesture.startScroll,
      },
    };
  }, [stripRef]);

  const publish = useCallback((gesture: Gesture) => {
    const next = position(gesture);
    if (!next) { cancel(); return; }
    setDrag((current) => current && current.id === next.drag.id && current.beforeId === next.drag.beforeId && current.afterId === next.drag.afterId && current.offset === next.drag.offset ? current : next.drag);
  }, [cancel, position]);

  const startScrolling = useCallback((gesture: Gesture) => {
    let previousTime: number | undefined;
    const horizontal = gesture.axis === "horizontal";
    const scrollPosition = horizontal ? "scrollLeft" : "scrollTop";
    const tick = (time: number) => {
      if (gestureRef.current !== gesture) return;
      const strip = stripRef.current;
      if (!strip) { cancel(); return; }
      const bounds = strip.getBoundingClientRect();
      const edge = Math.min(48, (horizontal ? bounds.width : bounds.height) / 4);
      const start = horizontal ? bounds.left : bounds.top;
      const end = horizontal ? bounds.right : bounds.bottom;
      const pointer = horizontal ? gesture.x : gesture.y;
      const inside = gesture.y >= bounds.top && gesture.y <= bounds.bottom && gesture.x >= bounds.left && gesture.x <= bounds.right;
      const direction = !inside ? 0 : pointer < start + edge
        ? -Math.min(1, (start + edge - pointer) / edge)
        : pointer > end - edge ? Math.min(1, (pointer - end + edge) / edge) : 0;
      const elapsed = previousTime === undefined ? 16 : Math.min(32, time - previousTime);
      previousTime = time;
      if (direction) strip[scrollPosition] += direction * elapsed * 0.6;
      publish(gesture);
      if (gestureRef.current === gesture) gesture.frame = requestAnimationFrame(tick);
    };
    gesture.frame = requestAnimationFrame(tick);
  }, [cancel, publish, stripRef]);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLButtonElement>, id: string, allowTouch = false) => {
    if (!event.isPrimary || event.button !== 0 || (event.pointerType === "touch" && !allowTouch) || gestureRef.current) return;
    const strip = stripRef.current;
    if (!strip) return;
    clearClickSuppression();
    gestureRef.current = {
      id,
      pointerId: event.pointerId,
      button: event.currentTarget,
      axis,
      startX: event.clientX,
      startY: event.clientY,
      startScroll: axis === "horizontal" ? strip.scrollLeft : strip.scrollTop,
      x: event.clientX,
      y: event.clientY,
      active: false,
      frame: 0,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, [axis, clearClickSuppression, stripRef]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    if (!gesture.active) {
      if (Math.hypot(gesture.x - gesture.startX, gesture.y - gesture.startY) < 6) return;
      gesture.active = true;
      suppressedPointerRef.current = gesture.pointerId;
      startScrolling(gesture);
    }
    event.preventDefault();
    publish(gesture);
  }, [publish, startScrolling]);

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    const drop = gesture.active ? position(gesture) : null;
    cancel();
    if (drop?.inside && drop.toIndex !== drop.fromIndex) onMove(gesture.id, drop.toIndex);
  }, [cancel, onMove, position]);

  const onPointerCancel = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerId === gestureRef.current?.pointerId) cancel();
  }, [cancel]);

  const onClickCapture = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (suppressedPointerRef.current === null || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
    clearClickSuppression();
  }, [clearClickSuppression]);

  useLayoutEffect(() => { cancel(); }, [axis, cancel, orderKey]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !gestureRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    const onBlur = () => cancel();
    const onDown = () => { if (!gestureRef.current) clearClickSuppression(); };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId === suppressedPointerRef.current) {
        // A click follows pointerup in the same task; clear even if no click fires.
        clickTimerRef.current = window.setTimeout(clearClickSuppression, 0);
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      cancel(false);
      clearClickSuppression();
    };
  }, [cancel, clearClickSuppression]);

  return { drag, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture: onPointerCancel, onClickCapture };
}
