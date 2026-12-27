import { Color } from "three";
import { inside, signedArea } from "./block-paving.js";
import { D_ASPHALT } from "./d-street.js";
import { flatPieces, LANE_REACH, ROAD_LIFT } from "./road-paint.js";
import { pavementOf } from "./road-metres.js";
import { shopViews } from "#town/places.js";

// Sharp ground between apartment blocks: service lanes and footpaths with their
// kerbs, and the car parks and entries that lot-surface.js
// paints. The painted map has texels of more than a metre, too coarse for these. All of it
// is cut at the triangles of the terrain, so it lies on the ground without floating, and
// joins the chunk's own mesh through neighborhood.js. Lengths are in metres unless noted,
// points in map units.

/** Part of the vertices of neighborhood.js that its rows of cars leave to this. */
export const COURTYARD_SHARE = { desktop: 0.25, compact: 0.15 };

const SOLID = -1; // code of the `facade` attribute, see buildingMaterial() in region.js
const REACH = 14; // around a segment, in which obstacles are looked up
const PATH = 1, // half of a footpath
  EDGING = 0.2,
  KERB = 0.3,
  KERB_HEIGHT = 0.12,
  MARK = 0.08, // half of a line between two stalls
  PAVED = 0.2; // behind the pavement of a street
const MISSES = 5; // pieces that did not fit before a pass gives up
const tones = Object.fromEntries(
  Object.entries({
    lane: D_ASPHALT.service,
    path: "#ddd2bd",
    edging: "#a9a292",
    kerb: "#cfc7b8",
    face: "#a5a297",
    line: "#f2f0e6",
    entry: "#e2d8c5",
    drive: "#8e9393",
  }).map(([key, hex]) => [key, new Color(hex)]),
);

const middle = ([a, b], [c, d]) => [(a + c) / 2, (b + d) / 2];
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
function distance(x, z, [a, b], [c, d]) {
  const dx = c - a,
    dz = d - b;
  const t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(a + t * dx - x, b + t * dz - z);
}
/** The part of a convex outline where f, linear in the plane, is not above 0. */
function clip(outline, f) {
  const kept = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length],
      u = f(p),
      v = f(q);
    if (u <= 0) kept.push(p);
    if (u * v < 0) {
      const t = u / (u - v);
      kept.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  });
  return kept;
}

/** The stretches of 0..l that are open, as [from, to]. Their ends are open as well. */
export function openRuns(l, step, isOpen) {
  const n = Math.max(1, Math.ceil(l / step)),
    runs = [];
  function edge(good, bad) {
    for (let i = 0; i < 5; i++) {
      const s = (good + bad) / 2;
      if (isOpen(s)) good = s;
      else bad = s;
    }
    return good;
  }
  let from = null;
  for (let i = 0; i <= n; i++) {
    const s = (l * i) / n,
      before = (l * (i - 1)) / n,
      open = isOpen(s);
    if (open && from === null) from = i ? edge(s, before) : 0;
    if (!open && from !== null) {
      runs.push([from, edge(before, s)]);
      from = null;
    }
  }
  if (from !== null) runs.push([from, l]);
  return runs.filter(([a, b]) => b - a >= Math.min(1, l * 0.9));
}

/** Segments of a line that know the bends at their ends. `road` tells whose line it is. */
function lineOf(points, unit, road = null) {
  const segs = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d < 1e-6) continue;
    segs.push({
      a, b, i, road, l: d * unit, ux: (b[0] - a[0]) / d, uz: (b[1] - a[1]) / d, start: 0, end: 0,
      first: false, last: false,
    });
  }
  segs.forEach((p, k) => {
    p.first = !k;
    p.last = k === segs.length - 1;
    if (p.last) return;
    const q = segs[k + 1];
    const cross = p.ux * q.uz - p.uz * q.ux,
      dot = p.ux * q.ux + p.uz * q.uz;
    p.end = q.start = clamp(cross / Math.max(1e-6, 1 + dot), -1.7, 1.7);
  });
  return segs;
}

