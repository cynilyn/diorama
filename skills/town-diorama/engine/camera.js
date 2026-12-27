import { MathUtils, Vector3 } from "three";
import data from "#town/region.json";

const { clamp } = MathUtils;
// Keep the focal point inside each model.
const localLimits = { x: [-16, 16], z: [-11, 11], zoom: [0.75, 32] };
const wider = ([x0, x1, z0, z1], by) => ({ x: [x0 - by, x1 + by], z: [z0 - by, z1 + by] });
// The town is cut out of the ground and shown whole, with air around it, see cut-edge.js.
const piece = { x: data.bounds.slice(0, 2), z: data.bounds.slice(2) };
// Heights in units, from the foot of the piece to its highest ground, which region.js raises by 1.65.
const PIECE = { az: 0.62, el: 0.6, air: 1.14, low: -0.2, high: Math.max(0.3, ((data.terrain.high ?? 0) * 1.65) / data.metadata.metersPerUnit) };
// By hand the view comes close enough to inspect station stairs and bus shelters.
const regionLimits = { ...wider(data.bounds, 12), zoom: [0.75, 360] };
// Closest that framing districts and routes may go by itself.
const framedZoom = 14;
// Closest that showing a landmark may go by itself.
const landmarkZoom = 144;

// The ground that a view of a single place should stay on.
const board = wider(data.bounds, -1.5);
const middle = ([low, high]) => (low + high) / 2;

// Distances too small to see, where easing ends instead of drawing on.
const close = {
  az: 1e-4,
  el: 1e-4,
  scale: 1e-5,
  x: 1e-4,
  y: 1e-4,
  z: 1e-4,
  px: 0.05,
  py: 0.05,
  pt: 0.05,
};

