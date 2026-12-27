import { Color } from "three";
import { pavementOf } from "../road-metres.js";

// Steel railings along the kerbs of the main streets, which keep people on the pavement up to the next crossing.
const PANEL = 2, // metres from post to post
  KERB = 0.32, // metres from the carriageway
  STRETCH = 9; // panels that are there or missing together
const steel = new Color("#93a09d"), dark = new Color("#6d7b79");
const hash = (x, z) => {
  const n = Math.sin(x * 78.233 + z * 37.719) * 43758.5453;
  return n - Math.floor(n);
};

/** Pure. The panels as [from, to] in map units, along both sides of `roads` where all of a panel is `free(x, z, road)`. */
export function planRailings(roads, { unit, free }) {
  const panels = [];
  for (const road of roads) {
    if (road.bridge || road.sunk || !(pavementOf(road) >= 2.5)) continue;
    const { p, w } = road, out = (w / 2 + KERB) / unit;
    for (const side of [-1, 1]) for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], count = Math.floor((l * unit) / PANEL);
      const at = (s) => [a[0] + (ux * s - (uz * out * side * unit)) / unit, a[1] + (uz * s + ux * out * side * unit) / unit];
      const rest = (l * unit - count * PANEL) / 2;
      for (let k = 0; k < count; k++) {
        const s = rest + k * PANEL;
        if (hash(a[0] + Math.floor(k / STRETCH), a[1] + side) > 0.72) continue;
        if ([0, 0.5, 1].every((t) => free(...at(s + t * PANEL), road))) panels.push([at(s), at(s + PANEL)]);
      }
    }
  }
  return panels;
}

/** Draws them into a `batch` of region.js on the pavement at `level(x, z)`. */
export function addRailings(batch, panels, { level, unit, vertical }) {
  const start = batch.position.length;
  for (const [a, b] of panels) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      [ya, yb] = [level(...a), level(...b)];
    /** A bar in the plane of the railing, seen from both sides, from s0 to s1 along it. */
    function bar(s0, s1, y0, y1, color) {
      for (const way of [-1, 1]) {
        const [m, n] = way > 0 ? [s0, s1] : [s1, s0], first = batch.position.length / 3;
        for (const [s, y] of [[m, y0], [n, y0], [n, y1], [m, y1]])
          batch.push(a[0] + (ux * s) / unit - (uz * 0.02 * way) / unit, ya + ((yb - ya) * s) / PANEL + y * vertical, a[1] + (uz * s) / unit + (ux * 0.02 * way) / unit, -uz * way, 0, ux * way, color, 0, 0, -1);
        batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
    bar(0, 0.08, -0.1, 1.02, dark);
    bar(0, PANEL, 0.94, 1.02, steel);
    bar(0, PANEL, 0.18, 0.24, steel);
    for (let k = 1; k < 7; k++) bar((k * PANEL) / 7, (k * PANEL) / 7 + 0.035, 0.24, 0.94, steel);
  }
  return (batch.position.length - start) / 3;
}
