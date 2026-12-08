import assert from "node:assert/strict";
import test from "node:test";
import {
  addSlide,
  createDeck,
  initialSlideCount,
  moveSlide,
  parseDeck,
  removeSlide,
  restoreDeletedSlide,
  selectSlide,
  updateSlide,
} from "./deck.ts";
import type { Deck } from "./deck.ts";

function fixture(): Deck {
  return {
    version: 1,
    theme: "dark",
    centerPreview: false,
    frameLayout: "bottom",
    defaultFontSize: 28,
    activeId: "second",
    slides: [
      { id: "first", content: "# One", fontSize: 28 },
      { id: "second", content: "**Two**", fontSize: 32 },
      { id: "third", content: "Three", fontSize: 40 },
    ],
  };
}

function singleSlideFixture(): Deck {
  return {
    version: 1, theme: "dark", centerPreview: false, frameLayout: "bottom", defaultFontSize: 28, activeId: "only",
    slides: [{ id: "only", content: "Deleted frame", fontSize: 32 }],
  };
}

test("new decks contain distinct blank slides and select the first", () => {
  const deck = createDeck(3);

  assert.equal(deck.version, 1);
  assert.equal(deck.theme, "system");
  assert.equal(deck.centerPreview, false);
  assert.equal(deck.frameLayout, "left");
  assert.equal(deck.defaultFontSize, 28);
  assert.equal(deck.slides.length, 3);
  assert.equal(new Set(deck.slides.map((slide) => slide.id)).size, 3);
  assert.equal(deck.activeId, deck.slides[0].id);
  for (const slide of deck.slides) {
    assert.match(slide.id, /^[\da-f-]{36}$/i);
    assert.equal(slide.content, "");
    assert.equal(slide.fontSize, 28);
  }
});

test("new decks always contain at least one slide", () => {
  for (const count of [0, -4, Number.NaN, Infinity, -Infinity]) {
    assert.equal(createDeck(count).slides.length, 1);
  }
  assert.equal(createDeck(2.9).slides.length, 2);
});

test("initial desktop slide count reserves a full-width add card without an arbitrary limit", () => {
  const examples = [
    [0, 1], [315, 1], [547, 1], [548, 2], [1280, 5],
    [1632, 7], [1856, 8], [1864, 9], [4000, 20], [-100, 1], [Number.NaN, 1],
    [Infinity, 1], [-Infinity, 1],
  ];
  for (const [width, expected] of examples) {
    assert.equal(initialSlideCount(width), expected, `width ${width}`);
  }
});

test("initial compact slide count reserves the same width for cards and add control", () => {
  const examples = [
    [0, 1], [461, 1], [462, 2], [619, 2], [620, 3], [618, 2],
    [1856, 10], [-100, 1], [Number.NaN, 1], [Infinity, 1], [-Infinity, 1],
  ];
  for (const [width, expected] of examples) {
    assert.equal(initialSlideCount(width, true), expected, `compact width ${width}`);
  }
});

test("adding a slide appends a fresh blank and selects it", () => {
  const original = fixture();
  const deck = addSlide(original);
  const added = deck.slides[3];

  assert.equal(deck.slides.length, 4);
  assert.deepEqual(deck.slides.slice(0, 3), original.slides);
  assert.equal(deck.activeId, added.id);
  assert.equal(added.content, "");
  assert.equal(added.fontSize, 28);
  assert.ok(!original.slides.some((slide) => slide.id === added.id));
  assert.equal(deck.theme, "dark");
});

test("new slides use the latest default font size without resizing existing slides", () => {
  const original = fixture();
  const changed = { ...original, defaultFontSize: 44 };
  const first = addSlide(changed);
  const second = addSlide({ ...first, defaultFontSize: 20 });

  assert.equal(first.slides[3].fontSize, 44);
  assert.equal(second.slides[4].fontSize, 20);
  assert.deepEqual(second.slides.slice(0, 3), original.slides);
  assert.equal(second.slides[3], first.slides[3]);
  assert.equal(second.defaultFontSize, 20);
  assert.deepEqual(original, fixture());
});

test("moving a slide uses the final index in either direction", () => {
  const cases = [
    { id: "first", toIndex: 2, order: ["second", "third", "first"] },
    { id: "third", toIndex: 0, order: ["third", "first", "second"] },
    { id: "first", toIndex: 1, order: ["second", "first", "third"] },
    { id: "third", toIndex: 1, order: ["first", "third", "second"] },
  ];
  for (const { id, toIndex, order } of cases) {
    const moved = moveSlide(fixture(), id, toIndex);
    assert.deepEqual(moved.slides.map((slide) => slide.id), order);
  }
});

