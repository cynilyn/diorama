// Keeps the ways of a town together, as planners do: a street beside each railway that the lanes of the
// quarter lead to, a footpath from the end of a blind lane to the next street, and paths that begin at a pavement.
import { along, areaOf, between, boxAround, gap, inside, lengthOf, meet, toLine } from "./geometry.mjs";
import { SAME } from "./streets.mjs";

const LEAST = 34, // metres of a railway beside a block that are worth a street
  RAMP = 9, // metres that a corner keeps from the mouth of an underpass
  FAR = 45, // metres that a footpath leads on from a lane
  REACH = 12, // metres from the kerb within which a path means to begin at a street
  GARDENS = 10, // metres more to a railway where vegetables grow between
  WALK = 1; // metres before the kerb where it ends, on the pavement

/** Where the line from `a` in the direction `u` first meets one of `lines` within `far` metres, as { at, d, line }. */
function ahead(a, u, lines, far) {
  const b = [a[0] + u[0] * far, a[1] + u[1] * far];
  let best = null;
  for (const line of lines)
    for (let i = 1; i < line.p.length; i++) {
      const hit = meet(a, b, line.p[i - 1], line.p[i]);
      if (hit && hit[0] * far > SAME && (!best || hit[0] * far < best.d)) best = { d: hit[0] * far, at: [a[0] + u[0] * hit[0] * far, a[1] + u[1] * hit[0] * far], line, i: i - 1 };
    }
  return best;
}
const heading = (a, b) => [(b[0] - a[0]) / gap(a, b), (b[1] - a[1]) / gap(a, b)];

/**
 * A street along the side of a block that lies at a `wall` { p, stop }, `stop` metres from its middle. Lanes would
 * end one by one there. Answers with the `lane`, the `rest` of the ring behind it and the outlines `strips` of the ground
 * between the lane and the wall, some 40 m long each, or null where there is no room:
 * an end of it at least has to meet one of `streets`, it keeps clear of the outlines `keeps`, and must not be `unfit`.
 * It leaves room for vegetables if the rest is still `gardens` metres deep. What is left behind it is `least` metres deep for the most part, and it does not come out at one of the `tunnels`.
 */
export function frontage(ring, wall, options) {
  const off = wall.kind === "stream" ? 4 : 0; // so that it comes out clear of the end of a bridge
  for (const more of options.gardens ? [GARDENS, 0, 4, 8, 12] : [0, 4, 8, 12]) {
    const found = beside(ring, { ...wall, stop: wall.stop + off + more }, more === GARDENS ? { ...options, least: options.gardens } : options);
    if (found) return found;
  }
  return null;
}
function beside(ring, { p: wall, stop }, { streets, tunnels = [], least = 0, keeps = [], unfit = () => false }) {
  const n = ring.length,
    by = ring.map((q) => toLine(wall, q).d < 0.5);
  // The longest run of points on the wall.
  let run = null;
  for (let i = 0; i < n; i++) {
    if (!by[i] || by[(i + n - 1) % n]) continue;
    const p = [];
    for (let k = 0; k < n && by[(i + k) % n]; k++) p.push(ring[(i + k) % n]);
    if (p.length > 1 && (!run || lengthOf(p) > lengthOf(run.p))) run = { i, p };
  }
  if (!run || lengthOf(run.p) < LEAST) return null;
  const { p } = run,
    others = Array.from({ length: n - p.length }, (_, k) => ring[(run.i + p.length + k) % n]),
    // The other sides of the block, from the end of the run around to its beginning.
    around = { p: [p.at(-1), ...others, p[0]] },
    long = lengthOf(p),
    way = areaOf(ring) > 0 ? 1 : -1;
  const row = [],
    foot = [];
  for (let s = 6; s < long - 5; s += 12) {
    const [a, b] = [along(p, s - 3), along(p, s + 3)],
      u = heading(a, b),
      q = along(p, s),
      o = [[-u[1], u[0]], [u[1], -u[0]]].map(([x, z]) => [q[0] + x * stop, q[1] + z * stop]).find((q) => inside(ring, q));
    if (!o || toLine(around.p, o).d <= 5) continue;
    row.push(o);
    foot.push(q);
  }
  if (row.length < 2) return null;
  const from = ahead(row[0], heading(row[1], row[0]), [around], FAR),
    to = ahead(row.at(-1), heading(row.at(-2), row.at(-1)), [around], FAR);
  if (!from || !to || to.i >= from.i) return null;
  const lane = [from.at, ...row, to.at],
    rest = [...lane, ...around.p.slice(to.i + 1, from.i + 1)];
  if ([from.at, to.at].some((q) => tunnels.some((line) => toLine(line, q).d < RAMP))) return null;
  if (![from.at, to.at].some((q) => streets.some((street) => toLine(street.p, q).d < SAME))) return null;
  const deep = row.filter((o, i) => (ahead(o, heading(foot[i], o), [around], 2 * least + 1)?.d ?? Infinity) >= least).length;
  if (Math.sign(areaOf(rest)) !== way || deep < 0.7 * row.length || boxAround(rest).short < least || unfit(lane) || keeps.some((keep) => between(lane, keep) < 4.5)) return null;
  const strips = [];
  for (let i = 0; i < row.length - 1; i += 3) strips.push([...row.slice(i, i + 4), ...foot.slice(i, i + 4).reverse()]);
  return { lane, rest, strips };
}

