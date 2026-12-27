// The rows of shops of the example town.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
const { regionGround: ground, loadRegion } = await import("#engine/region.js");
const { createFacades } = await import("#engine/region-facades.js");
const { default: data } = await import("#town/region.json");
const { createRegionalModels } = await import("#engine/regional-models.js");
const {
  createRoadIndex,
  planSpecialtyShops,
} = await import("#engine/specialty-shops.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const map = loadRegion();
const facades = createFacades({ ground, unit: UNIT, vertical: VERTICAL });
facades.classify(map);
const paved = createRoadIndex(map.roads, UNIT);
const models = createRegionalModels(ground, new T.MeshLambertMaterial());
const standing = map.buildings.filter((b) => !models.replaces(b));
const [X0, X1, Z0, Z1] = data.bounds;
const cellOf = (x, z) =>
  Math.min(9, Math.floor(((z - Z0) / (Z1 - Z0)) * 10)) * 6 +
  Math.min(5, Math.floor(((x - X0) / (X1 - X0)) * 6));
const chunks = Array.from({ length: 60 }, () => []);
for (const b of standing)
  chunks[cellOf((b.box[0] + b.box[1]) / 2, (b.box[2] + b.box[3]) / 2)].push(b);

const frontsOf = ({ type, front: { mid, half }, more }) => [{ type, mid, half }, ...more];
test("a row is the same on every device and in any order of the buildings", () => {
  const brief = (sites) => sites.map((s) => [s.x, s.z, frontsOf(s)]);
  let shops = 0;
  for (const list of chunks) {
    const desktop = brief(planSpecialtyShops(list, { paved })),
      compact = brief(planSpecialtyShops(list, { compact: true, paved }));
    shops += desktop.length;
    assert.deepEqual(compact, desktop.slice(0, compact.length));
    assert.deepEqual(brief(planSpecialtyShops([...list].reverse(), { paved })), desktop);
  }
  assert.ok(shops > 5, `${shops} shops`);
});
