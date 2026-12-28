import { shopViews } from "#town/places.js";
import { shopsAlong } from "./shop-fronts.js";
import * as T from "three";
import { themeAt } from "./district-themes.js";

// Ten kinds of small shops on the ground floor of existing buildings: a clad surround,
// glazing set back between its frames, a plain sign band and goods in the window. They
// join the mesh that the chunk has anyway and never touch the roof.

/** Most vertices of one shop front. */
export const FRONT_COST = { desktop: 320, compact: 180 };
/** Per chunk: most further fronts beside the first ones, on long walls. */
export const EXTRA_FRONTS = 6;
/** Per chunk: most shops, and most vertices that all their fronts may add together. */
export const SPECIALTY_CAP = {
  desktop: { shops: 20, vertices: (20 + EXTRA_FRONTS) * FRONT_COST.desktop },
  compact: { shops: 12, vertices: (12 + EXTRA_FRONTS) * FRONT_COST.compact },
};
/** Metres before its wall that a shop front or an awning may take up. */
export const AWNING_REACH = 1.4;

// `walls` are the claddings a shop may have, `sill` is the height of its window in
// metres, `cover` a fabric awning or a flat canopy, and `goods` fill the window.
export const shopTypes = [
  { name: "cafe", walls: ["#cfc8ba", "#8c8f8c"], frame: "#2f3233", cover: "fabric", awning: "#5b4a3f", sign: "#3a332e", sill: 0.5, goods: ["#e9e2d3", "#8a5638", "#c9a27c"] },
  { name: "convenience", walls: ["#d7d9d6", "#c3c9ca"], frame: "#aab1b1", cover: "canopy", awning: "#8f9a9b", sign: "#3f7a86", sill: 0.3, goods: ["#b5534b", "#d2b25c", "#5f9482", "#dcdcd2"] },
  { name: "bakery", walls: ["#93604a", "#d6cbb6"], frame: "#6b4a35", cover: "fabric", awning: "#b59a72", sign: "#5c4433", sill: 0.55, goods: ["#c99a5b", "#a8713c", "#dcc190"] },
  { name: "pizza", walls: ["#7a5145", "#a39b8e"], frame: "#2e3130", cover: "fabric", awning: "#7d3b33", sign: "#3b3f38", sill: 0.55, goods: ["#c9b393", "#b99f7c", "#d8c7ab"] },
  { name: "garden cafe", walls: ["#c5c6b8", "#a48a6c"], frame: "#4b5548", cover: "canopy", awning: "#8b6a4c", sign: "#4d5a47", sill: 0.4, goods: ["#5e7d4c", "#7c9560", "#4e6b45"] },
  { name: "showroom", walls: ["#4a4f52", "#b4b6b3"], frame: "#23282b", cover: "canopy", awning: "#34393b", sign: "#2f373b", sill: 0.15, goods: ["#8d9aa0", "#b48a52"] },
  { name: "hotel", walls: ["#a9a294", "#6d655c"], frame: "#5d4b38", cover: "canopy", awning: "#4c4035", sign: "#54483c", sill: 0.4, goods: ["#c9bda8", "#6b5240"] },
  { name: "ice cream", walls: ["#dfe3df", "#cdbfb2"], frame: "#8e9a98", cover: "fabric", awning: "#b98a90", sign: "#8c6469", sill: 0.5, goods: ["#c4d8cb", "#dfb9bf", "#ece0bd", "#8b6350"] },
  { name: "florist", walls: ["#56635a", "#b7a78e"], frame: "#3c463f", cover: "fabric", awning: "#7f8f7a", sign: "#465348", sill: 0.45, goods: ["#c98294", "#d6b45f", "#9a86b3", "#e6ddd0"] },
  { name: "books", walls: ["#7d7770", "#8f5f4c"], frame: "#3a4a4d", cover: "fabric", awning: "#4c5d61", sign: "#5a4038", sill: 0.45, goods: ["#97514a", "#4d6f86", "#bfa15a", "#6b7a5c"] },
];
const COUNT = shopTypes.length,
  HOTEL = 6;
const SOLID = -1, // codes of the `facade` attribute, see buildingMaterial()
  LIT = -3,
  GLOW = -4;

const viewOf = ({ x, z }) => shopViews.find((v) => Math.hypot(v.x - x, v.z - z) < v.reach);

