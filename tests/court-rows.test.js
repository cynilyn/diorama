// Courts keep the size they are played on, and a row of them is straight, equal and even.
import assert from "node:assert/strict";
import { test } from "node:test";
import { COURTS, courtsIn, straightenCourts, tagOf } from "#engine/court-rows.js";
import { planPitches } from "#engine/pitch-plan.js";
import { odd, wrap } from "#engine/plan-geometry.js";
const UNIT = 150;
const bound = (area, ring) => {
  const [xs, zs] = [0, 1].map((k) => ring.map((p) => p[k]));
  return Object.assign(area, { box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] });
};
/** A ground of `L` by `W` metres, turned by `t`, around a point in metres. */
const ground = (x, z, L, W, t = 0, sport, kind = "pitch") => {
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * L / 2, j * W / 2])
    .map(([u, v]) => [(x + u * c - v * s) / UNIT, (z + u * s + v * c) / UNIT]);
  return bound({ kind, rings: [ring], ...(sport && { sport }) }, ring);
};
const straighten = (areas, more = {}) => straightenCourts({ areas, roads: [], buildings: [], ...more }, UNIT, bound);
const size = (area) => {
  const { a, b } = wrap(area.rings[0]);
  return [a, b].map((n) => 2 * n * UNIT);
};
const plan = (...areas) => planPitches(areas);

test("a tag tells the sport, and several of them tell none", () => {
  assert.deepEqual(
    ["soccer", "futsal", "tennis", "foot_volleyball", "running", "golf", "soccer;basketball", "multi", "chess"].map((sport) => tagOf({ sport })),
    ["football", "football", "tennis", "jokgu", "running", "lawn", "football", undefined, undefined]);
  assert.equal(tagOf({}), undefined);
});

test("a large ground holds a row of courts of their real size", () => {
  const count = (...a) => courtsIn(...a).length;
  assert.equal(count("tennis", 100, 34), 5);
  assert.equal(count("tennis", 36, 18), 1);
  assert.equal(count("tennis", 75, 38), 4);
  assert.equal(count("basketball", 28, 15), 1);
  for (const [kind, { size, least }] of Object.entries(COURTS))
    for (let L = least[0]; L < 130; L += 3.7)
      for (let W = least[1]; W <= L; W += 2.9) {
        const courts = courtsIn(kind, L, W);
        assert.ok(courts.length > 0);
        for (const { u, v, turned, l, w } of courts) {
          assert.ok(l >= size[0] && w >= size[1], `${kind} on ${L} by ${W} m: ${l} by ${w}`);
          const [a, b] = turned ? [w, l] : [l, w];
          assert.ok(Math.abs(u) + a / 2 <= L / 2 + 1e-9 && Math.abs(v) + b / 2 <= W / 2 + 1e-9);
        }
      }
});

test("courts lie from north to south where both ways fit, and as mapped where they are", () => {
  // 38 by 37 m: two courts side by side, whichever way.
  const turned = (north) => courtsIn("tennis", 38, 37, north).every((o) => o.turned);
  assert.deepEqual([turned(0), turned(1)], [true, false]);
  const six = courtsIn("badminton", 60, 16, 0, { n: 1, m: 6, turned: true });
  assert.equal(six.length, 6);
  assert.ok(six.every((o) => o.turned && Math.abs(o.v) < 1e-9 && Math.abs(o.l - 16) < 1e-9));
});

test("a row that was drawn by hand becomes one ground with equal, even courts", () => {
  const lean = [0.02, -0.03, 0.05, -0.01, 0.03, 0];
  const areas = lean.map((t, i) => ground(i * 9 + t * 8, t * 12, 15 + t * 20, 7.4 - t * 6, Math.PI / 2 + t, "badminton"));
  const other = ground(0, 60, 15, 7.4, 0, "badminton"); // too far away to belong to them
  areas.push(other);
  assert.equal(straighten(areas), 7);
  assert.equal(areas.length, 2);
  const [row] = areas;
  assert.deepEqual([row.grid.n, row.grid.m].sort(), [1, 6]);
  const [{ sport, courts, fit }] = plan(row);
  assert.equal(sport, "badminton");
  assert.equal(courts.length, 6);
  // Side by side: the courts lie across the long side, in one line.
  assert.ok(fit && courts.every((o) => o.turned && Math.abs(o.v) < 1e-9));
  const steps = courts.map(({ u }) => u).sort((a, b) => a - b).map((u, i, l) => u - l[i - 1]).slice(1);
  assert.ok(Math.max(...steps) - Math.min(...steps) < 1e-9 && Math.abs(steps[0] - 9) < 0.5, steps.join());
  assert.equal(other.grid, undefined);
});

