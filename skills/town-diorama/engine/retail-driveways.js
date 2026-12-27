import * as T from "three";
import { shopEntrances } from "#town/places.js";
import { pavementTone } from "./road-paint.js";
import { isStreet } from "./road-flow.js";
import { pavementOf } from "./road-metres.js";

// Sloped driveways from the entrances of the drive-through and of petrol stations over
// the verge and the pavement to the kerb of the main road. They join the close-up mesh
// of a chunk, so they cost no draw call and nothing per frame. The lot itself is a
// regional model, whose parts may not leave it.

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES;
const BASE = 0.001; // units from the ground to the lot, as in regional-models.js
// Units above the ground at the kerb: over the paving of a walk, which ends at 0.00045,
// and 5 cm high, as a dropped kerb.
export const KERB_LIFT = 0.00055;
const SUNK = 0.0005; // units; the foot of a shoulder lies below the ground
const FLARE = 1.1, // metres that each side widens across the pavement
  SHOULDER = [0.5, 0.15], // metres from the edge to its foot, at the lot and at the kerb
  REACH = 12; // metres; a road further away is not that of the entrance
const SOLID = -1; // code of the `facade` attribute, see buildingMaterial() in region.js

const SURFACE = new T.Color(pavementTone).multiplyScalar(0.86),
  EDGE = new T.Color("#a7a59b"); // kerbstones of road-paint.js

/** Metres from a point along `out` to the edge of the nearest carriageway, and of `pavement` beside it, or null. */
function toKerb(roads, [x, z], [ox, oz]) {
  let best = null;
  for (const road of roads) {
    const { p, w, kind, bridge } = road;
    if (bridge || !isStreet(road) || kind === "rail" || kind === "runway") continue;
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1],
        l = Math.hypot(p[i][0] - ax, p[i][1] - az);
      if (!l) continue;
      const ux = (p[i][0] - ax) / l,
        uz = (p[i][1] - az) / l;
      // How fast the way out nears the line of the road, and how far off it starts.
      const across = oz * ux - ox * uz,
        off = ((z - az) * ux - (x - ax) * uz) * METRES;
      if (Math.abs(across) < 0.5 || across * off >= 0) continue;
      const d = (Math.abs(off) - w / 2) / Math.abs(across);
      const along = (x - ax + (ox * d) / METRES) * ux + (z - az + (oz * d) / METRES) * uz;
      // Outside a bend the edges of its two pieces leave a gap, which each of them closes by half.
      const spare = w / 4 / METRES;
      if (d <= 0 || d > REACH || along < (i > 1 ? -spare : 0) || along > l + (i < p.length - 1 ? spare : 0)) continue;
      if (!best || d < best.d) best = { d, pavement: pavementOf(road) };
    }
  }
  return best;
}

/**
 * The driveways as rows of points [x, y, z] across them, from the lot to the kerb: the
 * foot of the left shoulder, both edges of the surface, the foot of the right one. Each of the
 * `entrances` has the `ends` of its opening, the way `out` and how many metres its `top` is up. Where
 * the pavement is not lowered for it, `lift` tells the units that its end at the kerb is up.
 */
export function planRetailDriveways(roads, ground, entrances = shopEntrances) {
  return entrances.flatMap(({ ends, out, top, lift: end = KERB_LIFT }) => {
    const [[ax, az], [bx, bz]] = ends,
      wide = Math.hypot(bx - ax, bz - az) * METRES;
    const ux = ((bx - ax) * METRES) / wide,
      uz = ((bz - az) * METRES) / wide;
    /** `s` metres from the first end of the opening and `d` metres out. */
    const at = (s, d) => [
      ax + (ux * s + out[0] * d) / METRES,
      az + (uz * s + out[1] * d) / METRES,
    ];
    const kerbAt = (s) => toKerb(roads, at(s, 0), out)?.d,
      { pavement } = toKerb(roads, at(wide / 2, 0), out) ?? {};
    // The widest row has to meet the road, or there is no way out here.
    const spread = FLARE + SHOULDER[1];
    if ([-spread, wide / 2, wide + spread].some((s) => (kerbAt(s) ?? 0) <= pavement)) return [];

    const start = BASE + top * VERTICAL;
    const rows = [
      [0, 0],
      [pavement, 0],
      [pavement * 0.4, FLARE * 0.45],
      [0, FLARE],
    ].map(([before, flare], i) => {
      const point = (s, foot) => {
        const kerb = kerbAt(s) ?? NaN,
          d = i ? kerb - before : 0;
        const [x, z] = at(s, d);
        const lift = foot ? -SUNK : start + ((end - start) * d) / kerb;
        return [x, ground(x, z) + lift, z];
      };
      const middle = kerbAt(wide / 2),
        t = i ? 1 - before / middle : 0;
      const shoulder = SHOULDER[0] + (SHOULDER[1] - SHOULDER[0]) * t;
      return [
        point(-flare - shoulder, true),
        point(-flare),
        point(wide + flare),
        point(wide + flare + shoulder, true),
      ];
    });
    // One place without a road before it, and there is no slope to draw.
    return rows.flat(2).every(Number.isFinite) ? [{ rows, out }] : [];
  });
}

/** (x, z, r) => whether a crown of radius r units would reach over a driveway. */
export function drivewayCover(plans) {
  const outlines = plans.map(({ rows }) =>
    [...rows.map((row) => row[0]), ...rows.map((row) => row.at(-1)).reverse()].map(([x, , z]) => [x, z]),
  );
  return (x, z, r) =>
    outlines.some((p) => {
      let odd = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [[ax, az], [bx, bz]] = [p[j], p[i]],
          dx = bx - ax,
          dz = bz - az,
          t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - ax - t * dx, z - az - t * dz) < r) return true;
        if (az > z !== bz > z && x < (dx * (z - az)) / dz + ax) odd = !odd;
      }
      return odd;
    });
}

/**
 * Add the driveways that start in a chunk to its close-up `batch` (Prisms in
 * region.js). Returns the number of vertices.
 */
export function addRetailDriveways(batch, chunk, [wide, deep], ground, entrances = shopEntrances) {
  const before = batch.position.length;
  /** A flat piece that is seen from the side of `facing`. */
  function quad(corners, facing, tone) {
    const [a, b, c, d] = corners.map((p) => new T.Vector3(...p));
    // From both diagonals, so that no corner decides alone.
    const n = c.clone().sub(a).cross(d.clone().sub(b)).normalize();
    const flip = n.dot(facing) < 0;
    if (flip) n.negate();
    const [first] = (flip ? [...corners].reverse() : corners).map(([x, y, z]) =>
      batch.push(x, y, z, n.x, n.y, n.z, tone, 0, 0, SOLID),
    );
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const up = new T.Vector3(0, 1, 0);
  const inside = ([x, , z]) =>
    x >= chunk.x && x < chunk.x + wide && z >= chunk.z && z < chunk.z + deep;
  for (const { rows, out } of planRetailDriveways(chunk.roads, ground, entrances)) {
    if (!inside(rows[0][1])) continue;
    for (let i = 1; i < rows.length; i++)
      for (let k = 0; k < 3; k++)
        quad(
          [rows[i - 1][k], rows[i - 1][k + 1], rows[i][k + 1], rows[i][k]],
          up, k === 1 ? SURFACE : EDGE,
        );
    // The low kerb at the road closes the end.
    quad(rows.at(-1), new T.Vector3(out[0], 0, out[1]), EDGE);
  }
  return (batch.position.length - before) / 3;
}
