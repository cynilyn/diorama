import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { PART } from "#engine/foliage-detail.js";
import { crowns, foliageMaterial, leaves, masses, treeLook, urbanTree } from "#engine/urban-trees.js";

const tree = urbanTree(false);
const { position, normal, color, leaf } = tree.attributes;
const at = (attribute, i) => new T.Vector3().fromBufferAttribute(attribute, i);
const CROWN = masses.reduce((sum, [n, , , , , closed]) => sum + n * (closed ? 12 : 9), 0);

test("a tree stays cheap, cheaper on phones, and its body inside the old bounds", () => {
  assert.ok(position.count / 3 <= 72);
  assert.ok(urbanTree(true).attributes.position.count / 3 <= 60);
  let reach = 0,
    low = Infinity,
    high = -Infinity;
  for (let i = 0; i < position.count; i++) {
    const p = at(position, i);
    assert.ok(Number.isFinite(p.x + p.y + p.z));
    assert.ok(Math.abs(at(normal, i).length() - 1) < 1e-6);
    // The corners of a spray are cut away; see foliage-detail.test.js.
    if (leaf.getZ(i) === PART.spray) continue;
    reach = Math.max(reach, Math.hypot(p.x, p.z));
    low = Math.min(low, p.y);
    high = Math.max(high, p.y);
  }
  assert.ok(reach <= 1 && reach > 0.9, `reach ${reach}`);
  assert.ok(low >= -0.2 && low <= -0.14, `foot ${low}`);
  assert.ok(high <= 2.88 && high > 2.45, `top ${high}`);
});

test("every triangle faces the way its normals do", () => {
  for (let i = 0; i < position.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(position, i + k));
    const face = b.sub(a).cross(c.sub(a));
    assert.ok(face.length() > 1e-4, `triangle ${i / 3} has an area`);
    const mean = [0, 1, 2].reduce((n, k) => n.add(at(normal, i + k)), new T.Vector3());
    assert.ok(face.dot(mean) > 0, `triangle ${i / 3} is turned inside out`);
  }
});

test("open backs and branch tips are hidden inside the main mass", () => {
  const [, , , radius, tall] = masses[0];
  const middle = new T.Vector3(0, 1.72, 0);
  // An icosahedron holds a sphere of 0.79 of its radius.
  const inside = (p) => {
    p.sub(middle).divideScalar(radius);
    return Math.hypot(p.x, p.y / tall, p.z) < 0.79;
  };
  let first = masses[0][0] * 12;
  for (const [sides] of masses.slice(1)) {
    for (let i = 0; i < sides; i++)
      assert.ok(inside(at(position, first + i * 9 + 4)), "an open back shows");
    first += sides * 9;
  }
  assert.equal(first, CROWN);
  for (let i = CROWN + 2; leaf.getZ(i) === PART.bark; i += 3)
    assert.ok(inside(at(position, i)), "a branch sticks out");
});

test("bark is brown and crowns are green under every leaf color", () => {
  const bark = at(color, CROWN),
    under = leaves.reduce((sum, c) => sum.add(c), new T.Color(0, 0, 0)).multiplyScalar(1 / leaves.length);
  // The shader puts the mean leaf below the bark, so that no leaf color tints it.
  const [r, g, b] = [under.r * bark.x, under.g * bark.y, under.b * bark.z];
  assert.ok(r > g && g > b && r > 0.12 && r < 0.36, `bark ${[r, g, b]}`);
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert,
    shader = { uniforms: {}, vertexShader, fragmentShader };
  foliageMaterial().onBeforeCompile(shader);
  const [, tint] = shader.vertexShader.match(/if\(color\.r>color\.g\)vColor\.rgb=color\.rgb\*vec3\(([\d.,]+)\)/);
  under.toArray().forEach((v, k) => assert.ok(Math.abs(v - Number(tint.split(",")[k])) < 1e-3));
  for (const leaf of crowns) {
    // The seasons recolor what is greener than this and leave the bark alone.
    assert.ok(leaf.g - Math.max(leaf.r, leaf.b) > 0.08);
  }
  const mean = (list) => list.reduce((sum, c) => sum + c.g, 0) / list.length;
  assert.ok(Math.abs(mean(crowns) - mean(leaves)) < 1e-9, "close-ups match the far canopy");
});

test("trees along a road match, and no two are quite the same", () => {
  const tints = Array.from({ length: 200 }, (_, i) => (i * 0.6180339) % 1);
  for (const stand of [0, 0.31, 0.77, 0.9999]) {
    const row = tints.map((tint) => treeLook(tint, stand));
    assert.equal(new Set(row.map((t) => t.leaf)).size, 1);
    const heights = row.map((t) => t.height);
    assert.ok(Math.max(...heights) - Math.min(...heights) <= 0.1);
    assert.ok(new Set(heights).size > 100);
  }
  const wild = tints.map((tint) => treeLook(tint));
  assert.equal(new Set(wild.map((t) => t.leaf)).size, leaves.length);
  for (const { height, depth, shade } of wild) {
    assert.ok(height >= 0.85 && height <= 1.25);
    assert.ok(depth > 0.85 && depth <= 1);
    assert.ok(Math.abs(shade - 1) <= 0.0601);
  }
});

test("the small tree is as large as the full one, for less than half of its triangles", () => {
  const [full, small] = [urbanTree(false), urbanTree(false, true)];
  assert.ok(small.attributes.position.count < full.attributes.position.count * 0.5);
  assert.deepEqual(Object.keys(small.attributes).sort(), Object.keys(full.attributes).sort(), "one material draws both");
  // The crowns alone: the corners of a spray are cut away, so they say nothing of its size.
  const size = ({ attributes: { position, leaf } }) => {
    const box = new T.Box3();
    for (let i = 0; i < position.count; i++)
      if (leaf.getZ(i) === PART.crown) box.expandByPoint(at(position, i));
    return box.getSize(new T.Vector3());
  };
  const [large, little] = [size(full), size(small)];
  assert.ok(Math.abs(little.y / large.y - 1) < 0.1, `height ${little.y} of ${large.y}`);
  const area = (little.x * little.z) / (large.x * large.z);
  assert.ok(area > 0.75 && area < 1.1, `spread ${area}`);
  const { leaf } = small.attributes,
    parts = new Set(Array.from({ length: leaf.count }, (_, i) => leaf.getZ(i)));
  assert.deepEqual([...parts].sort(), [PART.bark, PART.crown, PART.branch], "branches stand in winter");
});
