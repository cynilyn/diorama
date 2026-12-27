import * as T from "three";
import { wallPen } from "../wall-pen.js";
import { towerHeight } from "./facades.js";

// What the tenants of old Hong Kong blocks hang outside their windows: box air conditioners on
// brackets, tin canopies, washing on racks, steel cages with plants, rooms built out over the
// street and the drains that run down the back. All of it joins the mesh of the chunk.

/** Most vertices of a chunk. Phones go without. */
export const WALL_CAP = 60000;
/** Most vertices of one thing of each kind, so that the budget is known before anything is drawn. */
const COST = { cooler: 24, canopy: 12, washing: 64, cage: 120, room: 40, drain: 16, branch: 8, gate: 48, bills: 48, roller: 48 };
/** Metres between the poles of a scaffold and between its bars, and how far out it stands. */
const POLES = { apart: 1.9, storey: 2.2, out: 1.15 };
const scaffoldOf = ({ half, y0, y1 }) => [Math.max(2, Math.round((2 * half) / POLES.apart)), Math.max(2, Math.round((y1 - y0) / POLES.storey))];
const costOf = (thing) => {
  if (thing.kind !== "scaffold") return COST[thing.kind];
  const [across, up] = scaffoldOf(thing);
  return 32 * (across + 1) + 16 * (up + 1) + 8 * across * up;
};
const tone = (hex) => new T.Color(hex);
const C = {
  bamboo: tone("#c9a45c"), tie: tone("#a07c3c"), net: ["#4f9b6b", "#5aa877", "#468d60"].map(tone),
  cooler: ["#e9e6da", "#d9d5c7", "#c9c2b0", "#dfe3e0"].map(tone),
  grille: tone("#6a6f6e"), rust: tone("#8d6a50"),
  tin: ["#5e8f80", "#a7aca8", "#8b5a44", "#5b7fa0", "#c8c3b4"].map(tone),
  steel: tone("#9aa5a4"), leaf: ["#4f8a45", "#6da252", "#3f7447"].map(tone), pot: tone("#a55f43"),
  cloth: ["#f3efe4", "#4f7fb3", "#d4574a", "#efc04f", "#7fb29b", "#e8a3ae", "#38506e", "#f6f3ea"].map(tone),
  room: ["#7fa99b", "#d9d2bd", "#b9c4c4", "#c79a7e", "#8fa7bb"].map(tone), pane: tone("#32505c"), lid: tone("#8b8f8a"),
  gate: ["#3f6f63", "#7c8a8c", "#8a4a3c", "#4b6782"].map(tone), dark: tone("#23302f"), frame: tone("#b8b4a6"), glow: tone("#ffe2a3"),
  bill: ["#f6e8c8", "#d9423a", "#f0c23f", "#f5f2ea", "#3f8f86", "#e98a3c", "#335f94"].map(tone),
  drain: ["#d8d1c0", "#b86f5c", "#8f9a99", "#e6ddca"].map(tone),
};
const noise = (x, z) => {
  const n = Math.sin(x * 113.5 + z * 271.9) * 43758.5453;
  return n - Math.floor(n);
};
const pick = (list, n) => list[Math.floor(n * list.length) % list.length];

/**
 * Pure. What hangs on one house, in metres along its walls: { side, kind, s, half, y0, y1, out, n }, where `n` is a chance
 * of its own. `house` has x, z, `metres` from its lowest floor to the roof, `front`, the height of its shop fronts or 0,
 * `floors` above these, `glass` for towers behind a curtain wall and `sides` as { length, street, shops, low, free(s, half, out, y0, y1) },
 * where `shops` tells whether the shader paints shop fronts there, and `low` how far the pavement lies below that floor.
 */
