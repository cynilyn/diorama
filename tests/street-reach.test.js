// Buildings that stand alone in the grass get no shop, no paving and no walk.
import test from "node:test";
import assert from "node:assert/strict";
import { lotTones, planLots } from "#engine/lot-surface.js";
import { createFacades } from "#engine/region-facades.js";
import { addShopPavement, createObstacleIndex } from "#engine/shop-pavement.js";
import { SHOP_REACH, createStreetReach } from "#engine/street-reach.js";

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const units = (p) => p.map((q) => q.map((n) => n / UNIT));
const outline = units([[0, 0], [14, 0], [14, 12], [0, 12]]);
/** A street of 6 m whose asphalt begins `d` metres before the wall at z = 0. */
const road = (d, more) => ({ kind: "minor", bridge: false, w: 6, p: units([[-50, -d - 3], [60, -d - 3]]), ...more });
const building = (type = 2) => ({ p: outline, h: 12, type, box: [0, 14 / UNIT, 0, 12 / UNIT] });

test("only streets on the ground serve a building", () => {
  const served = (...roads) => createStreetReach(roads, UNIT, SHOP_REACH)(outline);
  assert(served(road(SHOP_REACH - 1)));
  assert(served(road(5, { kind: "service" })));
  assert(!served(road(SHOP_REACH + 1)));
  for (const more of [{ kind: "path" }, { kind: "rail" }, { kind: "motorway" }, { bridge: true }])
    assert(!served(road(5, more), road(200)), JSON.stringify(more));
  assert(served(), "A map without streets says nothing");
});

test("a remote building is no shop, and keeps its footprint", () => {
  const shopAt = (d) => {
    const b = building(),
      before = JSON.stringify(b.p);
    createFacades({ ground: () => 0, unit: UNIT, vertical: VERTICAL })
      .classify({ areas: [], buildings: [b], roads: [road(d)] });
    assert.equal(JSON.stringify(b.p), before);
    return b.shop;
  };
  assert.equal(shopAt(8), true);
  assert.equal(shopAt(120), false);
});

test("the ground of a remote building stays natural", () => {
  const plan = (d, type) => planLots({ areas: [], buildings: [building(type)], roads: [road(d)] }, { unit: UNIT })[0];
  for (const type of [0, 2, 3]) {
    const lot = plan(120, type);
    assert.deepEqual(lot.layers.map((l) => l.tone), [lotTones.garden]);
    assert(!lot.pad && !lot.paving);
  }
  assert(plan(12, 2).paving, "A shop at the street keeps its forecourt");
});

test("a front that no street serves has neither forecourt nor ramp", () => {
  const front = { a: [0, 0], b: [14 / UNIT, 0], ux: 1, uz: 0, nx: 0, nz: -1, length: 14, mid: 7, half: 5 };
  const site = { building: building(), x: 7 / UNIT, z: 6 / UNIT, type: 0, front, more: [], open: true };
  const pave = (d) => {
    const batch = {
      position: [], index: [],
      push(x, y, z) { return this.position.push(x, y, z) / 3 - 1; },
    };
    const built = addShopPavement(batch, [site], () => ({ foot: -0.02, rise: 0.02 / VERTICAL }), {
      ground: () => 0, unit: UNIT, vertical: VERTICAL,
      blocked: createObstacleIndex({ buildings: [site.building], roads: [road(d)] }, UNIT),
    });
    return { ...built, vertices: batch.position.length };
  };
  const street = pave(8),
    field = pave(120);
  assert(street.patches.length === 1 && street.walks.length === 1);
  assert(!field.patches.length && !field.walks.length && !field.vertices);
});
