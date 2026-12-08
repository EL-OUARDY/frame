import assert from "node:assert/strict";
import test from "node:test";
import type { Deck } from "./deck.ts";
import { parseWorkspaceFile, serializeWorkspace } from "./workspace-file.ts";

function fixture(): Deck {
  return {
    version: 1,
    slides: [
      { id: "intro", content: "# Bonjour 🌍\n\nمرحبا — 日本語\n\n> A \"quote\"", fontSize: 36 },
      { id: "notes", content: "- First\n- Second\n\n```ts\nconst path = 'C:\\\\frame';\n```", fontSize: 22 },
      { id: "blank", content: "", fontSize: 28 },
    ],
    activeId: "notes",
    theme: "light",
    centerPreview: false,
    frameLayout: "bottom",
    defaultFontSize: 28,
  };
}

test("workspace export is readable JSON with all metadata and a trailing newline", () => {
  const original = fixture();
  const text = serializeWorkspace(original);

  assert.match(text, /^\{\n  "version": 1,/);
  assert.ok(text.endsWith("\n"));
  assert.deepEqual(JSON.parse(text), original);
});

test("workspace export and import preserve Unicode, multiline markdown, order, and all settings", () => {
  for (const theme of ["dark", "light", "system"] as const) {
    for (const centerPreview of [false, true]) {
      for (const frameLayout of ["bottom", "left"] as const) {
        for (const defaultFontSize of [18, 38, 56]) {
          const original = { ...fixture(), theme, centerPreview, frameLayout, defaultFontSize };
          assert.deepEqual(parseWorkspaceFile(serializeWorkspace(original)), original);
        }
      }
    }
  }
});

test("legacy workspace imports default preview centering off, left layout, and 28px fonts", () => {
  const { centerPreview: _centerPreview, frameLayout: _frameLayout, defaultFontSize: _defaultFontSize, ...legacy } = fixture();
  assert.deepEqual(parseWorkspaceFile(JSON.stringify(legacy)), { ...fixture(), frameLayout: "left" });
});

test("workspace imports missing default font size preserve current frame sizes and settings", () => {
  const { defaultFontSize: _defaultFontSize, ...legacy } = { ...fixture(), centerPreview: true };
  assert.deepEqual(parseWorkspaceFile(JSON.stringify(legacy)), { ...legacy, defaultFontSize: 28 });
});

test("workspace imports reject malformed default font sizes and clamp finite values", () => {
  for (const defaultFontSize of [null, true, false, "28", [], {}]) {
    assert.throws(() => parseWorkspaceFile(JSON.stringify({ ...fixture(), defaultFontSize })), {
      name: "Error",
      message: /valid.*workspace/i,
    });
  }
  for (const overflow of ["1e999", "-1e999"]) {
    const text = JSON.stringify(fixture()).replace('"defaultFontSize":28', `"defaultFontSize":${overflow}`);
    assert.throws(() => parseWorkspaceFile(text), /valid.*workspace/i);
  }
  for (const [defaultFontSize, expected] of [[0, 18], [999, 56], [35.5, 35.5]]) {
    const original = { ...fixture(), defaultFontSize };
    assert.deepEqual(parseWorkspaceFile(JSON.stringify(original)), { ...original, defaultFontSize: expected });
  }
});

test("workspace imports missing frame layout preserve preview centering", () => {
  for (const centerPreview of [false, true]) {
    const original = { ...fixture(), centerPreview };
    const { frameLayout: _frameLayout, ...legacy } = original;
    assert.deepEqual(parseWorkspaceFile(JSON.stringify(legacy)), { ...original, frameLayout: "left" });
  }
});

test("workspace imports reject malformed provided frame layout settings", () => {
  for (const frameLayout of [null, false, true, 0, "", "top", "BOTTOM", [], {}]) {
    assert.throws(() => parseWorkspaceFile(JSON.stringify({ ...fixture(), frameLayout })), {
      name: "Error",
      message: /valid.*workspace/i,
    });
  }
});

test("workspace imports reject malformed provided preview centering settings", () => {
  for (const centerPreview of [null, 0, 1, "true", "false", [], {}]) {
    assert.throws(() => parseWorkspaceFile(JSON.stringify({ ...fixture(), centerPreview })), {
      name: "Error",
      message: /valid.*workspace/i,
    });
  }
});

test("workspace files preserve many slides and long content without truncation", () => {
  const original: Deck = {
    version: 1,
    slides: Array.from({ length: 100 }, (_, index) => ({
      id: `slide-${index}`,
      content: index === 0 ? "Long markdown\n".repeat(20000) : `Slide ${index}`,
      fontSize: 28,
    })),
    activeId: "slide-99",
    theme: "system",
    centerPreview: false,
    frameLayout: "bottom",
    defaultFontSize: 28,
  };
  const restored = parseWorkspaceFile(serializeWorkspace(original));
  assert.equal(restored.slides.length, 100);
  assert.ok(restored.slides[0].content === original.slides[0].content);
  assert.equal(restored.activeId, "slide-99");
});

test("workspace imports accept a leading UTF-8 BOM", () => {
  const text = "\uFEFF\n " + JSON.stringify(fixture()) + "\n";
  assert.deepEqual(parseWorkspaceFile(text), fixture());
});

test("invalid JSON produces a concise error suitable for the import dialog", () => {
  for (const text of ["", " ", "{", "not JSON", '{"version":1,}']) {
    assert.throws(() => parseWorkspaceFile(text), {
      name: "Error",
      message: /valid JSON/i,
    });
  }
});

test("unsupported workspace versions produce a distinct version error", () => {
  for (const version of [0, 2, 99, "1"]) {
    assert.throws(() => parseWorkspaceFile(JSON.stringify({ ...fixture(), version })), {
      name: "Error",
      message: /version.*support/i,
    });
  }
});

test("workspace imports reject primitives, arrays, empty decks, and missing required fields", () => {
  const invalid: unknown[] = [
    null, true, 42, "workspace", [], {},
    { slides: fixture().slides },
    { version: 1 },
    { ...fixture(), slides: [] },
    { ...fixture(), slides: {} },
    { ...fixture(), slides: [null] },
    { ...fixture(), slides: [{ content: "Text", fontSize: 28 }] },
    { ...fixture(), slides: [{ id: "one", fontSize: 28 }] },
    { ...fixture(), slides: [{ id: "one", content: "Text" }] },
    { ...fixture(), slides: [{ id: "one", content: "Text", fontSize: "28" }] },
  ];
  for (const value of invalid) {
    assert.throws(() => parseWorkspaceFile(JSON.stringify(value)), {
      name: "Error",
      message: /valid.*workspace/i,
    });
  }
});

test("workspace imports reject duplicate or blank slide identities", () => {
  for (const id of ["intro", "", "  "]) {
    const candidate = fixture();
    candidate.slides[1].id = id;
    assert.throws(() => parseWorkspaceFile(JSON.stringify(candidate)), {
      name: "Error",
      message: /valid.*workspace/i,
    });
  }
});

test("workspace imports use the existing deck repair rules", () => {
  const candidate = fixture();
  candidate.slides[0].fontSize = 2;
  candidate.slides[1].fontSize = 100;
  const restored = parseWorkspaceFile(JSON.stringify({
    ...candidate, activeId: "missing", theme: "unknown",
  }));

  assert.equal(restored.slides[0].fontSize, 18);
  assert.equal(restored.slides[1].fontSize, 56);
  assert.equal(restored.activeId, "intro");
  assert.equal(restored.theme, "system");
});

test("export leaves the original deck unchanged and import returns independent data", () => {
  const original = fixture();
  for (const slide of original.slides) Object.freeze(slide);
  Object.freeze(original.slides);
  Object.freeze(original);
  const restored = parseWorkspaceFile(serializeWorkspace(original));
  restored.slides[0].content = "Edited import";
  assert.deepEqual(original, fixture());
});
