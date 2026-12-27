import * as T from "three";
import { BIKE, drawBike } from "./european-bikes.js";
import * as western from "./european-words.js";
import * as korean from "./sign-words.js";
import { european } from "./theme.js";
import { wallPen } from "./wall-pen.js";

const { goodsOf } = european ? western : korean;

// What shops put out on the pavement, by the word on their sign: boxes of fruit, buckets of
// flowers, a table below a parasol, a cart with snacks, the scooter that brings the chicken, or a board with the menu.
// All of it stands close to the wall, off the way of those who pass, and joins the mesh of the chunk.

/** Most vertices of a chunk. Phones go without. */
export const GOODS_CAP = 9000;
const tone = (hex) => new T.Color(hex);
const list = (...hexes) => hexes.map(tone);
const C = {
  wood: tone("#9a7650"), crate: list("#4f7fa0", "#5f8f5a", "#b9b2a2"), steel: tone("#8d9294"), dark: tone("#2f3437"), white: tone("#eceae2"),
  fruit: list("#c9473a", "#e0a13a", "#8fae4c", "#d8773a", "#7d4a6a", "#e2cf6a"), greens: list("#5f8a45", "#86a957", "#d8d6bc", "#c96a3a"),
  fish: list("#aebcc2", "#8fa2ab", "#c98f7d", "#d9dcd8"), dry: list("#c9a06a", "#a9794a", "#d9c08e"),
  flower: list("#d97f97", "#e6c65f", "#a58bc0", "#efe6da", "#cf5b4f"), leaf: tone("#557f46"), pot: tone("#a9674a"),
  chair: list("#3f6f9a", "#b8463a", "#4f8a62"), cloth: list("#b8463a", "#3f6f9a", "#d8a94a", "#e6e0d0"), seat: tone("#26292b"),
  snack: list("#c9472f", "#e2b04a", "#c98b4a", "#e8d9ae"), panel: list("#c9473a", "#e6c65f", "#4f8a62", "#3f6f9a", "#eae4d4"),
  paint: list("#b8392f", "#2f5f8f", "#e0dfd8", "#d59a35"), board: list("#33383b", "#7a3b32", "#2f5d4a", "#e9e4d6"), tool: list("#c9a13a", "#a9583a", "#6f7f86"),
};
const CLOTH = -4; // code of the `facade` attribute: glows a little at night, see buildingMaterial()
const noise = (x, z) => {
  const n = Math.sin(x * 91.7 + z * 247.3) * 24634.6345;
  return n - Math.floor(n);
};

/** Metres along the wall and before it that each kind needs on the ground. */
export const ROOM = { fruit: [2, 1], greens: [2, 1], fish: [2, 1], dry: [1.8, 0.9], flowers: [2, 1], table: [2.2, 2.1], cart: [2.3, 1], scooter: [2, 0.95], tools: [1.6, 0.8], menu: [0.7, 0.8], ...(european ? { bike: BIKE } : {}) };
const UNDER = 3.5; // the lowest board, in metres, under whose awning the umbrella of a cart fits
const FROM = 0.45; // metres before the wall where all of it begins, beyond the piers of the front

/**
 * Pure. The goods of the signs of a chunk as { kind, s, sign, n }, `s` metres along the wall. `free(x, z,
 * metres)` tells whether nobody walks and nothing stands around a point of the map.
 */
export function planGoods(signs, { unit, free }) {
  const placed = [];
  for (const sign of signs) {
    if (sign.upright || sign.look || sign.shut || sign.y > 5) continue; // only what is above an open door
    const { a, ux, uz, nx, nz, s: mid, wide } = sign,
      n = noise(a[0] + mid, a[1]),
      kinds = goodsOf[sign.word] ?? ["menu"];
    if (n > 0.8) continue;
    // The first that has room, at either end of the front, where the door is not.
    for (const kind of [...kinds, "menu"]) {
      if (kind === "cart" && sign.y < UNDER) continue;
      const [long, deep] = ROOM[kind],
        side = (n * 7) % 1 < 0.5 ? 1 : -1,
        s = [side, -side].map((way) => mid + way * Math.max(0, Math.max(wide, 3.6) / 2 - long / 2 - 0.1))
          .find((s) => [-0.5, 0, 0.5].every((k) => [FROM, FROM + deep].every((out) =>
            free(a[0] + ((s + k * long) * ux + out * nx) / unit, a[1] + ((s + k * long) * uz + out * nz) / unit, 0.25))));
      if (s === undefined) continue;
      placed.push({ kind, s, sign, n });
      break;
    }
  }
  return placed;
}

