// People who stroll along a street give way to those who come from its crossings.
import test from "node:test";
import assert from "node:assert/strict";
import { APART, easeAside, gather, yieldTo } from "#engine/step-aside.js";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      context = new Proxy({ canvas }, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
    canvas.getContext = () => context;
    return canvas;
  },
};
const { loadRegion, regionGround } = await import("#engine/region.js");
const { createMovingTown } = await import("#engine/moving-town.js");
const { finish } = await import("#engine/road-paint.js");
const { peopleMaterial, personShape } = await import("#engine/street-people.js");
const { default: region } = await import("#town/region.json");

const roomy = () => 1;

test("who meets somebody ends up beside them, on the side where they pass anyway", () => {
  for (const [vx, vz, v] of [[0, 1, 1.3], [-1, 0, 1.3], [0, -1, 1.3], [1, 0, 0]])
    for (const miss of [-0.3, -0.05, 0.05, 0.3]) {
      // This one walks east, and both come closest at the origin.
      const l = Math.hypot(1.2 - vx * v, -vz * v),
        [rx, rz] = [(1.2 - vx * v) / l, (-vz * v) / l],
        [x, z] = [-rz * miss, rx * miss],
        [dx, dz] = yieldTo(gather([[0, 0, vx, vz, v]]), x, z, 1, 0, 1.2, roomy);
      assert.ok(Math.abs(Math.hypot(x + dx, z + dz) - APART) < 1e-9, `${vx} ${vz} ${miss}`);
      assert.ok(Math.sign((z + dz) * rx - (x + dx) * rz) === Math.sign(miss), "not through each other");
    }
  assert.deepEqual(yieldTo(gather([[5, 0, 0, 1, 1.3]]), 0, 0, 1, 0, 1.2, roomy), [0, 0], "far away");
});

test("nobody steps off a pavement for that, but to the side where there is room", () => {
  // Somebody stands ahead, a little to the left, so that one would pass on the right.
  const step = (room) => yieldTo(gather([[1, -0.1, 1, 0, 0]]), 0.6, 0, 1, 0, 1.2, room);
  assert.ok(step(roomy)[1] > 0.1, "to the right");
  assert.ok(step((right) => (right ? 0 : 1))[1] < -0.1, "to the left");
  assert.ok(Math.abs(step(() => 0)[1]) < 0.4 * Math.abs(step(roomy)[1]), "hardly at all");
});

test("a step takes a moment, and none at all if time has jumped", () => {
  const now = easeAside([0, 0], [0.6, 0], 0.016);
  assert.ok(now[0] > 0 && now[0] < 0.06);
  assert.deepEqual(easeAside([0, 0], [0.6, 0], 0), [0, 0]);
  assert.deepEqual(easeAside([0, 0], [0.6, 0], 30), [0.6, 0]);
});

test("in a whole town people hardly ever walk through each other", () => {
  const town = createMovingTown(loadRegion(), { ground: regionGround, occupied: () => false, bounds: region.bounds, compact: false, night: { value: 0 }, person: personShape(), clothes: peopleMaterial() });
  finish(town.populate());
  const [few, many] = [town.traffic.walkers.length, town.group.userData.strolls.length];
  let mesh, met = 0, frames = 0;
  town.group.traverse((o) => { if (o.isInstancedMesh && o.count === few + many) mesh = o; });
  assert.ok(mesh && few > 20 && many > 300);
  for (let t = 0; t < 120; t += 0.2, frames++) {
    town.update(t, 1, { people: 9, detail: 1 });
    const { array } = mesh.instanceMatrix,
      place = (i) => [array[16 * i + 12] * 150, array[16 * i + 14] * 150],
      all = Array.from({ length: few }, (_, i) => place(i));
    for (let i = few; i < few + many; i++) {
      const [x, z] = place(i);
      met += all.some(([a, b]) => Math.abs(a - x) < 0.4 && Math.hypot(a - x, b - z) < 0.4);
    }
  }
  assert.ok(met / frames < 0.3, `${met / frames} at a time`); // 0.55 without it
});
