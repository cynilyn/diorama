// The houses of an old European town: wall to wall along the streets around a block, with the gardens
// behind them. lots.mjs divides a block and puts a house on each part, with gaps all around it. Here
// one walks along the streets instead and sets house beside house, until a corner or another street.
import { ROAD_METRES } from "../engine/road-metres.js";
import { areaOf, gap, inside, toLine } from "./geometry.mjs";
import { pavedBeside } from "./taken.mjs";

const STEP = 0.25, // metres between two places to try
  LEAST = 4.6, // metres of the narrowest front
  TOUCH = -0.02, // metres that two houses may share. Below 0 they stay apart by as much, and nobody sees it
  BENT = 0.5; // metres that the pavement may stray from a straight front

/** Metres of a carriageway as it is drawn: without lanes a street has the width of its kind, whatever the plan tells. */
const widthOf = ({ kind, lanes, w }) => (lanes ? w : Math.max(w, ROAD_METRES[kind] ?? 0));

/** Whether two convex outlines share more than their walls. */
export function overlap(p, q, touch = TOUCH) {
  for (const ring of [p, q])
    for (let i = 0; i < ring.length; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % ring.length]],
        l = gap(a, b);
      if (!l) continue;
      const n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l],
        [s, t] = [p, q].map((o) => o.map((c) => (c[0] - a[0]) * n[0] + (c[1] - a[1]) * n[1]));
      if (Math.max(...s) < Math.min(...t) + touch || Math.max(...t) < Math.min(...s) + touch) return false;
    }
  return true;
}

/** Points along the inside of a ring, `STEP` metres apart, as { q, u, v }: where, the way along and the way in. */
function* walk(ring) {
  const way = areaOf(ring) > 0 ? 1 : -1;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % ring.length]],
      l = gap(a, b);
    if (l < 1e-6) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    for (let s = 0; s < l; s += STEP) yield { q: [a[0] + u[0] * s, a[1] + u[1] * s], u, v: [-u[1] * way, u[0] * way] };
  }
}

/**
 * The houses of a block as { p, wide, deep, road }, `p` beginning with the two corners at the street. `spec`
 * is { wide: [least, most], deep: [least, most], front, passage }: metres, and the chance of a gap after a
 * house. `free(road)` returns a function that tells whether a place may be built on.
 */
export function rowsOf(ring, spec, { roads, free, rand }) {
  const streets = roads.filter(({ kind, drive }) => kind !== "path" && !drive).map((road) => ({ road, free: free(road) })),
    built = [];
  let skip = 0;
  let wish = null;
  for (const { q, u } of walk(ring)) {
    if ((skip -= STEP) > 0) continue;
    // The street that this side of the block runs along.
    const near = streets.filter(({ road }) => toLine(road.p, q).d < 0.6)[0];
    if (!near) continue;
    const { road } = near,
      v0 = [-u[1], u[0]],
      v = inside(ring, [q[0] + v0[0] * 0.8, q[1] + v0[1] * 0.8]) ? v0 : v0.map((n) => -n),
      off = widthOf(road) / 2 + pavedBeside(road) + spec.front;
    wish ??= { wide: spec.wide[0] + (spec.wide[1] - spec.wide[0]) * rand(), deep: spec.deep[0] + (spec.deep[1] - spec.deep[0]) * rand() };
    const at = (s, t) => [q[0] + u[0] * s + v[0] * t, q[1] + u[1] * s + v[1] * t];
    /** How far the front may be moved to follow a bend, or null where the street turns away. */
    const fits = (wide, deep) => {
      const line = [0, wide / 2, wide].map((s) => toLine(road.p, at(s, off)).d - off);
      if (line.some((d) => Math.abs(d) > BENT)) return null;
      const shift = -Math.min(...line),
        // A front that follows a bend turns with it.
        p = [at(0, off + shift), at(wide, off + shift), at(wide, off + shift + deep), at(0, off + shift + deep)],
        [n, m] = [Math.ceil(wide), Math.ceil(deep)];
      // What is quick to tell comes first. At a corner the other street has its pavement as well.
      if (p.some((o) => streets.some(({ road: other }) => toLine(other.p, o).d < widthOf(other) / 2 + pavedBeside(other)))) return null;
      if (built.some((house) => overlap(house.p, p))) return null;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const o = at(0.05 + ((wide - 0.1) * i) / n, off + shift + 0.05 + ((deep - 0.1) * j) / m);
          if (!inside(ring, o) || !near.free(o)) return null;
        }
      return p;
    };
    // At the end of a row a narrower or shallower house takes what is left.
    let found = null;
    for (const deep of [wish.deep, spec.deep[0]]) {
      for (let wide = wish.wide; wide >= LEAST && !found; wide -= 0.4) {
        const p = fits(wide, deep);
        if (p) found = { p, wide, deep, road };
      }
      if (found) break;
    }
    if (!found) continue;
    built.push(found);
    wish = null;
    skip = found.wide + (rand() < spec.passage ? 2.6 : 0);
  }
  return built;
}
