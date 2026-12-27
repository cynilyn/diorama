// The ways of a town hang together: no lane ends in the open, and no path before a street.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, gap, inside, meet, rectangle, toLine } from "../skills/town-diorama/maker/geometry.mjs";
import { alleys, frontage, joinPaths, trimmed } from "../skills/town-diorama/maker/links.mjs";
import { complete, layOut } from "../skills/town-diorama/maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example, names, plain } from "./examples.mjs";

/** Ends of the ways of a laid out town that lead nowhere, as { road, q }. */
function looseEnds(streets, half) {
  return streets.flatMap((road) => [road.p[0], road.p.at(-1)].map((q) => ({ road, q })))
    .filter(({ road, q }) => q.every((n) => Math.abs(n) < half - 2) && !streets.some((o) => o !== road && toLine(o.p, q).d < 0.3));
}

for (const name of names)
  test(`the ways of ${name} lead somewhere`, async () => {
    registerTown(example(name));
    const { plan } = await import(new URL("plan.mjs", new URL(`file:///${example(name).replaceAll("\\", "/")}`)).href),
      town = complete(plan),
      { streets } = layOut(town),
      loose = looseEnds(streets, town.size / 2),
      lanes = streets.filter(({ lane }) => lane),
      // A lane between houses may end where their zone does, before a wood or fields.
      edge = ({ road: { p }, q }) => {
        const from = q === p[0] ? p[1] : p.at(-2), l = Math.hypot(q[0] - from[0], q[1] - from[1]),
          at = (d) => town.zoneAt(q.map((n, k) => n + ((n - from[k]) / l) * d));
        return at(8) !== at(-8);
      },
      stopped = loose.filter((end) => end.road.lane && !edge(end));
    // One or two may stop at a slope, or between the houses on a hill.
    assert.ok((lanes.length > 5 || town.theme === "european") && stopped.length <= 2, `${stopped.map(({ q }) => q.map(Math.round))}`);
    for (const { road, q } of loose.filter(({ road }) => road.kind === "path")) {
      // One that has crossed a street may end behind it.
      const crossed = (o) => o.p.some((b, i) => i && road.p.some((d, k) => k && meet(o.p[i - 1], b, road.p[k - 1], d))),
        d = Math.min(...streets.filter((o) => o.kind !== "path" && !crossed(o)).map((o) => toLine(o.p, q).d - o.w / 2));
      assert.ok(d > 11 || d < 2, `${name}: a path stops ${d.toFixed(1)} m before a street at ${q.map(Math.round)}`);
    }
  });

test("a street runs beside a railway, meets the next one, and leaves a deep block", () => {
  const ring = rectangle(0, 0, 120, 80),
    wall = { kind: "railway", p: [[-200, -40], [200, -40]], stop: 13 },
    streets = [{ p: [[-60, -100], [-60, 100]] }, { p: [[60, -100], [60, 100]] }],
    { lane, rest, strips } = frontage(ring, wall, { streets, least: 26 });
  for (const q of lane) assert.ok(Math.abs(toLine(wall.p, q).d - 13) < 0.1, `${q}`);
  assert.deepEqual([lane[0], lane.at(-1)].map(([x]) => Math.round(Math.abs(x))), [60, 60]);
  assert.ok(inside(rest, [0, 0]) && !inside(rest, [0, -35]));
  // The ground between it and the railway, in outlines that a garden fits in.
  assert.ok(strips.length >= 2);
  for (const strip of strips) {
    assert.ok(Math.abs(areaOf(strip)) > 200 && Math.abs(areaOf(strip)) < 1500, `${areaOf(strip)}`);
    for (const q of strip) assert.ok(toLine(wall.p, q).d < 13.1 && !inside(rest, q.map((n, k) => (k ? n - 0.5 : n))));
  }
  // Vegetables grow in between where enough is left for the houses.
  const far = (gardens) => toLine(wall.p, frontage(ring, wall, { streets, least: 26, gardens }).lane[1]).d;
  assert.deepEqual([far(0), far(50), far(60)].map(Math.round), [13, 23, 13]);
  // One that is deep at one end only.
  assert.equal(frontage([[-60, -40], [60, -40], [60, 40], [30, 40], [30, -12], [-60, -12]], wall, { streets, least: 26 }), null);
  // Too shallow a block, a house in the way and the mouth of an underpass.
  assert.equal(frontage(rectangle(0, -25, 120, 30), wall, { streets, least: 26 }), null);
  assert.equal(frontage(ring, wall, { streets, least: 26, keeps: [rectangle(0, -20, 30, 38)] }), null);
  const moved = frontage(ring, wall, { streets, least: 26, tunnels: [[[60, -60], [60, -28]]] });
  assert.ok(!moved || Math.min(...[moved.lane[0], moved.lane.at(-1)].map((q) => toLine([[60, -60], [60, -28]], q).d)) >= 9);
  // Where it meets a street at one end only, it stops at the last lane that comes out on it.
  const one = frontage(ring, wall, { streets: streets.slice(0, 1), least: 26 }),
    side = { p: [[10, 40], [10, -27]] },
    cut = trimmed(one.lane, [streets[0], side, { p: one.lane }]);
  assert.ok(Math.abs(Math.max(...cut.map(([x]) => x)) - 10) < 0.2, `${cut.map(Math.round)}`);
  assert.equal(trimmed(one.lane, [streets[0], { p: one.lane }]), null, "nothing leads to it");
});