/** `wake()` is called whenever the view may have somewhere new to go. */
export function createView(canvas, camera, wake = () => {}) {
  const home = { az: 0.438, el: 0.657, scale: 1, x: 0, y: 0.31, z: 0 };
  // px and py are the pixels covered by a side panel or a bottom sheet, and pt
  // those under the controls along the top of the regional map.
  const current = { ...home, px: 0, py: 0, pt: 0 };
  const target = { ...current };
  let regional = false;
  let limits = localLimits;
  // Regional framing to restore after a resize. Moving the view by hand ends it.
  let framing = null;
  const center = new Vector3();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pointers = new Map();
  let width = 0;
  let height = 0;
  let span = 0;

  /** Units across the canvas at scale 1, fitting the model beside the panels. */
  function spanFor(w, h, px, py) {
    const freeW = Math.max(120, w - px);
    const aspect = freeW / Math.max(120, h - py);
    const fitted = regional
      ? Math.max(100, 87 * aspect)
      : aspect < 0.78
        ? Math.max(27.5, 39 * aspect)
        : Math.max(41.3, 28 * aspect);
    return (fitted * w) / freeW;
  }

  /** Centre of a view `half` units to each side that stays within the range. */
  const inside = (value, half, [min, max]) =>
    max - min <= 2 * half
      ? (min + max) / 2
      : clamp(value, min + half, max - half);

  /** The whole piece from a corner, in the free part of the canvas. */
  function pieceFor(w, h) {
    const { px, py, pt } = target,
      { az, el, air, low, high } = PIECE,
      [wide, deep] = [piece.x, piece.z].map(([a, b]) => b - a);
    const across = wide * Math.cos(az) + deep * Math.sin(az),
      down = (wide * Math.sin(az) + deep * Math.cos(az)) * Math.sin(el) + (high - low) * Math.cos(el);
    const unit = air * Math.max(across / Math.max(120, w - px), down / Math.max(120, h - py - pt));
    return { az, el, scale: (unit * w) / spanFor(w, h, px, py), x: middle(piece.x), y: (low + high) / 2, z: middle(piece.z) };
  }

  /** Largest scale. */
  function widest() {
    if (!regional || !width) return 1 / limits.zoom[0];
    return 1.35 * pieceFor(width, height).scale;
  }

  /** Bring the view back to the town. */
  function confine() {
    if (!regional || !width) return;
    target.scale = Math.min(target.scale, widest());
    aim(target.x, target.z);
  }

  /** Aim the regional view as `framing` asks. False before the first layout. */
  function reframe() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return false;
    Object.assign(home, pieceFor(w, h));
    if (!framing) {
      confine();
      return true;
    }
    if (framing === "home") {
      Object.assign(target, home);
      face(home.az);
      return true;
    }
    const { point, zoom, size } = framing;
    const [x, y, z] = point;
    const { px, py, pt } = target;
    if (size) {
      const free = Math.max(120, Math.min(w - px, h - py - pt));
      face(framing.az);
      Object.assign(target, {
        el: framing.el,
        x,
        y,
        z,
        scale: clamp(
          (size * w) / free / spanFor(w, h, px, py),
          1 / (framing.close ? limits.zoom[1] : landmarkZoom),
          1 / limits.zoom[0],
        ),
      });
      return true;
    }
    const el = Math.max(home.el, 0.8);
    const s = Math.sin(el);
    const span = spanFor(w, h, px, py);
    const widest = (span * home.scale) / w / zoom;
    // Pixels to keep between the district and each side of the canvas.
    const left = Math.min(70, w * 0.15);
    const right = px + left;
    const top = pt + 26;
    const bottom = Math.max(90, py + 50);
    // Near the border only a closer view fills the canvas around the district.
    const filling = Math.min(
      (x - board.x[0]) / left,
      (board.x[1] - x) / right,
      ((z - board.z[0]) * s) / top,
      ((board.z[1] - z) * s) / bottom,
    );
    const unit = clamp(filling, widest / 3, widest);
    const across = unit * w;
    const down = (unit * h) / s;
    const dx = (px / 2) * unit;
    const dz = ((py - pt) / 2) * (unit / s);
    // Where both are impossible, seeing the district matters more.
    const seen = (value, at, half, before, after) =>
      clamp(value, at - half + after, at + half - before);
    const cx = seen(
      inside(x + dx, across / 2, board.x),
      x,
      across / 2,
      left * unit,
      right * unit,
    );
    const cz = seen(
      inside(z + dz, down / 2, board.z),
      z,
      down / 2,
      (top * unit) / s,
      (bottom * unit) / s,
    );
    face(home.az);
    Object.assign(target, {
      el,
      y,
      x: cx - dx,
      z: cz - dz,
      scale: clamp(across / span, 1 / framedZoom, 1 / limits.zoom[0]),
    });
    return true;
  }

  function update(dt) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return false;
    let changed = w !== width || h !== height;
    if (changed) {
      width = w;
      height = h;
      if (regional) {
        reframe();
        if (framing) Object.assign(current, target);
      } else {
        const portrait = w / h < 0.78;
        const overview =
          target.scale === 1 && target.x === home.x && target.z === home.z;
        home.az = portrait ? 1.46 : 0.438;
        home.el = portrait ? 0.96 : 0.657;
        if (overview) {
          reset();
          Object.assign(current, target);
        }
      }
    }

    const fraction = reducedMotion.matches ? 1 : 1 - Math.exp(-14 * dt);
    for (const key in target) {
      const delta = target[key] - current[key];
      if (!delta) continue;
      current[key] =
        Math.abs(delta) < close[key] || fraction === 1
          ? target[key]
          : current[key] + fraction * delta;
      changed = true;
    }
    if (!changed) return false;

    const { x, y, z, az, el, scale, px, py, pt } = current;
    // Fit the model to the uncovered part of the canvas and centre it there.
    span = spanFor(w, h, px, py);
    // OrthographicCamera keeps its centre fixed while zooming, so scale the shift.
    const unit = (span * scale) / w;
    const shiftX = (px / 2) * unit;
    const shiftY = ((pt - py) / 2) * unit;
    const halfHeight = (span * h) / (2 * w);
    camera.left = shiftX - span / 2;
    camera.right = shiftX + span / 2;
    camera.top = shiftY + halfHeight;
    camera.bottom = shiftY - halfHeight;
    center.set(x, y, z);
    camera.position
      .setFromSphericalCoords(58, Math.PI / 2 - el, az)
      .add(center);
    camera.lookAt(center);
    camera.zoom = 1 / scale;
    if (regional) {
      // Weather expects the focal point 58 units away. A negative near plane is
      // valid for an orthographic camera. Reach the ground at the top and bottom
      // of the canvas, but no further than the terrain can extend.
      const reach = Math.min(
        480,
        (halfHeight * scale + Math.abs(shiftY)) / Math.tan(el) + 20,
      );
      camera.near = Math.min(-70, 58 - reach);
      camera.far = Math.max(220, 58 + reach);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return true;
  }

  /** Move the focal point within the limits. */
  function aim(x, z) {
    if (!regional || !width) {
      target.x = clamp(x, ...limits.x);
      target.z = clamp(z, ...limits.z);
      return;
    }
    target.x = clamp(x, ...piece.x);
    target.z = clamp(z, ...piece.z);
  }

  /** Show a regional district, `zoom` times closer than the overview. */
  function visit(point, zoom) {
    framing = { point, zoom };
    reframe();
  }

  /**
   * Show a regional landmark, `size` units filling the shorter free side. Small
   * scenery is `close`, which allows the closest view there is by hand.
   */
  function inspect({ point, size, az, el, close = false }) {
    if (!regional) return;
    framing = { point, size, az, el, close };
    reframe();
  }

  function setRegion(on) {
    regional = on;
    framing = on ? "home" : null;
    if (!on) target.pt = 0;
    limits = on ? regionLimits : localLimits;
    const portrait = canvas.clientWidth / canvas.clientHeight < 0.78;
    Object.assign(
      home,
      on
        ? { az: 0, el: 0.92, scale: 1, x: 0, y: 0.8, z: 2 }
        : {
            az: portrait ? 1.46 : 0.438,
            el: portrait ? 0.96 : 0.657,
            scale: 1,
            x: 0,
            y: 0.31,
            z: 0,
          },
    );
    // The regional planes also follow the view, see update().
    camera.near = on ? -70 : 0.1;
    camera.far = on ? 220 : 150;
    // Cut between the models because their content and framing differ.
    Object.assign(target, home);
    if (on) reframe();
    Object.assign(current, target);
    width = 0;
  }

  function setInset(px, py, pt = 0) {
    if (target.px === px && target.py === py && target.pt === pt) return;
    Object.assign(target, { px, py, pt });
    if (regional) reframe();
  }

  function face(angle) {
    const delta = angle - current.az;
    target.az = current.az + Math.atan2(Math.sin(delta), Math.cos(delta));
  }

  function north() {
    framing = null;
    face(0);
    confine();
  }

  function reset() {
    if (regional) {
      framing = "home";
      if (reframe()) return;
    }
    Object.assign(target, home);
    face(home.az);
  }

  /**
   * What inspect() needs to show the view as it is aimed now, on a window of any shape:
   * `size` is what fills the shorter free side. Null until there is a regional view.
   */
  function describe() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!regional || !w || !h) return null;
    const { x, y, z, az, el, scale, px, py, pt } = target;
    const free = Math.max(120, Math.min(w - px, h - py - pt));
    return { point: [x, y, z], size: (scale * spanFor(w, h, px, py) * free) / w, az, el };
  }
  // Project pixel offsets onto the horizontal plane through the focal point.
  function pan(dx, dy, scale = target.scale) {
    if (!width || !(dx || dy)) return;
    framing = null;
    const unit = (span * scale) / width;
    const c = Math.cos(target.az);
    const s = Math.sin(target.az);
    const depth = dy / Math.sin(target.el);
    aim(
      target.x - unit * (dx * c + depth * s),
      target.z - unit * (depth * c - dx * s),
    );
  }

  function zoomBy(factor, clientX, clientY) {
    framing = null;
    const before = target.scale;
    const scale = clamp(
      before / factor,
      1 / limits.zoom[1],
      // A framed view may already be wider. Zooming out must not bring it closer.
      Math.max(before, widest()),
    );
    // Interpolating inverse zoom and position together holds the cursor anchor.
    target.scale = scale;
    if (clientX !== undefined) {
      const rect = canvas.getBoundingClientRect();
      const shift = scale / before - 1;
      pan(
        (clientX - rect.left - (width - target.px) / 2) * shift,
        (clientY - rect.top - (height + target.pt - target.py) / 2) * shift,
        before,
      );
    }
    if (scale > before) confine();
  }

  /** Turn the map clockwise on screen about the ground under a canvas point. */
  function turn(angle, clientX, clientY) {
    if (!width || !angle) return;
    framing = null;
    const rect = canvas.getBoundingClientRect();
    const unit = (span * target.scale) / width;
    const across = unit * (clientX - rect.left - (width - target.px) / 2);
    const depth =
      (unit * (clientY - rect.top - (height + target.pt - target.py) / 2)) /
      Math.sin(target.el);
    const c = Math.cos(target.az);
    const s = Math.sin(target.az);
    const x = target.x + across * c + depth * s;
    const z = target.z + depth * c - across * s;
    target.az += angle;
    const c2 = Math.cos(target.az);
    const s2 = Math.sin(target.az);
    aim(x - across * c2 - depth * s2, z - depth * c2 + across * s2);
    confine();
  }

  // Fingers twist slightly while pinching or panning. Turning starts only once
  // the net twist passes both an angle and an arc, then lasts for the gesture.
  const twistAngle = 0.12;
  const twistArc = 24;
  let twist = 0;
  let twisting = false;
  let touches = 0; // Counts every time someone moved the view on purpose.
  let locked = false; // Another camera shows the scene, so this view stays put.
  function setLocked(on) {
    locked = on;
    pointers.clear();
    canvas.classList.remove("drag");
  }

  canvas.style.touchAction = "none";
  if (canvas.tabIndex < 0) canvas.tabIndex = 0;
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      if (locked) return;
      touches++;
      const pixels =
        event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? height : 1;
      zoomBy(
        Math.exp(-event.deltaY * pixels * 0.00125),
        event.clientX,
        event.clientY,
      );
      wake();
    },
    { passive: false },
  );

  canvas.addEventListener("pointerdown", (event) => {
    if (locked || pointers.size >= 2) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
    twist = 0;
    twisting = false;
    canvas.classList.add("drag");
  });

  canvas.addEventListener("pointermove", (event) => {
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const dx = event.clientX - prev.clientX;
    const dy = event.clientY - prev.clientY;
    pointers.set(event.pointerId, event);
    // Pressure or contact changes alone must not wake the renderer.
    if (!dx && !dy) return;
    touches++;
    if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const other = a === event ? b : a;
      const x = prev.clientX - other.clientX;
      const y = prev.clientY - other.clientY;
      const distance = Math.hypot(x, y);
      if (distance > 1) {
        const midX = other.clientX + x / 2;
        const midY = other.clientY + y / 2;
        zoomBy(Math.hypot(x + dx, y + dy) / distance, midX, midY);
        const angle = Math.atan2(
          x * dy - y * dx,
          x * (x + dx) + y * (y + dy),
        );
        if (twisting) turn(angle, midX, midY);
        else {
          twist += angle;
          twisting = Math.abs(twist) > Math.max(twistAngle, twistArc / distance);
        }
      }
      pan(dx / 2, dy / 2);
    } else if (event.shiftKey || event.buttons & 2) {
      framing = null;
      target.az -= dx * 0.006;
      target.el = clamp(target.el + dy * 0.005, 0.31, 1.27);
      confine();
    } else pan(dx, dy);
    wake();
  });

  function release(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) canvas.classList.remove("drag");
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("lostpointercapture", release);
  canvas.addEventListener("keydown", (event) => {
    if (locked || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.startsWith("Arrow")) framing = null;
    switch (event.key) {
      case "ArrowLeft":
        target.az += 0.15;
        break;
      case "ArrowRight":
        target.az -= 0.15;
        break;
      case "ArrowUp":
        target.el = Math.min(1.27, target.el + 0.1);
        break;
      case "ArrowDown":
        target.el = Math.max(0.31, target.el - 0.1);
        break;
      case "+":
      case "=":
        zoomBy(1.2);
        break;
      case "-":
        zoomBy(1 / 1.2);
        break;
      case "Home":
        reset();
        break;
      default:
        return;
    }
    if (event.key.startsWith("Arrow")) confine();
    touches++;
    event.preventDefault();
    wake();
  });

  const waking =
    (action) =>
    (...values) => {
      action(...values);
      wake();
    };
  const moving = (action) =>
    waking((...values) => {
      touches++;
      action(...values);
    });
  return {
    update,
    /** Whether the view is still easing toward its target. */
    get moving() {
      // An invalid number compares as false here, so it cannot draw forever.
      return Object.keys(target).some(
        (key) => Math.abs(target[key] - current[key]) > 0,
      );
    },
    /** Whether the view shows what it was told to, not moved by hand since. */
    get framed() {
      return Boolean(framing);
    },
    /** Whether a finger or a mouse button holds the map. */
    get held() {
      return pointers.size > 0;
    },
    /** Changes whenever the view is moved by anything but a panel. */
    get touches() {
      return touches;
    },
    /** Ignore the mouse, fingers and keys while someone walks through the city. */
    setLocked,
    describe,
    visit: moving(visit),
    inspect: moving(inspect),
    reset: moving(reset),
    zoomBy: moving(zoomBy),
    north: moving(north),
    setRegion: moving(setRegion),
    setInset: waking(setInset),
    /** Where the view is going: { x, y, z, az, el, scale, px, py, pt }. */
    get target() {
      return { ...target };
    },
  };
}