test("a row with a gap keeps its courts apart, in one direction and of one size", () => {
  // Two and two, with a hut between them.
  const areas = [0, 8.5, 23.8, 32.3].map((x, i) => ground(x, [0.5, -0.5, 0.4, -0.4][i], 15 + (i % 2), 7.4, Math.PI / 2 + 0.03 * (i - 1.5), "badminton"));
  assert.equal(straighten(areas), 4);
  assert.ok(areas.length === 4 && areas.every(({ grid }) => !grid));
  const turns = areas.map(({ rings: [ring] }) => { const { c, s } = wrap(ring); return Math.atan2(s, c); });
  for (const t of turns) assert.ok(Math.abs(Math.sin(t - turns[0])) < 1e-6);
  for (const area of areas) assert.deepEqual(size(area).map((n) => n.toFixed(3)), size(areas[0]).map((n) => n.toFixed(3)));
});

test("a row stays as it was mapped rather than lie on a building or a street", () => {
  const make = () => [0, 9, 18].map((x, i) => ground(x, i === 1 ? 1.2 : 0, 15, 7.4, Math.PI / 2, "badminton"));
  const block = (p) => ({ p, box: bound({}, p).box });
  // A wall that touches none of them, but would the ground that they share.
  const wall = block(ground(9, -7.9, 3, 1, 0).rings[0]);
  const [free, held] = [make(), make()],
    before = structuredClone(held);
  assert.equal(straighten(free), 3);
  assert.equal(free.length, 1);
  straighten(held, { buildings: [wall] });
  assert.ok(held.length === 3 && held.every(({ grid }) => !grid));
  // Nor does one of them move onto it.
  for (const { rings: [ring] } of held) assert.ok(!wall.p.some(([x, z]) => odd(ring, x, z)));
  assert.equal(before.length, held.length);
  // Nor where the row as a whole is straight, but one of them would have to step onto a wall.
  const near = make(),
    kept = structuredClone(near.map(({ rings }) => rings));
  straighten(near, { buildings: [block(ground(9, -6.8, 2, 0.6, 0).rings[0])] });
  assert.deepEqual(near.map(({ rings }) => rings), kept);
  const street = { p: [[-1, -8.4 / UNIT], [1, -8.4 / UNIT]], w: 1, kind: "minor", box: [-1, 1, -0.06, -0.05] };
  const beside = make();
  straighten(beside, { roads: [street] });
  assert.equal(beside.length, 3);
});

test("only courts are straightened, not what else is played on or has a shape of its own", () => {
  const field = ground(0, 0, 60, 40, 0.1, "soccer"),
    bare = ground(100, 0, 24, 11, 0.1),
    bent = ground(200, 0, 24, 13, 0.1, "tennis");
  bent.rings[0].splice(1, 0, [200 / UNIT, 1 / UNIT]); // a notch as deep as half of it
  const areas = [field, bare, bent],
    before = structuredClone(areas);
  assert.equal(straighten(areas), 0);
  assert.deepEqual(areas, before);
});

test("what is tagged counts, whatever its size may suggest", () => {
  const sports = [["tennis", 60, 36], ["basketball", 45, 28], ["volleyball", 24, 14], ["baseball", 30, 8], ["golf", 80, 40], ["gateball", 22, 17]]
    .map(([sport, L, W]) => plan(ground(500, 500, L, W, 0, sport))[0].sport);
  assert.deepEqual(sports, ["tennis", "basketball", "volleyball", null, null, "gateball"]); // a cage to bat in is no diamond
  assert.deepEqual([[60, 36], [45, 28]].map(([L, W]) => plan(ground(500, 500, L, W))[0].sport).includes("football"), true);
});

test("the bare ground of a school is its yard, unless a sport is told", () => {
  const school = (level) => ({ ...ground(500, 500, 200, 160, 0, undefined, "school"), level });
  const [yard, tagged, small] = ["yard", "football", "basketball"];
  const at = (level, L, W, sport) => plan(school(level), ground(500, 500, L, W, 0, sport))[0];
  assert.deepEqual([at("1", 70, 45).sport, at("2", 70, 45).soil, at("3", 70, 45, "multi").sport], [yard, "sand", yard]);
  assert.equal(at("1", 70, 45, "soccer").sport, tagged);
  assert.equal(at("1", 28, 15).sport, small); // too small for a yard
  assert.deepEqual([at("k", 70, 45).sport, at("u", 70, 45).soil], [tagged, "turf"]);
});