export function planWalls({ x, z, metres, front, floors, glass, sides }) {
  const found = [];
  const tower = metres > towerHeight,
    storey = (metres - front) / floors,
    // Some blocks were done up lately and others never.
    worn = 0.35 + 0.65 * noise(x, z),
    wrapped = !tower && metres > 12 && noise(z * 3, x * 5) < 0.09; // for repairs, with nothing outside the windows meanwhile
  sides.forEach(({ length, street, shops, low = 0, free }, side) => {
    if (length < 1.9) return;
    const bays = Math.max(1, Math.floor(length / (tower ? 2.85 : 3.15) + 0.5)),
      bay = length / bays;
    const add = (kind, s, half, y0, y1, out, n) => {
      if (y1 > metres - 0.2 || s - half < 0.05 || s + half > length - 0.05 || !free(s, half, out, y0, y1)) return false;
      found.push({ side, kind, s, half, y0, y1, out, n });
      return true;
    };
    // The stairs to the homes, bills and shutters where no shop is.
    if (front && !shops) {
      const rooms = Math.max(1, Math.floor(length / 3.2));
      for (let k = 0; k < rooms; k++) {
        const n = noise(x * 5 + k * 3, z * 2 + side), s = ((k + 0.5) / rooms) * length, room = length / rooms / 2 - 0.12;
        if (n < 0.24) add("gate", s, 0.72, 0.05 - low, 3 - low, 0.3, noise(k, z));
        else if (n < 0.62) add("bills", s, Math.min(1.35, room), 0.55 - low, 2.7 - low, 0.08, noise(z, k + x));
        else if (n < 0.9) add("roller", s, Math.min(1.4, room), 0.05 - low, 2.75 - low, 0.3, noise(z + 3, k + x));
      }
    }
    if (glass) return;
    if (wrapped && street) {
      // It begins on the canopy, or on the first floor above the signs that reach out there.
      const o = { side, kind: "scaffold", s: length / 2, half: length / 2 - 0.1, y1: metres + 1.4, out: POLES.out + 0.15, n: noise(z, x + side) },
        first = Array.from({ length: Math.max(0, floors - 1) }, (_, floor) => front + floor * storey + 0.35).find((y0) => free(o.s, o.half, o.out, y0, o.y1));
      if (first !== undefined) {
        found.push({ ...o, y0: first });
        return;
      }
    }
    if (length < 2.4) return;
    for (let k = 0; k < bays; k++) {
      const mid = (k + 0.5) * bay,
        own = noise(x * 3 + side * 17 + k, z * 5);
      for (let floor = 0; floor < floors; floor++) {
        const base = front + floor * storey,
          n = noise(x * 7 + k * 3 + side * 11, z * 3 + floor * 1.7),
          m = noise(z * 5 + floor, x * 2 + k * 7 + side);
        if (tower) {
          // The coolers of a tower stand below each other, as the ledges for them were built with it.
          if (own < 0.62 && n < 0.8) add("cooler", mid + (own < 0.31 ? -0.2 : 0.2) * bay, 0.36, base + 0.1, base + 0.62, 0.55, m);
          else if (n > 0.9) add("washing", mid, Math.min(1.05, bay * 0.4), base + storey * 0.1, base + storey * 0.46, 0.85, m);
          continue;
        }
        const high = base + storey * 0.9;
        // Large things first, as they take all of their bay.
        if (n < 0.085 * worn && floor > 0 && add("room", mid, bay * 0.47, base + 0.05, high, 1, m)) continue;
        if (n > 1 - 0.1 * worn && add("cage", mid, bay * 0.42, base + storey * 0.22, base + storey * 0.8, 0.85, m)) continue;
        if (n > 0.7 && n < 0.7 + 0.13 * worn) add("washing", mid, Math.min(1.25, bay * 0.42), base + storey * 0.1, base + storey * 0.5, 1.05, m);
        else if (m < 0.3 + 0.42 * worn) add("cooler", (k + (own < 0.5 ? 0.24 : 0.76)) * bay, 0.36, base + 0.72, base + 1.22, 0.62, n);
        if (n > 0.2 && n < 0.2 + 0.3 * worn) add("canopy", mid, bay * 0.45, high - 0.3, high, 0.75, m);
      }
    }
    // Drains run past every floor and take the branches of the kitchens. The street sees one at most.
    const lines = street ? (noise(z + side, x) < 0.4 ? 1 : 0) : Math.min(3, Math.floor(length / 5));
    for (let i = 0; i < lines; i++) {
      const s = street ? length - 0.3 : ((i + 0.5) / lines) * length + 0.3,
        n = noise(x + i * 5, z + side);
      if (!add("drain", s, 0.08, street ? front : 0.1 - low, metres - 0.25, 0.22, n)) continue;
      if (!street) for (let floor = 1; floor < floors; floor += 2) add("branch", s - 0.6, 0.55, front + floor * storey + 0.05, front + floor * storey + 0.17, 0.2, n);
    }
  });
  return found;
}

