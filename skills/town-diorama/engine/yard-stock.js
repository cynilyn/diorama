// What stands about on the open ground that the map leaves empty: containers, pallets, drums, pipes, a
// fork-lift and a lorry in the yards of works, small trucks, barrows and piles of goods beside the halls
// of markets, and rolls of straw in white film, a shelter on posts, a
// power tiller and a scarecrow at the edge of the fields. All of it is invented and keeps clear of what
// the map has. The fields of a European town have things of their own, see european-fields.js. It joins the mesh of a chunk. Lengths are in metres, points in map units.

import { alpine, european } from "./theme.js";
import { Color } from "three";
import { addBar } from "./bars.js";
import { inside } from "./block-paving.js";
import { AT_ROADS, drawField, onPlot } from "./european-fields.js";
import { closestOn } from "./closest-on.js";
import { CLAD } from "./known-places.js";
import { FIELD, fieldPlots } from "./land-detail.js";
import { pavementOf } from "./road-metres.js";
import { FINISH } from "./roof-finish.js";

const SOLID = -1,
  SLOT = [14, 7], // metres of the grid in which a yard is stocked
  AISLE = 3, // every third row stays open for lorries
  FULL = 0.72, // share of the slots in use
  EDGE = 1.5, // metres from the border of the ground
  STEEP = 0.5, // metres of fall below one of them
  STEP = 9, // metres along a road between two places at a field
  FEW = european ? 0.12 : 0.22, // share of them in use
  PLOT = [38, 30], // metres of the grid in which the fields themselves are looked at
  SOME = 0.42; // share of it in use
/** Half the length and the width that each takes, and its share among those of its list. */
export const YARD = european ? { stack: [3, 2.2, 30], logs: [2.4, 1.1, 22], bricks: [3, 1.7, 20], barrels: [1.7, 1.5, 14], wagon: [3.4, 1.2, 14] } : { containers: [6.6, 2.8, 22], pallets: [3, 2.2, 28], drums: [1.7, 1.5, 14], pipes: [3.4, 1.5, 14], forklift: [2.2, 1.2, 9], lorry: [4.3, 1.6, 13] };
const SMALL = european ? ["barrels", YARD.barrels] : ["pallets", YARD.pallets];
export const FARM = european ? AT_ROADS : { bales: [4.6, 1, 12], shelter: [2.1, 2.1, 14], tiller: [2.4, 1.1, 22], scarecrow: [1, 0.8, 14] };
/** And out on the fields, where white herons look for frogs. Rolls of straw lie there in autumn only, when the trees are no longer green. */
export const PLOTS = european ? {} : { herons: [4.5, 3.5, 60], scarecrow: [1, 0.8, 18] };
/** Metres to the next one of the same kind. A village has a few of them, and not a row. */
const APART = { bales: 40, shelter: 90, tiller: 80, scarecrow: 60 };
/** Beside and behind a market, where the goods come in. */
export const MARKET = { truck: [2.6, 0.95, 24], crates: [1.7, 1, 28], nets: [1.4, 0.75, 20], barrow: [1.4, 0.5, 14], mopeds: [1, 1.5, 14] };
const BESIDE = [4.3, 8.6], // metres from the wall of a market to the rows of them. Before that people look at the stalls
  PLACE = 5.6, // metres along the wall for each
  DOOR = 3.4, // on both sides of the way in at the end of the hall
  LADEN = 0.8, // share of the places in use
  TRUCKS = 2, // at one market
  LONG = 30, // metres of a hall for the second one
  SAME = 1e-6; // map units between two outlines of the same wall
/** Where the way in is at the end of a market hall, in metres along that wall, or null. known-detail.js draws it there. */
export const endDoor = (l, longest) => (l >= 14 && l < 0.7 * longest ? l / 2 : null);

/** The land on which they stand. Whatever else is drawn on top of it, such as a burial ground, stays free. */
const stocked = new Set(["industrial", "farmland"]);

const paint = (list) => list.map((hex) => new Color(hex));
const boxes = paint(["#8d4a3c", "#3f6880", "#5d7a62", "#b0703f", "#8f9698", "#c9c4b4"]),
  drums = paint(["#35607f", "#4c7a5c", "#a8643c"]),
  loads = paint(["#c9b48c", "#d9d5c8", "#a9bccb", "#b79468"]),
  cabs = paint(["#e3e4df", "#4f7391", "#6d8f86"]),
  shirts = paint(["#a8553f", "#4f6d86", "#c49a4f"]),
  trucks = paint(["#4a6f94", "#e6e6e0", "#e6e6e0", "#5f7f74"]),
  planks = paint(["#b08a5a", "#9c7649", "#c2a06e", "#8a6640"]),
  clays = paint(["#a55a42", "#b4664a", "#8f4a38"]),
  mopeds = paint(["#a8483a", "#3f5f7c", "#4c6b54", "#d8d5ca"]),
  crates = paint(["#4f7fa0", "#5f8f5a", "#c9a56c", "#d9d5c8", "#b5533f"]),
  produce = paint(["#c9473a", "#e0a13a", "#86a957", "#d8d6bc", "#d8773a"]),
  nets = paint(["#dd8448", "#c25560", "#e0b257"]),
  [timber, steel, dark, tyre, film, film2, straw, orange, red, glass, tarp, roof] = paint([
    "#9b7a52", "#9aa1a1", "#454c4f", "#26292b", "#eceee8", "#dfe5da", "#c2a868", "#d0873a", "#a8483a", "#566c78", "#5b7f6a", "#5f7f92"]);
