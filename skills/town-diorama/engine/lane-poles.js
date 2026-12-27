// The concrete poles of the lanes and old streets, with their transformers and lamps, the wires
// between them and those to the houses. All of them are planned once for the whole town, before the
// people, the street trees and the parked cars, which are told and keep off. The plan itself keeps
// off all that a map has: roads and their corners, walls, gates and shop doors, car parks, stops,
// crossings and water. So `covers()` is the one place that tells what a pole takes.
import * as T from "three";
import { addBar, addTurned } from "./bars.js";
import { inside } from "./block-paving.js";
import { indexBoxes } from "./box-index.js";
import { pavementOf } from "./road-metres.js";
import { noise } from "./region-facades.js";

/** What poles and wires look like. Another theme replaces these alone. */
export const POLE_TONES = {
  shaft: "#b9b8b1", band: "#e2b53a", stripe: "#33373a", arm: "#8f9695", insulator: "#e6e4dc",
  can: "#a3abac", lid: "#8a9395", lamp: "#dfe2df", glow: "#ffe9bd",
  wire: "#4b5357", wireNight: "#18212a",
};
const ink = Object.fromEntries(Object.entries(POLE_TONES).map(([name, hex]) => [name, new T.Color(hex)]));

const KINDS = new Set(["service", "minor", "tertiary"]), // of the streets; those with marked lanes have cables in the ground
  QUARTERS = new Set(["residential", "commercial", "industrial", "farmland"]); // of the areas that a place of the plan may lie in
const HIGH = 9.4, // metres of a pole above the ground
  THICK = [0.2, 0.12], // metres of its radius at the foot and at the top
  APART = [28, 40], // metres from one to the next
  EVEN = 34, // and what is best
  STEP = 2, // metres between two places to try
  SHORT = 14, // metres between any two poles at least
  LINK = 42, // metres of a span to the pole of another street at most
  MOST = 3, // spans of a pole
  BACK = Math.cos((40 * Math.PI) / 180); // no second span leads back along the first
/** Metres from the edge of a carriageway to a pole, the first that is free: at the back of a pavement, or right beside a lane without one. */
const OUT = { street: [-0.25, 0.3], lane: [0.3, 0.6] }; // the first ones from the back of the pavement
const ROOM = {
  wall: 0.35, // metres from the middle of a pole to a wall
  corner: 3.5, // from a street that meets this one
  mouth: 2.2, // from a lane that does
  deck: 5, rail: 6, path: 1.8, stream: 4.5, tree: 2.2, gate: 1.6, door: 3,
  zebra: 4, light: 4, stop: 6, // beside the ends of a shelter
  shop: 1.5, // from the corner of a shop, as its door is further in
};
const CLEAR = { // metres that wires keep
  wall: 0.4, eaves: 0.9,
  roof: 4.2, // above the walls of a house below them, as gables, stair shafts and tanks rise that high
  ground: 4.6, trunk: 1.2, deck: 5,
};

/** The wires on a pole: metres towards the street and up, their width, and how much more than others they sag. */
const WIRES = [
  { t: 0.3, h: 9.32, wide: 0.05, sag: 1 }, { t: 0.85, h: 9.32, wide: 0.05, sag: 1 }, { t: 1.4, h: 9.32, wide: 0.05, sag: 1 },
  { t: 0.24, h: 8.2, wide: 0.06, sag: 1.1 },
  { t: 0.27, h: 6.5, wide: 0.14, sag: 1.5 }, { t: 0.27, h: 6.12, wide: 0.08, sag: 1.9 },
];
const FEWER = [1, 4], // of these on phones
  AROUND = [3, 4], // and of those that lead to the pole of another street
  SAG = 0.00042, // metres for each square metre of the span
  PIECES = 6; // of a wire between two poles
const DROP = { h: 7.7, reach: 13, most: 3, wide: 0.05, eaves: [2.4, 7], below: 0.45 }; // to the houses

