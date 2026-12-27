// Ways into car parks and estates, their barriers, and the crossings beside them.
import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { WALK } from "#maker/crossings.mjs";
import { faultsOf } from "#maker/faults.mjs";
import { along, between, gap, inside, lengthOf, middleOf, rectangle, toLine } from "#maker/geometry.mjs";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { clearAt, isInner } from "#maker/ways-in.mjs";
import { lightsOf, settleStops } from "#maker/stops.mjs";
import { boxOf, inside as within } from "#engine/block-paving.js";
import { planEstates, RAMP } from "#engine/estate-grounds.js";
import { drawParkGate } from "#engine/park-gates.js";
import { example, names, plain } from "./examples.mjs";
import { shared } from "./overlap.mjs";

const UNIT = 150;
const main = { kind: "tertiary", lanes: 2, w: 9 },
  town = (more) => complete(plain({ size: 600, zoneAt: () => "farm", streets: [{ ...main, p: [[-300, 0], [300, 0]] }], ...more })),
  // These estates have a few homes on much ground, which is no matter here.
  faults = (plan) => faultsOf(plan, layOut(plan)).filter((text) => !text.includes("mostly lawn")).join("\n");
const plans = await Promise.all(names.map(async (name) => [name, complete((await import(pathToFileURL(`${example(name)}plan.mjs`).href)).plan)]));

test("every car park of the examples has a way in from a street, clear of junctions, crossings, stops and homes", () => {
  let count = 0;
  for (const [name, plan] of plans) {
    const laid = layOut(plan),
      { signals } = lightsOf(plan),
      stops = settleStops(plan, laid.streets, signals);
    assert.equal(laid.ways.length, plan.parking.length);
    for (const { ring, mouth, drives, gate } of laid.ways) {
      const at = `${name}: ${middleOf(ring).map(Math.round)}`;
      // One that a lane of the plan leads into needs no drive.
      if (drives && !drives.length && mouth && gate && plan.streets.some(({ kind, p }) => kind === "service" && inside(ring, p.at(-1)))) continue;
      count++;
      assert.ok(mouth && gate && drives.length, at);
      assert.ok(toLine(mouth.street.p, mouth.at).d < 0.2 && inside(ring, drives[0].p.at(-1)), at);
      assert.ok(signals.every((q) => gap(q, mouth.at) > 25) && laid.crossings.every((q) => gap(q, mouth.at) > 10) && stops.every((q) => gap(q, mouth.at) > 13), at);
      for (const { p } of laid.buildings) assert.ok(drives.every((drive) => between(drive.p, p) > drive.w / 2), at);
      // One car waits before the barrier without standing on the pavement.
      assert.ok(gap(mouth.at, gate.at) > mouth.street.w / 2 + 7 && inside(ring, gate.at), at);
      assert.ok(laid.streets.some((street) => street.drive && toLine(street.p, mouth.at).d < 0.2), at);
    }
    assert.equal(filesOf(plan, laid).grounds.gates.length, plan.parking.length);
  }
  assert.ok(count >= 5, `${count}`); // so that some were looked at
});

test("a way in goes along an aisle, or through the front row, and a large car park has a booth", () => {
  for (const [ring, booth] of [[rectangle(150, -30, 34, 40), true], [rectangle(150, -26, 60, 11), false], [rectangle(150, -26, 24, 16), false]]) {
    const { ways: [way] } = layOut(town({ parking: [ring] }));
    assert.equal(way.gate.booth, booth);
    assert.ok(way.gate.u[1] < -0.99, "it leads away from the street");
    const last = way.drives.at(-1).p;
    assert.ok(last.every((q) => inside(ring, q)) || inside(ring, last.at(-1)));
  }
});

/** All that a car drives on within a car park, a point for every metre. */
const drivenIn = ({ drives, gate }) => drives.flatMap(({ p }) => Array.from({ length: Math.ceil(lengthOf(p)) + 1 }, (_, i) => along(p, i))).filter((q) => (q[0] - gate.at[0]) * gate.u[0] + (q[1] - gate.at[1]) * gate.u[1] > 0);

