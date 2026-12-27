// Greens on the ground that nobody uses. Whoever writes a plan easily leaves far more ground around a
// hall than it takes, or a quarter where no house finds room. Between houses such ground is paved, and
// looks like a forgotten yard with a few planters. It becomes a park instead.
import { areaOf, boxOf, inside, ringOf, toLine } from "./geometry.mjs";

const STEP = 2.5; // metres from one place that is tried to the next
/** `idle` are the metres to all that is built or drawn from which on ground counts as unused, and `walk` those that stay paved around the houses and beside the pavements. */
const PARK = { idle: 9, walk: 3, core: 75, green: 450 }, // `core` and `green` are the least square metres of the unused ground, and of its green. A smaller one would be taken for a pocket park
  MARGIN = { idle: 4, walk: 1.5, core: 20, green: 60, reach: 26 }; // the same for the lawn around a driving range, and how far from its nets it goes
const CLOSE = 2; // metres that are left at least where the smooth outline of a green cuts a corner

/** The outlines of all patches of `cells` ("i j"), clockwise in whole steps, and those of the holes in them the other way round. */
function outlinesOf(cells) {
  const next = new Map(),
    add = (a, b) => next.set(a.join(" "), [...(next.get(a.join(" ")) ?? []), b]);
  for (const key of cells) {
    const [i, j] = key.split(" ").map(Number);
    if (!cells.has(`${i} ${j - 1}`)) add([i, j], [i + 1, j]);
    if (!cells.has(`${i + 1} ${j}`)) add([i + 1, j], [i + 1, j + 1]);
    if (!cells.has(`${i} ${j + 1}`)) add([i + 1, j + 1], [i, j + 1]);
    if (!cells.has(`${i - 1} ${j}`)) add([i, j + 1], [i, j]);
  }
  const rings = [];
  while (next.size) {
    const ring = [[...next.keys()][0].split(" ").map(Number)];
    for (let way = null; ;) {
      const at = ring.at(-1),
        ways = next.get(at.join(" "));
      if (!ways) break; // back where it began
      // Where two patches touch at a corner it keeps to its own.
      const to = ways.length > 1 && way ? ways.find(([i, j]) => i - at[0] === -way[1] && j - at[1] === way[0]) ?? ways[0] : ways[0];
      if (ways.length > 1) next.set(at.join(" "), ways.filter((o) => o !== to));
      else next.delete(at.join(" "));
      way = [to[0] - at[0], to[1] - at[1]];
      ring.push(to);
    }
    rings.push(ring.slice(0, -1));
  }
  return rings;
}

/** A line without the corners that lie within `off` of the straight way. */
function simple(line, off) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line.at(-1)],
    far = line.slice(1, -1).map((q, i) => ({ i: i + 1, d: toLine([a, b], q).d })).sort((m, n) => n.d - m.d)[0];
  return far.d <= off ? [a, b] : [...simple(line.slice(0, far.i + 1), off).slice(0, -1), ...simple(line.slice(far.i), off)];
}
/** A stepped outline as a smooth one. */
function smooth(ring) {
  const far = ring.reduce((best, q, i) => (Math.hypot(q[0] - ring[0][0], q[1] - ring[0][1]) > Math.hypot(ring[best][0] - ring[0][0], ring[best][1] - ring[0][1]) ? i : best), 0),
    plain = [...simple(ring.slice(0, far + 1), STEP * 0.8).slice(0, -1), ...simple([...ring.slice(far), ring[0]], STEP * 0.8).slice(0, -1)];
  return plain.flatMap((a, i) => {
    const b = plain[(i + 1) % plain.length];
    return [0.22, 0.78].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  });
}

const held = (q, by) => q.map((n) => Math.max(-by, Math.min(by, n)));
/** An outline without what lies beyond the edge of the town, and without the points in between that would only run along that. */
function cutAt(ring, half) {
  const p = ringOf(ring.map((q) => held(q, half)));
  return p.filter((q, i) => {
    const [a, b] = [p.at(i - 1), p[(i + 1) % p.length]];
    return ![0, 1].some((k) => Math.abs(q[k]) === half && a[k] === q[k] && b[k] === q[k]);
  });
}

