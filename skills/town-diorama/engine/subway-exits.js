// The ways down to underground stations: a stairwell on the pavement under a roof of glass, where the
// map has an exit. It only tells the point and the number, so which way the stairs go, how they are
// roofed and the pole beside them are a guess. A station without any mapped exit gets four made-up
// ones at its street. Those with a model of their own are left to it, see regional-subway.js.

import { Color } from "three";
import { addBar } from "./bars.js";
import { inside } from "./block-paving.js";

/** Metres. A station so close to rails is above the ground, and its exits are doors. */
export const TRACKS = 90;
const LINE = "#2f6ea5"; // where the region does not tell the colour of its line
const WELL = { long: 10.5, half: 2.1 }, // metres, with its walls
  ROUND = 0.9, // metres of paving around the walls
  KERB = 0.95, // from the carriageway to the wall
  AWNING = 1.6, // from the wall to that of a house, whose awnings reach out
  DOOR = 2.6, // and before the first step
  POLE = 0.45, // from the wall to the sign
  BOARD = { from: -1.9, to: 0.5, low: 4.3, high: 5.7, half: 0.13 }, // of the name on it, across from the pole and above the roof
  REACH = 28, // to the street that an exit belongs to
  OWN = 400, // from an exit to its station
  STEP = 0.3, // metres up from the pavement to the door that nobody minds
  TREAD = 0.3, // of the steps up to it, with the most that one of them rises
  RISER = 0.18,
  PAVED = 0.14, // from the ground to the paving
  CLIMB = 15, // what a metre more is worth, in metres along the street
  SLIDES = [0, 3, -3, 6, -6, 9, -9, 13, -13, 17, -17],
  OPEN = 0.28; // share of the stations whose stairs have no roof
const STREETS = new Set(["primary", "secondary", "tertiary", "trunk", "minor"]);
const tone = (hex) => new Color(hex);
const paving = tone("#d9d1c2"),
  stone = tone("#c9c3b6"),
  cap = tone("#e4dfd3"),
  steel = tone("#8b979b"),
  dark = tone("#39464c"),
  glass = [tone("#a9ced2"), tone("#c0dcdc")],
  pane = tone("#bcd8d9"),
  light = tone("#ffe2a6"),
  yellow = tone("#e3b23c"),
  steps = ["#b9b3a6", "#9c978d", "#7d7a74", "#5f5e5c", "#434547", "#2c3034", "#1d2126"].map(tone);
const PLAIN = -1,
  LIT = -3, // a lamp, see buildingMaterial()
  GLOW = -4; // what stands in the light of the stairs at night

const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
/** The foot of a place on a segment, and how far away it is. */
function footOn([ax, az], [bx, bz], x, z) {
  const [dx, dz] = [bx - ax, bz - az],
    l = Math.hypot(dx, dz) || 1,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l)));
  return { x: ax + dx * t, z: az + dz * t, u: dx / l, v: dz / l, far: Math.hypot(x - ax - dx * t, z - az - dz * t) };
}
/** Whether a place is less than `r` away from a line. */
function onLine(p, r, x, z) {
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1],
      dx = p[i][0] - ax,
      dz = p[i][1] - az,
      t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < r * r) return true;
  }
  return false;
}
/** The closest foot on all of the roads. */
function closest(roads, x, z, worth = (far) => far) {
  let best = null;
  for (const road of roads)
    for (let i = 1; i < road.p.length; i++) {
      const foot = footOn(road.p[i - 1], road.p[i], x, z),
        value = worth(foot.far, road);
      if (!best || value < best.value) best = { ...foot, road, value };
    }
  return best;
}
const meets = ([a, b, c, d], [e, f, g, h]) => a < f && b > e && c < h && d > g;

/**
 * The stairwells for `exits` [x, z, number] of `stations` { x, z }. `near(box)` lists those that may
 * reach into a box, as { x, z, u, v, p, box, station }: the first step in its middle, the way down
 * and the outline of the walls. `covers(x, z, metres)` tells whether a place is that close to one.
 * `rise(x, z)` is the height of the ground in metres: where the street slopes the door is at the
 * upper end, or it would stand on a wall. `known(station)` tells those that are left out. An exit in a building,
 * or without room beside its street, has none. Each station is only planned once somebody comes near.
 */