test("in a car park of any shape the aisle stays inside, and off what stands beside it or on it", () => {
  const shop = rectangle(168, -23, 30, 20),
    mast = [141.4, -35];
  for (const [name, ring, more = {}] of [
    ["a triangle", [[120, -8], [200, -8], [160, -70]]], ["with a slanted side", [[120, -8], [170, -8], [185, -48], [120, -48]]],
    ["around a shop", [[100, -8], [140, -8], [140, -40], [190, -40], [190, -58], [100, -58]], { sites: [{ keep: rectangle(168, -23, 44, 28), buildings: [{ p: shop, h: 8, type: 2 }] }] }],
    ["with a mast", rectangle(150, -30, 34, 40), { tall: [["mast", ...mast, 1, 20]] }],
  ]) {
    const plan = town({ parking: [ring], ...more }),
      laid = layOut(plan),
      [way] = laid.ways;
    assert.equal(faultsOf(plan, laid).join("\n"), "", name);
    const driven = drivenIn(way);
    assert.ok(driven.length > 20, name);
    for (const q of driven) assert.ok(inside(ring, q), `${name}: ${q}`);
    if (more.sites) for (const { p, w } of way.drives) assert.ok(between(p, shop) > w / 2 + 0.9, name);
    if (more.tall) for (const { p } of way.drives) assert.ok(toLine(p, mast).d > 3.5, name);
  }
  // One without room for a straight aisle is told of, and no street is blamed that nobody drew.
  const told = faults(town({ parking: [[[120, -8], [128, -8], [160, -40], [128, -14], [120, -14]]] }));
  assert.match(told, /^The car park at .* has no way in\. .* room behind it for a straight aisle within its outline/);
  assert.ok(!told.includes("\n"), told);
});

test("in a narrow car park the aisle runs along it, and past most of its bays", () => {
  for (const [wide, deep] of [[60, 11], [60, 16], [60, 18], [22, 11]]) {
    const ring = rectangle(150, -26, wide, deep),
      { ways: [way] } = layOut(town({ parking: [ring] })),
      [a, b] = way.drives.at(-1).p;
    assert.ok(Math.abs(a[0] - b[0]) > 0.7 * wide && Math.abs(a[1] - b[1]) < 0.1, `${wide} x ${deep} m: ${a} to ${b}`);
  }
});

test("a street that ends right behind the kerb of a car park is its way in", () => {
  const ring = rectangle(150, -30, 34, 40);
  for (const end of [-10.5, -12, -12.9, -16]) {
    const plan = town({ parking: [ring], streets: [...town().streets, { kind: "service", w: 5, p: [[150, 0], [150, end]], blind: true }] }),
      { ways: [{ drives, mouth, gate }] } = layOut(plan);
    assert.equal(drives.length, 0, `a second way in beside one that ends at ${end}`);
    assert.ok(Math.abs(mouth.at[0] - 150) < 0.1 && inside(ring, gate.at));
  }
});

test("a `service` street of 6 m or more is a fault", () => {
  const of = (w) => faults(town({ streets: [...town().streets, { kind: "service", w, p: [[150, 0], [150, 90]], blind: true }] }));
  assert.equal(of(5.8), "");
  for (const w of [6, 8]) assert.match(of(w), new RegExp(`^The street \\(service\\) at \\[150, 0\\] is ${w} m wide\\. .* narrower than 6 m`));
});

test("a mouth gives way to a lane, the lights and a stop", () => {
  const ring = rectangle(150, -30, 60, 40),
    [{ mouth: free }] = layOut(town({ parking: [ring] })).ways,
    lane = { kind: "minor", p: [[free.at[0], 0], [free.at[0], 120]], blind: true };
  const [{ mouth }] = layOut(town({ parking: [ring], streets: [...town().streets, lane] })).ways;
  assert.ok(Math.abs(mouth.at[0] - free.at[0]) > 9, `${mouth.at}`);
  const plan = town({ parking: [ring], stops: [[free.at[0], -9]] }),
    laid = layOut(plan),
    [stop] = settleStops(plan, laid.streets, []);
  assert.ok(gap(stop, laid.ways[0].mouth.at) > 13, `${stop} ${laid.ways[0].mouth.at}`);
});

