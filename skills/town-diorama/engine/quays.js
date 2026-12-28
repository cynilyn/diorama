// Quays: an apron of concrete that ends in an upright wall in the water, with bollards, tyres that
// keep the boats off it, and the fishing boats that lie there. `quays` of outdoors.json are lines
// along the edge of the water, each with the metres that are paved behind it. What lies on them and
// which boats are in is a guess.

import * as T from "three";
import { addBar } from "./bars.js";
import { addBoat, addLateener, furnish, guestsOf, longOf, stone, wideOf } from "./european-quays.js";
import { european, southern } from "./theme.js";

const barges = european && !southern; // on canals. By a warm sea lie the boats of fishermen

const DEEP = 8, // metres of the slab at most, two steps of a fine terrain, which slopes down to the water
  RISE = 0.12, // metres of the slab above the highest ground below it
  PIECE = 24, // metres of a slab at most, so that a long quay belongs to several parts of the map
  FOOT = 1.2, // metres that the wall reaches below the water
  CLEAR = 2.4; // metres between a boat and a pier
const tone = (hex) => new T.Color(hex);
const wall = european ? stone.wall : tone("#a7a89f"),
  slab = european ? stone.slab : tone("#cfcbbd"),
  kerb = european ? stone.kerb : tone("#d9b957"),
  rubber = tone("#3a3d3d"),
  iron = tone("#4b5456"),
  white = tone("#eeeee6"),
  deck = tone("#c2a57c"),
  glass = tone("#3d5560"),
  roof = tone("#d8dcd8"),
  bulb = tone("#ffeec2"),
  boots = ["#2c5c86", "#2f7d78", "#a34a3c", "#3b4a57", "#2c5c86"].map(tone),
  crates = ["#4d7fa3", "#c98a4b", "#c4b25c", "#7d9a72"].map(tone),
  nets = ["#4f7f78", "#7a8f5c", "#a8694a"].map(tone);

const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** The line `p` moved by `far` units to its right (+) as seen on the map, with mitred corners. */
function beside(p, far) {
  const way = p.slice(1).map((q, i) => {
    const l = Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) || 1;
    return [(q[0] - p[i][0]) / l, (q[1] - p[i][1]) / l];
  });
  return p.map(([x, z], i) => {
    const [a, b] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i)]],
      [nx, nz] = [-(a[1] + b[1]), a[0] + b[0]],
      share = Math.max(0.5, (nx * nx + nz * nz) / 2); // a sharp corner reaches no further than twice as far
    return [x + (nx / share) * far, z + (nz / share) * far];
  });
}

/**
 * The quays along `lines` { p, wide }, whose land is on the side where `wet(x, z)` is false. Each has the
 * line `p` of its edge with the land to the right, the `pieces` of its slab, and the `apron` that is painted.
 */
export function planQuays(lines, wet, unit, bound) {
  return lines.flatMap(({ p: line, wide }) => {
    const votes = line.slice(1).reduce((sum, [x, z], i) => {
      const [a, b] = line[i],
        l = Math.hypot(x - a, z - b) || 1,
        [u, v] = [((x - a) / l) * (3 / unit), ((z - b) / l) * (3 / unit)],
        m = [(a + x) / 2, (b + z) / 2];
      return sum + l * (Number(wet(m[0] - v, m[1] + u)) - Number(wet(m[0] + v, m[1] - u)));
    }, 0);
    if (!votes) return []; // water or land on both sides
    const p = votes > 0 ? [...line].reverse() : line,
      back = beside(p, Math.min(DEEP, wide) / unit),
      pieces = [];
    for (let i = 1; i < p.length; i++) {
      const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * unit,
        n = Math.max(1, Math.ceil(l / PIECE)),
        on = ([a, b], [c, d], t) => [a + (c - a) * t, b + (d - b) * t];
      for (let k = 0; k < n; k++)
        pieces.push([on(p[i - 1], p[i], k / n), on(p[i - 1], p[i], (k + 1) / n), on(back[i - 1], back[i], (k + 1) / n), on(back[i - 1], back[i], k / n)]);
    }
    const apron = [...p, ...beside(p, wide / unit).reverse()];
    return [bound({ p, pieces, apron }, apron, 0.02)];
  });
}