test("moving a slide clamps integer destinations to the first or last position", () => {
  const cases = [
    { toIndex: -100, order: ["second", "first", "third"] },
    { toIndex: 100, order: ["first", "third", "second"] },
  ];
  for (const { toIndex, order } of cases) {
    const moved = moveSlide(fixture(), "second", toIndex);
    assert.deepEqual(moved.slides.map((slide) => slide.id), order);
  }
});

test("moving a slide ignores nonfinite and noninteger destinations", () => {
  const original = fixture();
  for (const toIndex of [NaN, Infinity, -Infinity, -0.5, 0.5, 1.5, 2.5]) {
    assert.equal(moveSlide(original, "second", toIndex), original);
  }
});

test("moving an unknown slide or keeping its current position is a no-op", () => {
  const original = fixture();
  assert.equal(moveSlide(original, "missing", 0), original);
  assert.equal(moveSlide(original, "second", 1), original);
  assert.equal(moveSlide(original, "first", -100), original);
  assert.equal(moveSlide(original, "third", 100), original);
  const only = singleSlideFixture();
  assert.equal(moveSlide(only, "only", 10), only);
});

test("moving either an active or inactive slide preserves selection, settings, and slide objects", () => {
  const original: Deck = { ...fixture(), theme: "light", centerPreview: true, frameLayout: "left" };
  for (const id of ["first", "second"]) {
    const moved = moveSlide(original, id, 2);
    assert.equal(moved.activeId, "second");
    assert.equal(moved.theme, "light");
    assert.equal(moved.centerPreview, true);
    assert.equal(moved.frameLayout, "left");
    assert.equal(moved.version, 1);
    for (const slide of original.slides) {
      assert.equal(moved.slides.find((candidate) => candidate.id === slide.id), slide);
    }
  }
});

test("moving a slide leaves the original deck, array, and slide data unchanged", () => {
  const original = fixture();
  for (const slide of original.slides) Object.freeze(slide);
  Object.freeze(original.slides);
  Object.freeze(original);
  const moved = moveSlide(original, "second", 0);

  assert.notEqual(moved, original);
  assert.notEqual(moved.slides, original.slides);
  assert.deepEqual(original, fixture());
  assert.deepEqual(moved.slides, [
    { id: "second", content: "**Two**", fontSize: 32 },
    { id: "first", content: "# One", fontSize: 28 },
    { id: "third", content: "Three", fontSize: 40 },
  ]);
});

test("reordered slides retain their order and selection through JSON persistence", () => {
  const moved = moveSlide(fixture(), "third", 0);
  const restored = parseDeck(JSON.parse(JSON.stringify(moved)));

  assert.ok(restored);
  assert.deepEqual(restored.slides.map((slide) => slide.id), ["third", "first", "second"]);
  assert.equal(restored.activeId, "second");
  assert.deepEqual(restored, moved);
});

test("deleting the active slide selects its next neighbor", () => {
  const deck = removeSlide(fixture(), "second");
  assert.deepEqual(deck.slides.map((slide) => slide.id), ["first", "third"]);
  assert.equal(deck.activeId, "third");
});

test("deleting the final active slide selects its previous neighbor", () => {
  const deck = removeSlide({ ...fixture(), activeId: "third" }, "third");
  assert.deepEqual(deck.slides.map((slide) => slide.id), ["first", "second"]);
  assert.equal(deck.activeId, "second");
});

test("deleting an inactive slide preserves the current selection", () => {
  const deck = removeSlide(fixture(), "first");
  assert.deepEqual(deck.slides.map((slide) => slide.id), ["second", "third"]);
  assert.equal(deck.activeId, "second");
});

test("deleting the only slide replaces it with a fresh selected blank", () => {
  const original: Deck = {
    version: 1, theme: "light", centerPreview: true, frameLayout: "left", defaultFontSize: 38, activeId: "only",
    slides: [{ id: "only", content: "Erase this", fontSize: 42 }],
  };
  const deck = removeSlide(original, "only");

  assert.equal(deck.slides.length, 1);
  assert.notEqual(deck.slides[0].id, "only");
  assert.equal(deck.activeId, deck.slides[0].id);
  assert.equal(deck.slides[0].content, "");
  assert.equal(deck.slides[0].fontSize, 38);
  assert.equal(deck.theme, "light");
  assert.equal(deck.centerPreview, true);
  assert.equal(deck.frameLayout, "left");
  assert.equal(deck.defaultFontSize, 38);
});

