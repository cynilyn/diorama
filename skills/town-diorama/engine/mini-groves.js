// Miniature trees for the close-ups of the regional map. The trees that look largest on the
// screen give way to detailed models, a few of them to the finest ones. The instance that
// is replaced stays in its grove, shrunk out of sight below the ground, and gets its exact
// matrix back afterwards.
import * as T from "three";
import { miniTreeMaterial } from "./mini-leaf.js";
import { leaves, speciesAt, treeLook } from "./urban-trees.js";

export const HEIGHT = 2.65; // of the models, in crown radii
/** Most trees replaced at once. */
export const limits = (compact) => (compact ? { hero: 2, middle: 48 } : { hero: 4, middle: 100 });
/** Height on the screen in CSS pixels at which a tree gains a tier, and loses it again. */
export const sizes = { middle: [26, 20], hero: [130, 106] };

const CELL = 1; // side of the squares that sort a grove, in units
const HIDDEN = 1e-4; // not 0, as the foliage shader divides by the scale
const EDGE = 1.15; // trees this far outside the view count too, for the next steps of a pan
// The camera moves this far before trees are chosen anew.
const STEP = { pixels: 60, walk: 0.015, turn: 0.06, zoom: 1.06 };

// From above the finest trees belong at the center, a little towards the viewer, where no
// other tree stands in front. `crown` is the middle of the canopy, in heights of the tree.
const FOCUS = { crown: 0.68, y: -0.08, pull: 0.6, spill: 0.3 };
// A tree that is already replaced only yields to one that is better by this much.
const HELD = { map: { hero: 1.22, middle: 1.1 }, walk: { hero: 1.4, middle: 1.2 } };

const shapes = { pine: "pine", cherry: "cherry", fir: "fir" }; // all others are modelled on the zelkova
const plain = [1, 1, 1];
// Brings the orange of the zelkova in autumn to the hue of the stand.
const autumn = { ginkgo: [0.98, 1.24, 0.95], maple: [0.98, 0.66, 0.72], oak: [0.84, 0.9, 0.85] };
const meanLeaf = leaves.reduce((sum, c) => sum.add(c), new T.Color(0, 0, 0)).multiplyScalar(1 / leaves.length);
/** Carries the leaf color of a tree in summer over to its model, which is painted a mean green. */
export const summerTint = ({ leaf }) =>
  ["r", "g", "b"].map((k) => Math.min(1.45, Math.max(0.55, leaf[k] / meanLeaf[k])));

/** Heights of a grove's trees, and the squares they stand in. */
function survey(mesh) {
  const at = mesh.instanceMatrix.array,
    tall = new Float32Array(mesh.count),
    cells = new Map(),
    p = new T.Vector3();
  for (let i = 0; i < mesh.count; i++) {
    const x = at[i * 16 + 12],
      y = at[i * 16 + 13],
      z = at[i * 16 + 14];
    tall[i] = at[i * 16 + 5] * HEIGHT;
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { items: [], box: new T.Box3(), tallest: 0 }));
    cell.items.push(i);
    cell.box.expandByPoint(p.set(x, y, z)).expandByPoint(p.set(x, y + tall[i], z));
    cell.tallest = Math.max(cell.tallest, tall[i]);
  }
  for (const cell of cells.values()) {
    cell.ball = cell.box.getBoundingSphere(new T.Sphere());
    delete cell.box;
  }
  return { mesh, tall, cells: [...cells.values()], shown: new Map() };
}

/**
 * `make({ species, season, tier, compact })` returns the geometry of a model, with its foot
 * at the origin. Its meshes join `group`, at most one for each tier and species.
 */
