// Cable cars: their stations, pylons, cables and cabins.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { addStand, createCableCars } from "#engine/cable-cars.js";
import { CABIN, cabinAt, HALT, planRopes, SWATH } from "#engine/cable-line.js";
import { faultsOf } from "#maker/faults.mjs";
import { rectangle } from "#maker/geometry.mjs";
import { complete, layOut } from "#maker/town.mjs";

const unit = 150,
  vertical = 1.65 / unit,
  hill = (x) => Math.max(0, x - 0.1) * 0.6 * 1.65, // 31 degrees behind a level place for the station
  p = [[0, 0], [0.5, 0.1], [1, 0.1], [1.4, 0]],
  [line] = planRopes([{ p }], { ground: hill, unit, vertical });
class Batch {
  position = [];
  normal = [];
  index = [];
  push(x, y, z, a, b, c) {
    this.position.push(x, y, z);
    this.normal.push(a, b, c);
    return this.position.length / 3 - 1;
  }
  mesh(material) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    g.setIndex(this.index);
    return new T.Mesh(g, material);
  }
}
/** Every face has to look the way that its normals tell. */
function sound({ position, normal, index }) {
  const at = (list, i) => new T.Vector3(...list.slice(i * 3, i * 3 + 3));
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(position, index[i + k]));
    assert.ok(b.sub(a).cross(c.sub(a)).dot(at(normal, index[i])) >= -1e-12, `face ${i / 3}`);
  }
}

test("a first and a last station, and pylons between them", () => {
  assert.deepEqual(line.stands.map(({ end }) => end), [-1, 0, 0, 1]);
  for (const stand of line.stands) {
    const batch = new Batch();
    addStand(batch, stand, { ground: hill, unit, vertical });
    sound(batch);
    // It reaches into the ground on all sides, and up to the cable.
    const ys = batch.position.filter((_, i) => i % 3 === 1);
    assert.ok(Math.min(...ys) < hill(stand.x) && Math.max(...ys) >= stand.floor + stand.high * vertical);
  }
});

test("the cabins keep clear of the ground, pass each other halfway and stop at the ends", () => {
  for (const side of [-1, 1])
    for (let s = 12; s < line.long - 12; s += 3) {
      const [x, y] = line.at(s, side);
      assert.ok((y - hill(x)) / vertical > 7.5, `${s} m: ${(y - hill(x)) / vertical}`);
    }
  const [a, b] = [line.at(line.long / 2, -1), line.at(line.long / 2, 1)];
  assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) * unit > 3.5, "wider apart than a cabin");
  let [low, high] = [1, 0], before = cabinAt(0, 200)[0];
  for (let t = 0; t < 200; t += 0.5) {
    const [up, down] = cabinAt(t, 200);
    assert.ok(Math.abs(up + down - 1) < 1e-9 && Math.abs(up - before) * 200 < 5, "no leap");
    [low, high, before] = [Math.min(low, up), Math.max(high, up), up];
  }
  assert.deepEqual([low, high], [0, 1]);
});

test("a town moves its cabins, and the same second gives the same picture", () => {
  const cars = createCableCars([line], { unit, vertical, newBatch: () => new Batch(), material: new T.MeshBasicMaterial() }),
    places = () => cars.group.children.map(({ position }) => position.toArray().join());
  assert.equal(cars.group.children.length, 2);
  cars.group.children.forEach(({ geometry: g }) => sound({ position: [...g.attributes.position.array], normal: [...g.attributes.normal.array], index: [...g.index.array] }));
  cars.update(3);
  const start = places();
  cars.update(40);
  assert.notDeepEqual(places(), start);
  cars.update(3);
  assert.deepEqual(places(), start);
});

/** The faces of a stand, as triangles in map units. */
function trianglesOf(stand, ground) {
  const batch = new Batch();
  addStand(batch, stand, { ground, unit, vertical });
  const at = (i) => batch.position.slice(i * 3, i * 3 + 3);
  return Array.from({ length: batch.index.length / 3 }, (_, i) => [0, 1, 2].map((k) => at(batch.index[i * 3 + k])));
}
/** Whether an edge of the triangle or its middle lies in the box around a cabin, whose middle of the cable is `c`. */
function inCabin(face, c, turn, less = 0.03) {
  const [u, v] = [Math.cos(turn), Math.sin(turn)],
    spots = [];
  for (let i = 0; i <= 24; i++) for (let k = 0; k <= 24 - i; k++) spots.push([0, 1, 2].map((n) => (face[0][n] * i + face[1][n] * k + face[2][n] * (24 - i - k)) / 24));
  return spots.some(([x, y, z]) => {
    const [dx, dz, h] = [(x - c[0]) * unit, (z - c[2]) * unit, (y - c[1]) / vertical],
      [s, t] = [Math.abs(dx * u + dz * v), Math.abs(dz * u - dx * v)];
    const body = s < CABIN.long - less && t < CABIN.wide - less && h < -CABIN.hang - less && h > -CABIN.hang - CABIN.tall + less,
      arm = s < 0.8 && t < 0.12 && h < 0.35 && h > -CABIN.hang;
    return body || arm;
  });
}

