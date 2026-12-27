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
