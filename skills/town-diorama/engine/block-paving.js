// Block surfaces between the lots of lot-surface.js and their streets: forecourts, entries,
// driveways and places for planters. They run straight from a mapped wall to the first kerb it
// faces, and give way to whatever stands there. Also holds the plan geometry that both
// files share. Lengths are in metres unless noted, points in map units.

import { DRIVES } from "./known-places.js";
import { european } from "./theme.js";

const CELL = 0.5; // map units, one cell of the index
const FAR = 38; // longest way from a wall or car park to its street
const DEEP = 20; // deepest forecourt
const YARDS = 9; // metres from a wall to a lane that the yards of home-plots.js reach
const STRIP = 4; // the walk along a wall whose forecourt has no room
const barred = new Set(["rail", "runway", "motorway", "trunk"]);

/** No tone may be much bluer than red, see lot-surface.js. */
export const blockTones = {
  town: "#cec6b9",
  block: "#c9c1b5",
  shop: "#d5cdbf",
  house: "#ccc4b8",
  drive: european ? "#aa9e86" : "#8e9393", // for carts, or of asphalt
  entry: "#c9ad90",
  old: "#aeafad", // cement between old houses, too cool for the flagstones of the ground shader
  step: "#bdbebb", // before a gate in it
};

export const signedArea = (p) =>
  p.reduce((sum, [x, z], i) => {
    const [u, v] = p[(i + 1) % p.length];
    return sum + (x * v - u * z) / 2;
  }, 0);
export function inside(rings, [x, z]) {
  let odd = false;
  for (const p of rings)
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const b = p[i][1],
        d = p[j][1];
      if (b > z !== d > z) {
        const a = p[i][0];
        if (x < ((p[j][0] - a) * (z - b)) / (d - b) + a) odd = !odd;
      }
    }
  return odd;
}
// This and the next three run millions of times while a map opens, so they make no arrays.
function pointGap(p, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  const x = a[0] + dx * t - p[0],
    z = a[1] + dz * t - p[1];
  return Math.sqrt(x * x + z * z);
}
const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
/** Distance between the segments ab and cd. */
export function gap(a, b, c, d) {
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(pointGap(a, c, d), pointGap(b, c, d), pointGap(c, a, b), pointGap(d, a, b));
}
/** Whether gap(a, b, c, d) < clear. Most segments are too far apart for a closer look. */
export function closer(a, b, c, d, clear) {
  if (
    Math.min(a[0], b[0]) - Math.max(c[0], d[0]) >= clear || Math.min(c[0], d[0]) - Math.max(a[0], b[0]) >= clear ||
    Math.min(a[1], b[1]) - Math.max(c[1], d[1]) >= clear || Math.min(c[1], d[1]) - Math.max(a[1], b[1]) >= clear
  )
    return false;
  return gap(a, b, c, d) < clear;
}

const HAIR = 1e-5; // units, 1.5 mm. What reaches no further over an edge only touches it.
/** Whether the segments ab and cd cross, and not only touch. */
function crosses(a, b, c, d) {
  const apart = (o, e, p, q) => {
    const l = Math.sqrt((e[0] - o[0]) ** 2 + (e[1] - o[1]) ** 2),
      [m, n] = [side(o, e, p), side(o, e, q)];
    return m * n < 0 && Math.min(Math.abs(m), Math.abs(n)) > HAIR * l;
  };
  return apart(a, b, c, d) && apart(c, d, a, b);
}
/** Whether two outlines have ground in common. Those that share an edge or a corner have none. */
function overlaps(p, q) {
  const edges = (o, visit) => o.some((a, i) => visit(a, o[(i + 1) % o.length]));
  if (edges(p, (a, b) => edges(q, (c, d) => crosses(a, b, c, d)))) return true;
  // One within the other, or both with the same edges: then a corner or the middle of one tells.
  const deep = (o, at) => inside([o], at) && !edges(o, (a, b) => pointGap(at, a, b) < HAIR),
    middle = (o) => [0, 1].map((k) => o.reduce((sum, at) => sum + at[k], 0) / o.length);
  return p.some((at) => deep(q, at)) || q.some((at) => deep(p, at)) || [p, q].some((o) => deep(p, middle(o)) && deep(q, middle(o)));
}
/** Whether two outlines cross, hold one another or come closer than `clear`, or lie on each other if that is 0. */
export function meets(p, q, clear) {
  if (clear <= 0) return overlaps(p, q);
  if (inside([p], q[0]) || inside([q], p[0])) return true;
  return p.some((a, i) => {
    const b = p[(i + 1) % p.length];
    return q.some((c, j) => closer(a, b, c, q[(j + 1) % q.length], clear));
  });
}

