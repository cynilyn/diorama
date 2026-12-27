// What the maker puts right by itself in a rough plan, and the streets that it sends back.
import assert from "node:assert/strict";
import test from "node:test";
import { bendingOf, faultsOf } from "#maker/faults.mjs";
import { between, inside, rectangle } from "#maker/geometry.mjs";
import { greensOf } from "#maker/settle.mjs";
import { complete, layOut } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

const slope = Math.tan((12 * Math.PI) / 180),
  street = { kind: "secondary", w: 10, p: [[-150, -150 * slope], [150, 150 * slope]], straight: true };
const wayOf = ([a, b]) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
const hall = (z, more = {}) => ({ known: ["면사무소", "civic"], keep: rectangle(0, z, 44, 30), buildings: [{ p: rectangle(0, z, 30, 14), h: 9, type: 2 }], ...more });

test("a hall is turned until it stands along its street", () => {
  const plan = complete(plain({ streets: [street], sites: [hall(-35)] }));
  assert.ok(Math.abs(wayOf(plan.sites[0].buildings[0].p) - 12) < 0.01);
  assert.ok(plan.sites[0].buildings[0].p.every((q) => inside(plan.sites[0].keep, q)));
  assert.ok(between(street.p, plan.sites[0].keep) >= 8.5 - 0.02);
  // Once is enough: a complete plan stays as it is.
  const again = complete(plan);
  again.sites[0].keep.forEach((q, i) => q.forEach((n, k) => assert.ok(Math.abs(n - plan.sites[0].keep[i][k]) < 1e-6)));
});

test("what has a yard of its own, or no room, or stands far off stays as it was drawn", () => {
  const same = (site, more = {}) => assert.deepEqual(complete(plain({ streets: [street], sites: [site], ...more })).sites[0].buildings[0].p, site.buildings[0].p);
  same(hall(-35, { known: ["고택", "hanok"] }));
  same(hall(-90));
  same(hall(-35), { parking: [rectangle(16, -35, 8, 20)] });
});

test("a court between houses gets a green that ends at the pavement and at its neighbours", () => {
  const level = { ...street, p: [[-150, 0], [150, 0]] },
    pitches = [[0, -25, "gateball", 20, 15, 0], [24, -25, "tennis", 18, 15, 0], [-60, 40, "", 40, 30, 0]],
    plan = complete(plain({ streets: [level], pitches })),
    greens = greensOf(plan);
  assert.deepEqual(greens.map(({ n }) => n), [0, 1]);
  const [first] = greens,
    zs = first.ring.map(([, z]) => z);
  assert.ok(Math.max(...zs) > -9.1 && Math.max(...zs) <= -8.5, `up to the pavement, ${Math.max(...zs)}`);
  assert.ok(Math.abs(Math.min(...zs) - -37.5) < 0.01, "5 m behind it");
  assert.ok(Math.max(...first.ring.map(([x]) => x)) <= 14.01, "not onto the next court");
  const town = layOut(plan);
  assert.ok(town.areas.some(({ kind, ring }) => kind === "park" && ring === first.ring) || town.areas.filter(({ kind }) => kind === "park").length >= 2);
  for (const { p } of town.buildings) assert.ok(!p.some((q) => greens.some(({ ring }) => inside(ring, q))), "no house on it");
});

test("a village within a ring is sent back, unless that is what was asked for", () => {
  const ring = Array.from({ length: 13 }, (_, i) => [90 * Math.cos((i * Math.PI) / 6), 90 * Math.sin((i * Math.PI) / 6)]),
    cross = [{ kind: "secondary", p: [[-150, 0], [150, 0]] }, { kind: "minor", p: [[0, -150], [0, 150]] }],
    round = { streets: [...cross, { kind: "minor", p: ring.slice(0, 7) }, { kind: "minor", p: ring.slice(6) }], zoneAt: ([x, z]) => (Math.hypot(x, z) < 90 ? "village" : "farm") },
    told = (plan) => faultsOf(complete(plan), layOut(plan)).filter((text) => text.includes("bend along"));
  assert.equal(told(plain(round)).length, 1);
  assert.equal(told(plain({ ...round, bends: true })).length, 0);
  const square = { ...round, streets: [...cross, { kind: "minor", straight: true, p: [[-90, -150], [-90, 150]] }, { kind: "minor", straight: true, p: [[90, -150], [90, 150]] }] };
  assert.equal(told(plain(square)).length, 0);
  assert.equal(bendingOf(complete(plain(square)), layOut(plain(square)).areas), 0);
});

test("a hall is not turned out of the town, nor onto a petrol station on its ground, nor away from a second one that stands right", () => {
  const steep = { kind: "minor", straight: true, p: [[80, -150], [120, 150]] },
    near = { keep: rectangle(128, -60, 42, 70), buildings: [{ p: rectangle(128, -60, 16, 40), h: 9, type: 2 }] },
    { sites: [turned] } = complete(plain({ streets: [...plain().streets, steep], sites: [near] }));
  assert.ok(turned.keep.every((q) => q.every((n) => Math.abs(n) <= 150)));
  const wide = { keep: rectangle(0, -60, 110, 70), buildings: [{ p: rectangle(25, -60, 50, 12), h: 9, type: 2 }] },
    same = (more) => assert.deepEqual(complete(plain({ streets: [street], ...more })).sites[0].buildings, more.sites[0].buildings);
  same({ sites: [wide], fuel: [[-30, -60]] });
  same({ sites: [{ ...wide, buildings: [...wide.buildings, { p: rectangle(-30, -60, 30, 12, 12), h: 9, type: 2 }] }] });
});

