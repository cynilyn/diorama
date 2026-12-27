// The lots of a block and a building on each, for an invented town.
import { areaOf, boxAround, cut, inside, middleOf, toLine } from "./geometry.mjs";

/** Divides a block into lots about `wide` metres along the street and `deep` from it. */
export function lotsOf(ring, { wide, deep }, rand) {
  const { at, u, long, short } = boxAround(ring),
    across = [-u[1], u[0]];
  const halves = (place, way) => {
    const made = cut(ring, place, way);
    return made && made.rings.every((p) => Math.abs(areaOf(p)) > 12)
      ? made.rings.flatMap((p) => lotsOf(p, { wide, deep }, rand))
      : [ring];
  };
  if (short > 1.55 * deep) return halves([at[0] + across[0] * (rand() - 0.5) * 2, at[1] + across[1] * (rand() - 0.5) * 2], u);
  const n = Math.round(long / wide);
  // A lot may be deeper than it is wide, and then its long side is the one away from the street.
  if (n < 2 || (short < 1.5 * wide && long < 1.55 * deep)) return [ring];
  const s = long * (Math.floor(n / 2) / n - 0.5) + (rand() - 0.5) * 0.22 * wide;
  return halves([at[0] + u[0] * s, at[1] + u[1] * s], across);
}

const STEP = 0.5; // metres of the grid on which room is looked for
/**
 * The largest rectangle on a lot that `free(q)` allows, square to the closest street, as { p, turn,
 * wide, deep, front }. `sizes` are [least, most] metres along and away from the street, `side` those
 * to the next lot, and `least` the square metres below which a room is of no use. Whoever looks for several rooms on
 * one lot hands over the same `memo` {} each time, and tells by `spare(q)` what has been given away since.
 */
export function roomOn(lot, { street, sizes: [[w0, w1], [d0, d1]], side, free, least = 0, memo = {}, spare = () => true }) {
  const middle = middleOf(lot),
    near = toLine(street, middle),
    u = near.u,
    // Away from the street.
    v0 = [-u[1], u[0]],
    away = (middle[0] - near.at[0]) * v0[0] + (middle[1] - near.at[1]) * v0[1] >= 0 ? 1 : -1,
    v = v0.map((n) => n * away),
    s = lot.map(([x, z]) => (x - near.at[0]) * u[0] + (z - near.at[1]) * u[1]),
    t = lot.map(([x, z]) => (x - near.at[0]) * v[0] + (z - near.at[1]) * v[1]),
    [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)];
  const cols = Math.max(1, Math.ceil((s1 - s0) / STEP)),
    rows = Math.max(1, Math.ceil((t1 - t0) / STEP)),
    at = (a, b) => [near.at[0] + a * u[0] + b * v[0], near.at[1] + a * u[1] + b * v[1]];
  // How many places are taken in all rows and columns up to here.
  const sum = new Int32Array((cols + 1) * (rows + 1));
  if (memo.free?.length !== cols * rows) memo.free = new Int8Array(cols * rows).fill(-1);
  const asked = memo.free;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const q = at(s0 + (i + 0.5) * STEP, t0 + (j + 0.5) * STEP),
        k = j * cols + i;
      if (asked[k] < 0) asked[k] = Number(inside(lot, q) && (!side || toLine(lot, q, true).d >= side) && free(q));
      const ok = asked[k] && spare(q);
      sum[(j + 1) * (cols + 1) + i + 1] = Number(!ok) + sum[j * (cols + 1) + i + 1] + sum[(j + 1) * (cols + 1) + i] - sum[j * (cols + 1) + i];
    }
  const taken = (i, j, w, d) =>
    sum[(j + d) * (cols + 1) + i + w] - sum[j * (cols + 1) + i + w] - sum[(j + d) * (cols + 1) + i] + sum[j * (cols + 1) + i];
  let best = null;
  for (let w = Math.min(cols, Math.floor(w1 / STEP)); w >= w0 / STEP; w--)
    for (let d = Math.min(rows, Math.floor(d1 / STEP)); d >= d0 / STEP; d--) {
      if (best && w * d <= best.size) break;
      if (w * d * STEP * STEP < least) break;
      search: for (let j = 0; j + d <= rows; j++)
        for (let i = 0; i + w <= cols; i++)
          if (!taken(i, j, w, d)) {
            best = { size: w * d, i, j, w, d };
            break search;
          }
    }
  if (!best) return null;
  const { i, j, w, d } = best,
    [a, b, c, e] = [s0 + i * STEP, s0 + (i + w) * STEP, t0 + j * STEP, t0 + (j + d) * STEP];
  return { p: [at(a, c), at(b, c), at(b, e), at(a, e)], wide: w * STEP, deep: d * STEP, at, box: [a, b, c, e] };
}

/** The outline of a room, now and then with a corner left out at its back, as houses are. */
export function shaped(room, rand, share = 0.3) {
  const { box: [a, b, c, e], at, wide, deep } = room;
  if (wide < 8 || deep < 8 || rand() > share) return room.p;
  const w = wide * (0.3 + 0.25 * rand()),
    d = deep * (0.3 + 0.2 * rand());
  return rand() < 0.5
    ? [at(a, c), at(b, c), at(b, e), at(a + w, e), at(a + w, e - d), at(a, e - d)]
    : [at(a, c), at(b, c), at(b, e - d), at(b - w, e - d), at(b - w, e), at(a, e)];
}

/** A shed of `wide` by `deep` metres on a lot, beside or behind the house in its `room`, as { p, h, type, farm }, or null if none of its places is free. */
export function shedOn(lot, { at, box: [a, b, c, e] }, { wide, deep, h }, { free, rand }) {
  const APART = 1.2, // metres from the house to its shed, and from there to the next lot
    beside = c + (e - c) * 0.5,
    places = [
      [a - APART - deep, beside, deep, wide], [b + APART, beside, deep, wide], // with its end to the street
      [a, e + APART, wide, deep], [b - wide, e + APART, wide, deep],
    ];
  if (rand() < 0.5) places.reverse();
  for (const [s, t, w, d] of places) {
    const p = [at(s, t), at(s + w, t), at(s + w, t + d), at(s, t + d)],
      edge = p.flatMap((q, i) => [0, 0.5].map((k) => q.map((v, n) => v + (p[(i + 1) % 4][n] - v) * k)));
    if (edge.every((q) => inside(lot, q) && toLine(lot, q, true).d > APART / 2 && free(q))) return { p, h, type: 3, farm: true };
  }
  return null;
}
