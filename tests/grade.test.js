// Streets that climb too steeply get a cutting or a bank, and all other ground stays as it was.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf, STEEP, steepest } from "#maker/faults.mjs";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

const hill = (high, wide) => ([x, z]) => 4 + high * Math.exp(-(((x - 70) / wide) ** 2) - ((z - 70) / wide) ** 2),
  streets = [{ kind: "secondary", lanes: 4, w: 14, p: [[-150, 0], [150, 0]] }, { kind: "minor", p: [[0, -150], [0, 150]] }, { kind: "minor", p: [[60, 0], [60, 150]], straight: true }],
  told = (plan) => faultsOf(complete(plan), layOut(plan)).filter((text) => /climbs by/.test(text));

test("a street over a hill is graded, and the ground far from it stays", () => {
  const plan = plain({ streets, height: hill(14, 34) }),
    all = complete(plan);
  assert.ok(steepest(streets[2].p, plan.height).steep > 0.3);
  assert.ok(steepest(streets[2].p, all.height).steep < STEEP.street);
  assert.deepEqual(told(plan), []);
  for (const q of [[-100, -100], [-60, 60], [140, -80]]) assert.equal(all.height(q), plan.height(q));
  assert.equal(complete(all).height, all.height, "once is enough");
});

test("a lane over a steep hill gets a cutting of up to 12 m", () => {
  const plan = plain({ streets, height: hill(35, 34) }),
    all = complete(plan);
  assert.deepEqual(told(plan), []);
  const most = Math.max(...Array.from({ length: 31 }, (_, i) => Math.abs(all.height([60, i * 5]) - plan.height([60, i * 5]))));
  assert.ok(most > 9 && most <= 12.1, `${most} m`);
});

test("streets that are not too steep leave the ground alone", () => {
  const plan = plain({ streets, height: hill(5, 60) });
  assert.equal(complete(plan).height, plan.height);
});

test("one that would need a gorge is sent back, and the others are graded all the same", () => {
  const plan = plain({ streets: [...streets, { kind: "minor", p: [[-60, 0], [-60, 150]], straight: true }], height: ([x, z]) => hill(14, 34)([x, z]) + 60 * Math.exp(-(((x + 60) / 25) ** 2) - ((z - 75) / 25) ** 2) });
  assert.equal(told(plan).length, 1);
  assert.match(told(plan)[0], /at \[-60, /);
});

test("the shore is not lifted", () => {
  const sea = [[-150, 60], [150, 60], [150, 150], [-150, 150]],
    height = ([, z]) => Math.max(0, Math.min(14, (55 - z) * 0.35)),
    all = complete(plain({ streets: [streets[0], { kind: "minor", p: [[60, -150], [60, 50]], straight: true }], sea, shore: sea.slice(0, 2), height }));
  for (const x of [40, 60, 80]) assert.ok(Math.abs(all.height([x, 60]) - height([x, 60])) < 0.3, `${all.height([x, 60])}`);
});

test("the bed of a stream is not dammed below a bridge", () => {
  const height = ([x]) => 1 + Math.min(18, Math.abs(x) * 0.3),
    all = complete(plain({ streets: [{ kind: "minor", p: [[-150, -50], [150, -50]] }, { kind: "minor", p: [[-150, 60], [150, 60]] }], streams: [{ kind: "stream", p: [[0, -150], [0, 150]] }], height }));
  for (const z of [-58, -50, -42, 60]) assert.ok(Math.abs(all.height([0, z]) - 1) < 0.1, `${all.height([0, z])} at ${z}`);
});

test("heights that are no numbers are told, and not graded for ever", () => {
  assert.throws(() => filesOf(plain({ height: () => undefined })), /tells undefined/);
});

test("two level grounds side by side on a slope stay level, and the way between them passable", () => {
  const landmarks = [{ kind: "square", x: 40, z: 40, wide: 30, deep: 24 }, { kind: "townhall", x: 40, z: 74 }, { kind: "church", x: 92, z: 45 }],
    minor = (...p) => ({ kind: "minor", straight: true, p }),
    plan = plain({ theme: "european", zoneAt: () => "row", landmarks, height: ([x, z]) => 30 + 0.16 * x + 0.1 * z,
      streets: [streets[0], minor([0, -150], [0, 150]), minor([-150, 60], [150, 60]), minor([66, 0], [66, 150]), minor([0, 100], [150, 100])] }),
    all = complete(plan);
  assert.deepEqual(told(plan), []);
  for (const { kind, ring } of all.landmarks) {
    const middle = [0, 1].map((k) => ring.reduce((sum, q) => sum + q[k], 0) / ring.length),
      levels = ring.map((q) => all.height([0, 1].map((k) => middle[k] + (q[k] - middle[k]) * 0.98)));
    assert.ok(Math.max(...levels) - Math.min(...levels) < 0.1, `the ${kind} is tilted by ${Math.max(...levels) - Math.min(...levels)} m`);
  }
  // No step beside them that is steeper than a bank.
  let steep = 0;
  for (let x = 0; x < 140; x++) for (let z = 0; z < 140; z += 2) steep = Math.max(steep, Math.abs(all.height([x + 1, z]) - all.height([x, z])));
  assert.ok(steep < 1.2, `a step of ${steep} m`);
});

test("neither a neighbour two metres away nor water or a railway beside it tilts a level ground", () => {
  const minor = (...p) => ({ kind: "minor", straight: true, p }),
    tilts = (more) => {
      const all = complete(plain({ theme: "european", zoneAt: () => "row", ...more }));
      return all.landmarks.map(({ ring }) => {
        const middle = [0, 1].map((k) => ring.reduce((sum, q) => sum + q[k], 0) / ring.length),
          levels = ring.flatMap((q, i) => [0, 0.25, 0.5, 0.75].map((t) => all.height([0, 1].map((k) => middle[k] + (q[k] + (ring[(i + 1) % ring.length][k] - q[k]) * t - middle[k]) * 0.995))));
        return Math.max(...levels) - Math.min(...levels);
      });
    };
  const block = [minor([20, 0], [20, 70], [124, 70], [124, 0], [20, 0]), minor([-150, 0], [150, 0]), minor([0, -150], [0, 150])];
  for (const slope of [0.06, 0.14]) {
    const found = tilts({ streets: block, landmarks: [{ kind: "square", x: 55, z: 35 }, { kind: "church", x: 108, z: 35 }], height: ([x]) => 40 + slope * x });
    assert.ok(found.every((n) => n < 0.05), `on a slope of ${slope} they are tilted by ${found}`);
  }
  const line = [[-150, 76], [150, 76]];
  for (const beside of [{ streams: [{ kind: "stream", p: line }] }, { rail: line }]) {
    const found = tilts({ streets: block, landmarks: [{ kind: "square", x: 72, z: 35 }], height: ([x]) => 60 + 0.22 * x, ...beside });
    assert.ok(found.every((n) => n < 0.05), `beside ${Object.keys(beside)} it is tilted by ${found}`);
  }
});
