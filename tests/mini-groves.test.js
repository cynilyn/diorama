import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createMiniGroves, HEIGHT, limits, sizes, summerTint } from "#engine/mini-groves.js";
import { foliageMaterial, paintGrove, plantGrove, speciesAt, treeLook, urbanTree } from "#engine/urban-trees.js";

const ground = (x, z) => 0.1 * x + 0.05 * z;
const SCREEN = 800;
const shape = urbanTree(false),
  foliage = foliageMaterial();

/** A close-up grove as region.js plants it, `side` trees each way around x. */
function plant(x0 = 0, side = 40, stand) {
  const list = [];
  for (let i = 0; i < side * side; i++)
    list.push([
      x0 + ((i % side) - side / 2) * 0.15,
      (Math.floor(i / side) - side / 2) * 0.15,
      0.04 + 0.02 * ((i * 0.618) % 1),
      (i * 0.7548) % 1,
      stand,
    ]);
  return grow(list);
}
/** A close-up grove of `[x, z, r, tint, stand]`. */
function grow(list) {
  const mesh = new T.InstancedMesh(shape, foliage, list.length),
    dummy = new T.Object3D();
  list.forEach(([x, z, r, tint, stand, y = ground(x, z)], i) => {
    const look = treeLook(tint, stand);
    dummy.position.set(x, y - r * 0.1, z);
    dummy.rotation.set(0, tint * 40, 0);
    dummy.scale.set(r, r * look.height, r * look.depth);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  plantGrove(mesh, list, true);
  paintGrove(mesh, "summer");
  return mesh;
}
function setup(compact = false) {
  const made = [],
    freed = [];
  const minis = createMiniGroves({
    compact,
    make(options) {
      const g = new T.BoxGeometry(2, HEIGHT, 2).translate(0, HEIGHT / 2, 0);
      made.push(options);
      g.addEventListener("dispose", () => freed.push(options));
      return g;
    },
  });
  return { minis, made, freed };
}
/** Looks down at an angle, `pixels` to the unit. */
function eye(pixels, x = 0, z = 0) {
  const half = SCREEN / 2 / pixels,
    camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 200);
  camera.position.set(x, 40, z + 30);
  camera.lookAt(x, 0, z);
  camera.updateMatrixWorld();
  return camera;
}
const models = (minis, tier = "") =>
  minis.group.children.filter((o) => o.visible && o.name.startsWith(tier));
const total = (list) => list.reduce((sum, o) => sum + o.count, 0);
/** Instances of a grove that differ from how it was planted. */
function hidden(mesh, before) {
  const { array } = mesh.instanceMatrix,
    list = [];
  for (let i = 0; i < mesh.count; i++)
    if (array[i * 16 + 5] !== before[i * 16 + 5]) list.push(i);
  return list;
}

for (const compact of [false, true])
  test(`the most prominent trees are replaced one for one, ${compact ? "phone" : "desktop"}`, () => {
    const { minis, made } = setup(compact),
      grove = plant(),
      before = grove.instanceMatrix.array.slice(),
      most = limits(compact);
    assert.ok(minis.update(eye(1200), [grove], SCREEN));
    const gone = hidden(grove, before);
    assert.equal(total(models(minis, "hero")), most.hero);
    assert.ok(total(models(minis, "middle")) > 0);
    assert.equal(total(models(minis)), gone.length);
    minis.update(eye(300), [grove], SCREEN);
    assert.equal(total(models(minis, "middle")), most.middle, "never more than the budget");
    assert.ok(made.length <= 8 && made.every((o) => o.compact === compact && o.season === "summer"));

    // Each model stands upright on the ground where the hidden tree was.
    const places = new Map(),
      m = new T.Matrix4();
    for (const mesh of models(minis))
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        places.set(`${m.elements[12]},${m.elements[14]}`, { mesh, e: m.elements.slice() });
      }
    const left = hidden(grove, before),
      { seeds } = grove.userData.grove;
    assert.equal(places.size, left.length);
    for (const i of left) {
      const was = before.subarray(i * 16, i * 16 + 16),
        { mesh, e } = places.get(`${was[12]},${was[14]}`);
      for (const k of [0, 2, 5, 8, 10]) assert.equal(e[k], was[k]);
      assert.deepEqual([e[4], e[6]], [0, 0], "without the mark of the species");
      assert.ok(Math.abs(e[13] - ground(e[12], e[14])) < 1e-6);
      const kind = speciesAt(was[12], was[14], seeds[i * 2]);
      assert.ok(mesh.name.endsWith(["pine", "fir", "cherry"].includes(kind) ? kind : "zelkova"));
      const at = grove.instanceMatrix.array.subarray(i * 16, i * 16 + 16);
      assert.deepEqual(at.slice(12), was.slice(12), "a hidden tree keeps its place");
      assert.ok(Math.hypot(...at.subarray(0, 12)) < 1e-4);
    }
  });