export function createMiniGroves({ make, compact = false }) {
  const group = new T.Group(),
    material = miniTreeMaterial(),
    most = limits(compact),
    pools = new Map(),
    surveys = new WeakMap();
  group.name = "mini-groves";
  material.userData.foliage = material.userData.leaves = true; // the climate leaves its colors alone
  let season = "summer",
    placed = [], // { grove, i, tier, key, matrix, color, saved }
    seen = [], // the groves of the last choice
    pose = null,
    due = false; // a model is still to be built
  const view = new T.Matrix4();

  function hide(entry) {
    const { instanceMatrix } = entry.grove.mesh,
      { array } = instanceMatrix,
      at = entry.i * 16;
    entry.saved = array.slice(at, at + 12);
    for (let k = 0; k < 12; k++) array[at + k] *= HIDDEN;
    instanceMatrix.addUpdateRange(at, 12);
    instanceMatrix.needsUpdate = true;
    entry.grove.shown.set(entry.i, entry);
  }
  function restore({ grove, i, saved }) {
    const { instanceMatrix } = grove.mesh;
    instanceMatrix.array.set(saved, i * 16);
    instanceMatrix.addUpdateRange(i * 16, 12);
    instanceMatrix.needsUpdate = true;
    grove.shown.delete(i);
  }

  function describe(grove, i) {
    const m = grove.mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16),
      { seeds, lights } = grove.mesh.userData.grove,
      tint = seeds[i * 2],
      stand = seeds[i * 2 + 1] < 0 ? undefined : seeds[i * 2 + 1],
      kind = speciesAt(m[12], m[14], tint, stand);
    // Without the lean that marks the species, see foliage-detail.js.
    const matrix = new T.Matrix4().set(
      m[0], 0, m[8], m[12],
      // grove() in region.js sinks the foot by a tenth of the radius, wherever it stands.
      0, m[5], 0, m[13] + Math.hypot(m[0], m[2]) * 0.1,
      m[2], 0, m[10], m[14],
      0, 0, 0, 1,
    );
    const look = treeLook(tint, stand);
    const color = new T.Color(
      ...(season === "summer" ? summerTint(look) : (season === "autumn" && autumn[kind]) || plain),
    );
    color.multiplyScalar(look.shade * (lights?.[i] ?? 1));
    return { grove, i, shape: shapes[kind] ?? "zelkova", matrix, color };
  }

  /** Key of the mesh for a tier and shape, or null while it may not be built yet. */
  function pool(tier, shape, spend) {
    const key = `${tier}:${shape}`;
    if (pools.has(key)) return key;
    if (!spend()) {
      due = true;
      return null;
    }
    // Trees wait among the middle ones for the finest model.
    const mesh = new T.InstancedMesh(
      make({ species: shape, season, tier, compact }),
      material,
      tier === "hero" ? most.hero : most.hero + most.middle,
    );
    mesh.name = key;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.castShadow = mesh.receiveShadow = true;
    pools.set(key, mesh);
    group.add(mesh);
    return key;
  }

  function fill() {
    for (const mesh of pools.values()) mesh.count = 0;
    for (const { key, matrix, color } of placed) {
      const mesh = pools.get(key);
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count++, color);
    }
    for (const mesh of pools.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  /** Whether the camera has moved enough since the last choice, which it then becomes. */
  function moved(camera, height) {
    const flat = Boolean(camera.isOrthographicCamera),
      scale = (height / 2) * camera.projectionMatrix.elements[5], // pixels a unit, at depth 1
      position = new T.Vector3().setFromMatrixPosition(camera.matrixWorld),
      turn = new T.Quaternion().setFromRotationMatrix(camera.matrixWorld);
    if (pose && pose.flat === flat) {
      const shift = pose.position.distanceTo(position),
        zoom = Math.max(scale / pose.scale, pose.scale / scale);
      if (
        zoom < STEP.zoom &&
        pose.turn.angleTo(turn) < STEP.turn &&
        (flat ? shift * scale < STEP.pixels : shift < STEP.walk)
      )
        return false;
    }
    pose = { flat, scale, position, turn };
    return true;
  }

  /** Trees in view that are large enough, the most prominent ones first. */
  function candidates(camera, groves) {
    const { flat, scale } = pose,
      p = camera.projectionMatrix.elements,
      m = view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements,
      // How much of a radius reaches across the edges of the view.
      wide = flat ? Math.abs(p[0]) : Math.hypot(p[0], EDGE),
      high = flat ? Math.abs(p[5]) : Math.hypot(p[5], EDGE),
      [enter, leave] = sizes.middle,
      held = flat ? HELD.map : HELD.walk,
      list = [];
    for (const grove of groves) {
      const at = grove.mesh.instanceMatrix.array;
      for (const { items, ball, tallest } of grove.cells) {
        const { x, y, z } = ball.center,
          r = ball.radius,
          w = m[3] * x + m[7] * y + m[11] * z + m[15],
          nearest = flat ? 1 : Math.max(w - r, 1e-4);
        if (w < -r || (scale * tallest) / nearest < leave) continue;
        if (Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > EDGE * w + wide * r) continue;
        if (Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > EDGE * w + high * r) continue;
        for (const i of items) {
          const u = at[i * 16 + 12],
            h = at[i * 16 + 13] + grove.tall[i] / 2,
            v = at[i * 16 + 14],
            depth = m[3] * u + m[7] * h + m[11] * v + m[15];
          if (depth <= 0) continue;
          const pixels = (scale * grove.tall[i]) / depth,
            old = grove.shown.get(i);
          if (pixels < (old ? leave : enter)) continue;
          const sx = (m[0] * u + m[4] * h + m[8] * v + m[12]) / depth,
            sy = (m[1] * u + m[5] * h + m[9] * v + m[13]) / depth,
            a = Math.abs(sx),
            b = Math.abs(sy);
          // A crown is about as wide as it is tall, so half of it may reach into view.
          const half = pixels / (2 * scale);
          if (a > EDGE + half * p[0] || b > EDGE + half * p[5]) continue;
          let score = pixels * (old ? held[old.tier] : 1);
          if (flat) {
            const rise = (FOCUS.crown - 0.5) * grove.tall[i],
              r = grove.tall[i] / HEIGHT,
              cx = sx + m[4] * rise,
              cy = sy + m[5] * rise,
              // From -1, just inside the view, to 1, just outside.
              out = Math.max((Math.abs(cx) - 1) / (r * wide), (Math.abs(cy) - 1) / (r * high)),
              spill = Math.min(1, Math.max(0, (out + 1) / 2));
            score *= 1 - FOCUS.pull * Math.min(1, Math.hypot(cx, cy - FOCUS.y));
            score *= 1 - FOCUS.spill * spill;
          } else score *= 1 - 0.35 * Math.min(1, Math.hypot(a, b));
          list.push({ grove, i, old, pixels, score });
        }
      }
    }
    return list.sort((a, b) => b.score - a.score);
  }

  /**
   * Choose the trees for this view among `meshes`, the visible close-up groves. `height` is
   * that of the canvas in CSS pixels. `spend()` grants the time to build one model.
   * Returns whether anything changed.
   */
  function update(camera, meshes, height, spend = () => true) {
    if (season === "winter" || !(height > 0)) meshes = [];
    const same = meshes.length === seen.length && meshes.every((mesh, i) => mesh === seen[i]);
    if (!meshes.length && same) return false;
    if (!moved(camera, height) && same && !due) return false;
    seen = meshes;
    due = false;
    const groves = meshes.map((mesh) => {
      if (!surveys.has(mesh)) surveys.set(mesh, survey(mesh));
      return surveys.get(mesh);
    });
    const next = [],
      count = { hero: 0, middle: 0 };
    let changed = false;
    for (const { grove, i, old, pixels } of candidates(camera, groves)) {
      const hero =
        count.hero < most.hero && pixels >= sizes.hero[old?.tier === "hero" ? 1 : 0];
      if (!hero && count.middle >= most.middle) {
        if (count.hero >= most.hero) break;
        continue;
      }
      const tier = hero ? "hero" : "middle",
        entry = old ?? describe(grove, i),
        key = pool(tier, entry.shape, spend) ?? (hero ? pool("middle", entry.shape, spend) : null);
      if (!key) continue; // stays as it is until its model is there
      count[tier]++;
      if (entry.key !== key) changed = true;
      entry.key = key;
      entry.tier = tier;
      next.push(entry);
    }
    const kept = new Set(next);
    for (const entry of placed)
      if (!kept.has(entry)) {
        restore(entry);
        changed = true;
      }
    for (const entry of next) if (!entry.saved) hide(entry);
    placed = next;
    if (changed) fill();
    return changed;
  }

  /** Give a grove all its trees back, before it is cached or disposed of. */
  function release(mesh) {
    seen = seen.filter((o) => o !== mesh);
    if (!surveys.get(mesh)?.shown.size) return;
    placed = placed.filter((entry) => {
      if (entry.grove.mesh !== mesh) return true;
      restore(entry);
      return false;
    });
    fill();
  }

  /** Choose anew at the next update, whichever trees have been shown so far. */
  function forget() {
    placed.forEach(restore);
    placed = [];
    seen = [];
    pose = null;
    due = false;
    fill();
  }

  /** Drop all models. Those of the new season are built when they are next needed. */
  function setSeason(next) {
    if (next === season) return;
    season = next;
    placed.forEach(restore);
    placed = [];
    seen = [];
    pose = null;
    due = false;
    for (const mesh of pools.values()) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    pools.clear();
  }

  return { group, update, release, forget, setSeason };
}
