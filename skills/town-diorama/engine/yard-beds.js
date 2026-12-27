// Planting beds on the open paving between buildings of the regional map. What lies there
// is not in the map: lot-surface.js and block-ground.js infer it from the footprints and
// leave wide beige ground. These beds are invented as well. They follow walls and streets at
// a distance, like the lawns between the houses of a dense quarter, and leave ways between
// them. Lengths are in metres unless noted.

import { BANK } from "./riverbanks.js";
import { inside } from "./block-paving.js";
import { BARE, LAWN, PAVED } from "./yard-cover.js";

const METRES = 150; // in a unit
/** Paving left between a bed and whatever ends its yard: a wall, a street or a lawn. */
export const WAY = 1.5;
/**
 * Pixels a unit of the yard that the beds are planned on. Coarser ones cannot tell WAY from a
 * wall, and phones have to agree with desktops.
 */
export const YARD_DENSITY = 60;
const PATCH = [26, 11], // sizes of the drifts that shape the beds
  SHARE = 0.46, // of the drifts that stay paved
  OLD = 0.14, // more of them among old houses
  SLOPE = 26, // how steeply a bed ends within a yard, for the width of the ways
  LEAST = 24, // square metres of the smallest bed
  HOLE = 12; // and of the smallest opening in one
/** Metres that a bed is wide at least: a strip of lawn on its own looks spilt. */
export const SLIM = 2.2;

const part = (n) => n - Math.floor(n);
const hash = (i, j) => part(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);

const MAIN = new Set(["primary", "secondary", "tertiary"]);
// No yard, though the map may have it within one.
const used = new Set(["water", "pitch", "playground"]);
// What keeps the beds at a distance, on top of WAY: the pavement of a street, which is broad and has
// trees of its own along the main ones, a footpath, the bank of a stream, the
// foot of a wall and the goods and guests before a shop.
const KEEP = { street: 2.4, avenue: 6.5, path: 0.4, rail: 5, water: BANK, wall: 0.4, shop: 3.2 };
/**
 * Paint whatever stands on the yards of `rect` or runs through them, for createYardCover().
 * `clearings` are the grounds of models, as [x0, x1, z0, z1], and `courts` outlines of paving.
 */
export function cutYards(ctx, map, [x, z, w, d], clearings = [], courts = []) {
  const near = ({ box: b }) => b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z;
  const trace = (p, close) => {
    p.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
    if (close) ctx.closePath();
  };
  ctx.fillStyle = ctx.strokeStyle = BARE;
  ctx.lineJoin = ctx.lineCap = "round";
  const buildings = map.buildings.filter(near);
  for (const shop of [false, true]) {
    ctx.beginPath();
    for (const b of buildings) if (Boolean(b.shop) === shop) trace(b.p, true);
    ctx.lineWidth = (2 * (shop ? KEEP.shop : KEEP.wall)) / METRES;
    ctx.fill("nonzero");
    ctx.stroke();
  }
  const lines = [
    ...map.streams.filter(near).map((o) => [o.p, o.w + 2 * KEEP.water]),
    ...map.roads.filter(near).map(({ p, w: wide, kind }) => [
      p,
      kind === "path" ? 2.4 + 2 * KEEP.path : wide + 2 * (kind === "rail" ? KEEP.rail : MAIN.has(kind) ? KEEP.avenue : KEEP.street),
    ]),
  ];
  for (const [p, metres] of lines) {
    ctx.beginPath();
    trace(p);
    ctx.lineWidth = metres / METRES;
    ctx.stroke();
  }
  ctx.beginPath();
  for (const { rings } of map.areas.filter((a) => used.has(a.kind) && near(a))) for (const p of rings) trace(p, true);
  for (const [x0, x1, z0, z1] of clearings) trace([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], true);
  for (const p of courts) trace(p, true);
  for (const { p } of (map.ranges ?? []).filter(near)) trace(p, true); // turf within nets
  ctx.fill("nonzero");
}