/**
 * How far a strip keeps from the middle of each kind of way. Zero means that it may cross.
 * Streams have no kind.
 */
const keep = (lane, path, street) => ({ kind, w }) => {
  if (!kind) return w / 2 + 1;
  if (kind === "service") return lane && w / 2 + lane - 1;
  if (kind === "path") return path;
  return kind === "rail" ? 6 : w / 2 + (street && pavementOf({ kind }) + street);
};
// The first number is one more than the metres beside a lane.
const clearOf = {
  lane: keep(0, 0, 0),
  path: keep(1, 0, PAVED),
  kerb: keep(0.95, PATH + 0.3, PAVED),
  edging: keep(1, PATH - 0.05, PAVED),
  lot: keep(1.1, PATH + 0.3, PAVED),
};

/**
 * Draw the courtyards of one chunk.
 * - `bounds` is the chunk as [x0, x1, z0, z1], at which everything is cut;
 * - `roads` and `lots` are what the map and planLots() have, of which the latter may be
 *   missing;
 * - `gather(box)` lists what stands near: { solids, ways, plots, cleared };
 * - `homely(x, z)` tells whether a place belongs to homes;
 * - `commit(draw)` draws something whole or not at all, `share(k)` opens a part of the budget;
 * - `order(x, z)` is a fixed number from 0 to 1.
 * Returns how many of each were drawn, and the outlines that nothing should cover.
 */