for (const [name, slope, way] of [
  ["on level ground", 0, p],
  ["up a hill of 31 degrees", 0.6, p],
  ["down a hill", -0.6, p],
  ["around bends of 25 degrees", 0.1, [[0, 0], [0.5, 0], [0.5 + 0.453, 0.211], [1.45, 0.211]]],
  ["up a line of 39 degrees", 0.8, [[0, 0], [0.4, 0], [0.8, 0], [1.2, 0]]],
  ["over a long span", 0.2, [[0, 0], [250 / unit, 0], [500 / unit, 0]]],
])
  test(`the cabins meet no roof, floor or pylon ${name}`, () => {
    const ground = (x) => x * slope * 1.65,
      [it] = planRopes([{ p: way }], { ground, unit, vertical }),
      faces = it.stands.map((stand) => trianglesOf(stand, ground));
    for (const side of [-1, 1])
      for (let s = HALT; s <= it.long - HALT; s += 0.8) {
        const c = it.at(s, side);
        it.stands.forEach((stand, i) => {
          if (Math.hypot(stand.x - c[0], stand.z - c[2]) * unit > 14) return;
          assert.ok(!faces[i].some((face) => inCabin(face, c, it.way(s))), `stand ${i}, ${s.toFixed(1)} m`);
        });
      }
  });

test("a cabin turns with its line, and only a little at a time", () => {
  let last = line.way(0);
  for (let s = 0; s <= line.long; s += 0.5) {
    assert.ok(Math.abs(line.way(s) - last) < 0.03, `${s} m`);
    last = line.way(s);
  }
  const [a, b] = [line.at(line.long - 1, 0), line.at(line.long, 0)];
  assert.ok(Math.abs(Math.atan2(b[2] - a[2], b[0] - a[0]) - last) < 1e-6);
  assert.ok(SWATH > 4.05, "trees stay clear of the cabins");
});

const wood = (p, more) => ({ id: "a", title: "a", size: 600, seed: 1, height: () => 0, zoneAt: () => "wood", streets: [{ kind: "minor", p: [[-300, 100], [300, 100]] }], cableCars: [{ p }], ...more }),
  /** What is said of a line as it is told, before any pylon of it is moved, and of what complete() makes of it. */
  told = (p, more) => {
    const plan = { ...complete(wood(p, more)), cableCars: more?.cableCars ?? [{ p }] };
    return faultsOf(plan, layOut(plan)).filter((text) => /cable car/.test(text)).join("\n");
  },
  mended = (p, more) => {
    const plan = complete(wood(p, more));
    assert.deepEqual(faultsOf(plan, layOut(plan)).filter((text) => /cable car/.test(text)), []);
    assert.deepEqual([plan.cableCars[0].p[0], plan.cableCars[0].p.at(-1)], [p[0], p.at(-1)], "its stations stay");
    return plan.cableCars[0].p;
  };

test("a plan with a cable car that cannot stand is refused", () => {
  const plan = (p) => complete(wood(p));
  assert.ok(plan([[0, 0], [100, 0]]));
  assert.throws(() => plan([[0, 0], [20, 0]]), /35 to 250/);
  assert.throws(() => plan([[200, 0], [295, 0]]), /within the town/);
  assert.throws(() => plan([[0, 0]]), /2 or more points/);
  assert.ok(plan([[0, 0], [100, 0], [190, 40]]));
  assert.ok(plan([[0, 0], [-100, 0], [-190, 40]]), "westwards, where the angle leaps");
  assert.throws(() => plan([[0, 0], [100, 0], [150, 50]]), /bends by 45 degrees/);
});