test("paths begin at the pavement, and blind lanes go on as paths", () => {
  const street = { p: [[-50, 0], [50, 0]], w: 8 },
    [path, crossing] = joinPaths([[[0, 40], [0, 9]], [[20, 40], [3, 40]]], [street]);
  assert.deepEqual(path.at(-1).map((n) => Math.round(n)), [0, 5]);
  assert.ok(toLine(path, crossing.at(-1)).d < 0.01, "and at each other");
  assert.deepEqual(joinPaths([[[0, 40], [0, 9]]], [street], { wet: ([, z]) => z < 8 && z > 6 })[0].at(-1), [0, 9], "not through the water");
  assert.deepEqual(joinPaths([[[0, 40], [0, 30]]], [street])[0].at(-1), [0, 30], "nor from far away");
  assert.deepEqual(joinPaths([[[0, 40], [0, -9]]], [street])[0], [[0, 40], [0, -9]], "nor back to the street that it has crossed");
  assert.deepEqual(joinPaths([[[0, 40], [0, 9]]], [street], { keeps: [rectangle(0, 7, 9, 2)] })[0].at(-1), [0, 9], "nor through a site");
  assert.deepEqual(joinPaths([[[0, 40], [0, 9]]], [street], { walls: [[[-9, 7], [9, 7]]] })[0].at(-1), [0, 9], "nor over a railway");
  const lane = { p: [[0, 60], [0, 30]] };
  assert.equal(alleys([lane], [street, lane, { p: [[-9, 60], [9, 60]] }], {}).length, 1);
  assert.equal(alleys([lane], [street, lane, { p: [[-9, 60], [9, 60]] }], { keeps: [rectangle(0, 15, 6, 6)] }).length, 0);
});

test("no lane comes out right behind the lights where there is another place", () => {
  const { streets } = layOut(plain({ size: 400, zoneAt: () => "old", streets: [
      { kind: "secondary", lanes: 4, w: 14, p: [[-200, 0], [200, 0]] }, { kind: "secondary", lanes: 4, w: 14, p: [[0, -200], [0, 200]] }] })),
    mouths = streets.filter(({ lane }) => lane).flatMap(({ p }) => [p[0], p.at(-1)]).filter(([x, z]) => Math.min(Math.abs(x), Math.abs(z)) < 0.3);
  assert.ok(mouths.length > 7, `${mouths.length}`);
  assert.ok(mouths.filter((q) => gap(q, [0, 0]) < 40).length <= 1, `${mouths.filter((q) => gap(q, [0, 0]) < 40)}`);
});