test("a tree on a roof garden stays up there as a model", () => {
  const { minis } = setup(),
    roof = ground(0, 0) + 0.1,
    grove = grow([[0, 0, 0.03, 0.4, undefined, roof]]);
  minis.update(eye(1200), [grove], SCREEN);
  const [mesh] = models(minis),
    m = new T.Matrix4();
  mesh.getMatrixAt(0, m);
  assert.ok(Math.abs(m.elements[13] - roof) < 1e-6, `${m.elements[13]} instead of ${roof}`);
});

test("small trees stay, and leaving the view gives every tree back exactly", () => {
  const { minis } = setup(),
    grove = plant(),
    before = grove.instanceMatrix.array.slice();
  assert.equal(minis.update(eye(50), [grove], SCREEN), false);
  assert.equal(minis.update(eye(400), [grove], undefined), false, "without a canvas");
  assert.equal(minis.update(eye(400), [grove], SCREEN), true);
  assert.equal(minis.update(eye(50), [grove], SCREEN), true);
  assert.deepEqual(grove.instanceMatrix.array, before);
  assert.equal(models(minis).length, 0);

  const other = plant(3);
  const own = other.instanceMatrix.array.slice();
  minis.update(eye(300, 1.5), [grove, other], SCREEN);
  assert.ok(hidden(grove, before).length && hidden(other, own).length);
  minis.release(grove);
  assert.deepEqual(grove.instanceMatrix.array, before);
  assert.equal(total(models(minis)), hidden(other, own).length);
  minis.update(eye(300, 1.5), [], SCREEN);
  assert.deepEqual(other.instanceMatrix.array, own);
});

test("a small step changes nothing, and sizes have hysteresis", () => {
  const { minis } = setup(),
    grove = plant(0, 6),
    before = grove.instanceMatrix.array.slice(),
    tallest = Math.max(...[...Array(36).keys()].map((i) => before[i * 16 + 5])) * HEIGHT,
    [enter, leave] = sizes.middle;
  const at = (pixels, x) => minis.update(eye(pixels / tallest, x), [grove], SCREEN);
  assert.equal(at((enter + leave) / 2), false, "not large enough yet");
  assert.equal(at(enter * 1.2), true);
  const { version } = grove.instanceMatrix;
  assert.equal(at(enter * 1.2), false);
  assert.equal(at(enter * 1.2, 0.02), false);
  assert.equal(grove.instanceMatrix.version, version, "nothing to upload");
  at((enter + leave) / 2);
  assert.ok(hidden(grove, before).length > 0, "it stays between the two sizes");
  at(leave * 0.9);
  assert.equal(hidden(grove, before).length, 0);
});

test("once it forgets, a view looks the same whatever was shown before", () => {
  const grove = plant(),
    before = grove.instanceMatrix.array.slice(),
    { minis } = setup();
  const look = (x, z) => {
    minis.update(eye(420, x, z), [grove], SCREEN);
    return hidden(grove, before);
  };
  const first = look(0, 0);
  look(0.35, 0.2);
  assert.notDeepEqual(look(0, 0), first, "The test needs a view that depends on the last one");
  minis.forget();
  assert.deepEqual(hidden(grove, before), [], "Not all trees are back");
  assert.equal(models(minis).length, 0);
  assert.deepEqual(look(0, 0), first);
});

