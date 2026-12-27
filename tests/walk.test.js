import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createWalk, EYE } from "#engine/walk.js";
import { paintSky, skyline, skyTones } from "#engine/walk-sky.js";

class Node extends EventTarget {
  style = { setProperty() {} };
  hidden = true;
  textContent = "";
  getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
}
function setup({ ground = () => 0, roads, ...options } = {}) {
  const parts = {};
  const element = new Node();
  element.querySelector = (name) => (parts[name] ??= new Node());
  const host = new EventTarget();
  const scene = new T.Scene(),
    group = new T.Group();
  scene.add(group);
  const sun = new T.DirectionalLight();
  sun.position.set(-18, 22, 13);
  const calls = { wakes: 0, exits: 0 };
  const walk = createWalk({
    element, host, scene, group, ground, sun,
    shadowMap: {},
    map: {
      roads: roads ?? [{ kind: "minor", w: 6, bridge: false, p: [[0, 3], [0, -3]] }],
      buildings: [],
    },
    sites: [{ name: "가동", x: 0, z: 1 }, { name: "나동", x: 0, z: -2 }],
    wake: () => calls.wakes++,
    onExit: () => calls.exits++,
    ...options,
  });
  const send = (target, type, fields) => {
    const event = Object.assign(new Event(type, { cancelable: true }), fields);
    target.dispatchEvent(event);
    return event;
  };
  return { walk, element, parts, host, scene, group, sun, calls, send };
}

test("the eye stands at human height above the exaggerated ground", () => {
  const { walk } = setup({ ground: (x, z) => 0.4 + z * 0.01 });
  assert.ok(walk.enter({ x: 0, z: 1 }));
  walk.update(1 / 60, 800, 600);
  const { x, y, z } = walk.camera.position;
  assert.ok(Math.abs(y - (0.4 + z * 0.01) - EYE) < 1e-6);
  assert.ok(Math.abs(x) < 0.05);
  assert.ok(walk.camera.isPerspectiveCamera && walk.camera.far <= 5);
});

test("frames are only wanted while a key is down", () => {
  const { walk, host, send } = setup();
  walk.enter({ x: 0, z: 1 });
  walk.update(1 / 60, 800, 600);
  assert.equal(walk.moving, false);
  assert.equal(walk.update(1 / 60, 800, 600), false);
  const { z } = walk.position;
  // The letter of a Korean layout must not matter.
  const event = send(host, "keydown", { code: "KeyW", key: "ㅈ" });
  assert.ok(event.defaultPrevented);
  assert.ok(walk.moving);
  assert.ok(walk.update(0.1, 800, 600));
  assert.ok(walk.position.z < z, "yaw 0 walks north");
  send(host, "keyup", { code: "KeyW" });
  assert.equal(walk.moving, false);
  send(host, "keydown", { code: "ArrowUp" });
  send(host, "blur");
  assert.equal(walk.moving, false, "no key stays down in another window");
});

