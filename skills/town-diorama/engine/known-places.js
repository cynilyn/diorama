import * as T from "three";
import { outlineHash } from "./outline-hash.js";
import { FAMILY, footprint, withFamily } from "./building-types.js";
import { pavementOf } from "./road-metres.js";

// The places that a neighbourhood knows, `places` in the plan: what sort each building of them is,
// how high it is, what it is clad in and where its front is. known-detail.js draws them. What the
// plan does not tell, such as the cladding and what stands before the way in, follows from the sort.

const tones = (list) => list.map((hex) => new T.Color(hex));

const GYM = 6; // metres from which the second building of a school is its gym
/** Walls clad in sheets, by the size and the lie of these, see `clad` in roof-finish.js. */
export const CLAD = { stone: 0, sheet: 1, rib: 2, slit: 3, tile: 4, brick: 5 };

// `type` and `family` as in building-types.js, `look` chooses among its windows. Those with a
// `clad` have closed walls. `own` ones have a roof of their own, not one of roof-detail.js.
// `parts` are the tones of what only this sort has, by the names that known-small.js gives them.
const looks = {
  store: { type: 2, clad: CLAD.slit, walls: ["#dfd9cd", "#d2d3cf", "#d9cbb6", "#e5e2da"], roofs: ["#bdbab0", "#c9c3b7"], marks: ["#8a6b4f", "#5f7f86", "#9a5a4c", "#6e7a66"] },
  bigbox: { type: 3, clad: CLAD.sheet, walls: ["#e1e2dd", "#ccd1d2", "#d9d4c8"], roofs: ["#c9cdca", "#b9bdb8"], marks: ["#3f6f8f", "#c08a3e", "#a5503f", "#4f7f63"] },
  hospital: { type: 2, family: FAMILY.picture, look: 0, walls: ["#e7e4dc", "#dfe5e4", "#e8dfd1"], roofs: ["#b9c4bb", "#c5c2b8"], marks: ["#4f8f7c", "#5b86a5"] },
  culture: { type: 2, clad: CLAD.stone, walls: ["#d9d1c2", "#c9c6bd", "#e1ddd3", "#bfb19e"], roofs: ["#c4c0b6", "#aeb1ad"], marks: ["#7a5f4c", "#8f7a55"] },
  arena: { type: 3, clad: CLAD.rib, own: true, walls: ["#e0e3e2", "#cbd3d6", "#e4e0d6"], roofs: ["#e6e8e6", "#cfd9dd", "#d9d6cc"], marks: ["#4d7f9c", "#5c8f86", "#a86a4a"] },
  civic: { type: 2, family: FAMILY.finned, look: 1, walls: ["#ddd7ca", "#cfcdc6", "#e2ded5"], roofs: ["#b8bdb7", "#c5c0b4"], marks: ["#5f7f9a", "#7d8a72"] },
  market: { type: 3, family: FAMILY.panel, look: 0, own: true, walls: ["#d9d3c4", "#cdd3d1"], roofs: ["#8fa9b0", "#a9b7a6", "#b7a58d"], marks: ["#b8683f", "#4f8583", "#c79a4e"] },
  terminal: { type: 2, family: FAMILY.glazed, look: 0, walls: ["#d5dadb", "#c8cfd0"], roofs: ["#c5c9c6", "#b6bbb9"], marks: ["#3f7590", "#c08a3e"] },
  school: { type: 2, clad: CLAD.stone, walls: ["#e4dccb", "#dcd9cf", "#e2d6c0"], roofs: ["#b7b3a8", "#a9b3a9", "#c1bcae"], marks: ["#a9674f", "#6f8ea3", "#7f957c", "#b98d55"] },
  campus: { type: 2, clad: CLAD.brick, walls: ["#9c5b49", "#8d5243", "#a86b52", "#b8926f"], roofs: ["#b7b3a8", "#a9b3a9"], marks: ["#4f6a5c", "#5a5f7a", "#7a4f45"] },
  hotel: { type: 2, clad: CLAD.stone, walls: ["#e4dfd3", "#cfc3b0", "#d9dbd8"], roofs: ["#c2beb3"], marks: ["#8f7446", "#5c6f78"] },
  hanok: { type: 0, own: true, walls: ["#ece6d8", "#e6dcc8", "#ddd2bd"], roofs: ["#55606a", "#5e6870", "#4e5963"], marks: ["#6b4a33", "#5a4030"] },
  fire: { type: 2, family: FAMILY.picture, look: 0, own: true, walls: ["#dbd6cb", "#cfcbc1", "#d6c7b4"], roofs: ["#b8bdb7", "#a9b3a9"], marks: ["#a5463a", "#9b4034"], parts: { trim: "#e6e2d8", engine: "#a93a30" } },
  bath: { type: 2, clad: CLAD.tile, own: true, walls: ["#d9d2c3", "#c4cbc6", "#cdb7a3"], roofs: ["#a9bfb2", "#c1bcae"], marks: ["#5f8489", "#7a6a5c", "#6f7f6a"], parts: { brick: "#98604c", pale: "#dcd8cc", tank: "#6f8f9e" } },
  church: { type: 2, clad: CLAD.brick, own: true, walls: ["#a2624c", "#94553f", "#ddd6c8"], roofs: ["#575e62", "#6b5a50", "#5d6a66"], marks: ["#6b4a33"], parts: { glass: "#4d626e", cross: "#f0ede4" } },
  kindergarten: { type: 2, clad: CLAD.stone, own: true, walls: ["#e6dfcf", "#e0dbd0", "#e5d8c2"], roofs: ["#b9c4bb", "#c9c3b7"], marks: ["#b08a5a", "#8a9c7c"], parts: { bays: ["#cda978", "#93a68a", "#b58270", "#8aa0a8"], roof: "#9c6350", ground: ["#93a487", "#b39a76"] } },
  parkingtower: { type: 2, clad: CLAD.rib, own: true, walls: ["#d5d8d5", "#c3cbcd", "#d9d2c4"], roofs: ["#b9bdb8", "#a9aeac"], marks: ["#5b7f93", "#7f8f78", "#a07a5c"], parts: { trim: "#8f979a", warn: "#c79c48", disc: "#8b8f8e" } },
  parkingdeck: { type: 2, clad: CLAD.stone, own: true, walls: ["#dcdad2", "#cfd0cb", "#d8cfbf"], roofs: ["#a3a59f", "#9b9f9c"], marks: ["#5f7f92", "#7c8f74", "#a5765a"], parts: { shade: "#4a4f51", floor: "#83857f", trim: "#aeb0aa", warn: "#d0a448", sign: "#33393d" } },
  inn: { type: 2, clad: CLAD.tile, walls: ["#cbb9a4", "#b9a08c", "#b7b5ab", "#c7c2b4"], roofs: ["#a9bfb2", "#c1bcae"], marks: ["#7d5a4c", "#5f7480", "#8a7650"], parts: { trim: "#d9d3c6", base: "#6f6a64", strips: ["#5f7f78", "#6b8b84", "#56756e"] } },
  post: { type: 2, family: FAMILY.picture, look: 0, own: true, walls: ["#e9e5da", "#dfdcd2", "#e4dccd"], roofs: ["#b8bdb7", "#c1bcae"], marks: ["#a83a30"], parts: { trim: "#f1eee6" } },
  police: { type: 2, family: FAMILY.picture, look: 0, own: true, walls: ["#e6e6e0", "#dcdfde", "#e2dccf"], roofs: ["#b3b9ba", "#a9b3a9"], marks: ["#2f4f7a"], parts: { trim: "#f1f1ec", warn: "#d0a448" } },
  hall: { type: 2, clad: CLAD.brick, own: true, walls: ["#a86a50", "#b58a68", "#ddd2bd"], roofs: ["#4f6b8a", "#8a4a3c", "#5a6a5c"], marks: ["#6d4c36"], parts: { trim: "#ece7da", deck: "#a5754c" } },
  // The hall of an underground station, whose roof has the colour of the line if the plan tells one.
  metro: { type: 2, clad: CLAD.stone, own: true, walls: ["#e3ded2", "#d8d8d2"], roofs: ["#dfe2de"], marks: ["#2f6ea5"], parts: { frame: "#5a666b", glass: "#7fa3ad", pale: "#f1efe7" } },
  construction: { type: 2, clad: CLAD.sheet, own: true, walls: ["#dfe0da", "#d3d9da", "#e2dccf"], roofs: ["#b9bdb8"], marks: ["#5f8aa0", "#6f9a7c", "#c08a4e"], parts: {
    soil: "#a08a68", slab: "#a3a39c", slab2: "#b4b3ab", core: "#97978f", nets: ["#6f9a8c", "#79a294", "#668f82", "#83a89a"], rib: "#b9bdb8", pipe: "#8f9698", board: "#b59468",
    crane: "#d8a63c", weight: "#8b8b85", lamp: "#e0654a", rust: "#8a5a40", gate: "#7f98a3", cabin: "#e3e4de", cabin2: "#9db4bf" } },
};
for (const look of Object.values(looks)) {
  for (const key of ["walls", "roofs", "marks"]) look[key] = tones(look[key]);
  look.parts = Object.fromEntries(Object.entries(look.parts ?? {}).map(([name, hex]) => [name, Array.isArray(hex) ? tones(hex) : new T.Color(hex)]));
}
export const KINDS = Object.keys(looks);

