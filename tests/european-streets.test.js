// The main streets of a European town, on a small one with four lanes and a tram that no example has: the paint
// on them, the lights at night, and the houses beside them from far away.
import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { filesOf } from "#maker/town.mjs";
import { folderWith, plain } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

const across = (kind, z, more) => ({ kind, straight: true, p: [[-150, z], [150, z]], ...more }),
  TRAM = 40,
  plan = plain({
    theme: "european", zoneAt: () => "cottage", trams: [{ p: [[-150, TRAM], [150, TRAM]], stops: [] }],
    streets: [across("secondary", -60, { lanes: 4, w: 14 }), across("secondary", TRAM, { lanes: 4, w: 14 }), { kind: "minor", straight: true, p: [[0, -150], [0, 150]] }],
  });
registerTown(folderWith(filesOf(plan))); // the last one wins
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
const { addRegion, loadRegion } = await import("#engine/region.js"),
  { createStreetIndex } = await import("#engine/regional-streets.js"),
  { addRoadPaint } = await import("#engine/road-paint.js"),
  { indexStreets, layMarkings } = await import("#engine/walk-paving.js"),
  { farTones } = await import("#engine/region-facades.js"),
  { roofTone } = await import("#engine/roof-detail.js"),
  { tiles } = await import("#engine/european-roofs.js"),
  { planParcels } = await import("#engine/parcels.js");

const UNIT = 150,
  road = (kind, w) => ({ kind, w, bridge: false, p: [[-1, 0], [1, 0]] }),
  yellow = ({ r, b }) => r - b > 0.4;

test("the setts of a small street have no line, and four lanes have a white one in the middle", () => {
  /** The tones of the paint within half a metre from the middle of a street, from above. */
  const middle = (kind, w) => {
    const roads = [road(kind, w)],
      seen = [],
      batch = { index: [], push: (x, y, z, nx, ny, nz, c) => seen.push({ z: z * UNIT, ny, c }) - 1 };
    addRoadPaint(batch, { x: -2, z: -2, roads }, createStreetIndex({ roads, buildings: [] }, () => 0), [], [4, 4], false);
    assert.ok(seen.length, "kerbs at least");
    return seen.filter(({ z, ny }) => ny && Math.abs(z) < 0.5).map(({ c }) => c);
  };
  assert.deepEqual([middle("minor", 6), middle("tertiary", 9)], [[], []]);
  const wide = middle("secondary", 14);
  assert.ok(wide.length && !wide.some(yellow));
  // The same for whoever walks there.
  const marks = (kind, w) => {
    const list = [];
    layMarkings(indexStreets({ roads: [road(kind, w)] }, () => 0)(0, 0, 135), 0, 0, [], (seg, s0, s1, side, tone) => side || list.push(tone));
    return list;
  };
  assert.deepEqual([marks("minor", 6), marks("tertiary", 9)], [[], []]);
  assert.ok(marks("secondary", 14).length && marks("secondary", 14).every(([, , blue]) => blue > 150), "white");
});

test("at night no car lights stand on a street that the tram has for itself", () => {
  const { group } = addRegion(new T.Scene()),
    { position } = group.children.find((o) => o.isPoints).geometry.attributes,
    near = Array.from({ length: position.count }, (_, i) => position.getZ(i) * UNIT).filter((z) => Math.abs(z - TRAM) < 10);
  assert.deepEqual(near, []);
});

test("gardens lie between the houses of an old European town, and nobody has a paved lot", () => {
  const map = loadRegion();
  assert.ok(map.buildings.length > 20);
  assert.deepEqual(planParcels(map, { unit: UNIT }), []);
});

test("from far away a house has a roof of the tiles that it shows from close by", () => {
  const houses = loadRegion().buildings.filter(({ p, type }) => p.length === 4 && type !== 1);
  assert.ok(houses.length > 20, `${houses.length} houses`);
  for (const b of houses) {
    const [cx, cz] = [0, 1].map((k) => b.p.reduce((sum, q) => sum + q[k] / 4, 0)),
      { roof } = farTones(b);
    assert.ok(tiles.includes(roof) && roof === roofTone(cx, cz, false), `${b.p[0]}`);
  }
});