/** Paints their concrete in a rectangle, over the banks of the water. */
export function paintQuays(ctx, quays, [x, z, w, d]) {
  ctx.fillStyle = european ? stone.paint : "#c9c5b7";
  for (const { apron, box: b } of quays) {
    if (b[0] > x + w || b[1] < x || b[2] > z + d || b[3] < z) continue;
    ctx.beginPath();
    apron.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    ctx.closePath();
    ctx.fill();
  }
}

/** The height of the top of a slab, which is level and covers the ground below it. */
const topOf = (piece, { ground, vertical }) => {
  const [a, b, c, d] = piece,
    mix = (s, t) => [0, 1].map((k) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t);
  let high = -Infinity;
  for (const s of [0, 0.25, 0.5, 0.75, 1]) for (const t of [0.25, 0.5, 0.75, 1]) high = Math.max(high, ground(...mix(s, t)));
  return high + RISE * vertical;
};

/** A box of `long` by `wide` metres around x, z, whose length runs along u, v. */
const block = (x, z, [u, v], long, wide, unit) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + (u * s * long - v * t * wide) / 2 / unit, z + (v * s * long + u * t * wide) / 2 / unit]);

/** The directions of a piece: `at(s, t)` is `s` metres along the edge and `t` from it to the land. */
function frameOf([a, b, , d], unit) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    way = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return {
    way,
    metres: l * unit,
    deepest: Math.hypot(d[0] - a[0], d[1] - a[1]) * unit,
    at: (s, t) => [a[0] + (way[0] * s - way[1] * t) / unit, a[1] + (way[1] * s + way[0] * t) / unit],
  };
}

/**
 * The `heights` of the ground, `cols` in a row from `x0`, `z0` on, with those below the slabs of `quays` raised to
 * their tops. The ground falls away below a slab at the water, where light of lamps would not reach that high.
 */
export function quayHeights(heights, quays, { cols, spacing, x0, z0 }, kit) {
  const raised = Array.from(heights),
    rows = heights.length / cols,
    more = spacing * kit.unit; // so that a slab has raised ground at all corners around it
  for (const { pieces } of quays)
    for (const piece of pieces) {
      const top = topOf(piece, kit),
        [a] = piece,
        { way: [u, v], metres, deepest } = frameOf(piece, kit.unit),
        range = (k, from, count) => [Math.min, Math.max].map((most, i) => Math.max(0, Math.min(count - 1, Math.round((most(...piece.map((q) => q[k])) - from) / spacing) + (i ? 2 : -2)))),
        [i0, i1] = range(0, x0, cols),
        [j0, j1] = range(1, z0, rows);
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [x, z] = [(x0 + i * spacing - a[0]) * kit.unit, (z0 + j * spacing - a[1]) * kit.unit],
            [s, t] = [x * u + z * v, z * u - x * v];
          if (s > -more && s < metres + more && t > -more && t < deepest + more) raised[j * cols + i] = Math.max(raised[j * cols + i], top);
        }
    }
  return raised;
}

/** Who sits on the slabs whose middle is `own(x, z)`. The quays of a Korean town are for work. */
export const quayGuests = (quays, kit, own) => (european ? quays : []).flatMap(({ pieces }) => pieces.flatMap((piece) => {
  const [a, , c] = piece;
  return own((a[0] + c[0]) / 2, (a[1] + c[1]) / 2) ? guestsOf({ ...frameOf(piece, kit.unit), top: topOf(piece, kit), pick }) : [];
}));

