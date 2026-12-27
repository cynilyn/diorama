// Where the fields of a plan are too steep to be ploughed, let alone flooded. Lengths are in metres.
import { areaOf, boxOf, gap, inside, ringOf } from "./geometry.mjs";

/** The slope up to which a field is tilled: a paddy has to hold water, while the corn of a European town drinks the rain. */
export const TILLED = { korean: 0.09, european: 0.2 };
const GRID = 5, // metres between two places that are looked at
  LEAST = 700, // square metres of a slope that are worth a meadow
  HOLE = 60, // and of what is left out within one
  FIELD = 0.3; // how far a steep place counts at most, so that the outline keeps close to the edge of the field

/**
 * The outlines in which `value(i, j)` is above 0, on a grid of `n` by `n` places. Whatever lies beyond the grid is below.
 * Each is told as { ring, holes }.
 */
export function outlinesOf(value, n) {
  const at = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? -1 : value(i, j)),
    next = new Map();
  for (let j = -1; j < n; j++)
    for (let i = -1; i < n; i++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]],
        v = corners.map((q) => at(...q)),
        cuts = corners.flatMap((a, k) => {
          const m = (k + 1) % 4,
            b = corners[m];
          if (v[k] > 0 === v[m] > 0) return [];
          const t = v[k] / (v[k] - v[m]);
          // Two cells tell the same edge from opposite ends, so its name is that of its first corner.
          const [first] = [a, b].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
          return [{ key: `${first} ${a[1] === b[1]}`, q: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], out: v[k] > 0 }];
        });
      // An outline leaves the cell where the values fall below 0, and comes in where they rise.
      cuts.forEach((cut, k) => {
        if (cut.out) return;
        const to = cuts[(k + 1) % cuts.length];
        next.set(cut.key, { q: cut.q, to: to.key });
      });
    }
  const rings = [];
  while (next.size) {
    const ring = [];
    let [key] = next.keys();
    while (next.has(key)) {
      const { q, to } = next.get(key);
      next.delete(key);
      ring.push(q);
      key = to;
    }
    rings.push(ring);
  }
  // Holes come round the other way.
  const [around, holes] = [1, -1].map((side) => rings.filter((ring) => areaOf(ring) * side < 0));
  // A hole belongs to the smallest outline around it, as a hill in steps has one outline within another.
  const sorted = around.map((ring) => ({ ring, holes: [] })).sort((a, b) => Math.abs(areaOf(a.ring)) - Math.abs(areaOf(b.ring)));
  for (const hole of holes) sorted.find(({ ring }) => inside(ring, hole[0]))?.holes.push(hole);
  return sorted;
}

/** How steep a small piece of ground is, as a share: the most from one of its corners to another. */
export const slopeOf = (ring, height) =>
  Math.max(0, ...ring.flatMap((a, i) => ring.slice(i + 1).map((b) => [gap(a, b), Math.abs(height(a) - height(b))]).filter(([l]) => l > GRID).map(([l, h]) => h / l)));

/** The steep parts of `fields` without what lies in `others`, as { ring, holes }. Both are lists of outlines, `half` is half the size of the town, and `flat` the slope up to which a field is tilled. */
export function steepParts(fields, others, height, half, flat = TILLED.korean) {
  if (!fields.length) return [];
  const boxed = (list) => list.map((ring) => ({ ring, box: boxOf(ring) })),
    [tilled, taken] = [boxed(fields), boxed(others)],
    on = (list, q) => list.some(({ ring, box: [x0, x1, z0, z1] }) => q[0] >= x0 && q[0] <= x1 && q[1] >= z0 && q[1] <= z1 && inside(ring, q)),
    n = Math.round((2 * half) / GRID) + 1,
    place = (i) => -half + (i * 2 * half) / (n - 1),
    // Just within the town, as the outline of a field ends at its edge.
    within = (x) => Math.max(0.1 - half, Math.min(half - 0.1, x)),
    values = new Float64Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [x, z] = [within(place(i)), within(place(j))],
        steep = Math.hypot(height([x + 4, z]) - height([x - 4, z]), height([x, z + 4]) - height([x, z - 4])) / 8;
      values[j * n + i] = steep > flat && (!on(tilled, [x, z]) || on(taken, [x, z])) ? -1 : Math.min(FIELD, steep / flat - 1);
    }
  const metres = (ring) => ringOf(ring.map((q) => q.map((k) => Math.max(-half, Math.min(half, place(k)))))),
    wide = (ring, least) => ring.length > 2 && Math.abs(areaOf(ring)) >= least;
  return outlinesOf((i, j) => values[j * n + i], n)
    .map(({ ring, holes }) => ({ ring: metres(ring), holes: holes.map(metres).filter((hole) => wide(hole, HOLE)) }))
    .filter(({ ring }) => wide(ring, LEAST));
}