test("a street that ends a little before the next one is led on to it, and one far from any is a blind street", () => {
  const { streets } = plain(),
    ended = (p, more = {}, kind = {}) => complete(plain({ streets: [...streets, { kind: "minor", ...kind, p }], ...more })).streets.at(-1),
    far = ({ p }) => p.at(-1);
  assert.ok(Math.abs(far(ended([[90, 80], [22, 80]]))[0]) < 1.1, "on to the street at x = 0");
  assert.ok(far(ended([[60, 0], [60, 128]]))[1] > 148, "to the edge of the town");
  assert.deepEqual([far(ended([[60, 0], [60, 70]])), ended([[60, 0], [60, 70]]).blind], [[60, 70], true]);
  // A main street leads somewhere, so that it is led on further, but for one that is told to be blind.
  const main = { kind: "tertiary" };
  assert.ok(far(ended([[60, 0], [60, 75]], {}, main))[1] > 148, "to the edge, 75 m on");
  assert.deepEqual(far(ended([[60, 0], [60, 65]], {}, main)), [60, 65]);
  assert.deepEqual(far(ended([[60, 0], [60, 75]], {}, { ...main, blind: true })), [60, 75]);
  // Not through what stands in between.
  assert.deepEqual(far(ended([[90, 80], [22, 80]], { sites: [{ keep: rectangle(12, 80, 12, 30), buildings: [] }] })), [22, 80]);
  assert.deepEqual(far(ended([[90, 80], [22, 80]], { areas: [{ kind: "park", ring: rectangle(12, 80, 12, 30) }] })), [22, 80]);
  assert.deepEqual(far(ended([[90, 80], [22, 80]], { fences: [[[12, 0], [12, 150]]] })), [22, 80]);
  assert.deepEqual(far(ended([[90, 80], [22, 80]], { height: ([x]) => 5 + Math.max(0, Math.min(6, 18 - x)) })), [22, 80], "not up a bank");
  assert.deepEqual(faultsOf(complete(plain({ streets: [...streets, { kind: "minor", p: [[60, 0], [60, 70]] }] })), layOut(plain({ streets: [...streets, { kind: "minor", p: [[60, 0], [60, 70]] }] }))), []);
});

test("a main street that ends in the open goes on to the edge of the town", () => {
  const ended = (zone, more = {}) => complete(plain({ zoneAt: ([, z]) => (z > 20 ? zone : "villa"), streets: [{ kind: "tertiary", p: [[-150, 0], [150, 0]] }, { kind: "tertiary", p: [[60, 0], [60, 40]], ...more }] })).streets[1].p.at(-1)[1];
  assert.ok(ended("farm") > 148 && ended("wood") > 148);
  assert.equal(ended("villa"), 40);
  // Not all through a village that lies beyond the fields.
  const into = complete(plain({ size: 500, zoneAt: ([, z]) => (z > 20 && z < 100 ? "farm" : "villa"), streets: [{ kind: "tertiary", p: [[-250, 0], [250, 0]] }, { kind: "tertiary", p: [[60, 0], [60, 40]] }] })).streets[1];
  assert.deepEqual([into.p.at(-1)[1], into.blind], [40, true]);
  // Two of them that meet out there: the second ends on the first.
  const both = complete(plain({ size: 500, zoneAt: ([, z]) => (z > 20 ? "farm" : "villa"), streets: [{ kind: "tertiary", p: [[-250, 0], [250, 0]] }, { kind: "tertiary", p: [[60, 0], [60, 40]] }, { kind: "tertiary", p: [[120, 0], [100, 40]] }] })).streets;
  assert.ok(both[1].p.at(-1)[1] > 248 && Math.abs(both[2].p.at(-1)[0] - 60) < 1.5, JSON.stringify(both[2].p));
  assert.equal(ended("farm", { kind: "minor" }), 40);
  assert.equal(ended("farm", { blind: true }), 40);
});

test("a main street is not led over a fairway, a pylon or a station of a cable car", () => {
  const { streets } = plain(),
    ended = (more) => complete(plain({ streets: [...streets, { kind: "tertiary", p: [[60, 0], [60, 75]] }], ...more })).streets.at(-1).p.at(-1)[1];
  assert.ok(ended({}) > 148);
  for (const more of [{ holes: [[[-40, 115], [120, 115]]] }, { powerLines: [{ p: [[-140, 110], [65, 112], [145, 110]] }] }, { cableCars: [{ p: [[60, 115], [-40, 115], [-120, 115]] }] }])
    assert.equal(ended(more), 75, JSON.stringify(more));
});

test("a station is called by a word, whatever a plan tells", () => {
  assert.deepEqual(complete(plain({ subways: [{ name: 7, x: 60, z: 30 }, { name: " 강남 ", x: -60, z: 30 }, { x: 0, z: 90 }] })).subways.map(({ name }) => name), ["7", "강남", "역"]);
});

test("a street is led through a wood to the edge of the town, but not into a park", () => {
  const ending = (kind) => complete(plain({ streets: [{ kind: "minor", p: [[-150, 0], [150, 0]] }, { kind: "minor", p: [[40, 0], [40, 135]] }], areas: [{ kind, ring: [[-20, 100], [148, 100], [148, 148], [-20, 148]] }] })).streets[1].p.at(-1)[1];
  assert.ok(ending("wood") > 145);
  assert.equal(ending("park"), 135);
});
