import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { COARSE, FINE, createFocusGround, focusUniforms, footprint } from "#engine/focus-ground.js";

const UNIT = 150;
function look(camera, x, z, span) {
  camera.left = -span / 2;
  camera.right = span / 2;
  camera.top = span / 2;
  camera.bottom = -span / 2;
  camera.updateProjectionMatrix();
  camera.position.set(x, 40, z + 40);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
}
function setup(compact = false) {
  const seen = { draws: [], disposed: 0, frames: 0, canvases: [] };
  const uniforms = focusUniforms();
  const focus = createFocusGround({
    uniforms,
    unit: UNIT,
    compact,
    ground: () => 0,
    context(width, height) {
      const canvas = { width, height };
      seen.canvases.push(canvas);
      return { canvas };
    },
    texture(canvas) {
      const map = new T.CanvasTexture(canvas);
      map.addEventListener("dispose", () => seen.disposed++);
      return map;
    },
    draw: (ctx, rect) => seen.draws.push(rect),
    invalidate: () => seen.frames++,
  });
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  return { seen, uniforms, focus, camera };
}

test("nothing is taken for a crop before the first one", () => {
  // The shader goes by the last number, which three.js would have start at 1.
  assert.deepEqual(focusUniforms().focusRect.value.toArray(), [0, 0, 0, 0]);
});

test("the footprint follows the tilt and the height of the ground", () => {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  look(camera, 3, -5, 2);
  const flat = footprint(camera, () => 0);
  assert.ok(Math.abs(flat.x - 3) < 1e-4 && Math.abs(flat.z + 5) < 1e-4);
  assert.ok(Math.abs(flat.w - 2) < 1e-4);
  assert.ok(Math.abs(flat.d - 2 * Math.SQRT2) < 1e-4);
  assert.ok(Math.abs(footprint(camera, () => 0.5).z + 4.5) < 1e-4);
});

for (const compact of [false, true])
  test(`one bounded crop, painted once at rest, ${compact ? "phone" : "desktop"}`, (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { seen, uniforms, focus, camera } = setup(compact);
    const pixels = compact ? 1024 : 2048;
    for (let i = 0; i < 10; i++) {
      look(camera, i * 0.1, 0, 1);
      focus.update(camera);
      t.mock.timers.tick(16);
    }
    assert.equal(seen.draws.length, 0, "nothing while moving");
    assert.ok(focus.waiting(), "a picture would come too early");
    t.mock.timers.tick(1000);
    assert.equal(seen.frames, 1);
    assert.ok(focus.waiting(), "until it is painted");
    focus.update(camera);
    assert.ok(!focus.waiting());
    assert.equal(seen.draws.length, 1);
    const [x, z, w, d] = seen.draws[0];
    assert.ok(Math.abs(x + w / 2 - 0.9) < 1e-4 && Math.abs(z + d / 2) < 1e-4);
    const metres = (w * UNIT) / pixels;
    assert.ok(metres >= FINE - 1e-6 && metres <= COARSE + 1e-6, `${metres} m per pixel`);
    assert.deepEqual(uniforms.focusRect.value.toArray(), seen.draws[0]);

    for (let i = 0; i < 5; i++) focus.update(camera);
    t.mock.timers.tick(5000);
    assert.deepEqual([seen.frames, seen.draws.length], [1, 1], "asleep at rest");

    look(camera, 0.92, 0, 1);
    focus.update(camera);
    t.mock.timers.tick(1000);
    assert.equal(seen.frames, 1, "a nudge stays on the crop");

    look(camera, 9, 4, 1);
    focus.update(camera);
    t.mock.timers.tick(1000);
    focus.update(camera);
    assert.equal(seen.draws.length, 2);
    assert.equal(seen.canvases.length, 1, "the same pixels again");
    assert.deepEqual([seen.canvases[0].width, seen.canvases[0].height], [pixels, pixels]);
    assert.equal(seen.disposed, 0);

    look(camera, 9, 4, 12);
    focus.update(camera);
    t.mock.timers.tick(1000);
    assert.equal(seen.disposed, 1);
    assert.equal(seen.canvases[0].width, 0);
    assert.equal(uniforms.focusMap.value, null);
    assert.equal(uniforms.focusRect.value.w, 0);
    assert.equal(seen.frames, 2, "no crop from afar");
  });

test("a walk frees the crop and drops one that is due", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { seen, focus, camera } = setup();
  look(camera, 0, 0, 1);
  focus.update(camera);
  focus.update(new T.PerspectiveCamera());
  t.mock.timers.tick(1000);
  assert.equal(seen.frames, 0);
  focus.update(camera);
  t.mock.timers.tick(1000);
  focus.update(camera);
  assert.equal(seen.draws.length, 1);
  focus.update(new T.PerspectiveCamera());
  assert.equal(seen.disposed, 1);
});
