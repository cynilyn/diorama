// The brooks and rivers of an invented town: how wide they are, the bed that they lie in, and how
// far a bridge has to reach. Lengths are in metres.
import { along, areaOf, curve, inside, lengthOf, randomizerAt, toLine } from "./geometry.mjs";

/** The water by its kind: how wide it is, and how deep it lies below the ground beside it. */
export const WATER = {
  drain: { w: 3, deep: 0.8, bank: 4.5 },
  stream: { w: 6, deep: 1.6, bank: 6 },
  river: { w: 15, deep: 2.6, bank: 8 },
};
const EDGE = 0.8; // of the bed beside the water, as level as the water
const BANKS = 1; // of ground as high as before between the bank and the end of a bridge
const FACET = 3; // more of it, as the triangles of the terrain, almost 4 m wide, carry the slope of a bank on

/** A stream of a plan with its line, its width, the depth of its bed, how far from its line the level bed goes as `edge`, the bank as `reach`, and a bridge as `span`. */
export function streamOf({ kind, p, w = WATER[kind].w, deep = WATER[kind].deep }) {
  const reach = w / 2 + WATER[kind].bank;
  return { kind, p: curve(p), w, deep, edge: w / 2 + EDGE, reach, span: reach + FACET };
}
/**
 * Metres of a pond: how far its bank goes, how much of that beside the water is as level as this, how deep the water lies below
 * the lowest ground at its outline, usually and at most, and how much that ground may rise around it.
 */
export const POND = { bank: 9, edge: 1.2, below: 0.6, deep: 4, rise: 5 };
/**
 * A pond of a plan as { p, level, rise }: its outline without sharp corners, how high its water stands, and how much the
 * ground rises from the lowest place of that outline to the highest. `height(q)` is the ground before the pond. Of the `streams` of
 * the plan those that come here flow in or out, so the water stands no higher than their beds, `bed` metres.
 */
export function pondOf({ p, level }, height, streams = []) {
  let ring = p;
  // Each time every corner is cut off, so that long sides such as that of a dam stay straight.
  for (let n = 0; n < 3; n++) ring = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      by = Math.min(0.25, 14 / l);
    return [by, 1 - by].map((t) => a.map((v, k) => v + (b[k] - v) * t));
  });
  if (areaOf(ring) < 0) ring = ring.reverse();
  const around = [...ring, ring[0]],
    grounds = Array.from({ length: Math.ceil(lengthOf(around) / 4) }, (_, i) => height(along(around, i * 4))),
    low = Math.min(...grounds),
    // Counted from the shore, as a brook below a dam begins far under it.
    bed = Math.min(Infinity, ...streams.filter(({ p: line }) => crossesPond(curve(line), ring) || [line[0], line.at(-1)].some((q) => toLine(ring, q, true).d < POND.bank)).map(({ kind, deep = WATER[kind].deep }) => low - deep));
  return { p: ring, level: level ?? Math.max(0, low - POND.deep, Math.min(low - POND.below, bed)), told: level !== undefined, bed, low, rise: Math.max(...grounds) - low };
}
const ponds = new WeakMap();
/** Those of a complete() plan, which are asked for again and again. */
export function pondsOf(plan) {
  if (!plan.ponds?.length) return [];
  // By their ground, as complete() lets the woods rise.
  if (!ponds.has(plan.height)) ponds.set(plan.height, new Map());
  const own = ponds.get(plan.height);
  if (!own.has(plan.ponds)) own.set(plan.ponds, plan.ponds.map((pond) => pondOf(pond, plan.height, plan.streams)));
  return own.get(plan.ponds);
}
/** The height of the ground at a place in or beside a pond, if it is `h` without that. */
export function besidePond({ p, level }, q, h) {
  if (inside(p, q)) return level;
  const { d } = toLine(p, q, true);
  if (d >= POND.bank) return h;
  const t = Math.max(0, (d - POND.edge) / (POND.bank - POND.edge));
  return level + (h - level) * t * t * (3 - 2 * t);
}
/** Whether a line has any place, and not only a point, in the water of a pond with the outline `ring`. */
export const crossesPond = (line, ring) => Array.from({ length: Math.ceil(lengthOf(line)) }, (_, i) => along(line, i)).concat([line.at(-1)]).some((q) => inside(ring, q) && toLine(ring, q, true).d > 0.3);
/** As besideWater(), for the bank of a pond. */
export const alongPond = (line, { p }) => besideWater(line, { p: [...p, p[0]], reach: POND.bank + 2 });
/** How many metres the bed of a stream lies below the ground at a place. */
export function bedOf({ p, w, deep, reach }) {
  const from = w / 2 + EDGE,
    to = reach - BANKS;
  return (q) => {
    if (!deep) return 0;
    const t = Math.max(0, Math.min(1, (toLine(p, q).d - from) / (to - from)));
    return deep * (1 - t * t * (3 - 2 * t));
  };
}
/** The longest part of a line that lies on the slope of the bed of a stream: its `length`, and the `place` where it ends. */
export function besideWater(line, { p, reach }) {
  let length = 0,
    longest = { length: 0 };
  for (let s = 0; s <= lengthOf(line); s += 3) {
    const place = along(line, s);
    length = toLine(p, place).d < reach - 2 ? length + 3 : 0;
    if (length > longest.length) longest = { length, place };
  }
  return longest;
}
/** What the water of a river leaves of its bed on each side, as a share of its width: at most, and metres from one bank of sand to the next, and from a bridge to where it begins. */
const COURSE = 8.6; // metres to each side of its middle that are always water, as the engine paints a brook along that
const SAND = { most: 0.46, apart: 95, bridge: 14, ease: 16, least: 14 };
/**
 * The outline of the water of a river. It does not fill its bed everywhere, as one of the same width from end to end
 * looks like a canal: banks of sand lie now on one side of it and now on the other, but not below its `bridges`.
 */
