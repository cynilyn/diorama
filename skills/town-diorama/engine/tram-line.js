import { indexPlaces } from "./box-index.js";
import { beside, lengthsOf, placeOn } from "./traffic-net.js";

// The tram of a town: two tracks in the middle of its streets, stops, posts and wires, and where each
// tram is at a second. The plan draws the line, see `trams` in docs/plan.md. Pure, in metres, but for
// heights, which stay in the units of the map.

const METRES = 150; // per unit
export const TRACK = 1.45, // metres from the middle of the line to that of a track
  GAUGE = 1.435,
  HALF = 1.08, // of the width of a tram
  MOTOR = 10.4, // metres of its first car
  TRAILER = 8.6, // and of the one behind it
  COUPLING = 0.7;
export const TRAM = MOTOR + COUPLING + TRAILER;
const CLEAR = TRACK + HALF + 0.25; // metres from the middle that a passing tram takes
const SPEED = 8,
  PULL = 0.9, // as it leaves, and as it brakes
  HALT = 10, // seconds at a stop
  HEADWAY = 78; // from one tram to the next
/** A platform beside each track: metres from the middle of the line to its edge, how long it is, and how wide where it is not beside a pavement. */
export const PLATFORM = { from: TRACK + HALF + 0.12, long: TRAM + 1.6, wide: 2.1, least: 1.2, high: 0.2 };
/** The shelter on a platform that is not beside a pavement, along it from its middle, and the sign. A lantern stands as far on the other side where there is none. */
export const SHELTER = { at: 3.6, half: 1.9, deep: 1.05, high: 2.35 },
  SIGN = -8.6;
const POST = { off: 0.4, thick: 0.13, every: 25, bend: 13, slide: 9 };
export const WIRE = { high: 5.5, post: 6.5 }; // metres above the rails, and up to the wire across at its ends
const WALL = 11, // metres from the middle in which the wire across may be tied to a house
  OVER = 1; // metres of wall that are left above that

/**
 * How a tram runs `length` metres and calls at `stops`, the metres that its head has run when it stands: pieces
 * { t, s, v, a } that begin at a second. It comes in and leaves at full speed.
 */
export function runOf(length, stops) {
  const parts = [],
    brake = SPEED ** 2 / (2 * PULL);
  let [t, s, v] = [0, 0, SPEED];
  const go = (metres, seconds, a) => {
    if (seconds <= 1e-9) return;
    parts.push({ t, s, v, a });
    t += seconds;
    s += metres;
    v += a * seconds;
  };
  for (const stop of [...stops, null]) {
    const far = (stop ?? length) - s,
      slow = v < SPEED,
      need = (slow ? brake : 0) + (stop === null ? 0 : brake);
    // Between two stops close to each other it does not get as fast.
    const top = far >= need ? SPEED : Math.sqrt((far * 2 * PULL) / ((slow ? 1 : 0) + (stop === null ? 0 : 1)));
    const way = top ** 2 / (2 * PULL);
    if (slow) go(way, top / PULL, PULL);
    const even = far - (slow ? way : 0) - (stop === null ? 0 : way);
    go(even, top ? even / top : 0, 0);
    if (stop === null) break;
    go(way, top / PULL, -PULL);
    [v, s] = [0, stop];
    go(0, HALT, 0);
  }
  return { parts, lasts: t, length };
}
/** The metres that the head has run `t` seconds after it came in. */
export function ranBy({ parts, length }, t) {
  let i = 0;
  while (i < parts.length - 1 && parts[i + 1].t <= t) i++;
  const { t: from, s, v, a } = parts[i],
    d = t - from;
  return Math.min(length, s + v * d + (a * d * d) / 2);
}

