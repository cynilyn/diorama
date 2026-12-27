// The second example is smaller, has no sea and no railway, and nothing that was modelled by hand.
// What the engine takes for granted of the first one shows here.
import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { example } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

registerTown(example("deulmaru")); // the last one wins
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      own = { canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ width: 1, addColorStop() {} })) });
    return Object.assign(canvas, { getContext: () => context });
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };
const { addRegion, loadRegion } = await import("#engine/region.js");
const { default: data } = await import("#town/region.json");
const { inside } = await import("#engine/block-paving.js");

test("it is the second town that is loaded", () => {
  assert.deepEqual(data.bounds.map((n) => Math.round(n * 150)), [-200, 200, -200, 200]);
  assert.deepEqual(data.chunks, [3, 3]);
  assert.equal(data.stations.length, 0);
});

test("all of it is drawn, and from every side", () => {
  const { group, update } = addRegion(new T.Scene()),
    camera = new T.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, -70, 220),
    fixed = new Set(group.children);
  assert.ok(group.getObjectByName("cut-edge"));
  for (const side of [0.4, 3.5]) {
    const at = new T.Vector3(0, 0.05, 0);
    camera.position.setFromSphericalCoords(58, 0.6, side).add(at);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    for (let n = 0; update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  }
  const nears = group.children.filter((o) => !fixed.has(o));
  assert.equal(nears.length, 9, "a close-up of each part");
  const { buildings } = loadRegion(),
    trees = nears.flatMap((near) => near.children.filter((o) => o.userData.grove)).flatMap((mesh) => {
      const m = new T.Matrix4();
      return Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, m), [m.elements[12], m.elements[14]]));
    });
  assert.ok(trees.length > 20, `${trees.length}`);
  for (const q of trees) assert.ok(!buildings.some(({ p }) => inside([p], q)), `a tree in the house at ${q}`);
});