test("the cabins need room below them and beside them", () => {
  const good = [[-100, 0], [-50, 0], [50, 0], [100, 0]];
  assert.equal(told(good), "");
  assert.match(told([[-50, 0], [50, 0]]), /too low/);
  assert.match(told([[-120, 0], [120, 0]]), /too low/);
  assert.match(told(good, { height: ([x]) => 25 * Math.exp(-((x / 20) ** 2)) }), /too low at \[-?\d, /);
  assert.match(told(good, { tall: [["chimney", 0, 3, 0, 0]] }), /chimney at \[0, 3\] stands in the way/);
  assert.match(told(good, { powerLines: [{ p: [[0, -80], [0, 80]] }] }), /power line .* too close/);
  assert.match(told(good, { powerLines: [{ p: [[-250, 3], [0, 3], [250, 3]] }] }), /power line .* too close/, "alongside");
  assert.equal(told(good, { powerLines: [{ p: [[-250, 30], [0, 30], [250, 30]] }] }), "");
  assert.match(told(good, { cableCars: [{ p: good }, { p: [[-100, 40], [-50, 20], [50, -20], [100, -40]] }] }), /cable car .* too close to the cable car/);
  assert.match(told(good, { height: ([x]) => Math.max(0, Math.min(100, x + 50)) }), /rises by \d+ degrees from its pylon/);
  // From a station up to the first pylon it may be steeper, as nothing is in its way there.
  assert.equal(told([[-150, 0], [-100, 0], [0, 0], [100, 0], [200, 0]], { height: ([x]) => Math.max(0, x + 135) * 0.5 }), "");
  assert.match(told(good, { height: ([x]) => (x > -93.4 && x < -92.1 ? 4 : 0) }), /too low/, "a bank right before a station");
  assert.match(told(good, { height: ([x]) => (Math.abs(x - 1) < 0.75 ? 20 : 0) }), /too low/, "a narrow bank");
  assert.match(told(good, { streets: [{ kind: "minor", p: [[-50, -300], [-50, 300]] }] }), /runs across the pylon of a cable car/);
  const site = (h) => ({ sites: [{ keep: rectangle(0, 0, 24, 24), buildings: [{ p: rectangle(0, 0, 16, 16), h, type: 0 }] }] });
  assert.equal(told(good, site(6)), "");
  assert.match(told(good, site(15)), /too low/);
});

test("pylons that stand too far apart, too close to a hill or in the wrong place are set anew", () => {
  const good = [[-100, 0], [-50, 0], [50, 0], [100, 0]],
    site = { sites: [{ keep: rectangle(0, 0, 24, 24), buildings: [{ p: rectangle(0, 0, 16, 16), h: 8, type: 0 }] }] };
  assert.deepEqual(mended(good), good, "what is right stays as it is told");
  assert.equal(mended([[-50, 0], [50, 0]]).length, 3, "no more of them than it takes");
  assert.ok(mended([[-120, 0], [120, 0]]).length > 2);
  mended([[-180, 0], [0, 0], [180, 0]], { height: ([x]) => 25 * Math.exp(-(((x - 60) / 25) ** 2)) });
  mended(good, { height: ([x]) => Math.max(0, Math.min(40, 0.35 * (x + 50))) });
  assert.ok(mended([[-150, 0], [0, 0], [150, 0]], site).every(([x]) => Math.abs(x) > 14), "none in the ground of a house");
  assert.ok(mended([[-150, 0], [0, 0], [150, 0]], { streets: [{ kind: "minor", p: [[4, -300], [4, 300]] }] }).every(([x]) => Math.abs(x - 4) > 6), "nor on a street");
  // A bend that the line needs stays, with a pylon at it.
  assert.ok(mended([[-200, 0], [0, 0], [180, 60]]).some(([x, z]) => x === 0 && z === 0));
  // One pylon a little aside bends the line too much, and stands on the straight way then.
  for (const [x, z] of mended([[-100, 0], [-40, 22], [100, 0]])) assert.ok(Math.abs(z) < 0.1, `${x}, ${z}`);
  // Where a street or a bank lies right before a station the pylons are taller, or the station gives way by a few metres.
  const lorry = complete(wood([[-100, 0], [100, 0]], { height: ([x]) => (x > -84 && x < -76 ? 9 : 0) }));
  assert.deepEqual(faultsOf(lorry, layOut(lorry)).filter((text) => /cable car/.test(text)), []);
  assert.ok(lorry.cableCars[0].high > 21 || lorry.cableCars[0].p[0][0] !== -100);
  // It does so as well if the only place for a pylon is too close to it.
  const park = complete(wood([[-81.7, 0], [81.7, 0]], { parking: [rectangle(6, 0, 128, 28)] }));
  assert.deepEqual(faultsOf(park, layOut(park)).filter((text) => /cable car/.test(text)), []);
  assert.ok(park.cableCars[0].p.length === 3 && park.cableCars[0].p[0][0] < -90, `${park.cableCars[0].p}`);
  const [tall, usual] = [36, undefined].map((high) => planRopes([{ p, high }], { ground: hill, unit, vertical })[0].stands.map((o) => o.high));
  assert.deepEqual([tall[1], tall[0]], [36, usual[0]], "a station is as high as ever");
  // Two stations are enough however far apart they are, and what complete() has made is a plan as well.
  assert.ok(mended([[-280, 0], [280, 0]]).length > 3);
  const again = complete({ ...wood([[-280, 0], [280, 0]]), cableCars: [{ p: [[-280, 0], [280, 0]], high: 36 }] });
  assert.equal(again.cableCars[0].high, 36, "no lower than the plan tells");
  assert.ok(complete({ ...again, id: "b" }));
  assert.throws(() => complete({ ...wood(good), cableCars: [{ p: good, high: 50 }] }), /21, 28, 36/);
  // What cannot be mended is soon given up.
  const start = performance.now();
  for (const height of [([x]) => (x > 0 ? 300 : 0), ([x]) => 80 * Math.exp(-((x / 9) ** 2)) + 60 * Math.sin(x / 40)]) complete(wood([[-280, 0], [280, 0]], { height }));
  assert.ok(performance.now() - start < 30000, `${performance.now() - start} ms`);
  // Nothing helps where the ground is higher than any pylon.
  assert.match(told([[-100, 0], [100, 0]], { height: ([x]) => (x > -80 && x < -70 ? 60 : 0) }), /too low .* no pylons on its way mend that/);
});
