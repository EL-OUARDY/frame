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
  let controlDown = false;
  let shiftDown = false;
  let eligible = false;
  let shifted = false;
  const otherKeys = new Set<string>();
  const keyId = (event: PresentationKeyEvent) => event.code || event.key.toLowerCase();

  return {
    keydown(event) {
      const blocked = !!(event.altKey || event.metaKey);
      if (blocked) eligible = false;

      if (event.key === "Control") {
        if (!controlDown && !event.repeat) {
          controlDown = true;
          eligible = !blocked && otherKeys.size === 0;
          shifted = shiftDown || !!event.shiftKey;
        }
        return null;
      }
      if (event.key === "Shift") {
        shiftDown = true;
        if (controlDown) shifted = true;
        return null;
      }

      otherKeys.add(keyId(event));
      if (controlDown) eligible = false;
      if (event.repeat || blocked || controlDown || event.ctrlKey || shiftDown || event.shiftKey) return null;
      if (event.key === "ArrowLeft") return -1;
      if (event.key === "ArrowRight") return 1;
      return null;
    },
    keyup(event) {
      if (event.altKey || event.metaKey) eligible = false;
      if (event.key === "Control") {
        const direction = controlDown && eligible ? (shifted ? -1 : 1) : null;
        controlDown = false;
        eligible = false;
        shifted = false;
        return direction;
      }
      if (event.key === "Shift") {
        shiftDown = false;
        if (controlDown) shifted = true;
        return null;
      }
      otherKeys.delete(keyId(event));
      if (controlDown) eligible = false;
      return null;
    },
    reset() {
      controlDown = false;
      shiftDown = false;
      eligible = false;
      shifted = false;
      otherKeys.clear();
    },
  };
}