test("in a shallow strip beside a stream or a railway no lane ends after a few metres", () => {
  const level = { size: 450, zoneAt: () => "old", height: () => 6 },
    beside = { stream: { streams: [{ kind: "stream", p: [[-225, 190], [225, 190]] }] }, rail: { rail: [[-225, 190], [225, 190]] } };
  beside.both = { rail: [[-225, 100], [225, 100]], streams: [{ kind: "stream", p: [[-225, 147], [225, 147]] }] };
  for (const [name, more] of Object.entries(beside))
    for (const seed of [1, 2, 3, 4, 5]) {
      const { streets, buildings } = layOut(complete(plain({ ...level, ...more, seed }))),
        loose = looseEnds(streets, 225).filter(({ road }) => road.lane);
      assert.deepEqual(loose.map(({ road, q }) => `${name} ${seed}: ${road.kind} at ${q.map(Math.round)}`), []);
      // Behind the railway or the stream as well, where one row of houses finds room.
      const strip = buildings.filter(({ p: [[, z]] }) => (name === "both" ? z > 100 && z < 147 : z > 190));
      assert.ok(strip.length > 8, `${name} ${seed}: ${strip.length} houses in the strip`);
    }
});

test("no footpath begins on the ramp of an underpass", () => {
  for (const seed of [1, 2, 3, 4]) {
    const under = [[110, -225], [110, 0]],
      { streets } = layOut(complete(plain({ size: 450, seed, zoneAt: () => "old", height: () => 6, rail: [[-225, -110], [225, -110]], underpasses: [{ kind: "minor", p: under }] })));
    assert.ok(streets.some(({ lane }) => lane));
    for (const { p } of streets.filter(({ kind }) => kind === "path")) for (const q of p) assert.ok(toLine(under, q).d > 1, `${q}`);
  }
});

test("paths of a plan stay out of a site, and no lane of a hill ends right before the edge of the town", () => {
  const paths = [[[60, 60], [60, 9]]],
    end = (more) => layOut(complete(plain({ paths, zoneAt: () => "farm", ...more }))).streets.find(({ kind, p }) => kind === "path" && Math.abs(p[0][0] - 60) < 0.1 && p[0][1] > 59).p.at(-1)[1];
  assert.ok(end({ streets: [{ kind: "minor", p: [[-150, 0], [150, 0]] }] }) < 5, "on to the pavement");
  assert.ok(end({ streets: [{ kind: "minor", p: [[-150, 0], [150, 0]] }], sites: [{ keep: rectangle(60, 6.5, 20, 3), buildings: [] }] }) > 8.9, "not through a site");
  let lanes = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { streets } = layOut(complete(plain({ size: 450, seed, zoneAt: () => "hill" })));
    lanes += streets.filter(({ lane }) => lane).length;
    for (const { road, q } of looseEnds(streets, 225)) if (road.lane) assert.ok(Math.max(...q.map(Math.abs)) < 205, `seed ${seed}: ${q.map(Math.round)}`);
  }
  assert.ok(lanes > 100, `${lanes}`);
});

test("a deep block at a railway has gardens and no second street where one runs already", () => {
  const strip = (z) => layOut(complete(plain({ size: 450, zoneAt: () => "old", height: () => 6, rail: [[-225, z], [225, z]], streets: [{ kind: "minor", p: [[-225, 0], [225, 0]] }] })));
  /** Metres of lanes that run along the railway between two distances from the street. */
  const along = ({ streets }, from, to) => streets.filter(({ lane }) => lane).reduce((sum, { p }) => sum + p.reduce((l, b, i) =>
    l + (i && [p[i - 1], b].every(([, z]) => z > from && z < to) && Math.abs(b[1] - p[i - 1][1]) < 1 ? gap(p[i - 1], b) : 0), 0), 0);
  const deep = strip(120);
  assert.ok(deep.areas.filter(({ kind }) => kind === "farmland").length > 6 && along(deep, 95, 99) > 300, `${along(deep, 95, 99)} m with gardens beside them`);
  // Between a railway and a street 31 m from it the houses stand at that street.
  assert.equal(along(strip(31), 2, 29), 0, "a street of its own");
});