const colors = new Map();
const tone = (hex) => {
  if (!colors.has(hex)) colors.set(hex, new T.Color(hex));
  return colors.get(hex);
};
function hash(x, z) {
  const n = Math.sin(x * 91.7 + z * 247.3) * 24634.6345;
  return n - Math.floor(n);
}

// -------------------------------------------------------------------- Choice

function within(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      inside = !inside;
  return inside;
}
/** Distance from a point to the outline, 0 outside of it. */
function clearance(p, x, z) {
  if (!within(p, x, z)) return 0;
  let best = Infinity;
  p.forEach(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length],
      dx = c - a,
      dz = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - a - t * dx, z - b - t * dz));
  });
  return best;
}
/** The roomier one of two middles: of the corners and of the area. */
function middleOf(p) {
  let mx = 0,
    mz = 0,
    ax = 0,
    az = 0,
    area = 0;
  const [ox, oz] = p[0];
  p.forEach(([x, z], i) => {
    const [u, v] = p[(i + 1) % p.length],
      k = (x - ox) * (v - oz) - (u - ox) * (z - oz);
    mx += x / p.length;
    mz += z / p.length;
    area += k;
    ax += k * (x + u - 2 * ox);
    az += k * (z + v - 2 * oz);
  });
  const spots = [[mx, mz]];
  if (area) spots.push([ox + ax / (3 * area), oz + az / (3 * area)]);
  const [a, b = a] = spots.map(([x, z]) => ({ x, z, room: clearance(p, x, z) }));
  return { ...(b.room > a.room ? b : a), area };
}

/** Whether the ground before a wall, `half` metres around `mid`, is too close to a road. */
function onRoad(front, unit, paved, { mid, half } = front) {
  const spot = (s) => [
    front.a[0] + (s * front.ux + (AWNING_REACH / 2) * front.nx) / unit,
    front.a[1] + (s * front.uz + (AWNING_REACH / 2) * front.nz) / unit,
  ];
  return paved(...spot(mid - half), ...spot(mid + half));
}

const SPACING = 0.3; // units between two shops, 45 m
/**
 * Pure and independent of the order of `buildings`, which are those of one chunk
 * after classify(). Returns what addSpecialtyShops() builds, most needed first:
 * { building, type, name, theme, x, z, radius (m), front, more }. The front takes up
 * `half` metres to both sides of `mid` on its wall, and so do the { type, mid, half }
 * of `more`, which are further shops on the same wall. The compact plan is the start of
 * the desktop one, so a building has the same shops on every device. `paved` (see
 * createRoadIndex) only decides about walls and further shops, never which building.
 */
