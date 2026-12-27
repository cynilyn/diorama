import test from "node:test";
import assert from "node:assert/strict";
import { canBlur, createMiniature } from "#engine/miniature-focus.js";

function element() {
  const classes = new Set();
  const node = {
    classes,
    writes: 0,
    attributes: {},
    setAttribute: (name, value) => (node.attributes[name] = value),
    classList: {
      toggle(name, on) {
        node.writes++;
        classes[on ? "add" : "delete"](name);
      },
    },
  };
  return node;
}
function setup(options) {
  const canvas = element();
  let layer;
  canvas.ownerDocument = { createElement: element };
  canvas.after = (node) => (layer = node);
  const miniature = createMiniature(canvas, options);
  return { canvas, layer, miniature };
}

test("only phones known to be weak go without the blur", () => {
  assert.equal(canBlur(false, { deviceMemory: 2, hardwareConcurrency: 2 }), true);
  assert.equal(canBlur(true, { deviceMemory: 4, hardwareConcurrency: 8 }), false);
  assert.equal(canBlur(true, { deviceMemory: 8, hardwareConcurrency: 2 }), false);
  assert.equal(canBlur(true, { deviceMemory: 8, hardwareConcurrency: 8 }), true);
  assert.equal(canBlur(true, {}), true);
});

test("the effect starts off and leaves nothing on the canvas when switched off", () => {
  const { canvas, layer, miniature } = setup({ mobile: false, device: {} });
  assert.equal(layer.hidden, true);
  assert.equal(layer.attributes["aria-hidden"], "true");
  assert.equal(canvas.classes.size, 0);
  miniature.set(true);
  assert.equal(layer.hidden, false);
  assert.ok(canvas.classes.has("miniature"));
  miniature.set(false);
  assert.equal(layer.hidden, true);
  assert.equal(canvas.classes.size, 0);
});

test("a moving view is marked once, not with every frame", () => {
  const { layer, miniature } = setup({ mobile: true, device: { deviceMemory: 2 } });
  assert.ok(!layer.classes.has("blur"));
  const before = layer.writes;
  for (const on of [false, true, true, true]) miniature.setMoving(on);
  assert.equal(layer.writes, before + 1);
  assert.ok(layer.classes.has("moving"));
  miniature.setMoving(false);
  assert.ok(!layer.classes.has("moving"));
});
