// Streams the detail of a map, on a canvas that draws nothing, and checks
// what a phone builds in one update, what it leaves out and when it asks for frames.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const own = {
      canvas,
      createImageData: pixels,
      getImageData: (x, y, w, h) => pixels(w, h),
      createPattern: () => ({ setTransform() {} }),
    };
    const context = new Proxy(own, {
      get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })),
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
const { addRegion, loadRegion } = await import("#engine/region.js");
const { weedShrubs } = await import("#engine/land-detail.js");
const { inside } = await import("#engine/block-paving.js");

function open(compact) {
  phone = compact;
  const region = addRegion(new T.Scene());
  const fixed = new Set(region.group.children);
  const terrain = region.group.children.filter(
    (o) => o.material?.emissiveMap && o.geometry.attributes.uv,
  );
  const plain = terrain[0].material;
  const camera = new T.OrthographicCamera(-4, 4, 6, -6, -70, 220);
  return {
    region, camera, terrain,
    nears: () => region.group.children.filter((o) => !fixed.has(o)),
    sharp: () => terrain.filter((o) => o.material !== plain).length,
    aim(x, z, el, az = 0.4) {
      const at = new T.Vector3(x, 0.8, z);
      camera.position.setFromSphericalCoords(58, Math.PI / 2 - el, az).add(at);
      camera.lookAt(at);
      camera.updateMatrixWorld();
    },
    settle() {
      const answers = [];
      // Each update has 7 ms, so a busy computer needs many more of them than an idle one.
      do answers.push(region.update(camera, 0));
      while (answers.at(-1) && answers.length < 3000);
      assert.equal(answers.at(-1), false, "the view settles");
      return answers;
    },
  };
}

test("a phone builds geometry or sharpens ground in one update, never both", () => {
  const map = open(true);
  map.aim(0, 0, 0.96);
  let built = 0,
    sharp = 0;
  for (let n = 0; map.region.update(map.camera, 0); n++) {
    assert.ok(n < 3000, "the view settles");
    const more = map.nears().length - built + (map.sharp() - sharp);
    assert.ok(more <= 1, `${more} steps at once`);
    built = map.nears().length;
    sharp = map.sharp();
  }
  assert.ok(built > 0);
  assert.equal(sharp, Math.min(built, 8));
});
test("shrubs stand on open country, and not in the fields or towns beside it", () => {
  const { areas } = loadRegion(),
    used = (x, z) => areas.some(({ box, rings }) =>
      x > box[0] && x < box[1] && z > box[2] && z < box[3] && inside(rings, [x, z])),
    spot = (x, z) => x.toFixed(3) + "," + z.toFixed(3),
    painted = new Map(weedShrubs([-36, -44, 72, 92], () => true).map(([x, z]) => [spot(x, z), [x, z]]));
  for (const compact of [false, true]) {
    const map = open(compact);
    map.aim(0, -14, 0.96);
    map.settle();
    const at = new T.Matrix4();
    let wild = 0;
    for (const near of map.nears())
      for (const mesh of near.userData.thickets)
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, at);
          const place = painted.get(spot(at.elements[12], at.elements[14]));
          if (!place) continue;
          wild++;
          assert.ok(!used(...place), `a shrub on land in use at ${place}`);
        }
    assert.ok(wild > (compact ? 100 : 500), `${wild} shrubs`);
    map.region.forget();
  }
});
test("a close-up that leaves the view half built does not keep others waiting", (t) => {
  let now = 0;
  const clock = t.mock.method(performance, "now", () => (now += 10));
  const map = open(true);
  map.aim(0, 25, 0.96);
  for (let n = 0; n < 8; n++) assert.ok(map.region.update(map.camera, 0));
  assert.equal(map.nears().length, 0, "still in the middle of the first");
  clock.mock.restore();
  map.aim(0, -25, 0.96);
  map.settle();
  assert.ok(map.nears().length > 0);
  // It starts again once it is wanted.
  const there = map.nears().length;
  map.aim(0, 25, 0.96);
  map.settle();
  assert.ok(map.nears().length > there);
});
test("from afar a phone details the middle of the view, a desktop all of it", (t) => {
  const counts = [true, false].map((compact) => {
    const map = open(compact);
    // A portrait phone, 24 units tall
    Object.assign(map.camera, { left: -6, right: 6, top: 12, bottom: -12 });
    map.camera.updateProjectionMatrix();
    map.aim(0, 0, 0.75);
    map.settle();
    const shown = map.nears().filter((o) => o.visible);
    const vertices = shown.flatMap((o) => o.children).reduce(
      (sum, { geometry, count = 1 }) => sum + geometry.attributes.position.count * count, 0,
    );
    if (compact) assert.equal(map.sharp(), shown.length, "every one on sharp ground");
    t.diagnostic(`${compact ? "phone" : "desktop"}: ${shown.length} close-ups, ${vertices} vertices`);
    return shown.length;
  });
  assert.equal(counts[0], 8);
  assert.ok(counts[1] > 8);
});
