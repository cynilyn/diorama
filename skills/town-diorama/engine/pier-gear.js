// What makes a jetty out of a slab over the water: the legs it stands on, timber along its edges,
// tyres, bollards, a ladder, lamps and a ring to throw, and the fishing boats that lie beside it.
// The slab itself is drawn by harbour.js, as it is seen from afar.

import * as T from "three";
import { addBar } from "./bars.js";

const LONG = 26, // metres from which on a pier has more than the two boats of a finger
  BROAD = 2, // metres of a pier that carries all this
  BAY = 6, // metres between two pairs of legs
  TOP = 0.6, // metres of the slab above the ground where it begins, as in harbour.js
  THICK = 0.9,
  FOOT = 1.2, // metres that the legs reach below the water
  CLEAR = 2.4; // metres between a boat and another pier
const tone = (hex) => new T.Color(hex);
const leg = tone("#9d9f96"),
  timber = tone("#8d6f4e"),
  seam = tone("#a79f8c"),
  rubber = tone("#3a3d3d"),
  iron = tone("#4b5456"),
  bulb = tone("#ffeec2"),
  ring = tone("#e0683c"),
  white = tone("#eeeee6");

const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
/** Whether a pier has all this, or else is a finger or a walk of harbour.js. */
export const isJetty = ({ p, wide }, unit) => wide >= BROAD && p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0) * unit > LONG;

