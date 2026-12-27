import {
  Color, Fog, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Raycaster, Vector3,
} from "three";
import { inWords, say, says } from "./page-words.js";
import { createWalkPath, METRES, VERTICAL } from "./walk-path.js";
import { createWalkPaving } from "./walk-paving.js";
import { createWalkSky } from "./walk-sky.js";

export const EYE = 1.65 * VERTICAL; // eye level of an adult in map units
const PACE = 6 / METRES, // units per second; a little brisk, as the blocks are long
  RUN = 12 / METRES,
  TURN = 1.8; // radians per second with the arrow keys
const PITCH = [-1, 1.2];
const CHEST = 0.9 * VERTICAL;
const BODY = 0.45, // metres kept from posts, so that the camera never cuts into one
  AHEAD = 10, // metres of free view at the start of a walk
  LEVEL = 2.7 * VERTICAL; // posts further up or down belong to another street
const SHADE = 2.6, // half the width of the ground with sharp shadows
  SHADE_STEP = 0.8; // units to walk before the shadows follow

const keys = {
  KeyW: [0, 1, 0], ArrowUp: [0, 1, 0],
  KeyS: [0, -1, 0], ArrowDown: [0, -1, 0],
  KeyA: [-1, 0, 0], KeyD: [1, 0, 0],
  ArrowLeft: [0, 0, 1], ArrowRight: [0, 0, -1],
};

export const walkMarkup = `
  <div class="walk-view" tabindex="0" role="application"${says({ name: "walkView" })}></div>
  <button type="button" class="walk-exit"><span${says({ say: "walkExit" })}></span><kbd>Esc</kbd></button>
  <p class="walk-place" role="status"></p>
  <p class="walk-help"><span class="walk-keys"${says({ say: "walkKeys" })}></span><span class="walk-touch"${says({ say: "walkTouch" })}></span></p>
  <div class="walk-stick" aria-hidden="true"><i></i></div>`;

/**
 * What the buildings of the map do not show, as obstacles: the regional models, and
 * the `userData.posts` that addStreets() gives to the close-ups in `group`.
 */
export function createObstacles(group) {
  const ray = new Raycaster(),
    from = new Vector3(),
    way = new Vector3();
  let meshes = [],
    posts = [],
    newest;
  // A close-up is always added last. Its number does not keep a retired one alive.
  const latest = () => group.children.at(-1)?.id;
  function gather() {
    newest = latest();
    posts = group.children.flatMap(({ userData }) => userData.posts ?? []);
  }
  /** Metres from a point to the side of a post. */
  function gap({ x: px, z: pz, y, ex, ez, along, across, radius }, x, z, floor) {
    if (Math.abs(y - floor) > LEVEL) return Infinity;
    const dx = (x - px) * METRES,
      dz = (z - pz) * METRES;
    const s = Math.max(0, Math.abs(dx * ex + dz * ez) - along),
      q = Math.max(0, Math.abs(dz * ex - dx * ez) - across);
    return Math.hypot(s, q) - radius;
  }
  const within = (x, z, floor, metres) => posts.some((post) => gap(post, x, z, floor) < metres);
  function hit(length) {
    ray.set(from, way);
    ray.far = length;
    return ray.intersectObjects(meshes, false).length > 0;
  }
  return {
    /** Look for them again. Close-ups may have been built since the last walk. */
    refresh() {
      gather();
      group.updateMatrixWorld(true);
      meshes = [];
      for (const name of ["regional-models", "region-landmarks"])
        group.getObjectByName(name)?.traverse((o) => {
          // Instances are trees and other small things.
          if (o.isMesh && !o.isInstancedMesh) meshes.push(o);
        });
    },
    /** Take in the posts of close-ups built since. Returns whether there may be new ones. */
    update() {
      if (latest() === newest) return false;
      gather();
      return true;
    },
    clear() {
      meshes = [];
      posts = [];
    },
    /** Whether a post stands close before someone who looks along `yaw`. */
    obscured(x, z, floor, yaw) {
      const dx = -Math.sin(yaw) / METRES,
        dz = -Math.cos(yaw) / METRES;
      for (let d = 0; d <= AHEAD; d += 0.5)
        if (within(x + dx * d, z + dz * d, floor, 0.7)) return true;
      return false;
    },
    solid(at, x, z) {
      const step = Math.hypot(x - at.x, z - at.z) * METRES;
      for (const post of posts) {
        const left = gap(post, x, z, at.floor);
        if (left >= BODY) continue;
        // Moving away is always possible. Grazing a post leads around it.
        const closer = gap(post, at.x, at.z, at.floor) - left;
        if (closer > 0.25 * step || (closer > 0 && left < BODY - 0.06)) return true;
      }
      from.set(at.x, at.floor + CHEST, at.z);
      way.set(x - at.x, 0, z - at.z);
      const length = way.length();
      if (!length) return false;
      way.divideScalar(length);
      return hit(length + 0.5 / METRES);
    },
    covered(x, z, floor) {
      if (within(x, z, floor, BODY)) return true;
      from.set(x, floor + 3, z);
      way.set(0, -1, 0);
      return hit(3 - 0.5 * VERTICAL);
    },
  };
}