test("dragging looks around within limits", () => {
  const { walk, parts, send } = setup();
  walk.enter({ x: 0, z: 1 });
  walk.update(1 / 60, 800, 600);
  const pane = parts[".walk-view"];
  send(pane, "pointerdown", { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
  send(pane, "pointermove", { pointerId: 1, clientX: 100, clientY: 9000 });
  assert.ok(walk.update(1 / 60, 800, 600));
  assert.ok(walk.camera.rotation.y > 0);
  assert.ok(walk.camera.rotation.x <= 1.2);
  send(pane, "pointerup", { pointerId: 1 });
  send(pane, "pointermove", { pointerId: 1, clientX: 300, clientY: 0 });
  assert.equal(walk.update(1 / 60, 800, 600), false);
});

test("the touch stick walks while another finger looks", () => {
  const { walk, parts, send } = setup();
  walk.enter({ x: 0, z: 1 });
  walk.update(1 / 60, 800, 600);
  const { z } = walk.position;
  const stick = parts[".walk-stick"];
  send(stick, "pointerdown", { pointerId: 1, clientX: 50, clientY: 10 });
  send(parts[".walk-view"], "pointerdown", { pointerId: 2, button: 0, clientX: 0, clientY: 0 });
  walk.update(0.1, 800, 600);
  assert.ok(walk.position.z < z);
  send(stick, "pointercancel", { pointerId: 1 });
  assert.equal(walk.moving, false);
});

test("Escape puts the scene back as it was", () => {
  const { walk, element, host, scene, group, sun, calls, send } = setup();
  const lights = new T.Points();
  group.add(lights);
  const lens = { ...sun.shadow.camera };
  const from = sun.position.clone();
  walk.enter({ x: 0, z: 1 });
  walk.update(1 / 60, 800, 600);
  assert.ok(scene.fog && scene.background && !element.hidden);
  assert.equal(lights.layers.mask, 0);
  send(host, "keydown", { code: "Escape" });
  assert.equal(walk.active, false);
  assert.equal(calls.exits, 1);
  assert.equal(scene.fog, null);
  assert.equal(scene.background, null);
  assert.equal(lights.layers.mask, 1);
  assert.ok(element.hidden);
  for (const key of ["left", "right", "top", "bottom", "near", "far"])
    assert.equal(sun.shadow.camera[key], lens[key]);
  assert.ok(sun.position.distanceTo(from) < 1e-9);
  send(host, "keydown", { code: "KeyW" });
  assert.equal(walk.moving, false, "keys are free again");
  assert.ok(walk.enter({ x: 0, z: -1 }), "and another walk can start");
});

test("a modelled wall across the street stops the walker", () => {
  const { walk, group, host, send } = setup();
  const models = new T.Group();
  models.name = "regional-models";
  const wall = new T.Mesh(new T.BoxGeometry(1, 0.2, 0.1), new T.MeshBasicMaterial());
  models.add(wall);
  group.add(models);
  walk.enter({ x: 0, z: 0.3 });
  send(host, "keydown", { code: "KeyW" });
  for (let i = 0; i < 100; i++) walk.update(0.1, 800, 600);
  assert.ok(walk.position.z > 0.05);
});

/** Stands in for the canvas element and counts what is written to it. */
function createBackdrop() {
  const values = new Map();
  const backdrop = {
    values,
    writes: 0,
    style: {
      setProperty(name, value) {
        backdrop.writes++;
        values.set(name, value);
      },
      removeProperty: (name) => values.delete(name),
    },
  };
  return backdrop;
}

test("the sky lies behind a transparent scene and goes with the walk", () => {
  const backdrop = createBackdrop();
  const { walk, scene } = setup({ backdrop, sky: () => 0xc1d8e6 });
  const before = (scene.background = new T.Color(0x123456));
  const weather = new T.Mesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      uniforms: {
        axisX: { value: new T.Vector3() }, axisZ: { value: new T.Vector3() },
        center: { value: new T.Vector3() }, size: { value: new T.Vector3() },
        pan: { value: new T.Vector2() }, pixel: { value: 0 }, streak: { value: 0 },
      },
      blending: T.CustomBlending,
      blendSrc: T.DstAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  scene.add(weather);
  walk.enter({ x: 0, z: 1 });
  assert.equal(scene.background, null);
  assert.equal(backdrop.values.get("--walk-air"), "#c1d8e6", "right from the start");
  assert.match(backdrop.values.get("--walk-sky"), /^linear-gradient\(/, "a picture from the start, as one that comes later may not show");
  assert.equal(weather.material.blendSrc, T.OneFactor, "rain shows against the sky");
  walk.update(1 / 60, 800, 600);
  assert.match(backdrop.values.get("--walk-sky"), /^linear-gradient\(/);
  assert.equal(scene.fog.color.getHex(), 0xc1d8e6, "fog and horizon are one colour");
  walk.exit();
  assert.equal(scene.background, before);
  assert.equal(backdrop.values.size, 0);
  const { blendSrc, blendSrcAlpha, blendDstAlpha } = weather.material;
  assert.deepEqual(
    [blendSrc, blendSrcAlpha, blendDstAlpha],
    [T.DstAlphaFactor, T.ZeroFactor, T.OneFactor],
  );
  walk.enter({ x: 0, z: 1 });
  walk.update(1 / 60, 800, 600);
  assert.equal(backdrop.values.size, 2, "another walk paints it again");
});

test("the sky is written only when the view turns or the air changes", () => {
  const backdrop = createBackdrop();
  let air = 0xc1d8e6;
  const { walk, parts, host, send } = setup({ backdrop, sky: () => air });
  walk.enter({ x: 0, z: 1 });
  walk.update(1 / 60, 800, 600);
  let { writes } = backdrop;
  const written = () => {
    const more = backdrop.writes > writes;
    ({ writes } = backdrop);
    return more;
  };
  walk.update(1 / 60, 800, 600);
  send(host, "keydown", { code: "KeyW" });
  assert.ok(walk.update(0.1, 800, 600));
  send(host, "keyup", { code: "KeyW" });
  assert.equal(written(), false, "walking straight on changes nothing");
  const pane = parts[".walk-view"];
  send(pane, "pointerdown", { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
  send(pane, "pointermove", { pointerId: 1, clientX: 0, clientY: 40 });
  walk.update(1 / 60, 800, 600);
  assert.ok(written(), "looking up");
  walk.update(1 / 60, 600, 800);
  assert.ok(written(), "turning the phone");
  air = 0x14263e;
  walk.update(1 / 60, 600, 800);
  assert.ok(written(), "nightfall");
  assert.equal(backdrop.values.get("--walk-air"), "#14263e");
});

test("the horizon of the sky is where the camera sees it", () => {
  const camera = new T.PerspectiveCamera(62, 4 / 3, 0.01, 10);
  camera.rotation.order = "YXZ";
  for (const pitch of [-0.4, 0, 0.3]) {
    camera.rotation.set(pitch, 0.7, 0);
    camera.updateMatrixWorld();
    for (const elevation of [0, 0.2]) {
      const p = new T.Vector3(
        -Math.sin(0.7) * Math.cos(elevation),
        Math.sin(elevation),
        -Math.cos(0.7) * Math.cos(elevation),
      ).project(camera);
      assert.ok(Math.abs(skyline(elevation, pitch, 62) - (1 - p.y) * 50) < 1e-6);
    }
  }
});

test("the sun brightens its own side of the sky", () => {
  const view = {
    air: 0xc1d8e6, pitch: 0.3, fov: 62, width: 800, height: 600,
    sun: { heading: 1, elevation: 0.3 },
  };
  // The glow is the last layer before the sky itself.
  const glow = (yaw) => paintSky({ ...view, yaw }).split(/,(?=(?:linear|radial)-)/).at(-2);
  assert.match(glow(1), /at 400\.0px 300\.0px/);
  const [, x] = glow(0.8).match(/at (\S+)px /);
  assert.ok(Number(x) < 400, "yaw turns left, so a larger heading is on the left");
  assert.equal(
    paintSky({ ...view, yaw: 1 + Math.PI }),
    paintSky({ ...view, yaw: 1 + Math.PI, sun: null }),
    "nothing of it behind the back",
  );
});

test("the sky stays valid and small at every angle", () => {
  for (const mobile of [false, true])
    for (let pitch = -1; pitch <= 1.2; pitch += 0.1)
      for (let yaw = 0; yaw < 6.3; yaw += 0.3) {
        const image = paintSky({
          air: 0xc1d8e6, pitch, yaw, mobile, fov: mobile ? 74 : 62,
          width: mobile ? 390 : 1600, height: mobile ? 844 : 900,
          sun: { heading: 2, elevation: 0.6 },
        });
        assert.doesNotMatch(image, /NaN|Infinity|undefined|\de[+-]?\d/);
        assert.ok(image.match(/gradient/g).length <= (mobile ? 9 : 12));
        for (const [layer] of image.matchAll(/linear-gradient\(.*?%\)/g)) {
          const stops = [...layer.matchAll(/(-?[\d.]+)%/g)].map(([, v]) => Number(v));
          assert.deepEqual(stops, stops.toSorted((a, b) => a - b));
        }
      }
});

test("the air decides between clear, overcast, dusk and night", () => {
  const blueness = ([r, , b]) => b - r;
  const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const [clear, grey, dusk, night] = [0xc1d8e6, 0xcdd7da, 0xf5cfae, 0x14263e].map(skyTones);
  assert.deepEqual(clear.horizon, [0xc1, 0xd8, 0xe6]);
  assert.ok(blueness(clear.zenith) > 60 && blueness(grey.zenith) < 40);
  assert.ok(dusk.glowAlpha > grey.glowAlpha, "a low sun glows, clouds hide it");
  for (const { zenith, horizon } of [clear, grey, dusk, night])
    assert.ok(luma(zenith) < luma(horizon), "the horizon is the brightest");
  assert.ok(luma(night.zenith) < 30);
});

test("without a street there is no walk", () => {
  const { walk, scene } = setup({ roads: [] });
  assert.equal(walk.enter({ x: 0, z: 0 }), false);
  assert.equal(walk.active, false);
  assert.equal(scene.fog, null);
});