export function planExits({ exits, stations }, { roads, buildings, wet = () => false, rise = () => 0 }, unit, known = () => false) {
  const r = OWN / unit,
    plans = new Map();
  function plan(station) {
    const list = [],
      { x, z } = station,
      area = [x - r, x + r, z - r, z + r],
      // Only a few hundred of all that the map has.
      ways = roads.filter(({ box, kind }) => kind !== "path" && meets(box, area)),
      rail = closest(ways.filter(({ kind }) => kind === "rail"), x, z);
    if (known(station) || (rail && rail.far * unit < TRACKS)) return list;
    const houses = buildings.filter(({ box }) => meets(box, area)),
      lanes = ways.filter(({ kind, bridge, sunk }) => kind !== "rail" && !bridge && !sunk),
      streets = lanes.filter(({ kind }) => STREETS.has(kind));
    let own = exits.filter(([a, b]) => {
      const far = Math.hypot(a - x, b - z);
      return far < r && stations.every((o) => Math.hypot(a - o.x, b - o.z) >= far);
    });
    if (!own.length) own = madeUp(station, streets, unit);
    for (const [a, b] of own) {
      const site = settle([a, b], station, { lanes, streets, houses, wet, rise, list, unit });
      if (site) list.push(site);
    }
    return list;
  }
  const planOf = (station) => {
    if (!plans.has(station)) plans.set(station, plan(station));
    return plans.get(station);
  };
  const reach = r + 20 / unit; // from a station to the end of its stairs
  return {
    near: (box) => stations.filter(({ x, z }) => meets([x - reach, x + reach, z - reach, z + reach], box))
      .flatMap((station) => planOf(station).filter((o) => meets(o.box, box))),
    covers(x, z, metres = 0) {
      const far = reach + metres / unit;
      for (const station of stations)
        if (Math.abs(station.x - x) < far && Math.abs(station.z - z) < far && planOf(station).some((o) => reaches(o, x, z, metres, unit))) return true;
      return false;
    },
  };
}

/** Two on each side of the street of a station, 35 m away from it. */
function madeUp({ x, z }, streets, unit) {
  const street = closest(streets, x, z, (far, { w }) => far - w / 2 / unit);
  if (!street || street.far * unit > 60) return [];
  const { u, v, road } = street,
    out = (road.w / 2 + 3) / unit,
    along = 35 / unit;
  return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([s, t]) => [street.x + u * along * s - v * out * t, street.z + v * along * s + u * out * t]);
}

