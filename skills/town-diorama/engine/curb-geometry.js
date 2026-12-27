import { shopEntrances } from "#town/places.js";
import { WIDEST } from "./road-metres.js";
import { RISE, RUN, walkwayHeight } from "./sidewalk-profile.js";

// Heights and upright faces of the raised pavements that road-paint.js lays. How high
// they stand is up to sidewalk-profile.js, which the walk follows as well.

const METRES = 150; // per unit
export const VERTICAL = 1.65 / METRES; // units per metre of height
const AROUND = 60; // metres beside a chunk in which streets shape its pavements
const LOW = 0.004; // metres; less than this needs no upright face

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

/* ---------- Heights ---------- */

/** A segment of regional-streets.js as the profile takes it, in metres. */
function inMetres({ a, b, l, w, kind, ux, uz, from, road, line }) {
  return {
    road: road ?? line, kind, w, ux, uz, from,
    ax: a[0] * METRES, az: a[1] * METRES, bx: b[0] * METRES, bz: b[1] * METRES,
    l: l * METRES,
  };
}
/**
 * The height of the pavements of a chunk as heightAt(x, z): metres above the ground at
 * a place in units. The lists are made once, as the profile is kept with them.
 */
export function createHeights(index, { x, z }, [wide, deep], crossings) {
  const margin = AROUND / METRES;
  const segments = index
    .near(x + wide / 2, z + deep / 2, (Math.hypot(wide, deep) / 2) * METRES + AROUND)
    .filter(({ seg }) => !seg.deck) // a bridge passes over the pavements below
    .map(({ seg }) => inMetres(seg));
  const nodes = crossings.filter(
    ([u, v]) => u > x - margin && u < x + wide + margin && v > z - margin && v < z + deep + margin,
  );
  return (u, v) => clamp(walkwayHeight(u, v, segments, nodes), 0, RISE);
}

/** Metres beside whatever opens a pavement within which its height may change. */
export const SLOPES = WIDEST + RUN + 0.2;

/** The stretches of a segment where a driveway lowers the pavement. */
export function drivewayRanges({ a, ux, uz, l, w }) {
  return shopEntrances.flatMap(({ ends }) => {
    const at = ends.map(([x, z]) => {
      const dx = (x - a[0]) * METRES,
        dz = (z - a[1]) * METRES;
      return [dx * ux + dz * uz, Math.abs(dz * ux - dx * uz)];
    });
    if (at.some(([, aside]) => aside > w / 2 + 14)) return [];
    const from = Math.min(at[0][0], at[1][0]) - SLOPES,
      to = Math.max(at[0][0], at[1][0]) + SLOPES;
    return to > 0 && from < l * METRES ? [[from, to]] : [];
  });
}

/* ---------- Pieces ---------- */

const STEP = 0.8; // metres between two looks at a slope
/**
 * Where a strip has to be divided so that straight pieces follow its height within
 * `tolerance` metres. `ranges` are the stretches in which it may change; `sample(s)`
 * returns the heights across the strip. Level and full places may stray by `exact`.
 */
export function stationsOf(ranges, from, to, sample, tolerance, exact = 1e-6) {
  const places = new Set([from, to]);
  for (const [low, high] of ranges) {
    // On whole steps, so that stretches that overlap share their places.
    const last = Math.min(to, high + STEP);
    for (let k = Math.ceil(Math.max(from, low - STEP) / STEP); k * STEP < last; k++) places.add(k * STEP);
  }
  const at = [...places].sort((a, b) => a - b),
    heights = at.map(sample);
  // Crossings stay truly level and kerbs truly full: only the slopes between are rounded.
  const allowed = (h) => (h < 1e-6 || h > RISE - 1e-6 ? exact : tolerance);
  // From where on all heights up to a place are the same. Most of a pavement is level.
  const level = at.map(() => 0);
  for (let k = 1; k < at.length; k++)
    level[k] = heights[k].every((h, n) => h === heights[k - 1][n]) ? level[k - 1] : k;
  const straight = (i, j) => {
    if (level[j] <= i) return true;
    for (let k = i + 1; k < j; k++) {
      const t = (at[k] - at[i]) / (at[j] - at[i]);
      if (
        heights[k].some(
          (h, n) => Math.abs(heights[i][n] + (heights[j][n] - heights[i][n]) * t - h) > allowed(h),
        )
      )
        return false;
    }
    return true;
  };
  const kept = [];
  for (let i = 0, j = 2; j < at.length; j++)
    if (!straight(i, j)) {
      i = j - 1;
      kept.push(at[i]);
    }
  return kept;
}

/**
 * The edges of a raised outline that need an upright face, as { a, b, ha, hb, nx, nz }
 * with the face to the outside. `wanted(i, j)` picks edges by their corners. As they
 * share their corners with the outline, no gap can open between the two.
 */
export function facesOf(outline, heights, wanted) {
  const faces = [];
  outline.forEach((a, i) => {
    const j = (i + 1) % outline.length,
      b = outline[j];
    if (Math.max(heights[i], heights[j]) < LOW || !wanted(i, j)) return;
    const ex = b[0] - a[0],
      ez = b[1] - a[1],
      l = Math.hypot(ex, ez);
    if (l * METRES < 0.001) return;
    faces.push({ a, b, ha: heights[i], hb: heights[j], nx: -ez / l, nz: ex / l });
  });
  return faces;
}

/* ---------- Shared corners ---------- */

/** A list in which equal places of one style share their entry, except within one piece. */
function sharing() {
  const items = [],
    styles = new Map();
  return {
    items,
    // Places are equal to a billionth of a unit. Those with the same x form a chain.
    add([x, z], item, own, style = "") {
      let known = styles.get(style);
      if (!known) styles.set(style, (known = new Map()));
      const u = Math.round(x * 1e9),
        v = Math.round(z * 1e9),
        first = known.get(u);
      let place = first;
      while (place && place.v !== v) place = place.next;
      if (!place) known.set(u, (place = { v, n: -1, next: first }));
      if (place.n < 0 || own.includes(place.n)) place.n = items.push(item) - 1;
      own.push(place.n);
    },
  };
}
/**
 * Let neighbouring pieces { p, h } share their corners: { corners: [{ q, h, piece }],
 * fans }, a fan being the numbers of the corners of one piece. Pieces that differ in
 * `styleOf(piece)` share nothing.
 */
export function weldTops(pieces, styleOf = () => "") {
  const { items: corners, add } = sharing();
  const fans = pieces.map((piece) => {
    const own = [],
      style = styleOf(piece);
    piece.p.forEach((q, i) => add(q, { q, h: piece.h?.[i] ?? 0, piece }, own, style));
    return own;
  });
  return { corners, fans };
}
/**
 * The same for upright faces: one wall for each direction, as { nx, nz, posts, spans }.
 * A post { q, h } stands for two vertices, and a span joins two posts. Faces that turn by
 * less than `bend` radians count as one direction.
 */
export function weldFaces(faces, bend = 1e-4) {
  const walls = [],
    least = Math.cos(bend);
  for (const { a, b, ha, hb, nx, nz } of faces) {
    let wall = walls.find((w) => w.nx * nx + w.nz * nz >= least);
    if (!wall) walls.push((wall = { nx, nz, spans: [], ...sharing() }));
    const own = [];
    wall.add(a, { q: a, h: ha }, own);
    wall.add(b, { q: b, h: hb }, own);
    wall.spans.push(own);
  }
  return walls.map(({ nx, nz, items, spans }) => ({ nx, nz, posts: items, spans }));
}