const draw = {
  /** Two steps of boxes with goods in them. */
  boxes({ box }, s, n, colors, crate) {
    for (const [o, y] of [[0, 0.62], [0.5, 0.3]])
      for (let i = 0; i < 3; i++) {
        const m = s + (i - 1) * 0.64;
        box(m - 0.3, m + 0.3, FROM + o, FROM + o + 0.46, 0, y, crate);
        box(m - 0.25, m + 0.25, FROM + o + 0.04, FROM + o + 0.42, y, y + 0.09, colors[Math.floor(noise(n + i, y) * colors.length)]);
      }
  },
  fruit(pen, s, n) { draw.boxes(pen, s, n, C.fruit, C.wood); },
  greens(pen, s, n) { draw.boxes(pen, s, n, C.greens, C.crate[1]); },
  fish(pen, s, n) { draw.boxes(pen, s, n, C.fish, C.crate[n < 0.4 ? 0 : 2]); },
  dry(pen, s, n) { draw.boxes(pen, s, n, C.dry, C.wood); },
  flowers({ box }, s, n) {
    for (let i = 0; i < 7; i++) {
      const m = s + (i % 4) * 0.5 - (i > 3 ? 0.5 : 0.75),
        o = FROM + (i > 3 ? 0.5 : 0),
        tall = (i > 3 ? 0.3 : 0.5) + 0.2 * noise(n, i);
      box(m - 0.13, m + 0.13, o, o + 0.26, 0, 0.28, i % 3 ? C.steel : C.pot);
      box(m - 0.2, m + 0.2, o - 0.06, o + 0.34, 0.28, 0.28 + tall, C.leaf, C.flower[Math.floor(noise(i, n) * C.flower.length)]);
    }
  },
  /** A round table is a square one from up here. */
  table({ box, quad }, s, n) {
    const o = FROM + 1,
      cloth = C.cloth[Math.floor(n * 5) % C.cloth.length],
      chair = C.chair[Math.floor(n * 13) % C.chair.length];
    box(s - 0.4, s + 0.4, o - 0.4, o + 0.4, 0.68, 0.74, C.white, C.white, { back: true });
    box(s - 0.03, s + 0.03, o - 0.03, o + 0.03, 0, 2.3, C.steel, C.steel, { back: true });
    for (const [u, v] of [[0.8, 0], [-0.8, 0], [0, 0.75]]) box(s + u - 0.19, s + u + 0.19, o + v - 0.19, o + v + 0.19, 0, 0.44, chair, chair, { back: true });
    // The parasol: four slopes that meet above the table.
    const [r, low, high] = [1.02, 1.95, 2.5];
    const top = [s, o, high],
      rim = [[s + r, o + r, low], [s - r, o + r, low], [s - r, o - r, low], [s + r, o - r, low]];
    rim.forEach((p, i) => { for (const way of [1, -1]) quad([p, rim[(i + 1) % 4], top, top], [0, way, 0], i % 2 ? cloth : cloth.clone().lerp(C.white, 0.25), CLOTH); });
  },
  /** A cart of steel on two wheels with trays of snacks and an umbrella of many colours. */
  cart({ box, quad }, s, n) {
    const o = FROM + 0.52;
    for (const m of [-0.55, 0.55]) box(s + m - 0.2, s + m + 0.2, o - 0.44, o + 0.44, 0, 0.26, C.dark, C.dark, { back: true });
    box(s - 0.9, s + 0.9, o - 0.4, o + 0.4, 0.2, 0.55, C.steel, C.white, { back: true });
    for (let i = 0; i < 4; i++) {
      const m = s - 0.64 + i * 0.43;
      box(m - 0.18, m + 0.18, o - 0.02, o + 0.34, 0.55, 0.62 + 0.05 * noise(i, n), C.snack[Math.floor(noise(n, i * 3.7) * C.snack.length)], undefined, { back: true });
    }
    // A pot that steams, and the seat of the cook.
    box(s - 0.72, s - 0.3, o - 0.34, o - 0.08, 0.55, 0.72, C.steel, C.snack[1], { back: true });
    box(s + 1, s + 1.14, o - 0.2, o + 0.1, 0, 0.3, C.chair[0], C.chair[0], { back: true });
    box(s - 0.03, s + 0.03, o - 0.03, o + 0.03, 0.55, 2.1, C.steel, C.steel, { back: true });
    const [r, low, high] = [0.92, 1.75, 2.2], // it reaches over the heads of those who pass, 1.51 m as they are drawn
      flat = 0.8,
      rim = Array.from({ length: 8 }, (_, i) => [s - r * Math.sin((i * Math.PI) / 4), o + flat * r * Math.cos((i * Math.PI) / 4), low]),
      first = Math.floor(n * 40);
    rim.forEach((p, i) => { for (const way of [1, -1]) quad([p, rim[(i + 1) % 8], [s, o, high], [s, o, high]], [0, way, 0], C.panel[(first + i) % C.panel.length], CLOTH); });
  },
  /** It stands along the wall, with a box behind the seat. */
  scooter({ box }, s, n) {
    const o = FROM + 0.42,
      paint = C.paint[Math.floor(n * 11) % C.paint.length],
      part = (s0, s1, half, y0, y1, color, lid) => box(s + s0, s + s1, o - half, o + half, y0, y1, color, lid, { back: true });
    for (const m of [-0.62, 0.62]) part(m - 0.24, m + 0.24, 0.06, 0, 0.46, C.dark);
    part(-0.85, 0.02, 0.17, 0.3, 0.66, paint);
    part(-0.2, 0.55, 0.15, 0.24, 0.34, C.dark);
    part(0.42, 0.6, 0.18, 0.3, 0.98, paint);
    part(0.42, 0.5, 0.34, 0.98, 1.06, C.dark);
    part(-0.4, 0.05, 0.16, 0.66, 0.78, C.seat);
    part(-0.95, -0.42, 0.24, 0.72, 1.18, C.paint[Math.floor(n * 29) % C.paint.length], C.white);
  },
  tools({ box }, s, n) {
    for (let i = 0; i < 4; i++) {
      const m = s - 0.6 + i * 0.4,
        color = C.tool[Math.floor(noise(n, i) * C.tool.length)];
      if (i < 2) box(m - 0.18, m + 0.18, FROM, FROM + 0.45, 0, 0.35 + 0.35 * noise(i, n), color);
      else for (let k = 0; k < 2; k++) box(m - 0.12 + k * 0.17, m - 0.06 + k * 0.17, FROM - 0.1, FROM - 0.02, 0, 1.4 + 0.3 * noise(k, n + i), C.steel);
    }
  },
  /** Two boards that lean against each other. */
  menu({ box, quad }, s, n, _, { nx, nz }) {
    const face = C.board[Math.floor(n * 17) % C.board.length],
      line = face === C.board[3] ? C.dark : C.white;
    box(s - 0.27, s + 0.27, FROM + 0.38, FROM + 0.42, 0, 0.92, face, C.wood, { lean: -0.16, back: true });
    box(s - 0.27, s + 0.27, FROM + 0.02, FROM + 0.06, 0, 0.92, face, C.wood, { lean: 0.16, back: true });
    for (let i = 0; i < 3; i++) {
      const [y, half] = [0.68 - i * 0.18, i ? 0.17 : 0.2],
        out = (h) => FROM + 0.44 - (0.16 * h) / 0.92;
      quad([[s + half, out(y), y], [s - half, out(y), y], [s - half, out(y + 0.07), y + 0.07], [s + half, out(y + 0.07), y + 0.07]], [nx, 0, nz], line);
    }
  },
};