const [roll, roll2] = european ? paint(["#e8cf83", "#dcbf6e"]) : [film, film2];
const ROLL = european ? 0.85 : 0.62; // metres from the middle to the rim of one out on the field
const ALP = [46, 40], // metres from one pasture between chalets to the next
  GRAZED = 0.6, // of the places for one, where there is room
  ALPS = [[15, 11], [11, 8.5]], // half of its size: the first that fits
  GATE = 2, // metres from one fence to the next, at least
  HILLY = 0.45; // metres that such a pasture rises on each metre, at most
/** Whether two of the stock are less than some metres apart, by their true outlines. `half`, u and v are as in planStock(). */
export function crowd(a, b, unit, metres = 0) {
  const [dx, dz] = [(b.x - a.x) * unit, (b.z - a.z) * unit];
  // Two rectangles are apart if a line along one of their sides has them on both sides.
  return [[a.u, a.v], [-a.v, a.u], [b.u, b.v], [-b.v, b.u]].every(([s, t]) => {
    const reach = ({ u, v, half: [along, across] }) => along * Math.abs(u * s + v * t) + across * Math.abs(u * t - v * s);
    return Math.abs(dx * s + dz * t) < reach(a) + reach(b) + metres;
  });
}
const hash = (x, z, salt) => {
  const n = Math.sin(x * 157.31 + z * 269.77 + salt * 41.13) * 43758.5453;
  return n - Math.floor(n);
};
function choose(kinds, n) {
  let left = n * Object.values(kinds).reduce((sum, [, , share]) => sum + share, 0);
  return Object.keys(kinds).find((kind) => (left -= kinds[kind][2]) < 0) ?? Object.keys(kinds)[0];
}

/** Tells for an area of `areas` whether a point is on its ground and not on another area that is drawn on it. */
export function ownGround(areas) {
  const others = areas.filter(({ kind }) => !stocked.has(kind));
  return ({ rings, box: [x0, x1, z0, z1] }) => {
    const above = others.filter(({ box: b }) => b[0] < x1 && b[1] > x0 && b[2] < z1 && b[3] > z0).map((o) => o.rings).filter((o) => o !== rings);
    return (q) => inside(rings, q) && !above.some((o) => inside(o, q));
  };
}

/**
 * Where they go: { kind, x, z, u, v, half: [along, across], seed } each. `areas` are { kind, rings, box }, of which
 * the industrial ones are stocked as yards along the grid at `angleOf(rings)`, and the fields along `roads`.
 * `markets` are { sides, front } each, the walls as sidesOf() has them. `free(x, z, metres)` tells where nothing
 * else is, and `ground` is only asked for the slope. `wetOf(rings)` tells where a field is under water: only herons stand there.
 */
