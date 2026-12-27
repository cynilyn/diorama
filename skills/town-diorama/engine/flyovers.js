import * as T from "three";
import { waterBridges } from "./bridge-detail.js";
import { EDGE_BEAM } from "./flyover-grade.js";
import { opposed, PARAPET, RIM, sideOf } from "./deck-parapets.js";
import { beyond, indexBoxes } from "./box-index.js";
import { decksOf, deckNormals, METRES } from "./walk-path.js";
import { isRamp } from "./road-flow.js";

// Road overpasses over land on the regional map: girders, concrete piers with their caps,
// abutments, barriers and rails. The decks themselves are drawn by addBridges() in
// region.js, and deck-details.js draws this for those that are seen from close by.
// Bridges over water belong to bridge-detail.js.


const SOLID = -1, // codes of the `facade` attribute, see region.js
  REFLECTOR = -4; // glows faintly after dark
// Units from the deck.
const CAP = 0.013, // height of a pier cap in the middle
  CAP_END = 0.006; // and at both ends
const LEAST_COLUMN = 0.007, // units of a column that have to show below the cap
  HEADROOM = 0.043; // units kept free between a carriageway and a cap above it
const PORTALS = [2.5, 5, 7.5, 10]; // metres from a deck to the columns beside it
/** So much lower may a deck beside lie at most: a pier begins below its surface as well. */
export const HIDES = EDGE_BEAM - 0.001;
const CAP_THICK = 0.9; // metres to each side
/**
 * Units from the deck down to its girders, just inside the foot of the edge beam, and to
 * the slab between them. Decks planned by flyover-grade.js are slimmer than the others.
 */
function depthOf({ levels }) {
  const girder = (levels ? EDGE_BEAM : 0.035) - 0.0005;
  return { girder, slab: girder * 0.55 };
}

const color = (hex) => new T.Color(hex);
const CONCRETE = color("#c3c1b5"),
  PALE = color("#dedccf"),
  FASCIA = color("#aaa99f"),
  SHADE = color("#7f827c"),
  RIB = color("#9b9c94"),
  STEEL = color("#87938f"),
  AMBER = color("#e0a04a");

/* ---------- Plan ---------- */

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const mix = (a, b, t) => a + (b - a) * t;
const meet = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];

/** Distance of a point from the segment ab, and where along it: 0 to 1. */
function toSegment([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax,
    dz = bz - az;
  const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return { d: Math.hypot(x - ax - t * dx, z - az - t * dz), t };
}
/** Distance of two segments, and where along the second one. */
function between(a, b, c, d) {
  const rx = b[0] - a[0],
    rz = b[1] - a[1],
    sx = d[0] - c[0],
    sz = d[1] - c[1];
  const det = rx * sz - rz * sx;
  if (det) {
    const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / det,
      u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / det;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { d: 0, t: u };
  }
  return [
    toSegment(a, c, d),
    toSegment(b, c, d),
    { d: toSegment(c, a, b).d, t: 0 },
    { d: toSegment(d, a, b).d, t: 1 },
  ].reduce((best, o) => (o.d < best.d ? o : best));
}
function inside(rings, x, z) {
  let odd = false;
  for (const p of rings)
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (
        p[i][1] > z !== p[j][1] > z &&
        x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
      )
        odd = !odd;
  return odd;
}
/** Whether a round column stands in an outline, or closer to it than `gap` units. */
const touches = (rings, q, gap) =>
  inside(rings, ...q) ||
  rings.some((p) => p.some((a, i) => toSegment(q, a, p[(i + 1) % p.length]).d < gap));

/** Smaller goes first: slip roads, expressways, then major roads. */
function rankOf(road) {
  const { kind } = road;
  if (isRamp(road) && ["motorway", "trunk"].includes(kind)) return 1;
  return { motorway: 2, trunk: 3, primary: 4, secondary: 5 }[kind] ?? 6;
}
/** Drawn bridges without water below, the most important ones first. */
export function landFlyovers(map, ground, decks = decksOf(map, ground), over = waterBridges(map, ground)) {
  const wet = new Set(over.map(({ road }) => road));
  return [...decks]
    .filter(([road]) => !wet.has(road) && road.kind !== "path")
    .map(([road, levels]) => ({ road, levels, rank: rankOf(road) }))
    .sort((a, b) => a.rank - b.rank);
}

/** Positions along a deck, in metres, on the same edges as in addBridges(). */
function survey(road, levels) {
  const { p } = road;
  const at = [0];
  for (let i = 1; i < p.length; i++)
    at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * METRES);
  const normals = deckNormals(road);
  function frame(s) {
    let i = 1;
    while (i < p.length - 1 && at[i] < s) i++;
    const t = clamp((s - at[i - 1]) / (at[i] - at[i - 1] || 1), 0, 1);
    const [nx, nz] = [0, 1].map((k) => mix(normals[i - 1][k], normals[i][k], t)),
      [x, z] = [0, 1].map((k) => mix(p[i - 1][k], p[i][k], t));
    const l = Math.hypot(nx, nz) || 1;
    return {
      x, z, nx: nx / l, nz: nz / l,
      y: mix(levels[i - 1], levels[i], t),
      bank: road.banks ? mix(road.banks[i - 1], road.banks[i], t) / METRES : 0, // units for each metre to the right
      rim: road.rims ? mix(road.rims[i - 1], road.rims[i], t) : 1,
      /** Metres to the edge on one side, 1 for the right, the thickness of its barrier, and whether that is half of a median. */
      edge: (side) => {
        const [a, b] = [i - 1, i].map((n) => sideOf(road, n, side > 0 ? 0 : 1));
        return [mix(a[0], b[0], t), mix(a[1], b[1], t), (t < 0.5 ? a : b)[2]];
      },
      /** `side` metres to the right of the middle, `on` metres further along. */
      to: (side, on = 0) => [
        x + (nx * side + (nz / l) * on) / METRES,
        z + (nz * side - (nx / l) * on) / METRES,
      ],
    };
  }
  return { at, length: at.at(-1), frame };
}

