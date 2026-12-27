import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { reachesInto, reachOf } from "#engine/chunk-reach.js";

const bounds = new T.Box3(new T.Vector3(0, -0.2, 0), new T.Vector3(1, 5, 1)),
  noon = new T.Vector2(0, 0),
  low = new T.Vector2(1, -0.5);
/** What an upright camera sees of the ground around x, z, `half` units to each side. */
function over(x, z, half) {
  const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 50);
  camera.up.set(0, 0, -1);
  camera.position.set(x, 20, z);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
}

test("a chunk reaches as far as its buildings, and stays as it was itself", () => {
  const { box, high } = reachOf(bounds, [{ box: [0.8, 1.3, 0.4, 0.6], h: 20 }, { box: [-0.2, 0.1, 0.2, 0.3], h: 8 }], 0.01);
  assert.ok(box.max.x > 1.3 && box.max.x < 1.4 && box.min.x < -0.2 && box.min.x > -0.3);
  assert.ok(box.max.z > 1 && box.max.z < 1.1, "and a little for the crowns of the trees");
  assert.equal(high, 0.2);
  assert.equal(bounds.max.x, 1);
  assert.equal(reachOf(bounds, [], 0.01).high, 0);
});

test("it is in view while any of a building or of its shadow is", () => {
  const school = reachOf(bounds, [{ box: [0.8, 1.3, 0.4, 0.6], h: 20 }], 0.01),
    bare = reachOf(bounds, [], 0.01);
  const seen = (reach, x, z, sun) => reachesInto(over(x, z, 0.05), reach, sun);
  assert.ok(seen(school, 1.25, 0.5, noon) && !seen(bare, 1.25, 0.5, noon));
  assert.ok(!seen(school, 1.5, 0.5, noon) && seen(school, 1.5, 0.5, low), "its shadow falls to the east");
  assert.ok(!seen(school, -0.2, 0.5, low), "and not to the west");
  assert.ok(seen(school, 0.5, -0.15, low), "but to the north");
  assert.ok(!seen(school, 1.7, 0.5, low));
});