/** Straw on the roofs of farm houses. */
const straw = tones(["#b79f6c", "#a8905f", "#c2ab7a"]);
const HANOK_AREA = 120; // square metres from which a house is one of the gentry
const HALL = 28; // metres from which a large shop has storeys instead of one hall
const PODIUM_STOREY = 4.8; // metres of a storey below a tower, which has shops or surgeries

const noise = (x, z) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const pick = (list, n) => list[Math.min(list.length - 1, Math.floor(n * list.length))];

// ------------------------------------------------------------------ Outlines

export function within(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
      inside = !inside;
  return inside;
}
/** The middle of the area of an outline. */
export function middleOf(p) {
  const [ox, oz] = p[0];
  let area = 0,
    x = 0,
    z = 0;
  p.forEach(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length],
      cross = (a - ox) * (d - oz) - (c - ox) * (b - oz);
    area += cross;
    x += (a + c - 2 * ox) * cross;
    z += (b + d - 2 * oz) * cross;
  });
  return area ? [ox + x / area / 3, oz + z / area / 3] : [ox, oz];
}
/** The convex outline around some points. */
export function hullOf(points) {
  const list = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    half = (from) => {
      const out = [];
      for (const q of from) {
        while (out.length > 1) {
          const [a, b] = out.slice(-2);
          if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
          out.pop();
        }
        out.push(q);
      }
      return out.slice(0, -1);
    };
  return [...half(list), ...half(list.reverse())];
}
const offLine = ([x, z], [a, b], [c, d]) => {
  const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
  return Math.hypot(x - a - t * (c - a), z - b - t * (d - b));
};
/** How far a point is from an outline. */
const offOutline = (q, p) => Math.min(...p.map((a, i) => offLine(q, a, p[(i + 1) % p.length])));
/**
 * Stands that bend around a field, or null for any other outline: the `hull` around both, its
 * edge `from`–`to` that closes the field, and `depth(point)`, the distance from the outer walls.
 */