/** What stands or runs around an overpass, to keep its parts out of the way. */
function siteOf(road, decks, index, ground, placed) {
  const near = (find) => find(road.box).filter((o) => o !== road && meet(o.box, road.box));
  const roads = near(index.roads),
    buildings = near(index.buildings),
    waters = near(index.waters),
    streams = near(index.streams);
  const some = (o, test) => o.p.some((q, i) => i > 0 && test(o.p[i - 1], q, i));
  const apart = (o, a, b, reach) =>
    meet(o.box, [
      Math.min(a[0], b[0]) - reach, Math.max(a[0], b[0]) + reach,
      Math.min(a[1], b[1]) - reach, Math.max(a[1], b[1]) + reach,
    ]) === false;
  const levelAt = (o, i, t) => {
    const levels = decks.get(o);
    return levels && mix(levels[i - 1], levels[i], t);
  };
  /** Whether another carriageway passes at the height of the deck here. */
  const blocked = (q, y, { nx, nz }) =>
    roads.some((o) => {
      const reach = (o.w / 2 + 1) / METRES;
      return !beyond(o.box, q, reach) && some(o, (a, b, i) => {
        const { d, t } = toSegment(q, a, b);
        if (d >= reach) return false;
        // The barrier between both ways stays whole.
        const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
        if (decks.has(o) && opposed(road, o, (nz * ux - nx * uz) / (Math.hypot(ux, uz) || 1))) return false;
        const level = levelAt(o, i, t) ?? ground(...q);
        return Math.abs(level - y) < 0.03;
      });
    });
  /** Whether a column may not stand at q, below a deck at height y. */
  const obstructs = (q, radius, y) =>
    roads.some((o) => {
      const deck = decks.has(o),
        spare = deck ? PARAPET + 0.4 : o.kind === "path" ? 0.4 : o.kind === "rail" ? 2 : 1,
        reach = (o.w / 2 + spare + radius) / METRES;
      return !beyond(o.box, q, reach) && some(o, (a, b, i) => {
        const { d, t } = toSegment(q, a, b);
        if (d >= reach) return false;
        return !(levelAt(o, i, t) > y - HIDES); // a deck beside or above does not matter
      });
    }) ||
    buildings.some((b) => !beyond(b.box, q, (radius + 1) / METRES) && touches([b.p], q, (radius + 1) / METRES)) ||
    waters.some((a) => touches(a.rings, q, (radius + 1) / METRES)) ||
    streams.some((o) =>
      some(o, (a, b) => toSegment(q, a, b).d < (o.w / 2 + radius + 1) / METRES),
    );
  /** Whether a cap from a to b, with its foot at `low`, hangs into something. */
  const hits = (a, b, low, y) =>
    roads.some((o) => {
      const reach = (o.w / 2 + CAP_THICK + (decks.has(o) ? PARAPET : 0)) / METRES;
      return !apart(o, a, b, reach) && some(o, (c, d, i) => {
        const gap = between(a, b, c, d);
        if (gap.d >= reach) return false;
        const level =
          levelAt(o, i, gap.t) ?? ground(mix(c[0], d[0], gap.t), mix(c[1], d[1], gap.t));
        if (decks.has(o) && level > y - HIDES) return false;
        return level + (o.kind === "path" ? HEADROOM / 2 : HEADROOM) > low;
      });
    }) ||
    buildings.some((o) =>
      !apart(o, a, b, (CAP_THICK + 0.5) / METRES) && o.p.some(
        (c, i) => between(a, b, c, o.p[(i + 1) % o.p.length]).d < (CAP_THICK + 0.5) / METRES,
      ),
    ) ||
    placed.some((o) => between(a, b, o.a, o.b).d < (2 * CAP_THICK + 0.3) / METRES);
  /** Whether another deck goes on from this end. */
  const continues = ([x, z]) =>
    roads.some(
      (o) =>
        decks.has(o) &&
        [o.p[0], o.p.at(-1)].some((q) => Math.hypot(q[0] - x, q[1] - z) < 1.5 / METRES),
    );
  return { blocked, obstructs, hits, continues };
}

