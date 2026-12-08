import assert from "node:assert/strict";
import test from "node:test";
import { createPresentationControls } from "./presentation-keys.ts";

test("a Control tap advances only when Control is released", () => {
  const controls = createPresentationControls();
  assert.equal(controls.keydown({ key: "Control", ctrlKey: true }), null);
  assert.equal(controls.keyup({ key: "Control" }), 1);
  assert.equal(controls.keyup({ key: "Control" }), null);
});

test("Control with Shift goes backward for either press order and either release order", () => {
  for (const shiftFirst of [false, true]) {
    for (const shiftReleasedFirst of [false, true]) {
      const controls = createPresentationControls();
      if (shiftFirst) controls.keydown({ key: "Shift", shiftKey: true });
      assert.equal(controls.keydown({ key: "Control", ctrlKey: true, shiftKey: shiftFirst }), null);
      if (!shiftFirst) assert.equal(controls.keydown({ key: "Shift", ctrlKey: true, shiftKey: true }), null);
      if (shiftReleasedFirst) assert.equal(controls.keyup({ key: "Shift", ctrlKey: true }), null);
      assert.equal(controls.keyup({ key: "Control", shiftKey: !shiftReleasedFirst }), -1);
      if (!shiftReleasedFirst) assert.equal(controls.keyup({ key: "Shift" }), null);
    }
  }
});

test("Shift state remains correct across successive Control taps", () => {
  const controls = createPresentationControls();
  controls.keydown({ key: "Shift", shiftKey: true });
  for (let tap = 0; tap < 2; tap++) {
    controls.keydown({ key: "Control", ctrlKey: true, shiftKey: true });
    assert.equal(controls.keyup({ key: "Control", shiftKey: true }), -1);
  }
  controls.keyup({ key: "Shift" });
  controls.keydown({ key: "Control", ctrlKey: true });
  assert.equal(controls.keyup({ key: "Control" }), 1);
});

test("repeated Control keydowns produce one step on release", () => {
  const controls = createPresentationControls();
  controls.keydown({ key: "Control", ctrlKey: true });
  for (let repeat = 0; repeat < 4; repeat++) {
    assert.equal(controls.keydown({ key: "Control", ctrlKey: true, repeat: true }), null);
  }
  assert.equal(controls.keyup({ key: "Control" }), 1);
  assert.equal(controls.keyup({ key: "Control" }), null);
});

test("a repeat or release without an observed Control press does not navigate", () => {
  const controls = createPresentationControls();
  assert.equal(controls.keyup({ key: "Control" }), null);
  controls.keydown({ key: "Control", ctrlKey: true, repeat: true });
  assert.equal(controls.keyup({ key: "Control" }), null);
});

test("Control shortcuts cancel tap navigation without an extra release step", () => {
  for (const key of ["ArrowLeft", "ArrowRight", "Enter", "c", "a", "Escape", "Alt", "Meta"]) {
    for (const otherReleasedFirst of [false, true]) {
      const controls = createPresentationControls();
      controls.keydown({ key: "Control", ctrlKey: true });
      assert.equal(controls.keydown({ key, ctrlKey: true }), null);
      if (otherReleasedFirst) assert.equal(controls.keyup({ key, ctrlKey: true }), null);
      assert.equal(controls.keyup({ key: "Control" }), null, key);
      if (!otherReleasedFirst) assert.equal(controls.keyup({ key }), null);
    }
  }
});

test("Control repeats and Shift cannot rearm a cancelled shortcut", () => {
  const controls = createPresentationControls();
  controls.keydown({ key: "Control", ctrlKey: true });
  controls.keydown({ key: "c", ctrlKey: true });
  controls.keyup({ key: "c", ctrlKey: true });
  controls.keydown({ key: "Control", ctrlKey: true, repeat: true });
  controls.keydown({ key: "Shift", ctrlKey: true, shiftKey: true });
  controls.keyup({ key: "Shift", ctrlKey: true });
  assert.equal(controls.keyup({ key: "Control" }), null);
});

test("a nonmodifier held before Control prevents a pure Control tap", () => {
  const controls = createPresentationControls();
  controls.keydown({ key: "c" });
  controls.keydown({ key: "Control", ctrlKey: true });
  assert.equal(controls.keyup({ key: "Control" }), null);
  controls.keyup({ key: "c" });
  controls.keydown({ key: "Control", ctrlKey: true });
  assert.equal(controls.keyup({ key: "Control" }), 1);
});

test("a shortcut key released after Shift does not leave a stale held key", () => {
  const controls = createPresentationControls();
  controls.keydown({ key: "Control", ctrlKey: true });
  controls.keydown({ key: "Shift", ctrlKey: true, shiftKey: true });
  controls.keydown({ key: "C", code: "KeyC", ctrlKey: true, shiftKey: true });
  controls.keyup({ key: "Shift", ctrlKey: true });
  assert.equal(controls.keyup({ key: "Control" }), null);
  controls.keyup({ key: "c", code: "KeyC" });
  controls.keydown({ key: "Control", ctrlKey: true });
  assert.equal(controls.keyup({ key: "Control" }), 1);
});

test("Alt and Meta modifier flags cancel an otherwise pure chord", () => {
  for (const flags of [{ altKey: true }, { metaKey: true }]) {
    const controls = createPresentationControls();
    controls.keydown({ key: "Control", ctrlKey: true, ...flags });
    assert.equal(controls.keyup({ key: "Control" }), null);
    controls.keydown({ key: "Control", ctrlKey: true });
    assert.equal(controls.keyup({ key: "Control", ...flags }), null);
  }
});

test("plain Left and Right arrows navigate once on keydown", () => {
  const controls = createPresentationControls();
  for (const [key, direction] of [["ArrowLeft", -1], ["ArrowRight", 1]] as const) {
    assert.equal(controls.keydown({ key }), direction);
    assert.equal(controls.keydown({ key, repeat: true }), null);
    assert.equal(controls.keyup({ key }), null);
  }
});

test("modified arrows are left to existing shortcut handlers", () => {
  for (const key of ["ArrowLeft", "ArrowRight"]) {
    for (const flags of [{ ctrlKey: true }, { shiftKey: true }, { altKey: true }, { metaKey: true }]) {
      const controls = createPresentationControls();
      assert.equal(controls.keydown({ key, ...flags }), null);
      assert.equal(controls.keyup({ key }), null);
    }
  }
});

test("reset clears a pending chord and held keys for blur or presentation exit", () => {
  const controls = createPresentationControls();
  controls.keydown({ key: "Shift", shiftKey: true });
  controls.keydown({ key: "Control", ctrlKey: true, shiftKey: true });
  controls.reset();
  controls.keydown({ key: "Control", ctrlKey: true, repeat: true });
  assert.equal(controls.keyup({ key: "Control" }), null);
  assert.equal(controls.keyup({ key: "Shift" }), null);
  controls.keydown({ key: "Control", ctrlKey: true });
  assert.equal(controls.keyup({ key: "Control" }), 1);
});
