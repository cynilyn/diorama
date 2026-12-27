import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { GRID, ORIGIN } from "#engine/terrain-grid.js";
import { METRES } from "#engine/walk-path.js";
import {
  createField, createWalkPaving, creases, FIELD, FOLLOW, indexStreets, layMarkings, MAX_MARKS,
} from "#engine/walk-paving.js";

// Everything below is in metres; the map wants units.
const road = (kind, w, points, bridge = false) => ({
  kind, w, bridge, p: points.map((q) => q.map((n) => n / METRES)),
});
const flat = () => 0;
const across = (w = 12) => road("secondary", w, [[-100, 0], [100, 0]]);

function fieldOf(roads) {
  const near = indexStreets({ roads }, flat);
  const out = createField()(near(0, 0, 160), -FIELD / 2, -FIELD / 2, new Uint8Array(FIELD * FIELD * 4));
  // The value of a channel at the texel around a point, in metres.
  return (x, z, channel) => {
    const n = (Math.floor(z) + FIELD / 2) * FIELD + Math.floor(x) + FIELD / 2;
    return (out[n * 4 + channel] / 255 - 0.5) * 8;
  };
}
function marksOf(roads, crossings = []) {
  const near = indexStreets({ roads }, flat),
    list = [];
  layMarkings(near(0, 0, 135), 0, 0, crossings, (seg, s0, s1, side, tone) =>
    list.push({ seg, s0, s1, side, yellow: tone[2] < 100 }),
  );
  return list;
}
/** Whether a marking of the street along x covers a place on it. */
const marked = (list, x) =>
  list.some(({ seg, s0, s1, side }) => seg.uz === 0 && !side && seg.ax + s0 <= x && x <= seg.ax + s1);

test("carriageways and pavements keep the widths of the map", () => {
  const at = fieldOf([across(12)]);
  for (const [z, drive, walk] of [[5.5, -0.5, -4], [6.5, 0.5, -3], [10.5, 4, 1]]) {
    assert.ok(Math.abs(at(3, z, 0) - drive) < 0.02);
    assert.ok(Math.abs(at(3, z, 1) - walk) < 0.02);
  }
});

test("no kerb runs across a junction", () => {
  const at = fieldOf([across(12), road("minor", 6, [[0, 0], [0, 80]])]);
  for (let z = 0.5; z < 40; z++) assert.ok(at(0.5, z, 0) < -1, `open at ${z} m`);
  assert.ok(at(3.5, 30, 0) > 0, "the side street has kerbs beyond it");
});

test("a street on a drawn bridge is left to its deck, and tracks stay clear", () => {
  const near = indexStreets(
    { roads: [road("primary", 14, [[-100, 0], [100, 0]], true)] }, flat,
  );
  assert.equal(near(0, 0, 100).length, 0);
  const at = fieldOf([across(), road("rail", 5, [[0, -90], [0, 90]])]);
  assert.ok(at(0.5, 0.5, 2) < 0);
  assert.ok(at(20.5, 0.5, 2) > 3);
});

test("a two-way street has a yellow middle, interrupted by junctions and crossings", () => {
  const plain = marksOf([across(9)]);
  assert.equal(plain.length, 1);
  assert.ok(plain[0].yellow);
  assert.ok(marksOf([across(12)]).some((m) => !m.yellow && m.side === 3));
  const junction = marksOf([across(9), road("minor", 6, [[0, -50], [0, 50]])]);
  assert.ok(!marked(junction, 0) && !marked(junction, 5));
  assert.ok(marked(junction, 20) && marked(junction, -20));
  const zebra = marksOf([across(9)], [[30, 1]]);
  assert.ok(!marked(zebra, 27) && !marked(zebra, 33) && marked(zebra, 0));
});

test("the markings go on where a street changes its number", () => {
  const list = marksOf([
    road("secondary", 12, [[-90, 0], [0, 0]]),
    road("secondary", 12, [[0, 0], [90, 0]]),
  ]);
  for (const x of [-6, -1, 1, 6]) assert.ok(marked(list, x), `at ${x} m`);
});

test("minor streets are plain, and divided roads have no yellow middle", () => {
  assert.equal(marksOf([road("minor", 6, [[-90, 0], [90, 0]])]).length, 0);
  const list = marksOf([
    road("primary", 14, [[-90, 0], [90, 0]]),
    road("primary", 14, [[90, 16], [-90, 16]]),
  ]);
  assert.ok(list.length > 4);
  assert.ok(list.every((m) => !m.yellow));
});

