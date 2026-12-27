// Divides a block that zoneAt() gives to two zones although no street runs between them, as plans do
// most often of all. The line follows the border of the zones. Only what is too mixed for that is sent back.
import { along, areaOf, between, cut, gap, inside, lengthOf, meet, toLine } from "./geometry.mjs";

const MIXED = { share: 0.2, area: 1000, least: 500, thin: 9, gain: 0.45, deep: 6 }, // what is worth a line, square metres of a part, the metres that it is deep at least, how much of the ground of the lesser zones has to come right by it, and how often a block is divided
  STEP = 9, // metres from one point of the border to the next
  EDGE = 4, // metres that it stays off the sides of the block, but for its ends
  STRAY = 16, // metres that the border may run beside the straight line
  WANDER = [[74, 4.5], [41, 2]]; // the bends of the foot of a wood, which a plan tells as a straight line: metres from one to the next, and to each side of their middle
const LANE = { least: 30, clear: 4.2, on: 0.05, step: 3, look: 9 }; // metres of a border that is worth a lane, from its middle to a place that is kept free, between two points that are one, from one look at it to the next, and of the piece that is looked at

/** How mixed some places are, 0 if all of them have one zone, by the number of them in each. */
const mixture = (counts, all) => (all ? all - counts.reduce((sum, n) => sum + n * n, 0) / all : 0);

/**
 * The straight line that tells the zones apart best, as { at, u, zone } with the zone that it bounds. A zone in the
 * middle of a block needs two of them, and the first one has it still mixed with the ground on its other side.
 */
function lineBetween(zones) {
  const all = zones.reduce((sum, [, list]) => sum + list.length, 0);
  let best = null;
  for (let degrees = 0; degrees < 180; degrees += 7.5) {
    const a = (degrees * Math.PI) / 180,
      u = [Math.cos(a), Math.sin(a)],
      list = zones.flatMap(([, places], k) => places.map(([x, z]) => ({ d: z * u[0] - x * u[1], k }))).sort((m, n) => m.d - n.d),
      before = zones.map(() => 0);
    list.forEach(({ d, k }, i) => {
      before[k]++;
      const next = list[i + 1];
      if (!next || next.d - d < 0.01) return;
      const after = zones.map(([, places], n) => places.length - before[n]),
        mixed = mixture(before, i + 1) + mixture(after, all - i - 1);
      if (best && mixed >= best.mixed - 1e-9) return;
      const apart = zones.map(([zone], n) => ({ zone, by: Math.abs(before[n] / (i + 1) - after[n] / (all - i - 1)) })).sort((m, n) => n.by - m.by)[0],
        off = (d + next.d) / 2;
      best = { mixed, u, at: [-u[1] * off, u[0] * off], zone: apart.zone };
    });
  }
  return best;
}
/** Whether an outline crosses itself. */
const tangled = (p) => p.some((a, i) => p.some((c, k) => k > i + 1 && (i || k < p.length - 1) && meet(a, p[i + 1], c, p[(k + 1) % p.length])));
const countOf = (zones) => zones.reduce((sum, [, list]) => sum + list.length, 0);
/** The places of an outline that have another zone than most of it. */
const strays = (zones) => countOf(zones) - (zones[0]?.[1].length ?? 0);

/**
 * The parts of a block, each with one use as far as lines can tell them apart, or the block alone.
 * `zonesOf(ring)` tells the zones of an outline and their places, the largest first.
 */