test("undo restores the deleted slide at its position while keeping later edits and settings", () => {
  const previous = fixture();
  let current = removeSlide(previous, "second");
  current = updateSlide(current, "first", { content: "Edited after deletion" });
  current = updateSlide(current, "third", { fontSize: 52 });
  current = { ...addSlide(current), theme: "light", centerPreview: true, frameLayout: "left" };
  const addedId = current.activeId;
  const restored = restoreDeletedSlide(current, previous);

  assert.deepEqual(restored.slides, [
    { id: "first", content: "Edited after deletion", fontSize: 28 },
    { id: "second", content: "**Two**", fontSize: 32 },
    { id: "third", content: "Three", fontSize: 52 },
    { id: addedId, content: "", fontSize: 28 },
  ]);
  assert.equal(restored.activeId, "second");
  assert.equal(restored.theme, "light");
  assert.equal(restored.centerPreview, true);
  assert.equal(restored.frameLayout, "left");
});

test("undo restores deleted slides at either end of the deck", () => {
  for (const id of ["first", "third"]) {
    const previous = fixture();
    const restored = restoreDeletedSlide(removeSlide(previous, id), previous);
    assert.deepEqual(restored.slides, previous.slides);
    assert.equal(restored.activeId, id);
  }
});

test("undo replaces only the identified untouched last-deletion placeholder", () => {
  const previous = singleSlideFixture();
  const current = { ...removeSlide(previous, "only"), theme: "light" as const };
  const restored = restoreDeletedSlide(current, previous, current.activeId);

  assert.deepEqual(restored.slides, previous.slides);
  assert.equal(restored.activeId, "only");
  assert.equal(restored.theme, "light");
});

test("undo recognizes an untouched replacement after the default font size changes", () => {
  const previous = { ...singleSlideFixture(), defaultFontSize: 36 };
  const replacement = removeSlide(previous, "only");
  const current = { ...replacement, defaultFontSize: 48 };
  const restored = restoreDeletedSlide(current, previous, replacement.activeId);

  assert.equal(replacement.slides[0].fontSize, 36);
  assert.deepEqual(restored.slides, previous.slides);
  assert.equal(restored.defaultFontSize, 48);
});

test("undo keeps a replacement resized to the new default font size", () => {
  const previous = { ...singleSlideFixture(), defaultFontSize: 36 };
  const replacement = removeSlide(previous, "only");
  const current = {
    ...updateSlide(replacement, replacement.activeId, { fontSize: 48 }),
    defaultFontSize: 48,
  };
  const restored = restoreDeletedSlide(current, previous, replacement.activeId);

  assert.deepEqual(restored.slides, [previous.slides[0], current.slides[0]]);
  assert.equal(restored.defaultFontSize, 48);
});

test("undo preserves whitespace or text entered into the replacement slide", () => {
  for (const content of [" \n\t", "New thoughts"]) {
    const previous = singleSlideFixture();
    const replacement = removeSlide(previous, "only");
    const current = updateSlide(replacement, replacement.activeId, { content });
    const restored = restoreDeletedSlide(current, previous, replacement.activeId);

    assert.equal(restored.slides.length, 2);
    assert.deepEqual(restored.slides[0], previous.slides[0]);
    assert.deepEqual(restored.slides[1], current.slides[0]);
    assert.equal(restored.activeId, "only");
  }
});

test("undo preserves an empty replacement slide with an edited font size", () => {
  const previous = singleSlideFixture();
  const replacement = removeSlide(previous, "only");
  const current = updateSlide(replacement, replacement.activeId, { fontSize: 34 });
  const restored = restoreDeletedSlide(current, previous, replacement.activeId);

  assert.equal(restored.slides.length, 2);
  assert.deepEqual(restored.slides[1], { id: replacement.activeId, content: "", fontSize: 34 });
  assert.equal(restored.activeId, "only");
});

test("undo keeps independent blank slides when the replacement identity is absent or different", () => {
  const previous = singleSlideFixture();
  const current = createDeck(1);
  for (const replacementId of [undefined, "a-different-blank-slide"]) {
    const restored = restoreDeletedSlide(current, previous, replacementId);
    assert.deepEqual(restored.slides, [previous.slides[0], current.slides[0]]);
  }
});

