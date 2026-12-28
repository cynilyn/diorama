import * as T from "three";
import { outlineHash } from "./outline-hash.js";
import { CLAD, within } from "./known-places.js";
import { FINISH } from "./roof-finish.js";

// Homes on columns, as most small blocks of flats of the last decades are: cars stand below the
// rooms, open to the street, beside a glazed way in to the stairs. The map tells which ones, by
// `stilts`. The walls of the rooms begin at the height of a storey. Below them stand a closed part
// at the back, the stairs and the columns, and one looks in between for real. All of it is drawn
// from afar as well, so that nothing changes when the close-up arrives, which adds lines and cars.
// Lengths are in metres, points in map units.

const SOLID = -1,
  LIT = -3; // codes of the `facade` attribute, see region.js
const CLEAR = 2.75, // from the highest ground around the house to the ceiling
  HALL = 5.3, // depth of the part with the cars
  CLOSED = 2.2, // least depth of the part behind it
  STAIRS = 2.7, // width
  BAY = 2.35, // least width
  POST = 0.24, // half the width of a column
  STEEP = { along: 0.6, all: 1.2 }, // most metres that the ground may fall along the front, and in all
  OUT = 6; // metres before the house where cars drive in
const color = (hex) => new T.Color(hex);
const C = {
  floor: color("#a5a39c"), deep: color("#85847f"), ceiling: color("#a9a59b"), base: color("#8d8a83"), back: color("#5d5c59"),
  post: color("#c9c5ba"), line: color("#e6e3d8"), frame: color("#3a4043"), warm: color("#e2c594"),
};

/** Marks the houses that a `list` tells, as [index, hash] like the known places. */
const marks = (what) => (buildings, list = [], precision) => {
  for (const [i, hash] of list) if (buildings[i] && outlineHash(buildings[i].p, precision) === hash) buildings[i][what] = true;
};
export const applyStilts = marks("stilts"),
  /** Farmhouses and their sheds, which have a pitched roof in any case. */
  applyFarms = marks("farm"),
  /** Rows of brick for the workers of an old European town. */
  applyTerraces = marks("brick");

/** Of the part of an outline that lies `from` metres and more behind its first wall. */
function behind(local, from) {
  return local.flatMap((q, i) => {
    const r = local[(i + 1) % local.length],
      cut = (q[1] < from) !== (r[1] < from) && [q[0] + ((r[0] - q[0]) * (from - q[1])) / (r[1] - q[1]), from];
    return [...(q[1] >= from ? [q] : []), ...(cut ? [cut] : [])];
  });
}

