// Pans across a map, on a canvas that draws nothing, and checks that
// close-ups are retired, stay complete where they are seen and come back unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { disposeNear, makeRoom, sizeOf } from "#engine/near-cache.js";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
const tones = new Set(); // of all that is painted
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const own = {
      canvas,
      createImageData: pixels,
      // Lawn everywhere on the mask of the whole map, so that every chunk plants trees, and
      // paving on the smaller one of its yards, so that it lays out beds.
      getImageData(x, y, w, h) {
        const image = pixels(w, h),
          [r, g, b, a] = w > 1000 ? [0, 255, 0, 0] : [203, 193, 176, 255];
        for (let i = 0; i < image.data.length; i += 4) image.data.set([r, g, b, a], i);
        return image;
      },
      createPattern: () => ({ setTransform() {} }),
    };
    const context = new Proxy(own, {
      get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })),
      set: (o, key, value) => {
        if (key === "fillStyle") tones.add(value);
        o[key] = value;
        return true;
      },
    });
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
let phone = false;
globalThis.window = {
  matchMedia: () => ({ matches: phone }),
  navigator: { userAgent: "" },
};
const { addRegion } = await import("#engine/region.js");

/** Counts the dispose events of anything that has them. */
function watch(target) {
  const seen = { count: 0 };
  target.addEventListener("dispose", () => seen.count++);
  return seen;
}
function closeUp(shape, material) {
  const near = new T.Group();
  near.add(new T.Mesh(new T.BufferGeometry(), material), new T.InstancedMesh(shape, material, 2));
  return near;
}

test("disposal frees a close-up's own buffers and nothing that is shared", () => {
  const shape = new T.BufferGeometry(),
    material = new T.MeshLambertMaterial(),
    parent = new T.Group(),
    near = closeUp(shape, material);
  parent.add(near);
  const [mesh, trees] = near.children;
  const own = watch(mesh.geometry),
    instances = watch(trees),
    common = [watch(shape), watch(material)];
  disposeNear(near, new Set([shape]));
  assert.equal(own.count, 1);
  assert.equal(instances.count, 1);
  assert.deepEqual(common.map((c) => c.count), [0, 0]);
  assert.equal(parent.children.length, 0);
  assert.equal(near.children.length, 0);
});

test("the least recently used close-ups go first, never one of this tick", () => {
  const make = (used) => ({ used, near: new T.Group() });
  const chunks = [5, 2, 9, 1, 9].map(make);
  chunks.push({ used: 0, near: null });
  assert.equal(makeRoom(chunks, 6, 9, new Set()), 0, "there is room already");
  assert.equal(makeRoom(chunks, 4, 9, new Set()), 2);
  assert.deepEqual(chunks.map((c) => Boolean(c.near)), [true, false, true, false, true, false]);
  assert.equal(makeRoom(chunks, 1, 9, new Set()), 1);
  assert.deepEqual(chunks.filter((c) => c.near).map((c) => c.used), [9, 9]);
});

test("heavy close-ups go before there are too many of them", () => {
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(new Array(30_000).fill(0), 3));
  const make = (used) => {
    const near = new T.Group(),
      g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(new Array(3000).fill(0), 3)); // 12 kB
    near.add(new T.Mesh(g), new T.Mesh(shape));
    // A cell of the same buffer costs nothing more.
    const cell = new T.BufferGeometry();
    cell.setAttribute("position", g.attributes.position);
    near.add(new T.Mesh(cell));
    return { used, near };
  };
  const chunks = [5, 2, 9, 1, 9].map(make),
    shared = new Set([shape]);
  assert.equal(sizeOf(chunks[0].near, shared), 12_000);
  assert.equal(makeRoom(chunks, 9, 9, shared, 60_000), 0);
  assert.equal(makeRoom(chunks, 9, 9, shared, 40_000), 2);
  assert.deepEqual(chunks.map((c) => Boolean(c.near)), [true, false, true, false, true]);
  assert.equal(makeRoom(chunks, 9, 9, shared, 10), 1, "what is in view stays, however heavy");
});

// The public map had its near ground blurred for months, as only the local viewer painted the crop
// of focus-ground.js. This is the map without parcels.
test("the ground of a near view is painted sharply", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  phone = false;
  const region = addRegion(new T.Scene());
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  camera.position.set(0, 60, 0);
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  while (region.update(camera, 0));
  assert.ok(region.waiting(), "a crop is due once the camera rests");
  t.mock.timers.tick(1000);
  region.update(camera, 0);
  assert.ok(!region.waiting(), "and painted in the next frame");
  region.forget();
});