export function planStock(areas, roads, { unit, vertical, ground, angleOf, free, wetOf = () => () => false, markets = [] }) {
  const stock = [],
    groundOf = ownGround(areas);
  /** `planned` ones have a plot for themselves, which they fill, and follow the ground. */
  function put(kind, [along, across], x, z, u, v, within, planned = false) {
    const at = (s, t) => [x + (u * s - v * t) / unit, z + (v * s + u * t) / unit],
      steps = (half, least) => {
        const n = planned ? Math.max(least, Math.ceil(half / 1.6)) : least;
        return Array.from({ length: n + 1 }, (_, i) => (2 * i) / n - 1);
      },
      spots = (planned ? steps(along, 3) : [-1, -0.33, 0.33, 1]).flatMap((s) => steps(across, 2).map((t) => at(s * along, t * across)));
    if (!within([...[-1, 1].flatMap((s) => [-1, 1].map((t) => at(s * (along + EDGE), t * (across + EDGE))))])) return false;
    if (!spots.every((q) => free(...q, 0.8))) return false;
    if (!within(spots)) return false;
    const levels = spots.map((q) => ground(...q));
    if (planned) {
      stock.push({ kind, x, z, u, v, half: [along, across], seed: hash(x, z, 9) });
      return true;
    }
    if (kind !== "herons" && Math.max(...levels) - Math.min(...levels) > STEEP * vertical) return false;
    if (APART[kind] && stock.some((o) => o.kind === kind && Math.hypot(o.x - x, o.z - z) * unit < APART[kind])) return false;
    // They were found one by one, so few are near.
    if (stock.some((o) => Math.hypot(o.x - x, o.z - z) * unit < Math.hypot(...o.half) + Math.hypot(along, across) * 0.75)) return false;
    stock.push({ kind, x, z, u, v, half: [along, across], seed: hash(x, z, 9) });
    return true;
  }
  for (const { sides, front } of markets) {
    const facing = sides.findIndex(({ a }) => Math.hypot(a.x - front.a.x, a.y - front.a.y) < SAME);
    if (facing < 0) continue; // better nothing than a truck before the way in
    const longest = Math.max(...sides.map(({ l }) => l)) * unit,
      places = sides.filter((_, i) => i !== facing).flatMap((side) => {
        const l = side.l * unit,
          count = Math.floor(l / PLACE),
          door = endDoor(l, longest);
        return BESIDE.flatMap((from) => Array.from({ length: count }, (_, i) => ({ side, from, door, s: ((i + 0.5) / count) * l })));
      }),
      seedOf = ({ side: { a, ux, uz }, from, s }, salt) => hash(a.x + (s * ux) / unit, a.y + (s * uz + from) / unit, salt);
    const lay = ({ side: { a, ux, uz, nx, nz }, from, door, s }, name) => {
      const [along, across] = MARKET[name],
        o = from + across;
      return (door === null || Math.abs(s - door) >= along + DOOR) &&
        put(name, MARKET[name], a.x + (s * ux + o * nx) / unit, a.y + (s * uz + o * nz) / unit, ux, uz, () => true);
    };
    const before = stock.length,
      trucksOf = () => stock.slice(before).filter(({ kind }) => kind === "truck").length;
    // One truck comes first, as it needs the most room. Where another one has none, something smaller may.
    [...places].sort((p, q) => seedOf(p, 19) - seedOf(q, 19)).some((place) => lay(place, "truck"));
    for (const place of places)
      if (seedOf(place, 17) <= LADEN) [...new Set([choose(MARKET, seedOf(place, 18)), "crates", "nets"])].filter((name) => name !== "truck" || trucksOf() < (longest < LONG ? 1 : TRUCKS)).some((name) => lay(place, name));
  }
  for (const area of areas) {
    const { kind, rings, box: [x0, x1, z0, z1] } = area;
    if (kind !== "industrial") continue;
    const own = groundOf(area),
      angle = angleOf(rings),
      [u, v] = [Math.cos(angle), Math.sin(angle)],
      within = (list) => list.every(own),
      corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [(x * u + z * v) * unit, (z * u - x * v) * unit]),
      [from, to] = [Math.min, Math.max].map((pick) => [0, 1].map((k) => pick(...corners.map((q) => q[k]))));
    for (let i = Math.floor(from[0] / SLOT[0]); i * SLOT[0] < to[0]; i++)
      for (let j = Math.floor(from[1] / SLOT[1]); j * SLOT[1] < to[1]; j++) {
        if (((j % AISLE) + AISLE) % AISLE === 1 || hash(i, j, 1) > FULL) continue;
        const [s, t] = [(i + 0.5 + 0.2 * (hash(i, j, 2) - 0.5)) * SLOT[0], (j + 0.5) * SLOT[1]],
          name = choose(YARD, hash(i, j, 3)),
          x = (s * u - t * v) / unit,
          z = (s * v + t * u) / unit;
        // Where there is no room for the larger ones, a few pallets still fit.
        if (!put(name, YARD[name], x, z, u, v, within) && YARD[name][0] > SMALL[1][0]) put(...SMALL, x, z, u, v, within);
      }
  }
  const fields = areas.filter(({ kind }) => kind === "farmland");
  for (const field of fields) {
    const { rings, box: [x0, x1, z0, z1] } = field,
      own = groundOf(field),
      wet = wetOf(rings),
      angle = angleOf(rings),
      [u, v] = [Math.cos(angle), Math.sin(angle)];
    if (european) {
      const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => [(x * u + z * v) * unit, (z * u - x * v) * unit]),
        [from, to] = [Math.min, Math.max].map((pick) => [0, 1].map((k) => Math.floor(pick(...corners.map((q) => q[k])) / FIELD)));
      for (let i = from[0]; i <= to[0]; i++) for (let j = from[1]; j <= to[1]; j++) for (const { x, z, w, d, use } of fieldPlots()) {
        const s = i * FIELD + x + w / 2,
          middle = j * FIELD + z + d / 2;
        for (const { kind, at, half } of onPlot(use, d, w, (k) => hash(s / 7, middle / 7, 40 + k))) {
          const t = middle + at;
          put(kind, half, (s * u - t * v) / unit, (s * v + t * u) / unit, -v, u, (list) => list.every(own), true);
        }
      }
      continue;
    }
    for (let i = Math.floor((x0 * unit) / PLOT[0]); i * PLOT[0] < x1 * unit; i++)
      for (let j = Math.floor((z0 * unit) / PLOT[1]); j * PLOT[1] < z1 * unit; j++) {
        if (hash(i, j, 11) > SOME) continue;
        const name = choose(PLOTS, hash(i, j, 12));
        put(name, PLOTS[name], ((i + 0.3 + 0.4 * hash(i, j, 13)) * PLOT[0]) / unit, ((j + 0.3 + 0.4 * hash(i, j, 14)) * PLOT[1]) / unit, u, v, (list) => list.every((q) => own(q) && (name === "herons" || !wet(q))));
      }
  }
  // In the high mountains the cattle graze between the houses.
  if (alpine) for (const area of areas) {
    const { kind, rings, box: [x0, x1, z0, z1] } = area;
    if (kind !== "grass") continue;
    const own = groundOf(area);
    for (let i = Math.floor((x0 * unit) / ALP[0]); i * ALP[0] < x1 * unit; i++) for (let j = Math.floor((z0 * unit) / ALP[1]); j * ALP[1] < z1 * unit; j++) {
      if (hash(i, j, 61) > GRAZED) continue;
      const turn = 0.9 * (hash(i, j, 64) - 0.5),
        x = ((i + 0.3 + 0.4 * hash(i, j, 62)) * ALP[0]) / unit,
        z = ((j + 0.3 + 0.4 * hash(i, j, 63)) * ALP[1]) / unit;
      const [u, v] = [Math.cos(turn), Math.sin(turn)];
      ALPS.some((half) => {
        const levels = [-1, 1].flatMap((s) => [-1, 1].map((t) => ground(x + (s * half[0] * u - t * half[1] * v) / unit, z + (s * half[0] * v + t * half[1] * u) / unit))),
          steep = Math.max(...levels) - Math.min(...levels) > HILLY * 2 * Math.hypot(...half) * vertical;
        return !steep && !stock.some((o) => crowd(o, { x, z, u, v, half }, unit, GATE)) && put("herd", half, x, z, u, v, (list) => list.every(own), true);
      });
    }
  }
  const grounds = new Map(fields.map((field) => {
    const [own, wet] = [groundOf(field), wetOf(field.rings)];
    return [field, (q) => own(q) && !wet(q)];
  }));
  if (fields.length)
    for (const road of roads) {
      if (road.kind === "rail" || road.bridge) continue;
      let on = 0;
      for (let i = 1; i < road.p.length; i++) {
        const [a, b] = [road.p[i - 1], road.p[i]],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit,
          [u, v] = [((b[0] - a[0]) * unit) / (l || 1), ((b[1] - a[1]) * unit) / (l || 1)];
        for (; on < l; on += STEP)
          for (const side of [-1, 1]) {
            const m = [a[0] + (u * on) / unit, a[1] + (v * on) / unit];
            if (hash(...m, side) > FEW) continue;
            const kind = choose(FARM, hash(...m, 4 + side)),
              // The scarecrow stands among the plants, all else where one stops with a load.
              off = side * (road.w / 2 + pavementOf(road) + (kind === "scarecrow" ? 9 : 2.6) + FARM[kind][1]),
              x = m[0] - (v * off) / unit,
              z = m[1] + (u * off) / unit;
            const field = fields.find(({ box: q, rings }) => x > q[0] && x < q[1] && z > q[2] && z < q[3] && inside(rings, [x, z]));
            if (field) put(kind, FARM[kind], x, z, u, v, (list) => list.every(grounds.get(field)));
          }
        on -= l;
      }
    }
  return stock;
}