/** Lays the tracks of a line: one path for each direction, to the right of its middle, with the head's metres at each stop. */
function tracksOf(line, stops, level) {
  return [1, -1].map((way) => {
    const pts = beside(way > 0 ? line : line.toReversed(), TRACK).map(([x, z]) => [x, z, level(x, z)]),
      at = lengthsOf(pts),
      path = { pts, at, length: at.at(-1), way };
    path.middles = stops.map((q) => at[nearest(pts, q)]).sort((a, b) => a - b);
    path.run = runOf(path.length + TRAM, path.middles.map((s) => s + TRAM / 2));
    // The town opens with a tram at one of its stops, and the two directions do not come at the same time.
    const call = path.run.parts.filter(({ v, a }) => !v && !a)[way > 0 ? Math.floor((stops.length - 1) / 2) : 0];
    path.shift = call ? call.t + 3 : 0;
    path.trams = Math.ceil(path.run.lasts / HEADWAY);
    return path;
  });
}
const nearest = (pts, [x, z]) => pts.reduce((best, q, i) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(pts[best][0] - x, pts[best][1] - z) ? i : best), 0);
/** Where the heads of the trams of a track are at a second of its clock, in metres along it. As many as `trams`, null for those out of town. */
export function headsAt({ run, shift, trams }, clock) {
  const now = clock + shift,
    first = Math.floor(now / HEADWAY);
  return Array.from({ length: trams }, (_, i) => {
    // Each keeps its number while it is in the town.
    const n = first - (((first - i) % trams) + trams) % trams,
      t = now - n * HEADWAY;
    return t < run.lasts ? ranBy(run, t) : null;
  });
}

/** A line of the plan, { p } in units, with a point every metre or so, in metres. */
export function dense(p) {
  const pts = p.map(([x, z]) => [x * METRES, z * METRES]),
    path = { pts, at: lengthsOf(pts) };
  path.length = path.at.at(-1);
  const count = Math.max(1, Math.round(path.length));
  return Array.from({ length: count + 1 }, (_, i) => placeOn(path, (i * path.length) / count, []).slice(0, 2));
}
/**
 * The trams of a map. `lines` are { p, stops } in units, `level(x, z)` tells the height of the street or deck at a
 * place in metres, `wall(x, z)` how many metres a house there rises above it, or 0, `road(x, z)` the street
 * { w, middle } of the line there with the closest point of its middle, `road(x, z, [u, v])` as { other } whether one
 * passes there that is not the one of the line at u, v, and `free(x, z, metres)` whether a post may stand there.
 */