test("lines are cut at every edge of the terrain", () => {
  const [x, z] = [ORIGIN[0] + 9 * GRID, ORIGIN[1] + 7 * GRID],
    cuts = creases([x + 0.25 * GRID, z + 0.25 * GRID], [x + 1.25 * GRID, z + 0.25 * GRID]);
  // The diagonal at 0.75, and the grid line at 1.
  assert.equal(cuts.length, 4);
  assert.ok(Math.abs(cuts[1] - 0.5) < 1e-9 && Math.abs(cuts[2] - 0.75) < 1e-9);
});

function setup(options) {
  const group = new T.Group();
  const paving = createWalkPaving({
    map: { roads: [road("secondary", 12, [[-900, 3], [900, 3]])] },
    ground: (x, z) => 0.3 + x * 0.05 - z * 0.03,
    group, crossings: [], ...options,
  });
  return { group, paving, root: () => group.getObjectByName("walk-paving") };
}

test("two small meshes hug the ground below the paint of crossings", () => {
  const { paving, root } = setup();
  paving.follow({ x: 0.7, z: 0 });
  const meshes = root().children;
  assert.equal(meshes.length, 2);
  for (const { geometry, material } of meshes) {
    const { position } = geometry.attributes;
    const { index, drawRange } = geometry;
    const used = Math.min(index.count, drawRange.count);
    assert.ok(used > 0 && (drawRange.count === Infinity || used < MAX_MARKS * 6), "none is left out");
    assert.equal(material.depthWrite, false);
    const v = [0, 1, 2].map(() => new T.Vector3());
    for (let i = 0; i < used; i += 3) {
      v.forEach((q, k) => q.fromBufferAttribute(position, index.getX(i + k)).add(root().position));
      for (const { x, y, z } of v) {
        const lift = y - (0.3 + x * 0.05 - z * 0.03);
        assert.ok(lift > 0.0003 && lift < 0.00055);
      }
      const [a, b, c] = v;
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).y > 0, "faces up");
    }
  }
});

test("it is only built again after a good part of a block", () => {
  const { paving, root } = setup();
  assert.equal(paving.follow({ x: 0, z: 0 }), true);
  const { x } = root().position;
  assert.equal(paving.follow({ x: (FOLLOW - 1) / METRES, z: 0 }), false);
  assert.equal(root().position.x, x);
  assert.equal(paving.follow({ x: (FOLLOW + 1) / METRES, z: 0 }), true);
  assert.ok(root().position.x > x);
});

test("the end of a walk leaves nothing behind, and another can start", () => {
  const { group, paving } = setup();
  paving.follow({ x: 0, z: 0 });
  paving.hide();
  assert.equal(group.children.length, 0);
  assert.equal(paving.follow({ x: 0, z: 0 }), true);
  assert.equal(group.children.length, 1);
});

test("markings wait for the list of crossings, or go without it", async () => {
  for (const crossings of [async () => [[5, 5]], async () => Promise.reject(new Error("offline"))]) {
    let ready;
    const done = new Promise((resolve) => (ready = resolve));
    const { paving, root } = setup({ crossings, onReady: ready });
    paving.follow({ x: 0, z: 0 });
    assert.equal(root().children[1].visible, false);
    await done;
    assert.equal(root().children[1].visible, true);
  }
});

test("lamps light the paving after dark only", () => {
  const { paving, root } = setup();
  paving.follow({ x: 0, z: 0 });
  const { emissive } = root().children[0].material;
  paving.light(new T.Color(0xc9dce6));
  assert.equal(emissive.r, 0);
  paving.light(new T.Color(0x0b1420));
  assert.ok(emissive.r > emissive.b && emissive.b > 0);
});

test("the shaders of three still have the places that the paving extends", () => {
  const { paving, root } = setup();
  paving.follow({ x: 0, z: 0 });
  const compiled = root().children.map(({ material }) => {
    const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    material.onBeforeCompile(shader);
    return shader;
  });
  assert.match(compiled[0].vertexShader, /vStreet=position/);
  assert.match(compiled[0].fragmentShader, /uniform sampler2D streetField/);
  assert.match(compiled[0].fragmentShader, /diffuseColor\.a\*=shown/);
  assert.equal(compiled[0].uniforms.streetField.value.image.width, FIELD);
  for (const { fragmentShader } of compiled) {
    assert.match(fragmentShader, /smoothstep\(\d+\.,\d+\.,length\(vViewPosition\)/);
    assert.match(fragmentShader, /totalEmissiveRadiance\*=diffuseColor/);
  }
});