/** Draws them into a `batch` of region.js, and returns how many vertices that took. `sides` are walls as in wallPen(). */
export function addWalls(batch, sides, things, { unit, vertical, most = Infinity }) {
  const start = batch.position.length / 3,
    used = () => batch.position.length / 3 - start;
  for (const thing of things) {
    const { side, kind, s, half, y0, y1, out, n } = thing;
    if (used() + costOf(thing) > most) continue;
    const { nx, nz, ux, uz } = sides[side],
      { box, quad } = wallPen(batch, sides[side], { unit, vertical }),
      ahead = [nx, 0, nz], back = [-nx, 0, -nz],
      [a, b] = [s - half, s + half];
    if (kind === "cooler") {
      box(a, b, 0, out, y0, y1, n > 0.86 ? C.rust : pick(C.cooler, n * 7 % 1));
      quad([[b - 0.07, out + 0.01, y0 + 0.07], [a + 0.24, out + 0.01, y0 + 0.07], [a + 0.24, out + 0.01, y1 - 0.07], [b - 0.07, out + 0.01, y1 - 0.07]], ahead, C.grille);
      quad([[a, out, y0 - 0.02], [b, out, y0 - 0.02], [b, 0, y0 - 0.02], [a, 0, y0 - 0.02]], [0, -1, 0], C.grille);
    } else if (kind === "canopy") {
      const color = pick(C.tin, n), low = color.clone().multiplyScalar(0.7);
      quad([[b, out, y0], [a, out, y0], [a, 0, y1], [b, 0, y1]], [nx * 0.35, 0.94, nz * 0.35], color);
      quad([[a, out, y0], [b, out, y0], [b, 0, y1], [a, 0, y1]], [nx * -0.35, -0.94, nz * -0.35], low);
      quad([[b, out, y0 - 0.09], [a, out, y0 - 0.09], [a, out, y0], [b, out, y0]], ahead, low);
    } else if (kind === "washing") {
      for (const q of [a, b - 0.05]) box(q, q + 0.05, 0, out, y1, y1 + 0.05, C.steel);
      const pieces = half > 1 ? 4 : 3, step = (b - a - 0.1) / pieces;
      for (let i = 0; i < pieces; i++) {
        const from = a + 0.08 + i * step, to = from + step * (0.62 + 0.3 * noise(n * 9, i)),
          hem = y1 - (y1 - y0) * (0.55 + 0.45 * noise(i, n * 5)), o = out - 0.04, color = pick(C.cloth, noise(n * 31, i * 3));
        quad([[to, o, hem], [from, o, hem], [from, o, y1 + 0.02], [to, o, y1 + 0.02]], ahead, color);
        quad([[from, o - 0.01, hem], [to, o - 0.01, hem], [to, o - 0.01, y1 + 0.02], [from, o - 0.01, y1 + 0.02]], back, color);
      }
    } else if (kind === "cage") {
      box(a, b, 0, out, y0 - 0.08, y0, C.steel);
      quad([[a, out, y0 - 0.08], [b, out, y0 - 0.08], [b, 0, y0 - 0.08], [a, 0, y0 - 0.08]], [0, -1, 0], C.grille);
      box(a, b, 0, out, y1, y1 + 0.07, pick(C.tin, n));
      for (let i = 0; i < 4; i++) {
        const q = a + (i / 3) * (b - a - 0.05);
        quad([[q + 0.05, out, y0], [q, out, y0], [q, out, y1], [q + 0.05, out, y1]], ahead, C.steel);
      }
      quad([[b, out, (y0 + y1) / 2], [a, out, (y0 + y1) / 2], [a, out, (y0 + y1) / 2 + 0.05], [b, out, (y0 + y1) / 2 + 0.05]], ahead, C.steel);
      for (let i = 0; i < 2; i++) {
        const q = a + 0.35 + i * (b - a) * 0.5, tall = 0.35 + 0.5 * noise(n * 13, i);
        box(q, q + 0.4, 0.3, out - 0.15, y0, y0 + 0.2, C.pot);
        box(q - 0.1, q + 0.5, 0.2, out - 0.05, y0 + 0.2, Math.min(y1 - 0.05, y0 + 0.2 + tall), pick(C.leaf, noise(i, n * 3)));
      }
    } else if (kind === "scaffold") {
      // Bamboo poles tied to each other, with green nets over most of it.
      const [across, up] = scaffoldOf(thing), o = POLES.out, step = (b - a) / across, rise = (y1 - y0) / up;
      for (let i = 0; i <= across; i++) {
        const q = a + i * step;
        box(q - 0.05, q + 0.05, o, o + 0.1, y0, y1, C.bamboo);
        box(q - 0.04, q + 0.04, 0.35, 0.43, y0, y1 - 1.6, C.tie);
      }
      for (let j = 0; j <= up; j++) box(a - 0.25, b + 0.25, o + 0.1, o + 0.17, y0 + j * rise - 0.05, y0 + j * rise + 0.04, C.bamboo);
      for (let i = 0; i < across; i++) for (let j = 0; j < up; j++) {
        if (noise(Math.floor(i / 2) + n * 9, j * 1.3 + n) < 0.3) continue;
        const [l, r, low, high] = [a + i * step + 0.03, a + (i + 1) * step - 0.03, y0 + j * rise + 0.06, y0 + (j + 1) * rise - 0.07], net = C.net[(i * 2 + j) % 3];
        quad([[r, o + 0.04, low], [l, o + 0.04, low], [l, o + 0.04, high], [r, o + 0.04, high]], ahead, net);
        quad([[l, o + 0.03, low], [r, o + 0.03, low], [r, o + 0.03, high], [l, o + 0.03, high]], back, net);
      }
    } else if (kind === "room") {
      const color = pick(C.room, n);
      box(a, b, 0, out, y0, y1, color, C.lid);
      quad([[a, out, y0], [b, out, y0], [b, 0, y0], [a, 0, y0]], [0, -1, 0], color.clone().multiplyScalar(0.5));
      // Sashes all along the front, in three parts, and one to each side.
      const [low, high] = [y0 + (y1 - y0) * 0.4, y1 - 0.22], step = (b - a - 0.12) / 3;
      for (let i = 0; i < 3; i++) {
        const from = a + 0.1 + i * step, to = from + step - 0.08;
        quad([[to, out + 0.02, low], [from, out + 0.02, low], [from, out + 0.02, high], [to, out + 0.02, high]], ahead, C.pane, noise(n * 17, i) < 0.4 ? -3 : -1);
      }
      quad([[b + 0.02, 0.15, low], [b + 0.02, out - 0.12, low], [b + 0.02, out - 0.12, high], [b + 0.02, 0.15, high]], [ux, 0, uz], C.pane);
      quad([[a - 0.02, out - 0.12, low], [a - 0.02, 0.15, low], [a - 0.02, 0.15, high], [a - 0.02, out - 0.12, high]], [-ux, 0, -uz], C.pane);
    } else if (kind === "gate" || kind === "roller") {
      // A steel gate or a shutter in a frame. Above a gate shines the number of the house.
      const color = pick(C.gate, n), roller = kind === "roller", bars = roller ? 7 : 6,
        plate = (s0, s1, o, low, high, paint, code) => quad([[s1, o, low], [s0, o, low], [s0, o, high], [s1, o, high]], ahead, paint, code);
      box(a, b, 0, 0.12, y1 - 0.25, y1, roller ? pick(C.bill, n * 3 % 1) : C.frame);
      plate(a, b, 0.03, y0, y1 - 0.25, roller ? color : C.dark);
      for (let i = 0; i < bars; i++) {
        const k = i / bars;
        if (roller) plate(a + 0.06, b - 0.06, 0.05, y0 + 0.1 + k * (y1 - y0 - 0.45), y0 + 0.28 + k * (y1 - y0 - 0.45), color.clone().multiplyScalar(1.25));
        else plate(a + 0.08 + k * (b - a - 0.1), a + 0.15 + k * (b - a - 0.1), 0.07, y0, y1 - 0.3, color);
      }
      if (!roller) plate(s - 0.22, s + 0.22, 0.14, y1 - 0.22, y1 - 0.03, C.glow, -3);
    } else if (kind === "bills") {
      for (let i = 0; i < 12; i++) {
        const w = 0.12 + 0.15 * noise(i, n * 7), h = 0.16 + 0.17 * noise(n * 5, i), u = a + w + (b - a - 2 * w) * noise(i * 3, n), v = y0 + h + (y1 - y0 - 2 * h) * noise(n * 3, i * 5);
        quad([[u + w, 0.02 + i * 0.004, v - h], [u - w, 0.02 + i * 0.004, v - h], [u - w, 0.02 + i * 0.004, v + h], [u + w, 0.02 + i * 0.004, v + h]], ahead, pick(C.bill, noise(i, n * 11)));
      }
    } else {
      const color = pick(C.drain, n);
      if (kind === "drain") box(a, b, 0.04, out, y0, y1, color);
      else quad([[b, out - 0.04, y0], [a, out - 0.04, y0], [a, out - 0.04, y1], [b, out - 0.04, y1]], ahead, color), quad([[b, out - 0.04, y1], [a, out - 0.04, y1], [a, 0, y1], [b, 0, y1]], [0, 1, 0], color);
    }
  }
  return used();
}
