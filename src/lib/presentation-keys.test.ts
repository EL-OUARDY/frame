import assert from "node:assert/strict";
import test from "node:test";
import { createPresentationControls } from "./presentation-keys.ts";

test("Space advances on keydown without another step on release", () => {
  const controls = createPresentationControls();
  assert.equal(controls.keydown({ key: " ", code: "Space" }), 1);
  assert.equal(controls.keyup({ key: " ", code: "Space" }), null);
});

test("Shift + Space goes backward and releasing Shift does not add a step", () => {
  const controls = createPresentationControls();
  controls.keydown({ key: "Shift", shiftKey: true });
  assert.equal(controls.keydown({ key: " ", code: "Space", shiftKey: true }), -1);
  assert.equal(controls.keyup({ key: "Shift" }), null);
  assert.equal(controls.keyup({ key: " ", code: "Space" }), null);
  assert.equal(controls.keydown({ key: " ", code: "Space" }), 1);
});

test("successive Space presses work while Shift stays held", () => {
  const controls = createPresentationControls();
  for (let tap = 0; tap < 2; tap++) {
    assert.equal(controls.keydown({ key: " ", shiftKey: true }), -1);
    assert.equal(controls.keyup({ key: " ", shiftKey: true }), null);
  }
});

test("Control and Shift + Control taps no longer navigate", () => {
  for (const shiftKey of [false, true]) {
    const controls = createPresentationControls();
    assert.equal(controls.keydown({ key: "Control", ctrlKey: true, shiftKey }), null);
    assert.equal(controls.keyup({ key: "Control", shiftKey }), null);
  }
});

test("holding Space or an arrow moves once until the key is released", () => {
  for (const [key, direction] of [[" ", 1], ["ArrowLeft", -1], ["ArrowRight", 1]] as const) {
    const controls = createPresentationControls();
    assert.equal(controls.keydown({ key }), direction);
    assert.equal(controls.keydown({ key, repeat: true }), null);
    assert.equal(controls.keydown({ key, repeat: true }), null);
    assert.equal(controls.keyup({ key }), null);
    assert.equal(controls.keydown({ key }), direction);
  }
});

test("Ctrl, Alt, and Meta shortcuts do not trigger Space or arrow navigation", () => {
  for (const key of [" ", "ArrowLeft", "ArrowRight", "Enter"]) {
    for (const flags of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      const controls = createPresentationControls();
      assert.equal(controls.keydown({ key, ...flags }), null);
      assert.equal(controls.keyup({ key }), null);
    }
  }
});

test("Shift only changes Space navigation, not arrows or other keys", () => {
  const controls = createPresentationControls();
  for (const key of ["ArrowLeft", "ArrowRight", "Enter", "a"]) {
    assert.equal(controls.keydown({ key, shiftKey: true }), null);
    assert.equal(controls.keyup({ key }), null);
  }
});

test("reset after blur or fullscreen exit leaves no pending step", () => {
  const controls = createPresentationControls();
  assert.equal(controls.keydown({ key: " ", shiftKey: true }), -1);
  controls.reset();
  assert.equal(controls.keydown({ key: " ", repeat: true }), null);
  assert.equal(controls.keyup({ key: " " }), null);
  assert.equal(controls.keydown({ key: " " }), 1);
});