export function planTram(lines, { level, wall, road, free }) {
  const all = lines.map(({ p, stops }) => {
    const line = dense(p),
      count = line.length - 1,
      calls = stops.map(([x, z]) => nearest(line, [x * METRES, z * METRES])).sort((a, b) => a - b),
      tracks = tracksOf(line, calls.map((i) => line[i]), level);
    const frame = (i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(count, i + 1)]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { x: line[i][0], z: line[i][1], ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l };
    };
    const off = ({ x, z, ux, uz }, t) => [x - uz * t, z + ux * t];
    /** Metres from the line to the kerb on one side, or null where it has no street. The line may be off the middle. */
    const kerb = ({ x, z, ux, uz }, side) => {
      const on = road(x, z);
      return on && on.w / 2 + (on.middle ? side * ((on.middle[1] - z) * ux - (on.middle[0] - x) * uz) : 0);
    };
    // A platform on each side of a stop, as pieces from one point of the line to the next.
    const platforms = calls.flatMap((c) => [1, -1].map((side) => {
      const half = Math.round(PLATFORM.long / 2),
        list = Array.from({ length: 2 * half + 1 }, (_, k) => frame(Math.max(0, Math.min(count, c - half + k)))),
        // In a street it fills the room up to the kerb, and people wait on the pavement as well.
        w = kerb(frame(c), side),
        wide = w === null ? PLATFORM.wide : w - PLATFORM.from;
      if (wide < PLATFORM.least) return null;
      return { side, open: w === null, wide, middle: frame(c), inner: list.map((f) => off(f, side * PLATFORM.from)), outer: list.map((f) => off(f, side * (PLATFORM.from + wide))) };
    }).filter(Boolean));
    /** What holds the wire on one side at a point: a house, or else a post. */
    const hold = (f, side) => {
      for (let t = 5; t <= WALL; t += 0.25) {
        const [x, z] = off(f, side * t),
          high = wall(x, z);
        if (!high) continue;
        return high - OVER >= WIRE.high + 0.4 ? { x, z, high: Math.min(high - OVER, WIRE.post + 0.4) } : null;
      }
      return null;
    };
    const post = (f, side) => {
      const w = kerb(f, side),
        stands = platforms.some((o) => o.side === side && o.open && Math.hypot(o.middle.x - f.x, o.middle.z - f.z) < PLATFORM.long / 2 + 2),
        t = w === null ? (stands ? PLATFORM.from + PLATFORM.wide : CLEAR) + POST.off : w + POST.off,
        [x, z] = off(f, side * t);
      return free(x, z, POST.thick + 0.25) && !road(x, z, [f.x, f.z])?.other ? { x, z, high: WIRE.post, post: true } : null;
    };
    const spans = [];
    for (let s = 6; s < count - 4; ) {
      // The closest place to the ideal one where both sides hold.
      let found = null;
      for (let d = 0; !found && d <= POST.slide; d++) for (const i of d ? [s + d, s - d] : [s]) {
        if (found || i < 4 || i > count - 4 || (spans.length && i < spans.at(-1).i + 6)) continue;
        const f = frame(i),
          ends = [-1, 1].map((side) => hold(f, side) ?? post(f, side));
        if (ends.every(Boolean)) found = { ...f, i, ends };
      }
      if (found) spans.push(found);
      const from = found?.i ?? s,
        [a, b] = [frame(Math.min(count, from)), frame(Math.min(count, from + POST.bend))],
        bent = a.ux * b.ux + a.uz * b.uz < Math.cos(0.12);
      s = Math.max(s + 4, from + (bent ? POST.bend : POST.every));
    }
    return { line, tracks, platforms, spans, length: count };
  });
  const posts = all.flatMap(({ spans }) => spans.flatMap(({ ends }) => ends.filter((o) => o.post))),
    around = indexPlaces(all.flatMap(({ line, platforms }) => line.map(([x, z]) =>
      [x, z, platforms.reduce((most, o) => Math.max(most, Math.hypot(o.middle.x - x, o.middle.z - z) < PLATFORM.long / 2 + 1 ? PLATFORM.from + o.wide : 0), 0)])), 8, (o) => o);
  /** Whether a place is within some metres of where trams pass, or closer than `beside` to a platform. */
  const inWay = (x, z, metres, beside = metres) => {
    const list = around(x, z);
    for (let k = 0; k < list.length; k++) {
      const o = list[k],
        wide = o[2],
        reach = Math.max(CLEAR + metres, wide ? wide + beside : 0),
        dx = o[0] - x,
        dz = o[1] - z;
      // Half of the town asks, and most of it is further away than this along one axis.
      if (Math.abs(dx) < reach && Math.abs(dz) < reach && Math.hypot(dx, dz) < reach) return true;
    }
    return false;
  };
  return {
    lines: all, posts, inWay, thick: POST.thick,
    /** Where the stops shine by night, as [x, z] in units. */
    lamps: all.flatMap(({ platforms }) => platforms.map(({ side, open, wide, middle: { x, z, ux, uz } }) => {
      const s = open ? SHELTER.at : -SIGN,
        t = side * (PLATFORM.from + wide - 0.3);
      return [(x + ux * s - uz * t) / METRES, (z + uz * s + ux * t) / METRES];
    })),
    /** Whether anything of the tram is within some metres of a place in units, `beside` those of a platform. */
    covers(x, z, metres, beside = Math.min(metres, 0.3)) {
      const [u, v] = [x * METRES, z * METRES];
      // The lamps of a street stand right behind the platform at its kerb.
      const reach = metres + POST.thick;
      return inWay(u, v, metres, beside) || posts.some((o) => Math.abs(o.x - u) < reach && Math.abs(o.z - v) < reach && Math.hypot(o.x - u, o.z - v) < reach);
    },
  };
}
/** Metres of a road from which on a line runs along it. One that crosses at a sharp angle is near for less. */
const SHARED = 24;
/** Whether a road of the map carries a line, "along", or is crossed by it, "over", or neither, null. No other traffic drives there. `lines` are those of dense(). */
export function meetsTram(road, lines) {
  const pts = dense(road.p).filter((_, i) => i % 2 === 0),
    on = pts.map(([x, z]) => lines.some((line) => line.some(([a, b]) => Math.hypot(a - x, b - z) < 1.6)));
  // A long street may carry it for a part of its way.
  let [run, most] = [0, 0];
  for (const near of on) most = Math.max(most, (run = near ? run + 1 : 0));
  return most > Math.min(pts.length / 2, SHARED / 2) ? "along" : most ? "over" : null;
}