export function horseshoe(p, unit) {
  const hull = hullOf(p);
  if (footprint(p, unit) > 0.8 * footprint(hull, unit)) return null;
  const edges = hull.map((a, i) => [a, hull[(i + 1) % hull.length]]),
    open = ([a, b]) => (offOutline([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], p) * unit > 3 ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0),
    gap = edges.reduce((best, edge) => (open(edge) > open(best) ? edge : best));
  const outer = open(gap) ? edges.filter((edge) => edge !== gap) : edges;
  return { hull, from: gap[0], to: gap[1], depth: (q) => Math.min(...outer.map(([a, b]) => offLine(q, a, b))) * unit };
}
/** The direction of the longest wall. */
export function axisOf(p) {
  let best = [1, 0],
    most = 0;
  p.forEach(([x, z], i) => {
    const [u, v] = p[(i + 1) % p.length],
      l = Math.hypot(u - x, v - z);
    if (l > most) [most, best] = [l, [(u - x) / l, (v - z) / l]];
  });
  return best;
}
const rectangle = ([x, z], [ux, uz], a, b) =>
  [[-a, -b], [a, -b], [a, b], [-a, b]].map(([s, t]) => [x + s * ux - t * uz, z + s * uz + t * ux]);

/**
 * A rectangle of `area` square units along the longest wall and inside the outline, as close to
 * `aim` as it goes, or nothing. Of the `shapes`, length by width, the first that fits is taken.
 */