/* ---------- Pieces ---------- */

/** Collects the pieces of one layer, so that they can be counted before they are used. */
class Pieces {
  vertices = [];
  index = [];
  add([x, y, z], n, c, code = SOLID) {
    return this.vertices.push([x, y, z, ...n, c, 0, 0, code]) - 1;
  }
  /** Two triangles for the outline abcd, turned to face along n. */
  join(a, b, c, d, n) {
    const [p, q, r, s] = [a, b, c, d].map((i) => this.vertices[i]);
    const u = [0, 1, 2].map((k) => r[k] - p[k]),
      v = [0, 1, 2].map((k) => s[k] - q[k]);
    const facing =
      (u[1] * v[2] - u[2] * v[1]) * n[0] +
      (u[2] * v[0] - u[0] * v[2]) * n[1] +
      (u[0] * v[1] - u[1] * v[0]) * n[2];
    if (facing > 0) this.index.push(a, b, c, a, c, d);
    else this.index.push(a, c, b, a, d, c);
  }
  quad(points, n, c, code) {
    this.join(...points.map((p) => this.add(p, n, c, code)), n);
  }
  /** A strip between two rows of points; `normal` gives the direction at each frame. */
  strip(frames, row, normal, c) {
    let last = null;
    for (const f of frames) {
      const n = normal(f),
        next = row(f).map((p) => this.add(p, n, c));
      if (last) this.join(last[0], next[0], next[1], last[1], n);
      last = next;
    }
  }
  /** A round column, shaded smoothly. */
  column([x, z], radius, low, top, sides, c) {
    const rings = Array.from({ length: sides }, (_, k) => {
      const a = ((k + 0.5) * 2 * Math.PI) / sides,
        n = [Math.cos(a), 0, Math.sin(a)];
      const px = x + (n[0] * radius) / METRES,
        pz = z + (n[2] * radius) / METRES;
      return { n, ends: [this.add([px, low, pz], n, c), this.add([px, top, pz], n, c)] };
    });
    rings.forEach(({ n, ends: [a, b] }, k) => {
      const { n: m, ends: [d, e] } = rings[(k + 1) % sides];
      this.join(a, b, e, d, [n[0] + m[0], 0, n[2] + m[2]]);
    });
  }
  pour(batch) {
    const first = this.vertices.map((v) => batch.push(...v))[0];
    for (const i of this.index) batch.index.push(first + i);
  }
}
const point = (f, side, up, on) => {
  const [x, z] = f.to(side, on);
  return [x, f.y + f.bank * side + up, z];
};

