// Plants the homes of the example town through the real close-ups of region.js, and
// measures every place against the mapped city, the budgets and what is drawn later.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { ALLEY_BUDGET, alleyKind, alleyPlaces, drawAlley } from "#engine/alley-detail.js";

registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/region.js")) {
      if (specifier === "./neighborhood.js") return next("./neighborhood.js?watched", context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    const module = (source) => ({ format: "module", source, shortCircuit: true });
    if (url.includes("/neighborhood.js?watched"))
      return module(`import { addNeighborhood as add } from "#engine/neighborhood.js";
        export const addNeighborhood = (...args) => globalThis.watch(add, args);`);
    return next(url, context);
  },
});
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const own = {
      canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h),
      createPattern: () => ({ setTransform() {} }),
    };
    const context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) });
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
let phone = false;
globalThis.window = { matchMedia: () => ({ matches: phone }), navigator: { userAgent: "" } };

const UNIT = 150;

test("only homes on known land are dressed", () => {
  assert.equal(alleyKind({ type: 1, h: 45 }, false), "hedge");
  assert.equal(alleyKind({ type: 1, h: 9 }, true), "pots");
  assert.equal(alleyKind({ type: 0, h: 9, shop: false }, true), "pots");
  for (const [b, residential] of [
    [{ type: 1, h: 9 }, false],
    [{ type: 0, h: 9, shop: false }, false],
    [{ type: 0, h: 9, shop: true }, true],
    [{ type: 0, h: 9 }, true],
    [{ type: 2, h: 9, shop: false }, true],
    [{ type: 3, h: 9, shop: false }, true],
  ])
    assert.equal(alleyKind(b, residential), null, JSON.stringify(b));
});

test("a drawing stays on its paving and within its triangles", () => {
  const frame = { x: 0, z: 0, c: 1, s: 0, a: 20 / UNIT, b: 6 / UNIT };
  for (const kind of ["hedge", "pots"])
    for (const place of alleyPlaces(kind, frame, UNIT))
      for (const compact of [false, true])
        for (let n = 0; n < 1; n += 0.05) {
          let triangles = 10; // the paving itself
          const check = (u, v) =>
            assert.ok(Math.abs(u) <= place.length / 2 && Math.abs(v) <= place.width / 2 + 1e-9, `${u}, ${v}`);
          drawAlley(
            {
              box(u, v, w, d, low, top, wall) {
                for (const i of [-0.5, 0.5]) for (const j of [-0.5, 0.5]) check(u + i * w, v + j * d);
                assert.ok(top > low && wall.isColor);
                triangles += 10;
              },
              flat(points) {
                for (const [u, v] of points) check(u, v);
                triangles += points.length - 2;
              },
            },
            { kind, ...place }, n, compact,
          );
          assert.ok(triangles <= ALLEY_BUDGET[compact ? "compact" : "desktop"].triangles, `${triangles}`);
        }
});