/** Metres from a place to a line between two points, and where on it that is, from 0 to 1. */
function toLine(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax,
    dz = bz - az,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return { d: Math.hypot(x - ax - dx * t, z - az - dz * t), t };
}
const toOutline = (p, x, z) => (inside([p], [x, z]) ? 0 : Math.min(...p.map((a, i) => toLine(x, z, a, p[(i + 1) % p.length]).d)));

/** The wires between two poles as [from, to, metres of sag, width], points being [x, y, z] in units. */
export function wiresOf(a, b, { unit, vertical }, which = WIRES.map((_, i) => i)) {
  const l = Math.hypot(b.x - a.x, b.z - a.z) * unit,
    // Seen along the span, the arms may point to different sides.
    side = ({ f, g }) => f * (a.z - b.z) + g * (b.x - a.x),
    turned = side(a) * side(b) < 0,
    at = (o, { t, h }) => [o.x + (o.f * t) / unit, o.y + h * vertical, o.z + (o.g * t) / unit];
  return which.map((i) => [at(a, WIRES[i]), at(b, WIRES[turned && i < 3 ? 2 - i : i]), SAG * l * l * WIRES[i].sag, WIRES[i].wide]);
}
/** A place on a wire, `t` from 0 to 1. */
export const onWire = ([p, q, sag], t, vertical) =>
  [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * t - (k === 1 ? 4 * t * (1 - t) * sag * vertical : 0));

/** No poles at all, for a town whose plan wants none. */
const none = { list: [], spans: [], covers: () => false, wired: () => false, inRect: () => [], spansIn: () => [] };

/**
 * The poles of a map, as { list, spans, covers, wired, inRect, spansIn }. A pole is { x, z, y, u, v, f, g,
 * road, side, cans, lamp, drops }: u, v leads along its street and f, g towards it, `cans` counts its
 * transformers and `drops` are the wires to the houses. `spans` are pairs { a, b, around }, the last being
 * true from one street to another. `map.poled` are places in the blocks that have poles. `index` is that of
 * regional-streets.js, `sites` what crossingsOf() returns, `plots` are those of home-plots.js,
 * `taken(x, z, metres)` tells where something else needs the ground, `solid(x, z, metres)` where a model
 * stands through which no wire leads, and `topOf(building)` how high it is in units.
 */
