// The record of the ground that is taken: what the rules lay keeps off all that a plan puts anywhere.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf } from "#maker/faults.mjs";
import { along, inside, lengthOf, meet, randomizer, rectangle, toLine } from "#maker/geometry.mjs";
import { divide } from "#maker/streets.mjs";
import { createTaken, forecourtsOf, thingsOf } from "#maker/taken.mjs";
import { complete, layOut } from "#maker/town.mjs";
import { besideWater, streamOf } from "#maker/water.mjs";
import { plain } from "./examples.mjs";

const house = (x, z) => ({ p: rectangle(x, z, 10, 10), h: 7, type: 0 });
const faults = (plan) => faultsOf(complete(plan), layOut(plan));

test("houses and lanes keep off whatever a plan puts among them", () => {
  let [houses, lanes, near] = [0, 0, 0];
  for (let n = 1; n <= 12; n++) {
    const rand = randomizer(n * 104729),
      pick = (list) => list[Math.floor(rand() * list.length)],
      // In one quarter each, so that they do not meet each other or a street of the plan.
      place = ([i, j]) => [i * (52 + 46 * rand()), j * (52 + 46 * rand())],
      things = [
        (q) => ({ playgrounds: [q] }), (q) => ({ fuel: [q] }), (q) => ({ parking: [rectangle(...q, 34, 20, 90 * rand())] }),
        (q) => ({ pitches: [[...q, "tennis", 30, 16, 90 * rand()]] }), (q) => ({ tall: [[pick(["silo", "chimney", "watertower"]), ...q, 0, 20]] }),
        (q) => ({ sites: [{ keep: rectangle(...q, 44, 34, 90 * rand()), buildings: [] }] }), (q) => ({ rows: [[q, [q[0] + 24, q[1] + 6]]] }),
      ];
    const parts = {};
    for (const quarter of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (const [key, list] of Object.entries(pick(things)(place(quarter)))) parts[key] = [...(parts[key] ?? []), ...list];
    const plan = plain({ seed: n, zoneAt: () => ["old", "villa", "hill", "centre"][n % 4], ...parts }),
      laid = layOut(plan);
    assert.deepEqual(faultsOf(complete(plan), laid), [], JSON.stringify(parts));
    houses += laid.buildings.length;
    lanes += laid.streets.filter(({ lane }) => lane).length;
    // They leave the room as well that the engine needs around it.
    for (const { ring, room = ring } of thingsOf(complete(plan), laid.streets.filter(({ lane }) => !lane)).filter((thing) => thing.ring))
      for (const { p } of laid.buildings) {
        for (const q of p) assert.ok(!inside(room, q) || toLine(room, q, true).d < 0.5, `${n}: a house at ${q}`);
        if (ring.length && plan.fuel?.length) for (const q of p) assert.ok(Math.hypot(q[0] - plan.fuel[0][0], q[1] - plan.fuel[0][1]) > 17, `${n}: a house at the pumps`);
        near += p.some((q) => toLine(room, q, true).d < 8);
      }
  }
  assert.ok(houses > 900 && lanes > 90 && near > 100, `${houses} houses, ${lanes} lanes, ${near} beside such a place`);
});

test("each step is held against all that was laid before it", () => {
  const told = (more, text) => assert.match(faults(plain(more)).join("\n"), text);
  const yard = rectangle(60, 60, 40, 30);
  told({ parking: [yard], playgrounds: [[60, 60]] }, /The playground at \[60, 60\] lies on a car park/);
  told({ parking: [yard], pitches: [[60, 60, "tennis", 24, 11, 0]] }, /The car park at \[40, 45\] lies on a pitch \(tennis\)/);
  told({ pitches: [[60, 60, "tennis", 24, 11, 0]], playgrounds: [[60, 60]] }, /The playground at \[60, 60\] lies on a pitch \(tennis\)/);
  told({ parking: [yard], fuel: [[60, 60]] }, /The petrol station at \[60, 60\] lies on a car park/);
  told({ parking: [yard], rows: [[[20, 60], [100, 60]]] }, /The row of trees at \[20, 60\] lies on a car park/);
  told({ parking: [yard], streams: [{ kind: "stream", p: [[60, -150], [60, 150]] }] }, /The car park at \[40, 45\] lies in a stream/);
  told({ tall: [["silo", 60, 0, 0, 20]] }, /A street \(secondary\) runs across the silo at \[60, 0\]/);
  told({ sites: [{ keep: yard, buildings: [house(60, 60)] }], playgrounds: [[60, 60]] }, /The building at \[55, 55\] stands on a playground/);
  // A petrol station and a silo take the building of a site as theirs, and a street in a car park is an aisle.
  for (const more of [{ sites: [{ keep: yard, buildings: [house(60, 60)] }], fuel: [[60, 60]] }, { sites: [{ keep: yard, buildings: [house(60, 60)] }], tall: [["silo", 60, 60, 0, 20]] }, { parking: [rectangle(60, 0, 40, 40)] }])
    assert.deepEqual(faults(plain(more)), []);
  // Those that share an edge do not lie on each other, and a school yard may hold a playground.
  for (const more of [
    { parking: [rectangle(60, 70, 20, 30), rectangle(80, 70, 20, 30)] }, { parking: [rectangle(60, 70, 20, 30)], pitches: [[82, 70, "tennis", 24, 11, 0]] },
    { parking: [rectangle(70, 70, 40, 30)], rows: [[[50, 55], [90, 55]]] }, { pitches: [[70, 70, "", 60, 40, 0]], playgrounds: [[60, 70]] }, { parking: [yard], tall: [["mast", 60, 60, 0, 30]] }, { rows: [[[40, -60], [40, 60]]] },
  ])
    assert.deepEqual(faults(plain(more)), [], JSON.stringify(more));
  told({ parking: [rectangle(60, 70, 20, 30), rectangle(79, 70, 20, 30)] }, /The car park at \[69, 55\] lies on a car park/);
  told({ rail: [[-150, 80], [150, 80]], rows: [[[40, 30], [40, 130]]] }, /The row of trees at \[40, 30\] lies on the railway/);
  // What the rules have laid is asked for more than what a plan tells itself.
  const plan = complete(plain({ sites: [{ keep: yard, buildings: [] }] })),
    laid = layOut(plan);
  const withHouse = (more) => faultsOf(plan, { ...laid, buildings: [{ ...house(60, 60), ...more }] });
  assert.match(withHouse({}).join(), /stands on the `keep` of a site/);
  assert.deepEqual(withHouse({ site: 0 }), []);
  assert.match(faultsOf(plan, { ...laid, streets: [...laid.streets, { kind: "minor", lane: true, w: 6, p: [[60, 0], [60, 150]] }] }).join(), /A lane that the rules made \(minor\) runs across the `keep` of a site/);
});

test("the record finds a thing from any place beside it, also a long line", () => {
  const taken = createTaken(),
    line = { kind: "row", p: Array.from({ length: 36 }, (_, i) => [40 * i - 700, 40 * i - 690]), w: 0 },
    ring = { kind: "parking", ring: rectangle(300, -300, 120, 120) };
  taken.add(line, ring);
  assert.deepEqual(taken.near([0, 0, 10, 10], 5), [line]);
  assert.deepEqual(taken.near([300, 300, -300, -300]), [ring], "from its middle");
  assert.deepEqual(taken.near([-300, -300, 300, 300], 5), []);
  assert.deepEqual(taken.near([-900, 900, -900, 900]), [line, ring], "in the order in which they were laid, each once");
});

test("a lane that stops short of the next street does not end on the bank of a drain", () => {
  // The drain runs through a block, as one does that the net of streets does not close.
  const drain = { p: [[8, -60], [12, 60]], bank: 6, stop: 13 };
  let [across, short] = [0, 0];
  for (let seed = 1; seed <= 400; seed++) {
    const lanes = [];
    divide(rectangle(0, 0, 50, 90), { size: 1500, blind: 1 }, { rand: randomizer(seed), lanes, walls: [drain] });
    for (const { p } of lanes) {
      across += meet(p[0], p.at(-1), ...drain.p) ? 1 : 0;
      short += Math.min(...[p[0], p.at(-1)].map((q) => 25 - Math.abs(q[0]))) < 1 && lengthOf(p) < 45;
      for (const q of [p[0], p.at(-1)]) assert.ok(toLine(drain.p, q).d >= drain.bank, `${seed}: ${JSON.stringify(p)}`);
    }
  }
  assert.ok(across > 100 && short > 100, `${across} across, ${short} short ones`);
});

test("a line beside the water is told apart from one that crosses it", () => {
  const stream = streamOf({ kind: "stream", p: [[-150, 0], [150, 0]] });
  assert.ok(besideWater([[0, -60], [0, 60]], stream).length < 3 * stream.reach);
  assert.ok(besideWater([[-60, 5], [60, 5]], stream).length > 4 * stream.reach);
  assert.equal(besideWater([[-60, 30], [60, 30]], stream).length, 0);
  // Towns in which a lane followed the water before the rules asked for this.
  for (const [seed, kind, p] of [[244, "stream", [[-150, 11], [-59, -94], [150, -18]]], [196, "drain", [[-150, -22], [53, -97], [150, 3]]], [317, "stream", [[-150, 117], [-53, 6], [150, 53]]]]) {
    const { streets } = layOut(plain({ seed, height: () => 8, zoneAt: () => "old", streams: [{ kind, p }], streets: [{ kind: "secondary", lanes: 2, w: 12, p: [[0, -150], [0, 150]] }] })),
      water = streamOf({ kind, p }),
      lanes = streets.filter(({ lane }) => lane);
    assert.ok(lanes.length > 5);
    for (const { p: line } of lanes) assert.ok(besideWater(line, water).length <= 4 * water.reach, `${seed}`);
  }
});

test("the ground between a named building and its street stays open", () => {
  // Shops stand all around a block of the centre, and the `keep` in its middle ends before them.
  const site = (kind) => ({ keep: rectangle(75, 72, 44, 30), buildings: [{ p: rectangle(75, 70, 36, 20), h: 30, type: 2 }], known: ["새봄병원", kind] }),
    make = (kind) => plain({ size: 400, zoneAt: () => "centre", streets: [...plain().streets, { kind: "tertiary", p: [[140, -200], [140, 200]] }, { kind: "tertiary", p: [[-200, 128], [200, 128]] }], sites: [site(kind)] }),
    open = (plan) => {
      const { buildings, streets } = layOut(plan),
        homes = buildings.filter(({ site: own }) => own === undefined);
      assert.ok(homes.length > 30, `${homes.length}`);
      return forecourtsOf(complete(plan), streets.filter(({ lane }) => !lane)).map(({ ring }) => ({ ring, met: homes.filter(({ p }) => p.some((q) => inside(ring, q)) || ring.some((q) => inside(p, q))).length }));
    };
  const [court, ...more] = open(make("hospital"));
  assert.ok(court && !more.length);
  assert.equal(court.met, 0);
  const wide = Math.max(...court.ring.map((q, i) => Math.hypot(q[0] - court.ring[(i + 1) % 4][0], q[1] - court.ring[(i + 1) % 4][1])));
  assert.ok(wide > 15, `${wide}`);
  const beside = make("hospital"),
    bath = rectangle(62.5, 104, 10, 12); // another place in the way of one side of it
  beside.sites.push({ keep: bath, buildings: [] });
  const [slim] = open(beside);
  assert.ok(slim && !bath.some((q) => inside(slim.ring, q)) && !slim.ring.some((q) => inside(bath, q)), "it gives way to what the plan puts there");
  assert.deepEqual(open(make("school")), [], "a school looks at its yard");
  const near = make("hospital");
  near.sites[0].keep = rectangle(75, 90, 44, 66);
  assert.deepEqual(open(near), [], "nothing is added where the plan leaves it free");
});