test("models are built one at a time and trees stay until theirs is ready", () => {
  const { minis, made } = setup(),
    grove = plant(),
    before = grove.instanceMatrix.array.slice(),
    camera = eye(1200);
  for (let n = 0, refused = true; refused; n++) {
    assert.ok(n < 8, "it settles");
    const had = made.length;
    let budget = 1;
    refused = false;
    minis.update(camera, [grove], SCREEN, () => (budget ? Boolean(budget--) : !(refused = true)));
    assert.ok(made.length - had <= 1);
    assert.equal(total(models(minis)), hidden(grove, before).length);
  }
  assert.equal(total(models(minis, "hero")), 4);
});

test("seasons replace the models, and winter keeps the bare trees", () => {
  const { minis, made, freed } = setup(),
    grove = plant(0, 40, 0.195), // a row of cherries
    before = grove.instanceMatrix.array.slice(),
    camera = eye(400);
  assert.equal(speciesAt(0, 0, 0.5, 0.195), "cherry");
  minis.update(camera, [grove], SCREEN);
  assert.ok(made.length && made.every((o) => o.species === "cherry"));
  minis.setSeason("spring");
  assert.equal(freed.length, made.length);
  assert.equal(minis.group.children.length, 0);
  assert.deepEqual(grove.instanceMatrix.array, before);
  assert.ok(minis.update(camera, [grove], SCREEN));
  assert.equal(made.at(-1).season, "spring");
  minis.setSeason("winter");
  assert.equal(minis.update(camera, [grove], SCREEN), false);
  assert.deepEqual(grove.instanceMatrix.array, before);
  assert.equal(freed.length, made.length);
});

test("a close-up replaces trees in view, settles, and restores what it caches", async () => {
  const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  globalThis.document = {
    createElement() {
      const canvas = { width: 0, height: 0 };
      const own = {
        canvas,
        createImageData: pixels,
        // Lawn everywhere, so that every chunk plants trees.
        getImageData: (x, y, w, h) => ({ data: pixels(w, h).data.map((_, i) => (i % 4 === 1 ? 255 : 0)) }),
        createPattern: () => ({ setTransform() {} }),
      };
      const context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) });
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
  globalThis.window = { matchMedia: () => ({ matches: true }), navigator: { userAgent: "" } };
  globalThis.innerHeight = SCREEN;
  const { addRegion } = await import("#engine/region.js");
  const { default: data } = await import("#town/region.json");
  const [X0, X1, Z0, Z1] = data.bounds;
  const region = addRegion(new T.Scene()),
    minis = region.group.getObjectByName("mini-groves");
  function visit(i, j) {
    const x = X0 + ((i + 0.5) * (X1 - X0)) / 6,
      z = Z0 + ((j + 0.5) * (Z1 - Z0)) / 10,
      camera = eye(250, x, z);
    for (let n = 0; region.update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  }
  const groves = () => {
    const list = [];
    region.group.traverse((o) => o.userData.grove?.near && list.push(o));
    return list;
  };
  const shrunk = (mesh) => {
    let count = 0;
    for (let i = 0; i < mesh.count; i++) if (mesh.instanceMatrix.array[i * 16 + 5] < 1e-4) count++;
    return count;
  };
  const gone = () => groves().reduce((sum, mesh) => sum + shrunk(mesh), 0),
    most = limits(true);

  visit(0, 0);
  const [first] = groves();
  assert.ok(gone() > 0 && gone() <= most.hero + most.middle);
  assert.equal(total(minis.children), gone());
  visit(5, 9);
  assert.equal(shrunk(first), 0, "a cached grove is whole");
  assert.equal(total(minis.children), gone());
  region.group.userData.setSeason("winter");
  assert.equal(minis.children.length, 0);
  assert.equal(gone(), 0);
  visit(5, 9);
  assert.equal(gone(), 0);
  region.group.userData.setSeason("spring");
  visit(5, 9);
  assert.ok(gone() > 0, "the models return without a move of the camera");
  assert.equal(total(minis.children), gone());
});

