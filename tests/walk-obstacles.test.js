// Street furniture of the close-ups as obstacles of a walk, last on the example town.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createObstacles, createWalk } from "#engine/walk.js";
import { createWalkPath, METRES } from "#engine/walk-path.js";
import { disposeNear } from "#engine/near-cache.js";

const m = (metres) => metres / METRES;
const flat = () => 0;
// A street to the north. Its eastern walking line is 3.6 m from the middle.
const map = {
  roads: [{ kind: "minor", w: 6, bridge: false, p: [[0, 3], [0, -3]] }],
  buildings: [],
};
const post = (x, z, more) => ({
  x: m(x), z: m(z), y: 0, ex: 1, ez: 0, along: 0, across: 0, radius: 0.2, ...more,
});
function closeUp(group, ...posts) {
  const near = new T.Group();
  near.userData.posts = posts;
  group.add(near);
  return near;
}
function setup(...posts) {
  const group = new T.Group();
  const near = closeUp(group, ...posts);
  const obstacles = createObstacles(group);
  obstacles.refresh();
  return { group, near, obstacles, path: createWalkPath(map, flat, obstacles) };
}
/** Whether the middle of a post is close before a spot. */
function blocksView({ x, z, yaw }, o) {
  const dx = (o.x - x) * METRES,
    dz = (o.z - z) * METRES;
  const ahead = -Math.sin(yaw) * dx - Math.cos(yaw) * dz,
    aside = Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz);
  return ahead > 0 && ahead < 10 && aside < 0.7;
}

test("a walk starts a few metres on when a post stands before it", () => {
  const free = setup().path.start(m(3.6), 0, 0);
  const lamp = post(3.8, -4);
  assert.ok(blocksView(free, lamp));
  const spot = setup(lamp).path.start(m(3.6), 0, 0);
  assert.ok(!blocksView(spot, lamp));
  assert.equal(spot.yaw, free.yaw);
  assert.ok(Math.hypot(spot.x - free.x, spot.z - free.z) * METRES < 10);
  assert.deepEqual(setup(post(-30, 0)).path.start(m(3.6), 0, 0), free, "a distant post changes nothing");
  assert.deepEqual(setup(lamp).path.start(m(3.6), 0, 0), spot, "always the same place");
});

test("a walk starts even where every view is blocked, but never in a post", () => {
  const row = Array.from({ length: 60 }, (_, i) => [post(3.6, 90 - 3 * i), post(-3.6, 90 - 3 * i)]);
  const { path, obstacles } = setup(...row.flat());
  const spot = path.start(m(3.6), 0, 0);
  assert.ok(spot && !obstacles.covered(spot.x, spot.z, 0));
});

test("a walker goes around a post head-on, but not through a shelter", () => {
  for (const frame of [0.1, 0.25, 0.5])
    for (const aside of [-0.3, -0.02, 0, 0.1, 0.5]) {
      const { path } = setup(post(0, 0));
      let at = { x: m(aside), z: m(5), floor: 0 };
      for (let i = 0; i < 40 / frame && at.z > m(-4); i++) {
        at = path.move(at, 0, -m(frame));
        const gap = Math.hypot(at.x, at.z) * METRES - 0.2;
        assert.ok(gap > 0.38, `${gap} m from the post`);
      }
      assert.ok(at.z <= m(-4), `stuck at ${at.z * METRES} from ${aside} with steps of ${frame} m`);
    }
  const { path } = setup(post(0, 0, { along: 12, across: 0.85, radius: 0 }));
  let at = { x: 0, z: m(5), floor: 0 };
  for (let i = 0; i < 600; i++) at = path.move(at, 0, -m(0.1));
  assert.ok(at.z * METRES > 0.85 + 0.38);
});

test("a post that appears around a walker lets them out, one on a bridge above does not count", () => {
  const { path } = setup(post(0, 0));
  assert.ok(path.move({ x: m(0.05), z: 0, floor: 0 }, 0, m(3)).z > m(2.9));
  const above = setup(post(0, 0, { y: 0.06 })).path;
  assert.ok(Math.abs(above.move({ x: 0, z: m(3), floor: 0 }, 0, -m(6)).x) < 1e-9);
});

test("the posts of a retired close-up go with it", () => {
  const { group, near, obstacles } = setup(post(0, 0));
  assert.equal(obstacles.update(), false, "nothing new");
  assert.ok(obstacles.covered(0, 0, 0));
  disposeNear(near, new Set());
  closeUp(group, post(9, 0));
  assert.ok(obstacles.update());
  assert.ok(!obstacles.covered(0, 0, 0) && obstacles.covered(m(9), 0, 0));
  obstacles.clear();
  assert.ok(!obstacles.covered(m(9), 0, 0));
});

test("a close-up that arrives after the start moves only a walker who has not stirred", () => {
  class Node extends EventTarget {
    style = { setProperty() {} };
  }
  for (const stirs of [false, true]) {
    const parts = {},
      element = new Node(),
      host = new EventTarget(),
      scene = new T.Scene(),
      group = new T.Group();
    element.querySelector = (name) => (parts[name] ??= new Node());
    scene.add(group);
    const walk = createWalk({ element, host, scene, group, map, ground: flat });
    walk.enter({ x: m(3.6), z: 0 });
    walk.update(1 / 60, 800, 600);
    const key = (type) => host.dispatchEvent(Object.assign(new Event(type), { code: "KeyW" }));
    if (stirs) {
      key("keydown");
      walk.update(1 / 60, 800, 600);
      key("keyup");
    }
    const before = walk.position;
    const lamp = post(3.8, -4);
    closeUp(group, lamp);
    assert.equal(walk.update(1 / 60, 800, 600), !stirs);
    if (stirs) assert.deepEqual(walk.position, before);
    else {
      assert.ok(!blocksView({ ...walk.position, yaw: 0 }, lamp));
      assert.ok(Math.abs(walk.camera.position.z - walk.position.z) < 1e-9);
    }
    assert.equal(walk.moving, false);
    walk.exit();
  }
});