export function planSpecialtyShops(buildings, { compact = false, unit = 150, paved = () => false } = {}) {
  const limit = SPECIALTY_CAP.desktop.shops;
  const candidates = [];
  for (const b of buildings) {
    // Small blocks; the score by their size keeps every shop at its known address.
    if (!b.shop || b.h < 7 || b.h >= 24) continue;
    const { x, z, room, area } = middleOf(b.p),
      radius = Math.min(6.5, room * unit - 0.7);
    if (radius < 3.4) continue;
    const score = 0.6 * hash(x, z) + radius / 13 - b.h / 80;
    candidates.push({ building: b, x, z, radius, area, score });
  }
  candidates.sort((a, b) => b.score - a.score || a.x - b.x || a.z - b.z);
  if (!candidates.length) return [];

  const boxes = buildings.map((b) => {
    const xs = b.p.map((q) => q[0]),
      zs = b.p.map((q) => q[1]);
    return { b, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const taken = (own, x, z, height = 0) =>
    boxes.some(
      ({ b, x0, x1, z0, z1 }) =>
        b !== own && x >= x0 && x <= x1 && z >= z0 && z <= z1 && b.h >= height && within(b.p, x, z),
    );
  /**
   * The widest wall with free space before it, clear of the road if there is one, and
   * rather facing south. Near a shortcut it faces the camera instead.
   */
  function frontOf({ building, area, x, z }) {
    const { p } = building;
    const view = viewOf({ x, z });
    let best = null,
      most = 0;
    p.forEach((from, i) => {
      const to = p[(i + 1) % p.length],
        [a, b] = area < 0 ? [to, from] : [from, to];
      const dx = b[0] - a[0],
        dz = b[1] - a[1],
        l = Math.hypot(dx, dz);
      if (l * unit < 6) return;
      const side = { a, b, ux: dx / l, uz: dz / l, nx: dz / l, nz: -dx / l, length: l * unit };
      side.mid = side.length / 2;
      side.half = Math.min(side.mid - 0.3, 5);
      const aim = view
        ? (0.05 + Math.max(0, side.nx * Math.sin(view.az) + side.nz * Math.cos(view.az))) ** 2
        : 1.5 + side.nz + 0.35 * side.nx;
      const value = Math.min(side.length, 16) * aim * (onRoad(side, unit, paved) ? 1e-6 : 1);
      if (value <= most) return;
      const free = [2, 4].every((out) => [0.2, 0.5, 0.8].every(
        (t) => !taken(building, a[0] + dx * t + (side.nx * out) / unit, a[1] + dz * t + (side.nz * out) / unit),
      ));
      if (free) [best, most] = [side, value];
    });
    return best;
  }

  const sites = [];
  for (const c of candidates) {
    if (sites.length >= limit) break;
    if (sites.some((s) => Math.hypot(s.x - c.x, s.z - c.z) < SPACING)) continue;
    const r = c.radius / unit;
    if ([[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([u, v]) => taken(c.building, c.x + u, c.z + v, c.building.h)))
      continue;
    const front = frontOf(c);
    if (!front) continue;
    const { building, x, z, radius } = c;
    sites.push({ building, x, z, radius, front, theme: themeAt(x, z), type: 0 });
  }

  // Mostly what the district prefers, always the kind that is rarest so far.
  const used = Array(COUNT).fill(0),
    every = used.map((_, i) => i);
  for (const s of sites) {
    const own = (s.theme.shops ?? []).filter((n) => every.includes(n));
    const pool = own.length && hash(s.z, s.x) < 0.75 ? own : every;
    const first = Math.floor(hash(s.x + 1, s.z) * pool.length);
    let pick = pool[first];
    for (let i = 1; i < pool.length; i++) {
      const other = pool[(first + i) % pool.length];
      if (used[other] < used[pick]) pick = other;
    }
    s.type = pick;
    used[pick]++;
  }
  // Repeated kinds make way for missing ones, so ten shops already show all ten.
  for (const type of every) {
    if (used[type]) continue;
    const fit = (s) =>
      used[s.type] +
      (s.theme.shops?.includes(type) ? 1 : 0) +
      (type === HOTEL ? s.building.h / 12 : type === 5 ? s.radius / 4 : 0);
    let donor = null;
    for (const s of sites) if (used[s.type] > 1 && (!donor || fit(s) > fit(donor))) donor = s;
    if (!donor) break;
    used[donor.type]--;
    used[(donor.type = type)]++;
  }
  // One of each kind first, as phones only build the start of the list. Shops that a
  // shortcut shows come before others of their kind.
  const viewedFirst = (list) => [...list.filter(viewOf), ...list.filter((s) => !viewOf(s))];
  const seen = Array(COUNT).fill(0);
  const plan = viewedFirst(sites)
    .map((s, order) => ({ ...s, name: shopTypes[s.type].name, more: [], order, turn: seen[s.type]++ }))
    .sort((a, b) => a.turn - b.turn || a.order - b.order);

  // Long walls get up to three shops of different kinds, again at the shortcuts first.
  // Each front replaces two of the windows that the shader paints, about 5 m each, and
  // one window stays between two fronts.
  const shown = Array(COUNT).fill(0);
  for (const s of plan) if (viewOf(s)) shown[s.type]++;
  let left = EXTRA_FRONTS;
  for (const s of viewedFirst(plan)) {
    const { front, building } = s,
      windows = shopsAlong(front.length),
      count = windows >= 8 ? 3 : windows >= 5 ? 2 : 1;
    if (count === 1) continue;
    const run = front.length / windows,
      // An odd window is left at the start, where a kiosk may hide the end of a wall.
      first = Math.ceil((windows - 3 * count + 1) / 2);
    const slots = Array.from({ length: count }, (_, i) => ({
      mid: (first + 3 * i + 1) * run,
      half: run - 0.06,
    }));
    const free = (slot) =>
      !onRoad(front, unit, paved, slot) &&
      [-1, 0, 1].every((k) => {
        const along = slot.mid + k * slot.half;
        return !taken(
          building,
          front.a[0] + (along * front.ux + 2 * front.nx) / unit,
          front.a[1] + (along * front.uz + 2 * front.nz) / unit,
        );
      });
    const [own] = slots.splice(count === 3 ? 1 : 0, 1),
      others = slots.filter(free).slice(0, left);
    if (!others.length || !free(own)) continue;
    s.front = { ...front, ...own };
    left -= others.length;
    const start = Math.floor(hash(s.z + 2, s.x) * COUNT),
      kinds = new Set([s.type, HOTEL]); // no hotel in the middle of a row of shops
    const cost = (type) => 2 * shown[type] - (s.theme.shops?.includes(type) ? 1 : 0);
    for (const slot of others) {
      let pick = -1;
      for (let i = 0; i < COUNT; i++) {
        const type = (start + i) % COUNT;
        if (!kinds.has(type) && (pick < 0 || cost(type) < cost(pick))) pick = type;
      }
      kinds.add(pick);
      shown[pick]++;
      s.more.push({ type: pick, ...slot });
    }
  }
  return plan
    .slice(0, SPECIALTY_CAP[compact ? "compact" : "desktop"].shops)
    .map(({ order, turn, ...s }) => s);
}

// --------------------------------------------------------------------- Roads

const KERB = 0.5; // metres kept between a shop front and the asphalt
const ROAD_CELL = 1; // units
const noCars = new Set(["path", "rail", "runway"]);

function pointGap(x, z, [ax, az, bx, bz]) {
  const dx = bx - ax,
    dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}
/** Distance between two segments [ax, az, bx, bz]. */
function segmentGap(s, t) {
  const side = ([ax, az, bx, bz], x, z) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
  if (
    side(s, t[0], t[1]) * side(s, t[2], t[3]) < 0 &&
    side(t, s[0], s[1]) * side(t, s[2], s[3]) < 0
  )
    return 0;
  return Math.min(
    pointGap(s[0], s[1], t),
    pointGap(s[2], s[3], t),
    pointGap(t[0], t[1], s),
    pointGap(t[2], t[3], s),
  );
}
/**
 * Index the car roads on the ground once. The result tells whether an awning whose
 * centre line on the map runs from (ax, az) to (bx, bz) comes too close to one,
 * round road ends included.
 */
export function createRoadIndex(roads, unit, bounds = null) {
  const cells = new Map();
  const span = (a, b, margin) => [
    Math.floor((Math.min(a, b) - margin) / ROAD_CELL),
    Math.floor((Math.max(a, b) + margin) / ROAD_CELL),
  ];
  const key = (i, j) => i * 4096 + j;
  for (const { kind, bridge, w, p } of roads) {
    if (bridge || noCars.has(kind)) continue;
    const near = (w / 2 + AWNING_REACH / 2 + KERB) / unit;
    for (let n = 1; n < p.length; n++) {
      const line = [...p[n - 1], ...p[n]],
        [i0, i1] = span(line[0], line[2], near),
        [j0, j1] = span(line[1], line[3], near);
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const k = key(i, j);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push({ line, near });
        }
    }
  }
  // An awning that opens over the edge of the map would hang in the air.
  const inset = AWNING_REACH / 2 / unit,
    beyond = (x, z) => x < bounds[0] + inset || x > bounds[1] - inset || z < bounds[2] + inset || z > bounds[3] - inset;
  return (ax, az, bx, bz) => {
    if (bounds && (beyond(ax, az) || beyond(bx, bz))) return true;
    const own = [ax, az, bx, bz],
      [i0, i1] = span(ax, bx, 0),
      [j0, j1] = span(az, bz, 0);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (const { line, near } of cells.get(key(i, j)) ?? []) {
          // Most of a cell lies further away than that along one axis.
          if (Math.min(ax, bx) - Math.max(line[0], line[2]) > near || Math.min(line[0], line[2]) - Math.max(ax, bx) > near ||
            Math.min(az, bz) - Math.max(line[1], line[3]) > near || Math.min(line[1], line[3]) - Math.max(az, bz) > near) continue;
          if (segmentGap(own, line) < near) return true;
        }
    return false;
  };
}

// ------------------------------------------------------------------ Displays

const lamp = "#ffe2ae";
// What stands in and before the window from s0 to s1, metres along the front. An
// `item` shows its face and top, a `block` its ends too, and `row` spreads some of
// them evenly. Heights count from the pavement; `floor` is the buried foot.
const displays = [
  // Cafe: a window counter with cups below small pendant lamps.
  ({ item, row, goods, s0, s1, sill }) => {
    item(s0, s1, 0.14, sill, sill + 0.3, "#8b6a4c");
    row(3, 0.18, sill + 0.3, 0.22, goods, { fill: 0.3 });
    row(4, 0.2, 1.95, 0.2, [lamp], { fill: 0.12, kind: LIT });
  },
  // Convenience store: two full shelves.
  ({ row, goods, sill }) => {
    for (const y of [sill, sill + 0.65])
      row(6, 0.16, y, 0.4, goods, { fill: 0.85, uneven: 0.12 });
  },
  // Bakery: loaves on two boards.
  ({ item, row, goods, s0, s1, sill }) => {
    for (const y of [sill + 0.1, sill + 0.7]) {
      item(s0, s1, 0.2, y - 0.06, y, "#8f6c48");
      row(5, 0.18, y, 0.18, goods, { fill: 0.6, uneven: 0.06 });
    }
  },
  // Pizza: a counter with plain boxes and the mouth of the oven.
  ({ item, row, face, goods, s0, s1, sill }) => {
    item(s0, s1, 0.12, sill, sill + 0.35, "#4a4642");
    item(s1 - 1.1, s1, 0.16, sill + 0.4, sill + 1.3, "#8d8a84");
    face(s1 - 0.85, s1 - 0.25, 0.26, sill + 0.8, sill + 1.05, "#c9763a", LIT);
    row(4, 0.2, sill + 0.35, 0.2, goods, { fill: 0.4, uneven: 0.15 });
  },
  // Garden cafe: a long planter before the glass.
  ({ block, row, goods, s0, s1, floor }) => {
    block(s0, s1, 0.8, floor, 0.42, "#7b6a55");
    row(5, 0.72, 0.42, 0.25, goods, { fill: 0.75, uneven: 0.3, solid: true });
  },
  // Showroom: two pieces on a low stage under a strip light.
  ({ item, row, goods, s0, s1, sill }) => {
    item(s0, s1, 0.12, sill, sill + 0.12, "#b9b5ab");
    row(2, 0.2, sill + 0.12, 0.4, goods, { fill: 0.6 });
    row(2, 0.14, sill + 0.52, 0.35, goods, { fill: 0.5 });
    item(s0, s1, 0.16, 2.12, 2.18, lamp, LIT);
  },
  // Hotel: curtains, the reception desk with its lamps, clipped shrubs outside.
  ({ block, item, row, face, goods, s0, s1, sill, floor, compact }) => {
    face(s0, s0 + 0.5, 0.12, sill, 2.25, goods[0]);
    face(s1 - 0.5, s1, 0.12, sill, 2.25, goods[0]);
    item(s0 + 0.9, s1 - 0.9, 0.14, sill, sill + 0.55, goods[1]);
    row(2, 0.2, sill + 0.55, 0.3, [lamp], { fill: 0.12, kind: LIT });
    for (const s of compact ? [s1 - 0.5] : [s0, s1 - 0.5]) {
      block(s, s + 0.5, 0.85, floor, 0.42, "#55514b");
      block(s + 0.05, s + 0.45, 0.8, 0.42, 1.05, "#56704a");
    }
  },
  // Ice cream: a freezer counter with its tubs.
  ({ item, row, goods, s0, s1, sill }) => {
    item(s0, s1, 0.2, sill, sill + 0.4, "#e4e8e6");
    row(6, 0.26, sill + 0.4, 0.1, goods, { fill: 0.8 });
    item(s0, s1, 0.16, 2.12, 2.18, lamp, LIT);
  },
  // Florist: bunches on a low stand on the pavement.
  ({ block, row, goods, s0, s1, floor }) => {
    block(s0, s1, 0.75, floor, 0.28, "#8a7358");
    row(5, 0.7, 0.28, 0.25, goods, { fill: 0.6, uneven: 0.25, solid: true });
  },
  // Books: short stacks on two shelves.
  ({ item, row, goods, s0, s1, sill }) => {
    for (const y of [sill + 0.1, sill + 0.7]) {
      item(s0, s1, 0.18, y - 0.05, y, "#6f5641");
      row(6, 0.15, y, 0.32, goods, { fill: 0.45, uneven: 0.12 });
    }
  },
];

// ------------------------------------------------------------------ Building

/** The muted fabric of a shop, a little nearer to the colour of its district. */
export function fabricOf({ type, theme }) {
  return tone(shopTypes[type].awning).clone().lerp(new T.Color(theme.accent), 0.1);
}

// Metres above the pavement. The shader paints its plain shop windows and their
// coloured band up to 4.2 m, so the surround has to cover them.
const HEAD = 2.95, // top of the glazing
  BAND = 4, // top of the sign band
  PIER = 0.35, // width
  DOOR = 1.75; // far jamb of the door, from the end of the front

/** One front at `slot`, { type, mid, half } on the wall of the site. */
function addFront(batch, site, slot, { foot, rise }, { unit, vertical, compact }) {
  const { type, mid, half } = slot,
    { a, ux, uz, nx, nz } = site.front,
    look = shopTypes[type],
    { sill } = look;
  const chance = hash(site.x + type, site.z),
    way = chance < 0.5 ? 1 : -1, // the door is at either end
    wide = 2 * half,
    floor = -rise;
  const paint = (c) => (typeof c === "string" ? tone(c) : c);
  const wall = tone(look.walls[Math.floor(chance * 16) % look.walls.length]),
    frame = tone(look.frame),
    cover = fabricOf({ type, theme: site.theme });

  /** `s` metres from the end with the door, `out` metres before the wall. */
  const at = (s, out, y) => {
    const along = mid + way * (s - half);
    return [
      a[0] + (along * ux + out * nx) / unit,
      foot + (rise + y) * vertical,
      a[1] + (along * uz + out * nz) / unit,
    ];
  };
  /** Two lower corners, then two upper ones, which may have a colour of their own. */
  function quad(corners, n, low, kind, high = low) {
    const [p, q, r] = corners.map((c) => new T.Vector3(...c));
    const turned = q.sub(p).cross(r.sub(p)).dot(new T.Vector3(...n)) < 0;
    const points = corners.map((c, i) => [c, paint(i < 2 ? low : high)]);
    const [k] = (turned ? points.reverse() : points).map(([c, color]) =>
      batch.push(...c, ...n, color, 0, 0, kind),
    );
    batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const face = (s0, s1, out, y0, y1, color, kind = SOLID, high) =>
    quad([at(s0, out, y0), at(s1, out, y0), at(s1, out, y1), at(s0, out, y1)], [nx, 0, nz], color, kind, high);
  const lid = (s0, s1, out, y, color, kind = SOLID) =>
    quad([at(s0, 0, y), at(s1, 0, y), at(s1, out, y), at(s0, out, y)], [0, 1, 0], color, kind);
  function ends(s0, s1, out, y0, y1, color, kind = SOLID) {
    for (const [s, k] of [[s0, -way], [s1, way]])
      quad([at(s, 0, y0), at(s, out, y0), at(s, out, y1), at(s, 0, y1)], [ux * k, 0, uz * k], color, kind);
  }
  function block(s0, s1, out, y0, y1, color, kind) {
    face(s0, s1, out, y0, y1, color, kind);
    lid(s0, s1, out, y1, color, kind);
    ends(s0, s1, out, y0, y1, color, kind);
  }
  /** Small goods. Phones only get their faces. */
  function item(s0, s1, out, y0, y1, color, kind) {
    face(s0, s1, out, y0, y1, color, kind);
    if (!compact) lid(s0, s1, out, y1, color, kind);
  }

  // Surround: two piers, the wall below the window, a step and the sign band.
  const end = wide - PIER;
  block(0, PIER, 0.36, floor, HEAD, wall);
  block(end, wide, 0.36, floor, HEAD, wall);
  block(DOOR, end, 0.32, floor, sill, wall);
  block(PIER, DOOR, 0.7, floor, 0.1, "#a5a39b");
  block(0, wide, 0.42, HEAD, BAND, wall);
  // The sign is a plain panel with a thin light below it, and carries no name.
  const panel = Math.min(half * 0.6, 2.6);
  face(half - panel, half + panel, 0.47, 3.36, 3.82, look.sign, GLOW);
  face(half - panel, half + panel, 0.47, 3.24, 3.3, lamp, LIT);

  // Glazing lies 30 cm behind the piers: warm depth below, the sky's reflection above.
  face(PIER, DOOR, 0.06, 0.1, HEAD, "#5b5447", LIT, "#3a484c");
  face(DOOR, end, 0.06, sill, HEAD, "#665d4d", LIT, "#3a484c");
  const bays = compact
    ? Math.max(1, Math.min(3, Math.round((end - DOOR) / 3)))
    : Math.max(2, Math.min(4, Math.round((end - DOOR) / 1.9)));
  for (let i = 0; i <= bays; i++) {
    const s = DOOR + 0.05 + ((end - DOOR - 0.1) * i) / bays;
    face(s - 0.05, s + 0.05, 0.3, sill, HEAD, frame);
    if (!compact) ends(s - 0.05, s + 0.05, 0.3, sill, HEAD, frame);
  }
  if (!compact) {
    rail(DOOR, end, 0.28, 2.3, 2.38, frame);
    rail(0, wide, 0.5, BAND, BAND + 0.08, look.frame);
    face(PIER, DOOR, 0.14, 2.2, 2.3, frame);
    face(PIER, DOOR, 0.14, 0.1, 0.3, frame);
    face(DOOR - 0.3, DOOR - 0.24, 0.2, 0.9, 1.5, "#c4c2ba");
  }
  /** A long rail, whose ends hardly show. */
  function rail(s0, s1, out, y0, y1, color) {
    face(s0, s1, out, y0, y1, color);
    lid(s0, s1, out, y1, color);
  }

  // A short awning, or a thin canopy, below the sign.
  if (look.cover === "fabric") {
    const [s0, s1, inner, outer, low, high] = [PIER, end, 0.43, 1.15, 2.75, 3.18];
    const run = (outer - inner) / unit,
      climb = (high - low) * vertical,
      l = Math.hypot(run, climb),
      up = [(nx * climb) / l, run / l, (nz * climb) / l];
    const slope = [at(s0, outer, low), at(s1, outer, low), at(s1, inner, high), at(s0, inner, high)];
    quad(slope, up, cover, GLOW);
    face(s0, s1, outer, low - 0.16, low, cover.clone().multiplyScalar(0.85), GLOW);
    for (const [s, k] of [[s0, -way], [s1, way]])
      quad(
        [at(s, inner, low - 0.16), at(s, outer, low - 0.16), at(s, outer, low), at(s, inner, high)],
        [ux * k, 0, uz * k], cover, GLOW,
      );
    // Seen from below, and there for the shadow.
    if (!compact) quad(slope, up.map((v) => -v), cover, GLOW);
  } else {
    block(PIER, end, 1.05, 2.86, 2.98, cover);
    if (!compact)
      quad(
        [at(PIER, 0, 2.86), at(end, 0, 2.86), at(end, 1.05, 2.86), at(PIER, 1.05, 2.86)],
        [0, -1, 0], cover, SOLID,
      );
  }

  const s0 = DOOR + 0.2,
    s1 = end - 0.15;
  /** `count` goods in turn from `colors`, each `fill` of its share of the window. */
  function row(count, out, y, tall, colors, { fill = 0.7, uneven = 0, kind, solid = false } = {}) {
    const n = compact ? Math.min(3, count) : count,
      share = (s1 - s0) / n;
    for (let i = 0; i < n; i++) {
      const s = s0 + (i + 0.5) * share,
        w = (share * fill) / 2,
        top = y + tall + uneven * hash(type + 3, i + y);
      const color = colors[i % colors.length];
      if (!solid) item(s - w, s + w, out, y, top, color, kind);
      else if (compact) rail(s - w, s + w, out, y, top, color);
      else block(s - w, s + w, out, y, top, color, kind);
    }
  }
  displays[type]({ face, item, block, row, goods: look.goods, s0, s1, sill, floor, compact });
}

/**
 * Build planned shops into a chunk's batch, never beyond SPECIALTY_CAP.
 * `survey(building, front)` gives its foot and rise. Returns the sites with `open`, which is
 * false where `paved` (see createRoadIndex) leaves no room for a front, and with only
 * those of `more` that have room.
 */
export function addSpecialtyShops(batch, sites, survey, { unit, vertical, compact, paved = () => false }) {
  const { shops } = SPECIALTY_CAP[compact ? "compact" : "desktop"];
  return sites.slice(0, shops).map((site) => {
    const { front, type } = site,
      open = !onRoad(front, unit, paved),
      more = open ? site.more.filter((slot) => !onRoad(front, unit, paved, slot)) : [];
    if (open)
      for (const slot of [{ type, mid: front.mid, half: front.half }, ...more])
        addFront(batch, site, slot, survey(site.building, front), { unit, vertical, compact });
    return { ...site, open, more };
  });
}