/** Cuts the ends of a `lane` that meet none of `streets`, or lie at one of `walls`, back to the last street that it meets, or answers with null if nothing is left. */
export function trimmed(lane, streets, walls = []) {
  let p = lane;
  for (let k = 0; k < 2 && p; k++) {
    const on = (q) => !walls.some((wall) => toLine(wall, q).d < 0.5) && streets.some((street) => street.p !== lane && toLine(street.p, q).d < 0.1);
    if (!on(p.at(-1))) {
      // Where others end on it or cross it.
      const marks = streets.filter((street) => street.p !== lane).flatMap(({ p: o }) => [o[0], o.at(-1)]).filter(on).map((q) => ({ q, ...toLine(p, q) })).filter(({ d }) => d < 0.1).map(({ at }) => lengthOf(upTo(p, at)));
      const s = Math.max(0, ...marks);
      p = s < LEAST / 2 ? null : [...p.filter((q) => lengthOf(upTo(p, q)) < s - 0.1), along(p, s)];
    }
    p?.reverse();
  }
  return p;
}
/** A line as far as its place `q`. */
function upTo(p, q) {
  const i = p.findIndex((b, i) => i && toLine([p[i - 1], b], q).d < 0.1);
  return i < 0 ? p : [...p.slice(0, i), q];
}

/** Footpaths that lead the blind ends of `lanes` straight on to the next of `roads`, unless one of `walls` is at the end or before it, something stands there or `unfit` tells so. */
export function alleys(lanes, roads, { keeps = [], walls = [], unfit = () => false }) {
  const found = [];
  for (const { p } of lanes)
    for (const line of [p, [...p].reverse()]) {
      const end = line.at(-1);
      if (roads.some((road) => road.p !== p && toLine(road.p, end).d < 0.3) || walls.some((wall) => toLine(wall.p, end).d < 1)) continue;
      const next = ahead(end, heading(line.at(-2), end), [...roads, ...found].filter((road) => road.p !== p), FAR);
      if (!next) continue;
      const path = [end, next.at];
      if (walls.some((wall) => ahead(end, heading(end, next.at), [wall], next.d)) || keeps.some((keep) => between(path, keep) < 2) || unfit(path)) continue;
      found.push({ kind: "path", w: 2, p: path });
    }
  return found;
}

/**
 * Leads the ends of `paths` that stop short of a street or of another path on to it, but not back to one that it has
 * just crossed, nor through what is `wet(q)`, one of the outlines `keeps` or over one of the lines `walls`.
 */
export function joinPaths(paths, streets, { wet = () => false, keeps = [], walls = [] } = {}) {
  const lines = paths.map((p) => [...p]);
  for (const [n, p] of lines.entries())
    for (const last of [false, true]) {
      const end = last ? p.at(-1) : p[0],
        before = last ? p.at(-2) : p[1],
        crosses = (line) => line.some((q, i) => i && meet(before, end, line[i - 1], q));
      let best = null;
      for (const { p: line, w = 0 } of [...streets, ...lines.filter((_, i) => i !== n).map((p) => ({ p }))]) {
        const near = toLine(line, end),
          d = near.d - w / 2;
        const back = (near.at[0] - end[0]) * (end[0] - before[0]) + (near.at[1] - end[1]) * (end[1] - before[1]) < 0;
        if (d < REACH && !(back && crosses(line)) && (!best || d < best.d)) best = { d, at: near.at, w, all: near.d };
      }
      // On a street it ends on the pavement, and on another path in its middle.
      const short = best && (best.w ? best.d - WALK : best.d);
      if (!best || short < 0.3) continue;
      const k = short / best.all,
        q = [end[0] + (best.at[0] - end[0]) * k, end[1] + (best.at[1] - end[1]) * k];
      const on = [0.25, 0.5, 0.75, 1].map((t) => [end[0] + (q[0] - end[0]) * t, end[1] + (q[1] - end[1]) * t]);
      if (on.some(wet) || keeps.some((keep) => !inside(keep, end) && on.some((o) => inside(keep, o))) || walls.some((wall) => wall.some((o, i) => i && meet(end, q, wall[i - 1], o)))) continue;
      if (last) p.push(q);
      else p.unshift(q);
    }
  return lines;
}