test("a car park that nothing can reach is a fault, and a street of the plan that leads in mends it", () => {
  const far = { parking: [rectangle(150, -80, 40, 34)] },
    streets = town().streets;
  assert.match(faults(town(far)), /The car park at \[150, -80\] has no way in/);
  const led = town({ ...far, streets: [...streets, { kind: "service", w: 5, p: [[150, 0], [150, -90]], blind: true }] });
  assert.equal(faults(led), "");
  const [{ gate, mouth }] = layOut(led).ways;
  assert.ok(mouth && gate.booth && inside(far.parking[0], gate.at));
  // Lights right before it leave no room for a mouth.
  const lights = town({ parking: [rectangle(150, -30, 34, 30)], streets: [...streets, { ...main, p: [[150, 0], [150, 300]] }] });
  assert.match(faults(lights), /The car park at \[150, -30\] has no way in/);
});

test("people find a crossing near a car park, but not before its mouth, nor a second one", () => {
  const plan = town({ parking: [rectangle(150, -30, 34, 40)] }),
    { crossings, ways: [{ mouth }] } = layOut(plan);
  assert.equal(crossings.length, 1);
  const d = gap(crossings[0], mouth.at);
  assert.ok(d >= 11 && d <= WALK, `${d}`);
  assert.equal(layOut(town({ parking: [rectangle(150, -30, 34, 40), rectangle(110, -30, 34, 40)] })).crossings.length, 1);
  // Not over a lane without marks, where people cross anywhere, nor over six lanes without lights.
  for (const street of [{ kind: "minor" }, { kind: "primary", lanes: 6, w: 22 }])
    assert.equal(layOut(town({ streets: [{ ...street, p: [[-300, 0], [300, 0]] }], parking: [rectangle(150, -36, 34, 40)] })).crossings.length, 0);
});

const flats = (x, z) => ({ p: rectangle(x, z, 50, 13), h: 40, type: 1 }),
  estate = (streets, more) => town({
    zoneAt: ([, z]) => (z > 0 ? "estate" : "farm"), sites: [{ keep: rectangle(0, 80, 140, 110), buildings: [flats(0, 50), flats(0, 110)] }],
    streets: [{ ...main, p: [[-300, 0], [300, 0]] }, ...streets], ...more,
  });
const lane = { kind: "service", w: 5.6, straight: true, blind: true, p: [[-60, 0], [-60, 80], [60, 80]] };

test("an estate has a lane that passes its homes, which does not divide it", () => {
  assert.match(faults(estate([])), /The estate around .* has no way in for cars/);
  assert.match(faults(estate([{ ...lane, p: [[-60, 0], [-60, 60]] }])), /The flats at \[0, 110\] are more than/);
  const plan = estate([lane]);
  assert.equal(faults(plan), "");
  assert.ok(isInner(plan.streets[1], plan.zoneAt) && !isInner(plan.streets[0], plan.zoneAt));
  assert.equal(layOut(plan).areas.filter(({ zone }) => zone === "estate").length, 1);
  // A car park in it takes the lane and has no barrier.
  const [{ mouth, gate }] = layOut(estate([lane], { parking: [rectangle(-85, 50, 20, 34)], sites: [{ keep: rectangle(0, 80, 110, 110), buildings: [flats(0, 50), flats(0, 110)] }], streets: [{ ...main, p: [[-300, 0], [300, 0]] }, lane] })).ways;
  assert.ok(!gate && mouth.street.inner, `${gate}`);
});

