import * as T from "three";
import { beyond, indexBoxes } from "./box-index.js";
import { opposed, RIM, sideOf } from "./deck-parapets.js";
import { deckLevels, deckNormals, decksOf, METRES } from "./walk-path.js";
import { walked } from "./deck-ends.js";
import { alpine, european } from "./theme.js";
import { RISE } from "./sidewalk-profile.js";

// Architecture of the bridges over water: girders, piers,
// abutments, barriers and railings. The decks themselves are drawn by addBridges() in
// region.js, and deck-details.js draws this for those that are seen from close by.

const SCENIC = [0, 0]; // the bridges around the middle come first

const SOLID = -1, // codes of the `facade` attribute, see region.js
  REFLECTOR = -4; // glows faintly after dark
const GIRDER = 0.035; // units from the deck down to the foot of its parapet
const LEDGE = 0.35,
  PLATE = 0.12, // metres that the girder stands proud of the parapet
  NOSE = 0.8; // metres that the head of a pier does

const color = (hex) => new T.Color(hex);
const CONCRETE = color(european ? "#b8ab94" : "#d0cec1"),
  LEDGES = color(european ? "#cdc2ac" : "#e2e0d4"),
  STEEL = color(european ? "#9c8f7b" : "#7f928f"),
  SHADE = color("#8b8e87"),
  PIER = color("#b9b7ab"),
  RAIL = color(european ? "#2b3134" : "#667a77"),
  OPENING = color("#46534f"),
  AMBER = color("#e0a04a");
/** Those of wood in the mountains: the boards of a deck, the gaps between them, beams, and the rails. */
export const TIMBER = { deck: color("#a58a68"), gap: color("#6d5740"), beam: color("#5f4630"), wall: color("#83613f"), cap: color("#a07c55") };
/** Whether a bridge over water is one of wood: in a village of chalets, unless a main road leads over it. */
export const wooden = (road, high = alpine) => high && walked(road) && road.w <= 8;
const MASONRY = 5; // metres from the water up to the deck of the highest bridge of stone
const HEADROOM = 0.007; // units below the girders, from which on whole piers show

/* ---------- Plan ---------- */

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
/** Distance of a point from the segment ab, and where along it: 0 to 1. */
function toSegment([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax,
    dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return { d: Math.hypot(x - ax - t * dx, z - az - t * dz), t };
}
function crosses([ax, az], [bx, bz], [cx, cz], [dx, dz]) {
  const side = (px, pz, qx, qz, x, z) => (qx - px) * (z - pz) - (qz - pz) * (x - px);
  return (
    side(ax, az, bx, bz, cx, cz) > 0 !== side(ax, az, bx, bz, dx, dz) > 0 &&
    side(cx, cz, dx, dz, ax, az) > 0 !== side(cx, cz, dx, dz, bx, bz) > 0
  );
}
const between = (a, b, c, d) =>
  crosses(a, b, c, d)
    ? 0
    : Math.min(toSegment(a, c, d).d, toSegment(b, c, d).d, toSegment(c, a, b).d, toSegment(d, a, b).d);
const meet = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];

function overWater({ p, box }, waters, streams) {
  const areas = waters.filter((a) => meet(a.box, box)),
    lines = streams.filter((s) => meet(s.box, box));
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1],
      [bx, bz] = p[i];
    for (const { p: q } of lines)
      for (let k = 1; k < q.length; k++) if (crosses(p[i - 1], p[i], q[k - 1], q[k])) return true;
    if (!areas.length) continue;
    const steps = Math.ceil((Math.hypot(bx - ax, bz - az) * METRES) / 3);
    for (let k = 0; k <= steps; k++) {
      const x = ax + ((bx - ax) * k) / (steps || 1),
        z = az + ((bz - az) * k) / (steps || 1);
      if (areas.some(({ rings }) => inside(rings, x, z))) return true;
    }
  }
  return false;
}
/** Drawn bridges over a river, lake or stream, but over a drain only those of paths, which nothing else would seat. Scenic ones first. */
export function waterBridges(map, ground) {
  const waters = map.areas.filter((a) => a.kind === "water"),
    streams = map.streams.filter((s) => s.w >= 6);
  return map.roads
    .map((road) => ({ road, levels: deckLevels(road, ground) }))
    .filter(({ road, levels }) => levels && !road.sunk && overWater(road, waters, road.kind === "path" ? map.streams : streams))
    .map(({ road, levels }) => {
      const far = road.p.slice(1).map((q, i) => toSegment(SCENIC, road.p[i], q).d);
      return { road, levels, far: Math.min(...far) };
    })
    .sort((a, b) => a.far - b.far);
}

