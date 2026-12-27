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
const {
  createRoadIndex,
  planSpecialtyShops,
} = await import("#engine/specialty-shops.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const map = loadRegion();
const facades = createFacades({ ground, unit: UNIT, vertical: VERTICAL });
facades.classify(map);
const [X0, X1, Z0, Z1] = data.bounds;
const chunks = Array.from({ length: 60 }, () => []);
for (const b of map.buildings) {
  if (b.restored) continue;
  const i = Math.floor((((b.box[0] + b.box[1]) / 2 - X0) / (X1 - X0)) * 6),
    j = Math.floor((((b.box[2] + b.box[3]) / 2 - Z0) / (Z1 - Z0)) * 10);
  chunks[Math.min(9, j) * 6 + Math.min(5, i)].push(b);
}

test("the road index knows widths, ends and roads without cars", () => {
  const road = { kind: "minor", bridge: false, w: 6, p: [[0, 0], [0, 1]] };
  const m = 1 / UNIT;
  const paved = createRoadIndex([road], UNIT);
  assert(paved(-0.05, 0.5, 0.05, 0.5), "crossing");
  assert(paved(4 * m, 0.2, 4 * m, 0.3), "alongside");
  assert(!paved(5 * m, 0.2, 5 * m, 0.3), "clear alongside");
  assert(paved(-0.05, 1 + 3.5 * m, 0.05, 1 + 3.5 * m), "round end");
  assert(!paved(-0.05, 1 + 5 * m, 0.05, 1 + 5 * m), "beyond the end");
  for (const change of [{ bridge: true }, { kind: "rail" }, { kind: "path" }])
    assert(!createRoadIndex([{ ...road, ...change }], UNIT)(-0.05, 0.5, 0.05, 0.5));
});
const paved = createRoadIndex(map.roads, UNIT);

test("roads choose the wall of a shop, never its address or kind", () => {
  const brief = (sites) => sites.map(({ building, type, x, z, radius }) => [building.p, type, x, z, radius]);
  let shops = 0;
  for (const buildings of chunks) {
    const sites = brief(planSpecialtyShops(buildings, { paved }));
    shops += sites.length;
    assert.deepEqual(sites, brief(planSpecialtyShops(buildings)));
  }
  assert(shops > 5, `${shops} shops`);
});