/** The estates that the engine makes of the block of such a plan, with its lengths in metres. */
function groundOf(ring, streets, homes) {
  const units = (p) => p.map((q) => q.map((n) => n / UNIT)),
    boxed = (item, p) => ({ ...item, box: boxOf(p, 0.2) });
  return planEstates({
    areas: [boxed({ kind: "residential", rings: [units(ring)] }, units(ring))], streams: [],
    roads: streets.map(({ kind, w, p }) => boxed({ kind, w, p: units(p), bridge: false }, units(p))),
    buildings: homes.map((p) => boxed({ p: units(p), h: 40, type: 1 }, units(p))),
  }, [units([[0, 0.9 * ring[2][1]]])[0]], UNIT)[0];
}

test("an estate behind the ground of others is reached through that, and its gate stands at its border", () => {
  const lane = { kind: "service", w: 5.6, blind: true, p: [[-60, 0], [-60, 130], [60, 130]] },
    plan = (more) => estate([lane], { zoneAt: ([, z]) => (z > 60 ? "estate" : "farm"), fences: [[[-300, 60], [300, 60]]], sites: [{ keep: rectangle(0, 130, 100, 70), buildings: [flats(0, 106), flats(0, 152)] }], ...more });
  assert.equal(faults(plan()), "");
  // A lane that comes from no street leads nobody in.
  assert.match(faults(plan({ streets: [{ ...main, p: [[-300, 0], [300, 0]] }, { ...lane, p: [[-60, 70], [-60, 130], [60, 130]] }] })), /The estate around .* has no way in for cars/);
  const { gates, park } = groundOf([[-300, 60], [300, 60], [300, 300], [-300, 300]], [{ ...main, p: [[-300, 0], [300, 0]] }, lane], []);
  assert.equal(gates.length, 1);
  assert.ok(Math.abs(gates[0].z * UNIT - 60.3) < 0.6 && Math.abs(gates[0].x * UNIT + 60) < 0.1 && gates[0].dz > 0.99, JSON.stringify(gates));
  assert.ok(park[0].marks.every((row) => row.every(([[, z]]) => z * UNIT > 60)), "bays on the ground of others");
});

test("the lane of an estate is straight between its corners, whether the plan says so or not", () => {
  const { straight, ...plain } = lane,
    [told, own] = [lane, plain].map((street) => layOut(estate([street])).streets.find(({ inner }) => inner).p);
  assert.ok(straight);
  assert.deepEqual(own, told);
  assert.equal(faults(estate([plain])), "");
  const bays = groundOf([[-150, 0], [150, 0], [150, 160], [-150, 160]], [{ ...main, p: [[-300, 0], [300, 0]] }, { ...lane, p: own }], []).park[0].marks.reduce((sum, row) => sum + 2 * (row.length - 1), 0);
  assert.ok(bays > 40, `${bays} bays`);
});

test("no walk of an estate leads through a home, nor over the way down to the parking", () => {
  const street = { ...main, p: [[-300, 0], [300, 0]] },
    ring = [[-150, 0], [150, 0], [150, 170], [-150, 170]];
  // The way down lies right before a door, which only its middle tells.
  const homes = [[-137.5, 121.5, 33, 13], [-130.5, 56, 13, 38], [-22.5, 36, 13, 46], [45, 158.5, 54, 13], [-84.5, 156.5, 51, 13], [-98.5, 110, 13, 46]].map((n) => rectangle(...n)),
    { ramp, walks } = groundOf(ring, [street, { ...lane, p: [[-60, 0], [-60, 119], [90, 119]] }], homes);
  assert.ok(ramp && walks.length > 1, `${walks.length} walks`);
  for (const walk of walks) for (const other of [ramp.outline, ...homes.map((p) => p.map((q) => q.map((n) => n / UNIT)))]) assert.ok(shared(other, walk) * UNIT ** 2 < 0.01, `${walk[0].map((n) => n * UNIT)}`);
  // A home behind another one, whose door looks at the back of that.
  const rows = [rectangle(20, 97, 50, 7), rectangle(20, 116, 50, 11)],
    behind = groundOf(ring, [street, { ...lane, p: [[-60, 0], [-60, 80], [90, 80]] }], rows);
  assert.ok(behind.walks.length > 0);
  for (const walk of behind.walks) for (const p of rows) assert.ok(shared(p.map((q) => q.map((n) => n / UNIT)), walk) * UNIT ** 2 < 0.01, `${walk[0].map((n) => n * UNIT)}`);
});

