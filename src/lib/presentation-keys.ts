export type PresentationKeyEvent = {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  repeat?: boolean;
};

type Direction = -1 | 1 | null;

export function createPresentationControls(): {
  keydown(event: PresentationKeyEvent): Direction;
  keyup(event: PresentationKeyEvent): Direction;
  reset(): void;
} {
  const heldKeys = new Set<string>();
  const keyId = (event: PresentationKeyEvent) => event.code || event.key.toLowerCase();

  return {
    keydown(event) {
      const id = keyId(event);
      const held = heldKeys.has(id);
      heldKeys.add(id);
      if (held || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return null;
      if (event.key === " " || event.code === "Space") return event.shiftKey ? -1 : 1;
      if (event.shiftKey) return null;
      if (event.key === "ArrowLeft") return -1;
      if (event.key === "ArrowRight") return 1;
      return null;
    },
    keyup(event) {
      heldKeys.delete(keyId(event));
      return null;
    },
    reset() {
      heldKeys.clear();
    },
  };
}
