// Which parks are furnished as pocket parks, and where their lamps shine.
import test from "node:test";
import assert from "node:assert/strict";
import { cornerOf, drawCorner, drawElder, drawPocket, isCorner, pocketLamps, pocketOf, pocketSize } from "#engine/pocket-parks.js";

const unit = 150,
  m = (...points) => points.map((q) => q.map((n) => n / unit)),
  park = (...points) => ({ kind: "park", rings: [m(...points)] }),
  roads = [{ kind: "minor", w: 6, p: m([-50, -20], [50, -20]) }],
  small = [[-12, -6], [12, -6], [12, 6], [-12, 6]],
  half = () => 0.3;

test("only a small park with four corners is a pocket park", () => {
  assert.ok(pocketOf(park(...small), roads));
  assert.ok(pocketOf(park(...small, small[0]), roads), "whether its outline is closed or not");
  assert.equal(pocketOf(park([-60, -60], [60, -60], [60, 60], [-60, 60]), roads), null, "too large");
  assert.equal(pocketOf(park(...small, [-15, 0]), roads), null, "five corners");
});

test("a green corner is a park that is even smaller, and all of it stays within its rim", () => {
  const corner = park([-4, -3], [4, -3], [4, 3], [-4, 3]);
  assert.ok(isCorner(corner) && !isCorner(park(...small)) && !isCorner({ ...corner, kind: "grass" }));
  assert.equal(pocketOf(corner, roads), null);
  assert.equal(cornerOf(park(...small), roads), null);
  assert.equal(pocketLamps({ areas: [corner], roads }, unit, half).length, 0, "without a lamp");
  const o = cornerOf(corner, roads);
  assert.ok(Math.abs(o.long * unit - 8) < 1e-9 && Math.abs(o.deep * unit - 6) < 1e-9);
  for (const [L, W] of [[3.5, 3.5], [3.5, 6.5], [5, 4], [8.5, 6.5]]) for (const n of [0, 0.3, 0.5, 0.97]) for (const compact of [false, true]) {
    const within = (u, v, r = 0) => assert.ok(Math.abs(u) + r <= L / 2 + 1e-9 && Math.abs(v) + r <= W / 2 + 1e-9, `${u}, ${v} of ${L} x ${W}`),
      pen = { box(u, v, w, d, y0, y1) { within(Math.abs(u) + w / 2, Math.abs(v) + d / 2); assert.ok(y1 > y0 && w > 0 && d > 0); }, flat: (p) => p.forEach((q) => within(...q)) },
      { trees, shrubs } = drawCorner(pen, L, W, n, -0.3, compact);
    assert.ok(trees.length >= 1 && trees.length <= 2 && shrubs.length >= 2 && shrubs.length < 40);
    for (const [u, v, r] of trees) within(u, v, 0.6), assert.ok(r > 1.5 && r < 2.3);
    for (const [u, v] of shrubs) within(u, v, 0.2);
  }
});

test("its lamp shines where it stands, and no other park has one", () => {
  const areas = [park(...small), park([-60, -60], [60, -60], [60, 60], [-60, 60]), { ...park(...small), kind: "grass" }],
    lamps = pocketLamps({ areas, roads }, unit, half),
    o = pocketOf(areas[0], roads),
    boxes = [],
    pen = { move: () => pen, box() {}, flat() {}, bar() {}, prism() {}, roof: (...args) => boxes.push(args) };
  assert.equal(lamps.length, 1);
  const [u, v] = drawPocket(pen, ...pocketSize(o, unit), half(), false).lamp,
    at = [o.x * unit + u * o.c - v * o.s, o.z * unit + u * o.s + v * o.c];
  lamps[0].forEach((n, k) => assert.ok(Math.abs(n * unit - at[k]) < 1e-9));
  assert.ok(at[1] < 0, "on the side of the street");
});

test("the old tree of a village and all that stands around it stay within its park, clear of each other and of the way in", () => {
  let guarded = 0;
  const sizes = [[14.5, 6.5], [17, 8.5], [20, 8.5], [25.5, 8.5], [25.5, 12]];
  for (const [L, W] of sizes) for (const n of [0, 0.05, 0.2, 0.4, 0.5, 0.65, 0.9]) for (const compact of [false, true]) {
    const boxes = [],
      at = (x, z, turn) => ({
        move: (u, v, more = 0) => at(x + u * Math.cos(turn) - v * Math.sin(turn), z + u * Math.sin(turn) + v * Math.cos(turn), turn + more),
        box: (u, v, w, d, y0, y1) => { assert.ok(y1 > y0); boxes.push([x + u, z + v, Math.max(w, turn ? d : 0) / 2, Math.max(d, turn ? w : 0) / 2, y1]); },
        prism: (p, y0, y1) => { assert.ok(y1 > y0); for (const [u, v] of p) boxes.push([x + u, z + v, 0, 0, y1]); },
        flat() {},
      }),
      { trees, shrubs, benches, lamp } = drawElder(at(0, 0, 0), L, W, n, compact);
    for (const [u, v, a, b] of [...boxes, ...shrubs.map(([u, v, r]) => [u, v, r / 2, r / 2])])
      assert.ok(Math.abs(u) + a <= L / 2 + 1e-9 && Math.abs(v) + b <= W / 2 + 1e-9, `${u}, ${v} of ${L} x ${W}`);
    assert.equal(trees.length, 1);
    const [[tu, tv, r]] = trees;
    assert.ok(r > 3.5 && Math.abs(tu) + r <= L / 2 + 1e-9, "its crown ends at the neighbours");
    // Decks and posts keep off the trunk, and nobody hits the lamp.
    for (const [u, v, a, b, top] of boxes) {
      if (a + b > 0) assert.ok(Math.hypot(Math.max(0, Math.abs(u - tu) - a), Math.max(0, Math.abs(v - tv) - b)) > 1, "clear of the trunk");
      if (a + b > 0) assert.ok(Math.abs(u - lamp[0]) > a + 0.1 || Math.abs(v - lamp[1]) > b + 0.1, `lamp at ${lamp} in ${[u, v, a, b]} of ${L} x ${W}`);
      if (top > 3) guarded++;
    }
    for (const [u, v] of benches) assert.ok(Math.abs(u) < L / 2 - 0.9 && v < W / 2 - 0.4);
  }
  assert.ok(guarded > 0, "some have poles with ducks");
});