/** The scooter alone, with a pen at any wall. */
export const drawScooter = (pen, s, n) => draw.scooter(pen, s, n);
const spotOf = ({ s, sign: { a, ux, uz, nx, nz } }, unit) => (along, out) => [a[0] + ((s + along) * ux + out * nx) / unit, a[1] + ((s + along) * uz + out * nz) / unit];
/** The height on which something stands, or null where it would slide down the hill. */
export function footOf(item, { unit, vertical, level }) {
  const [long, deep] = ROOM[item.kind],
    spot = spotOf(item, unit),
    heights = [-0.5, 0.5].flatMap((k) => [FROM, FROM + deep].map((out) => level(...spot(k * long, out))));
  return Math.max(...heights) - Math.min(...heights) > 0.3 * vertical ? null : Math.max(...heights);
}

/**
 * Draws them into a `batch` of region.js. `level(x, z)` is the height of the pavement. Returns what
 * was drawn as { x, z, radius } in units and metres, for whoever comes after.
 */
export function addGoods(batch, goods, { unit, vertical, level }) {
  const start = batch.position.length,
    drawn = [];
  for (const item of goods) {
    if ((batch.position.length - start) / 3 > GOODS_CAP) break;
    const { kind, s, sign, n } = item,
      [long, deep] = ROOM[kind],
      foot = footOf(item, { unit, vertical, level });
    if (foot === null) continue;
    const wall = { ...sign, foot };
    if (kind === "bike") drawBike(batch, wall, s, FROM + 0.36, n, { unit, vertical });
    else draw[kind](wallPen(batch, wall, { unit, vertical }), s, n, undefined, sign);
    const [x, z] = spotOf(item, unit)(0, FROM + deep / 2);
    drawn.push({ kind, x, z, radius: Math.hypot(long, deep) / 2 });
  }
  return drawn;
}
