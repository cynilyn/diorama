import test from "node:test";
import assert from "node:assert/strict";
import { OrthographicCamera, Vector3 } from "three";

globalThis.window = { matchMedia: () => ({ matches: true }) }; // no easing

const town = await import("#engine/camera.js");
const { default: { sites } } = await import("#town/region.json");
const sizes = [
  [1600, 900],
  [390, 844],
];

function open({ createView }, [clientWidth, clientHeight]) {
  const canvas = { clientWidth, clientHeight, style: {}, addEventListener() {} };
  const camera = new OrthographicCamera();
  const view = createView(canvas, camera);
  view.setRegion(true);
  view.update(0.1);
  return { view, camera };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("a map that is cut out of the ground is shown whole and stays in view", () => {
  for (const size of sizes) {
    const { view, camera } = open(town, size);
    camera.updateMatrixWorld();
    const seen = [];
    for (const x of [-2, 2]) for (const y of [-0.2, 0.55]) for (const z of [-2, 2]) seen.push(new Vector3(x, y, z).project(camera));
    assert.ok(seen.every((q) => Math.abs(q.x) < 1 && Math.abs(q.y) < 1), `${size}`);
    assert.ok(Math.max(...seen.map((q) => Math.abs(q.x))) > 0.6 || Math.max(...seen.map((q) => Math.abs(q.y))) > 0.6, "and not from too far");
    near(view.target.x, 0);
    near(view.target.z, 0);
  }
});

test("zooming out stops before the piece of ground is lost in the page", () => {
  for (const size of sizes) {
    const { view, camera } = open(town, size);
    view.zoomBy(0.01);
    view.update(0.1);
    const { left, right, top, bottom, zoom } = camera,
      [across, down] = [(right - left) / 2 / zoom, (top - bottom) / 2 / zoom / Math.sin(view.target.el)];
    assert.ok(Math.min(across, down) < 12, `${across}, ${down}`);
    assert.ok(across > 2 && down > 2, "but not before all of it is seen");
  }
});

test("every place can be centred above a sheet", () => {
  assert.ok(sites.length > 3);
  const { view } = open(town, sizes[1]);
  for (const { name, x, z } of sites) {
    view.reset();
    view.setInset(0, 420);
    view.inspect({ point: [x, 0, z], size: 1, az: 0.4, el: 0.7 });
    assert.ok(Math.hypot(view.target.x - x, view.target.z - z) < 1e-6, name);
  }
});