/**
 * First-person walks on the regional map, with a camera of their own. `element`
 * holds walkMarkup, `host` gets the keys. The walk draws nothing itself: `wake()`
 * asks the scheduler for a frame, which calls update() and renders `camera`.
 * `sky()` gives the colour of the air. `backdrop` is the element of the transparent
 * canvas, which shows the sky behind the scene; without one the scene gets a plain
 * background. Everything changed in the scene is put back before onExit().
 */
export function createWalk({
  element,
  scene,
  group,
  map,
  ground,
  sites = [],
  sun = null,
  shadowMap = null,
  sky = () => 0xc9dce6,
  mobile = false,
  backdrop = element.ownerDocument?.getElementById("world") ?? null,
  wake = () => {},
  onExit = () => {},
  host = globalThis,
}) {
  const far = mobile ? 3.2 : 5; // units, 480 and 750 m
  const camera = new PerspectiveCamera(62, 1, 0.0015, far);
  camera.rotation.order = "YXZ";
  const obstacles = createObstacles(group);
  // The nearer end of the view on phones cuts buildings off at a steeper angle.
  const heaven = backdrop && createWalkSky(backdrop, { haze: mobile ? 10 : 8, mobile });
  const toSun = new Vector3();
  let path = null, // both built for the first walk only
    paving = null;
  const find = (name) => element.querySelector(name);
  const pane = find(".walk-view"),
    stick = find(".walk-stick"),
    exitButton = find(".walk-exit"),
    label = find(".walk-place");

  let active = false,
    dirty = false,
    asked = null, // where the walk should start, until the walker moves or looks around
    at = null,
    eye = 0,
    yaw = 0,
    pitch = 0,
    size = [0, 0],
    saved = null,
    place = null;
  const held = new Set();
  let running = false;
  let look = null, // pointer that turns the view
    thumb = null; // pointer on the stick
  let push = [0, 0];

  function input() {
    let [side, ahead] = push,
      turn = 0;
    for (const code of held) {
      side += keys[code][0];
      ahead += keys[code][1];
      turn += keys[code][2];
    }
    const length = Math.max(1, Math.hypot(side, ahead));
    return { side: side / length, ahead: ahead / length, turn };
  }
  const settled = () => Math.abs(at.floor + EYE - eye) < 1e-5;
  function moving() {
    if (!active) return false;
    const { side, ahead, turn } = input();
    return Boolean(side || ahead || turn) || !settled();
  }

  function release() {
    held.clear();
    running = false;
    look = null;
    dropStick();
  }
  function dropStick() {
    thumb = null;
    push = [0, 0];
    stick.style.setProperty("--x", "0px");
    stick.style.setProperty("--y", "0px");
  }

  function onKey(event) {
    if (event.code === "Escape") {
      event.preventDefault();
      exit();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    running = Boolean(event.shiftKey);
    // Codes, not letters: a Korean keyboard types ㅈ where W is.
    if (!Object.hasOwn(keys, event.code)) return;
    event.preventDefault();
    held.add(event.code);
    wake();
  }
  function onKeyUp(event) {
    running = Boolean(event.shiftKey);
    held.delete(event.code);
  }

  pane.addEventListener("pointerdown", (event) => {
    if (look || event.button > 0) return;
    look = { id: event.pointerId, x: event.clientX, y: event.clientY };
    pane.setPointerCapture?.(event.pointerId);
    pane.focus?.({ preventScroll: true });
  });
  pane.addEventListener("pointermove", (event) => {
    if (look?.id !== event.pointerId) return;
    const dx = event.clientX - look.x,
      dy = event.clientY - look.y;
    if (!dx && !dy) return;
    asked = null;
    look.x = event.clientX;
    look.y = event.clientY;
    // The street follows the finger, like the map does.
    const angle = event.pointerType === "touch" ? 0.0055 : 0.0038;
    yaw += dx * angle;
    pitch = Math.max(PITCH[0], Math.min(PITCH[1], pitch + dy * angle));
    dirty = true;
    wake();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    pane.addEventListener(type, (event) => {
      if (look?.id === event.pointerId) look = null;
    });
    stick.addEventListener(type, (event) => {
      if (thumb === event.pointerId) dropStick();
    });
  }
  function steer(event) {
    const box = stick.getBoundingClientRect();
    const reach = box.width * 0.36;
    let x = (event.clientX - box.left - box.width / 2) / reach,
      y = (event.clientY - box.top - box.height / 2) / reach;
    const length = Math.max(1, Math.hypot(x, y));
    x /= length;
    y /= length;
    stick.style.setProperty("--x", `${x * reach}px`);
    stick.style.setProperty("--y", `${y * reach}px`);
    // A resting thumb must not creep.
    push = Math.hypot(x, y) < 0.15 ? [0, 0] : [x, -y];
    wake();
  }
  stick.addEventListener("pointerdown", (event) => {
    if (thumb !== null) return;
    event.preventDefault();
    thumb = event.pointerId;
    stick.setPointerCapture?.(thumb);
    steer(event);
  });
  stick.addEventListener("pointermove", (event) => {
    if (thumb === event.pointerId) steer(event);
  });
  for (const node of [pane, stick])
    node.addEventListener("contextmenu", (event) => event.preventDefault());
  exitButton.onclick = () => exit();

  /** Things made to be seen from above: floating headlights. */
  function hideOverview() {
    const hidden = [];
    const hide = (o) => {
      hidden.push([o, o.layers.mask]);
      o.layers.mask = 0;
    };
    for (const child of group.children) if (child.isPoints) hide(child);
    return () => hidden.forEach(([o, mask]) => (o.layers.mask = mask));
  }

  /** Sharp shadows around the walker, from the map's one light. */
  function focusShadows() {
    if (!sun?.shadow) return { follow() {}, restore() {} };
    const { shadow, target } = sun,
      lens = shadow.camera;
    const { left, right, top, bottom, near, far: end } = lens;
    const old = { left, right, top, bottom, near, far: end };
    const { bias, normalBias } = shadow;
    const middle = target.position.clone();
    const reach = sun.position.distanceTo(middle);
    const apply = (range) => {
      Object.assign(lens, range);
      lens.updateProjectionMatrix();
      if (shadowMap) shadowMap.needsUpdate = true;
    };
    function aim(x, y, z) {
      // The environment keeps the light at the same offset from its target.
      sun.position.sub(target.position);
      target.position.set(x, y, z);
      sun.position.add(target.position);
      target.updateMatrixWorld();
      if (shadowMap) shadowMap.needsUpdate = true;
    }
    apply({
      left: -SHADE, right: SHADE, top: SHADE, bottom: -SHADE,
      near: Math.max(0.1, reach - 12),
      far: reach + 8,
    });
    // Both were chosen for texels some twenty times as wide.
    shadow.bias = bias * 0.5;
    shadow.normalBias = normalBias * 0.08;
    let from = null;
    return {
      follow({ x, z, floor }) {
        if (from && Math.hypot(x - from.x, z - from.z) < SHADE_STEP) return;
        from = { x, z };
        aim(x, floor, z);
      },
      restore() {
        shadow.bias = bias;
        shadow.normalBias = normalBias;
        aim(...middle.toArray());
        apply(old);
      },
    };
  }

  const weather = () =>
    scene.children.flatMap(({ material }) => {
      const u = material?.uniforms;
      return u?.pan && u.streak && u.axisX ? [material] : [];
    });
  /**
   * The map keeps weather off its transparent surroundings. On a walk those are the
   * sky, where it must show as well. The shader already multiplies by alpha.
   */
  function openWeather() {
    const old = weather().map((material) => {
      const { blendSrc, blendSrcAlpha, blendDstAlpha } = material;
      material.blendSrc = material.blendSrcAlpha = OneFactor;
      material.blendDstAlpha = OneMinusSrcAlphaFactor;
      return [material, { blendSrc, blendSrcAlpha, blendDstAlpha }];
    });
    return () => old.forEach(([material, values]) => Object.assign(material, values));
  }
  // Rain, snow and petals normally fill the view of the map from above. Here they
  // fall around the walker. The map's own camera sets all of this again.
  function followWeather() {
    for (const material of weather()) {
      const u = material.uniforms;
      const { x, y, z } = camera.position;
      u.axisX.value.set(1, 0, 0);
      u.axisZ.value.set(0, 0, 1);
      u.size.value.set(0.3, 0.14, 0.3);
      u.center.value.set(x, y + 0.02, z);
      // Moving the pattern against the box leaves every drop in its place.
      u.pan.value.set((x / 0.3) % 1, (z / 0.3) % 1);
      u.pixel.value = 0.00006;
      u.streak.value = 0.004;
      if (material.defines?.KIND === 2) u.opacity.value = 0.9;
    }
  }
  function paintAir() {
    saved.air.set(sky());
    scene.fog.color.copy(saved.air);
    paving.light(saved.air);
  }
  function paintSky() {
    if (!heaven) return;
    if (sun) toSun.subVectors(sun.position, sun.target.position);
    heaven.aim(saved.air.getHex(), camera, ...size, sun && toSun);
  }
  function announce() {
    let nearest = null,
      least = Infinity;
    for (const site of sites) {
      const d = Math.hypot(site.x - at.x, site.z - at.z);
      if (d < least) [nearest, least] = [site, d];
    }
    if (!nearest || nearest === place) return;
    place = nearest;
    writePlace();
  }
  /** Writes beside which place the walk is. */
  function writePlace() {
    label.textContent = place ? say("near", { place: place.name }) : "";
  }
  inWords(writePlace);

  /** Stand at the best place near the point asked for. False without any. */
  function stand() {
    const spot = path.start(asked.x, asked.z, asked.facing);
    if (!spot) return false;
    ({ yaw } = spot);
    at = { x: spot.x, z: spot.z, floor: spot.floor };
    eye = at.floor + EYE;
    return true;
  }
  /** Start near a point of the map. False when there is no street to walk on. */
  function enter({ x, z, yaw: facing = 0 }) {
    if (active) return true;
    obstacles.refresh();
    path ??= createWalkPath(map, ground, obstacles);
    asked = { x, z, facing };
    if (!stand()) return false;
    paving ??= createWalkPaving({
      map,
      ground,
      group,
      onReady() {
        if (!active) return;
        dirty = true;
        wake();
      },
    });
    paving.follow(at);
    pitch = 0.04;
    place = null;
    release();
    saved = {
      fog: scene.fog,
      background: scene.background,
      air: new Color(),
      showOverview: hideOverview(),
      shadows: focusShadows(),
      closeWeather: heaven ? openWeather() : () => {},
    };
    scene.fog = new Fog(0xffffff, far * 0.22, far * 0.94);
    scene.background = heaven ? null : saved.air;
    heaven?.show(saved.air.set(sky()).getHex());
    active = dirty = true;
    element.hidden = false;
    announce();
    host.addEventListener("keydown", onKey);
    host.addEventListener("keyup", onKeyUp);
    host.addEventListener("blur", release);
    pane.focus?.({ preventScroll: true });
    wake();
    return true;
  }
  function exit() {
    if (!active) return;
    active = false;
    release();
    host.removeEventListener("keydown", onKey);
    host.removeEventListener("keyup", onKeyUp);
    host.removeEventListener("blur", release);
    element.hidden = true;
    scene.fog = saved.fog;
    scene.background = saved.background;
    saved.showOverview();
    saved.shadows.restore();
    saved.closeWeather();
    heaven?.hide();
    paving.hide();
    obstacles.clear();
    saved = null;
    onExit();
    wake();
  }

  /** Take a step and aim the camera. Returns whether the picture changed. */
  function update(dt, w, h) {
    if (!active || !w || !h) return false;
    const { side, ahead, turn } = input();
    if (side || ahead || turn) asked = null;
    // From afar the close-ups come after the start, and may put a post before it.
    if (obstacles.update() && asked && obstacles.obscured(at.x, at.z, at.floor, yaw)) {
      stand();
      dirty = true;
      announce();
    }
    let changed = dirty;
    dirty = false;
    if (turn) {
      yaw += turn * TURN * dt;
      changed = true;
    }
    if (side || ahead) {
      const reach = (running ? RUN : PACE) * dt,
        s = Math.sin(yaw),
        c = Math.cos(yaw);
      const next = path.move(
        at,
        (side * c - ahead * s) * reach,
        (-side * s - ahead * c) * reach,
      );
      if (next !== at) {
        at = next;
        changed = true;
        announce();
      }
    }
    if (!settled()) {
      const goal = at.floor + EYE;
      eye += (goal - eye) * (1 - Math.exp(-14 * dt));
      // Never sink into a deck while stepping onto it.
      eye = Math.max(eye, at.floor + EYE * 0.6);
      if (Math.abs(goal - eye) < 1e-5) eye = goal;
      changed = true;
    }
    if (size[0] !== w || size[1] !== h) {
      size = [w, h];
      camera.aspect = w / h;
      camera.fov = w < h ? 74 : 62;
      camera.updateProjectionMatrix();
      changed = true;
    }
    paintAir();
    if (changed) camera.rotation.set(pitch, yaw, 0);
    paintSky();
    if (!changed) return false;
    camera.position.set(at.x, eye, at.z);
    camera.updateMatrixWorld();
    saved.shadows.follow(at);
    paving.follow(at);
    followWeather();
    return true;
  }

  return {
    camera,
    enter,
    exit,
    update,
    get active() {
      return active;
    },
    /** Whether the next frame would differ without any new input. */
    get moving() {
      return moving();
    },
    /** Where the walker stands: { x, z, floor }. */
    get position() {
      return at && { ...at };
    },
  };
}