/** `ground(x, z)` is in units, `seat` that of createFacades(). */
export function createStilts({ ground, unit, vertical, seat }) {
  /** How a house stands, or null where it cannot stand like that. */
  function planOf(b) {
    const { p } = b,
      [a, c] = p,
      wide = Math.hypot(c[0] - a[0], c[1] - a[1]) * unit,
      [ux, uz] = [((c[0] - a[0]) * unit) / wide, ((c[1] - a[1]) * unit) / wide],
      middle = [0, 1].map((k) => p.reduce((sum, q) => sum + q[k] / p.length, 0)),
      way = (middle[0] - a[0]) * -uz + (middle[1] - a[1]) * ux > 0 ? 1 : -1,
      [ix, iz] = [-uz * way, ux * way], // into the house
      at = (s, o) => [a[0] + (s * ux + o * ix) / unit, a[1] + (s * uz + o * iz) / unit],
      local = p.map(([x, z]) => [((x - a[0]) * ux + (z - a[1]) * uz) * unit, ((x - a[0]) * ix + (z - a[1]) * iz) * unit]);
    const count = Math.min(4, Math.floor((wide - STAIRS - 0.3) / BAY));
    if (count < 2 || Math.max(...local.map((q) => q[1])) < HALL + CLOSED || ![0.2, wide - 0.2].every((s) => within(p, ...at(s, HALL)))) return null;
    const { foot, rise } = seat(b),
      crest = foot + rise * vertical,
      row = (o) => [0, 0.25, 0.5, 0.75, 1].map((f) => ground(...at(f * wide, o))),
      fall = (list) => (Math.max(...list) - Math.min(...list)) / vertical;
    if ([0, HALL].some((o) => fall(row(o)) > STEEP.along) || (crest - Math.min(...row(-1), ...row(0), ...row(HALL))) / vertical > STEEP.all) return null;
    const seed = Math.abs(Math.sin(a[0] * 91.7 + a[1] * 47.3) * 9631.7) % 1,
      left = seed < 0.5, // where the stairs are
      room = wide - STAIRS,
      from = left ? STAIRS : 0;
    return {
      at, local, wide, seed, foot, crest, count, ux, uz, ix, iz,
      under: crest + CLEAR * vertical,
      stairs: left ? [0, STAIRS] : [room, wide],
      bays: Array.from({ length: count + 1 }, (_, i) => from + 0.3 + (i * (room - 0.6)) / count),
    };
  }
  let all = [];

  /** A face through `points` that looks along `out`. */
  function face(batch, points, out, tone, kind = SOLID, uv = null, mark = undefined) {
    const [a, b, c] = points,
      [ux, uy, uz] = b.map((v, k) => v - a[k]),
      [vx, vy, vz] = c.map((v, k) => v - a[k]),
      turned = (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2] < 0,
      list = points.map((q, i) => batch.push(...q, ...out, tone, ...(uv?.[i] ?? [0, 0]), kind, mark));
    for (let i = 1; i < list.length - 1; i++) batch.index.push(list[0], list[turned ? i + 1 : i], list[turned ? i : i + 1]);
  }
  /** An upright wall between two places [s, o] of a house, with slabs of stone where it is `clad`. */
  function wall(batch, { at }, [q, r], [y0, y1], out, tone, clad = false) {
    const l = Math.hypot(r[0] - q[0], r[1] - q[1]),
      high = (y1 - y0) / vertical,
      [a, c] = [at(...q), at(...r)];
    face(batch, [[a[0], y0, a[1]], [c[0], y0, c[1]], [c[0], y1, c[1]], [a[0], y1, a[1]]], out, tone, SOLID,
      clad ? [[0, 0], [l, 0], [l, high], [0, high]] : null, clad ? [l * 10, high * 10, CLAD.stone, FINISH.clad] : undefined);
  }
  /** Four walls around [s0, s1] and [o0, o1], without those that `hidden` names. */
  function box(batch, plan, [s0, s1], [o0, o1], heights, tone, hidden = "") {
    const { ux, uz, ix, iz } = plan;
    for (const [name, q, r, out] of [
      ["front", [s0, o0], [s1, o0], [-ix, 0, -iz]], ["back", [s0, o1], [s1, o1], [ix, 0, iz]],
      ["left", [s0, o0], [s0, o1], [-ux, 0, -uz]], ["right", [s1, o0], [s1, o1], [ux, 0, uz]],
    ]) if (!hidden.includes(name)) wall(batch, plan, [q, r], heights, out, tone);
  }
  /** A strip of the floor of a hall, that follows the ground. */
  function floor(batch, { at }, [s0, s1], [o0, o1], [n, m], lift, tone) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++)
        face(batch, [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([k, l]) => {
          const [x, z] = at(s0 + ((s1 - s0) * k) / n, o0 + ((o1 - o0) * l) / m);
          return [x, ground(x, z) + lift, z];
        }), [0, 1, 0], tone(j));
  }

  return {
    /**
     * Settles which of the marked `buildings` can stand like that. The first wall of their outline is the
     * one at the street, as maker/lots.mjs lays them. Where the ground is too steep for a car to stand
     * level, or the house too small, it stays an ordinary one. Call it before classify().
     */
    settle(buildings) {
      const marked = buildings.filter((b) => b.stilts);
      for (const b of marked) b.stilts = planOf(b);
      all = marked.filter((b) => b.stilts);
    },
    /** All that stands below the rooms of a house. `tone` is that of its walls. */
    base(batch, { stilts: plan }, tone) {
      const { at, local, wide, foot, under, stairs, bays, ix, iz } = plan,
        heights = [foot, under],
        rear = behind(local, HALL);
      rear.forEach((q, i) => {
        const r = rear[(i + 1) % rear.length],
          l = Math.hypot(r[0] - q[0], r[1] - q[1]);
        if (l < 0.05) return;
        const inner = q[1] < HALL + 0.01 && r[1] < HALL + 0.01, // the wall behind the cars
          turn = Math.sign(local.reduce((sum, [s, o], k) => sum + s * local[(k + 1) % local.length][1] - local[(k + 1) % local.length][0] * o, 0)),
          [ns, no] = [((r[1] - q[1]) / l) * turn, ((q[0] - r[0]) / l) * turn];
        wall(batch, plan, [q, r], heights, inner ? [-ix, 0, -iz] : [ns * plan.ux + no * ix, 0, ns * plan.uz + no * iz], inner ? C.back : C.base, !inner);
      });
      const corners = [[0, 0], [wide, 0], [wide, HALL], [0, HALL]].map(([s, o]) => at(s, o));
      face(batch, corners.map(([x, z]) => [x, under, z]), [0, -1, 0], C.ceiling);
      floor(batch, plan, [0, wide], [0, HALL], [3, 2], 0.0022, (j) => (j ? C.deep : C.floor));
      box(batch, plan, stairs.map((s) => Math.max(0.06, Math.min(wide - 0.06, s))), [0.45, HALL], heights, tone, "back");
      // A column at the open end and between every two cars. The stairs carry the other end.
      const open = stairs[0] > 0 ? bays.slice(0, -1) : bays.slice(1).reverse();
      for (const [i, s] of open.entries()) if (i % 2 === 0) box(batch, plan, [s - POST, s + POST], [0.1, 0.1 + 2 * POST], heights, C.post);
    },
    /** What is added close up to the `buildings` of a chunk. Returns the cars, for car-fleet.js. */
    near(batch, buildings, compact) {
      const cars = [];
      for (const b of buildings) {
        if (!b.stilts) continue;
        const { at, crest, under, stairs, bays, seed, ix, iz } = b.stilts,
          m = (stairs[0] + stairs[1]) / 2,
          own = (i) => Math.abs(Math.sin((i + 1) * 57.3 + seed * 811) * 4373.1) % 1,
          pane = ([s0, s1], [y0, y1], o, tone, kind) => {
            const [q, r] = [at(s0, o), at(s1, o)];
            face(batch, [[q[0], y0, q[1]], [r[0], y0, r[1]], [r[0], y1, r[1]], [q[0], y1, q[1]]], [-ix, 0, -iz], tone, kind);
          };
        // A glazed door in a dark frame, and a lamp over it.
        const y = Math.max(ground(...at(m - 0.9, 0.4)), ground(...at(m + 0.9, 0.4))),
          up = (n) => y + n * vertical;
        pane([m - 0.95, m + 0.95], [y, up(2.35)], 0.4, C.frame);
        for (const k of [-1, 1]) pane([m + k * 0.45 - 0.38, m + k * 0.45 + 0.38], [up(0.12), up(2.25)], 0.36, C.warm, LIT);
        for (const s of compact ? [] : bays) floor(batch, b.stilts, [s - 0.06, s + 0.06], [0.15, HALL - 0.2], [1, 2], 0.0026, () => C.line);
        const lamp = (bays[0] + bays.at(-1)) / 2,
          corners = [[lamp - 0.8, 2.4], [lamp + 0.8, 2.4], [lamp + 0.8, 2.65], [lamp - 0.8, 2.65]].map(([s, o]) => at(s, o));
        face(batch, corners.map(([x, z]) => [x, under - 0.03 * vertical, z]), [0, -1, 0], C.warm, LIT);
        for (let i = 0; i < bays.length - 1; i++) {
          if (own(i) > 0.5) continue;
          const s = (bays[i] + bays[i + 1]) / 2,
            [x, z] = at(s, 2.75),
            ends = [0.6, 4.9].map((o) => ground(...at(s, o))),
            way = own(i + 9) < 0.7 ? 1 : -1; // most drive in with the nose first
          if (Math.abs(ends[0] - ends[1]) > 0.35 * vertical || (under - Math.max(...ends)) / vertical < 2) continue;
          cars.push({ x, z, y: Math.max(...ends) + 0.0022, ux: way * ix, uz: way * iz, rise: 0, lean: 0, size: 1, look: own(i + 20) });
        }
      }
      return cars;
    },
    /** Whether a point within `metres` lies where cars drive in to one of the houses. */
    drives: (x, z, metres = 0) => all.some(({ box: [x0, x1, z0, z1], stilts: { at, bays, ux, uz, ix, iz } }) => {
      const far = (OUT + metres) / unit;
      if (x < x0 - far || x > x1 + far || z < z0 - far || z > z1 + far) return false;
      const [ax, az] = at(0, 0),
        [dx, dz] = [(x - ax) * unit, (z - az) * unit],
        [s, o] = [dx * ux + dz * uz, -dx * ix - dz * iz];
      return s > bays[0] - metres && s < bays.at(-1) + metres && o > -metres && o < OUT + metres;
    }),
    /** Their dropped kerbs that begin in a `box`, as retail-driveways.js wants them. */
    gates: ([x0, x1, z0, z1]) => all.flatMap(({ stilts: { at, bays, ix, iz } }) => {
      const ends = [at(bays[0] + 0.6, 0), at(bays.at(-1) - 0.6, 0)],
        [[x, z]] = ends;
      return x >= x0 && x < x1 && z >= z0 && z < z1 ? [{ ends, out: [-ix, -iz], top: 0.1, lift: 0.0021 }] : [];
    }),
  };
}
