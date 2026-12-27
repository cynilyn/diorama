// In a town with more parts than are shown close up at once, the others have plain houses.
import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };
const { addRegion, loadRegion } = await import("#engine/region.js"),
  { PARTS, SMALL_TOWN } = await import("#engine/chunk-size.js"),
  { farTones, paletteOf } = await import("#engine/region-facades.js");

const map = loadRegion(),
  { group, update } = addRegion(new T.Scene());
/** The meshes that are to be seen in a view of `half` units to each side of a place. */
function look(x, z, half) {
  const camera = new T.OrthographicCamera(-half, half, half, -half, -70, 220);
  camera.position.setFromSphericalCoords(58, 0.6, 0.4).add(new T.Vector3(x, 0, z));
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  for (let n = 0; update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  const seen = [];
  group.traverseVisible((o) => o.isMesh && !o.isInstancedMesh && seen.push(o));
  return seen;
}
const key = (x, z) => `${x.toFixed(3)},${z.toFixed(3)}`;

test("every house is there in a view of the whole town, and once", () => {
  assert.ok(PARTS[0] * PARTS[1] > SMALL_TOWN);
  assert.ok(map.buildings.length > 500, `${map.buildings.length}`);
  for (const half of [3.4, 0.8]) {
    const seen = look(0.5, 0.5, half),
      corners = new Set(seen.flatMap(({ geometry: { attributes: { position } } }) =>
        Array.from({ length: position.count }, (_, i) => key(position.getX(i), position.getZ(i)))));
    const lost = map.buildings.filter(({ p }) => !p.every((q) => corners.has(key(...q))));
    assert.equal(lost.length, 0, `${lost.length} of ${map.buildings.length} are missing`);
    const plain = seen.filter(({ name }) => name === "homes").length,
      close = group.children.filter((o) => o.visible && o.userData.houses).length;
    assert.ok(plain > 0 && close > 0);
    assert.equal(plain + close, PARTS[0] * PARTS[1], `${plain} parts from afar, ${close} close up`);
  }
});

test("a plain house has the walls of its close-up, and the tone of its tiles", () => {
  const homes = map.buildings.filter(({ p, type, h }) => type === 0 && p.length === 4 && h < 8);
  let tiled = 0;
  for (const b of homes) {
    const [x, z] = [0, 1].map((k) => b.p.reduce((sum, q) => sum + q[k] / 4, 0)),
      own = paletteOf(b.type, b.style, x, z),
      far = farTones(b);
    assert.ok(far.wall.equals(own.wall));
    if (!far.roof.equals(own.roof)) tiled++;
  }
  assert.ok(tiled > 0.4 * homes.length && tiled < 0.8 * homes.length, `${tiled} of ${homes.length}`);
});