test("undo keeps the replacement slide when additional slides have been added", () => {
  const previous = singleSlideFixture();
  const replacement = removeSlide(previous, "only");
  const current = addSlide(replacement);
  const restored = restoreDeletedSlide(current, previous, replacement.activeId);

  assert.deepEqual(restored.slides, [previous.slides[0], ...current.slides]);
});

test("undo preserves a preexisting blank when the previous deck had multiple slides", () => {
  const previous = singleSlideFixture();
  previous.slides.push({ id: "existing", content: "", fontSize: 28 });
  const current = removeSlide(previous, "only");
  const restored = restoreDeletedSlide(current, previous, "existing");

  assert.deepEqual(restored.slides, previous.slides);
});

test("undo is a no-op when no previous slide is missing", () => {
  const previous = fixture();
  const current = updateSlide(previous, "second", { content: "Still present" });
  assert.equal(restoreDeletedSlide(current, previous), current);
});

test("undo does not mutate either the current deck or the previous snapshot", () => {
  const previous = fixture();
  const current = removeSlide(previous, "second");
  const currentSnapshot = structuredClone(current);
  for (const deck of [previous, current]) {
    for (const slide of deck.slides) Object.freeze(slide);
    Object.freeze(deck.slides);
    Object.freeze(deck);
  }
  restoreDeletedSlide(current, previous);
  assert.deepEqual(current, currentSnapshot);
  assert.deepEqual(previous, fixture());
});

test("selecting a slide changes only the active selection", () => {
  const original = fixture();
  assert.deepEqual(selectSlide(original, "first"), { ...original, activeId: "first" });
  assert.equal(selectSlide(original, "second"), original);
});

test("actions on an unknown slide leave the original deck unchanged", () => {
  const original = fixture();
  assert.equal(removeSlide(original, "missing"), original);
  assert.equal(selectSlide(original, "missing"), original);
  assert.equal(updateSlide(original, "missing", { content: "wrong" }), original);
});

test("editing updates only the requested slide and preserves long markdown", () => {
  const original = fixture();
  const markdown = "# Long document\n\n" + "**word** ".repeat(20000);
  const deck = updateSlide(original, "first", { content: markdown });

  assert.equal(deck.slides[0].content, markdown);
  assert.equal(deck.slides[0].fontSize, 28);
  assert.deepEqual(deck.slides.slice(1), original.slides.slice(1));
  assert.equal(deck.activeId, "second");
});

test("font resizing clamps to readable bounds and ignores nonfinite values", () => {
  for (const [requested, expected] of [[2, 18], [99, 56], [36, 36], [18, 18], [56, 56], [NaN, 32], [Infinity, 32], [-Infinity, 32]]) {
    const deck = updateSlide(fixture(), "second", { fontSize: requested });
    assert.equal(deck.slides[1].fontSize, expected);
    assert.equal(deck.slides[1].content, "**Two**");
  }
});

test("slide actions do not mutate the input deck or its slides", () => {
  const original = fixture();
  for (const slide of original.slides) Object.freeze(slide);
  Object.freeze(original.slides);
  Object.freeze(original);

  addSlide(original);
  removeSlide(original, "second");
  selectSlide(original, "first");
  updateSlide(original, "second", { content: "Changed", fontSize: 44 });
  assert.deepEqual(original, fixture());
});

test("saved decks survive a JSON roundtrip with selection, theme, and full content", () => {
  const original = fixture();
  original.slides[0].content = "## Markdown\n\n" + "a".repeat(200000);
  assert.deepEqual(parseDeck(JSON.parse(JSON.stringify(original))), original);
  for (const theme of ["dark", "light", "system"] as const) {
    assert.equal(parseDeck({ ...fixture(), theme })?.theme, theme);
  }
});

test("saved decks preserve frame layout and preview centering preferences through JSON", () => {
  for (const centerPreview of [false, true]) {
    for (const frameLayout of ["bottom", "left"] as const) {
      const original = { ...fixture(), centerPreview, frameLayout };
      assert.deepEqual(parseDeck(JSON.parse(JSON.stringify(original))), original);
    }
  }
});

test("legacy saved decks default view settings without changing stored data", () => {
  const { centerPreview: _centerPreview, frameLayout: _frameLayout, defaultFontSize: _defaultFontSize, ...legacy } = fixture();
  assert.deepEqual(parseDeck(legacy), { ...legacy, centerPreview: false, frameLayout: "left", defaultFontSize: 28 });
  assert.equal("centerPreview" in legacy, false);
  assert.equal("frameLayout" in legacy, false);
  assert.equal("defaultFontSize" in legacy, false);
});