export function planPoles(map, { index, sites, ground, unit, vertical, bounds: [x0, x1, z0, z1], taken, solid = taken, plots, doors = [], topOf }) {
  const m = (metres) => metres / unit,
    around = (x, z, metres) => [x - m(metres), x + m(metres), z - m(metres), z + m(metres)];
  const tops = new Map(), // of houses, as each is asked for many times
    roofOf = (b) => tops.get(b) ?? tops.set(b, topOf(b)).get(b);
  const rings = [...new Set((map.poled ?? []).map((place) => map.areas
    .filter(({ kind, rings: r }) => QUARTERS.has(kind) && inside(r, place))
    .sort((a, b) => size(b.box) - size(a.box))[0]).filter(Boolean))];
  if (!rings.length) return none;
  const blocks = indexBoxes(rings),
    houses = indexBoxes(map.buildings.map((b) => ({ b, box: boxOf(b.p, 0) })), 0.2),
    lines = (list) => indexBoxes(list.flatMap(({ p, w = 0 }) => p.slice(1).map((b, i) => ({ a: p[i], b, w, box: boxOf([p[i], b], m(w / 2 + 6)) }))), 0.3),
    paths = lines(map.roads.filter(({ kind }) => kind === "path")),
    streams = lines(map.streams ?? []),
    grounds = indexBoxes([...map.areas.filter(({ kind }) => kind === "pitch" || kind === "playground"), ...(map.footings ?? []).map(({ p, box }) => ({ rings: [p], box }))]),
    trunks = indexBoxes((map.planted ?? []).map(([x, z]) => ({ x, z, box: [x, x, z, z] })), 0.3);
  const far = (o, x, z) => Math.hypot(o.x - x, o.z - z) * unit;
  const near = (list, x, z, metres) => list(around(x, z, metres)).some(({ a, b, w }) => toLine(x, z, a, b).d * unit < w / 2 + metres);

  /** Whether something that belongs to a street needs a place. */
  const furnished = (x, z) =>
    sites.zebras.some((o) => {
      const [dx, dz] = [(x - o.x) * unit, (z - o.z) * unit];
      return Math.abs(dx * o.ux + dz * o.uz) < 2.5 + ROOM.zebra && Math.abs(dz * o.ux - dx * o.uz) < o.seg.w / 2 + 6;
    }) ||
    sites.signals.some(({ arms }) => arms.some((o) => far(o, x, z) < ROOM.light)) ||
    sites.stops.some(({ x: a, z: b, ex, ez, fx, fz, size: s }) => {
      const [dx, dz] = [(x - a) * unit, (z - b) * unit];
      return Math.abs(dx * ex + dz * ez) < s.along + ROOM.stop && Math.abs(dx * fx + dz * fz) < s.across + 3;
    });
  /** Whether a road, a railway or a bridge other than the pole's own street `road` needs it. */
  const onRoad = (road, u, v, x, z) =>
    index.near(x, z, 24).some(({ seg, foot }) => {
      const d = foot.d * unit - seg.w / 2;
      if (seg.deck || seg.road.sunk || seg.road.bridge) return d < ROOM.deck;
      if (seg.kind === "rail") return d < ROOM.rail;
      if (seg.road === road || Math.abs(seg.ux * u + seg.uz * v) > 0.95) return d < 0.25;
      return d < (seg.kind === "service" ? ROOM.mouth : ROOM.corner);
    });
  /** Whether a pole would stand in somebody's way at a gate, a parked car or the door of a shop. */
  const before = (x, z) =>
    doors.some(([a, b]) => far({ x: a, z: b }, x, z) < ROOM.door) ||
    plots.near(around(x, z, 7)).some(({ gate, cars }) =>
      (gate && toLine(x, z, ...gate).d * unit < ROOM.gate) ||
      cars.some((o) => Math.abs((z - o.z) * o.ux - (x - o.x) * o.uz) * unit < 1.4 && Math.abs((x - o.x) * o.ux + (z - o.z) * o.uz) * unit < 7));
  /** The closest wall within 6 m: metres to it, and from the place before it to its closest end, or 0 between two houses. */
  function front(x, z) {
    let best = { d: 6, off: 0, shop: false };
    for (const { b: { p, shop }, box } of houses(around(x, z, 6))) {
      if (!within(box, x, z, m(6))) continue;
      if (inside([p], [x, z])) return { d: 0, off: 0, shop };
      p.forEach((a, i) => {
        const b = p[(i + 1) % p.length],
          { d, t } = toLine(x, z, a, b);
        if (d * unit < best.d - 1e-6) best = { d: d * unit, off: Math.min(t, 1 - t) * Math.hypot(b[0] - a[0], b[1] - a[1]) * unit, shop };
      });
    }
    return best;
  }
  /** What a place on the ground costs as metres of an uneven step, or Infinity where no pole can stand. */
  function costOf(road, u, v, x, z) {
    if (x < x0 + m(3) || x > x1 - m(3) || z < z0 + m(3) || z > z1 - m(3)) return Infinity;
    if (!blocks([x, x, z, z]).some(({ rings: r }) => inside(r, [x, z]))) return Infinity;
    const { d, off, shop } = front(x, z);
    if (d < ROOM.wall || (shop && off > ROOM.shop) || onRoad(road, u, v, x, z) || index.wet(x, z)) return Infinity;
    if (furnished(x, z) || taken(x, z, 0.6) || near(paths, x, z, ROOM.path) || near(streams, x, z, ROOM.stream)) return Infinity;
    if (grounds([x, x, z, z]).some(({ rings: r }) => inside(r, [x, z]))) return Infinity;
    if (trunks(around(x, z, ROOM.tree)).some((o) => far(o, x, z) < ROOM.tree) || before(x, z)) return Infinity;
    return Math.min(off, 4);
  }

  /** Whether something at a height `y` would touch a house, or come within so many metres of its walls. */
  const touches = ({ b, box }, x, y, z, metres) => {
    if (!within(box, x, z, m(metres)) || y > roofOf(b) + CLEAR.roof * vertical) return false;
    const d = toOutline(b.p, x, z) * unit;
    return d === 0 || (d < metres && y < roofOf(b) + CLEAR.eaves * vertical);
  };
  /** Whether wires can hang between two poles: through no house or trunk, and high above all else. */
  function clear(a, b) {
    const l = Math.hypot(b.x - a.x, b.z - a.z) * unit,
      side = m(3), // the furthest wire beside its poles, and the room that it wants from a trunk
      box = [Math.min(a.x, b.x) - side, Math.max(a.x, b.x) + side, Math.min(a.z, b.z) - side, Math.max(a.z, b.z) + side],
      walls = houses(box),
      stems = trunks(box),
      n = Math.ceil(l / 1.5);
    return wiresOf(a, b, { unit, vertical }, [0, 2, 5]).every((wire) => {
      for (let i = 0; i <= n; i++) {
        const [x, y, z] = onWire(wire, i / n, vertical);
        if (y < ground(x, z) + CLEAR.ground * vertical || solid(x, z, 0.4)) return false;
        if (walls.some((o) => touches(o, x, y, z, CLEAR.wall))) return false;
        if (stems.some((o) => far(o, x, z) < CLEAR.trunk)) return false;
        if (index.near(x, z, 14).some(({ seg, foot }) => foot.d * unit < seg.w / 2 + 1.5 &&
          (seg.kind === "rail" || (seg.deck && y < index.surface(seg, x, z) + CLEAR.deck * vertical)))) return false;
      }
      return true;
    });
  }

  const list = [],
    spans = [],
    cells = new Map(), // of the poles, as every place asks for its neighbours
    cell = (n) => Math.floor((n * unit) / LINK),
    put = (o) => {
      const k = `${cell(o.x)} ${cell(o.z)}`;
      cells.set(k, [...(cells.get(k) ?? []), o]);
      list.push(o);
    },
    /** The poles within so many metres, LINK at most. */
    polesNear = (x, z, metres) => {
      const found = [];
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (const o of cells.get(`${cell(x) + i} ${cell(z) + j}`) ?? []) if (far(o, x, z) < metres) found.push(o);
      return found;
    };

  /** The places for a pole along one side of a road, every STEP metres, null where there is none. */
  function placesOn(road, side) {
    const places = [];
    let from = 0,
      next = STEP;
    for (let i = 1; i < road.p.length; i++) {
      const [a, b] = [road.p[i - 1], road.p[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit;
      if (!l) continue;
      const [u, v] = [((b[0] - a[0]) * unit) / l, ((b[1] - a[1]) * unit) / l];
      for (; next < from + l; next += STEP) {
        const s = next - from;
        let best = null;
        for (const out of OUT[road.kind === "service" ? "lane" : "street"]) {
          const reach = m(road.w / 2 + pavementOf(road) + out) * side,
            x = a[0] + u * m(s) - v * reach,
            z = a[1] + v * m(s) + u * reach,
            cost = costOf(road, u, v, x, z);
          if (cost === Infinity || polesNear(x, z, SHORT).length) continue;
          best = { x, z, y: ground(x, z), u, v, f: v * side, g: -u * side, road, side, s: next, cost, cans: 0, lamp: false, drops: [] };
          break;
        }
        places.push(best);
      }
      from += l;
    }
    return places;
  }
  /** The rows of poles along one side of a road, each a list in which wires can lead from one to the next. */
  function rowsOn(road, side) {
    const places = placesOn(road, side),
      rows = [];
    const cheapest = (all, cost) => all.filter(Boolean).sort((a, b) => cost(a) - cost(b) || a.s - b.s);
    for (let i = 0; i < places.length; ) {
      if (!places[i]) {
        i++;
        continue;
      }
      const row = [cheapest(places.slice(i, i + 6), ({ cost, s }) => cost + 0.3 * (s - places[i].s))[0]];
      for (let next = row[0]; next; ) {
        const { s } = next,
          ahead = places.slice(Math.ceil((s + APART[0]) / STEP) - 1, Math.floor((s + APART[1]) / STEP));
        next = cheapest(ahead, (o) => o.cost + 0.5 * Math.abs(o.s - s - EVEN)).find((o) => {
          const d = far(o, row.at(-1).x, row.at(-1).z);
          return d >= APART[0] - 3 && d <= APART[1] && clear(row.at(-1), o);
        });
        if (next) row.push(next);
      }
      rows.push(row);
      i = Math.ceil((row.at(-1).s + APART[0]) / STEP) - 1;
    }
    return rows;
  }
  const worth = (rows) => rows.reduce((sum, row) => sum + 5 + 34 * (row.length - 1) - 0.5 * row.reduce((all, { cost }) => all + cost, 0), 0),
    long = ({ p }) => p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0) * unit,
    rank = ["tertiary", "minor", "service"];
  const streets = map.roads.filter((road) => KINDS.has(road.kind) && !road.flow && !road.bridge && !road.sunk && !road.passage)
    .map((road, n) => ({ road, n, l: long(road) }))
    .filter(({ road, l }) => l > 18 && blocks(road.box).length)
    .sort((a, b) => rank.indexOf(a.road.kind) - rank.indexOf(b.road.kind) || b.l - a.l || a.n - b.n);
  const degree = new Map(),
    join = (a, b, around = false) => {
      spans.push({ a, b, around });
      for (const o of [a, b]) degree.set(o, (degree.get(o) ?? 0) + 1);
    },
    ways = (o) => spans.flatMap(({ a, b }) => (a === o ? [b] : b === o ? [a] : [])).map((q) => [q.x - o.x, q.z - o.z]);
  const ends = [];
  for (const { road } of streets) {
    const [right, left] = [1, -1].map((side) => rowsOn(road, side));
    for (const row of worth(left) > worth(right) ? left : right) {
      row.forEach((o, i) => {
        put(o);
        if (i) join(row[i - 1], o);
      });
      ends.push(...new Set([row[0], row.at(-1)]));
    }
  }
  // Around the corners, from the end of one row to the closest pole of another.
  for (const o of ends) {
    const alone = !degree.get(o);
    let found = 0;
    for (const q of polesNear(o.x, o.z, LINK).sort((a, b) => far(a, o.x, o.z) - far(b, o.x, o.z) || a.x - b.x)) {
      if (q === o || q.road === o.road || found === (alone ? 2 : 1)) continue;
      const back = ([from, to]) => ways(from).some(([dx, dz]) => {
        const [ex, ez] = [to.x - from.x, to.z - from.z];
        return dx * ex + dz * ez > BACK * Math.hypot(dx, dz) * Math.hypot(ex, ez);
      });
      if (degree.get(q) >= MOST || back([o, q]) || back([q, o]) || !clear(o, q)) continue;
      join(o, q, true);
      found++;
    }
  }
  // A pole without a wire belongs to nothing.
  const kept = list.filter((o) => degree.get(o));
  const count = new Map();
  for (const o of kept) {
    const n = count.get(o.road) ?? Math.floor(4 * noise(o.road.p[0][0], o.road.p[0][1]));
    count.set(o.road, n + 1);
    const look = noise(o.x, o.z);
    if (n % 4 === 1) o.cans = look < 0.45 ? 1 : 2;
    o.lamp = !o.cans && o.road.kind !== "tertiary";
    o.drops = dropsOf(o);
  }

  /** Wires from a pole to the eaves of the closest houses, that lead through no other house. */
  function dropsOf(o) {
    const start = [o.x, o.y + DROP.h * vertical, o.z],
      close = houses(around(o.x, o.z, DROP.reach));
    return close.map(({ b }) => {
      let best = { d: Infinity };
      b.p.forEach((q, i) => {
        const r = b.p[(i + 1) % b.p.length],
          { d, t } = toLine(o.x, o.z, q, r);
        if (d < best.d) best = { d, x: q[0] + (r[0] - q[0]) * t, z: q[1] + (r[1] - q[1]) * t };
      });
      return { ...best, b };
    }).filter(({ d, b }) => d * unit < DROP.reach && d * unit > 1.2 && !b.known && !b.tunnel && !b.vessel).sort((p, q) => p.d - q.d).flatMap(({ x, z, b }) => {
      const wall = (roofOf(b) - ground(x, z)) / vertical - DROP.below;
      if (wall < DROP.eaves[0]) return [];
      const end = [x, ground(x, z) + Math.min(wall, DROP.eaves[1]) * vertical, z],
        wire = [start, end, 0.25, DROP.wide],
        step = (Math.hypot(end[0] - start[0], end[2] - start[2]) * unit) / 20; // the edge of a street may lie between two places that are looked at
      for (let k = 1; k <= 20; k++) { // two thirds of a metre, not to miss a corner
        const [a, y, c] = onWire(wire, k / 20, vertical);
        if (solid(a, c, 0.3) || close.some((other) => other.b !== b && touches(other, a, y, c, 0.25))) return [];
        if (y < ground(a, c) + 2.2 * vertical || (index.near(a, c, 12).some(({ seg, foot }) => foot.d * unit < seg.w / 2 + step) && y < ground(a, c) + CLEAR.ground * vertical)) return [];
      }
      return [wire];
    }).slice(0, DROP.most);
  }

  const feet = indexBoxes(kept.map((o) => ({ o, box: [o.x, o.x, o.z, o.z] })), 0.3),
    hung = indexBoxes(spans.flatMap(({ a, b }) => wiresOf(a, b, { unit, vertical }, [0, 1, 2, 4]).map(([p, q]) => {
      const line = [[p[0], p[2]], [q[0], q[2]]];
      return { line, box: boxOf(line, 0) };
    })), 0.3),
    lies = (x, z, [x2, z2, w, d]) => x >= x2 && x < x2 + w && z >= z2 && z < z2 + d;
  return {
    list: kept,
    spans,
    /** Whether a pole takes a place, or stands within some metres of it. */
    covers: (x, z, metres) => feet(around(x, z, metres + THICK[0])).some(({ o }) => far(o, x, z) < metres + THICK[0]),
    /** Whether a wire hangs over a place, or within some metres beside it. */
    wired: (x, z, metres) => hung(around(x, z, metres)).some(({ line: [p, q] }) => toLine(x, z, p, q).d * unit < metres),
    /** The poles in `rect` [x, z, width, depth], and the spans whose middle lies there. */
    inRect: (rect) => kept.filter(({ x, z }) => lies(x, z, rect)),
    spansIn: (rect) => spans.filter(({ a, b }) => lies((a.x + b.x) / 2, (a.z + b.z) / 2, rect)),
  };
}
const within = ([a, b, c, d], x, z, r) => x > a - r && x < b + r && z > c - r && z < d + r;
const size = ([a, b, c, d]) => (b - a) * (d - c);
const boxOf = (p, r) => {
  const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return [Math.min(...xs) - r, Math.max(...xs) + r, Math.min(...zs) - r, Math.max(...zs) + r];
};

/** The poles of `plan` as obstacles of a walk, in the form of addStreets(). */
export const polePosts = (poles) => poles.map(({ x, z, y }) => ({ x, z, y, ex: 1, ez: 0, along: 0, across: 0, radius: THICK[0] }));

/** Draws a pole into a `batch` of region.js. Phones get fewer sides and no insulators. */
export function addPole(batch, { x, z, y, u, v, f, g, cans, lamp }, { unit, vertical, compact = false }) {
  const up = (metres) => y + metres * vertical,
    /** Metres towards the street, along it and up. */
    at = (t, s, h) => [x + (f * t + u * s) / unit, up(h), z + (g * t + v * s) / unit],
    radius = (h) => (THICK[0] + ((THICK[1] - THICK[0]) * Math.max(0, h)) / HIGH) / unit,
    sides = compact ? 5 : 6;
  const rings = [[-0.4], [0.7, "shaft"], [0.98, "band"], [1.26, "stripe"], [1.54, "band"], [HIGH, "shaft"]];
  addTurned(batch, x, z, rings.map(([h, tone]) => [up(h), radius(h), ink[tone]]), sides);
  const bar = (a, b, wide, tone, more) => addBar(batch, a, b, wide / unit, ink[tone], more);
  bar(at(0, 0, HIGH), at(0, 0, HIGH + 0.03), 2 * THICK[1], "arm", { caps: "end" });
  // The arm reaches over the street, away from the houses.
  bar(at(-0.3, 0, 9.05), at(1.55, 0, 9.05), 0.11, "arm", { caps: !compact });
  bar(at(0, 0, 8.45), at(0.85, 0, 9.03), 0.06, "arm");
  if (!compact) {
    for (const { t } of WIRES.slice(0, 3)) bar(at(t, 0, 9.08), at(t, 0, 9.32), 0.13, "insulator", { slim: 0.7, caps: "end", sides: 3 });
    for (const h of [8.45, 8.2, 7.95]) bar(at(0.1, 0, h - 0.06), at(0.1, 0, h + 0.06), 0.3, "insulator", { caps: "end", sides: 3 });
    bar(at(0, 0, 6.5), at(0.3, 0, 6.5), 0.1, "arm");
  }
  for (let k = 0; k < cans; k++) {
    const [cx, , cz] = at(0.1, cans > 1 ? (k ? 0.5 : -0.5) : 0.48, 0);
    addTurned(batch, cx, cz, [[up(6.95), 0.3 / unit], [up(7.75), 0.3 / unit, ink.can], [up(7.84), 0.33 / unit, ink.lid], [up(7.95), 0.001 / unit, ink.lid]], sides);
    if (!compact) bar([cx, up(7.9), cz], [cx, up(8.15), cz], 0.1, "insulator", { sides: 3 });
  }
  if (cans) bar(at(0.05, cans > 1 ? -0.8 : -0.1, 6.9), at(0.05, 0.8, 6.9), 0.12, "arm", { caps: true });
  if (lamp) {
    bar(at(0, 0, 5.1), at(0.9, 0, 5.45), 0.07, "arm");
    // Its rim glows softly, as it is mostly seen from above, and below it is what shines.
    const [low, high] = [5.36, 5.54],
      corners = [[0.8, -0.13], [1.4, -0.13], [1.4, 0.13], [0.8, 0.13]].map(([t, s]) => at(t, s, low));
    batch.add(corners.map(([a, , b]) => [a, b]), up(low), up(high), high - low, ink.glow, ink.lamp, -4);
    const n = corners.map((q) => batch.push(...q, 0, -1, 0, ink.glow, 0, 0, -3));
    for (const three of [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]]) batch.index.push(...three.map((k) => n[k]));
  }
}
/** Where the lamps on poles shine on the ground, as [x, z]. */
export const poleLamps = ({ list }, unit) => list.filter(({ lamp }) => lamp).map(({ x, z, f, g }) => [x + (f * 1.1) / unit, z + (g * 1.1) / unit]);

