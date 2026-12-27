// What the plan of the town tells of its grounds beyond their outlines: the sport of a pitch, the
// level of a school, which parks are for children, and the car parks. What pitch-plan.js and
// neighborhood.js guess is only for grounds that nothing is told of. Pure data in map units.

import { boxOf, createIndex, gap, inside } from "./block-paving.js";
import { createKeepOff } from "./car-park-rules.js";

const GRID = 1000, // steps of an outline in a unit
  NEAR = 6, // metres between the centres of the same ground in both, as outlines are rounded
  ALIKE = 0.75, // and the share that the smaller of them has of the other at least
  WITHIN = 0.8; // of a street that lies in a car park, which makes it an aisle

/** The centre of an outline and its size, in units. */
function middle(ring) {
  const [x0, z0] = ring[0];
  let size = 0,
    x = 0,
    z = 0;
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length],
      turn = (a - x0) * (d - z0) - (c - x0) * (b - z0);
    size += turn / 2;
    x += (turn * (a + c - 2 * x0)) / 6;
    z += (turn * (b + d - 2 * z0)) / 6;
  });
  return size ? { x: x0 + x / size, z: z0 + z / size, size: Math.abs(size) } : null;
}

/**
 * Write on `areas` what the `facts` of a region tell: the `sport` of a pitch, the
 * `level` of a school and the `use` of a park, see prepare-grounds.py. Each fact goes to the
 * outline that lies where it does and is as large. Returns how many of each found theirs.
 */
export function tellGrounds(areas, facts, unit) {
  const told = {};
  for (const [kind, key, list = []] of [
    ["pitch", "sport", facts.pitches], ["school", "level", facts.schools], ["park", "use", facts.parks],
  ]) {
    const own = areas.filter((area) => area.kind === kind).map((area) => ({ area, ...middle(area.rings[0]) })),
      left = new Set(own.filter(({ size }) => size > 0));
    told[key] = 0;
    for (const [x, z, metres, value] of list) {
      const size = metres / unit ** 2;
      let best = null,
        least = NEAR / unit;
      for (const o of left) {
        const d = Math.hypot(o.x - x, o.z - z);
        if (d >= least || Math.min(size, o.size) < ALIKE * Math.max(size, o.size)) continue;
        [best, least] = [o, d];
      }
      if (!best) continue;
      best.area[key] = value;
      left.delete(best);
      told[key]++;
    }
  }
  return told;
}

const SHOWN = 30, // metres around a point within which a playground with an outline is the same one
  SIZES = [[18, 12], [14, 10], [11, 8]],
  STEPS = [[0, 0], [3, 0], [0, 3], [-3, 0], [0, -3]], // that its middle may be off
  APART = new Set(["water", "pitch", "playground"]);
/**
 * A ground for each playground of which the map only tells the place, `points` of [x, z]. How large
 * it is and how it lies is a guess: the largest that keeps off walls, ways and other grounds. One
 * without room gets none.
 */
export function planPlaygrounds({ areas, roads, streams, buildings }, points = [], unit, bound) {
  const off = createKeepOff({ roads, streams, buildings }, unit),
    others = createIndex(),
    plans = [];
  for (const area of areas) if (APART.has(area.kind)) others.add(boxOf(area.rings[0]), area);
  const close = ({ rings: [own] }, x, z) => {
    const [x0, x1, z0, z1] = boxOf(own); // the box of an area itself is wider
    return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < SHOWN / unit;
  };
  for (const [x, z] of points) {
    if ([...others.near(boxOf([[x, z]], SHOWN / unit))].some((area) => area.kind === "playground" && close(area, x, z))) continue;
    const ways = SIZES.flatMap(([l, w]) => STEPS.flatMap(([u, v]) => Array.from({ length: 8 }, (_, k) => {
      const [c, s] = [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)];
      return [[-l, -w], [l, -w], [l, w], [-l, w]].map(([a, b]) => [x + (u + (a * c - b * s) / 2) / unit, z + (v + (a * s + b * c) / 2) / unit]);
    })));
    const ring = ways.find((p) => !off(p, { wall: 1.5, way: 1.5 }) &&
      ![...others.near(boxOf(p))].some(({ rings: [own] }) => p.some((q) => inside([own], q)) || own.some((q) => inside([p], q)) || inside([own], [x, z])));
    if (!ring) continue;
    const area = bound({ kind: "playground", rings: [ring] }, ring);
    others.add(boxOf(ring), area);
    plans.push(area);
  }
  return plans;
}

/**
 * The mapped car parks in the open as { form, ring }: "s" one that is told to lie on the ground,
 * "r" bays beside a street, and "o" one of which nothing else is told.
 */
export const carParksOf = ({ parking = [] }) =>
  parking.map(([form, ...steps]) => {
    let x = 0,
      z = 0;
    const ring = [];
    for (let i = 0; i < steps.length; i += 2) ring.push([(x += steps[i]) / GRID, (z += steps[i + 1]) / GRID]);
    return { form, ring };
  });

/** The gates of the car parks as { x, z, dx, dz, booth, clear }: dx, dz lead in, and nobody parks on `clear`. */
export const carParkGates = ({ gates = [] }) =>
  gates.map(([x, z, dx, dz, booth, ...steps]) => ({ x, z, dx, dz, booth: Boolean(booth), clear: carParksOf({ parking: [["o", ...steps]] })[0].ring }));

/** The gates whose car park, the closest of the mapped ones in `parks`, has bays. Nobody pays to enter one without any. */
export const gatesInUse = (gates, parks) =>
  gates.filter(({ x, z }) => {
    const q = [x, z],
      off = ([ring]) => (inside([ring], q) ? 0 : Math.min(...ring.map((a, i) => gap(q, q, a, ring[(i + 1) % ring.length])))),
      own = parks.filter(({ mapped }) => mapped).map((park) => ({ park, d: off(park.ground) })).sort((a, b) => a.d - b.d)[0]?.park;
    return !own || own.marks.length > 0;
  });

/**
 * The ordinary streets of `roads` that run inside of a car park are its aisles, without a pavement
 * of their own. Makes them service lanes, `metres` wide, and returns how many there were.
 */
export function tellAisles(roads, parks, metres) {
  const index = createIndex();
  for (const { ring } of parks) index.add(boxOf(ring), ring);
  const within = (q) => [...index.near(boxOf([q]))].some((ring) => inside([ring], q));
  let told = 0;
  for (const road of roads) {
    if (road.kind !== "minor" || road.bridge) continue;
    let all = 0,
      own = 0;
    for (let i = 1; i < road.p.length; i++) {
      const [a, b] = [road.p[i - 1], road.p[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        all += l;
        if (within([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) own += l;
      }
    }
    if (!all || own < WITHIN * all) continue;
    road.kind = "service";
    road.w = metres;
    told++;
  }
  return told;
}
