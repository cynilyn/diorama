// Schools whose yard no map shows get one where the others have theirs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { boxOf, gap, inside, meets } from "#engine/block-paving.js";
import { planPitches } from "#engine/pitch-plan.js";
import { wrap } from "#engine/plan-geometry.js";
import { freeRectangles, planSchoolYards } from "#engine/school-yards.js";

const UNIT = 150;
const bound = (item, p) => Object.assign(item, { box: boxOf(p, 0.2) });
/** A rectangle by its corners in metres, turned around the middle of the school. */
const block = (x0, z0, x1, z1, t = 0) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) =>
  [(x * Math.cos(t) - z * Math.sin(t)) / UNIT, (x * Math.sin(t) + z * Math.cos(t)) / UNIT]);
const area = (kind, p, more) => bound({ kind, rings: [p], ...more }, p);
const house = (p) => bound({ p, h: 15, type: 0 }, p);
/** A school of 130 by 110 m with its building across the middle. */
function school(t = 0, more = {}) {
  const ground = area("school", block(-65, -55, 65, 55, t), { level: "1" });
  return { areas: [ground], buildings: [house(block(-40, -8, 40, 6, t))], roads: [], streams: [], ...more };
}
const plan = (map) => planSchoolYards(map, UNIT, bound);
const metres = ({ rings: [ring] }) => {
  const { a, b } = wrap(ring);
  return [2 * a * UNIT, 2 * b * UNIT];
};

test("the largest free rectangle of a grid is among those that are found", () => {
  const rows = ["....#...", "........", "..####..", "........", "........"],
    free = (i, j) => rows[j][i] === ".";
  const found = [...freeRectangles(free, 8, 5)];
  for (const [i0, i1, j0, j1] of found)
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) assert.ok(free(i, j));
  const has = (...r) => found.some((o) => o.join() === r.join());
  assert.ok(has(0, 8, 3, 5) && has(0, 2, 0, 5) && has(0, 4, 0, 2));
  assert.deepEqual([...freeRectangles(() => false, 4, 4)], []);
});

test("a yard lies south of the building, in line with it and inside the fence", () => {
  for (const t of [0, 0.4, -0.7]) {
    const map = school(t),
      [yard, ...more] = plan(map);
    assert.equal(more.length, 0);
    assert.ok(yard.kind === "pitch" && yard.invented);
    const [ring] = yard.rings,
      plot = wrap(ring),
      [L, W] = metres(yard);
    assert.ok(L >= 60 && L <= 84 && W >= 30 && W <= 52, `${L} by ${W} m`);
    assert.ok(plot.z > 0.1, "on its southern side");
    assert.ok(Math.abs(Math.sin(Math.atan2(plot.s, plot.c) - t)) < 1e-6);
    assert.ok(ring.every((q) => inside(map.areas[0].rings, q)));
    assert.ok(!meets(ring, map.buildings[0].p, 6.9 / UNIT));
    // And it is bare sand, as the pitches of a school without a sport are.
    assert.equal(planPitches([...map.areas, yard])[0].sport, "yard");
  }
});

test("a yard lies south even where there is more room in the north, but not on a car park", () => {
  const map = school();
  map.buildings = [house(block(-40, -2, 40, 12))];
  const [south] = plan(map);
  assert.ok(wrap(south.rings[0]).z > 0);
  const lot = { ring: block(-65, 20, 65, 55) },
    [other] = plan({ ...map, lots: [lot] });
  assert.ok(wrap(other.rings[0]).z < 0 && !meets(other.rings[0], lot.ring, 2.9 / UNIT));
});

test("only a school for children between 7 and 18 with a building and no yard gets one", () => {
  const at = (more) => plan(school(0, more)).length;
  const ground = (more) => ({ areas: [{ ...school().areas[0], ...more }] });
  assert.equal(at({}), 1);
  for (const level of ["k", "u", undefined]) assert.equal(at(ground({ level })), 0, `${level}`);
  assert.equal(at({ buildings: [] }), 0);
  const [own] = school().areas;
  assert.equal(at({ areas: [own, area("pitch", block(-40, 14, 40, 50))] }), 0, "it is on the map");
  assert.equal(at({ areas: [own, area("wood", block(-65, -55, 65, 55))] }), 0, "there is no room");
});

test("a yard keeps off all that is mapped", () => {
  const map = school();
  map.areas.push(area("pitch", block(-60, 20, -32, 35), { sport: "basketball" }));
  map.roads.push(bound({ p: block(20, 6, 20, 60).slice(1, 3), w: 6, kind: "service" }, block(20, 6, 20, 60)));
  const [yard] = plan(map);
  assert.ok(yard);
  const [ring] = yard.rings,
    [a, b] = map.roads[0].p;
  assert.ok(!meets(ring, map.areas[1].rings[0], 2.9 / UNIT));
  for (let i = 0; i < 4; i++) assert.ok(gap(ring[i], ring[(i + 1) % 4], a, b) * UNIT >= 5.4);
});