export function roomIn(p, area, shapes, aim = middleOf(p)) {
  const [ux, uz] = axisOf(p),
    [xs, zs] = [0, 1].map((k) => p.map((q) => q[k])),
    [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const spots = [aim];
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) spots.push([x0 + (i / 12) * (x1 - x0), z0 + (j / 12) * (z1 - z0)]);
  const far = ([x, z]) => Math.hypot(x - aim[0], z - aim[1]);
  spots.sort((a, b) => far(a) - far(b));
  for (const shape of shapes)
    for (const axis of [[ux, uz], [-uz, ux]])
      for (const spot of spots) {
        const b = Math.sqrt(area / shape) / 2,
          room = rectangle(spot, axis, b * shape, b);
        const fits = room.every(([x, z], i) => {
          const [u, v] = room[(i + 1) % 4];
          return [0, 0.25, 0.5, 0.75].every((t) => within(p, x + (u - x) * t, z + (v - z) * t));
        });
        if (fits) return room;
      }
}

// ---------------------------------------------------------------------- Data

/**
 * Marks the buildings of the known places of `file` with `known`: { kind, place, lead, tower,
 * open }, and gives them their real height, their storeys and the look of their sort. Call it as
 * the last thing that needs the order of the map, as it adds the towers that stand on a wide
 * base, and joins the parts of a stadium. `bound(building)` gives a new one its box.
 */
export function applyKnown(buildings, file, { precision, unit, bound = (b) => b }) {
  const added = [],
    gone = new Set();
  (file?.places ?? []).forEach(({ kind: sort, real, why = {}, buildings: own }, place) => {
    const kind = sort === "bigbox" && (real?.h ?? buildings[own[0][0]]?.h) >= HALL ? "store" : sort,
      look = looks[kind],
      list = own.map(([i, hash]) => buildings[i] && outlineHash(buildings[i].p, precision) === hash && buildings[i]);
    if (!look) return;
    list.forEach((b, k) => {
      if (!b) return;
      b.known = { kind, place, lead: k === 0, tag: why.tag };
      if (kind === "school" && k === 1 && b.h >= GYM) b.known.hall = true;
      b.type = look.type;
      if (real?.of === k) Object.assign(b, { h: real.h, floors: real.floors });
      if (kind === "hanok" && !b.floors) lowerHanok(b, unit);
      const { tower } = real?.of === k ? real : {};
      if (!tower) return;
      const slim = kind === "hospital" ? [3.2, 2.4, 1.6, 1] : [1.7, 1.3, 1],
        p = roomIn(b.p, tower.plate / unit ** 2, slim);
      if (!p) return;
      const high = { p, h: b.h, floors: b.floors, type: b.type, known: { kind, place, tower: true, tag: why.tag } };
      b.h = Math.round(Math.min(b.h * 0.5, tower.from * PODIUM_STOREY));
      b.floors = tower.from;
      added.push(bound(high));
    });
    // The borders of a map may cut large grounds, and a stadium is one ring of seats.
    const parts = list.filter(Boolean);
    if (kind !== "arena" || !parts.length) return;
    const bend = parts.length === 1 && horseshoe(parts[0].p, unit),
      main = bend && mainStand(buildings, bend, unit);
    if (main) {
      main.known = { kind, place, lead: false, tag: why.tag, field: middleOf(bend.hull) };
      main.type = look.type;
    }
    if (why.tag !== "open") return;
    const hull = hullOf(parts.flatMap(({ p }) => p));
    if (parts.reduce((sum, { p }) => sum + footprint(p, unit), 0) < 0.8 * footprint(hull, unit)) return;
    const [first, ...rest] = parts;
    first.p = hull;
    first.known.open = true;
    bound(first);
    for (const b of rest) gone.add(b);
  });
  for (let i = buildings.length - 1; gone.size && i >= 0; i--) if (gone.delete(buildings[i])) buildings.splice(i, 1);
  buildings.push(...added);
  return buildings;
}

