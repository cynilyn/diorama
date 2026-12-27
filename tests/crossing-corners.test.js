// Bollards and aprons at the crossings of every chunk of the example town.
import test from "node:test";
import assert from "node:assert/strict";

// A canvas that draws nothing, as in near-cache.test.js.
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      {
        canvas,
        createImageData: pixels,
        getImageData: (x, y, w, h) => pixels(w, h),
        createPattern: () => ({ setTransform() {} }),
      },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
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
globalThis.window = {
  matchMedia: () => ({ matches: false }),
  navigator: { userAgent: "" },
};
const { MeshLambertMaterial, PerspectiveCamera, Scene } = await import("three");
const { addRegion, regionGround: ground, loadRegion } = await import("#engine/region.js");
const { createRegionalModels } = await import("#engine/regional-models.js");
const { addCrossingCorners, BOLLARD } = await import("#engine/crossing-corners.js");
const { default: region } = await import("#town/region.json");
const { default: streets } = await import("#town/streets.json");

const SIZE = [12, 9.2]; // metres that a walker keeps from posts, as in walk.js
const map = loadRegion();
const { occupied, cleared } = createRegionalModels(ground, new MeshLambertMaterial());
const reserved = (x, z, metres) => occupied(x, z, metres) || cleared(x, z);

/** Keeps every vertex that is pushed. */
class Batch {
  position = [];
  normal = [];
  index = [];
  push(x, y, z, nx, ny, nz, tone) {
    assert.ok([x, y, z, nx, ny, nz, tone.r].every(Number.isFinite));
    this.normal.push([nx, ny, nz]);
    return this.position.push(x, y, z) / 3 - 1;
  }
  add() {} // walls of shelters and posts, which nobody looks at here
}
const [X0, X1, Z0, Z1] = region.bounds;
const chunks = [];
for (let z = Z0; z < Z1 - 1; z += SIZE[1])
  for (let x = X0; x < X1 - 1; x += SIZE[0]) {
    const roads = map.roads.filter(
      ({ box: b }) => b[0] < x + SIZE[0] && b[1] > x && b[2] < z + SIZE[1] && b[3] > z,
    );
    chunks.push({ x, z, roads });
  }
test("the close-ups of the region pass the bollards on to a walk", (t) => {
  const made = addRegion(new Scene()),
    camera = new PerspectiveCamera(45, 1, 0.1, 500);
  const [x, z] = streets.crossings[0];
  camera.position.set(x, 12, z + 6);
  camera.lookAt(x, 0, z);
  for (let n = 0; made.update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  const posts = made.group.children.flatMap(({ userData }) => userData.posts ?? []);
  const bollards = posts.filter(({ radius }) => radius === BOLLARD.radius);
  t.diagnostic(`${bollards.length} bollards among ${posts.length} posts`);
  assert.ok(bollards.length > 0);
});

test("a chunk without crossings gets nothing, and others are always the same", () => {
  const street = { posts: [], covered: () => false },
    draw = (chunk) => {
      const batch = new Batch();
      addCrossingCorners(batch, chunk, map, ground, false, street, reserved);
      return batch.position;
    };
  assert.equal(draw({ x: 9000, z: 9000, roads: [] }).length, 0);
  const [[u, v]] = streets.crossings;
  const chunk = chunks.find(({ x, z }) => u >= x && u < x + SIZE[0] && v >= z && v < z + SIZE[1]);
  assert.deepEqual(draw(chunk), draw(chunk));
});
