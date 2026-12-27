// The poles of the lanes and their wires, on the first example; lane-poles.mjs has what holds for all towns.
import assert from "node:assert/strict";
import test from "node:test";
import { complete, filesOf } from "#maker/town.mjs";
import { plain } from "./examples.mjs";
import { drawn, hold, phone } from "./lane-poles.mjs";

const town = await hold("noeulpo", 60),
  { onWire, planPoles, wiresOf } = await import("#engine/lane-poles.js"),
  { createStreetIndex } = await import("#engine/regional-streets.js"),
  told = ({ map: { poles } }) => JSON.stringify([
    poles.list.map(({ road, ...o }) => [road.p[0], o]),
    poles.spans.map(({ a, b, around }) => [poles.list.indexOf(a), poles.list.indexOf(b), around]),
  ]);
const wiresIn = ({ nears }) => nears.map((near) => near.userData.wires).filter(Boolean),
  count = (list) => list.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0);

test("the poles are always the same, wherever one looks first", async () => {
  assert.equal(told(await drawn("noeulpo", -1)), told(town));
});

test("every wire is drawn once, in one mesh for each part of the town, and none in a wide view", () => {
  const { spans, list } = town.map.poles,
    lines = spans.reduce((sum, { around }) => sum + (around ? 2 : 6) * 14, 0) + list.reduce((sum, { drops }) => sum + drops.length * 8, 0),
    // Those of the railway hang in the same meshes: two that sag, the one that the trains touch, and five droppers.
    railway = town.map.masts.spans.length * (2 * 14 + 4 + 5 * 4),
    meshes = wiresIn(town);
  assert.ok(railway > 0);
  assert.equal(count(meshes), lines + railway);
  assert.equal(new Set(meshes.map(({ material }) => material)).size, 1, "all of one material");
  town.look(0, 0, 1);
  assert.ok(meshes.some(({ visible }) => visible));
  town.look(0, 0, 6);
  assert.ok(meshes.every(({ visible }) => !visible));
});

test("wires hang between their poles, the thick ones lower, and never cross over at a bend", () => {
  const size = { unit: 150, vertical: 0.011 },
    pole = (x, f) => ({ x: x / 150, z: 0, y: 0, f: 0, g: f }),
    [first, , third, , bundle] = wiresOf(pole(0, 1), pole(34, 1), size);
  assert.ok(onWire(first, 0.5, size.vertical)[1] < first[0][1] - 0.3 * size.vertical, "it sags");
  assert.ok(onWire(bundle, 0.5, size.vertical)[1] < onWire(first, 0.5, size.vertical)[1] - 2 * size.vertical);
  assert.ok(first[0][2] < third[0][2] && first[1][2] < third[1][2]);
  // The arm of the next pole points to the other side.
  const turned = wiresOf(pole(0, 1), pole(34, -1), size);
  assert.ok(turned[0][1][2] < turned[2][1][2], "side by side to the end");
});

test("no wire leads through a tree of the plan, and beside it the row goes on", () => {
  const m = (points) => points.map((q) => q.map((n) => n / 150)),
    street = { kind: "minor", w: 6, p: m([[-120, 0], [120, 0]]), box: [-0.8, 0.8, 0, 0] },
    block = { kind: "residential", rings: [m([[-140, -60], [140, -60], [140, 60], [-140, 60]])], box: [-14 / 15, 14 / 15, -0.4, 0.4] },
    planned = (planted) => {
      const map = { roads: [street], areas: [block], buildings: [], poled: [[0, 0.1]], planted: m(planted) },
        index = createStreetIndex(map, () => 0);
      return planPoles(map, {
        index, sites: { zebras: [], signals: [], stops: [] }, ground: () => 0, unit: 150, vertical: 0.011, bounds: [-1, 1, -1, 1],
        plots: { near: () => [] }, taken: () => false, topOf: () => 0,
      }).spans.map(({ a: { x }, b: { x: end } }) => [x, end].map((n) => Math.round(n * 150)));
    },
    over = (spans, x) => spans.some(([a, b]) => Math.min(a, b) < x && Math.max(a, b) > x);
  const free = planned([]),
    [[a, b]] = free,
    x = Math.round((a + b) / 2);
  assert.ok(free.length >= 5, JSON.stringify(free));
  // One in the row on each side of the street.
  const beside = planned([[x, 4.2], [x, -4.2]]);
  assert.ok(over(free, x) && !over(beside, x) && beside.length >= 4, JSON.stringify(beside));
});

test("a phone gets the same poles and fewer wires", async () => {
  phone.value = true;
  try {
    const small = await drawn("noeulpo"),
      many = (list, key) => JSON.stringify(list.map((o) => [o.x, o.z, o[key]]));
    assert.equal(many(small.map.poles.list, "cans"), many(town.map.poles.list, "cans"));
    assert.ok(count(wiresIn(small)) > 0 && count(wiresIn(small)) < 0.4 * count(wiresIn(town)));
  } finally {
    phone.value = false;
  }
});

test("a plan may want no poles, and says so with false alone", () => {
  const { outdoors } = filesOf(plain());
  assert.ok(outdoors.poles.length > 0, "a quarter of villas has them");
  assert.deepEqual(filesOf(plain({ poles: false })).outdoors.poles, []);
  assert.deepEqual(filesOf(plain({ zoneAt: () => "centre" })).outdoors.poles, []);
  assert.throws(() => complete(plain({ poles: "no" })), /`poles` is true or false, not "no"/);
  const { list, spans, covers } = planPoles({ poled: [], areas: [] }, { bounds: [-1, 1, -1, 1] });
  assert.deepEqual([list, spans, covers(0, 0, 9)], [[], [], false]);
});