/** Items by cell. `near(box)` lists those whose own box may meet it. Boxes: x0, x1, z0, z1. */
export function createIndex() {
  const cells = new Map();
  return {
    add([x0, x1, z0, z1], item) {
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
          const list = cells.get(i * 4096 + j);
          if (list) list.push(item);
          else cells.set(i * 4096 + j, [item]);
        }
    },
    near([x0, x1, z0, z1]) {
      const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL),
        j0 = Math.floor(z0 / CELL), j1 = Math.floor(z1 / CELL);
      // A copy, as some callers add items while they go through the list.
      if (i0 === i1 && j0 === j1) return cells.get(i0 * 4096 + j0)?.slice() ?? [];
      const found = new Set();
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const list = cells.get(i * 4096 + j);
          if (list) for (const item of list) found.add(item);
        }
      return found;
    },
  };
}
export function boxOf(points, m = 0) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of points) {
    if (p[0] < x0) x0 = p[0];
    if (p[0] > x1) x1 = p[0];
    if (p[1] < z0) z0 = p[1];
    if (p[1] > z1) z1 = p[1];
  }
  return [x0 - m, x1 + m, z0 - m, z1 + m];
}

/** What a lot is used for, as far as its ground is concerned. */
function useOf({ type, h }, area, commercial) {
  if (type === 1 || (type === 0 && h >= 36)) return "home";
  if (type === 3) return "works";
  return h < 9 && area < 300 && type !== 2 && !commercial ? "house" : "shop";
}
const entryWidth = { home: 4, works: 7, house: 2, shop: 4.5 };

/** The ground that joins close neighbours into one block, below every lot. */
export function infill(building, area, { commercial, dense, room, old = false }) {
  if (!(commercial || dense) || useOf(building, area, commercial) === "home") return [];
  const tone = old ? blockTones.old : commercial ? blockTones.town : blockTones.block;
  return [{ layer: "block", reach: Math.min(DEEP, room), tone }];
}

/** Metres along ab from its middle and out from it, on the side that `turn` names. */
function frame(a, b, turn, unit) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9,
    ux = (b[0] - a[0]) / l,
    uz = (b[1] - a[1]) / l,
    n = [uz * turn, -ux * turn];
  const at = (s, o) => [
    (a[0] + b[0]) / 2 + (ux * s + n[0] * o) / unit,
    (a[1] + b[1]) / 2 + (uz * s + n[1] * o) / unit,
  ];
  return { l: l * unit, n, at };
}
// All of one winding, so that a path of many never cancels itself.
const wound = (p) => (signedArea(p) < 0 ? p.reverse() : p);
const band = (at, s, half, o0, o1) =>
  wound([at(s - half, o0), at(s + half, o0), at(s + half, o1), at(s - half, o1)]);

/**
 * The roads and streams of a map as an index of `ways`, and `facing(o, n, far)`, which tells the
 * metres from a point along a unit vector to the first kerb. It is null where that is no
 * street, runs almost the same way or lies further than `far`.
 */
export function createKerbs(roads, streams, unit) {
  const ways = createIndex();
  const put = (p, w, open) => {
    for (let i = 1; i < p.length; i++)
      ways.add(boxOf([p[i - 1], p[i]], (w / 2 + 1) / unit), { a: p[i - 1], b: p[i], w, open });
  };
  for (const { p, w, kind, bridge } of roads) if (kind !== "path") put(p, w, !bridge && !barred.has(kind));
  for (const { p, w } of streams) put(p, w, false);

  function facing(o, n, far = FAR) {
    const end = [o[0] + (n[0] * far) / unit, o[1] + (n[1] * far) / unit];
    let first = null;
    for (const { a, b, w, open } of ways.near(boxOf([o, end]))) {
      const ex = b[0] - a[0],
        ez = b[1] - a[1],
        den = n[0] * ez - n[1] * ex;
      if (Math.abs(den) < 1e-9) continue;
      const rx = a[0] - o[0],
        rz = a[1] - o[1];
      const t = ((rx * ez - rz * ex) / den) * unit,
        v = (rx * n[1] - rz * n[0]) / den;
      if (t < 0 || t > far || v < 0 || v > 1 || (first && first.t <= t)) continue;
      const slant = Math.abs(den) / Math.hypot(ex, ez);
      // One metre into the pavement, which is painted on top.
      first = { t, ok: open && slant > 0.5, d: t - (w / 2 + 1) / slant };
    }
    return first?.ok ? first.d : null;
  }
  return { ways, facing };
}

