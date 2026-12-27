// Ground between houses that nobody uses becomes a park, but for what a plan leaves free on purpose.
import assert from "node:assert/strict";
import test from "node:test";
import { pocketOf } from "#engine/pocket-parks.js";
import { areaOf, inside, rectangle, toLine } from "#maker/geometry.mjs";
import { idleGround } from "#maker/idle.mjs";
import { greensOf } from "#maker/settle.mjs";
import { complete, layOut } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

const quarter = [{ ring: rectangle(0, 0, 200, 120) }],
  lines = [[[-100, -60], [100, -60]], [[-100, 60], [100, 60]]].map((p) => ({ p, reach: 5 })),
  walls = [-90, -70, -50, -30, -10, 10, 30, 50, 70, 90].flatMap((x) => [-48, 48].map((z) => rectangle(x, z, 14, 12)));

test("the yard behind the houses becomes one green with a walk around it", () => {
  const greens = idleGround(quarter, { solid: walls, lines, half: 150 });
  assert.equal(greens.length, 1);
  const [{ ring }] = greens;
  assert.ok(areaOf(ring) > 9000 && areaOf(ring) < 200 * 84, `${areaOf(ring)}`);
  for (const q of ring) for (const wall of walls) assert.ok(!inside(wall, q) && toLine(wall, q, true).d > 1.5);
});

test("a yard of ordinary size stays a yard, and houses in the middle divide a green", () => {
  const close = [-90, -70, -50, -30, -10, 10, 30, 50, 70, 90].flatMap((x) => [-36, -12, 12, 36].map((z) => rectangle(x, z, 12, 12)));
  assert.deepEqual(idleGround(quarter, { solid: [...walls, ...close], lines, half: 150 }), []);
  const row = [-30, -15, 0, 15, 30].map((z) => rectangle(0, z, 12, 12));
  assert.equal(idleGround(quarter, { solid: [...walls, ...row], lines, half: 150 }).length, 2);
});

test("a house in the midst of a green stands in a hole of it", () => {
  const house = rectangle(0, 0, 20, 14),
    [{ ring, holes }, ...more] = idleGround(quarter, { solid: [...walls, house], lines, half: 150 });
  assert.equal(more.length, 0);
  assert.equal(holes.length, 1);
  for (const q of house) assert.ok(inside(ring, q) && inside(holes[0], q) && toLine(holes[0], q, true).d > 1.5);
});

test("a green keeps a walk to the corners of houses that stand askew", () => {
  const { areas, buildings } = layOut(complete(plain({ zoneAt: () => "old", rail: [[-150, 40], [150, 60]] }))),
    greens = areas.filter(({ idle }) => idle);
  assert.ok(greens.length);
  for (const { ring } of greens) for (const { p } of buildings) for (const q of p) assert.ok(toLine(ring, q, true).d > 1.2, `${toLine(ring, q, true).d}`);
});

test("a green goes up to the edge of the town and not beyond it", () => {
  const [{ ring }] = idleGround(quarter, { solid: walls, lines, half: 100 }),
    far = Math.max(...ring.flat().map(Math.abs));
  assert.equal(far, 100);
});

const streets = [[-110, "secondary"], [110, "minor"]].flatMap(([n, kind]) => [{ kind, p: [[-150, n], [150, n]] }, { kind, p: [[n, -150], [n, 150]] }]),
  idleOf = (site) => layOut(complete(plain({ streets, sites: [{ keep: rectangle(0, 0, 150, 150), ...site }] }))).areas.filter(({ idle }) => idle);

test("far too much ground around a hall becomes a park, and a place without a building stays free", () => {
  const hall = { buildings: [{ p: rectangle(0, 0, 30, 14), h: 9, type: 2 }] };
  assert.ok(idleOf({ ...hall, known: ["면사무소", "civic"] }).reduce((sum, { ring }) => sum + areaOf(ring), 0) > 8000);
  assert.deepEqual(idleOf({ ...hall, known: ["오일장", "market"] }).filter(({ ring }) => ring.some((q) => q.every((n) => Math.abs(n) < 74))), [], "stalls are put up there");
  assert.deepEqual(idleOf({ buildings: [] }).filter(({ ring }) => ring.some((q) => q.every((n) => Math.abs(n) < 74))), []);
});

test("the green of a court is no pocket park, which would have a shelter and a lamp", () => {
  const plan = complete(plain({ streets: [{ kind: "secondary", w: 10, p: [[-150, 0], [150, 0]] }], pitches: [[0, -25, "gateball", 20, 15, 0]] })),
    [{ ring }] = greensOf(plan),
    units = (p) => p.map((q) => q.map((n) => n / 150)),
    roads = [{ kind: "secondary", p: units([[-150, 0], [150, 0]]) }];
  assert.equal(pocketOf({ kind: "park", rings: [units(ring)] }, roads), null);
  assert.ok(pocketOf({ kind: "park", rings: [units(rectangle(0, -20, 20, 14))] }, roads));
});

test("the ground between a driving range and the edge of the town is a lawn, and no house stands on it", () => {
  const range = rectangle(105, -60, 60, 90),
    { areas, buildings } = layOut(complete(plain({ zoneAt: () => "old", ranges: [range] }))),
    lawns = areas.filter(({ kind }) => kind === "grass"),
    on = (q) => lawns.some(({ ring, holes = [] }) => inside(ring, q) && !holes.some((hole) => inside(hole, q)));
  assert.ok([-90, -60, -30].every((z) => on([142, z])), JSON.stringify(lawns.map(({ ring }) => ring.map((q) => q.map(Math.round)))));
  assert.ok(buildings.length > 20 && buildings.every(({ p }) => !p.some(on)));
  assert.ok(!layOut(complete(plain({ zoneAt: () => "old" }))).areas.some(({ kind }) => kind === "grass"));
});
