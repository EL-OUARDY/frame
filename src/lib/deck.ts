export type Theme = "dark" | "light" | "system";
export type FrameLayout = "bottom" | "left";

export type Slide = {
  id: string;
  content: string;
  fontSize: number;
};

export type Deck = {
  version: 1;
  slides: Slide[];
  activeId: string;
  theme: Theme;
  centerPreview: boolean;
  frameLayout: FrameLayout;
  defaultFontSize: number;
};

export const DEFAULT_FONT_SIZE = 28;
export const DEFAULT_FRAME_LAYOUT: FrameLayout = "left";
export const MIN_FONT_SIZE = 18;
export const MAX_FONT_SIZE = 56;
export const STORAGE_KEY = "frame.workspace";

function blankSlide(fontSize: number): Slide {
  return {
    id: crypto.randomUUID(),
    content: "",
    fontSize,
  };
}

export function createDeck(count: number): Deck {
  const length = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1;
  const slides = Array.from({ length }, () => blankSlide(DEFAULT_FONT_SIZE));
  return { version: 1, slides, activeId: slides[0].id, theme: "system", centerPreview: false, frameLayout: DEFAULT_FRAME_LAYOUT, defaultFontSize: DEFAULT_FONT_SIZE };
}

export function initialSlideCount(width: number, compact = false): number {
  if (!Number.isFinite(width)) return 1;
  const addControlWidth = compact ? 146 : 172;
  const cardWidthWithGap = compact ? 158 : 188;
  return Math.max(1, Math.floor((width - addControlWidth) / cardWidthWithGap));
}

export function addSlide(deck: Deck): Deck {
  const slide = blankSlide(deck.defaultFontSize);
  return { ...deck, slides: [...deck.slides, slide], activeId: slide.id };
}

export function moveSlide(deck: Deck, id: string, toIndex: number): Deck {
  if (!Number.isInteger(toIndex)) return deck;
  const fromIndex = deck.slides.findIndex((slide) => slide.id === id);
  if (fromIndex < 0) return deck;

  const targetIndex = Math.max(0, Math.min(deck.slides.length - 1, toIndex));
  if (fromIndex === targetIndex) return deck;

  const slides = [...deck.slides];
  const [slide] = slides.splice(fromIndex, 1);
  slides.splice(targetIndex, 0, slide);
  return { ...deck, slides };
}

export function removeSlide(deck: Deck, id: string): Deck {
  const index = deck.slides.findIndex((slide) => slide.id === id);
  if (index < 0) return deck;

  if (deck.slides.length === 1) {
    const slide = blankSlide(deck.defaultFontSize);
    return { ...deck, slides: [slide], activeId: slide.id };
  }

  const slides = deck.slides.filter((slide) => slide.id !== id);
  const activeId =
    deck.activeId === id
      ? slides[Math.min(index, slides.length - 1)].id
      : deck.activeId;
  return { ...deck, slides, activeId };
}

export function restoreDeletedSlide(
  current: Deck,
  previous: Deck,
  replacementId?: string,
): Deck {
  const currentIds = new Set(current.slides.map((slide) => slide.id));
  const formerIndex = previous.slides.findIndex(
    (slide) => !currentIds.has(slide.id),
  );
  if (formerIndex < 0) return current;

  const removed = previous.slides[formerIndex];
  const isUntouchedReplacement =
    previous.slides.length === 1 &&
    current.slides.length === 1 &&
    current.slides[0].id === replacementId &&
    current.slides[0].content === "" &&
    current.slides[0].fontSize === previous.defaultFontSize;
  const slides = isUntouchedReplacement ? [] : [...current.slides];
  slides.splice(Math.min(formerIndex, slides.length), 0, { ...removed });
  return { ...current, slides, activeId: removed.id };
}

export function updateSlide(
  deck: Deck,
  id: string,
  patch: Partial<Pick<Slide, "content" | "fontSize">>,
): Deck {
  const index = deck.slides.findIndex((slide) => slide.id === id);
  if (index < 0) return deck;

  const current = deck.slides[index];
  const content = patch.content ?? current.content;
  const fontSize =
    typeof patch.fontSize === "number" && Number.isFinite(patch.fontSize)
      ? clampFontSize(patch.fontSize)
      : current.fontSize;
  if (content === current.content && fontSize === current.fontSize) return deck;

  const slides = [...deck.slides];
  slides[index] = { ...current, content, fontSize };
  return { ...deck, slides };
}

export function selectSlide(deck: Deck, id: string): Deck {
  if (deck.activeId === id || !deck.slides.some((slide) => slide.id === id))
    return deck;
  return { ...deck, activeId: id };
}

function clampFontSize(fontSize: number): number {
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, fontSize));
}

export function parseDeck(value: unknown): Deck | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !Array.isArray(value.slides) ||
    value.slides.length === 0 ||
    ("centerPreview" in value && typeof value.centerPreview !== "boolean") ||
    ("frameLayout" in value && value.frameLayout !== "bottom" && value.frameLayout !== "left") ||
    ("defaultFontSize" in value && (typeof value.defaultFontSize !== "number" || !Number.isFinite(value.defaultFontSize)))
  ) {
    return null;
  }

  const ids = new Set<string>();
  const slides: Slide[] = [];
  for (const item of value.slides) {
    if (
      !isRecord(item) ||
      typeof item.id !== "string" ||
      item.id.trim().length === 0 ||
      ids.has(item.id) ||
      typeof item.content !== "string" ||
      typeof item.fontSize !== "number" ||
      !Number.isFinite(item.fontSize)
    ) {
      return null;
    }
    ids.add(item.id);
    slides.push({
      id: item.id,
      content: item.content,
      fontSize: clampFontSize(item.fontSize),
    });
  }

  const activeId =
    typeof value.activeId === "string" && ids.has(value.activeId)
      ? value.activeId
      : slides[0].id;
  const theme =
    value.theme === "dark" ||
    value.theme === "light" ||
    value.theme === "system"
      ? value.theme
      : "system";
  const frameLayout = value.frameLayout === "bottom" || value.frameLayout === "left"
    ? value.frameLayout
    : DEFAULT_FRAME_LAYOUT;
  const defaultFontSize = typeof value.defaultFontSize === "number"
    ? clampFontSize(value.defaultFontSize)
    : DEFAULT_FONT_SIZE;
  return { version: 1, slides, activeId, theme, centerPreview: value.centerPreview === true, frameLayout, defaultFontSize };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
