import * as T from "three";
import { wallPen } from "./wall-pen.js";

// Bicycles of an old European town, before the shops and on the quays, as large beside people as real ones.

const tone = (hex) => new T.Color(hex);
const TYRE = tone("#2b2e30"),
  STEEL = tone("#9a9f9f"),
  SADDLE = tone("#5a3a26"),
  WICKER = tone("#a27d4d"),
  PAINTS = ["#23282a", "#2f5d4a", "#7a3b32", "#23282a", "#34597a"].map(tone),
  LOADS = ["#5f8a45", "#d9c08e", "#6b4c36"].map(tone);
/** Metres along a wall and before it. */
export const BIKE = [2.3, 0.75];

/** One whose middle is `s` metres along a wall and `o` before it, see wall-pen.js. `n` from 0 to 1 tells its looks. */
export function drawBike(batch, wall, s, o, n, kit) {
  const { box, quad } = wallPen(batch, wall, kit),
    { nx, nz } = wall,
    way = (n * 23) % 1 < 0.5 ? 1 : -1,
    paint = PAINTS[Math.floor(n * 31) % PAINTS.length];
  /** A thin tube between two places [metres ahead, height], as a strip that is seen from both sides. */
  const tube = ([a, b], [c, d], color, wide = 0.05) => {
    const l = Math.hypot(c - a, d - b),
      [u, v] = [((d - b) / l) * (wide / 2) * way, (-(c - a) / l) * (wide / 2)],
      strip = [[s + way * a - u, o, b - v], [s + way * c - u, o, d - v], [s + way * c + u, o, d + v], [s + way * a + u, o, b + v]];
    if (way < 0) strip.reverse();
    quad(strip, [nx, 0, nz], color);
    quad([...strip].reverse(), [-nx, 0, -nz], color);
  };
  for (const hub of [-0.68, 0.68]) {
    const rim = Array.from({ length: 11 }, (_, i) => [hub + 0.43 * Math.cos((i * Math.PI) / 5), 0.3 - 0.275 * Math.sin((i * Math.PI) / 5)]);
    for (let i = 0; i < 10; i++) tube(rim[i], rim[i + 1], TYRE, 0.055);
    for (const i of [1, 4]) tube(rim[i], rim[i + 5], STEEL, 0.015);
  }
  for (const [p, q] of [[[-0.68, 0.3], [-0.08, 0.27]], [[-0.68, 0.3], [-0.24, 0.66]], [[-0.08, 0.27], [-0.28, 0.76]], [[-0.24, 0.64], [0.48, 0.68]], [[-0.08, 0.27], [0.5, 0.62]], [[0.46, 0.84], [0.68, 0.3]]]) tube(p, q, paint);
  const block = (u0, u1, half, y0, y1, color, lid) => box(s + Math.min(way * u0, way * u1), s + Math.max(way * u0, way * u1), o - half, o + half, y0, y1, color, lid, { back: true });
  block(-0.44, -0.14, 0.08, 0.76, 0.81, SADDLE);
  block(0.4, 0.46, 0.3, 0.83, 0.87, STEEL);
  if ((n * 47) % 1 < 0.7) block(0.5, 0.86, 0.17, 0.62, 0.84, WICKER, LOADS[Math.floor(n * 61) % LOADS.length]);
}