/** Smooth noise from 0 to 1 over a grid, with hills of `size` units. Agrees across chunks. */
function drifts([x0, z0, w, d], size) {
  const i0 = Math.floor(x0 / size),
    j0 = Math.floor(z0 / size),
    nx = Math.ceil(w / size) + 3,
    nz = Math.ceil(d / size) + 3,
    knots = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) knots[j * nx + i] = hash(i0 + i, j0 + j);
  return (x, z) => {
    const u = x / size - i0,
      v = z / size - j0,
      i = Math.floor(u),
      j = Math.floor(v),
      s = (u - i) * (u - i) * (3 - 2 * (u - i)),
      t = (v - j) * (v - j) * (3 - 2 * (v - j)),
      n = j * nx + i;
    return (
      (knots[n] * (1 - s) + knots[n + 1] * s) * (1 - t) + (knots[n + nx] * (1 - s) + knots[n + nx + 1] * s) * t
    );
  };
}

/** Pixels from each paved one to the nearest of another kind, up to 60. The edge counts as one. */
export function openness(codes, wide, deep) {
  const far = new Uint8Array(codes.length); // in thirds of a pixel
  const step = (n, near, more) => {
    if (far[near] + more < far[n]) far[n] = far[near] + more;
  };
  for (let j = 1; j < deep - 1; j++)
    for (let n = j * wide + 1, end = n + wide - 2; n < end; n++) {
      if (codes[n] !== PAVED) continue;
      far[n] = 180;
      step(n, n - 1, 3);
      step(n, n - wide, 3);
      step(n, n - wide - 1, 4);
      step(n, n - wide + 1, 4);
    }
  for (let j = deep - 2; j > 0; j--)
    for (let n = j * wide + wide - 2, end = n - wide + 2; n > end; n--) {
      if (!far[n]) continue;
      step(n, n + 1, 3);
      step(n, n + wide, 3);
      step(n, n + wide + 1, 4);
      step(n, n + wide - 1, 4);
    }
  return far;
}

/**
 * The outlines of `field` > 0 as rings of x, z pairs in pixels, holes among them, all of them
 * closed as the field has to be negative along its border.
 */
export function outlines(field, wide, deep) {
  // An edge of the grid is 2n from pixel n to the right, and 2n + 1 from it downwards. Every
  // edge that the outline crosses leads on to the next one, with the inside on its right.
  const next = new Map();
  for (let j = 0; j < deep - 1; j++)
    for (let i = 0; i < wide - 1; i++) {
      const n = j * wide + i,
        a = field[n] > 0,
        b = field[n + 1] > 0,
        c = field[n + wide + 1] > 0,
        d = field[n + wide] > 0;
      if (a === b && b === c && c === d) continue;
      const top = 2 * n,
        left = top + 1,
        right = 2 * (n + 1) + 1,
        bottom = 2 * (n + wide);
      const sides = [[a, b, top], [b, c, right], [c, d, bottom], [d, a, left]];
      // Walk around the square: leave where the inside ends, enter where it begins again.
      const out = sides.filter(([p, q]) => p && !q),
        back = sides.filter(([p, q]) => !p && q);
      if (out.length === 1) next.set(back[0][2], out[0][2]);
      else
        // Two corners across from each other stay apart.
        for (const [, , edge] of back) {
          const k = sides.findIndex((o) => o[2] === edge);
          next.set(edge, sides[(k + 1) % 4][2]);
        }
    }
  const point = (edge) => {
    const n = edge >> 1,
      other = edge & 1 ? n + wide : n + 1,
      t = field[n] / (field[n] - field[other]);
    return [(n % wide) + (edge & 1 ? 0 : t), Math.floor(n / wide) + (edge & 1 ? t : 0)];
  };
  const rings = [];
  for (const start of next.keys()) {
    const ring = [];
    for (let edge = start; next.has(edge); ) {
      ring.push(...point(edge));
      const to = next.get(edge);
      next.delete(edge);
      edge = to;
    }
    if (ring.length >= 6) rings.push(ring);
  }
  return rings;
}

const OUTER = -1; // the sign of doubled() for the outline of a bed, not of a hole
/** Twice the area of a ring of x, z pairs, negative for one that runs the other way. */
function doubled(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2)
    sum += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
  return sum;
}

