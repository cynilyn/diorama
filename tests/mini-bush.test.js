import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { BUSH, makeBush, thicket } from "#engine/mini-bush.js";
import { PLAIN_UV } from "#engine/mini-leaf.js";

const shapes = [{}, { compact: true }, { small: true }].map((options) => [options, makeBush(options)]);

test("a shrub is cheap, and far cheaper for wide views", () => {
  const triangles = shapes.map(([, g]) => g.index.count / 3);
  assert.ok(triangles[0] <= 72 && triangles[1] < triangles[0] && triangles[2] <= 15, String(triangles));
});

test("every shape stands on the ground and has the size of a shrub", () => {
  for (const [options, g] of shapes) {
    g.computeBoundingBox();
    const { min, max } = g.boundingBox,
      name = JSON.stringify(options);
    // Clear corners of a card may reach into the ground.
    assert.ok(min.y > -0.7 * BUSH && min.y <= 0, `${name}: foot at ${min.y}`);
    assert.ok(max.y > 0.8 * BUSH && max.y < 2.1 * BUSH, `${name}: top at ${max.y}`);
    assert.ok(max.x - min.x > 1.5 * BUSH && max.x - min.x < 3.2 * BUSH, `${name}: ${max.x - min.x} wide`);
    const { normal, color, uv } = g.attributes;
    for (let i = 0; i < normal.count; i++) {
      assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-3);
      assert.ok(color.getX(i) > 0.2 && color.getX(i) < 1.4);
      assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
    }
  }
});

test("the heart faces outward, and only the shape for close views wears leaves", () => {
  for (const [{ small }, g] of shapes) {
    const { position, normal, uv } = g.attributes,
      [a, b, c, n] = [0, 1, 2, 3].map(() => new T.Vector3());
    let leaves = 0;
    for (let i = 0; i < g.index.count; i += 3) {
      const ids = [0, 1, 2].map((k) => g.index.getX(i + k));
      if (Math.abs(uv.getX(ids[0]) - PLAIN_UV[0]) > 1e-6) {
        leaves++;
        continue;
      }
      [a, b, c].forEach((p, k) => p.fromBufferAttribute(position, ids[k]));
      b.sub(a).cross(c.sub(a));
      n.set(0, 0, 0);
      for (const k of ids) n.add(c.fromBufferAttribute(normal, k));
      assert.ok(b.dot(n) > 0, "turned inside out");
    }
    assert.equal(leaves > 0, !small);
  }
});

test("a thicket puts every shrub in its place, in its size and color", () => {
  const color = new T.Color("#47783a"),
    shrubs = [[1, 0.5, 2, 0.008, color, 0.4, 1], [3, 0.2, 4, 0.012, color, 2, 1.2]],
    mesh = thicket(shrubs, shapes[0][1], new T.MeshLambertMaterial());
  assert.equal(thicket([], shapes[0][1], null), null);
  assert.equal(mesh.count, 2);
  const m = new T.Matrix4(), p = new T.Vector3(), size = new T.Vector3(), own = new T.Color();
  shrubs.forEach(([x, y, z, r, , , tall], i) => {
    mesh.getMatrixAt(i, m);
    m.decompose(p, new T.Quaternion(), size);
    assert.ok(p.distanceTo(new T.Vector3(x, y, z)) < 1e-6);
    assert.ok(Math.abs(size.x - r / BUSH) < 1e-6 && Math.abs(size.y - (r / BUSH) * tall) < 1e-6);
    mesh.getColorAt(i, own);
    assert.ok(own.g > own.r && own.g > own.b && Math.abs(own.g / color.g - 1) < 0.2);
  });
});