/** Views that are wider than this many units show no wires, and those of phones even narrower ones. */
export const WIRES_SEEN = { desktop: 5, compact: 2.5 };
/**
 * The material of wires. A wire is a ribbon that faces the viewer, as wide as it is and at least one pixel.
 * Where that is wider than the wire, it is as much fainter instead, so that a net of thin lines neither
 * flickers nor turns black at a distance. `darkness` is a uniform, 1 by night.
 */
export function wireMaterial(darkness) {
  return new T.ShaderMaterial({
    uniforms: { darkness, size: { value: new T.Vector2(1, 1) }, day: { value: ink.wire }, dark: { value: ink.wireNight } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      attribute vec3 along;attribute vec2 edge;uniform vec2 size;varying float vShare;
      void main(){
        vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.),b=projectionMatrix*modelViewMatrix*vec4(position+along,1.);
        // Its way over the screen, without a division, as one of them may lie behind the viewer.
        vec2 way=(b.xy*a.w-a.xy*b.w)*size;
        way=length(way)>1e-9?normalize(way):vec2(1.,0.);
        float pixels=edge.y*projectionMatrix[1][1]*size.y*.5/max(a.w,1e-4),wide=max(pixels,1.);
        vShare=min(1.,pixels);
        a.xy+=vec2(-way.y,way.x)*edge.x*wide/size*a.w;
        gl_Position=a;
      }`,
    fragmentShader: `
      uniform vec3 day,dark;uniform float darkness;varying float vShare;
      void main(){
        gl_FragColor=vec4(mix(day,dark,darkness),vShare*.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** Wires as one mesh, or null if there are none: { pts, wide } each, its points [x, y, z] in units and how thick it is in metres. */
export function ribbonMesh(wires, material, unit) {
  const position = [],
    along = [],
    edge = [],
    index = [];
  for (const { pts, wide } of wires) {
    const first = position.length / 3;
    pts.forEach((q, i) => {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]],
        way = [0, 1, 2].map((k) => (b[k] - a[k]) * 0.1);
      for (const side of [-1, 1]) {
        position.push(...q);
        along.push(...way);
        edge.push(side, wide / unit);
      }
      if (i) index.push(first + 2 * i - 2, first + 2 * i - 1, first + 2 * i, first + 2 * i - 1, first + 2 * i + 1, first + 2 * i);
    });
  }
  if (!index.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("along", new T.Float32BufferAttribute(along, 3));
  g.setAttribute("edge", new T.Float32BufferAttribute(edge, 2));
  g.setIndex(index);
  const mesh = new T.Mesh(g, material);
  mesh.onBeforeRender = (renderer) => {
    const { size } = material.uniforms,
      target = renderer.getRenderTarget?.();
    if (target) size.value.set(target.width, target.height);
    else renderer.getDrawingBufferSize(size.value);
    material.uniformsNeedUpdate = true;
  };
  return mesh;
}
/** The wires between poles and to houses in `rect`, and `more` of them, as one mesh, or null. Phones get fewer. */
export function wireMesh(plan, rect, material, { unit, vertical, compact = false, more = [] }) {
  const wires = [],
    hang = (wire, pieces) => wires.push({ pts: Array.from({ length: pieces + 1 }, (_, i) => onWire(wire, i / pieces, vertical)), wide: wire[3] });
  for (const { a, b, around } of plan.spansIn(rect))
    for (const wire of wiresOf(a, b, { unit, vertical }, compact ? (around ? [4] : FEWER) : around ? AROUND : undefined)) hang(wire, PIECES);
  if (!compact) for (const { drops } of plan.inRect(rect)) for (const wire of drops) hang(wire, 3);
  for (const { wire, pieces } of more) hang(wire, pieces);
  const mesh = ribbonMesh(wires, material, unit);
  if (mesh) mesh.name = "lane wires";
  return mesh;
}
/** Whether it is worth drawing them. */
export const wiresSeen = (width, compact) => width < WIRES_SEEN[compact ? "compact" : "desktop"];
