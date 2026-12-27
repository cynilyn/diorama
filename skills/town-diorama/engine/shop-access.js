import * as T from "three";
import { isRamp } from "./road-flow.js";
import { pavementOf } from "./road-metres.js";

// The way from a shop door to the street: a smooth granite walk over the forecourt, a
// tactile strip where it ends, and a dropped kerb. Beside a road with a raised pavement
// the walk goes on until it overlaps that pavement; at a service lane or on open ground
// a ramp leads down to the ground instead. All of it joins the mesh of the forecourt.

/** Metres of the kerb of a raised pavement. */
export const KERB = 0.35;
/** Half the width of a walk in metres, a little more than that of a door. */
export const HALF = 0.75;
const REACH = 6, // metres that a walk may go on beyond the forecourt
  STEP = 0.25, // metres between the points that look for a road
  JOIN = 0.25, // metres that a walk overlaps the raised pavement
  LANE_GAP = 0.1; // metres kept free before a lane or a kerb
const RUN = { sidewalk: 1.2,ground: 1.5, least: 0.35 }; // metres of a ramp
const SUNK = 0.0003; // units that a ramp ends below the surface it meets
const CELL = 0.5; // units

const tone = (hex) => new T.Color(hex);
const C = {
  walk: tone("#d0ccc0"),
  rim: tone("#77746b"),
  side: tone("#a39e92"),
  ramp: tone("#c2bdb1"),
  tactile: tone("#d9ab3c"),
};
const noCars = new Set(["path", "rail", "runway"]);

/**
 * Looks from a forecourt for the street. The result takes a front, metres along it and
 * the depth of the forecourt. It returns, in metres before the wall, where the raised
 * pavement begins as `sidewalk` and the first carriageway as `road`, or Infinity.
 */
export function createApproachIndex(roads, unit) {
  const cells = new Map();
  const key = (i, j) => (i + 4096) * 16384 + j + 4096;
  for (const road of roads) {
    const { kind, bridge, w, p } = road;
    if (bridge || noCars.has(kind)) continue;
    // Slip roads and motorways have no pavement, see layRoad() in road-paint.js.
    const raised = kind !== "service" && kind !== "motorway" && !isRamp(road),
      wide = pavementOf(road),
      margin = (w / 2 + wide) / unit;
    for (let n = 1; n < p.length; n++) {
      const [a, b] = [p[n - 1], p[n]],
        item = { a, b, half: w / 2, wide, raised };
      const [i0, i1, j0, j1] = [0, 1].flatMap((k) => [
        Math.floor((Math.min(a[k], b[k]) - margin) / CELL),
        Math.floor((Math.max(a[k], b[k]) + margin) / CELL),
      ]);
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const k = key(i, j);
          if (cells.has(k)) cells.get(k).push(item);
          else cells.set(k, [item]);
        }
    }
  }
  return ({ a, ux, uz, nx, nz }, s, depth) => {
    let sidewalk = Infinity,
      road = Infinity;
    for (let out = depth; out <= depth + REACH && road === Infinity; out += STEP)
      for (const side of [0, -HALF, HALF]) {
        const x = a[0] + ((s + side) * ux + out * nx) / unit,
          z = a[1] + ((s + side) * uz + out * nz) / unit;
        for (const o of cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
          const dx = o.b[0] - o.a[0],
            dz = o.b[1] - o.a[1];
          const t = Math.max(0, Math.min(1, ((x - o.a[0]) * dx + (z - o.a[1]) * dz) / (dx * dx + dz * dz || 1)));
          const beside = Math.hypot(x - o.a[0] - t * dx, z - o.a[1] - t * dz) * unit - o.half;
          // The step before was still free, so this stays on the safe side.
          if (beside < (o.raised ? KERB : 0)) road = Math.min(road, Math.max(depth, out - STEP));
          else if (!side && o.raised && beside <= o.wide) sidewalk = Math.min(sidewalk, out);
        }
      }
    return { sidewalk: sidewalk < road ? sidewalk : Infinity, road };
  };
}

/**
 * How a walk leaves a forecourt: level until `level` and down until `end`, metres before
 * the wall, or null without room. `free(from, to)` tells whether the ground is.
 */
export function planAccess(depth, { sidewalk, road }, free) {
  const limit = road - LANE_GAP;
  const options = [];
  if (sidewalk < Infinity) {
    const level = sidewalk > depth ? sidewalk + JOIN : depth;
    options.push({ meets: "sidewalk", level, end: Math.min(limit, level + RUN.sidewalk) });
  }
  // Short of a pavement that is out of reach, the ramp ends on the ground.
  if (!(sidewalk <= depth))
    for (const run of [RUN.ground, 0.9, 0.5])
      options.push({ meets: "ground", level: depth, end: Math.min(limit, sidewalk, depth + run) });
  return options.find(({ level, end }) => end - level >= RUN.least && free(depth, end)) ?? null;
}

/** Most vertices of one walk. */
export const ACCESS_COST = { desktop: 36, compact: 32 };
/** Vertices of a planned walk, at most. */
export const accessCost = (depth, { level }, compact) =>
  ACCESS_COST[compact ? "compact" : "desktop"] - (level > depth ? 0 : 12);

/**
 * Draw a walk around `s` that starts at `from`, behind the door mat. `p` is the pen of
 * the forecourt, `lift` its height above the ground and `decal` that of one layer.
 */
export function drawAccess(p, { s, from, depth, level, end }, { lift, decal, compact }) {
  const [s0, s1] = [s - HALF, s + HALF],
    top = lift + 2 * decal;
  if (depth - from > 0.3) {
    if (!compact) p.flat(s0, s1, from, depth, C.rim, { layer: 1 });
    p.flat(s0 + 0.09, s1 - 0.09, from, depth, C.walk, { layer: 2 });
  }
  /** A piece beyond the forecourt. Its sides reach into the ground, so it never floats. */
  function slab(o0, o1, y1, color) {
    const slope = (top - y1) / ((o1 - o0) * p.perMetre),
      l = Math.hypot(slope, 1);
    p.quad(
      [p.on(s0, o0, top), p.on(s1, o0, top), p.on(s1, o1, y1), p.on(s0, o1, y1)],
      [(p.out[0] * slope) / l, 1 / l, (p.out[2] * slope) / l], color,
    );
    for (const [at, way] of [[s0, -1], [s1, 1]])
      p.quad(
        [p.on(at, o0, -lift), p.on(at, o1, -lift), p.on(at, o1, y1), p.on(at, o0, top)],
        p.along.map((n) => n * way), C.side,
      );
  }
  if (level > depth) slab(depth, level, top, C.walk);
  // Down to the ground in any case: it dips into a raised pavement, and still leaves no
  // step where that pavement comes down itself, at crossings and mouths of lanes.
  slab(level, end, -SUNK, C.ramp);
  // Warns of the kerb, and leaves the mat alone where the forecourt is shallow.
  const strip = level - 0.5;
  if (strip > from) p.flat(s - 0.6, s + 0.6, strip, level - 0.1, C.tactile, { layer: 3 });
}