/** The long building that closes the open side of a stadium: the seats with a roof above them. */
function mainStand(buildings, { from, to }, unit) {
  const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2],
    wide = Math.hypot(to[0] - from[0], to[1] - from[1]);
  return buildings.find((b) => {
    if (b.known || Math.hypot(b.p[0][0] - middle[0], b.p[0][1] - middle[1]) > wide * 1.5) return false;
    const [ux, uz] = axisOf(b.p),
      along = b.p.map(([x, z]) => x * ux + z * uz),
      long = Math.max(...along) - Math.min(...along),
      deep = (footprint(b.p, unit) / unit ** 2 / long) * unit;
    // Beside the opening, along most of it, and as deep as seats are.
    return offOutline(middle, b.p) * unit < 20 && long > 0.5 * wide && deep > 12 && deep < 50
      && Math.abs((ux * (to[0] - from[0]) + uz * (to[1] - from[1])) / wide) > 0.9;
  });
}

/** Old houses are lower than those of brick, whatever height the plan has for them. Some of a village of `straw` have such roofs. */
function lowerHanok(b, unit) {
  const small = footprint(b.p, unit) <= HANOK_AREA;
  b.h = small ? 3.4 : 4.2;
  b.known.straw = b.known.tag === "straw" && (small || noise(...b.p[0]) < 0.4);
}