/* ---------- Pieces ---------- */

/** Collects pieces of one bridge, so that they can be counted before they are used. */
class Pieces {
  vertices = [];
  index = [];
  add([x, y, z], n, c, code = SOLID) {
    return this.vertices.push([x, y, z, ...n, c, 0, 0, code]) - 1;
  }
  /** Two triangles for the outline abcd, turned to face along n. */
  join(a, b, c, d, n) {
    const [p, q, r, s] = [a, b, c, d].map((i) => this.vertices[i]);
    // Both diagonals, as a quad may have an edge without length.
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
  /** Upright walls around an outline, each facing away from its middle. */
  walls(outline, low, top, c) {
    const mx = outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
      mz = outline.reduce((sum, [, z]) => sum + z, 0) / outline.length;
    outline.forEach(([ax, az], i) => {
      const [bx, bz] = outline[(i + 1) % outline.length];
      const l = Math.hypot(bx - ax, bz - az);
      let nx = (bz - az) / l,
        nz = (ax - bx) / l;
      if (nx * (ax - mx) + nz * (az - mz) < 0) [nx, nz] = [-nx, -nz];
      this.quad([[ax, low, az], [ax, top, az], [bx, top, bz], [bx, low, bz]], [nx, 0, nz], c);
    });
  }
  slab(outline, y, up, c) {
    this.quad(outline.map(([x, z]) => [x, y, z]), [0, up, 0], c);
  }
  /** A strip between two rows of points; n(i) is its normal at each of them. */
  strip(rows, normals, c) {
    let last = null;
    rows.forEach(([p, q], i) => {
      const next = [this.add(p, normals[i], c), this.add(q, normals[i], c)];
      if (last) this.join(last[0], next[0], next[1], last[1], normals[i]);
      last = next;
    });
  }
  /** A thin bar with rounded shading: four corners at each end, given as rows. */
  bar(rows, normals, c) {
    let last = null;
    rows.forEach((corners, i) => {
      const next = corners.map((p, k) => this.add(p, normals[i][k], c));
      if (last)
        for (let k = 0; k < 4; k++) {
          const m = (k + 1) % 4,
            n = [0, 1, 2].map((e) => normals[i][k][e] + normals[i][m][e]);
          this.join(last[k], next[k], next[m], last[m], n);
        }
      last = next;
    });
  }
  pour(batch) {
    const first = this.vertices.map((v) => batch.push(...v))[0];
    for (const i of this.index) batch.index.push(first + i);
  }
}

/** Positions along a deck, in metres, on the same straight edges as its parapets. */
export function survey(road, levels) {
  const { p } = road;
  const at = [0];
  for (let i = 1; i < p.length; i++)
    at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * METRES);
  const normals = deckNormals(road);
  const mix = (a, b, t) => a + (b - a) * t;
  function frame(s) {
    let i = 1;
    while (i < p.length - 1 && at[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - at[i - 1]) / (at[i] - at[i - 1] || 1)));
    const nx = mix(normals[i - 1][0], normals[i][0], t),
      nz = mix(normals[i - 1][1], normals[i][1], t),
      x = mix(p[i - 1][0], p[i][0], t),
      z = mix(p[i - 1][1], p[i][1], t);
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

/* ---------- Bridges ---------- */

/** What stands or runs around a bridge, to keep its details out of the way. */
function surroundingsOf(road, decks, roadsNear, ground) {
  const around = roadsNear(road.box).filter((o) => o !== road && meet(o.box, road.box));
  /** Whether another carriageway passes at the height of the deck here. */
  const blocked = ([x, z], y, { nx, nz }) =>
    around.some((o) => {
      const levels = decks.get(o);
      if (!levels && (o.w < 4 || y - ground(x, z) > 0.024)) return false;
      const reach = (o.w / 2 + (levels ? 1 : 0.5)) / METRES;
      if (beyond(o.box, [x, z], reach)) return false;
      return o.p.some((b, i) => {
        if (!i) return false;
        const { d, t } = toSegment([x, z], o.p[i - 1], b);
        if (d >= reach) return false;
        // The barrier between both ways stays whole.
        const [ux, uz] = [b[0] - o.p[i - 1][0], b[1] - o.p[i - 1][1]];
        if (levels && opposed(road, o, (nz * ux - nx * uz) / (Math.hypot(ux, uz) || 1))) return false;
        return !levels || Math.abs(levels[i - 1] + (levels[i] - levels[i - 1]) * t - y) < 0.03;
      });
    });
  /** Whether a pier from a to b would stand on a road, track or path below. */
  const obstructs = (a, b, y) =>
    around.some((o) => {
      const levels = decks.get(o),
        // The walkway of a bridge may be a path of its own right beside its deck.
        spare = o.bridge && o.kind === "path" ? 0 : 1.8;
      return o.p.some(
        (q, i) =>
          i > 0 &&
          !(levels && Math.max(levels[i - 1], levels[i]) > y - 0.02) &&
          between(a, b, o.p[i - 1], q) < (o.w / 2 + spare) / METRES,
      );
    });
  /** Whether another deck goes on from this end. */
  const continues = ([x, z]) =>
    around.some(
      (o) =>
        decks.get(o) &&
        [o.p[0], o.p.at(-1)].some((q) => Math.hypot(q[0] - x, q[1] - z) < 1.5 / METRES),
    );
  return { blocked, obstructs, continues };
}

/** Stretches of one side that no other carriageway cuts, as lists of stations. */
function runsOf(line, side, pitch, blocked) {
  const count = Math.max(1, Math.round(line.length / pitch)),
    runs = [];
  let run = null;
  for (let k = 0; k <= count; k++) {
    const s = k === count ? line.length : (line.length * k) / count,
      f = line.frame(s),
      [reach, thick, median] = f.edge(side),
      free = !blocked(f.to(side * (reach - thick / 2)), f.y, f);
    if (run && free) run.push(s);
    if (!free) run = null;
    else if (run?.median !== median) runs.push((run = Object.assign([s], { median })));
  }
  // Scraps between two carriageways would look lost.
  return runs.filter((r) => r.at(-1) - r[0] >= Math.min(12, line.length * 0.9));
}

/** An abutment closes the gap between the end of the deck and the ground. */
function abutments(out, line, site, ground) {
  for (const [f, way] of [[line.frame(0), -1], [line.frame(line.length), 1]]) {
    if (site.continues([f.x, f.z])) continue;
    const [right, left] = [f.edge(1)[0], -f.edge(-1)[0]],
      corners = [f.to(right), f.to(left)],
      low = Math.min(ground(f.x, f.z), ...corners.map((q) => ground(...q))) - 0.012,
      [[ax, az], [bx, bz]] = corners;
    out.quad(
      [[ax, low, az], [ax, f.y + f.bank * right, az], [bx, f.y + f.bank * left, bz], [bx, low, bz]],
      [f.nz * way, 0, -f.nx * way],
      PIER,
    );
  }
}
/**
 * Where the arches of an old bridge of stone are, as { from, to } in metres along it, and how deep the water lies
 * below its deck, in units. A brook has one arch, and a canal three. `side` is that of the wall, 1 for the right: where
 * a street crosses at a slant, the water lies further along on one side than on the other.
 */
export function archesOf(line, ground, side = 0) {
  const n = Math.max(8, Math.ceil(line.length)),
    room = Array.from({ length: n + 1 }, (_, i) => {
      const f = line.frame((line.length * i) / n);
      return f.y - ground(...f.to(side && side * f.edge(side)[0]));
    }),
    deep = Math.max(...room),
    over = room.flatMap((d, i) => (d > deep * 0.72 ? [(line.length * i) / n] : []));
  const [a, b] = [over[0], over.at(-1)],
    count = b - a > 11 ? 3 : 1,
    pier = 1.1,
    wide = (b - a - pier * (count - 1)) / count;
  // Something flat, such as a street over the end of a bank, has no room for one.
  if (deep < (1.3 * 1.65) / METRES || wide < 2) return { deep, arches: [] };
  return { deep, arches: Array.from({ length: count }, (_, i) => ({ from: a + i * (wide + pier), to: a + i * (wide + pier) + wide })) };
}
/** The walls of such a bridge with the rings of its arches. What is below an arch is dark. */
function masonry({ line, site, runs, compact }, ground) {
  const out = new Pieces(),
    crown = (0.62 * 1.65) / METRES, // from the deck down to the top of an arch
    steps = compact ? 6 : 12;
  for (const { side, stations } of runs) {
    if (stations.median) continue;
    const { deep, arches } = archesOf(line, ground, side),
      foot = deep + (0.4 * 1.65) / METRES;
    const [s0, s1] = [stations[0], stations.at(-1)],
      at = (s, on, down) => {
        const f = line.frame(s),
          off = side * (f.edge(side)[0] + on),
          [x, z] = f.to(off);
        return [x, f.y + f.bank * off - down, z];
      },
      normal = (s) => {
        const f = line.frame(s);
        return [f.nx * side, 0, f.nz * side];
      },
      face = (list, tone) => out.strip(list.map(([s, on, a, b]) => [at(s, on, a), at(s, on, b)]), list.map(([s]) => normal(s)), tone);
    const all = [s0, ...line.at.filter((s) => s > s0 + 0.01 && s < s1 - 0.01), s1];
    face(all.map((s) => [s, PLATE, foot, 0.002]), STEEL);
    face(all.map((s) => [s, LEDGE, 0.004, -0.001]), LEDGES);
    out.strip(all.map((s) => [at(s, 0, -0.001), at(s, LEDGE, -0.001)]), all.map(() => [0, 1, 0]), LEDGES);
    for (const { from, to } of arches) {
      if (from < s0 || to > s1) continue;
      // Half an ellipse whose ends stand in the water.
      const curve = (wider) => Array.from({ length: steps + 1 }, (_, i) => {
        const a = Math.PI * (1 - i / steps),
          half = (to - from) / 2 + wider;
        return [(from + to) / 2 + Math.cos(a) * half, deep - Math.sin(a) * (deep - crown + (wider * 1.65) / METRES)];
      });
      face(curve(0.34).map(([s, down]) => [s, PLATE + 0.04, foot, down]), LEDGES);
      face(curve(0).map(([s, down]) => [s, PLATE + 0.08, foot, down]), OPENING);
    }
  }
  abutments(out, line, site, ground);
  return out;
}

/** What carries a bridge of wood: a beam below each edge, struts from the banks, posts on the outside of its boards. */
function carpentry({ road, line, site, runs, compact }, ground) {
  const out = new Pieces(),
    up = (m) => (m * 1.65) / METRES,
    DEEP = 0.55, // metres of the beams
    LEAN = 5, // metres that a strut reaches out at most
    BAY = 12; // metres from one trestle to the next, on a bridge too long for struts alone
  /** `along` metres on the line, `on` beyond the edge of a side, and `down` units below the deck. */
  const at = (s, side, on, down) => {
      const f = line.frame(s),
        off = side * (f.edge(side)[0] + on),
        [x, z] = f.to(off);
      return [x, f.y + f.bank * off - down, z];
    },
    rod = (a, b, metres, tone) => {
      const d = b.map((n, k) => n - a[k]),
        l = Math.hypot(...d),
        flat = Math.hypot(d[0], d[2]) || 1,
        u = flat > l * 0.02 ? [d[2] / flat, 0, -d[0] / flat] : [1, 0, 0],
        v = [u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]].map((n) => n / l),
        round = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => u.map((n, k) => (n * p + v[k] * q) * 0.7071));
      out.bar([a, b].map((q) => round.map((n) => q.map((m, k) => m + (n[k] * metres * 1.414) / 2 / METRES))), [round, round], tone);
    };
  const whole = line.at;
  out.strip(whole.map((s) => [at(s, 1, 0, up(DEEP)), at(s, -1, 0, up(DEEP))]), whole.map(() => [0, -1, 0]), SHADE);
  for (const { side, stations } of runs) {
    const [s0, s1] = [stations[0], stations.at(-1)],
      all = [s0, ...line.at.filter((s) => s > s0 + 0.01 && s < s1 - 0.01), s1];
    out.strip(all.map((s) => [at(s, side, PLATE, up(DEEP)), at(s, side, PLATE, 0.001)]), all.map((s) => {
      const f = line.frame(s);
      return [f.nx * side, 0, f.nz * side];
    }), TIMBER.beam);
    out.strip(all.map((s) => [at(s, side, 0, 0.001), at(s, side, PLATE, 0.001)]), all.map(() => [0, 1, 0]), TIMBER.beam);
    const count = Math.max(1, Math.round((s1 - s0) / (compact ? 4 : 2)));
    for (let k = 0; k <= count; k++) {
      const s = s0 + 0.2 + ((s1 - s0 - 0.4) * k) / count;
      rod(at(s, side, 0.12, up(DEEP)), at(s, side, 0.12, -RIM), 0.2, TIMBER.beam);
    }
    // Struts lean from the foot of each bank to the beam, where there is room for them.
    const { deep, arches } = archesOf(line, ground, side);
    if (!arches.length) continue;
    const [from, to] = [arches[0].from, arches.at(-1).to],
      reach = Math.min((to - from) * 0.32, LEAN);
    for (const [foot, head] of [[from, from + reach], [to, to - reach]]) {
      if (foot < s0 || foot > s1) continue;
      const [a, b] = [foot, head].map((s) => line.frame(s).to(side * line.frame(s).edge(side)[0]));
      if (site.obstructs(a, b, line.frame(foot).y)) continue;
      rod(at(foot, side, -0.1, deep), at(head, side, -0.1, up(DEEP)), 0.34, TIMBER.beam);
      rod(at(foot, side, -0.1, deep + up(0.4)), at(foot, side, -0.1, up(DEEP)), 0.34, TIMBER.beam);
    }
    // In pieces, as a long bridge may bend.
    const pieces = Math.max(1, Math.ceil((to - from - 2 * reach) / 4)),
      on = (k) => at(from + reach + ((to - from - 2 * reach) * k) / pieces, side, -0.1, up(DEEP + 0.12));
    for (let k = 0; k < pieces; k++) rod(on(k), on(k + 1), 0.3, TIMBER.beam);
  }
  // Trestles stand in a river: a post below each edge, leaning out, with a beam across and a cross of boards between them.
  const { arches: open } = archesOf(line, ground),
    [from, to] = open.length ? [open[0].from, open.at(-1).to] : [0, 0],
    bays = to - from > BAY * 1.3 ? Math.ceil((to - from) / BAY) : 1;
  for (let k = 1; k < bays; k++) for (const shift of [0, 3, -3]) {
    const s = from + ((to - from) * k) / bays + shift,
      f = line.frame(s),
      feet = [1, -1].map((side) => f.to(side * (f.edge(side)[0] + 0.4)));
    if (site.obstructs(...feet, f.y)) continue;
    const [right, left] = feet.map(([x, z]) => [x, ground(x, z) - 0.01, z]),
      [high, low] = [1, -1].map((side) => at(s, side, -0.3, up(DEEP)));
    rod(right, high, 0.4, TIMBER.beam);
    rod(left, low, 0.4, TIMBER.beam);
    rod(at(s, 1, 0.3, up(DEEP + 0.15)), at(s, -1, 0.3, up(DEEP + 0.15)), 0.36, TIMBER.beam);
    if (!compact) for (const [a, b] of [[right, low], [left, high]]) rod(a.map((n, i) => n + (b[i] - n) * 0.35), b, 0.18, TIMBER.beam);
    break;
  }
  // The gaps between the boards that one walks and drives on, wall to wall.
  const step = compact ? 1.6 : 0.8;
  for (let s = 0.6; s < line.length - 0.4; s += step) {
    const f = line.frame(s),
      half = road.w / 2;
    for (const [a, b, lift] of [[-half, half, 0.03], [half + 0.02, f.edge(1)[0] - 0.4, RISE + 0.03], [-f.edge(-1)[0] + 0.4, -half - 0.02, RISE + 0.03]]) {
      if (b - a < 0.3) continue;
      const corner = (off, on) => {
        const [x, z] = f.to(off, on);
        return [x, line.frame(s + on).y + f.bank * off + up(lift), z];
      };
      out.quad([corner(a, -0.05), corner(b, -0.05), corner(b, 0.05), corner(a, 0.05)], [0, 1, 0], TIMBER.gap);
    }
  }
  abutments(out, line, site, ground);
  return out;
}