/* ---------- Structure ---------- */

/** Where piers can stand. Each may move along the deck to clear what passes below. */
function planPiers({ road, line, site, compact }, ground, placed) {
  const { girder } = depthOf(road),
    spans = Math.ceil(line.length / (compact ? 40 : 28)),
    piers = [];
  const round = (sides, radius) => ({ sides, radius });
  const single = round([0], road.w >= 12 ? 1.2 : 0.95);
  const outer = ({ sides, radius }) => Math.max(...sides) + radius;
  // The decks of both ways often touch. A cap below the columns alone keeps out of the other one.
  // Across tracks or a wide road below, a beam between columns beside the deck carries it.
  const shapesOf = (half, wide) => {
    const twin = round([-half * 0.55, half * 0.55], 0.8),
      // Wide decks rest on two columns, slip roads on one. The other form may fit a gap.
      forms = road.w >= 12 ? [twin, single] : [single],
      portals = PORTALS.map((off) => round([-wide - off, wide + off], 1));
    return [
      ...forms.map((form) => ({ ...form, reach: half - 0.3 })),
      ...[...forms, ...portals].map((form) => ({ ...form, reach: outer(form) + 0.3 })),
    ];
  };
  const place = (s) => {
    const f = line.frame(s),
      sides = [1, -1].map((side) => f.edge(side)[0]),
      half = Math.min(...sides),
      top = f.y - girder - Math.abs(f.bank) * half, // below the lower edge
      low = top - CAP;
    // An abutment already fills the space below here.
    if (road.solid?.some((full, i) => full && s > line.at[i] - 2 && s < line.at[i + 1] + 2)) return null;
    const middle = ground(f.x, f.z);
    if (low - middle < LEAST_COLUMN) return null;
    let clear; // of the last reach that was tried
    for (const { sides: at, radius, reach } of shapesOf(half, Math.max(...sides))) {
      const a = f.to(reach),
        b = f.to(-reach);
      if (clear?.reach !== reach)
        clear = { reach, ok: low - Math.max(ground(...a), ground(...b)) >= LEAST_COLUMN && !site.hits(a, b, low, f.y) };
      if (!clear.ok) continue;
      const columns = at.map((side) => f.to(side));
      if (columns.some((q) => site.obstructs(q, radius, f.y))) continue;
      return { f, a, b, reach, half, top, low, radius, sides: at, columns };
    }
    return null;
  };
  for (let k = 1; k < spans; k++)
    for (const shift of [0, 3, -3, 6, -6, 9, -9]) {
      const pier = place((line.length * k) / spans + shift);
      if (!pier) continue;
      piers.push(pier);
      placed.push(pier); // also keeps the piers of one deck apart
      break;
    }
  return piers;
}
function addPier(out, { f, reach, half, top, radius, sides, columns }, ground, compact) {
  // The cap tapers from the outer columns to both ends, as on a T-shaped pier.
  const inner = Math.max(...sides) + radius + 0.2,
    foot = top - f.y - CAP,
    tip = top - f.y - CAP_END,
    head = top - f.y;
  const outline = [[-reach, head], [reach, head], [reach, tip], [inner, foot], [-inner, foot], [-reach, tip]];
  for (const way of [-1, 1]) {
    const n = [f.nz * way, 0, -f.nx * way];
    const v = outline.map(([side, up]) => out.add(point(f, side, up, way * CAP_THICK), n, PALE));
    out.join(v[0], v[1], v[2], v[5], n);
    out.join(v[5], v[2], v[3], v[4], n);
    out.quad(
      [[head, -1], [head, 1], [tip, 1], [tip, -1]].map(([up, on]) =>
        point(f, way * reach, up, on * CAP_THICK),
      ),
      [f.nx * way, 0, f.nz * way],
      PALE,
    );
  }
  // The deck hides the top of all others.
  if (reach > half)
    out.quad(
      [[-reach, -1], [reach, -1], [reach, 1], [-reach, 1]].map(([side, on]) => point(f, side, head, on * CAP_THICK)),
      [0, 1, 0],
      PALE,
    );
  const under = [[-reach, tip], [-inner, foot], [inner, foot], [reach, tip]];
  for (let i = 1; i < under.length; i++) {
    const [[s0, u0], [s1, u1]] = [under[i - 1], under[i]];
    const run = (s1 - s0) / METRES,
      l = Math.hypot(run, u1 - u0),
      across = (u1 - u0) / l;
    out.quad(
      [[s0, u0, -1], [s0, u0, 1], [s1, u1, 1], [s1, u1, -1]].map(([s, u, on]) =>
        point(f, s, u, on * CAP_THICK),
      ),
      [f.nx * across, -run / l, f.nz * across],
      SHADE,
    );
  }
  for (const q of columns)
    out.column(q, radius, ground(...q) - 0.015, top - CAP, compact ? 6 : 8, CONCRETE);
}