/** The pieces of a pier as { a, way, metres, last } with `at(s, t)` in metres along it and to its right. */
const piecesOf = ({ p }, unit) =>
  p.slice(1).flatMap((b, i) => {
    const a = p[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!l) return [];
    const [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return [{ a, b, way: [u, v], metres: l * unit, last: i === p.length - 2, at: (s, t) => [a[0] + (u * s - v * t) / unit, a[1] + (v * s + u * t) / unit] }];
  });

/** Metres from a place to the closest of `piers`. */
const toPiers = (piers, [x, z], unit) =>
  piers.reduce((least, { p, wide }) => {
    for (let i = 1; i < p.length; i++) {
      const [[a, b], [c, d]] = [p[i - 1], p[i]],
        t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
      least = Math.min(least, Math.hypot(x - a - t * (c - a), z - b - t * (d - b)) * unit - wide / 2);
    }
    return least;
  }, Infinity);

/** The boats beside long `piers` as { x, z, way, long }, clear of those that lie there already. */
export function moorAtPiers(piers, there, wet, unit) {
  const boats = [];
  for (const pier of piers) {
    if (pier.pond || !isJetty(pier, unit)) continue;
    const others = piers.filter((o) => o !== pier);
    for (const { a, way: [u, v], metres, at } of piecesOf(pier, unit))
      for (const side of [-1, 1])
        for (let s = 2; s < metres; ) {
          const size = 8 + 4.5 * pick(a[0] + s, a[1] + side, 61),
            off = pier.wide / 2 + size * 0.145 + 0.9,
            middle = at(s + size / 2, side * off);
          if (s + size > metres - 1) break;
          const free = [0, 0.5, 1].every((k) => [-1, 0, 1].every((n) => {
              const q = at(s + k * size, side * (off + n * size * 0.145));
              return wet(...q) && toPiers(others, q, unit) > CLEAR;
            })) && [...there, ...boats].every((o) => Math.hypot(o.x - middle[0], o.z - middle[1]) * unit > (o.long + size) / 2 + 1 ||
              // Side by side at both sides of the same pier.
              (boats.includes(o) && o.pier === pier && o.side !== side));
          if (free && pick(a[0] + s, a[1] + side, 62) < 0.75) {
            const turned = pick(a[0] + side, a[1] + s, 63) < 0.4 ? -1 : 1;
            boats.push({ x: middle[0], z: middle[1], way: [u * turned, v * turned], long: size, pier, side });
          }
          s += free ? size + 1.6 : 2;
        }
  }
  return boats.map(({ x, z, way, long: size }) => ({ x, z, way, long: size }));
}

/** Close up: all but the slab and the boats, for the pieces whose middle is `own(x, z)`. */
export function addPierGear(batch, piers, { ground, unit, vertical }, wet, own) {
  for (const pier of piers) {
    if (!isJetty(pier, unit)) continue;
    const half = pier.wide / 2;
    for (const { a, b, way: [u, v], metres, last, at } of piecesOf(pier, unit)) {
      if (!own((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
      const top = ground(...a) + TOP * vertical,
        up = (m) => top + m * vertical,
        /** A box around s, t of `l` metres along the pier and `w` across, from `low` to `high` metres above the slab. */
        box = (s, t, l, w, low, high, side, kind = -1) =>
          batch.add([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at(s + (i * l) / 2, t + (j * w) / 2)), up(low), up(high), high - low, side, side, kind),
        over = (s, t = 0) => wet(...at(s, t)),
        sides = [-1, 1];
      let first = 0;
      while (first < metres && !sides.every((t) => over(first, t * (half + 0.5)))) first += 0.5;
      if (first >= metres - 3) continue; // it lies on land
      const reach = metres - first,
        bays = Math.max(1, Math.round((reach - 1.6) / BAY));
      for (let i = 0; i <= bays; i++) {
        const s = first + 0.8 + ((reach - 1.6) * i) / bays,
          water = (ground(...at(s, 0)) - top) / vertical - FOOT;
        for (const t of sides) box(s, t * (half - 0.35), 0.5, 0.5, water, -THICK + 0.05, leg);
        box(s, 0, 0.6, pier.wide + 0.16, -THICK - 0.35, -THICK + 0.1, leg);
        if (i < bays) {
          const m = s + (reach - 1.6) / bays / 2;
          for (const t of sides) {
            box(m, t * (half + 0.13), 0.95, 0.26, -1.1, -0.15, rubber);
            const [x, z] = at(s + 1.2, t * (half - 0.42));
            addBar(batch, [x, top, z], [x, up(0.5), z], 0.34 / unit, iron, { sides: 6, caps: "end" });
          }
        }
      }
      // Planks: a dark joint now and then says more than each of them.
      for (let s = first + 1; s < metres - 0.5; s += 1.5) box(s, 0, 0.09, pier.wide - 0.5, 0, 0.02, seam);
      for (const t of sides) box((first + metres) / 2, t * (half - 0.11), reach, 0.22, -0.05, 0.16, timber);
      // The quay is higher. A gangway leads down from its edge.
      let high = 0;
      for (let s = first - 8; s < first; s += 1) high = Math.max(high, (ground(...at(s, 0)) - top) / vertical);
      if (high > 0.25 && high < 2.6) {
        const [s0, s1, y0, y1] = [first - 0.9, first + 1.6 * high + 0.6, high + 0.18, 0.05],
          slope = sides.map((t) => [s0, s1].map((s, i) => [...at(s, t * 0.65), up(i ? y1 : y0)]).map(([x, z, y]) => [x, y, z])),
          [run, drop] = [(s1 - s0) / unit, (y0 - y1) * vertical],
          size = Math.hypot(run, drop),
          k = [slope[1][0], slope[1][1], slope[0][1], slope[0][0]].map((q) => batch.push(...q, (u * drop) / size, run / size, (v * drop) / size, seam, 0, 0, -1))[0];
        batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
        for (const [p, q] of slope) {
          addBar(batch, p, q, 0.16 / unit, iron);
          const [i, j] = [p, q].map(([x, y, z]) => [x, y + vertical, z]);
          addBar(batch, i, j, 0.08 / unit, iron);
          for (const [low, tall] of [[p, i], [q, j]]) addBar(batch, low, tall, 0.08 / unit, iron);
        }
      }
      const lamp = (s, t) => {
        const [x, z] = at(s, t);
        addBar(batch, [x, top, z], [x, up(3.2), z], 0.13 / unit, iron);
        box(s, t, 0.34, 0.34, 3.2, 3.6, bulb, -3);
      };
      for (let s = first + 7; s < metres - 6; s += 14) lamp(s, half - 0.4);
      if (!last) continue;
      // At its head a lamp, a ring on a post, and a ladder into the water.
      lamp(metres - 0.6, half - 0.4);
      const post = metres - 0.6,
        [x, z] = at(post, 0.4 - half);
      addBar(batch, [x, top, z], [x, up(1.5), z], 0.12 / unit, white);
      box(post - 0.1, 0.4 - half, 0.14, 0.7, 0.85, 1.5, ring);
      const water = (ground(...at(metres, 0)) - top) / vertical;
      for (const t of [-0.25, 0.25]) {
        const [i, j] = at(metres + 0.1, t);
        addBar(batch, [i, up(water - 0.5), j], [i, up(0.7), j], 0.07 / unit, iron);
      }
      for (let h = water; h < 0; h += 0.45) box(metres + 0.1, 0, 0.07, 0.5, h, h + 0.07, iron);
    }
  }
}