/** Whether a tree of the plan or the foot of a silo, a pylon or the like is within some metres of a place. */
export function standsThere({ planted, footings }, unit) {
  const size = 8 / unit,
    key = (x, z) => `${Math.floor(x / size)},${Math.floor(z / size)}`,
    trunks = new Map(),
    feet = footings.map(({ p }) => p);
  for (const [x, z] of planted) trunks.set(key(x, z), [...(trunks.get(key(x, z)) ?? []), [x, z]]);
  return (x, z, metres) => {
    const r = metres / unit;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1])
      if (trunks.get(key(x + i * size, z + j * size))?.some(([a, b]) => Math.hypot(a - x, b - z) < r + 0.8 / unit)) return true;
    return feet.some((p) => inside([p], [x, z]) || p.some((a, i) => {
      const q = closestOn([a, p[(i + 1) % p.length]], x, z);
      return Math.hypot(q[0] - x, q[1] - z) < r;
    }));
  };
}

/** Whether one of them is within some metres of a place. */
export function stockCover(stock, unit) {
  const cells = new Map(),
    size = 24 / unit,
    key = (x, z) => `${Math.floor(x / size)},${Math.floor(z / size)}`;
  for (const o of stock) {
    const k = key(o.x, o.z);
    cells.set(k, [...(cells.get(k) ?? []), o]);
  }
  return (x, z, metres = 0) => {
    if (!stock.length) return false;
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1])
        for (const o of cells.get(key(x + i * size, z + j * size)) ?? []) {
          const [dx, dz] = [(x - o.x) * unit, (z - o.z) * unit];
          if (Math.abs(dx * o.u + dz * o.v) < o.half[0] + metres && Math.abs(dz * o.u - dx * o.v) < o.half[1] + metres) return true;
        }
    return false;
  };
}