/** The slabs whose middle is `own(x, z)`, and with `detailed` what stands on them. */
export function addQuays(batch, quays, kit, own, detailed = false) {
  const { unit, vertical, ground } = kit;
  for (const { pieces } of quays)
    for (const piece of pieces) {
      const [a, b, c] = piece;
      if (!own((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)) continue;
      const top = topOf(piece, kit),
        water = Math.min(ground(...a), ground(...b)),
        { way, metres, deepest, at } = frameOf(piece, unit),
        up = (m) => top + m * vertical,
        box = (s, t, long, wide, low, high, side, over = side, kind = -1) =>
          batch.add(block(...at(s, t), way, long, wide, unit), up(low), up(high), high - low, side, over, kind);
      if (!detailed) {
        batch.add(piece, water - FOOT * vertical, top, (top - water) / vertical + FOOT, wall, slab, -1);
        box(metres / 2, 0.25, metres, 0.5, -0.1, 0.16, kerb);
        continue;
      }
      if (european) {
        furnish({ batch, at, way, box, up, top, unit, vertical, metres, deepest, pick });
        continue;
      }
      const deep = (top - water) / vertical;
      for (let s = 3; s < metres - 1; s += 4) box(s, -0.14, 1.1, 0.3, -Math.min(1.5, deep), -0.35, rubber);
      for (let s = 6; s < metres - 2; s += 12) {
        const q = at(s, 1.1);
        addBar(batch, [q[0], top, q[1]], [q[0], up(0.65), q[1]], 0.5 / unit, iron, { sides: 6, caps: "end" });
      }
      if (metres > 14) {
        const q = at(metres / 2, 2.4),
          [i, j] = [at(metres / 2, 1.5), at(metres / 2, 3.3)];
        addBar(batch, [q[0], top, q[1]], [q[0], up(5.4), q[1]], 0.2 / unit, iron, { slim: 0.7 });
        addBar(batch, [i[0], up(5.4), i[1]], [j[0], up(5.4), j[1]], 0.14 / unit, iron);
        for (const t of [1.5, 3.3]) batch.add(block(...at(metres / 2, t), way, 0.42, 0.42, unit), up(5), up(5.4), 0.4, bulb, iron, -3);
      }
      // Fish crates and nets, away from the edge.
      if (deepest < DEEP * 0.9) continue;
      for (let s = 3; s < metres - 3; s += 5.5) {
        const [x, z] = at(s, 0),
          luck = pick(x, z, 31),
          t = 3.6 + 2.6 * pick(x, z, 32);
        if (luck < 0.3) {
          const crate = crates[Math.floor(pick(x, z, 33) * crates.length)];
          for (let k = 0; k < 3; k++) box(s + k * 1.25, t + 0.2 * pick(x, z, 34 + k), 1.1, 0.8, 0, 0.45 * (1 + Math.floor(3 * pick(x, z, 37 + k))), crate);
        } else if (luck < 0.52) {
          const net = nets[Math.floor(pick(x, z, 33) * nets.length)];
          box(s, t, 3.4, 2, 0, 0.45, net);
          box(s + 0.2, t, 2.2, 1.2, 0.45, 0.85, net);
        }
      }
    }
}

/** A fishing boat of `long` metres around x, z on the water at `y`, with its bow towards u, v. */
export function addFishingBoat(batch, x, y, z, [u, v], long, { unit, vertical }) {
  if (barges) return addBoat(batch, x, y, z, [u, v], long, { unit, vertical }, pick);
  if (southern) return addLateener(batch, x, y, z, [u, v], long, { unit, vertical }, pick);
  const wide = Math.min(4.6, long * 0.29),
    boot = boots[Math.floor(pick(x, z, 41) * boots.length)],
    at = (s, t) => [x + (u * s * long - v * t * wide) / unit, z + (v * s * long + u * t * wide) / unit],
    up = (m) => y + m * vertical;
  const hull = [[-0.5, -0.42], [0.14, -0.5], [0.36, -0.32], [0.5, 0], [0.36, 0.32], [0.14, 0.5], [-0.5, 0.42]],
    trace = (share) => hull.map(([s, t]) => at(s * share, t * share));
  batch.add(trace(0.96), up(-0.3), up(0.55), 0.85, boot, boot, -1);
  batch.add(trace(1), up(0.55), up(1.35), 0.8, white, deck, -1);
  hull.forEach((q, i) => {
    const [a, b] = [at(...q), at(...hull[(i + 1) % hull.length])];
    addBar(batch, [a[0], up(1.5), a[1]], [b[0], up(1.5), b[1]], 0.3 / unit, white);
  });
  const box = (s0, s1, t, y0, y1, side, over = side, kind = -1) =>
    batch.add([at(s0, -t), at(s1, -t), at(s1, t), at(s0, t)], up(y0), up(y1), y1 - y0, side, over, kind);
  // The wheelhouse stands aft, its windows look over the bow.
  box(-0.4, -0.08, 0.31, 1.35, 3.1, white);
  box(-0.3, -0.07, 0.33, 3.1, 3.8, glass);
  box(-0.42, -0.04, 0.37, 3.8, 4, roof);
  box(0.12, 0.26, 0.2, 1.35, 1.75, boot, white); // the hatch
  const post = (s, high) => {
    const [a, b] = at(s, 0);
    addBar(batch, [a, up(1.35), b], [a, up(high), b], 0.22 / unit, iron);
    return [a, up(high), b];
  };
  const [fore, aft] = [post(0.33, 6), post(-0.45, 6.6)];
  if (long < 12) return;
  // Squid boats hang lamps between their masts.
  addBar(batch, fore, aft, 0.1 / unit, iron, { sides: 3 });
  for (let i = 1; i < 7; i++) {
    const [a, , b] = [0, 1, 2].map((k) => fore[k] + ((aft[k] - fore[k]) * i) / 7),
      h = 6 + (0.6 * i) / 7;
    batch.add(block(a, b, [u, v], 0.5, 0.5, unit), up(h - 0.75), up(h - 0.15), 0.6, bulb, bulb, -3);
  }
}

/** The boats along the `quays` as { x, z, way, long }, clear of `piers` { p, wide } and of each other. */
export function moor(quays, piers, wet, unit) {
  const boats = [],
    toPiers = (x, z) => piers.reduce((least, { p, wide }) => {
      for (let i = 1; i < p.length; i++) {
        const [[a, b], [c, d]] = [p[i - 1], p[i]],
          l2 = (c - a) ** 2 + (d - b) ** 2 || 1,
          t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l2));
        least = Math.min(least, Math.hypot(x - a - t * (c - a), z - b - t * (d - b)) * unit - wide / 2);
      }
      return least;
    }, Infinity);
  for (const { p } of quays)
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit,
        [u, v] = [(b[0] - a[0]) * (unit / l), (b[1] - a[1]) * (unit / l)];
      for (let s = 3; s < l; ) {
        const luck = pick(a[0] + s, a[1], 51),
          share = pick(a[0] + s, a[1], 52),
          long = barges ? longOf(luck, share) : 9 + 6.5 * share;
        if (s + long > l - 2) break;
        const off = (barges ? wideOf(long) / 2 : long * 0.145) + (barges ? 0.4 : 0.9),
          out = ([m, n]) => [a[0] + (u * m + v * n) / unit, a[1] + (v * m - u * n) / unit], // n metres out on the water
          middle = out([s + long / 2, off]),
          free = [0, 0.5, 1].every((k) => [0.4, 1.9].every((n) => {
            const q = out([s + k * long, off * n]);
            return wet(...q) && toPiers(...q) > CLEAR;
          }));
        if (free && luck < 0.72) {
          const turned = pick(a[0], a[1] + s, 53) < 0.35 ? -1 : 1;
          boats.push({ x: middle[0], z: middle[1], way: [u * turned, v * turned], long });
        }
        s += free ? long + 1.8 : 3;
      }
    }
  return boats;
}