export function halvesOf(ring, { zoneAt, zonesOf }) {
  const zones = zonesOf(ring),
    metres = Math.abs(areaOf(ring)) / countOf(zones); // for each place
  if (!zones[0]?.[0] || !(strays(zones) >= Math.max(MIXED.share * countOf(zones), MIXED.area / metres))) return [ring];
  const parts = divided(ring, { zoneAt, zonesOf }, MIXED.deep),
    // Each line is worth something only for what is told apart in the end.
    left = parts.reduce((sum, part) => sum + strays(zonesOf(part)) * (Math.abs(areaOf(part)) / countOf(zonesOf(part)) / metres), 0);
  return left <= (1 - MIXED.gain) * strays(zones) ? parts : [ring];
}
function divided(ring, { zoneAt, zonesOf }, deep) {
  const zones = zonesOf(ring);
  if (!deep || !(zones[1]?.[1].length >= 0.1 * countOf(zones))) return [ring];
  const line = lineBetween(zones);
  if (!line) return [ring];
  const { zone } = line;
  /** The points of the border from one end of the line to the other, each as far beside it as the zones change there. */
  const border = (from, to) => {
    const l = gap(from, to),
      n = Math.max(1, Math.round(l / STEP)),
      out = [-(to[1] - from[1]) / l, (to[0] - from[0]) / l],
      at = (i, d) => [0, 1].map((k) => from[k] + ((to[k] - from[k]) * i) / n + out[k] * d),
      beside = [0], // the metres at each point
      // Away from the wood, as the hill begins at its first tree and no lane leads along the slope.
      wild = [1, -1].find((side) => zoneAt(at(n >> 1, side * STRAY)) === "wood" && zoneAt(at(n >> 1, -side * STRAY)) !== "wood") ?? 0,
      bend = (i) => -wild * Math.min(1, i / 2, (n - i) / 2) * WANDER.reduce((sum, [wave, by], k) => sum + by * (1 + Math.sin((2 * Math.PI * i * l) / n / wave + from[0] + k)), 0);
    for (let i = 1; i < n; i++) {
      const is = (d) => zoneAt(at(i, d)) === zone;
      let found = null;
      for (let d = 0; d <= STRAY && found === null; d++) for (const side of [d, -d]) if (found === null && is(side - 0.5) !== is(side + 0.5)) found = side;
      // It leaves the line and comes back to it slowly.
      const most = Math.min(STRAY, 1.2 * STEP * Math.min(i, n - i));
      beside.push(Math.max(-most, Math.min(most, found ?? beside.at(-1))));
    }
    beside.push(0);
    // The ground of a town is not cut out along each step of a rule.
    return beside.slice(1, -1).map((_, i) => {
      const some = beside.slice(Math.max(0, i - 1), i + 4);
      // Where the block is narrow it goes back towards the straight line, which lies within.
      let d = some.reduce((sum, m) => sum + m, 0) / some.length + bend(i + 1);
      const within = (q) => inside(ring, q) && toLine(ring, q, true).d >= Math.min(EDGE, toLine(ring, at(i + 1, 0), true).d) - 0.01;
      while (Math.abs(d) > 0.2 && !within(at(i + 1, d))) d *= 0.7;
      return at(i + 1, Math.abs(d) > 0.2 ? d : 0);
    });
  };
  let made = cut(ring, line.at, line.u, border);
  if (made?.rings.some(tangled)) made = cut(ring, line.at, line.u);
  if (!made || made.rings.some((part) => part.length < 3 || Math.abs(areaOf(part)) < Math.max(MIXED.least, (MIXED.thin * lengthOf([...part, part[0]])) / 2))) return [ring];
  return made.rings.flatMap((part) => divided(part, { zoneAt, zonesOf }, deep - 1));
}

/** What is left of a line without the pieces that are `bad(piece)`. */
function clearOf(p, bad) {
  const l = lengthOf(p),
    n = Math.max(1, Math.ceil(l / LANE.step)),
    from = p.reduce((list, q, i) => [...list, i ? list.at(-1) + gap(p[i - 1], q) : 0], []), // metres to each of its points
    part = (a, b) => [along(p, a), ...p.filter((_, i) => from[i] > a + LANE.on && from[i] < b - LANE.on), along(p, b)],
    runs = [];
  for (let i = 0; i < n; i++) {
    const a = (i * l) / n,
      b = ((i + 1) * l) / n,
      more = (LANE.look - LANE.step) / 2;
    if (bad(part(Math.max(0, a - more), Math.min(l, b + more)))) continue;
    if (runs.length && runs.at(-1)[1] > a - LANE.on) runs.at(-1)[1] = b;
    else runs.push([a, b]);
  }
  return runs.map(([a, b]) => part(a, b));
}

/**
 * The lines on which two `parts` of a block meet, as { p, parts }. The lanes of a quarter would end one by one before
 * the wood or the fields there, each with a kerb around its end, so that a lane along the line takes them in.
 * It is left out where one of the outlines `keeps` is in its way, or where a piece of it is `unfit(line)`.
 */
export function bordersOf(parts, { keeps = [], unfit = () => false } = {}) {
  const found = [];
  parts.forEach((ring, i) => {
    for (const other of parts.slice(i + 1)) {
      const on = (q) => toLine(other, q, true).d < LANE.on,
        n = ring.length,
        // Whether each side of the outline is one of the other part as well.
        both = ring.map((a, k) => {
          const b = ring[(k + 1) % n];
          return gap(a, b) > LANE.on && on(a) && on(b) && on([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        });
      for (let k = 0; k < n; k++) {
        if (!both[k] || both[(k + n - 1) % n]) continue;
        const p = [ring[k]];
        for (let m = k; both[m % n] && p.length <= n; m++) p.push(ring[(m + 1) % n]);
        for (const piece of clearOf(p, (line) => keeps.some((keep) => between(line, keep) < LANE.clear) || unfit(line)))
          if (lengthOf(piece) >= LANE.least && !unfit(piece)) found.push({ p: piece, parts: [ring, other] });
      }
    }
  });
  return found;
}
