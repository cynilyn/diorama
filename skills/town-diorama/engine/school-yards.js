// A yard for each school that has none in the plan, as every school in Korea has one. Most of them
// are turned like the main building, lie 4 to 12 m from it on its southern side, and take a quarter
// of the ground.
// pitch-plan.js then takes it for bare sand like any other one without a sport. Lengths in metres.

import { boxOf, closer, inside } from "./block-paving.js";
import { odd, sizeOf, wrap } from "./plan-geometry.js";
import { pavementOf } from "./road-metres.js";

const LEVELS = new Set(["1", "2", "3"]);
const OWN = 900, // square metres from which a mapped ground is the yard
  CELL = 3, // the grid in which free ground is looked for
  LARGEST = [84, 52],
  LEAST = [38, 24], // smaller than any that is mapped
  LONG = 2, // times as long as wide at most
  USUAL = 1.45, // and mostly
  SHARE = 0.3, // of the ground of the school at most
  BESIDE = 35, // from the main building at most
  SOUTH = 0.5; // how much more a yard counts on the south of the building
/** What stays free of the yard, and how far. */
const FENCE = 4, WALL = 7, WAY = 2.5, GROUND = 3;
const kept = new Set(["water", "pitch", "playground", "wood", "farmland"]);

/** The largest free rectangles of a grid of `n` by `m` cells, as [i0, i1, j0, j1]. */
export function* freeRectangles(free, n, m) {
  const high = new Int32Array(n + 1); // free cells up to this row, and none beyond the last column
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < n; i++) high[i] = free(i, j) ? high[i] + 1 : 0;
    const open = []; // [first column, height], rising
    for (let i = 0; i <= n; i++) {
      let from = i;
      while (open.length && open.at(-1)[1] >= high[i]) {
        const [start, tall] = open.pop();
        if (tall > high[i]) yield [start, i, j + 1 - tall, j + 1];
        from = start;
      }
      if (high[i]) open.push([from, high[i]]);
    }
  }
}

/**
 * The yards that a map lacks, as areas of the kind "pitch" that are `invented`. `bound(area, ring)`
 * gives them their box, and `lots` are mapped car parks as { ring }. A school without a building, or without room for one, gets none.
 */
