import test from "node:test";
import assert from "node:assert/strict";

const { homePlots } = await import("#engine/home-plots.js");
const { addTerraces, onSteps, planTerraces, terraceIndex } = await import("#engine/house-terraces.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const metres = (list) => list.map(([x, z]) => [x / UNIT, z / UNIT]);
const boxed = (o) => {
  const [xs, zs] = [0, 1].map((k) => o.p.map((q) => q[k]));
  return { ...o, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const house = (x, z, w = 9, d = 8, more = {}) => boxed({ p: metres([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]), h: 6, type: 0, ...more });
const inside = (p, [x, z]) => {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
  return odd;
};
const lane = boxed({ p: metres([[-200, 0], [200, 0]]), w: 4, kind: "service" });
/** A row of houses `far` from the lane, on a hill of so many metres in ten away from it and along it. */
const hill = (up, along = 0, far = 10.5, more = {}) => {
  const buildings = Array.from({ length: 12 }, (_, i) => house((i - 6) * 15 + (i % 3) * 0.6, far, 9, 8, more)),
    ground = (x, z) => 0.2 + ((Math.max(0, z * UNIT - 2) * up + x * UNIT * along) / 10) * VERTICAL,
    kit = { ground, unit: UNIT, vertical: VERTICAL },
    plots = homePlots({ buildings, roads: [lane] }, UNIT).near([-9, 9, -9, 9]);
  return { buildings, kit, plots, terraces: planTerraces(plots, buildings, kit) };
};
class Batch {
  points = [];
  normals = [];
  index = [];
  push(x, y, z, nx, ny, nz) {
    this.normals.push([nx, ny, nz]);
    return this.points.push([x, y, z]) - 1;
  }
  add() {
    this.tubs = (this.tubs ?? 0) + 1;
  }
}
const drawn = ({ terraces, kit }, compact = false) => {
  const batch = new Batch();
  addTerraces(batch, terraces, terraceIndex(terraces, UNIT), { ...kit, compact });
  return batch;
};

test("a yard on a slope is level, above all of its ground, with a gate to the lane", () => {
  const { plots, terraces, kit } = hill(1.8);
  assert.ok(terraces.length >= 10, `${terraces.length} terraces`);
  for (const { b, ring, level, way, edges } of terraces) {
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const q = [0, 1].map((k) => ring[0][k] + ((ring[1][k] - ring[0][k]) * i + (ring[3][k] - ring[0][k]) * j) / 10);
      assert.ok(kit.ground(...q) < level, "the hill comes through the yard");
    }
    assert.ok(way, "a way up");
    const gate = edges[way.edge].at(way.s, 0);
    assert.ok(Math.abs(gate[1] * UNIT) < 6, `the gate is ${gate[1] * UNIT} m from the lane`);
    // Its lowest step is where people walk, and none is too high.
    assert.ok(Math.abs(level - way.d * VERTICAL - kit.ground(...edges[way.edge].at(way.s, 0.3))) < 0.35 * VERTICAL);
    assert.ok(way.d / Math.max(1, way.n) <= 0.19 + 1e-9);
    for (let s = way.hole[0]; s <= way.hole[1]; s += 0.2) for (let o = 0; o <= way.hole[2]; o += 0.2)
      assert.ok(!inside(b.p, edges[way.edge].at(s, -o)), "steps within the house");
  }
  for (const plot of plots) if (plot.terrace) assert.ok(!plot.pieces.length && !plot.cars.length && !plot.tree, "nothing of a flat yard is left");
});

test("flat ground, cliffs and what is no home are left as they are", () => {
  for (const { terraces, plots } of [hill(0), hill(0.3), hill(9), hill(1.8, 0, 10.5, { stilts: true })]) {
    assert.equal(terraces.length, 0);
    assert.ok(plots.every(({ terrace }) => !terrace));
  }
});

test("a yard is smaller where its wall would be as high as a house", () => {
  const fallOf = ({ terraces, kit }) => terraces.map(({ ring, level }) => (level - Math.min(...ring.map((q) => kit.ground(...q)))) / VERTICAL),
    deepest = (o) => Math.max(...o.terraces.map(({ ring }) => Math.max(...ring.map((q) => q[1])) - Math.min(...ring.map((q) => q[1]))));
  const [gentle, steep] = [hill(1), hill(2.6)];
  assert.ok(steep.terraces.length && deepest(steep) < deepest(gentle));
  assert.ok(Math.max(...fallOf(steep)) < 4.7);
});

test("two yards never lie in one another's house", () => {
  const { terraces, buildings } = hill(1.5, 0.6);
  for (const { b, ring } of terraces) for (const o of buildings) if (o.p !== b.p) assert.ok(!o.p.some((q) => inside(ring, q)) && !ring.some((q) => inside(o.p, q)));
});

test("the index tells the yard of a place and of a house, and where its steps are", () => {
  const { terraces } = hill(1.8),
    index = terraceIndex(terraces, UNIT),
    [one] = terraces,
    edge = one.edges[one.way.edge];
  assert.equal(index.of(one.b.p), one);
  assert.equal(index.at(...edge.at(one.way.s, -0.5)), one);
  assert.equal(index.at(...edge.at(one.way.s, 0.8)), undefined);
  assert.equal(index.at(...edge.at(one.way.s, 0.8), 1), one);
  assert.ok(onSteps(one, ...edge.at(one.way.s, -0.3), UNIT) && !onSteps(one, ...edge.at(one.way.hole[1] + 1.5, -0.3), UNIT));
});

test("walls, steps and gates look the way they are seen from, and stay at their yard", () => {
  for (const of of [hill(1.8), hill(1.2, 0.8), hill(2.6), hill(1.5, -0.9)]) {
    const batch = drawn(of);
    assert.ok(batch.index.length > 1000);
    for (let i = 0; i < batch.index.length; i += 3) {
      const three = batch.index.slice(i, i + 3),
        [a, c, d] = three.map((n) => batch.points[n].map((v) => v * UNIT)),
        [p, q] = [c.map((v, k) => v - a[k]), d.map((v, k) => v - a[k])],
        face = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      if (Math.hypot(...face) < 1e-6) continue;
      assert.ok(face.reduce((sum, v, k) => sum + v * batch.normals[three[0]][k], 0) > 0, `triangle ${i / 3}`);
    }
    const index = terraceIndex(of.terraces, UNIT);
    for (const [x, , z] of batch.points) assert.ok(index.at(x, z, 0.8), "something stands away from its yard");
  }
});

test("a house whose lane is above it stands no higher than the ground there", () => {
  for (const up of [-1, -1.6, -2.4]) {
    const { terraces, kit } = hill(up);
    assert.ok(terraces.length > 5, `${terraces.length} terraces`);
    for (const { ring, level } of terraces) {
      const high = Math.max(...ring.map((q) => kit.ground(...q)));
      assert.ok((level - high) / VERTICAL < 0.4, `${(level - high) / VERTICAL} m above its own yard`);
    }
  }
});

test("level plots are left alone at once, without a look at their neighbours", () => {
  const { buildings, plots, kit } = hill(0);
  let asked = 0;
  const watched = buildings.map((o) => ({ ...o, get p() { asked++; return o.p; } }));
  planTerraces(plots, watched, kit);
  assert.ok(asked <= buildings.length, `${asked} looks at an outline`);
});

test("a phone draws less of them", () => {
  const of = hill(1.8);
  assert.ok(drawn(of, true).index.length < drawn(of).index.length * 0.8);
  assert.ok(!drawn(of, true).tubs && drawn(of).tubs > 3);
});
