import assert from "node:assert/strict";
import test from "node:test";
import { SEATING, createTreeBeds } from "#engine/tree-beds.js";

const unit = 150;
class Batch {
  position = [];
  normal = [];
  index = [];
  push(x, y, z, nx, ny, nz) {
    this.position.push([x, y, z]);
    this.normal.push([nx, ny, nz]);
    return this.position.length - 1;
  }
}
const draw = (what) => {
  const batch = new Batch(),
    shrubs = [];
  what(createTreeBeds(batch, { unit, vertical: 0.011, level: (x) => 1 + 0.02 * x }), shrubs);
  return { ...batch, shrubs };
};
function turnedRight({ position: p, normal, index }) {
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3),
      [u, v] = [b, c].map((n) => p[n].map((k, j) => k - p[a][j])),
      face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(face.reduce((sum, k, j) => sum + k * normal[a][j], 0) > 0, `triangle ${i / 3} is turned inside out`);
  }
}

test("pits, beds and strips are closed from above, follow the ground and stay small", () => {
  for (const [ux, uz] of [[1, 0], [0.6, 0.8], [-0.8, 0.6], [0, -1]]) {
    const tree = { x: 3, z: 5, ux, uz };
    for (const [what, reach, most] of [["pit", 0.9, 60], ["bed", 1.4, 40]]) {
      const drawn = draw((beds) => beds[what](tree));
      turnedRight(drawn);
      assert.ok(drawn.position.length <= most, `${what}: ${drawn.position.length} corners`);
      for (const [x, y, z] of drawn.position) {
        assert.ok(Math.hypot(x - 3, z - 5) * unit < reach);
        assert.ok(Math.abs(y - 1 - 0.02 * x) < 0.004, "leaves the ground");
      }
    }
    assert.ok(draw((beds) => beds.pit(tree, true)).position.length <= 8, "on phones");
  }
});

test("the seat around a large tree is round and level, and a slope has none", () => {
  const flat = (level) => {
    const batch = new Batch(),
      shrubs = [],
      radius = createTreeBeds(batch, { unit, vertical: 0.011, level }).seat({ x: 3, z: 5, ux: 0.6, uz: 0.8 }, shrubs);
    return { ...batch, shrubs, radius };
  };
  const drawn = flat(() => 1);
  turnedRight(drawn);
  assert.equal(drawn.radius, SEATING);
  assert.ok(drawn.position.length < 110 && drawn.shrubs.length > 3);
  for (const [x, , z] of drawn.position) assert.ok(Math.hypot(x - 3, z - 5) * unit < SEATING + 0.01);
  for (const [x, , z, r] of drawn.shrubs) assert.ok(Math.hypot(x - 3, z - 5) + r < 1.2 / unit, "plants stay behind the boards");
  const steep = flat((x) => x * 0.5);
  assert.equal(steep.radius, 0);
  assert.equal(steep.position.length + steep.shrubs.length, 0);
});

test("a hedge fills its strip from end to end and nothing of it hangs over the rim", () => {
  const drawn = draw((beds, shrubs) => beds.strip({ from: [1, 1], to: [1 + 6 / unit, 1] }, shrubs));
  turnedRight(drawn);
  const at = drawn.shrubs.map(([x, , , r]) => [(x - 1) * unit, r * unit]);
  assert.ok(at.length > 8);
  assert.ok(at.every(([x, r]) => x - r > -0.05 && x + r < 6.05));
  at.slice(1).forEach(([x, r], i) => assert.ok(x - at[i][0] < 2 * r, "a gap in the hedge"));
});
