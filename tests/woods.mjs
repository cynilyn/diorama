// Lets trees grow everywhere, as if all the ground were a wood, draws the part of a town around its old
// houses close up and prints where trees stand in their yards. The canvas of node has no pixels, so that
// no other test sees the trees of the woods. Run by woods.test.js: node tests/woods.mjs <name of an example>
import { registerHooks } from "node:module";
import { example } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

registerTown(example(process.argv[2]));
registerHooks({ load: (url, context, next) => (url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context)) });
/** Red all over, which is wood in the planting mask of region.js. */
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4).map((_, i) => (i % 4 === 0 || i % 4 === 3 ? 255 : 0)) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      own = { canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) });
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
const T = await import("three"),
  { addRegion } = await import("#engine/region.js"),
  { inside } = await import("#engine/block-paving.js"),
  { yardCover } = await import("#engine/old-yards.js");
const { group, update, walkMap: map } = addRegion(new T.Scene()),
  fixed = new Set(group.children),
  matrix = new T.Matrix4(),
  inYard = yardCover(map.oldYards, 150),
  [{ ring }] = map.oldYards,
  camera = new T.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, -70, 220),
  at = new T.Vector3(ring[0][0], 0.05, ring[0][1]);
camera.position.setFromSphericalCoords(58, 0.5, 0.4).add(at);
camera.lookAt(at);
camera.updateMatrixWorld();
for (let n = 0; update(camera, 0); n++) if (n > 3000) throw new Error("The view does not settle.");
let trees = 0;
const wrong = { yard: [], pole: [], stroll: [], goods: [] },
  strolls = group.children.flatMap((o) => o.userData.ways ?? []).flat();
for (const near of group.children) {
  if (fixed.has(near)) continue;
  for (const mesh of near.children) {
    if (!mesh.userData.grove) continue;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const [x, z] = [matrix.elements[12], matrix.elements[14]],
        q = [x * 150, z * 150].map(Math.round);
      trees++;
      if (inYard(x, z, 5.6)) wrong.yard.push(q); // whose crowns would hang over the wall. The smallest one has a radius of 5.7 m
      if (map.poles.covers(x, z, 0.6)) wrong.pole.push(q);
      if (strolls.some(([a, b]) => Math.hypot(a - x * 150, b - z * 150) < 0.3)) wrong.stroll.push(q);
    }
  }
}
// Goods of a yard stand on its concrete, and not on the green shore that is painted over it.
const yards = map.areas.filter(({ kind }) => kind === "industrial"),
  goods = map.stock.filter(({ x, z }) => yards.some(({ rings }) => inside(rings, [x, z])));
for (const { kind, x, z, u, v, half: [a, b] } of goods)
  for (const [s, t] of [[-a, -b], [-a, b], [a, -b], [a, b], [-a, 0], [a, 0]]) {
    const [px, pz] = [x + (u * s - v * t) / 150, z + (v * s + u * t) / 150];
    for (let n = 0; n < 16; n++)
      if (map.wet(px + (16 / 150) * Math.cos((n * Math.PI) / 8), pz + (16 / 150) * Math.sin((n * Math.PI) / 8))) {
        wrong.goods.push([kind, Math.round(x * 150), Math.round(z * 150)]);
        break;
      }
  }
console.log(JSON.stringify({ trees, strolls: strolls.length, wrong }));