test("on the ground of an estate all bays lie at its lane, and no tree, walk or hedge on them", () => {
  const units = (p) => p.map((q) => q.map((n) => n / UNIT)),
    boxed = (item, p) => ({ ...item, box: boxOf(p, 0.2) }),
    ring = units([[-150, 0], [150, 0], [150, 160], [-150, 160]]),
    road = (kind, w, p) => boxed({ kind, w, p: units(p), bridge: false }, units(p)),
    map = {
      areas: [boxed({ kind: "residential", rings: [ring] }, ring)], streams: [],
      roads: [road("tertiary", 9, [[-300, 0], [300, 0]]), road("service", 5.6, lane.p)],
      buildings: [flats(0, 50), flats(0, 110)].map((b) => boxed({ ...b, p: units(b.p) }, units(b.p))),
    };
  const [{ gates, ramp, walks, hedges, trees, park: [park], homes }, ...rest] = planEstates(map, [[0, 0.5]], UNIT);
  assert.equal(rest.length, 0);
  assert.equal(homes.length, 2);
  // The gate stands behind the pavement and looks in.
  assert.equal(gates.length, 1);
  assert.ok(gates[0].z * UNIT > 4.5 + 2.6 + 5 && gates[0].dz > 0.99, JSON.stringify(gates));
  assert.ok(ramp, "a way down to the parking below");
  const bays = park.marks.map((row) => [row[0][0], row.at(-1)[0], row.at(-1)[1], row[0][1]]);
  assert.ok(bays.length > 2 && walks.length >= 4 && trees.length > 20 && hedges.length > 20, `${[bays, walks, trees, hedges].map((o) => o.length)}`);
  for (const row of park.marks) for (const [front] of row) {
    const d = toLine(lane.p, front.map((n) => n * UNIT)).d;
    assert.ok(d < 2.8 + 0.5, `${d} m from the lane`);
  }
  const down = ramp.outline;
  for (const bay of bays) {
    for (const [x, z] of trees) assert.ok(!within([bay], [x, z]), `a tree at ${x}, ${z}`);
    for (const other of [...walks, down, ...homes.map(({ p }) => p), ...hedges.map(([a, b]) => [a, b, b])]) assert.ok(shared(other, bay) * UNIT ** 2 < 0.01);
  }
  assert.ok(Math.abs(gap(down[1], down[2]) * UNIT - RAMP.before - RAMP.long + 0.6) < 0.01);
});

test("the barrier of the way in is up, on the side where cars come in, and nothing else stands in it", () => {
  for (const booth of [true, false]) {
    const boxes = [],
      bars = [];
    drawParkGate({ box: (u, v, w) => boxes.push([u - w / 2, u + w / 2]), bar: (from, to) => bars.push([from, to]) }, { booth, foot: -0.3 }, false);
    const tips = bars.map(([, to]) => to).filter(([, h]) => h > 1.5);
    assert.ok(tips.length && tips.every(([u]) => u < 3));
    if (booth) assert.ok(tips.every(([u]) => u < 0) && boxes.every(([a, b]) => b <= 0.96 && a >= -0.96 || a > 3.7 || b < -3.7));
  }
});

test("a gate leaves room before and behind it", () => {
  const ring = clearAt({ at: [0, 0], u: [0, -1] });
  assert.ok(inside(ring, [0, 5]) && inside(ring, [0, -3.5]) && !inside(ring, [0, -5]) && lengthOf(ring) > 20 && along(ring, 0));
});