/** Gives known buildings the walls and colours of their sort. Call it after classify(). */
export function dressKnown(buildings) {
  for (const b of buildings) {
    if (!b.known) continue;
    const { kind, place, straw: thatched } = b.known,
      { family = FAMILY.plain, look = 0, clad, walls, roofs, marks, parts } = looks[kind];
    // All of one place look alike, but every old house is on its own.
    const n = kind === "hanok" ? noise(...b.p[0]) : noise(place * 3.7 + 1, place),
      office = b.known.tower && clad !== undefined, // above a shop
      wall = pick(walls, n),
      roof = thatched ? pick(straw, (n * 7) % 1) : pick(roofs, (n * 5) % 1);
    b.shop = false; // it has a front of its own instead of awnings
    b.style = withFamily((Math.floor(n * 1024) & ~(3 << 3)) | (look << 3), office ? FAMILY.glazed : family);
    b.tones = { wall, roof, plant: wall.clone().lerp(new T.Color("#eceee6"), 0.3), mark: /^#/.test(b.known.tag ?? "") ? new T.Color(b.known.tag) : pick(marks, (n * 11) % 1), parts };
    if (clad !== undefined && !office) b.clad = clad;
  }
}
/** Whether a building has a roof that roof-detail.js must leave alone. */
export const ownRoof = (b) => Boolean(b.known && (looks[b.known.kind].own || b.known.hall));

// --------------------------------------------------------------------- Fronts

const REACH = 50; // metres before a wall within which a street makes it the front
const STREET = { primary: 30, trunk: 26, secondary: 28, tertiary: 24, minor: 16, service: 9, motorway: -20 };
/** Those to which cars drive over the pavement. Their court goes on up to it. */
export const DRIVES = new Set(["fire", "parkingtower", "parkingdeck", "inn", "construction"]);
const SPARE = 1.5; // metres behind the pavement of a street

/**
 * Finds the front of every leading building: the wall with a street and free ground before it.
 * Sets `front`: the `side` of sidesOf(), its `length`, `s`, the middle of the way in along it, and
 * `free`, the metres before it and to both sides that nothing else takes. All in metres. It
 * keeps off the mapped ones of `parks`, unless there is no other wall.
 */
export function planFronts({ buildings, roads, areas, parks = [] }, { sidesOf, unit }) {
  // Few buildings ask, so an index of the whole map would cost more than it saves.
  const meet = (list, [l, r, t, u]) => list.filter(({ box }) => box[0] < r && box[1] > l && box[2] < u && box[3] > t);
  const streets = roads.filter(({ kind }) => kind !== "rail" && kind !== "path"),
    kept = areas.filter(({ kind }) => kind === "water" || kind === "pitch"),
    lots = parks.filter(({ mapped }) => mapped).flatMap(({ box, ground }) => ground.map((ring) => ({ box, rings: [ring] })));
  for (const b of buildings) {
    if (!b.known || b.known.tower || b.known.kind === "hanok") continue;
    const pad = (REACH + 10) / unit,
      around = [b.box[0] - pad, b.box[1] + pad, b.box[2] - pad, b.box[3] + pad],
      all = [streets, buildings, [...kept, ...lots]].map((list) => meet(list, around));
    /** Metres before a wall that are free, and the kind of the street that ends them. */
    const look = ({ a, ux, uz, nx, nz }, s) => {
      const [x0, z0] = [a.x + (s * ux) / unit, a.y + (s * uz) / unit],
        [x1, z1] = [x0 + (REACH * nx) / unit, z0 + (REACH * nz) / unit],
        ray = [Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)],
        [ways, houses, grounds] = all.map((list) => meet(list, ray)),
        others = houses.filter((o) => o !== b && !(o.known?.tower && o.known.place === b.known.place));
      for (let out = 1.5; out <= REACH; out += 1.5) {
        const x = a.x + (s * ux + out * nx) / unit,
          z = a.y + (s * uz + out * nz) / unit;
        if (within(b.p, x, z) || others.some(({ box: [l, r, t, u], p }) => x > l && x < r && z > t && z < u && within(p, x, z))) return { free: Math.max(0, out - 1.5) };
        const field = grounds.find(({ box: [l, r, t, u], rings }) => x > l && x < r && z > t && z < u && within(rings[0], x, z));
        if (field) return { free: Math.max(0, out - 1.5), yard: field.kind === "pitch" };
        const road = ways.find((way) => onWay(way, x, z, unit));
        if (road) return { free: Math.max(0, out - 1.5 - (road.kind === "service" ? 1 : pavementOf(road) + SPARE)), road, out };
      }
      return { free: REACH };
    };
    let best, door;
    const { sides } = sidesOf(b.p),
      least = Math.min(...sides.map(({ l }) => l * unit).filter((l) => l >= 9));
    const search = () => sides.forEach((side) => {
      const length = side.l * unit;
      if (length < (b.known.kind === "parkingtower" ? 6 : 9)) return;
      for (const share of length > 60 ? [0.5, 0.25, 0.75] : [0.5]) {
        const s = share * length,
          { road, out, yard, ...middle } = look(side, s),
          aside = Math.min(9, length / 2 - 1),
          free = Math.min(middle.free, look(side, s - aside).free, look(side, s + aside).free),
          // A church shows its gable to the street.
          gable = b.known.kind === "church" && length > 1.2 * least ? 20 : 0,
          // A school looks at its yard, and turns its back to the street.
          worth = -gable + (yard && b.known.kind === "school" ? 60 : 0) + (road && !road.bridge ? (STREET[road.kind] ?? 8) - 0.35 * out : -12) + 0.3 * Math.min(length, 50) + Math.min(free, 14) - (share === 0.5 ? 0 : 1);
        if (free < 2.5) continue;
        const front = { side, length, s, free, worth, street: Boolean(road) };
        if (!(best?.worth >= worth)) best = front;
        // The deep ground of a terminal is for its coaches, see known-terminal.js, if people get in from another street.
        if (road && !road.bridge && (free < 25 || length < 21) && !(door?.worth >= worth)) door = front;
      }
    });
    search();
    if (!best) {
      all[2] = meet(kept, around);
      search();
    }
    if (b.known.kind === "terminal" && door) best = door;
    if (best) b.front = best;
  }
}
function onWay({ p, w }, x, z, unit) {
  const reach = w / 2 / unit;
  for (let i = 1; i < p.length; i++) {
    const [a, c] = [p[i - 1], p[i]],
      [dx, dz] = [c[0] - a[0], c[1] - a[1]],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z) < reach) return true;
  }
  return false;
}