/** Girders, underside, barriers, abutments and piers. */
function structure({ road, line, site, runs, compact }, ground) {
  if (wooden(road)) return carpentry({ road, line, site, runs, compact }, ground);
  // Where a street passes below there is no place for walls.
  if (european && walked(road) && archesOf(line, ground).deep < (MASONRY * 1.65) / METRES) return masonry({ line, site, runs, compact }, ground);
  const out = new Pieces();
  /** Metres to the right of the middle of a deck: `on` beyond the edge of one side. */
  const edge = (f, side, on = 0) => side * (f.edge(side)[0] + on);
  const at = (f, side, up, on) => {
    const [x, z] = f.to(side, on);
    return [x, f.y + f.bank * side + up, z];
  };
  const whole = line.at.map(line.frame);
  const room = (f) => f.y - ground(f.x, f.z);
  // Straight decks lie so low that their parapets reach into the river, which leaves
  // no opening to look through. A dark band below the girder stands for it.
  const steps = Math.ceil(line.length / 10);
  const low = Array.from({ length: steps + 1 }, (_, k) => line.frame((line.length * k) / steps))
    .every((f) => room(f) < GIRDER + HEADROOM);
  // Decks have no underside of their own.
  if (!low)
    out.strip(
      whole.map((f) => [at(f, edge(f, 1, PLATE), -GIRDER), at(f, edge(f, -1, PLATE), -GIRDER)]),
      whole.map(() => [0, -1, 0]),
      SHADE,
    );
  for (const { side, stations } of runs) {
    if (stations.median) continue; // the other way goes on from here
    const [s0, s1] = [stations[0], stations.at(-1)];
    const frames = [s0, ...line.at.filter((s) => s > s0 + 0.01 && s < s1 - 0.01), s1].map(line.frame);
    const face = (o0, u0, o1, u1, normal, tone) =>
      out.strip(
        frames.map((f) => [at(f, edge(f, side, o0), u0), at(f, edge(f, side, o1), u1)]),
        frames.map((f) => (normal ? [f.nx * side * normal, 0, f.nz * side * normal] : [0, 1, 0])),
        tone,
      );
    if (low) face(PLATE, -GIRDER, PLATE, -0.0135, 1, OPENING);
    face(PLATE, low ? -0.0135 : -GIRDER, PLATE, -0.01, 1, STEEL);
    face(LEDGE, -0.011, LEDGE, -0.002, 1, LEDGES);
    face(0, -0.002, LEDGE, -0.002, 0, LEDGES);
    for (const [f, way] of [[frames[0], -1], [frames.at(-1), 1]]) {
      const n = [f.nz * way, 0, -f.nx * way];
      const end = (o0, u0, o1, u1, tone) =>
        out.quad(
          [at(f, edge(f, side, o0), u0), at(f, edge(f, side, o0), u1), at(f, edge(f, side, o1), u1), at(f, edge(f, side, o1), u0)],
          n,
          tone,
        );
      if (f.rim > 0.01) end(-f.edge(side)[1], 0, 0, RIM * f.rim, CONCRETE);
      end(0, -0.011, LEDGE, -0.002, LEDGES);
    }
  }
  abutments(out, line, site, ground);
  // Piers divide longer bridges into spans. Each may move a little to leave room for
  // what passes below, and is left out where nothing helps.
  const spans = Math.ceil(line.length / (compact ? 45 : 30));
  /** Under a low deck only the heads of a pier show, one on each side. */
  function heads(s) {
    const f = line.frame(s);
    if (room(f) < 0.012) return;
    for (const { side, stations } of runs) {
      if (stations.median || s < stations[0] || s > stations.at(-1)) continue;
      const [half] = f.edge(side);
      const [a, b, c, d] = [[half, -0.9], [half + NOSE, -0.45], [half + NOSE, 0.45], [half, 0.9]]
        .map(([o, on]) => f.to(side * o, on));
      if (site.obstructs(b, c, f.y)) continue;
      const foot = Math.min(ground(...b), ground(...c)) - 0.015,
        top = f.y + f.bank * side * half - 0.0105; // just below the ledge
      out.walls([a, b, c, d], foot, top, PIER);
      out.slab([a, b, c, d], top, 1, LEDGES);
    }
  }
  for (let k = 1; k < spans; k++)
    for (const shift of [0, 4, -4, 7, -7]) {
      const s = (line.length * k) / spans + shift,
        f = line.frame(s);
      if (room(f) < GIRDER + HEADROOM) {
        if (!shift) heads(s);
        break;
      }
      const half = Math.min(f.edge(1)[0], f.edge(-1)[0]),
        wide = half * 0.78;
      const a = f.to(wide + 0.9),
        b = f.to(-wide - 0.9),
        top = f.y - GIRDER - Math.abs(f.bank) * half;
      if (site.obstructs(a, b, f.y)) continue;
      const floors = [ground(f.x, f.z), ground(...a), ground(...b)];
      const foot = Math.min(...floors) - 0.015;
      const block = (reach, thick) =>
        [[reach, -thick], [reach, thick], [-reach, thick], [-reach, -thick]].map((q) => f.to(...q));
      if (compact) out.walls(block(wide, 0.7), foot, top, PIER);
      else {
        // Pointed ends part the water; a wider head carries the girders.
        const [p, q, r, s] = block(wide, 0.7);
        out.walls([a, q, r, b, s, p], foot, top, PIER);
        const head = block(half * 0.92, 1.1);
        out.walls(head, top - 0.005, top, CONCRETE);
        out.slab(head, top - 0.005, -1, SHADE);
      }
      break;
    }
  return out;
}

