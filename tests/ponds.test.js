// Reservoirs and ponds: level water in a bed of its own, a bank around it, and nothing in it but the piers of anglers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { faultsOf } from "#maker/faults.mjs";
import { gap, inside, rectangle, toLine } from "#maker/geometry.mjs";
import { complete, filesOf, heightOf, layOut } from "#maker/town.mjs";
import { POND, pondsOf } from "#maker/water.mjs";
import { addPiers } from "#engine/harbour.js";
import { moorAtPiers } from "#engine/pier-gear.js";
import { example, plain } from "./examples.mjs";

const { plan } = await import(pathToFileURL(`${example("dapgol")}plan.mjs`).href),
  town = layOut(plan),
  whole = complete(plan),
  [pond] = pondsOf(whole);
const square = (more = {}, rest = {}) => plain({ zoneAt: () => "farm", ponds: [{ p: rectangle(70, 70, 60, 50), ...more }], ...rest });
const faults = (told) => faultsOf(complete(told), layOut(told));

test("the water of a pond is level, below its shore, and its bank ends in the ground around it", () => {
  assert.deepEqual(faultsOf(whole, town), []);
  const height = heightOf(whole);
  assert.equal(pondsOf(whole)[0], pond, "worked out once");
  let far = 0;
  for (let x = 40; x < 190; x += 5) for (let z = 98; z < 192; z += 5) {
    const q = [x, z], { d } = toLine(pond.p, q, true);
    if (inside(pond.p, q)) assert.equal(height(q), pond.level);
    else if (d > POND.bank) far++, assert.equal(height(q), whole.height(q));
    else assert.ok(height(q) >= pond.level - 1e-9 && height(q) <= whole.height(q) + 1e-9);
  }
  assert.ok(far > 100 && pond.level < pond.low);
});

test("no house, field or lane lies in a pond", () => {
  for (const { p } of town.buildings) assert.ok(!p.some((q) => inside(pond.p, q)));
  for (const { p, kind } of town.streets) assert.ok(!p.some((q) => inside(pond.p, q)), kind);
  const { region } = filesOf(whole, town);
  assert.ok(region);
  // In the middle of a district the lanes and houses keep off it as well.
  const lived = square({}, { zoneAt: () => "village" });
  assert.deepEqual(faults(lived), []);
  const [own] = pondsOf(complete(lived)), laid = layOut(lived);
  assert.ok(laid.buildings.length > 20);
  for (const { p } of laid.buildings) assert.ok(p.every((q) => !inside(own.p, q) && toLine(own.p, q, true).d > 2));
});

test("a plan is told what is wrong with a pond", () => {
  assert.deepEqual(faults(square()), []);
  assert.throws(() => complete(square({ p: [[0, 0], [1, 1]] })), /`ponds`/);
  assert.throws(() => complete(square({ p: rectangle(70, 70, 5, 5) })), /too small/);
  assert.throws(() => complete(square({ level: "low" })), /`level` of a pond/);
  const says = (told, what) => assert.ok(faults(told).some((fault) => what.test(fault)), `${what}: ${faults(told).join("\n")}`);
  says(square({ p: rectangle(110, 70, 90, 50) }), /beyond the town/);
  says(square({ level: 2 }), /stands at 2 m/);
  says(square({}, { height: ([x]) => 20 + x / 5 }), /rises by .* water is level/);
  says(square({ p: rectangle(0, 70, 60, 50) }), /pond/); // a street runs through it
  says(square({}, { playgrounds: [[70, 70]] }), /pond|water/);
  says(square({}, { piers: [[2, [[-70, 70], [-70, 85]]]] }), /no water beside it/);
  assert.deepEqual(faults(square({}, { piers: [[2, [[70, 94], [70, 78]]]] })), []);
});

test("anglers have huts at the ends of the piers of a pond, and no fleet lies there", () => {
  const { outdoors } = filesOf(whole, town).known.outdoors ? filesOf(whole, town).known : filesOf(whole, town);
  assert.ok(outdoors.piers.length === 3 && outdoors.piers.every(([, , there]) => there === 2));
  const batch = { position: [], normal: [], index: [], kinds: [], boxes: 0, add(...o) { this.boxes++, this.kinds.push(o[6]); }, push(x, y, z, ...n) { this.position.push([x, y, z]), this.normal.push(n.slice(0, 3)); return this.position.length - 1; } };
  const at = { ground: () => 0, unit: 1, vertical: 1 },
    pier = { p: [[0, 0], [12, 5]], wide: 1.6, pond: true, hut: true };
  addPiers(batch, [pier], at, () => true);
  assert.ok(batch.boxes === 7 && batch.kinds.includes(-3), "the slab, the raft, the room, its door and three windows that are lit");
  assert.ok(batch.position.every(([x, , z]) => gap([x, z], [12, 5]) < 3.5));
  // Each face looks the way that it is told to.
  for (let i = 0; i < batch.index.length; i += 3) {
    const [a, b, c] = batch.index.slice(i, i + 3).map((k) => batch.position[k]),
      [u, v] = [b, c].map((q) => q.map((n, k) => n - a[k])),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(n.reduce((sum, m, k) => sum + m * batch.normal[batch.index[i]][k], 0) > 0, `triangle ${i / 3}`);
  }
  assert.deepEqual(moorAtPiers([{ p: [[0, 0], [60, 0]], wide: 4, pond: true }], [], () => true, 1), []);
  assert.ok(moorAtPiers([{ p: [[0, 0], [60, 0]], wide: 4 }], [], () => true, 1).length);
});

