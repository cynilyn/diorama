// More houses on the ground that the lots of a quarter have left.
import assert from "node:assert/strict";
import test from "node:test";
import { boxOf, inside, rectangle, toLine } from "#maker/geometry.mjs";
import { infill } from "#maker/infill.mjs";
import { createTaken, streetThing } from "#maker/taken.mjs";
import { ZONES } from "#maker/town.mjs";

const ring = rectangle(0, 0, 80, 50),
  road = (p, more) => ({ kind: "minor", w: 6, p, ...more }),
  around = [road([[-40, -25], [40, -25]]), road([[-40, 25], [40, 25]])],
  withStreets = (roads) => { const taken = createTaken(); taken.add(...roads.map(streetThing)); return taken; },
  fill = (more = {}) => infill([{ ring, spec: ZONES.old, zone: "old" }], { roads: around, solid: [], greens: [], taken: withStreets(more.roads ?? around), half: 150, height: () => 5, seed: 1, ...more }).map(({ room }) => room);
const apart = (p, q) => Math.min(...p.map((a) => toLine(q, a, true).d), ...q.map((a) => toLine(p, a, true).d));

test("houses fill what is left, clear of each other and of the streets", () => {
  const rooms = fill();
  assert.ok(rooms.length >= 5, `${rooms.length} houses`);
  rooms.forEach(({ p, wide, deep }, i) => {
    assert.ok(wide * deep >= 40 && wide <= 11 && deep <= 10);
    assert.ok(p.every((q) => inside(ring, q)));
    for (const { p: line } of around) assert.ok(p.every((q) => toLine(line, q).d > 3));
    for (const { p: other } of rooms.slice(i + 1)) assert.ok(apart(p, other) > 1.6, `${boxOf(p)} beside ${boxOf(other)}`);
  });
});

test("none stands on a garden, beside a wall, on a steep place or far from every street", () => {
  const house = rectangle(-10, 0, 20, 12),
    garden = rectangle(20, 10, 14, 10);
  for (const { p } of fill({ solid: [house], greens: [garden] })) assert.ok(apart(p, house) > 1.6 && apart(p, garden) > 0.8 && !p.some((q) => inside(garden, q)));
  assert.equal(fill({ height: ([x, z]) => 0.6 * (x + z) + 100 }).length, 0);
  assert.equal(fill({ roads: [road([[-40, -60], [40, -60]])] }).length, 0);
  assert.equal(fill({ roads: around.map((o) => ({ ...o, kind: "path" })) }).length, 0, "nobody drives there");
});