export function shoresOf({ p, w }, bridges = []) {
  const long = lengthOf(p),
    n = Math.max(2, Math.round(long / 6)),
    line = Array.from({ length: n + 1 }, (_, i) => along(p, (long * i) / n)),
    rand = randomizerAt(Math.round(w), p[0]),
    banks = w < SAND.least ? [] : Array.from({ length: Math.ceil(long / SAND.apart) + 1 }, (_, i) => ({ at: (i + 0.3 + 0.4 * rand()) * SAND.apart, side: i % 2 ? 1 : -1, half: SAND.apart * (0.42 + 0.3 * rand()), share: SAND.most * (0.55 + 0.45 * rand()) }));
  const free = line.map((q) => {
    const t = Math.max(0, Math.min(1, (Math.min(Infinity, ...bridges.map((b) => Math.hypot(b[0] - q[0], b[1] - q[1]))) - w / 2 - SAND.bridge) / SAND.ease));
    return t * t * (3 - 2 * t);
  });
  /** Metres from the middle to the water's edge on a side, at the point `i` of the line. */
  const wide = (i, side) => {
    const s = (long * i) / n,
      dry = banks.reduce((most, bank) => (bank.side === side && Math.abs(s - bank.at) < bank.half ? Math.max(most, bank.share * Math.cos((Math.PI / 2) * ((s - bank.at) / bank.half)) ** 2) : most), 0);
    return Math.max(Math.min(w / 2, COURSE), w / 2 - w * dry * free[i]);
  };
  const beside = (side) => line.map((q, i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n, i + 1)]],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] - ((b[1] - a[1]) / l) * wide(i, side) * side, q[1] + ((b[0] - a[0]) / l) * wide(i, side) * side];
  });
  const ring = [...beside(-1), ...beside(1).reverse()];
  return areaOf(ring) > 0 ? ring : ring.reverse();
}

const LEVEE = { wide: 11, wave: 2.5, step: 6, least: 24 }; // metres of grass between a river and the fields beside it, how much of that comes and goes, and the shortest that is worth it
/**
 * The grass between a river and the fields beside it, as outlines. Nobody ploughs down to the water: the bank
 * is painted over what lies there, and the rows of a field would show through the sand.
 */
export function leveesOf({ p, w }, zoneAt) {
  const long = lengthOf(p),
    n = Math.max(2, Math.round(long / LEVEE.step)),
    rings = [];
  for (const side of [-1, 1]) {
    let run = [];
    const close = () => {
      if ((run.length - 1) * LEVEE.step >= LEVEE.least) rings.push([...run.map(([near]) => near), ...run.map(([, far]) => far).reverse()]);
      run = [];
    };
    for (let i = 0; i <= n; i++) {
      const [a, q, b] = [i - 1, i, i + 1].map((m) => along(p, (long * Math.max(0, Math.min(n, m))) / n)),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        at = (d) => [q[0] - ((b[1] - a[1]) / l) * d * side, q[1] + ((b[0] - a[0]) / l) * d * side];
      if (zoneAt(at(w / 2 + LEVEE.wide)) !== "farm") close();
      else run.push([at(w / 4), at(w / 2 + LEVEE.wide + LEVEE.wave * Math.sin((i * LEVEE.step) / 19 + side))]);
    }
    close();
  }
  return rings.map((ring) => (areaOf(ring) > 0 ? ring : ring.reverse()));
}