/** Slab, girders, the faces of the deck, abutments and piers. */
function structure(flyover, ground) {
  const { road, line, site, runs, piers, compact } = flyover;
  const out = new Pieces(),
    { girder, slab } = depthOf(road),
    /** Metres to the right of the middle of a deck, from -1 at its left edge to 1. */
    across = (f, k, inset = 0) => k * (f.edge(k)[0] - inset),
    down = () => [0, -1, 0];
  const frames = line.at.map(line.frame);
  const room = frames.map((f) => f.y - ground(f.x, f.z));
  // Only where the deck is high enough for anybody to look below it.
  const raised = [];
  for (let i = 1, open = null; i < frames.length; i++) {
    if (road.solid?.[i - 1] || Math.max(room[i - 1], room[i]) < girder + 0.002) open = null;
    else if (open) open.push(frames[i]);
    else raised.push((open = [frames[i - 1], frames[i]]));
  }
  const girders = compact ? 2 : road.w >= 12 ? 4 : 3,
    rib = 0.4; // metres to each side
  for (const part of raised) {
    out.strip(part, (f) => [point(f, across(f, 1), -slab), point(f, across(f, -1), -slab)], down, SHADE);
    for (let g = 0; g < girders; g++) {
      const mid = (f) => mix(across(f, -1, 1.4), across(f, 1, 1.4), g / (girders - 1));
      out.strip(part, (f) => [point(f, mid(f) - rib, -girder), point(f, mid(f) + rib, -girder)], down, RIB);
      for (const way of [-1, 1])
        out.strip(
          part,
          (f) => [point(f, mid(f) + way * rib, -girder), point(f, mid(f) + way * rib, -slab)],
          (f) => [f.nx * way, 0, f.nz * way],
          RIB,
        );
    }
  }
  // The edge girder reads darker than the slab and the parapet above it.
  for (const { side, median, frames: run } of runs)
    if (!median)
      out.strip(
        run,
        (f) => [-girder, -girder * 0.35].map((up) => point(f, across(f, side, -0.1), up)),
        (f) => [f.nx * side, 0, f.nz * side],
        FASCIA,
      );
  // A wall closes the gap below each end of the deck. The fronts of abutments, where the
  // open spans begin, belong to addBridges().
  for (const [f, way] of [[frames[0], -1], [frames.at(-1), 1]]) {
    if (site.continues([f.x, f.z])) continue;
    const [right, left] = [across(f, 1), across(f, -1)],
      a = f.to(right),
      b = f.to(left),
      low = Math.min(ground(...a), ground(...b), f.y) - 0.012;
    out.quad(
      [[a[0], low, a[1]], point(f, right, 0), point(f, left, 0), [b[0], low, b[1]]],
      [f.nz * way, 0, -f.nx * way],
      CONCRETE,
    );
  }
  for (const pier of piers) addPier(out, pier, ground, compact);
  return out;
}