/**
 * Plan the ways of all lots, given as `{ b, lot, commercial, old, yard }`. Adds `lot.paving`
 * and widens `lot.box` to hold it, as tiles are chosen by that box. A car park that no way
 * reaches is taken off its lot. Houses in one of the walled `yards` have no way of their own: it
 * begins at the gate.
 */
export function planBlocks(plans, { unit, roads, streams = [], footprints, borders, yards = [] }) {
  const { ways, facing } = createKerbs(roads, streams, unit),
    taken = createIndex();

  /** The same where there is room for a way. */
  function kerb(o, n) {
    const d = facing(o, n);
    return d > 1.5 ? d : null;
  }
  function free(shape, own) {
    const box = boxOf(shape, 0.4 / unit),
      [x0, x1, z0, z1] = box;
    const apart = ([a, b, c, d]) => a > x1 || b < x0 || c > z1 || d < z0;
    const near = ({ a, b }, clear) =>
      inside([shape], a) ||
      shape.some((q, i) => closer(q, shape[(i + 1) % shape.length], a, b, clear / unit));
    for (const { p, box: other } of footprints.near(box))
      if (!apart(other) && meets(shape, p, 0.3 / unit)) return false;
    for (const s of borders.near(box)) if (near(s, 0.4)) return false;
    for (const s of ways.near(box)) if (!s.open && near(s, s.w / 2 + 1)) return false;
    for (const item of taken.near(box))
      if (!item.gone && !own?.includes(item) && !apart(item.box) && meets(shape, item.p, 0.3 / unit))
        return false;
    return true;
  }
  function take(p) {
    const item = { p, box: boxOf(p) };
    taken.add(item.box, item);
    return item;
  }

  const jobs = plans.map((plan) => ({
    ...plan,
    use: useOf(plan.b, Math.abs(signedArea(plan.b.p)) * unit * unit, plan.commercial),
    paving: { fronts: [], drives: [], entries: [], islands: [], old: plan.old },
  }));
  for (const job of jobs) {
    const { pad } = job.lot;
    if (pad) job.pad = take([...pad.bed, pad.outline[2], pad.outline[3]]);
  }
  // Driveways first, then the forecourts of shopping streets, then all others.
  for (const { lot, pad, paving } of jobs) {
    if (!pad) continue;
    const [a, b, c, d] = lot.pad.outline,
      turn = Math.sign(signedArea(lot.pad.outline));
    // The far side at either end, then the two short sides.
    const far = frame(c, d, turn, unit);
    const tries = [
      [far, far.l / 2 - 4],
      [far, 4 - far.l / 2],
      [frame(b, c, turn, unit), 0],
      [frame(d, a, turn, unit), 0],
    ];
    const reached = tries.some(([{ at, n }, s]) => {
      const out = facing(at(s, 0), n);
      if (out === null) return false;
      if (out <= 1.5) return true; // it lies at the street
      const shape = band(at, s, 3, 0, out);
      if (!free(shape, [pad])) return false;
      take(shape);
      paving.drives.push(shape);
      return true;
    });
    if (reached) continue;
    lot.pad = null;
    pad.gone = true;
  }
  const walled = new Set(yards.flatMap(({ houses }) => houses));
  for (const { main, sides, gates } of yards) {
    const job = jobs.find(({ b }) => b === main),
      [{ side, s, way }] = gates;
    if (!job || way) continue; // a path leads there
    const { l, n, at } = frame(sides[side].a, sides[side].b, 1, unit),
      out = kerb(at(s - l / 2, 0.4), n);
    if (out === null) continue;
    const entry = band(at, s - l / 2, entryWidth.house / 2, 0.4, out + 0.4);
    if (!free(entry) || yards.some((o) => o.main !== main && meets(entry, o.ring, 0.3 / unit))) continue;
    take(entry);
    job.paving.entries.push(entry);
  }
  const rank = ({ commercial, use }) => (commercial ? 0 : use === "shop" ? 1 : 2);
  for (const { b, use, paving, yard, old } of [...jobs].sort((p, q) => rank(p) - rank(q))) {
    if (walled.has(b) || (old && !b.known)) continue; // cement goes on to the street
    const { p } = b,
      turn = Math.sign(signedArea(p)),
      half = entryWidth[use] / 2;
    const walls = p
      .map((a, i) => frame(a, p[(i + 1) % p.length], turn, unit))
      .filter(({ l }) => l >= Math.max(6, half * 2 + 1))
      .sort((v, w) => w.l - v.l)
      .slice(0, 4);
    let served = 0;
    for (const { l, n, at } of walls) {
      if (served === (use === "works" ? 1 : 2)) break;
      const out = kerb(at(0, 0.6), n);
      if (out === null) continue;
      const end = out + 0.6,
        w = l / 2 - 0.5,
        own = [];
      // The yard of a house reaches the lane itself. Further away there is a way, but no forecourt.
      if (yard && end <= YARDS) continue;
      if (!yard && (use === "shop" || use === "house")) {
        // Each end meets the kerb by itself, as streets seldom run parallel to a wall.
        const [left, right] = [-w, w].map((s) => {
          const o = kerb(at(s, 0.6), n);
          return o !== null && Math.abs(o + 0.6 - end) < 8 ? o + 0.6 : end;
        });
        const edge = (s) => left + ((right - left) * (s + w)) / (2 * w);
        const whole = wound([at(-w, 0.6), at(w, 0.6), at(w, right), at(-w, left)]);
        const full = Math.max(left, right, end) <= DEEP && free(whole);
        let shape = full ? whole : null;
        if (!full && Math.min(left, right, end) > STRIP) {
          const strip = band(at, 0, w, 0.6, STRIP);
          if (free(strip)) shape = strip;
        }
        if (shape) {
          own.push(take(shape));
          paving.fronts.push({ p: shape, tone: blockTones[use] });
        }
        if (full && use === "shop" && Math.min(left, right) >= 7 && !DRIVES.has(b.known?.kind))
          for (const [s, t] of [[1 - w, -half - 1.5], [half + 1.5, w - 1]])
            if (t - s >= 3) paving.islands.push([at(s, edge(s) - 3.2), at(t, edge(t) - 3.2)]);
      }
      const entry = band(at, 0, half, 0.6, end);
      const joined = free(entry, own);
      if (joined) {
        own.push(take(entry));
        paving[use === "works" ? "drives" : "entries"].push(entry);
        // Hedges on both sides of the way to an apartment block.
        const hedge = half + 1.8;
        if (use === "home" && end >= 11) {
          const green = band(at, 0, hedge + 1.2, 5.5, end - 2.5);
          if (free(green, own)) {
            take(green);
            for (const s of [-hedge, hedge]) paving.islands.push([at(s, 5.5), at(s, end - 2.5)]);
          }
        }
      }
      if (own.length) served++;
    }
  }
  for (const { lot, paving } of jobs) {
    const parts = [...paving.fronts.map((f) => f.p), ...paving.drives, ...paving.entries];
    if (!parts.length) continue;
    lot.paving = paving;
    // Planters reach at most 3 m beside these.
    const [a, b, c, d] = boxOf(parts.flat(), 4 / unit),
      [x0, x1, z0, z1] = lot.box;
    lot.box = [Math.min(a, x0), Math.max(b, x1), Math.min(c, z0), Math.max(d, z1)];
  }
}

/** Hand the ways of one lot to `put(layer, tone, width, points, mode)` of paintLots(). Its islands are for planters.js. */
export function putPaving(put, paving, detailed) {
  const { fronts, drives, entries } = paving;
  for (const { p, tone } of fronts) put("front", tone, 0, p, "fills");
  for (const p of drives) put("drive", blockTones.drive, 0, p, "fills");
  if (!detailed) return;
  for (const p of entries) put("entry", paving.old ? blockTones.step : blockTones.entry, 0, p, "fills");
}