/** Where the crowns of the finest trees are on the screen, by their place on the ground. */
function crowns(minis, camera) {
  const list = new Map(),
    m = new T.Matrix4();
  for (const mesh of models(minis, "hero"))
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const e = m.elements,
        p = new T.Vector3(e[12], e[13] + 0.68 * HEIGHT * e[5], e[14]).project(camera);
      list.set(`${e[12]},${e[14]}`, { x: p.x, y: p.y, r: e[5] * camera.projectionMatrix.elements[5] });
    }
  return list;
}

for (const compact of [false, true])
  test(`from above the finest trees follow the center, ${compact ? "phone" : "desktop"}`, () => {
    const { minis } = setup(compact),
      // Equal trees in a row, a third of the half view apart.
      grove = grow([...Array(15).keys()].map((k) => [(k - 7) * 0.11, 0, 0.05, 0.5, 0.195]));
    const look = (x) => {
      const camera = eye(1200, x);
      minis.update(camera, [grove], SCREEN);
      return crowns(minis, camera);
    };
    for (const k of [0, 1, 2, 4]) {
      const now = [...look(k * 0.11).values()];
      assert.equal(now.length, limits(compact).hero);
      assert.ok(now.some((p) => Math.abs(p.x) < 0.01), "the tree at the center is among them");
      if (compact) assert.ok(now.every((p) => Math.abs(p.x) + p.r < 1), "no crown is cut off");
    }
    // Trees that a short pan makes only slightly better do not take over.
    const last = [...look(0.055).keys()].sort();
    for (const x of [0.12, 0.055]) assert.deepEqual([...look(x).keys()].sort(), last);
  });

test("a larger tree at the top edge yields to those at the center", () => {
  const { minis } = setup(true),
    grove = grow([[-0.055, 0, 0.05], [0.055, 0, 0.05], [0, -0.35, 0.065]].map((o) => [...o, 0.5, 0.195]));
  const look = (z) => {
    const camera = eye(1200, 0, z);
    minis.update(camera, [grove], SCREEN);
    return [...crowns(minis, camera).values()];
  };
  assert.ok(look(-0.35).some((p) => Math.abs(p.x) < 0.01), "it is one of the finest in its own view");
  const now = look(0);
  assert.equal(now.length, 2);
  assert.ok(now.every((p) => Math.abs(p.x) > 0.1 && p.y + p.r < 1));
});

test("a model takes over the leaf color of its tree in summer, and only its shade later", () => {
  const { minis } = setup(),
    grove = plant(0, 40, 0.195),
    { seeds } = grove.userData.grove,
    at = grove.instanceMatrix.array,
    m = new T.Matrix4(),
    c = new T.Color(),
    shades = new Map();
  for (let i = 0; i < grove.count; i++)
    shades.set(`${at[i * 16 + 12]},${at[i * 16 + 14]}`, treeLook(seeds[i * 2], seeds[i * 2 + 1]));
  for (const season of ["summer", "spring"]) {
    minis.setSeason(season);
    minis.update(eye(1200), [grove], SCREEN);
    for (const tier of ["hero", "middle"]) {
      assert.ok(total(models(minis, tier)) > 0);
      for (const mesh of models(minis, tier))
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          mesh.getColorAt(i, c);
          const look = shades.get(`${m.elements[12]},${m.elements[14]}`),
            want = season === "summer" ? summerTint(look) : [1, 1, 1];
          c.toArray().forEach((v, k) => assert.ok(Math.abs(v - want[k] * look.shade) < 1e-6, `${season} ${tier}`));
        }
    }
  }
});

test("on a walk the nearest trees in front are the finest", () => {
  const { minis } = setup(),
    grove = plant();
  const camera = new T.PerspectiveCamera(62, 1.5, 0.0015, 50);
  camera.position.set(0.07, 0.02, 0.07);
  camera.lookAt(0.07, 0.02, -3);
  assert.ok((camera.updateMatrixWorld(), minis.update(camera, [grove], SCREEN)));
  const heroes = models(minis, "hero"),
    m = new T.Matrix4();
  assert.equal(total(heroes), 4);
  for (const mesh of heroes)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      assert.ok(m.elements[14] < 0.07 && m.elements[14] > -1, `${m.elements[14]}`);
    }
});