/** A steel rail on the parapets, and small reflectors. */
function furniture({ line, runs, compact }) {
  const out = new Pieces();
  /** Metres from the middle of the deck to that of a barrier. */
  const middle = (f, side) => {
    const [reach, thick] = f.edge(side);
    return reach - thick / 2;
  };
  for (const { side, median, frames, from, to } of runs) {
    // Barriers between both ways have no rail.
    if (!compact && !median) {
      for (const way of [-1, 1])
        out.strip(
          frames,
          (f) => [0.0145, 0.0165].map((up) => point(f, side * middle(f, side) + way * 0.08, up)),
          (f) => [f.nx * way, 0, f.nz * way],
          STEEL,
        );
      out.strip(
        frames,
        (f) => [-0.08, 0.08].map((off) => point(f, side * middle(f, side) + off, 0.0165)),
        () => [0, 1, 0],
        STEEL,
      );
      const posts = Math.max(1, Math.round((to - from) / 8));
      for (let k = 0; k <= posts; k++) {
        const f = line.frame(clamp(mix(from, to, k / posts), from + 0.2, to - 0.2));
        for (const way of [-1, 1])
          out.quad(
            [[-0.1, RIM], [-0.1, 0.0147], [0.1, 0.0147], [0.1, RIM]].map(([on, up]) =>
              point(f, side * middle(f, side) + way * 0.05, up, on),
            ),
            [f.nx * way, 0, f.nz * way],
            STEEL,
          );
      }
    }
    const pitch = compact ? 48 : 24;
    for (let s = from + 6; s < to - 2; s += pitch) {
      const f = line.frame(s),
        [reach, thick] = f.edge(side),
        inner = side * (reach - thick - 0.03);
      out.quad(
        [[-0.25, 0.006], [-0.25, 0.0085], [0.25, 0.0085], [0.25, 0.006]].map(([on, up]) =>
          point(f, inner, up, on),
        ),
        [-f.nx * side, 0, -f.nz * side],
        AMBER,
        REFLECTOR,
      );
    }
  }
  return out;
}

/** Stretches of both parapets that no other carriageway cuts and that have their whole height. */
function runsOf(road, line, site) {
  const steps = Math.max(1, Math.ceil(line.length / 6)),
    runs = [];
  for (const side of [-1, 1]) {
    let run = null;
    for (let k = 0; k <= steps; k++) {
      const s = (line.length * k) / steps,
        f = line.frame(s),
        [reach, thick, median] = f.edge(side),
        free = f.rim >= 0.99 && !site.blocked(f.to(side * (reach - thick / 2)), f.y, f);
      if (run && free) run.to = s;
      if (!free) run = null;
      else if (run?.median !== median) runs.push((run = { side, median, from: s, to: s }));
    }
  }
  return runs
    .filter(({ from, to }) => to - from >= Math.min(12, line.length * 0.9))
    .map((run) => {
      const inner = line.at.filter((s) => s > run.from + 0.01 && s < run.to - 0.01);
      return { ...run, frames: [run.from, ...inner, run.to].map(line.frame) };
    });
}

/**
 * The details of overpasses over land. `add(batch, list)` draws those of a `list` of them,
 * by default of all `flyovers`, and returns counts and where the piers stand.
 */
export function flyoverDetails(map, ground, compact = false, decks = decksOf(map, ground), over) {
  const flyovers = landFlyovers(map, ground, decks, over);
  const index = {
    roads: indexBoxes(map.roads),
    buildings: indexBoxes(map.buildings ?? []),
    waters: indexBoxes((map.areas ?? []).filter((a) => a.kind === "water")),
    streams: indexBoxes(map.streams ?? []),
  };
  /** `placed` are the piers so far. Those of the same list keep clear of each other. */
  function add(batch, list = flyovers, placed = []) {
    const count = { flyovers: list.length, structures: 0, furnished: 0, vertices: 0, piers: [] };
    for (const { road, levels, rank } of list) {
      const line = survey(road, levels),
        site = siteOf(road, decks, index, ground, placed);
      const flyover = { road, line, site, compact, runs: runsOf(road, line, site) };
      flyover.piers = planPiers(flyover, ground, placed);
      for (const [layer, build] of [["structures", structure], ["furnished", furniture]]) {
        const pieces = build(flyover, ground);
        if (!pieces.vertices.length) continue;
        pieces.pour(batch);
        count.vertices += pieces.vertices.length;
        count[layer]++;
      }
      for (const { f, top, low, radius, columns } of flyover.piers)
        count.piers.push({ x: f.x, z: f.z, y: f.y, top, low, radius, columns, road, rank });
    }
    return count;
  }
  return { flyovers, add };
}
