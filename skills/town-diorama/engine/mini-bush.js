// The shrub of the regional map. Beds, banks and the feet of street trees hold thousands of
// them, all instances of one shape: a dark heart under the leaf cards that the miniature trees
// wear, see mini-leaf.js. A plain one of a few faces stands in for it in wider views.
import * as T from "three";
import { PLAIN_UV, sprigCards } from "./mini-leaf.js";

/** Radius of the shape in units. */
export const BUSH = 0.01;
/** Cells of a chunk along x and z. There are far more shrubs than trees, so they are culled finer. */
export const THICKETS = [6, 5];
/** Width of a view in units up to which shrubs wear leaves. */
export const LEAFY = 2.6;
/** The same for the shadows of shrubs and people. */
export const SMALL_SHADOWS = 1.7;
const TAU = Math.PI * 2,
  GOLDEN = Math.PI * (3 - Math.sqrt(5)),
  HEIGHT = 1.15; // in radii
const part = (n) => n - Math.floor(n);

/** `small` is the plain one. Phones wear fewer cards. */
export function makeBush({ compact = false, small = false } = {}) {
  const out = { position: [], normal: [], color: [], uv: [], index: [] };
  const put = (p, n, light, uv) => {
    out.position.push(p.x * BUSH, p.y * BUSH, p.z * BUSH);
    out.normal.push(n.x, n.y, n.z);
    out.color.push(light, light, light);
    out.uv.push(...uv);
    return out.position.length / 3 - 1;
  };
  // The heart: two uneven rings and a top. On its own it is as large as the leaves would be.
  const sides = 5,
    size = small ? 1 : 0.74,
    p = new T.Vector3(),
    n = new T.Vector3();
  const ring = (turn, wide, y, light) =>
    Array.from({ length: sides }, (_, i) => {
      const a = ((i + turn) / sides) * TAU,
        r = size * wide * (0.92 + 0.16 * part(i * 0.62 + turn));
      p.set(Math.cos(a) * r, y * HEIGHT * size, Math.sin(a) * r);
      n.set(p.x, 0.25 + p.y * 0.8, p.z).normalize();
      return put(p, n, light, PLAIN_UV);
    });
  const [low, mid, high] = small ? [0.5, 0.95, 1.3] : [0.3, 0.42, 0.5],
    foot = ring(0, 0.86, 0, low),
    brow = ring(0.5, 0.88, 0.6, mid),
    top = put(p.set(0, HEIGHT * size, 0), n.set(0, 1, 0), high, PLAIN_UV);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    out.index.push(foot[i], brow[i], foot[j], foot[j], brow[i], brow[j], top, brow[j], brow[i]);
  }
  if (!small) {
    const cards = sprigCards("leaf"),
      { position, normal, uv } = cards.attributes,
      count = compact ? 6 : 12,
      way = new T.Vector3(),
      tip = new T.Vector3(),
      side = new T.Vector3(),
      m = new T.Matrix4(),
      turn = new T.Matrix3();
    for (let k = 0; k < count; k++) {
      // Even over the dome, from the ground to its top.
      const up = 0.12 + (0.86 * (k + 0.5)) / count,
        a = k * GOLDEN,
        flat = Math.sqrt(1 - up * up),
        reach = compact ? 0.62 : 0.5 + 0.1 * part(k * 0.38);
      way.set(Math.cos(a) * flat, up, Math.sin(a) * flat);
      // The leaves of a card point to -Z: up along the dome, and away from its middle on top.
      tip.set(way.x * 0.5, 0.8, way.z * 0.5).addScaledVector(way, -tip.dot(way));
      tip.normalize().applyAxisAngle(way, (part(k * 0.73) - 0.5) * 1.3);
      side.crossVectors(tip, way).normalize();
      m.makeBasis(side, way, tip.negate()).scale(p.set(reach, reach, reach));
      m.setPosition(way.x * 0.58, way.y * 0.58 * HEIGHT + 0.06, way.z * 0.58);
      turn.getNormalMatrix(m);
      const first = out.position.length / 3;
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(m);
        n.fromBufferAttribute(normal, i).applyNormalMatrix(turn).lerp(way, 0.4).normalize();
        put(p, n, 0.72 + 0.5 * T.MathUtils.clamp(p.y / HEIGHT, 0, 1), [uv.getX(i), uv.getY(i)]);
      }
      const { array } = cards.index;
      // The last of three cards only shows where the dome is seen from the side.
      const used = k % 3 ? array.length - 6 : array.length;
      for (let i = 0; i < used; i++) out.index.push(first + array[i]);
    }
    cards.dispose();
  }
  const g = new T.BufferGeometry();
  for (const [name, width] of [["position", 3], ["normal", 3], ["color", 3], ["uv", 2]])
    g.setAttribute(name, new T.Float32BufferAttribute(out[name], width));
  g.setIndex(out.index);
  return g;
}

/** An instanced mesh of `shrubs`, each [x, y, z, radius, color, turn, height], or null. */
export function thicket(shrubs, shape, material) {
  if (!shrubs.length) return null;
  const mesh = new T.InstancedMesh(shape, material, shrubs.length),
    dummy = new T.Object3D(),
    color = new T.Color();
  shrubs.forEach(([x, y, z, r, leaf, turn, tall], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, turn, 0);
    // Not quite round, seen from above.
    dummy.scale.set(r / BUSH, (r / BUSH) * tall, (r / BUSH) * (1.75 - 0.75 * tall));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.copy(leaf).multiplyScalar(0.92 + 0.24 * part(turn * 7)));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}