test("a point told twice, or the first one again at the end, changes nothing about a pond", () => {
  const p = rectangle(70, 70, 60, 50),
    wood = (outline) => square({ p: outline }, { zoneAt: () => "wood", streets: [] });
  for (const more of [[...p, p[0]], [p[0], ...p], [p[0], p[1], p[1], p[2], p[3], p[3]]]) {
    assert.deepEqual(pondsOf(complete(square({ p: more }))), pondsOf(complete(square({ p }))));
    assert.deepEqual(faults(wood(more)), faults(wood(p)));
  }
  assert.ok(filesOf(complete(square({ p: [...p, p[0]] }))).region);
});

test("nothing runs through a pond or along its bank, and each says what to do", () => {
  const says = (told, ...what) => what.forEach((one) => assert.ok(faults(told).some((fault) => one.test(fault)), `${one}: ${faults(told).join("\n")}`));
  says(square({}, { rail: [[-150, 70], [150, 70]] }), /railway .* runs through the pond .* Lead it around/);
  says(square({}, { paths: [[[70, 10], [70, 130]]] }), /path .* runs through the pond .* `piers`/);
  says(square({}, { fences: [[[70, 20], [70, 130]]] }), /fence .* runs through the pond/);
  says(square({}, { ponds: [{ p: rectangle(50, 70, 50, 50) }, { p: rectangle(110, 70, 50, 50) }] }), /share a bank/);
  says(square({}, { ponds: [{ p: rectangle(70, 70, 80, 80) }, { p: rectangle(70, 70, 20, 20) }] }), /share a bank/);
  says(square({ level: 0 }, { height: () => 30 }), /cliff.*from 26\.0 m on/);
  says(square({}, { height: () => 0.1 }), /1 m or more/);
  says(square({}, { streets: [...plain().streets, { kind: "minor", p: [[0, 40], [150, 40]] }] }), /along the bank of a pond/);
});

test("a brook flows down into a pond", () => {
  const told = complete(square({}, { height: () => 3, streams: [{ kind: "stream", p: [[70, 150], [70, 90]] }] })), height = heightOf(told), [own] = pondsOf(told);
  assert.ok(own.level <= height([70, 125]) + 0.01, `${own.level} and ${height([70, 125])}`);
  assert.deepEqual(faultsOf(told, layOut(told)), []);
});

test("a brook through a pond, below its dam or told too low for it", () => {
  const with_ = (p, height, more) => complete(square(more, { height, streams: [{ kind: "stream", p }] })), levelOf = (told) => Math.round(pondsOf(told)[0].level * 100) / 100;
  assert.equal(levelOf(with_([[70, 150], [70, 10]], () => 3)), 1.4, "right through");
  const dam = ([, z]) => 9 - 4 * Math.max(0, Math.min(1, (z - 97) / 6));
  assert.equal(levelOf(with_([[70, 103], [70, 150]], dam)), 7.4, "from the foot of the dam");
  const high = with_([[70, 150], [70, 90]], () => 4, { level: 3.4 });
  assert.ok(faultsOf(high, layOut(high)).some((fault) => /flow uphill.*or tell 2\.4/.test(fault)));
});

test("the hut stands at the end over the water, whichever way its pier is drawn", () => {
  const pier = (p) => filesOf(complete(square({}, { piers: [[1.6, p]] }))).known.outdoors ?? filesOf(complete(square({}, { piers: [[1.6, p]] }))).outdoors,
    [land, water] = [[70, 97], [70, 80]];
  assert.deepEqual(pier([water, land]).piers, pier([land, water]).piers);
  assert.equal(pier([[70, 110], [70, 30]]).piers[0][2], 1, "none on one that goes right across");
  assert.deepEqual(faults(square({}, { piers: [[1.6, [[70, 110], [70, 30]]]] })), []);
});
