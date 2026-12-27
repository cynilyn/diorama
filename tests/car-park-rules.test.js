import test from "node:test";
import assert from "node:assert/strict";
import { PARKS_INSIDE, PARKS_OUTSIDE } from "#engine/car-park-rules.js";
import { createKeepOff, createParkingEvidence, isHome } from "#engine/car-park-rules.js";

const UNIT = 100; // metres
const units = (p) => p.map((q) => q.map((n) => n / UNIT));
const rect = (x, z, w, d) => units([[x, z], [x + w, z], [x + w, z + d], [x, z + d]]);
const block = (x, z, rest = {}) => ({ p: rect(x, z, 40, 12), h: 60, type: 1, ...rest });

test("homes are apartment blocks, and tall ones of no known use", () => {
  assert(isHome({ type: 1, h: 9 }) && isHome({ type: 0, h: 45 }));
  assert(!isHome({ type: 0, h: 12 }) && !isHome({ type: 2, h: 60 }) && !isHome({ type: 3, h: 40 }));
});

test("walls, ways and streams keep a car park off, each by its own distance", () => {
  const off = createKeepOff({
    roads: [{ kind: "path", w: 2, p: units([[-100, 50], [100, 50]]) }],
    streams: [{ w: 6, p: units([[-100, 100], [100, 100]]) }],
    buildings: [{ p: rect(0, 0, 20, 20) }],
  }, UNIT);
  const at = (z, o) => off(rect(0, z, 20, 10), o);
  assert(at(20.4) && !at(20.6), "a wall");
  assert(at(24, { wall: 5 }) && !at(26, { wall: 5 }));
  assert(at(38.5) && !at(37.5) && at(45) && !at(52.5), "a path");
  assert(at(34, { way: 6 }));
  assert(at(86.5) && !at(85) && at(95) && !at(104.5), "a stream");
  assert(off(rect(-200, -200, 400, 400)), "all of them within it");
  assert(!createKeepOff({ roads: [], buildings: [] }, UNIT)(rect(0, 0, 9, 9)), "nothing there");
});

test("what is told of a block comes first, then the nearest block that has a record", () => {
  const list = [
    block(0, 0, { parking: PARKS_INSIDE }), block(0, 60), // 60 m away
    block(1000, 0, { parking: PARKS_OUTSIDE }), block(1000, 60),
    block(2000, 0), // alone
    block(1000, 300), // too far from the block that is known
    block(0, 500, { parking: PARKS_INSIDE }), block(0, 560), block(0, 600, { parking: PARKS_OUTSIDE }),
  ];
  const may = createParkingEvidence(list, UNIT);
  assert.deepEqual(list.map(may), [false, false, true, true, false, false, false, true, true]);
});

test("other uses may have one unless their cars are inside, and tell nothing of homes", () => {
  const shop = block(0, 0, { type: 2, h: 12 }),
    inner = block(200, 0, { type: 2, h: 12, parking: PARKS_INSIDE }),
    yard = block(400, 0, { type: 3, h: 12, parking: PARKS_OUTSIDE }),
    home = block(400, 30);
  const may = createParkingEvidence([shop, inner, yard, home], UNIT);
  assert.deepEqual([shop, inner, yard, home].map(may), [true, false, true, false]);
});