/** Railings on the barriers, end posts and reflectors. */
function furniture({ road, line, site, runs, compact }, ground) {
  const out = new Pieces(),
    { kind } = road;
  if (kind === "rail") return out;
  const thick = 0.09, // metres to each side
    [rail, stone] = wooden(road) ? [TIMBER.beam, TIMBER.beam] : [RAIL, LEDGES];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const { side, stations } of runs) {
    const [s0, s1] = [stations[0], stations.at(-1)];
    // Expressways, slip roads and medians have plain concrete barriers.
    const onFoot = walked(road) && !stations.median;
    /** Metres from the middle of the deck to that of the barrier. */
    const middleOf = (f) => {
      const [reach, thick] = f.edge(side);
      return reach - thick / 2;
    };
    if (onFoot) {
      const frames = [s0, ...line.at.filter((s) => s > s0 + 0.01 && s < s1 - 0.01), s1].map(line.frame);
      out.bar(
        frames.map((f) =>
          corners.map(([o, u]) => {
            const off = side * middleOf(f) + o * thick,
              [x, z] = f.to(off);
            return [x, f.y + f.bank * off + 0.0165 + u * 0.001, z];
          }),
        ),
        frames.map((f) => corners.map(([o, u]) => [f.nx * o * 0.7071, u * 0.7071, f.nz * o * 0.7071])),
        rail,
      );
    }
    stations.forEach((s, k) => {
      const f = line.frame(s),
        middle = middleOf(f),
        y = f.y + f.bank * side * middle;
      if (onFoot) {
        const foot = corners.map(([o, on]) => f.to(side * middle + o * thick, on * thick));
        const round = corners.map(([o, on]) => [
          (f.nx * o + f.nz * on) * 0.7071, 0, (f.nz * o - f.nx * on) * 0.7071,
        ]);
        out.bar(
          [RIM, 0.0157].map((up) => foot.map(([x, z]) => [x, y + up, z])),
          [round, round],
          rail,
        );
      }
      // Reflectors sit on the barrier and face both ways along the road.
      if (k % (compact ? 4 : 6) !== 2 || f.rim < 0.99) return;
      for (const way of [-1, 1]) {
        const [[ax, az], [bx, bz]] = [-0.14, 0.14].map((o) => f.to(side * middle + o, way * 0.12));
        const [low, top] = [y + RIM, y + RIM + 0.003];
        out.quad(
          [[ax, low, az], [ax, top, az], [bx, top, bz], [bx, low, bz]],
          [f.nz * way, 0, -f.nx * way],
          AMBER,
          REFLECTOR,
        );
      }
    });
    if (!onFoot) continue;
    // Plain stone posts mark both ends of a bridge.
    for (const [end, on] of [[0, 0.4], [line.length, -0.4]]) {
      if (s0 !== end && s1 !== end) continue;
      const f = line.frame(end);
      if (site.continues([f.x, f.z])) continue;
      const reach = side * f.edge(side)[0];
      const plan = corners.map(([o, d]) => f.to(reach + o * 0.4, on + d * 0.4));
      const low = Math.min(...plan.map((q) => ground(...q))) - 0.01;
      const top = f.y + f.bank * reach + 0.021;
      out.walls(plan, low, top, stone);
      out.slab(plan, top, 1, stone);
    }
  }
  return out;
}

/**
 * The details of bridges over water. `add(batch, list)` draws those of a `list` of them, by
 * default of all `bridges`, and returns counts.
 */
export function bridgeDetails(
  map, ground, compact = false, decks = decksOf(map, ground), bridges = waterBridges(map, ground),
) {
  const roadsNear = indexBoxes(map.roads);
  const surveyed = ({ road, levels }) => {
    const line = survey(road, levels),
      site = surroundingsOf(road, decks, roadsNear, ground);
    const runs = [-1, 1].flatMap((side) =>
      runsOf(line, side, compact ? 8 : 4, site.blocked).map(
        (stations) => ({ side, stations }),
      ),
    );
    return { road, line, site, runs, compact };
  };
  function add(batch, list = bridges) {
    const count = { bridges: list.length, structures: 0, furnished: 0, vertices: 0 };
    for (const bridge of list.map(surveyed))
      for (const [layer, build] of [["structures", structure], ["furnished", furniture]]) {
        const pieces = build(bridge, ground);
        if (!pieces.vertices.length) continue;
        pieces.pour(batch);
        count.vertices += pieces.vertices.length;
        count[layer]++;
      }
    return count;
  }
  return { bridges, add };
}