/**
 * The beds of a `yard` of createYardCover(), as rings of x, z pairs in units, holes among
 * them. Its codes turn to LAWN below them, so that plants follow. `quarter(x, z)` is 1 among old
 * houses, whose yards are of concrete, see home-plots.js: fewer beds lie there.
 */
export function planBeds(yard, quarter = () => 0) {
  const { codes, wide, deep, density, rect } = yard,
    [x0, z0] = rect,
    pixel = METRES / density,
    far = openness(codes, wide, deep),
    [broad, fine] = PATCH.map((size) => drifts(rect, size / METRES));
  const field = new Float32Array(codes.length).fill(-1);
  for (let n = 0; n < field.length; n++) {
    if (!far[n]) continue;
    const room = (far[n] / 3 - 0.5) * pixel - WAY;
    if (room <= -1) continue;
    const x = x0 + ((n % wide) + 0.5) / density,
      z = z0 + (Math.floor(n / wide) + 0.5) / density,
      hill = 0.68 * broad(x, z) + 0.32 * fine(x, z);
    if (hill <= SHARE - 1 / SLOPE) continue;
    field[n] = Math.min(room, (hill - SHARE - OLD * quarter(x, z)) * SLOPE);
  }
  const beds = [];
  const placed = (ring) => Float32Array.from(ring, (v, i) => (i % 2 ? z0 : x0) + (v + 0.5) / density);
  /** No plants without their bed. */
  const erase = (ring) => {
    const [us, vs] = [0, 1].map((k) => ring.filter((_, i) => i % 2 === k)),
      points = us.map((u, i) => [u, vs[i]]);
    for (let j = Math.ceil(Math.min(...vs)); j <= Math.max(...vs); j++)
      for (let i = Math.ceil(Math.min(...us)); i <= Math.max(...us); i++) if (inside([points], [i, j])) field[j * wide + i] = -1;
  };
  for (const ring of outlines(field, wide, deep)) {
    const twice = doubled(ring);
    if (twice * OUTER < 0) {
      if (Math.abs(twice) >= (2 * HOLE) / pixel ** 2) beds.push(placed(ring));
      continue;
    }
    // A strip has half of its outline on each side.
    const round = ring.reduce((sum, v, i) => (i % 2 ? sum : sum + Math.hypot(ring[(i + 2) % ring.length] - v, ring[(i + 3) % ring.length] - ring[i + 1])), 0);
    if (Math.abs(twice) >= (2 * LEAST) / pixel ** 2 && Math.abs(twice) / round >= SLIM / pixel) beds.push(placed(ring));
    else erase(ring);
  }
  for (let n = 0; n < field.length; n++) if (field[n] > 0) codes[n] = LAWN;
  return beds;
}

const tones = { kerb: "#ded5c4", lawn: "#4f8038", shade: "#33602c" };
/**
 * Paint `beds` on a context scaled to map units: a pale edging, lawn and shade along its rim.
 * Only within `rect` [x, z, width, depth], if there is one.
 */
export function paintBeds(ctx, beds, rect = null) {
  if (!beds.length) return;
  ctx.save();
  if (rect) {
    ctx.beginPath();
    ctx.rect(...rect);
    ctx.clip();
  }
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (const ring of beds) {
    const at = (i) => ring[(i + ring.length) % ring.length];
    // Through the middles between the points, for smooth curves.
    ctx.moveTo((at(-2) + at(0)) / 2, (at(-1) + at(1)) / 2);
    for (let i = 0; i < ring.length; i += 2)
      ctx.quadraticCurveTo(at(i), at(i + 1), (at(i) + at(i + 2)) / 2, (at(i + 1) + at(i + 3)) / 2);
    ctx.closePath();
  }
  ctx.lineWidth = 1.3 / METRES;
  ctx.strokeStyle = tones.kerb;
  ctx.stroke();
  ctx.fillStyle = tones.lawn;
  ctx.fill("evenodd");
  ctx.clip("evenodd");
  ctx.strokeStyle = tones.shade;
  for (const [width, alpha] of [[3.4, 0.22], [1.6, 0.4]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width / METRES;
    ctx.stroke();
  }
  ctx.restore();
}
