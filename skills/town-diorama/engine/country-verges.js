// Where a street of an old European town has left the houses behind, grass grows beside it in place of a pavement.
// Each side is told by itself: before a row of houses there is one, and at the fields across from them there is none.
import { pavementOf } from "./road-metres.js";

const STEP = 4, // metres between two looks at what lies beside a road
  OUT = 12, // from the back of the pavement to where one looks
  AROUND = 14, // and how far from there a house still counts
  LEAST = 24, // metres of a verge, at least: a gap between two houses is no country
  STOP = 16, // kept paved around a stop,
  WAY = 9; // a painted crossing and the end of a bridge
/** Ground on which nobody lives. What a map tells nothing of is open as well. */
const OPEN = new Set(["farmland", "grass", "wood", "sand", "water"]);

/**
 * The verges of a road `p` in units as { 1: [[from, to], …], [-1]: … }, in metres from its start to its right and to
 * its left, or null. `settled(x, z)` tells whether a place belongs to the town, and `paved` are [x, z, metres] kept free of them.
 */
export function vergesOf({ p, w, kind }, { unit, settled, paved }) {
  const pavement = pavementOf({ kind }),
    marks = { 1: [], [-1]: [] },
    long = p.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - p[i][0], z - p[i][1]) * unit, 0),
    count = Math.max(1, Math.round(long / STEP)),
    step = long / count;
  let i = 1,
    before = 0; // metres to the start of the part i
  for (let k = 0; k < count; k++) {
    const s = (k + 0.5) * step;
    let l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * unit;
    while (s > before + l && i < p.length - 1) {
      before += l;
      i++;
      l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * unit;
    }
    const [a, b] = [p[i - 1], p[i]],
      [ux, uz] = l ? [((b[0] - a[0]) * unit) / l, ((b[1] - a[1]) * unit) / l] : [1, 0],
      [x, z] = [a[0] + (ux * (s - before)) / unit, a[1] + (uz * (s - before)) / unit],
      held = paved.some(([u, v, r]) => Math.hypot(u - x, v - z) * unit < r + w / 2);
    for (const side of [1, -1]) {
      const off = (side * (w / 2 + pavement + OUT)) / unit;
      marks[side].push(!held && !settled(x - uz * off, z + ux * off));
    }
  }
  const verges = {};
  for (const side of [1, -1]) {
    const runs = [];
    marks[side].forEach((open, k) => {
      if (!open) return;
      if (runs.at(-1)?.[1] === k) runs.at(-1)[1]++;
      else runs.push([k, k + 1]);
    });
    // One that a side street cuts short may go on beyond it.
    verges[side] = runs.filter(([from, to]) => (to - from) * step >= (from === 0 || to === count ? LEAST / 2 : LEAST)).map((run) => run.map((k) => k * step));
  }
  return verges[1].length + verges[-1].length ? verges : null;
}

/** Gives the streets of a map their `verges`. `near(box)` and `houses(box)` are the areas and the buildings around a box in units, `inside(rings, q)` tells of a place in one. */
export function planVerges(roads, { unit, near, houses, inside, crossings, stops, leave = () => false }) {
  const paved = [...crossings.map(([x, z]) => [x, z, WAY]), ...stops.map(([x, z]) => [x, z, STOP])],
    r = AROUND / unit;
  const settled = (x, z) =>
    // The boxes of a map are wider than what is in them.
    houses([x - r, x + r, z - r, z + r]).some(({ p }) => p.some(([u, v]) => Math.abs(u - x) < r && Math.abs(v - z) < r)) ||
    near([x, x, z, z]).some(({ kind, rings }) => !OPEN.has(kind) && inside(rings, [x, z]));
  for (const road of roads) {
    if (!pavementOf(road) || road.bridge || road.sunk || leave(road)) continue;
    const verges = vergesOf(road, { unit, settled, paved: [...paved, ...(road.on ?? []).map(([x, z]) => [x, z, WAY])] });
    if (!verges) continue;
    road.verges = verges;
    // Around the end of a lane that leads nowhere there is grass as well.
    const long = road.p.slice(1).reduce((sum, q, i) => sum + apart(q, road.p[i]), 0) * unit;
    road.blind = [[road.p[0], 0], [road.p.at(-1), long]].filter(([q, s]) =>
      [1, -1].every((side) => toVerge(road, side, s) < 0.1) && !roads.some((o) => o !== road && meets(o.p, q, 3 / unit))).map(([q]) => q);
  }
}

const apart = ([x, z], [u, v]) => Math.hypot(u - x, v - z);
/** Whether a line comes within r of a place. */
const meets = (p, [x, z], r) => p.slice(1).some(([u, v], i) => {
  const [a, b] = p[i],
    [dx, dz] = [u - a, v - b],
    t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
  return apart([x, z], [a + t * dx, b + t * dz]) < r;
});

/** Whether a road has grass and no pavement `s` metres from its start, at its `side`: 1 on the right, -1 on the left. */
export const onVerge = ({ verges } = {}, side, s) => Boolean(verges?.[side].some(([from, to]) => s >= from && s <= to));

/** Metres along a road from a place on its pavement to the next verge at that side, or Infinity. */
export function toVerge({ verges } = {}, side, s) {
  let least = Infinity;
  for (const [from, to] of verges?.[side] ?? []) least = Math.min(least, Math.max(from - s, s - to, 0));
  return least;
}

/** Paint them over the pavements of the map, before its carriageways. `ctx` is scaled to units, and `line(p, metres, round)` draws one. */
export function paintVerges({ p, w, kind, verges, blind = [] }, unit, line) {
  const wide = pavementOf({ kind });
  // A line without any length would leave no dot.
  for (const [x, z] of blind) line([[x, z], [x + 0.01 / unit, z]], w + 2 * wide + 1, true);
  for (const side of [1, -1]) for (const [from, to] of verges[side]) {
    const off = (side * (w / 2 + wide / 2)) / unit,
      points = [];
    let at = 0;
    for (let i = 1; i < p.length; i++) {
      const [[x0, z0], [x1, z1]] = [p[i - 1], p[i]],
        l = Math.hypot(x1 - x0, z1 - z0) * unit;
      if (!l) continue;
      const [a, b] = [Math.max(from - at, 0), Math.min(to - at, l)],
        [ux, uz] = [((x1 - x0) * unit) / l, ((z1 - z0) * unit) / l];
      if (a < b) for (const s of [a, b]) points.push([x0 + (ux * s) / unit - uz * off, z0 + (uz * s) / unit + ux * off]);
      at += l;
    }
    if (points.length > 1) line(points, wide + 1);
  }
}