test("saved default font sizes roundtrip independently of existing frame sizes", () => {
  for (const defaultFontSize of [18, 28, 38, 56]) {
    const original = { ...fixture(), defaultFontSize };
    assert.deepEqual(parseDeck(JSON.parse(JSON.stringify(original))), original);
  }
});

test("saved decks missing a default font size use 28 without changing other settings", () => {
  const { defaultFontSize: _defaultFontSize, ...legacy } = { ...fixture(), centerPreview: true };
  assert.deepEqual(parseDeck(legacy), { ...legacy, defaultFontSize: 28 });
});

test("provided default font sizes must be finite numbers and are clamped when restored", () => {
  for (const defaultFontSize of [null, undefined, true, false, "28", [], {}, NaN, Infinity, -Infinity]) {
    assert.equal(parseDeck({ ...fixture(), defaultFontSize }), null);
  }
  for (const [defaultFontSize, expected] of [[-10, 18], [900, 56], [34.5, 34.5]]) {
    const original = { ...fixture(), defaultFontSize };
    assert.deepEqual(parseDeck(original), { ...original, defaultFontSize: expected });
    assert.equal(original.defaultFontSize, defaultFontSize);
  }
});

test("saved decks missing frame layout keep their preview centering preference", () => {
  for (const centerPreview of [false, true]) {
    const { frameLayout: _frameLayout, ...legacy } = { ...fixture(), centerPreview };
    assert.deepEqual(parseDeck(legacy), { ...legacy, frameLayout: "left" });
  }
});

test("provided frame layout preferences must be bottom or left", () => {
  for (const frameLayout of [null, undefined, false, true, 0, "", "top", "BOTTOM", [], {}]) {
    assert.equal(parseDeck({ ...fixture(), frameLayout }), null);
  }
});

test("provided preview centering preferences must be booleans", () => {
  for (const centerPreview of [null, undefined, 0, 1, "true", "false", [], {}]) {
    assert.equal(parseDeck({ ...fixture(), centerPreview }), null);
  }
});

test("persisted decks reject unsupported versions and malformed structures", () => {
  const malformed: unknown[] = [
    null, undefined, "{}", 12, [], {},
    { ...fixture(), version: 2 },
    { ...fixture(), version: "1" },
    { ...fixture(), slides: [] },
    { ...fixture(), slides: {} },
    { ...fixture(), slides: [null] },
    { ...fixture(), slides: ["slide"] },
  ];
  for (const value of malformed) assert.equal(parseDeck(value), null);
});

test("persisted slide identities must be nonempty strings and unique", () => {
  for (const id of ["", "  ", null, undefined, 123]) {
    const candidate = fixture();
    const invalidSlide = { ...candidate.slides[0], id };
    assert.equal(parseDeck({ ...candidate, slides: [invalidSlide] }), null);
  }
  const candidate = fixture();
  candidate.slides[1].id = "first";
  assert.equal(parseDeck(candidate), null);
});

test("persisted slide content must be a string", () => {
  for (const content of [null, undefined, 42, {}, []]) {
    assert.equal(parseDeck({
      ...fixture(), slides: [{ id: "one", content, fontSize: 28 }],
    }), null);
  }
});

test("persisted fonts must be finite numbers and are clamped when restored", () => {
  for (const fontSize of [null, undefined, "28", NaN, Infinity, -Infinity]) {
    assert.equal(parseDeck({
      ...fixture(), slides: [{ id: "one", content: "", fontSize }],
    }), null);
  }
  for (const [fontSize, expected] of [[-10, 18], [900, 56], [34, 34]]) {
    const candidate = { ...fixture(), slides: [{ id: "one", content: "", fontSize }] };
    assert.equal(parseDeck(candidate)?.slides[0].fontSize, expected);
    assert.equal(candidate.slides[0].fontSize, fontSize);
  }
});

test("saved decks repair missing selections and invalid themes", () => {
  for (const activeId of ["missing", "", null, undefined, 2]) {
    assert.equal(parseDeck({ ...fixture(), activeId })?.activeId, "first");
  }
  for (const theme of ["invalid", "", null, undefined, 2]) {
    assert.equal(parseDeck({ ...fixture(), theme })?.theme, "system");
  }
});

test("parsing creates independent slide objects without mutating persisted data", () => {
  const input = fixture();
  const restored = parseDeck(input);
  assert.ok(restored);
  restored.slides[0].content = "New content";
  assert.deepEqual(input, fixture());
});
