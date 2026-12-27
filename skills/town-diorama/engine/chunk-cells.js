// Cuts the close-up of a chunk into cells that are culled on their own. A chunk is far larger
// than most views, so without this its houses, streets and trees are all drawn for the few
// that are seen. Nothing is copied: the cells of a mesh share its vertices and are ranges of
// one index. From further away the whole mesh takes over again, with a single draw call.
import * as T from "three";

/** Cells along x and z. */
export const CELLS = [3, 2];
/** The same for trees, which are many and small. */
export const GROVES = [4, 3];
/** Width of the view in map units up to which trees have all their leaves. */
export const LEAVES = 4.5;
/** Width of the view in map units up to which the cells are drawn instead of the whole. */
export const CLOSE = 9;
/** Map units that a cell has at least. The chunks of a small town are no larger and stay whole. */
const LEAST = 1.5;

/** How many cells `rect` has along x and z: `most`, or fewer if they would become too small. */
function roomFor([, , w, d], most) {
  const fit = (size, limit) => Math.min(limit, Math.max(1, Math.floor(size / LEAST)));
  return [fit(w, most[0]), fit(d, most[1])];
}

/** Which cell of `rect` [x, z, width, depth] holds a place. What reaches out joins the edge. */
export function cellOf(x, z, [x0, z0, w, d], [nx, nz] = CELLS) {
  const i = Math.min(nx - 1, Math.max(0, Math.floor(((x - x0) / w) * nx))),
    j = Math.min(nz - 1, Math.max(0, Math.floor(((z - z0) / d) * nz)));
  return j * nx + i;
}

/** Sort trees, given as [x, z, ...], into the cells of `rect`. */
export function sortByCell(list, rect, most = CELLS) {
  const cells = roomFor(rect, most),
    out = Array.from({ length: cells[0] * cells[1] }, () => []);
  for (const item of list) out[cellOf(item[0], item[1], rect, cells)].push(item);
  return out;
}

/**
 * The meshes for the cells of `mesh`, whose index is put in their order. Triangles go by their
 * first corner. Each mesh knows how far its own triangles reach, for culling.
 */
export function cutIntoCells(mesh, rect, most = CELLS) {
  const cells = roomFor(rect, most),
    { geometry, material, castShadow, receiveShadow } = mesh,
    { array: at } = geometry.attributes.position,
    { array: index } = geometry.index,
    n = cells[0] * cells[1],
    home = new Uint8Array(index.length / 3),
    count = new Uint32Array(n);
  for (let t = 0; t < home.length; t++) {
    const k = index[t * 3] * 3;
    count[(home[t] = cellOf(at[k], at[k + 2], rect, cells))]++;
  }
  const from = new Uint32Array(n);
  for (let c = 1; c < n; c++) from[c] = from[c - 1] + count[c - 1];
  const next = from.slice(),
    sorted = new index.constructor(index.length),
    boxes = Array.from({ length: n }, () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (let t = 0; t < home.length; t++) {
    const box = boxes[home[t]],
      to = next[home[t]]++ * 3;
    for (let i = 0; i < 3; i++) {
      const v = (sorted[to + i] = index[t * 3 + i]);
      for (let k = 0; k < 3; k++) {
        const p = at[v * 3 + k];
        if (p < box[k]) box[k] = p;
        if (p > box[k + 3]) box[k + 3] = p;
      }
    }
  }
  geometry.setIndex(new T.BufferAttribute(sorted, 1));
  return boxes.flatMap((box, c) => {
    if (!count[c]) return [];
    const own = new T.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, attribute);
    own.setIndex(geometry.index);
    own.setDrawRange(from[c] * 3, count[c] * 3);
    own.boundingBox = new T.Box3(new T.Vector3(...box.slice(0, 3)), new T.Vector3(...box.slice(3)));
    own.boundingSphere = own.boundingBox.getBoundingSphere(new T.Sphere());
    const cell = new T.Mesh(own, material);
    Object.assign(cell, { castShadow, receiveShadow, visible: false });
    return [cell];
  });
}