/**
 * The greens of some quarters, as { ring, holes }, with a hole around a house in the midst of one. `quarters` are { ring }, `solid` the outlines of all that is
 * built or drawn there, and `lines` the streets, waters and railways as { p, reach }. With `ranges` it is the ground around these outlines only,
 * down to narrow strips: nobody walks between the nets of a driving range and the next wall, so that paving there has no use.
 */
export function idleGround(quarters, { solid, lines, half, ranges = null }) {
  const { idle: IDLE, walk: WALK, reach: most, ...LEAST } = ranges ? MARGIN : PARK;
  const boxed = solid.map((p) => ({ p, box: boxOf(p) }));
  return quarters.flatMap(({ ring }) => {
    const box = boxOf(ring),
      own = boxed.filter(({ box: [x0, x1, z0, z1] }) => x0 < box[1] + IDLE && x1 > box[0] - IDLE && z0 < box[3] + IDLE && z1 > box[2] - IDLE),
      near = lines.filter(({ p, reach }) => ring.some((q) => toLine(p, q).d < reach + IDLE + 30) || p.some((q) => inside(ring, q))),
      [ni, nj] = [box[1] - box[0], box[3] - box[2]].map((l) => Math.ceil(l / STEP)),
      at = (i, j) => [box[0] + (i + 0.5) * STEP, box[2] + (j + 0.5) * STEP],
      // The ground goes on beyond the edge of the town, which cuts through a green.
      within = (q) => inside(ring, held(q, half - 0.1)),
      over = Math.ceil(IDLE / STEP),
      core = [];
    for (let i = -over; i < ni + over; i++)
      for (let j = -over; j < nj + over; j++) {
        const q = at(i, j),
          [x, z] = q;
        if (!within(q) || (ranges && !ranges.some((p) => toLine(p, q, true).d < most))) continue;
        if (own.some(({ p, box: [x0, x1, z0, z1] }) => x > x0 - IDLE && x < x1 + IDLE && z > z0 - IDLE && z < z1 + IDLE && (inside(p, q) || toLine(p, q, true).d < IDLE))) continue;
        if (near.some(({ p, reach }) => toLine(p, q).d < reach + IDLE)) continue;
        core.push([i, j]);
      }
    // All that lies around it, up to the walk along the houses.
    const reach = (IDLE - WALK) / STEP,
      cells = new Set();
    for (const [i, j] of core)
      for (let u = -Math.floor(reach); u <= reach; u++)
        for (let v = -Math.floor(reach); v <= reach; v++) if (Math.hypot(u, v) <= reach && within(at(i + u, j + v))) cells.add(`${i + u} ${j + v}`);
    /** A point that came too close to a house, moved back from it. */
    const back = (q) => {
      const { d, at: wall } = own.map(({ p }) => toLine(p, q, true)).sort((a, b) => a.d - b.d)[0] ?? { d: Infinity };
      return d < CLOSE && d > 0.05 ? q.map((n, k) => wall[k] + ((n - wall[k]) * CLOSE) / d) : q;
    };
    /** The same for the corners of houses that stand close to a side of it. */
    const around = (p) => p.flatMap((a, i) => {
      const side = [a, p[(i + 1) % p.length]],
        near = own.flatMap(({ p: wall }) => wall.map((q) => ({ q, ...toLine(side, q) }))).filter(({ d, t }) => d < CLOSE && d > 0.05 && t > 0.01 && t < 0.99).sort((m, n) => m.d - n.d)[0];
      return near ? [a, near.q.map((n, k) => n + ((near.at[k] - n) * CLOSE) / near.d)] : [a];
    });
    const outlines = outlinesOf(cells).map((line) => smooth(line.map(([i, j]) => [box[0] + i * STEP, box[2] + j * STEP])).map(back)).map(around),
      holes = outlines.filter((p) => areaOf(p) < 0);
    return outlines.filter((p) => areaOf(p) > 0).map((p) => ({ ring: cutAt(p, half), holes: holes.filter((hole) => inside(p, hole[0])) }))
      .filter(({ ring: p }) => p.length > 2 && areaOf(p) >= LEAST.green && core.filter(([i, j]) => inside(p, at(i, j))).length * STEP ** 2 >= LEAST.core);
  });
}