/** Where the stairs of an exit fit best, or null. */
function settle([x, z], station, { lanes, streets, houses, wet, rise, list, unit }) {
  if (houses.some(({ p, box }) => x > box[0] && x < box[1] && z > box[2] && z < box[3] && inside([p], [x, z]))) return null;
  const street = closest(streets, x, z, (far, { w }) => far - w / 2 / unit);
  if (!street || street.far * unit - street.road.w / 2 > REACH) return null;
  const { u, v, road } = street,
    side = (z - street.z) * u - (x - street.x) * v < 0 ? -1 : 1,
    out = [-v * side, u * side],
    least = road.w / 2 + KERB + WELL.half,
    wished = Math.max(least, street.far * unit),
    toStation = (station.x - x) * u + (station.z - z) * v < 0 ? -1 : 1;
  const tries = [];
  for (const way of [toStation, -toStation])
    for (const slide of SLIDES)
      for (const off of new Set([wished, least, least + 1.5, least + 3.5]))
        tries.push({ way, slide, off });
  for (const t of tries) {
    t.site = {
      x: street.x + (u * t.slide + out[0] * t.off) / unit, z: street.z + (v * t.slide + out[1] * t.off) / unit, u: u * t.way, v: v * t.way, station,
    };
    t.cost = Math.abs(t.slide) + 2 * Math.abs(t.off - wished) + (t.way === toStation ? 0 : 4) + CLIMB * Math.max(0, seat(t.site, rise, unit).step - STEP);
  }
  tries.sort((a, b) => a.cost - b.cost);
  const beside = lanes.filter(({ box }) => meets(box, [x - 0.4, x + 0.4, z - 0.4, z + 0.4])),
    close = houses.filter(({ box }) => meets(box, [x - 0.4, x + 0.4, z - 0.4, z + 0.4]));
  for (const { site } of tries) {
    const at = (s, t) => [site.x + (site.u * s - site.v * t) / unit, site.z + (site.v * s + site.u * t) / unit];
    const spots = [],
      walls = [];
    for (let s = -DOOR; s < WELL.long + 1; s += 1.4)
      for (const t of [-1, -0.5, 0, 0.5, 1]) {
        spots.push(at(s, t * (WELL.half + 0.4)));
        walls.push(at(s, t * (WELL.half + AWNING)));
      }
    if (walls.some((q) => close.some(({ p }) => inside([p], q))) || spots.some((q) => wet(...q) ||
      beside.some(({ p, w }) => onLine(p, (w / 2 + 0.25) / unit, ...q)) ||
      list.some((o) => reaches(o, ...q, 2.5, unit)))) continue;
    site.p = [at(0, -WELL.half), at(WELL.long, -WELL.half), at(WELL.long, WELL.half), at(0, WELL.half)];
    const [xs, zs] = [0, 1].map((k) => site.p.map((q) => q[k]));
    site.box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    return site;
  }
  return null;
}

/**
 * How the paving around the walls lies on the ground of `height(x, z)`: level with the highest
 * place below it, or the ground would fill the stairs. Before the door it is `step` above the lowest.
 */
function seat({ x, z, u, v }, height, unit) {
  const row = (s) => [-1, 0, 1].map((k) => {
    const t = k * (WELL.half + ROUND);
    return height(x + (u * s - v * t) / unit, z + (v * s + u * t) / unit);
  });
  const door = row(-DOOR),
    all = [...door, ...[0, WELL.long / 2, WELL.long + ROUND].flatMap(row)],
    high = Math.max(...all);
  return { low: Math.min(...all), high, step: high - Math.min(...door) };
}

/** Whether a place is within `metres` of the walls or of the paving before the first step. */
function reaches({ x: a, z: b, u, v }, x, z, metres, unit) {
  const [dx, dz] = [(x - a) * unit, (z - b) * unit],
    s = dx * u + dz * v,
    t = Math.abs(dz * u - dx * v);
  return s > -DOOR - metres && s < WELL.long + metres && t < WELL.half + metres;
}

/** What nobody walks through, as obstacles of walk.js: the walls with all between them, and the poles. */
export const exitPosts = (exits, ground, unit) => exits.flatMap(({ x, z, u, v }) => {
  const post = (s, t, along, across, radius) => {
    const [a, b] = [x + (u * s - v * t) / unit, z + (v * s + u * t) / unit];
    return { x: a, z: b, y: ground(a, b), ex: u, ez: v, along, across, radius };
  };
  return [post(WELL.long / 2, 0, WELL.long / 2, WELL.half, 0), post(-0.5, WELL.half + POLE, 0, 0, 0.12)];
});

/** What a station is called on its signs. */
export const stationWord = ({ name }) => (name ? (/[역站]$/.test(name) ? name : `${name}역`) : null);
const face = { board: "#f4f2ea", ink: "#22343f", shine: [0.45, 0.05] };
/** The names on both sides of the signs of the `exits` whose first step `here(x, z)` accepts, for signsMesh(). */
export function exitNames(exits, { ground, unit, vertical, here }) {
  return exits.filter(({ x, z, station }) => here(x, z) && stationWord(station)).flatMap((o) => {
    const { x, z, u, v, station } = o,
      foot = seat(o, ground, unit).high + PAVED * vertical,
      t = WELL.half + POLE + (BOARD.from + BOARD.to) / 2;
    return [-1, 1].map((way) => {
      const s = -0.5 + way * BOARD.half,
        [nx, nz] = [u * way, v * way];
      return {
        a: [x + (u * s - v * t) / unit, z + (v * s + u * t) / unit], ux: -nz, uz: nx, nx, nz, foot, s: 0,
        y: (BOARD.low + BOARD.high) / 2 + 0.12, wide: BOARD.to - BOARD.from - 0.12, tall: BOARD.high - BOARD.low - 0.36, lip: 0.03, word: stationWord(station), look: face,
      };
    });
  });
}

