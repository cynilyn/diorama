import { wallPen } from "./wall-pen.js";

// The large numbers on the end walls of flats, by which one finds a block of an estate: 101, 102
// and so on. They stand on the painted part of the wall, see `gable` in facadeShader.

/** Lines through the middle of the strokes of each digit, from 0 to 1 to the right and up. */
const ROUND = [[0, 0.14], [0.3, 0], [0.7, 0], [1, 0.14], [1, 0.86], [0.7, 1], [0.3, 1], [0, 0.86]];
const ring = (y0, y1, inset = 0) => {
  const k = 0.3 * (y1 - y0);
  return [[inset, y0 + k], [0.3, y0], [0.7, y0], [1 - inset, y0 + k], [1 - inset, y1 - k], [0.7, y1], [0.3, y1], [inset, y1 - k], [inset, y0 + k]];
};
export const DIGITS = [
  [[...ROUND, ROUND[0]]],
  [[[0.56, 0], [0.56, 1]], [[0.18, 0.82], [0.52, 0.97]]],
  [[[0, 0.84], [0.3, 1], [0.7, 1], [1, 0.86], [1, 0.64], [0.02, 0.03]], [[0, 0], [1, 0]]],
  [[[0, 0.86], [0.3, 1], [0.7, 1], [1, 0.86], [1, 0.64], [0.72, 0.52], [0.34, 0.52]], [[0.72, 0.52], [1, 0.4], [1, 0.14], [0.7, 0], [0.3, 0], [0, 0.14]]],
  [[[0.74, 0], [0.74, 1]], [[0.68, 1], [0, 0.28], [1, 0.28]]],
  [[[1, 1], [0.08, 1], [0.08, 0.58], [0.7, 0.58], [1, 0.44], [1, 0.14], [0.7, 0], [0.3, 0], [0, 0.14]]],
  [[[1, 0.86], [0.7, 1], [0.3, 1], [0, 0.86], [0, 0.14], [0.3, 0], [0.7, 0], [1, 0.14], [1, 0.42], [0.7, 0.56], [0, 0.56]]],
  [[[0, 1], [1, 1], [0.36, 0]]],
  [ring(0, 0.54), ring(0.54, 1, 0.06)],
  [[[0, 0.14], [0.3, 0], [0.7, 0], [1, 0.14], [1, 0.86], [0.7, 1], [0.3, 1], [0, 0.86], [0, 0.58], [0.3, 0.44], [1, 0.44]]],
];

const REACH = 45, // metres between two blocks of one estate, at most
  TALL = 15, // metres of a block whose end walls are painted
  WIDE = 5;
const isBlock = ({ type, h, known, vessel }) => type === 1 && h > TALL && !known && !vessel;

/**
 * Pure. The number of every block that has one, as a Map from the building. A block that stands alone
 * has none. An estate counts from the back row to the front one and there from left to right, from 101 on.
 */
export function numberBlocks(buildings, unit) {
  const left = new Set(buildings.filter(isBlock)),
    numbers = new Map(),
    gap = ({ box: [a, b, c, d] }, { box: [e, f, g, h] }) => Math.hypot(Math.max(0, a - f, e - b), Math.max(0, c - h, g - d)) * unit;
  for (const first of left) {
    left.delete(first);
    const estate = [first];
    for (const own of estate) for (const o of left) if (o.style === own.style && gap(own, o) < REACH) {
      left.delete(o);
      estate.push(o);
    }
    if (estate.length < 2) continue;
    const row = ({ box }) => Math.round(((box[2] + box[3]) / 2) * unit / 30);
    estate.sort((a, b) => row(a) - row(b) || a.box[0] - b.box[0]).forEach((b, i) => numbers.set(b, 101 + i));
  }
  return numbers;
}

/** Where the paint of an end wall is, as shares of its length: its middle and its width near the top, by the look of the estate. */
const PAINT = [[0.5, 0.52], [0.22, 0.44], [0.5, 1], [0.25, 0.5]];

/** Pure. The quads of a number, in metres to the right and up from its lower left corner, `wide` for each digit. */
export function numberQuads(number, wide, tall) {
  const thick = 0.3 * wide,
    quads = [];
  [...String(number)].forEach((digit, place) => {
    const x = place * wide * 1.32 + thick / 2;
    for (const line of DIGITS[digit]) {
      const p = line.map(([u, v]) => [x + u * (wide - thick), thick / 2 + v * (tall - thick)]),
        closed = line.length > 2 && line[0].every((n, k) => n === line.at(-1)[k]),
        way = p.slice(1).map((q, i) => {
          const l = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]);
          return [(q[0] - p[i][0]) / l, (q[1] - p[i][1]) / l];
        });
      // Where two pieces meet, both end on the line that halves their corner.
      const edge = p.map((q, i) => {
        const a = way[i - 1] ?? (closed ? way.at(-1) : way[0]),
          b = way[i] ?? (closed ? way[0] : way.at(-1)),
          sum = [-a[1] - b[1], a[0] + b[0]],
          half = thick / (sum[0] ** 2 + sum[1] ** 2);
        const end = closed ? 0 : i === 0 ? -thick / 2 : i === p.length - 1 ? thick / 2 : 0; // square ends
        const m = [q[0] + end * b[0], q[1] + end * b[1]];
        return [1, -1].map((s) => [m[0] + s * sum[0] * half, m[1] + s * sum[1] * half]);
      });
      for (let i = 1; i < p.length; i++) quads.push([edge[i - 1][1], edge[i][1], edge[i][0], edge[i - 1][0]]);
    }
  });
  return quads;
}

/** Paints the number of a block on its two widest end walls. `look` is that of its estate, 0 to 3. */
export function addNumber(batch, b, number, { sides, foot, top, look, color }, { unit, vertical }) {
  const metres = (top - foot) / vertical,
    [middle, share] = PAINT[look],
    ends = sides.filter(({ role, l }) => role === 2 && l * unit > WIDE).sort((p, q) => q.l - p.l).slice(0, 2);
  if (metres <= TALL) return;
  for (const { a, l, ux, uz, nx, nz } of ends) {
    const length = l * unit,
      places = String(number).length,
      room = Math.min(share * length - 0.8, 5.6),
      wide = room / (places * 1.32 - 0.32),
      rise = 1.85 * wide; // as the eye sees it
    if (wide < 0.5) continue;
    const { quad } = wallPen(batch, { a: [a.x, a.y], ux, uz, nx, nz, foot }, { unit, vertical }),
      scale = 1 / (unit * vertical), // heights are drawn larger than lengths
      y0 = metres - 2.4 - rise * scale,
      s0 = middle * length + room / 2; // whoever reads it has the start of the wall to the right
    for (const q of numberQuads(number, wide, rise)) quad(q.map(([x, y]) => [s0 - x, 0.05, y0 + y * scale]), [nx, 0, nz], color);
  }
}