/** Draws those whose middle `here(x, z)` accepts. */
export function addStock(batch, stock, { unit, vertical, ground, compact, here }) {
  for (const o of stock) {
    if (!here(o.x, o.z)) continue;
    const { u, v, seed } = o,
      at = (s, t) => [o.x + (u * s - v * t) / unit, o.z + (v * s + u * t) / unit],
      base = Math.max(...[-1, 1].flatMap((s) => [-1, 1].map((t) => ground(...at(s * o.half[0] * 0.9, t * o.half[1] * 0.9))))),
      up = (m) => base + m * vertical,
      own = (k) => hash(o.x, o.z, 20 + k),
      block = (s0, s1, t0, t1, y0, y1, color, top = color, look = {}) =>
        batch.add([at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)], up(y0), up(y1), y1 - y0, color, top, SOLID, look),
      /** Round, from one place [s, t, y] to another. What rolls keeps its shape, so its height is not stretched. */
      bar = (a, b, wide, color, look = {}) => {
        const [p, q] = [a, b].map(([s, t, y]) => {
          const [x, z] = at(s, t);
          return [x, up(y), z];
        });
        addBar(batch, p, q, wide / unit, color, { sides: compact ? 5 : 8, caps: true, ...look });
      };
    const flat = 1 / (vertical * unit), // metres of height that look like one metre of width
      wheel = (s, t, r, wide, color = tyre) => bar([s, t - wide / 2, r * flat], [s, t + wide / 2, r * flat], 2 * r, color),
      low = (s, t) => (ground(...at(s, t)) - base) / vertical;
    if (european && drawField(o, { batch, unit, at, flat, low, up, block, bar, wheel, own, compact })) continue;
    ({
      /** Planks that dry in piles with laths between them. */
      stack() {
        for (const t of [-1.15, 1.15]) {
          const tall = 2 + Math.floor(4 * own(t > 0 ? 1 : 2));
          for (let y = 0; y < tall; y++) {
            const shift = 0.2 * (own(y * 2 + (t > 0 ? 11 : 12)) - 0.5);
            block(-2.7 + shift, 2.7 + shift, t - 0.8, t + 0.8, 0.12 + y * 0.42, 0.44 + y * 0.42, planks[Math.floor(own(y + 20 + t) * planks.length)]);
            if (!compact) for (const s of [-2.2, 0, 2.2]) block(s - 0.08, s + 0.08, t - 0.82, t + 0.82, y * 0.42, 0.12 + y * 0.42, timber);
          }
        }
      },
      bricks() {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
          if (own(i * 2 + j) < 0.2) continue;
          const [s, t] = [(i - 1.5) * 1.45, (j - 0.5) * 1.6],
            tall = 0.5 + 0.35 * Math.floor(3 * own(i + j * 4 + 20)),
            color = clays[Math.floor(own(i + j * 4 + 40) * clays.length)];
          block(s - 0.6, s + 0.6, t - 0.6, t + 0.6, 0, tall, color);
        }
      },
      barrels() {
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
          if (own(i * 3 + j) < 0.3) continue;
          const [s, t] = [(i - 1.5) * 0.78, (j - 1) * 0.78];
          bar([s, t, 0], [s, t, 0.95], 0.62, planks[(i + j) % planks.length]);
          if (!compact) for (const y of [0.2, 0.72]) bar([s, t, y], [s, t, y + 0.07], 0.67, dark);
        }
      },
      containers() {
        const rows = own(0) < 0.5 ? 2 : 1;
        for (let k = 0; k < rows; k++) {
          const t = rows === 1 ? 0 : (k - 0.5) * 2.7,
            shift = 0.5 * (own(k + 1) - 0.5),
            tall = own(k + 3) < 0.3 ? 2 : 1;
          for (let y = 0; y < tall; y++) {
            const color = boxes[Math.floor(own(5 + k * 2 + y) * boxes.length)],
              long = own(9 + k) < 0.5 && !y ? 6 : 3.03,
              low = 0.12 + y * 2.62;
            block(shift - long, shift + long, t - 1.22, t + 1.22, low, low + 2.55, color, color.clone().lerp(film, 0.18), { finish: FINISH.clad, style: CLAD.rib });
            if (compact) continue;
            // Posts at the corners and the bars of the doors.
            for (const s of [shift - long, shift + long]) for (const w of [-1.17, 1.17]) block(s - 0.07, s + 0.07, t + w - 0.08, t + w + 0.08, low - 0.1, low + 2.6, dark);
            for (const w of [-0.8, -0.3, 0.3, 0.8]) block(shift + long, shift + long + 0.06, t + w - 0.03, t + w + 0.03, low + 0.2, low + 2.4, steel);
          }
        }
      },
      pallets() {
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 3; j++) {
            if (own(i * 3 + j) < 0.28) continue;
            const [s, t] = [(i - 1.5) * 1.45, (j - 1) * 1.4],
              load = loads[Math.floor(own(i + 31) * loads.length)],
              tall = own(i * 5 + j + 40) < 0.2 ? 0 : 0.7 + 0.35 * Math.floor(3 * own(i + j * 7 + 50));
            block(s - 0.6, s + 0.6, t - 0.55, t + 0.55, 0, 0.16, timber);
            if (tall) block(s - 0.55, s + 0.55, t - 0.5, t + 0.5, 0.16, 0.16 + tall, load);
            else if (!compact) for (let k = 1; k < 5; k++) block(s - 0.6, s + 0.6, t - 0.55, t + 0.55, 0.17 * k + 0.02, 0.17 * k + 0.14, timber);
          }
      },
      drums() {
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 3; j++) {
            if (own(i * 3 + j) < 0.22) continue;
            const [s, t] = [(i - 1.5) * 0.72, (j - 1) * 0.72],
              color = drums[Math.floor(own(70 + (i >> 1)) * drums.length)];
            bar([s, t, 0], [s, t, 0.92], 0.6, color);
          }
      },
      pipes() {
        for (const s of [-2.2, 2.2]) block(s - 0.08, s + 0.08, -1.15, 1.15, 0, 0.14, timber);
        const wide = 0.34,
          rows = compact ? 2 : 4;
        for (let y = 0; y < rows; y++)
          for (let k = 0; k < 6 - y; k++) {
            const t = (k - (5 - y) / 2) * wide;
            bar([-3, t, 0.14 + (wide / 2 + y * wide * 0.87) * flat], [3, t, 0.14 + (wide / 2 + y * wide * 0.87) * flat], wide * 0.96, own(80) < 0.5 ? steel : boxes[4], { sides: 6 });
          }
      },
      forklift() {
        for (const t of [-0.5, 0.5]) for (const s of [-0.95, 0.55]) wheel(s, t, 0.3, 0.24);
        block(-1.45, 0.75, -0.55, 0.55, 0.3, 1.05, orange);
        block(-1.45, -0.75, -0.5, 0.5, 1.05, 1.35, dark);
        block(-0.6, -0.1, -0.3, 0.3, 1.05, 1.3, dark);
        for (const s of [-0.75, 0.55]) for (const t of [-0.5, 0.5]) block(s - 0.04, s + 0.04, t - 0.04, t + 0.04, 1.05, 2.15, dark);
        block(-0.85, 0.65, -0.56, 0.56, 2.15, 2.23, orange);
        for (const t of [-0.34, 0.34]) {
          block(0.8, 0.92, t - 0.06, t + 0.06, 0.05, 2.5, dark);
          block(0.92, 1.95, t - 0.07, t + 0.07, 0.08, 0.14, steel);
        }
        block(0.95, 1.95, -0.55, 0.55, 0.14, 0.3, timber);
        block(1, 1.9, -0.5, 0.5, 0.3, 1.1, loads[Math.floor(own(3) * loads.length)]);
      },
      lorry() {
        const cab = cabs[Math.floor(own(1) * cabs.length)];
        for (const t of [-0.9, 0.9]) for (const s of [-2.4, -1.4, 2.5]) wheel(s, t, 0.45, 0.32);
        block(-3.9, 3.9, -0.5, 0.5, 0.5, 0.8, dark);
        block(2, 3.9, -1.1, 1.1, 0.6, 1.5, cab);
        block(2.1, 3.75, -1.05, 1.05, 1.5, 2.25, glass);
        block(2.05, 3.8, -1.08, 1.08, 2.25, 2.45, cab);
        if (own(2) < 0.55) block(-3.9, 1.8, -1.18, 1.18, 0.85, 3.1, loads[1], film);
        else {
          block(-3.9, 1.8, -1.15, 1.15, 0.8, 1, steel, timber);
          for (const t of [-1.15, 1.09]) block(-3.9, 1.8, t, t + 0.06, 1, 1.45, cab);
          block(-3.6, 1.2, -0.95, 0.95, 1, 1.9, tarp);
        }
      },
      truck() {
        const cab = trucks[Math.floor(own(1) * trucks.length)];
        for (const t of [-0.68, 0.68]) for (const s of [-1.45, 1.6]) wheel(s, t, 0.32, 0.24);
        block(-2.45, 2.3, -0.45, 0.45, 0.4, 0.62, dark);
        block(1, 2.5, -0.84, 0.84, 0.42, 1.12, cab);
        block(1.08, 2.36, -0.8, 0.8, 1.12, 1.7, glass);
        block(1.02, 2.4, -0.82, 0.82, 1.7, 1.86, cab);
        block(-2.5, 0.92, -0.85, 0.85, 0.62, 0.74, steel, timber);
        for (const t of [-0.85, 0.8]) block(-2.5, 0.92, t, t + 0.05, 0.74, 1.1, cab);
        for (const s of [-2.5, 0.87]) block(s, s + 0.05, -0.8, 0.8, 0.74, s > 0 ? 1.6 : 1.1, cab);
        // Loaded with boxes, or half empty already.
        for (let i = 0; i < 4; i++) for (const t of [-0.4, 0.4]) {
          const n = own(30 + i * 2 + (t > 0 ? 1 : 0));
          if (n < 0.25) continue;
          const s = -2 + i * 0.78;
          block(s - 0.34, s + 0.34, t - 0.34, t + 0.34, 0.74, n < 0.6 ? 1.12 : 1.5, crates[Math.floor(own(40 + i) * crates.length)], produce[Math.floor(own(50 + i) * produce.length)]);
        }
      },
      crates() {
        // Stacks of boxes, those on top with goods to be seen.
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 2; j++) {
            const n = own(i * 2 + j);
            if (n < 0.2) continue;
            const [s, t] = [(i - 1.5) * 0.82 + 0.1 * (own(60 + i) - 0.5), (j - 0.5) * 0.86],
              color = crates[Math.floor(own(20 + i + j * 4) * crates.length)],
              tall = 1 + Math.floor(own(10 + i * 2 + j) * 4);
            if (compact) block(s - 0.36, s + 0.36, t - 0.36, t + 0.36, 0, tall * 0.34, color, produce[i % produce.length]);
            else for (let y = 0; y < tall; y++) block(s - 0.36, s + 0.36, t - 0.36, t + 0.36, y * 0.34 + (y ? 0.03 : 0), (y + 1) * 0.34, color, y === tall - 1 ? produce[Math.floor(own(70 + i + j) * produce.length)] : dark);
          }
      },
      nets() {
        // Onions and garlic in nets, piled on pallets.
        for (const s of [-0.68, 0.68]) {
          const tone = nets[Math.floor(own(s > 0 ? 1 : 2) * nets.length)],
            rows = 2 + Math.floor(own(s > 0 ? 3 : 4) * 3);
          block(s - 0.62, s + 0.62, -0.62, 0.62, 0, 0.14, timber);
          // Each layer lies across the one below it, and the last one is not full.
          for (let y = 0; y < rows; y++) for (let k = 0; k < 3; k++) {
            if (y === rows - 1 && own(k * 3 + rows + s) < 0.35) continue;
            const m = (k - 1) * 0.4,
              color = [tone, tone.clone().multiplyScalar(0.8), tone.clone().lerp(film, 0.25)][(y + 2 * k) % 3],
              [low, high] = [0.14 + y * 0.3, 0.14 + (y + 1) * 0.3 - 0.03];
            if (y % 2) block(s + m - 0.17, s + m + 0.17, -0.56, 0.56, low, high, color);
            else block(s - 0.56, s + 0.56, m - 0.17, m + 0.17, low, high, color);
          }
        }
      },
      barrow() {
        for (const t of [-0.42, 0.42]) wheel(0.1, t, 0.28, 0.1);
        block(-0.95, 0.95, -0.42, 0.42, 0.42, 0.5, timber);
        for (const t of [-0.36, 0.36]) bar([0.9, t, 0.48], [1.38, t, 0.95], 0.06, steel, { sides: 4 });
        block(1.32, 1.4, -0.38, 0.38, 0.92, 0.98, steel);
        for (const [s, k] of [[-0.6, 1], [0, 2], [0.58, 3]]) if (own(k) > 0.25) block(s - 0.26, s + 0.26, -0.36, 0.36, 0.5, 0.82 + 0.3 * Math.floor(2 * own(k + 5)), crates[Math.floor(own(k + 9) * crates.length)], produce[k]);
      },
      mopeds() {
        // Side by side on their stands, with a box for what is delivered.
        for (let i = 0; i < 3; i++) {
          if (own(i) < 0.2) continue;
          const t = (i - 1) * 0.95,
            tone = mopeds[Math.floor(own(i + 4) * mopeds.length)];
          for (const s of [-0.58, 0.6]) wheel(s, t, 0.25, 0.12);
          block(-0.72, 0.2, t - 0.15, t + 0.15, 0.35, 0.72, tone);
          block(-0.62, 0.12, t - 0.14, t + 0.14, 0.72, 0.82, tyre);
          block(0.2, 0.5, t - 0.1, t + 0.1, 0.28, 0.4, dark);
          block(0.42, 0.6, t - 0.19, t + 0.19, 0.4, 1, tone);
          block(0.44, 0.52, t - 0.33, t + 0.33, 1, 1.06, dark);
          block(-0.95, -0.5, t - 0.23, t + 0.23, 0.82, 1.25, i % 2 ? orange : film);
        }
      },
      bales() {
        const n = 3 + Math.floor(own(0) * 4),
          r = 0.62;
        for (let k = 0; k < n; k++) {
          const s = (k - (n - 1) / 2) * 1.34;
          bar([s, -0.6, r * flat], [s, 0.6, r * flat], 2 * r, k % 3 ? roll : roll2, { sides: compact ? 6 : 10 });
        }
        // A second row lies in the hollows of the first.
        if (own(1) < 0.45) for (let k = 0; k < n - 1; k++) {
          const s = (k - (n - 2) / 2) * 1.34;
          bar([s, -0.6, (r + 1.06) * flat], [s, 0.6, (r + 1.06) * flat], 2 * r, k % 2 ? roll2 : roll, { sides: compact ? 6 : 10 });
        }
      },
      scattered() {
        const r = ROLL;
        for (let k = 0; k < 6; k++) {
          if (k > 2 && own(k) < 0.3) continue;
          const [s, t] = [((k % 3) - 1) * 6 + 2.4 * (own(k + 10) - 0.5), (k > 2 ? 3 : -3) + 2.4 * (own(k + 20) - 0.5)],
            turn = (own(k + 30) - 0.5) * 0.9,
            [c, d] = [Math.cos(turn) * 0.6, Math.sin(turn) * 0.6],
            // Each lies on its own bit of ground.
            y = (ground(...at(s, t)) - base) / vertical + r * flat;
          bar([s - d, t - c, y], [s + d, t + c, y], 2 * r, k % 2 ? roll : roll2, { sides: compact ? 6 : 10 });
        }
      },
      herons() {
        for (let k = 0; k < 3; k++) {
          if (k && own(k) < 0.45) continue;
          const [s, t] = [(k - 1) * 3 + 1.6 * (own(k + 10) - 0.5), 4 * (own(k + 20) - 0.5)],
            turn = own(k + 30) * Math.PI * 2,
            [c, d] = [Math.cos(turn), Math.sin(turn)],
            // Each stands on its own bit of ground.
            y = (ground(...at(s, t)) - base) / vertical,
            on = (out, up) => [s + c * out, t + d * out, y + up];
          bar(on(-0.32, 0.62), on(0.2, 0.78), 0.27, film, { sides: compact ? 4 : 6 });
          bar(on(0.16, 0.76), on(0.36, 1.18), 0.09, film, { sides: 4 });
          bar(on(0.34, 1.17), on(0.62, 1.12), 0.06, orange, { sides: 3 });
          bar(on(0, 0), on(0, 0.62), 0.05, dark, { sides: 3 });
        }
      },
      shelter() {
        for (const s of [-1.3, 1.3]) for (const t of [-1.3, 1.3]) block(s - 0.08, s + 0.08, t - 0.08, t + 0.08, -0.3, 3, timber);
        block(-1.45, 1.45, -1.45, 1.45, 0.75, 0.92, timber);
        for (const t of [-1.4, 1.36]) block(-1.4, 1.4, t, t + 0.05, 1.2, 1.28, timber);
        block(1.45, 1.8, -0.4, 0.4, -0.2, 0.4, timber);
        const thatched = own(0) < 0.5,
          peak = [...at(0, 0)],
          rim = [[-2, -2], [2, -2], [2, 2], [-2, 2]];
        rim.forEach(([s, t], i) => {
          const [a, b] = [[s, t], rim[(i + 1) % 4]].map(([p, q]) => at(p, q)),
            n = [(b[1] - a[1]) * unit, 0, -(b[0] - a[0]) * unit],
            l = Math.hypot(...n) || 1,
            tone = thatched ? straw : roof;
          for (const way of [1, -1]) { // from above, and from below it
            const k = [[...a, 2.75], [...b, 2.75], [...peak, 4.1]].map(([x, z, y]) => batch.push(x, up(y), z, (n[0] / l) * 0.6 * way, 0.8 * way, (n[2] / l) * 0.6 * way, tone, 0, 0, SOLID))[0];
            if (way > 0) batch.index.push(k, k + 2, k + 1);
            else batch.index.push(k, k + 1, k + 2);
          }
        });
      },
      tiller() {
        // Two wheels with an engine and long handles, and the small trailer that it draws.
        for (const t of [-0.42, 0.42]) wheel(1.1, t, 0.36, 0.2);
        block(1, 1.95, -0.26, 0.26, 0.45, 0.95, red);
        block(1.75, 1.98, -0.2, 0.2, 0.5, 0.85, dark);
        for (const t of [-0.3, 0.3]) bar([1.05, t, 0.9], [0.05, t, 1.15], 0.07, dark, { sides: 4 });
        for (const t of [-0.62, 0.62]) wheel(-1.1, t, 0.34, 0.18);
        block(-2.1, -0.15, -0.65, 0.65, 0.5, 0.6, timber);
        for (const t of [-0.65, 0.6]) block(-2.1, -0.15, t, t + 0.05, 0.6, 0.92, own(0) < 0.5 ? roof : tarp);
        block(-2.1, -2.05, -0.65, 0.65, 0.6, 0.92, own(0) < 0.5 ? roof : tarp);
        if (own(1) < 0.7) block(-1.9, -0.6, -0.5, 0.5, 0.6, 1, own(2) < 0.5 ? straw : loads[0]);
      },
      scarecrow() {
        const shirt = shirts[Math.floor(own(0) * shirts.length)];
        block(-0.04, 0.04, -0.04, 0.04, -0.2, 1.7, timber);
        block(-0.72, 0.72, -0.05, 0.05, 1.18, 1.27, timber);
        block(-0.26, 0.26, -0.13, 0.13, 0.6, 1.34, shirt);
        for (const s of [-1, 1]) block(...[s * 0.26, s * 0.62].sort((a, b) => a - b), -0.09, 0.09, 1.08, 1.33, shirt);
        block(-0.13, 0.13, -0.12, 0.12, 1.38, 1.66, film2);
        block(-0.34, 0.34, -0.34, 0.34, 1.66, 1.7, straw);
        block(-0.14, 0.14, -0.14, 0.14, 1.7, 1.86, straw);
      },
    })[o.kind]();
  }
}