/** The stairwells whose first step is in a rectangle, with signs in the colour of the `line`. */
export function addExits(batch, exits, [x0, z0, w, d], { ground, unit, vertical, compact, line = LINE }) {
  const sign = tone(line);
  for (const o of exits)
    if (o.x >= x0 && o.x < x0 + w && o.z >= z0 && o.z < z0 + d) addExit(batch, o, { ground, unit, vertical, sign, compact });
}

function addExit(batch, { x, z, u, v, station }, { ground, unit, vertical, sign, compact }) {
  const { long, half } = WELL,
    /** Metres along the way down, to its right and up from the level of the paving. */
    plan = (s, t) => [x + (u * s - v * t) / unit, z + (v * s + u * t) / unit],
    { low, high, step } = seat({ x, z, u, v }, ground, unit),
    level = high + PAVED * vertical,
    climb = step / vertical + PAVED,
    base = (low - level) / vertical - 0.3,
    point = (s, t, h) => {
      const [a, b] = plan(s, t);
      return [a, level + h * vertical, b];
    };
  const box = (s0, s1, t0, t1, h0, h1, wall, roof = wall, kind = PLAIN) =>
    batch.add([plan(s0, t0), plan(s1, t0), plan(s1, t1), plan(s0, t1)], level + h0 * vertical, level + h1 * vertical, h1 - h0, wall, roof, kind);
  /** A pane that shows from both sides. */
  const sheet = (corners, color, kind = GLOW) => {
    const [a, b, , e] = corners,
      [f, g] = [b, e].map((q) => q.map((n, k) => n - a[k])),
      n = [f[1] * g[2] - f[2] * g[1], f[2] * g[0] - f[0] * g[2], f[0] * g[1] - f[1] * g[0]],
      l = Math.hypot(...n) || 1;
    for (const way of [1, -1]) {
      const k = corners.map((q) => batch.push(...q, ...n.map((m) => (m * way) / l), color, 0, 0, kind))[0];
      if (way > 0) batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
      else batch.index.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
  };
  const bar = (a, b, metres, color = steel) => addBar(batch, a, b, metres / unit, color);

  // Paving around it, with some steps up to it on a slope, and yellow blocks before the way down.
  const treads = Math.min(Math.floor((DOOR - 1) / TREAD), Math.ceil(climb / RISER) - 1),
    door = -DOOR + treads * TREAD;
  for (let i = 0; i < treads; i++)
    box(-DOOR + i * TREAD, -DOOR + (i + 1) * TREAD, -half - ROUND, half + ROUND, base, (climb * (i + 1)) / (treads + 1) - climb, stone, cap);
  box(door, long + ROUND, -half - ROUND, half + ROUND, base, 0, stone, paving);
  if (!compact) box(-0.95, -0.55, -half + 0.35, half - 0.35, 0, 0.015, yellow);
  // The ground has no hole: a low sill hides that the steps behind it only sink to the paving.
  const inner = half - 0.24;
  box(0, 0.4, -inner, inner, 0, 0.32, cap, cap, GLOW);
  const run = (long - 0.7) / steps.length;
  steps.forEach((color, i) => box(0.4 + i * run, 0.4 + (i + 1) * run, -inner, inner, 0, 0.29 - i * 0.04, color, color, GLOW));
  for (const side of [-1, 1]) {
    const [t0, t1] = side < 0 ? [-half, -inner] : [inner, half];
    box(0, long, t0, t1, 0, 1.05, stone, cap);
    const lit = side < 0 ? [t1, t1 + 0.03] : [t0 - 0.03, t0];
    box(0.1, long - 0.24, ...lit, 0, 1, stone, stone, GLOW);
    // A rail on the wall.
    if (!compact) for (const [s0, s1] of [[0.1, long - 0.3]]) bar(point(s0, side * (inner + 0.12), 1.2), point(s1, side * (inner + 0.12), 1.2), 0.06);
  }
  const roofed = pick(station.x, station.z, 1) > OPEN;
  box(long - 0.24, long, -inner, inner, 0, roofed ? 1.9 : 1.05, stone, cap);
  box(long - 0.34, long - 0.24, -inner + 0.4, inner - 0.4, 0.1, 0.85, light, light, LIT);
  if (roofed) roof();

  // The pole with the colour of the line, and the board for the name, see exitNames().
  const t = half + POLE;
  bar(point(-0.5, t, 0), point(-0.5, t, BOARD.high), 0.18, dark);
  box(-0.5 - BOARD.half, -0.5 + BOARD.half, t + BOARD.from, t + BOARD.to, BOARD.low, BOARD.high, sign, sign, GLOW);
  box(-0.62, -0.38, t - 0.55, t + 0.55, 3, 4.2, sign, sign, GLOW);
  if (!compact) {
    box(-0.64, -0.36, t - 0.57, t + 0.57, 2.86, 3, cap);
    box(-0.64, -0.36, t - 0.32, t + 0.32, 3.45, 3.8, cap, cap, LIT);
  }

  /** A vault of glass that comes down with the stairs. */
  function roof() {
    const wide = half + 0.18,
      at = (s) => 3.05 - (s > 4.2 ? ((s - 4.2) / (long - 4.2)) * 0.95 : 0),
      arch = (s) => [[-wide, 0], [-wide * 0.62, 0.42], [0, 0.6], [wide * 0.62, 0.42], [wide, 0]].map(([k, h]) => point(s, k, at(s) - 0.42 + h)),
      bays = compact ? 2 : 5,
      cuts = Array.from({ length: bays + 1 }, (_, i) => 0.7 + ((long - 0.7) * i) / bays);
    const ribs = cuts.map(arch);
    for (let i = 0; i < bays; i++)
      for (let k = 0; k < 4; k++) sheet([ribs[i][k], ribs[i][k + 1], ribs[i + 1][k + 1], ribs[i + 1][k]], glass[(i + (k === 1 || k === 2)) % 2]);
    for (const side of [-1, 1]) {
      const edge = side * (half - 0.12);
      cuts.forEach((s, i) => {
        if (compact && i % 2) return;
        bar(point(s === long ? s - 0.1 : s, edge, 1.05), point(s === long ? s - 0.1 : s, edge, at(s) - 0.42), 0.11);
      });
      if (compact) continue;
      // Glass between the wall and the roof.
      for (let i = 1; i < bays; i++)
        sheet([[cuts[i] + 0.08, 1.12], [cuts[i + 1] - 0.12, 1.12], [cuts[i + 1] - 0.12, at(cuts[i + 1]) - 0.5], [cuts[i] + 0.08, at(cuts[i]) - 0.5]].map(([s, h]) => point(s, edge, h)), pane);
      bar(ribs[0][side < 0 ? 0 : 4], point(4.2, side * wide, at(4.2) - 0.42), 0.12);
      bar(point(4.2, side * wide, at(4.2) - 0.42), ribs[bays][side < 0 ? 0 : 4], 0.12);
    }
    if (compact) return;
    for (const rib of ribs) for (let k = 0; k < 4; k++) bar(rib[k], rib[k + 1], 0.09);
    // A lamp above the first steps, and the board across them.
    box(0.62, 0.78, -half + 0.05, half - 0.05, 2.35, 2.72, dark);
    box(0.58, 0.62, -half + 0.35, half - 0.35, 2.4, 2.66, sign, sign, GLOW);
    box(0.95, 1.1, -0.9, 0.9, 2.28, 2.36, light, light, LIT);
  }
}