export function planSchoolYards({ areas, roads, streams, buildings, lots = [] }, unit, bound) {
  const schools = areas.filter(({ kind, level }) => kind === "school" && LEVELS.has(level));
  // Few schools lack one, so that an index of the whole map would take longer than the search.
  const meeting = (list, [x0, x1, z0, z1]) =>
    list.filter(({ box: b }) => b[0] < x1 && b[1] > x0 && b[2] < z1 && b[3] > z0);
  const solids = [
    ...areas.filter(({ kind }) => kept.has(kind)),
    ...lots.map(({ ring }) => ({ kind: "lot", box: boxOf(ring), rings: [ring] })),
  ];
  return schools.flatMap(({ rings }) => {
    const [ring] = rings,
      box = boxOf(ring, 10 / unit),
      grounds = meeting(solids, box);
    const within = (p) => {
      const plot = wrap(p);
      return plot && inside(rings, [plot.x, plot.z]) && plot;
    };
    const mapped = grounds.some(({ kind, rings: [own] }) =>
      kind === "pitch" && sizeOf(own) * unit * unit > OWN && within(own));
    if (mapped) return [];
    let main = null,
      most = 0;
    const houses = meeting(buildings, box);
    for (const { p } of houses) {
      const size = sizeOf(p);
      if (size <= most || !within(p)) continue;
      [main, most] = [p, size];
    }
    if (!main) return [];
    const { x, z, c, s } = wrap(main);
    // Metres along and across the main building, from its middle.
    const to = ([u, v]) => [((u - x) * c + (v - z) * s) * unit, ((v - z) * c - (u - x) * s) * unit],
      from = ([u, v]) => [x + (u * c - v * s) / unit, z + (u * s + v * c) / unit];
    const [u0, u1, v0, v1] = boxOf(ring.map(to)),
      n = Math.ceil((u1 - u0) / CELL),
      m = Math.ceil((v1 - v0) / CELL),
      taken = new Uint8Array(n * m);
    const borders = rings.flatMap((r) => r.map((a, i) => [to(a), to(r[(i + 1) % r.length])]));
    const block = (a, b, far) => {
      const reach = far + CELL / 2;
      const [p0, p1, q0, q1] = boxOf([a, b], reach);
      for (let i = Math.max(0, Math.floor((p0 - u0) / CELL)); i < Math.min(n, (p1 - u0) / CELL); i++)
        for (let j = Math.max(0, Math.floor((q0 - v0) / CELL)); j < Math.min(m, (q1 - v0) / CELL); j++) {
          const at = [u0 + (i + 0.5) * CELL, v0 + (j + 0.5) * CELL];
          if (closer(at, at, a, b, reach)) taken[j * n + i] = 1;
        }
    };
    const outline = (p, far) => p.forEach((a, i) => block(to(a), to(p[(i + 1) % p.length]), far));
    const solid = [];
    for (const [a, b] of borders) block(a, b, FENCE);
    for (const { p } of houses) solid.push(p) && outline(p, WALL);
    for (const { p, w, kind } of [...meeting(roads, box), ...meeting(streams, box)])
      for (let i = 1; i < p.length; i++) block(to(p[i - 1]), to(p[i]), w / 2 + Math.max(WAY, pavementOf({ kind }) + 0.5));
    for (const { rings: [own] } of grounds) solid.push(own) && outline(own, GROUND);
    const free = (i, j) => {
      if (taken[j * n + i]) return false;
      const at = from([u0 + (i + 0.5) * CELL, v0 + (j + 0.5) * CELL]);
      return inside(rings, at) && !solid.some((p) => odd(p, ...at));
    };
    const [hu, hv] = boxOf(main.map(to)).reduce((o, value, k) => ((o[k >> 1] = Math.max(o[k >> 1], Math.abs(value))), o), [0, 0]),
      room = SHARE * sizeOf(ring) * unit * unit;
    let best = null;
    for (const [i0, i1, j0, j1] of freeRectangles(free, n, m)) {
      const span = [[u0 + i0 * CELL, u0 + i1 * CELL], [v0 + j0 * CELL, v0 + j1 * CELL]],
        size = span.map(([a, b]) => b - a),
        along = size[0] >= size[1] ? 0 : 1; // the longer side
      let [l, w] = [Math.min(size[along], LARGEST[0]), Math.min(size[1 - along], LARGEST[1])];
      if (l * w > room) {
        w = Math.min(w, Math.sqrt(room / USUAL));
        l = Math.min(l, room / w);
      }
      l = Math.min(l, LONG * w);
      if (l < LEAST[0] || w < LEAST[1]) continue;
      const wide = along ? [w, l] : [l, w];
      // In what is free, as near to the middle of the building as it gets.
      const at = span.map(([a, b], k) => Math.min(b - wide[k] / 2, Math.max(a + wide[k] / 2, 0))),
        off = Math.hypot(...[hu, hv].map((h, k) => Math.max(0, Math.abs(at[k]) - h - wide[k] / 2)));
      if (off > BESIDE) continue;
      const south = (at[0] * s + at[1] * c) / (Math.hypot(...at) || 1), // 1 where it lies due south
        worth = l * w * (1 + SOUTH * south) * (1 - off / 100);
      if (!best || worth > best.worth) best = { worth, at, wide };
    }
    if (!best) return [];
    const { at, wide: [a, b] } = best,
      yard = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => from([at[0] + (i * a) / 2, at[1] + (j * b) / 2]));
    return [bound({ kind: "pitch", invented: true, rings: [yard] }, yard)];
  });
}