export function addCourtyards(batch, {
  bounds, roads, lots, ground, unit, rise, compact, gather, homely, commit, share, order,
}) {
  const [x0, x1, z0, z1] = bounds;
  const borders = [([x]) => x0 - x, ([x]) => x - x1, ([, z]) => z0 - z, ([, z]) => z - z1];
  const meetsChunk = ([a, b, c, d]) => a < x1 && b > x0 && c < z1 && d > z0;
  const boxOf = (points, margin = 0) => {
    const m = margin / unit,
      xs = points.map(([x]) => x),
      zs = points.map(([, z]) => z);
    return [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...zs) - m, Math.max(...zs) + m];
  };
  const size = () => batch.position.length;

  function isBlocked(near, x, z, { clear, margin = 0.3, beside }, seg) {
    if (near.cleared.some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d)) return true;
    for (const { way, i, a, b } of near.ways) {
      if (seg.road === way && seg.i === i) continue;
      const r = clear(way);
      if (r > 0 && distance(x, z, a, b) * unit < r) return true;
    }
    if (beside?.some(({ a, b, r }) => distance(x, z, a, b) * unit < r)) return true;
    const m = margin / unit;
    for (const o of near.plots) {
      const u = (x - o.x) * o.c + (z - o.z) * o.s,
        v = (z - o.z) * o.c - (x - o.x) * o.s;
      if (Math.abs(u) < o.a + m && Math.abs(v) < o.b + m) return true;
    }
    return near.solids.some(
      ({ box: [a, b, c, d], rings }) => x >= a && x <= b && z >= c && z <= d && inside(rings, [x, z]),
    );
  }

  /**
   * One strip along a line, from t0 to t1 metres on its side (-uz, ux). `height(t)` raises
   * it, and `wall(t)` tells which of its long edges get an upright face.
   */
  function strip(line, t0, t1, look) {
    const { tone, face = tone, height, wall, whole, step = compact ? 4 : 2.5 } = look;
    for (const seg of line) {
      const { a, b, l, ux, uz } = seg;
      if (!meetsChunk(boxOf([a, b], 4))) continue;
      const near = (seg.near ??= gather(boxOf([a, b], REACH)));
      const place = (s, t) => [a[0] + (ux * s - uz * t) / unit, a[1] + (uz * s + ux * t) / unit];
      const across = Math.abs(t1 - t0) > 0.5 ? [t0, (t0 + t1) / 2, t1] : [(t0 + t1) / 2];
      const runs = openRuns(l, step, (s) =>
        across.every((t) => !isBlocked(near, ...place(s, t), look, seg)),
      );
      if (whole && (runs.length !== 1 || runs[0][1] - runs[0][0] < l - 0.01)) continue;
      const corner = (s, t) => {
        const from = clamp(t * seg.start, -l * 0.45, l * 0.45),
          to = l - clamp(t * seg.end, -l * 0.45, l * 0.45);
        return place(s <= 0 ? from : s >= l ? to : clamp(s, from, to), t);
      };
      for (const [s0, s1] of runs) {
        let outline = [corner(s0, t0), corner(s1, t0), corner(s1, t1), corner(s0, t1)];
        // Counterclockwise seen from above, like the pieces of road-paint.js.
        if (signedArea(outline) > 0) outline.reverse();
        for (const f of borders) outline = clip(outline, f);
        if (outline.length < 3) continue;
        const caps = [];
        if (s0 > 0 || seg.first) caps.push(s0);
        if (s1 < l || seg.last) caps.push(s1);
        for (const piece of flatPieces(outline, ground)) raise(piece, caps);
      }
      function raise(piece, caps) {
        const along = piece.map(([x, z]) => ((x - a[0]) * ux + (z - a[1]) * uz) * unit),
          aside = piece.map(([x, z]) => ((z - a[1]) * ux - (x - a[0]) * uz) * unit);
        const tops = piece.map(
          ([x, z], i) => ground(x, z) + ROAD_LIFT + (height ? height(aside[i]) * rise : 0),
        );
        const first = piece.map(([x, z], i) => batch.push(x, tops[i], z, 0, 1, 0, tone, 0, 0, SOLID))[0];
        for (let i = 2; i < piece.length; i++) batch.index.push(first, first + i - 1, first + i);
        if (!height) return;
        piece.forEach((p, i) => {
          const j = (i + 1) % piece.length,
            q = piece[j];
          const long = [t0, t1].some(
            (t) => wall(t) && Math.abs(aside[i] - t) < 1e-3 && Math.abs(aside[j] - t) < 1e-3,
          );
          const cap = caps.some((s) => Math.abs(along[i] - s) < 1e-3 && Math.abs(along[j] - s) < 1e-3);
          const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if ((!long && !cap) || d < 1e-9) return;
          const nx = (p[1] - q[1]) / d,
            nz = (q[0] - p[0]) / d;
          const n = [[p, ground(...p)], [q, ground(...q)], [q, tops[j]], [p, tops[i]]].map(([[x, z], y]) =>
            batch.push(x, y, z, nx, 0, nz, face, 0, 0, SOLID),
          )[0];
          batch.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
        });
      }
    }
  }
  /** A kerb of which the upright face is at t0 and the back runs out at t1. */
  const kerb = (line, t0, t1, look) =>
    strip(line, t0, t1, {
      tone: tones.kerb, face: tones.face, margin: 0.6, ...look,
      height: (t) => KERB_HEIGHT * clamp((t1 - t) / (t1 - t0), 0, 1),
      wall: (t) => t === t0,
    });

  /* What there is. */
  const sorted = (list) => list.sort((p, q) => p.rank - q.rank);
  const ways = [];
  for (const road of roads) {
    const { p, kind, bridge, w } = road;
    if (bridge || (kind !== "service" && kind !== "path")) continue;
    const line = lineOf(p, unit, road).filter((seg) => {
      if (!meetsChunk(boxOf([seg.a, seg.b], 4))) return false;
      const n = Math.ceil(seg.l / 40);
      for (let i = 0; i <= n; i++) {
        const [x, z] = [0, 1].map((k) => seg.a[k] + ((seg.b[k] - seg.a[k]) * i) / n);
        if (homely(x, z)) return true;
      }
      return false;
    });
    if (line.length) ways.push({ kind, line, half: w / 2, rank: order(...p[0]) });
  }
  sorted(ways);

  const bands = [],
    parks = [];
  const axisOf = (p) => ({ a: middle(p[0], p[1]), b: middle(p[2], p[3]) });
  const widthOf = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) * unit;
  for (const { p, box, pad, paving } of lots ?? []) {
    if (!meetsChunk(box) || !homely(...middle(p[0], p[p.length >> 1]))) continue;
    const rank = order(...p[0]);
    for (const [list, tone] of [[paving?.entries, tones.entry], [paving?.drives, tones.drive]])
      for (const ring of list ?? []) {
        const { a, b } = axisOf(ring);
        if (meetsChunk(boxOf(ring)))
          bands.push({ ring, tone, line: lineOf([a, b], unit), half: widthOf(ring) / 2, rank });
      }
    if (!pad || !meetsChunk(boxOf(pad.outline, 2))) continue;
    const beside = (paving?.drives ?? []).map((ring) => ({ ...axisOf(ring), r: widthOf(ring) / 2 }));
    parks.push({ ring: pad.outline, marks: pad.bays, beside, rank });
  }
  sorted(bands);
  sorted(parks);

  const drawn = { lanes: 0, paths: 0, bands: 0, parks: 0 },
    outlines = [];
  function pass(list, most, draw, done) {
    share(most);
    let misses = 0;
    for (const item of list) {
      if (misses >= MISSES) return;
      const before = size();
      if (!commit(() => draw(item))) misses++;
      else if (size() > before) done?.(item);
    }
  }

  /* Surfaces first, then car parks, then the edges of all ways. */
  pass(ways, 0.45, ({ kind, line, half }) => {
    if (kind === "service") strip(line, -half, half, { tone: tones.lane, clear: clearOf.lane });
    else strip(line, -PATH, PATH, { tone: tones.path, clear: clearOf.path });
  }, ({ kind }) => drawn[kind === "service" ? "lanes" : "paths"]++);
  pass(bands, 0.55, ({ line, half, tone }) => {
    strip(line, -half, half, { tone, clear: clearOf.lot, margin: 0.1 });
  }, ({ ring }) => {
    drawn.bands++;
    outlines.push(ring);
  });
  pass(parks, 0.8, ({ ring, marks: bays, beside }) => {
    const look = { tone: tones.line, clear: clearOf.lot, whole: true, step: 1.2 };
    bays.forEach(([a, b], i) => {
      strip(lineOf([a, b], unit), -MARK, MARK, look);
      const next = bays[i + 1];
      if (compact || !next) return;
      // The painted marks stand two stalls apart.
      const gap = Math.hypot(next[0][0] - a[0], next[0][1] - a[1]) * unit;
      if (gap > 4.5 && gap < 5.5)
        strip(lineOf([middle(a, next[0]), middle(b, next[1])], unit), -MARK, MARK, look);
    });
    const side = signedArea(ring) > 0 ? 1 : -1;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      kerb(lineOf([p, q], unit), side * KERB, 0, { clear: clearOf.lot, beside, step: 1.2 });
    });
  }, ({ ring }) => {
    drawn.parks++;
    outlines.push(ring);
  });
  // road-paint.js has the kerbs of lanes before the shops of the shortcuts.
  const shops = shopViews.map(({ x, z }) => ({ a: [x, z], b: [x, z], r: LANE_REACH + 4 }));
  pass(ways, 1, ({ kind, line, half }) => {
    for (const side of [-1, 1])
      if (kind === "service")
        kerb(line, side * half, side * (half + KERB), { clear: clearOf.kerb, beside: shops });
      else if (!compact)
        strip(line, side * PATH, side * (PATH + EDGING), { tone: tones.edging, clear: clearOf.edging });
  });
  return { ...drawn, outlines };
}
