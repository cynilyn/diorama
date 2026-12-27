import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { createSunFocus } from "#engine/sun-focus.js";

const low = 0,
  high = 3.2;
function setup() {
  const sun = new T.DirectionalLight();
  sun.position.set(-18, 22, 13);
  Object.assign(sun.shadow.camera, {
    left: -64, right: 64, top: 64, bottom: -64, near: -90, far: 170,
  });
  sun.shadow.mapSize.setScalar(3072);
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.03;
  const shadowMap = { needsUpdate: false };
  const focus = createSunFocus({ sun, shadowMap, low, high });
  const camera = new T.OrthographicCamera(-50, 50, 28, -28, -70, 220);
  function look(x, z, zoom, el = 0.8, az = 0.4) {
    const center = new T.Vector3(x, 0.8, z);
    camera.position.setFromSphericalCoords(58, Math.PI / 2 - el, az).add(center);
    camera.lookAt(center);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  /** Whether this frame draws the shadow map. */
  function step() {
    shadowMap.needsUpdate = false;
    focus.update(camera);
    return shadowMap.needsUpdate;
  }
  return { sun, focus, camera, look, step };
}
const state = ({ position, target, shadow }) => {
  const { left, right, top, bottom, near, far } = shadow.camera;
  return [
    ...position, ...target.position, left, right, top, bottom, near, far,
    shadow.bias, shadow.normalBias,
  ];
};
const same = (a, b) =>
  a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-9, `${i}: ${n} ${b[i]}`));
/** Coordinates of a point in the shadow map, as three.js computes them. */
function shade(sun, point) {
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  sun.shadow.updateMatrices(sun);
  return point.clone().applyMatrix4(sun.shadow.matrix);
}

test("the overview keeps its framing", () => {
  const { sun, look, step } = setup();
  const before = state(sun);
  look(0, 2, 1);
  assert.equal(step(), false);
  same(state(sun), before);
});

test("a close view gets fine shadows over all ground in view", () => {
  for (const [zoom, el] of [[4, 0.8], [18, 0.6], [144, 0.8], [360, 1.2]]) {
    const { sun, camera, look, step } = setup();
    const from = sun.position.clone().sub(sun.target.position);
    look(20, -30, zoom, el);
    assert.equal(step(), true);
    assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(from) < 1e-9);
    assert.ok(sun.shadow.camera.right < 32);
    if (zoom > 100) assert.ok(sun.shadow.camera.right <= 4);
    const forward = camera.getWorldDirection(new T.Vector3());
    for (const a of [-1, 0, 1])
      for (const b of [-1, 0, 1])
        for (const height of [low, high]) {
          const p = new T.Vector3(a, b, 0).unproject(camera);
          p.addScaledVector(forward, (height - p.y) / forward.y);
          // A caster on the way to the sun must be within the map as well.
          const caster = p.clone().addScaledVector(from, (high - p.y) / from.y);
          for (const n of [...shade(sun, p), ...shade(sun, caster)])
            assert.ok(n >= 0 && n <= 1, `${zoom} ${n}`);
        }
  }
});

test("still views and short pans reuse the map, longer ones move by whole texels", () => {
  const { sun, look, step } = setup();
  look(5, 5, 20);
  assert.equal(step(), true);
  assert.equal(step(), false);
  look(5.05, 5, 20);
  assert.equal(step(), false);
  const mark = new T.Vector3(5, 0.5, 5);
  const before = shade(sun, mark);
  look(9, 7, 20);
  assert.equal(step(), true);
  const moved = shade(sun, mark).sub(before).multiplyScalar(3072);
  for (const n of [moved.x, moved.y]) {
    assert.ok(Math.abs(n) > 1);
    assert.ok(Math.abs(n - Math.round(n)) < 1e-3, String(n));
  }
});

test("zooming draws the shadows a few times, not for every frame", () => {
  const { look, step } = setup();
  let drawn = 0;
  const frames = 200;
  for (const way of [1, -1])
    for (let i = 0; i <= frames; i++) {
      const part = way > 0 ? i / frames : 1 - i / frames;
      look(5, 5, 144 ** part);
      if (step()) drawn++;
    }
  assert.ok(drawn > 4 && drawn < 40, String(drawn));
});

test("zooming out and releasing for a walk restore the overview exactly", () => {
  const { sun, focus, look, step } = setup();
  const before = state(sun);
  look(5, 5, 30);
  step();
  look(5, 5, 1);
  assert.equal(step(), true);
  same(state(sun), before);
  look(5, 5, 30);
  step();
  assert.equal(focus.release(), true);
  same(state(sun), before);
  assert.equal(focus.release(), false);
  assert.equal(step(), true, "the map view takes the focus back after a walk");
});

test("the framing follows the sun through the day without turning the light", () => {
  const { sun, look, step } = setup();
  look(5, 5, 30);
  step();
  const direction = new T.Vector3(0.9, 0.3, 0.3).normalize().multiplyScalar(30);
  sun.position.copy(sun.target.position).add(direction);
  assert.equal(step(), true);
  assert.ok(
    sun.position.clone().sub(sun.target.position).distanceTo(direction) < 1e-9,
  );
  assert.equal(step(), false);
});
