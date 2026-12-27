import test from "node:test";
import assert from "node:assert/strict";
import { leadAround } from "#engine/path-detours.js";

const METRES = 150;
const units = (points) => points.map((q) => q.map((n) => n / METRES));
const bounded = (o, p) => {
  const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  o.box = [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2];
  return o;
};
const area = (kind, points) => ((ring) => bounded({ kind, rings: [ring] }, ring))(units(points));
const road = (points, more) => ((p) => bounded({ kind: "path", w: 2, p, ...more }, p))(units(points));
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const court = area("pitch", box(-14, 14, -8, 8));
const lead = (roads, more = {}) =>
  leadAround({ roads, areas: [court], buildings: [], streams: [], ...more }, METRES, bounded);
/** Places on a line, in metres, every half a metre. */
const along = ({ p }) =>
  p.slice(1).flatMap((q, i) => {
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) * METRES * 2));
    return Array.from({ length: n + 1 }, (_, k) => [0, 1].map((e) => (p[i][e] + ((q[e] - p[i][e]) * k) / n) * METRES));
  });
const longest = (o) => o.p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - o.p[i][0], q[1] - o.p[i][1]), 0) * METRES;
const off = ([x, z]) => Math.max(Math.abs(x) - 14, Math.abs(z) - 8);

test("a path across a court runs around its nearer side", () => {
  for (const turned of [false, true])
    for (const wound of [false, true]) {
      const line = [[-3, -60], [9, 0], [3, 60]],
        o = road(turned ? line.reverse() : line),
        ring = wound ? [...court.rings[0]].reverse() : court.rings[0];
      const [r, ...rest] = lead([o], { areas: [{ ...court, rings: [ring] }] });
      assert.ok(r === o && !rest.length);
      assert.ok(along(r).every((q) => off(q) > 2.1), "a gap beside the path, which is 2 m wide");
      assert.ok(along(r).some(([x]) => x > 16) && along(r).every(([x]) => x > -4), "on the right");
      assert.ok(longest(r) < 140);
      assert.deepEqual([along(r)[0], along(r).at(-1)].map((q) => q.map(Math.round)), [line[0], line[2]]);
      const [x0, x1] = r.box;
      assert.ok(x1 > 16 / METRES + 0.19 && x0 < -0.2);
    }
});

test("what does not cross a court stays as it is mapped", () => {
  const same = [
    road([[-20, -60], [-20, 60]]),
    road([[-60, 9], [60, 9]]), // beside it
    road([[-60, -60], [-30, -60]]),
    road([[0, -60], [0, 60]], { bridge: true }),
    road([[0, -60], [0, 60]], { kind: "service" }),
    road([[-60, -20], [-13.5, -7.2], [-40, 0]]), // only the rounding of the map
  ];
  const before = JSON.stringify(same);
  assert.deepEqual(lead(same), same);
  assert.equal(JSON.stringify(same), before);
  const lawn = road([[0, -60], [0, 60]]);
  lead([lawn], { areas: [{ ...court, kind: "park" }] });
  assert.equal(lawn.p.length, 2);
});

test("a path that ends on a court ends beside it, and one that lies on it goes", () => {
  const into = road([[0, -60], [0, 0]]),
    out = road([[2, 2], [60, 2]]),
    on = road([[-10, 0], [10, 3]]);
  const left = lead([into, on, out]);
  assert.deepEqual(left, [into, out]);
  assert.ok(Math.abs(into.p.at(-1)[1] * METRES + 10.2) < 1e-6 && Math.abs(out.p[0][0] * METRES - 16.2) < 1e-6);
  // No stub is left of one that hardly begins outside.
  assert.deepEqual(lead([road([[0, -13], [0, 0]])]), []);
});

test("a way around keeps off walls, water, streets and other grounds, or ends there", () => {
  const cross = () => road([[4, -60], [4, 60]]),
    right = box(15, 19, -4, 4),
    sides = (list) => along(list[0]).map(([x]) => x);
  const blocks = {
    buildings: [bounded({ p: units(right) }, units(right))],
    areas: [court, area("water", right)],
    streams: [bounded({ w: 3, p: units([[17, -4], [17, 4]]) }, units([[17, -4], [17, 4]]))],
    roads: [road([[19.5, -30], [19.5, 30]], { kind: "minor", w: 6 })],
  };
  assert.ok(Math.max(...sides(lead([cross()]))) > 16);
  for (const [kind, list] of Object.entries(blocks)) {
    const o = cross(),
      found = kind === "roads" ? lead([o, ...list]) : lead([o], { [kind]: list });
    assert.ok(Math.min(...sides(found)) < -16 && Math.max(...sides(found)) < 4.1, kind);
  }
  assert.ok(Math.min(...sides(lead([cross()], { areas: [court, area("playground", right)] }))) < -16);
  // A bridge above is not in the way.
  assert.ok(Math.max(...sides(lead([cross(), { ...blocks.roads[0], bridge: true }]))) > 16);
  // With both sides closed, the path stops at the court and goes on behind it.
  const both = [right, box(-19, -15, -4, 4)].map((p) => bounded({ p: units(p) }, units(p))),
    parts = lead([cross()], { buildings: both });
  assert.equal(parts.length, 2);
  assert.ok(parts.every((o) => o.kind === "path" && o.box && along(o).every((q) => off(q) > 2.1)));
  // Nobody goes a long way around.
  const field = area("pitch", box(-100, 100, -8, 8));
  assert.equal(lead([cross()], { areas: [field] }).length, 2);
});

test("a path around a field in a track goes around the track", () => {
  const track = area("pitch", box(-40, 40, -30, 30)),
    [r, ...rest] = lead([road([[30, -60], [30, 60]])], { areas: [area("pitch", box(-32, 32, -20, 20)), track] });
  assert.equal(rest.length, 0);
  assert.ok(along(r).every(([x, z]) => Math.max(Math.abs(x) - 40, Math.abs(z) - 30) > 2.1));
});
