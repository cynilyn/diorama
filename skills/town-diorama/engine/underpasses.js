import * as T from "three";
import data from "#town/underpasses.json";
import { indexBoxes } from "./box-index.js";
import { LAMP_STEP } from "./night-streets.js";
import { overlap, PIT_EDGE } from "./terrain-cuts.js";
import { METRES, VERTICAL } from "./walk-path.js";

// Mouths of the road underpasses on the regional map. The map itself leaves tunnels out,
// so that a road simply ends where it goes below. Its last metres become a ramp in a cutting:
// the terrain is cut out there, retaining walls hold the land on both sides, and the land goes
// on level above the portal. Everything joins the mesh of the bridge decks.

/** Most vertices that the mouths of a whole map should need. */
export const UNDERPASS_BUDGET = { desktop: 75000, compact: 65000 };
const NEARBY = 250; // metres from a mouth to all that may matter to it
const MIDDLE = [0, 0]; // the mouths around it come first

const SOLID = -1, // codes of the `facade` attribute, see region.js
  STREETLIT = -1.75, // -2 is for the decks of bridges
  LAMP = -3;
/** How much weaker the lamps of small roads are than those of large ones. */
const DIM = { motorway: 0, tertiary: 0.3, minor: 0.5, service: 0.7 };
// All of these are metres.
const WALL = 0.45,
  VERGE = PIT_EDGE - WALL, // from the carriageway to the wall
  RAIL = 0.9, // of the walls above the land around the cutting
  DIVIDER = 0.8, // height of the barrier between two carriageways
  ISLAND = 3, // a wider median stays land, with a cutting on each side
  DEEPEST = 5.4, // from the land to the road at the portal
  RECESS = [10, 6, 3, 1], // of the tunnel that shows behind the portal, tried in turn
  LONGEST = 90, // approach
  SHORTEST = 15,
  STUBS = [12, 9, 6, 4.5], // approaches where the road bends or meets a street right before
  INWARDS = [4, 8, 12, 16, 20, 25, 30, 40, 50, 60], // into the tunnel, where no mouth fits at its end
  ASIDE = 6.5, // see also road-curves.test.js; that a lane beside a cutting gives way at most: its place and width are estimates
  EASES = [12, 8], // before and after a cutting, for each metre that a lane has to give way; the shorter one where something is close
  SPARE = 0.3, // between a wall and the end of a footpath that it cuts off
  SKIRT = 0.5; // below the edge of the land, so that no fold of it shows a gap
/** Degrees that a road may bend more than it did to make room, by how wide it is. */
const bendOf = ({ kind, w }) => (kind === "path" ? 40 : w <= 6 ? 25 : 7);
/** Where the slope of a ramp stops growing, as a part of its length. */
const BEND = 0.35;
const sinks = (u) => (u < BEND ? (u * u) / 2 / BEND : u - BEND / 2) / (1 - BEND / 2);
/** Metres that a road gets below the land on its way: short ramps end at a lower mouth. */
const depthOf = (length) => Math.min(DEEPEST, Math.max(1.8, 1.2 + length / 10));
/** Metres of concrete between the opening and the land above it. */
const slabOf = (depth) => (depth > 4 ? 0.9 : 0.4);

const color = (hex) => new T.Color(hex);
const CONCRETE = color("#c9c7ba"),
  COPING = color("#dddbce"),
  PIER = color("#bdbbae"),
  ASPHALT = color("#69716f"),
  DARK = color("#0b0f11"),
  YELLOW = color("#e8b02f"),
  BLACK = color("#22272a"),
  AMBER = color("#ffd08a");

/* ---------- Plan ---------- */

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * METRES;
const unitOf = (a, b) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const lengthOf = (p) => p.reduce((sum, q, i) => (i ? sum + gap(p[i - 1], q) : 0), 0);
/** The point `d` metres along a line, or its end. */
function pointAt(p, d) {
  for (let i = 1; i < p.length; i++) {
    const l = gap(p[i - 1], p[i]);
    if (l && d <= l) return [0, 1].map((k) => p[i - 1][k] + ((p[i][k] - p[i - 1][k]) * d) / l);
    d -= l;
  }
  return p.at(-1);
}

const PASSAGE = 14; // metres; whatever is shorter and open at both ends leads below a building
/** The tunnels of a map: all that it leaves out, and the streets that it takes below a yard itself. */
export const tunnelsOf = (map, source = data) => [
  ...source.roads.filter((road) => !passes(road)),
  // See rail-viaducts.js.
  ...(map.tunnels ?? []).map((road) => ({ ...road, cut: true })),
];
const passes = ({ p, w, kind, open }) =>
  w >= 4 && !["path", "rail"].includes(kind) && open[0] && open[1] && lengthOf(p) < PASSAGE;
/** Ways through a building at street level, which the map calls tunnels, as roads. */
export const passages = (source = data) =>
  source.roads.filter(passes).map(({ p, w, kind }) => ({ kind, bridge: false, w, passage: true, p: p.map((q) => [...q]) }));

const drivable = ({ kind, bridge, w }) =>
  !bridge && w >= 4 && !["path", "rail", "runway"].includes(kind);

const CELL = 0.1; // units, more than the 8 m that an approach may be away
const cellOf = ([x, z]) => [Math.floor(x / CELL), Math.floor(z / CELL)];
/** Both ends of all roads that may lead to a mouth, or that `counts`, by the cell they lie in. */
function indexEnds(map, counts = drivable) {
  const cells = new Map();
  for (const road of map.roads)
    if (counts(road))
      for (const back of [false, true]) {
        const key = cellOf(back ? road.p.at(-1) : road.p[0]).join();
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push({ road, back });
      }
  return ([x, z]) => {
    const [i, j] = cellOf([x, z]);
    return [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => cells.get(`${i + a},${j + b}`) ?? []));
  };
}

/** The surface road that leads away from a mouth, over several ways of the map. */
function approachOf(anchor, out, endsAt) {
  const roads = [],
    line = [anchor];
  let end = anchor,
    way = out,
    reach = 8;
  while (roads.length < 5 && lengthOf(line) < LONGEST + 15) {
    let best = null;
    for (const { road, back } of endsAt(end)) {
      if (roads.includes(road)) continue;
      const d = gap(back ? road.p.at(-1) : road.p[0], end);
      if (d > reach) continue;
      const p = back ? [...road.p].reverse() : road.p,
        along = dot(unitOf(p[0], pointAt(p, 20)), way);
      if (along < 0.75) continue;
      const cost = d + (1 - along) * 20;
      if (!best || cost < best.cost) best = { road, p, cost };
    }
    if (!best) break;
    roads.push(best.road);
    line.push(...best.p.filter((q) => gap(q, line.at(-1)) > 0.05));
    end = line.at(-1);
    way = unitOf(line.at(-2) ?? anchor, end);
    reach = 2;
  }
  return roads.length ? { roads, line, w: roads[0].w } : null;
}

/** Every real entrance that a road of the map leads to. */
function entrances(source, map, ground) {
  const list = [],
    endsAt = indexEnds(map);
  /** Whether a tunnel begins high up, on a deck, and not on the land. */
  const decks = indexBoxes(ground ? map.roads.filter((road) => road.levels) : []);
  const lofty = (q) => decks([q[0], q[0], q[1], q[1]]).some(({ p, levels }) =>
    p.some((o, i) => gap(o, q) < 3 && levels[i] - ground(...o) > VERTICAL));
  /**
   * A new road from the mouth of a tunnel up to its end at q, where another one may go on. Its
   * direction and width are those of that road, as the map tells neither of a tunnel.
   */
  const flowsAt = indexEnds(map, ({ flow }) => flow);
  function freshRoad(q, into, kind, w) {
    const road = { kind, bridge: false, w, p: [q], fresh: true };
    let least = 0.8;
    for (const { road: o, back } of flowsAt(q)) {
      const p = back ? [...o.p].reverse() : o.p;
      if (o.kind !== kind || gap(p[0], q) > 2) continue;
      const straight = -dot(unitOf(p[0], pointAt(p, 20)), into);
      if (straight <= least) continue;
      least = straight;
      const { flow, ramp, major } = o;
      Object.assign(road, { flow: { ...flow, oneway: flow.oneway * (back ? -1 : 1) || 0 }, ramp, major, w: o.w });
    }
    return road;
  }
  for (const { p, w, kind, open, cut, free = [Infinity, Infinity] } of tunnelsOf(map, source)) {
    if (p.length < 2 || w < 4 || ["path", "rail"].includes(kind)) continue;
    const length = lengthOf(p);
    for (const k of [0, 1]) {
      if (!open[k]) continue;
      const q = k ? [...p].reverse() : p,
        into = unitOf(q[0], pointAt(q, 20));
      // One that leaves its street at an angle, or a deck that comes down, goes down on its own way.
      let approach = approachOf(q[0], into.map((n) => -n), endsAt);
      if (!approach && !cut && !lofty(q[0])) {
        const road = freshRoad(q[0], into, kind, w);
        approach = { roads: [road], line: [q[0]], w: road.w };
      }
      if (!approach) continue;
      // The mouth faces the road that people come from.
      const { line } = approach,
        axis = line.length > 1 ? unitOf(pointAt(line, 25), q[0]) : into;
      // A culvert only follows the last metres, after any bend.
      const last = line.length > 1 ? unitOf(pointAt(line, 8), q[0]) : into,
        first = unitOf(q[0], pointAt(q, 8));
      // The other end needs its own part of the tunnel, if people get there.
      const under = length * (open[1 - k] ? 0.45 : 0.85);
      // The other carriageway, where both end at the only line that the map has of a tunnel.
      const strays = endsAt(q[0]).filter(({ road, back }) =>
        !approach.roads.includes(road) && gap(back ? road.p.at(-1) : road.p[0], q[0]) < 1.5);
      list.push({ at: q[0], axis, last, into, first, inner: q, under, cut, free: free[k], strays, ...approach });
    }
  }
  return list;
}

function frameOf([x, z], [ux, uz]) {
  return {
    ux, uz,
    /** `s` metres into the tunnel, `t` metres to the right. */
    to: (s, t) => [x + (ux * s - uz * t) / METRES, z + (uz * s + ux * t) / METRES],
    from: ([a, b]) => [
      ((a - x) * ux + (b - z) * uz) * METRES,
      ((b - z) * ux - (a - x) * uz) * METRES,
    ],
  };
}

/** The carriageways of a divided road share one mouth. */
function gather(list) {
  const groups = [];
  for (const e of [...list].sort((a, b) => b.w - a.w)) {
    const group = groups.find((g) =>
      g.some((o) => {
        const [s, t] = frameOf(o.at, o.axis).from(e.at);
        return dot(o.axis, e.axis) > 0.95 && Math.abs(s) < 20 && Math.abs(t) < (o.w + e.w) / 2 + 8;
      }),
    );
    if (group) group.push(e);
    else groups.push([e]);
  }
  return groups;
}

/** What a mouth keeps off, by the place where it lies. */
function indexMap(map, crossings) {
  const point = ([x, z]) => ({ x, z, box: [x, x, z, z] });
  return {
    roads: indexBoxes(map.roads),
    buildings: indexBoxes(map.buildings),
    // Boxes of streams have no margin of their own.
    streams: indexBoxes((map.streams ?? []).filter(({ box }) => box)),
    crossings: indexBoxes(crossings.map(point)),
  };
}
/**
 * Everything near a mouth that comes between `left` and `right` of its axis, as
 * [s, t, radius, road, whether that runs beside the axis] or [s, t, radius, null], in its own
 * metres. If it may be `wet`, streams do not count.
 */
function obstacles(frame, near, left, right, moved, wet) {
  const points = [],
    [x, z] = frame.to(0, 0),
    far = (LONGEST + 20) / METRES,
    zone = [x - far, x + far, z - far, z + far];
  const trace = (p, r, road) => {
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [frame.from(p[i - 1]), frame.from(p[i])];
      if (Math.max(a[1], b[1]) < left - r - 1 || Math.min(a[1], b[1]) > right + r + 1) continue;
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)),
        beside = Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]) / 2;
      for (let k = 0; k <= steps; k++) {
        const t = a[1] + ((b[1] - a[1]) * k) / steps;
        if (left - t <= r && t - right <= r) points.push([a[0] + ((b[0] - a[0]) * k) / steps, t, r, road, beside]);
      }
    }
  };
  for (const road of near.roads(zone))
    trace(moved.get(road) ?? road.p, road.kind === "path" ? 0.5 : road.w / 2 + (road.bridge ? 1.5 : 0), road);
  if (!wet) for (const { p, w } of near.streams(zone)) trace(p, w / 2, null);
  // Nobody crosses a road in a cutting.
  for (const q of near.crossings(zone)) {
    const [s, t] = frame.from([q.x, q.z]);
    if (t > left && t < right) points.push([s, t, 3, null]);
  }
  const houses = [];
  for (const { p } of near.buildings(zone)) {
    trace([...p, p[0]], 0.3, null);
    houses.push(p.map(frame.from));
  }
  return { points, houses };
}
function contains(p, [x, y]) {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > y !== p[j][1] > y &&
      x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      odd = !odd;
  return odd;
}

const smooth = (u) => {
  const v = Math.max(0, Math.min(1, u));
  return v * v * (3 - 2 * v);
};
/** Metres between a point and the outline of a house, in the same frame. */
const awayFrom = (house, [x, y]) => Math.min(...house.map(([a, b], i) => {
  const [c, d] = house[(i + 1) % house.length],
    l2 = (c - a) ** 2 + (d - b) ** 2,
    u = l2 ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l2)) : 0;
  return Math.hypot(x - a - u * (c - a), y - b - u * (d - b));
}));
/**
 * Degrees that a line bends more than it did, at the worst of its points: a loop that turns
 * anyway may turn elsewhere, but a straight road stays one. Points are 5 m apart at most.
 */
export function bentBy(before, after) {
  const bends = [before, after].map((p) => p.map((b, i) => {
    const [a, c] = [p[Math.max(0, i - 3)], p[Math.min(p.length - 1, i + 3)]],
      [x, y, u, v] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
    // An end has no bend: atan2(0, -0) would make it half a turn, and hide what is near it.
    return (x || y) && (u || v) ? (Math.abs(Math.atan2(x * v - y * u, x * u + y * v)) * 180) / Math.PI : 0;
  }));
  return bends[1].reduce((most, bend, i) => Math.max(most, bend - Math.max(...bends[0].slice(Math.max(0, i - 6), i + 7))), 0);
}
/** A line without the points that it does not need. */
function thinned(p, most = 0.04 / METRES) {
  if (p.length < 3) return p;
  const [[x, z], [a, b]] = [p[0], p.at(-1)],
    l = Math.hypot(a - x, b - z),
    off = p.map(([u, v]) => (l ? Math.abs((u - x) * (b - z) - (v - z) * (a - x)) / l : Math.hypot(u - x, v - z))),
    far = off.reduce((best, d, i) => (d > off[best] ? i : best), 0);
  if (off[far] <= most) return [p[0], p.at(-1)];
  return [...thinned(p.slice(0, far + 1), most).slice(0, -1), ...thinned(p.slice(far), most)];
}
/**
 * The lines of all roads beside a cutting once they have made room for it: `needs` holds the
 * metres on its left and on its right, and `nearest` how far from the axis that begins. What
 * lies further out gives way less and less, and so does all before and after the cutting, so
 * that every junction stays one. Null if something would have to move that cannot.
 */
function makeRoom({ frame, near, moved, others, own, bounds: [X0, X1, Z0, Z1] }, slow, [s0, s1], [left, right], [first, last], needs, nearest) {
  const sides = [
      { edge: -left, lane: -first, need: needs[0], from: nearest[0], sign: -1 },
      { edge: right, lane: last, need: needs[1], from: nearest[1], sign: 1 },
    ],
    middle = (left + right) / 2;
  const ease = Math.max(30, slow * Math.max(...needs));
  const shift = ([s, t]) => {
    const { edge, lane, need, from, sign } = sides[t > middle ? 1 : 0],
      out = t * sign,
      inner = lane + 1.5, // the road itself stays, see `straight` in fit()
      outer = Math.max(inner + 0.5, Math.min(edge, from));
    if (!need || out <= inner || s <= s0 - ease || s >= s1 + ease) return 0;
    const across = out < outer ? (out - inner) / (outer - inner) : 1 - smooth((out - edge - 10) / (4 * need));
    const by = need * across * smooth((s - s0 + ease) / (ease - 4)) * smooth((s1 + ease - s) / (ease - 4));
    return by < 0.05 ? 0 : sign * by; // the same for all roads of a junction
  };
  const reach = Math.max(-left, right) + 10 + 4 * ASIDE,
    outline = [s0 - ease, s1 + ease].flatMap((s) => [-reach, reach].map((t) => frame.to(s, t))),
    zone = [0, 1].flatMap((k) => [Math.min(...outline.map((q) => q[k])), Math.max(...outline.map((q) => q[k]))]);
  const houses = near.buildings(zone).map(({ p }) => {
    const house = p.map(frame.from);
    return { house, box: [0, 1].flatMap((k) => [Math.min(...house.map((q) => q[k])), Math.max(...house.map((q) => q[k]))]) };
  });
  const moves = [];
  for (const road of near.roads(zone)) {
    const old = moved.get(road) ?? road.p,
      from = old.map(frame.from),
      line = [];
    const corners = [0]; // of the road itself, where others may join it
    let most = 0;
    from.forEach((b, i) => {
      const a = from[i - 1] ?? b,
        // Most of a long road is far away, and one step there.
        still = Math.max(a[0], b[0]) <= s0 - ease || Math.min(a[0], b[0]) >= s1 + ease,
        steps = still ? 1 : Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
      for (let k = i ? 1 : steps; k <= steps; k++) {
        // Points of the road itself stay what they are, to the last digit: others share them.
        const q = k === steps ? b : [0, 1].map((j) => a[j] + ((b[j] - a[j]) * k) / steps),
          by = shift(q);
        line.push({ q, to: [q[0], q[1] + by], by: Math.abs(by), stays: k === steps && !by && old[i] });
        most = Math.max(most, Math.abs(by));
      }
      if (i) corners.push(line.length - 1);
    });
    if (!most) continue;
    if (road.bridge || road.levels || ["rail", "runway"].includes(road.kind)) return null;
    // The way to another tunnel stays where its mouth will look for it.
    if (most > 0.3 && others.has(road) && !own.has(road)) return null;
    // One that crosses above the tunnel would give way to both sides, with a bend on each.
    if (most > 0.3 && bentBy(line.map(({ q }) => q), line.map(({ to }) => to)) > bendOf(road)) return null;
    const half = road.kind === "path" ? 0.8 : road.w / 2 + 0.3;
    if (line.some(({ q, to, by }) => by > 0.2 && houses.some(({ house, box: [x0, x1, y0, y1] }) => {
      if (to[0] < x0 - half || to[0] > x1 + half || to[1] < y0 - half || to[1] > y1 + half) return false;
      const d = awayFrom(house, to);
      return d < half && d < awayFrom(house, q) - 0.1;
    }))) return null;
    const p = line.map(({ to, stays }) => {
      if (stays) return stays;
      const [x, z] = frame.to(...to);
      return [Math.max(X0, Math.min(X1, x)), Math.max(Z0, Math.min(Z1, z))];
    });
    moves.push([road, [p[0], ...corners.slice(1).flatMap((end, i) => thinned(p.slice(corners[i], end + 1)).slice(1))]]);
  }
  return moves;
}

const LENGTHS = Array.from({ length: (LONGEST - SHORTEST) / 5 + 1 }, (_, i) => LONGEST - 5 * i);
/**
 * Where one mouth fits, or null. `short` asks for the plain opening of a culvert, `across`
 * for one that may interrupt a footpath, `aside` for one that lanes beside it make room for,
 * `deep` for one further along the tunnel: a way into a car park goes down behind the street
 * that it leaves, although the map calls it a tunnel from there on. `wet` lets it cut a stream.
 */
function fit(group, { placed, near, moved, others: foreign, bounds }, { short = false, across = false, aside = false, deep = false, wet = false } = {}) {
  const lengths = short ? STUBS : LENGTHS,
    // A street that joins the approach has to meet it in front of the mouth.
    backs = deep ? INWARDS : (short ? [0, -1.5, -3, -4.5, -6, -8, -10, -12] : [0, -4, -8, -12]).filter((at) => group.every((e) => at > -e.free));
  const sum = group.reduce(([a, b], e) => {
    const [u, v] = deep ? (short ? e.first : e.into) : short ? e.last : e.axis;
    return [a + u, b + v];
  }, [0, 0]);
  const axis = unitOf([0, 0], sum);
  let frame = frameOf(group[0].at, axis);
  // Level with the entrance that lies deepest, so that no carriageway is cut short.
  frame = frameOf(frame.to(Math.max(...group.map((e) => frame.from(e.at)[0])), 0), axis);
  const members = group
    .map((e) => ({ ...e, t: frame.from(e.at)[1], end: frame.from(e.at)[0] }))
    .sort((a, b) => a.t - b.t)
    // Two ways of the map at the same place are one carriageway.
    .filter((e, i, all) => !i || e.t - all[i - 1].t > 3);
  const mouths = members.map(({ t, w }) => [t - w / 2, t + w / 2]);
  // The carriageways of one road share a cutting, unless there is land between them.
  const pits = [];
  mouths.forEach((mouth, i) => {
    const before = mouths[i - 1],
      room = before ? mouth[0] - before[1] : Infinity;
    if (room > ISLAND) pits.push([]);
    else if (room < 0.6) {
      const middle = (before[1] + mouth[0]) / 2;
      before[1] = middle - 0.3;
      mouth[0] = middle + 0.3;
    }
    pits.at(-1).push(mouth);
  });
  for (const pit of pits) {
    pit[0][0] -= VERGE;
    pit.at(-1)[1] += VERGE;
  }
  if (mouths.some(([a, b]) => b - a < 3)) return null;
  const left = mouths[0][0] - WALL,
    right = mouths.at(-1)[1] + WALL;
  // The approach is straight, and so must the roads be that it covers.
  let straight = LONGEST,
    under = Infinity;
  const own = new Set();
  for (const e of group) {
    e.roads.forEach((r) => own.add(r));
    const t = frame.from(e.at)[1];
    const along = (line, most) => {
      const end = Math.min(lengthOf(line), most);
      let d = 0;
      while (d < end && Math.abs(frame.from(pointAt(line, d))[1] - t) <= 1.5) d++;
      return d;
    };
    straight = Math.min(straight, along(e.line, LONGEST + 12));
    under = Math.min(under, e.under, deep ? along(e.inner, INWARDS.at(-1) + 1) : Infinity);
  }
  const { points, houses } = obstacles(frame, near, left, right, moved, wet);
  const others = points
    .filter(
      ([s, t, , road]) =>
        !(own.has(road) && s <= 1.5 && members.some((m) => Math.abs(t - m.t) <= 2)) &&
        !(across && road?.kind === "path"),
    )
    // A lane may join right at the walls of a culvert.
    .map(([s, t, r, road, beside]) => [s, t, short && road && road.kind !== "path" && road.w <= 7 ? r - 1.5 : r, road, beside]);
  /** The lines of roads that have to move for a cutting between two places, or null if it has no room. */
  const clear = (s0, s1) => {
    const middle = [(s0 + s1) / 2, (left + right) / 2],
      needs = [0, 0],
      nearest = [Infinity, Infinity];
    if (houses.some((p) => contains(p, middle))) return null;
    for (const [s, t, r, road, beside] of others) {
      const ds = Math.max(s0 - s, 0, s - s1),
        dt = Math.max(left - t, 0, t - right);
      if (Math.hypot(ds, dt) > r) continue;
      const side = t > middle[1] ? 1 : 0,
        by = r + 0.2 - (side ? t - right : left - t),
        // From the middle of the carriageway next to it.
        off = side ? t - members.at(-1).t : members[0].t - t;
      if (!aside || !road || by > ASIDE || off < 2.2 || (!beside && !dt)) return null;
      needs[side] = Math.max(needs[side], by);
      nearest[side] = Math.min(nearest[side], side ? t : -t);
    }
    const outline = [[s0, left], [s0, right], [s1, right], [s1, left]].map((q) => frame.to(...q));
    if (placed.some((q) => overlap(q, outline))) return null;
    if (!needs[0] && !needs[1]) return [];
    for (const ease of EASES) {
      const moves = makeRoom({ frame, near, moved, others: foreign, own, bounds }, ease, [s0, s1], [left, right], [members[0].t, members.at(-1).t], needs, nearest);
      if (moves) return moves;
    }
    return null;
  };
  // A mouth may move back a little to make room for a street that crosses above. One further
  // along the tunnel is better a little late than too low.
  const wide = members[0].w >= 7,
    tries = deep && !short ? [wide ? 40 : 25, SHORTEST] : [0];
  for (const least of tries) for (const at of backs)
    for (const length of lengths) {
      if (length < least) break;
      const moves = length - at <= straight && at < under ? clear(at - length, at + WALL) : null;
      if (moves) {
        const start = at - length,
          outline = (a, b, end) => [[start, a], [start, b], [end, b], [end, a]].map((q) => frame.to(...q));
        return {
          frame, mouths, left, right, start, at, length, short, across, moves,
          depth: depthOf(length),
          // Where the floor of the ramp bends, so that all that lies on it can follow.
          rows: rowsOf(start, length),
          pits: pits.map((own) => {
            const [a, b] = [own[0][0] - WALL, own.at(-1)[1] + WALL];
            return { left: a, right: b, mouths: own, outline: outline(a, b, at) };
          }),
          lanes: members.map(({ t, w }) => ({ t, w })),
          kind: members[0].roads[0].kind,
          approaches: group.map((e) => e.roads),
          wide: Math.max(...members.map((m) => m.w)),
          // Nobody walks on a motorway, see walk-path.js.
          walked: group.some((e) => e.roads.some(({ kind }) => kind !== "motorway")),
          outline: outline(left, right, at + WALL),
        };
      }
    }
  return null;
}
const MERGE = 40; // metres on which another carriageway joins the one that goes down
/** The new lines of roads that would end in the grass beside a mouth: they join its approach above the ramp. */
function joinStrays(group, { frame, start }, moved, near) {
  const mine = new Set(group.flatMap(({ roads }) => roads));
  return group.flatMap(({ line, strays }) => strays.flatMap(({ road, back }) => {
    if (mine.has(road)) return [];
    const old = moved.get(road) ?? road.p,
      p = back ? old : [...old].reverse(),
      away = p.findLastIndex((q) => frame.from(q)[0] < start - MERGE);
    if (away < 0 || dot(unitOf(p[0], p.at(-1)), [frame.ux, frame.uz]) < 0.5) return [];
    // Not if another road begins on the part that gives way: it would end in the grass instead.
    const given = new Set(p.slice(away + 1, -1).map(String));
    if (given.size && near.roads(road.box).some((o) => o !== road && (moved.get(o) ?? o.p).some((q) => given.has(String(q))))) return [];
    // Where it is as far from the ramp as the merging takes.
    const [a, b] = [p[away], p[away + 1]],
      [s, e] = [a, b].map((q) => frame.from(q)[0]),
      u = (start - MERGE - s) / (e - s),
      joined = [...p.slice(0, away + 1), [0, 1].map((k) => mix(a[k], b[k], u)), pointAt(line, 4 - start)];
    return [[road, back ? joined : joined.reverse()]];
  }));
}
const mix = (a, b, t) => a + (b - a) * t;
/** Places along a ramp, in metres: close together where its slope grows. */
function rowsOf(start, length) {
  const straight = length * (1 - BEND),
    parts = Math.max(1, Math.ceil(straight / 16));
  return [
    ...[0, 0.12, 0.24].map((u) => start + u * length),
    ...Array.from({ length: parts + 1 }, (_, i) => start + length * BEND + (straight * i) / parts),
  ];
}
/**
 * All mouths that fit on the map: those where the map itself cuts a street, which
 * would end in a field without them, and then all others from the middle outwards.
 * `ground` tells where a tunnel begins on a deck, and `crossings` where people cross roads.
 * No road leaves the `bounds` of the map when it makes room.
 */
export function planUnderpasses(map, { roads = data.roads, ground, crossings = [], bounds = [-Infinity, Infinity, -Infinity, Infinity] } = {}) {
  const sites = [],
    far = ([{ at }]) => gap(at, MIDDLE),
    groups = gather(entrances({ roads }, map, ground)).sort((a, b) => far(a) - far(b)),
    near = indexMap(map, crossings),
    moved = new Map(), // roads that make room, with their new lines
    others = new Set(groups.flatMap((group) => group.flatMap(({ roads }) => roads)));
  // Those without room for a proper way down get a plain opening, so that no road just ends there.
  const ways = [
    {}, { aside: true },
    { short: true }, { short: true, across: true }, { short: true, across: true, aside: true },
    { deep: true, across: true }, { deep: true, across: true, aside: true },
    { deep: true, across: true, short: true }, { deep: true, across: true, short: true, aside: true },
    { short: true, across: true, aside: true, wet: true },
  ];
  // Where the map itself takes a street below a yard, sinkStreets() has moved its ends already.
  for (const cut of [true, false])
    ways.filter((way) => !cut || !way.deep).reduce((list, way) => list.filter((group) => {
      const site = fit(group, { placed: sites.map(({ outline }) => outline), near, moved, others, bounds }, way);
      if (!site) return true;
      sites.push(site);
      site.moves.push(...joinStrays(group, site, new Map([...moved, ...site.moves]), near));
      for (const [road, p] of site.moves) moved.set(road, p);
      return false;
    }), groups.filter((group) => group.some((e) => e.cut) === cut));
  return sites;
}

/** Of each of `map.tunnels` whether both of its ends get a mouth. */
export function mouthsOf(map) {
  const ends = map.tunnels.flatMap(({ p }) => [p[0], p.at(-1)]),
    far = NEARBY / METRES,
    close = ({ box: [x0, x1, z0, z1] }) => ends.some(([x, z]) => x0 < x + far && x1 > x - far && z0 < z + far && z1 > z - far);
  const around = { ...map, roads: map.roads.filter(close), buildings: map.buildings.filter(close) },
    sites = planUnderpasses(around, { roads: [] }).map(({ frame }) => frame.to(0, 0));
  return map.tunnels.map(({ p }) => [p[0], p.at(-1)].map((q) => sites.some((at) => gap(at, q) < 30)));
}

/* ---------- The road on its way down ---------- */

/** The floor of one mouth of a site: `at(s, t)` in units, between its rows, and its `lean` in units for each metre to the right. */
function floorOf({ frame, rows, start, length, depth }, [a, b], ground) {
  const edges = rows.map((s) => {
    const down = depth * sinks((s - start) / length) * VERTICAL;
    return [a, b].map((t) => ground(...frame.to(s, t)) - down);
  });
  const between = (s) => {
    const next = rows.findIndex((r) => r >= s),
      i = next < 0 ? rows.length - 1 : Math.max(1, next),
      u = Math.max(0, Math.min(1, (s - rows[i - 1]) / (rows[i] - rows[i - 1])));
    return [0, 1].map((k) => mix(edges[i - 1][k], edges[i][k], u));
  };
  return {
    at(s, t) {
      const [y, h] = between(s);
      return mix(y, h, (t - a) / (b - a));
    },
    lean(s) {
      const [y, h] = between(s);
      return (h - y) / (b - a);
    },
  };
}

/** Take away what a cutting has cut off from the footpaths of a map. */
function interruptPaths(map, sites, bound) {
  const holes = sites.filter(({ across }) => across).flatMap(({ frame, pits, start, at }) => pits.map(({ left, right, outline }) => ({
    box: [0, 1].flatMap((k) => [Math.min(...outline.map((q) => q[k])), Math.max(...outline.map((q) => q[k]))]),
    /** How far a step from p to q leads into the cutting: [from, to] between 0 and 1, or null. */
    through: (p, q) => {
      const [[s0, t0], [s1, t1]] = [frame.from(p), frame.from(q)];
      let [from, to] = [0, 1];
      for (const [a, b, low, high] of [[s0, s1, start - SPARE, at + SPARE], [t0, t1, left - SPARE, right + SPARE]]) {
        const d = b - a;
        if (Math.abs(d) < 1e-9) {
          if (a <= low || a >= high) to = -1;
          continue;
        }
        const [u, v] = [(low - a) / d, (high - a) / d];
        from = Math.max(from, Math.min(u, v));
        to = Math.min(to, Math.max(u, v));
      }
      return to > from ? [from, to] : null;
    },
  })));
  if (!holes.length) return;
  const rest = [],
    gone = new Set();
  for (const road of map.roads) {
    const near = road.kind === "path" && holes.filter(({ box: [x0, x1, z0, z1] }) =>
      road.p.some(([x]) => x > x0) && road.p.some(([x]) => x < x1) && road.p.some(([, z]) => z > z0) && road.p.some(([, z]) => z < z1));
    if (!near?.length) continue;
    let lines = [road.p];
    for (const { through } of near)
      lines = lines.flatMap((p) => {
        const parts = [[p[0]]];
        for (let i = 1; i < p.length; i++) {
          const inside = through(p[i - 1], p[i]),
            at = (u) => [0, 1].map((k) => mix(p[i - 1][k], p[i][k], u));
          if (inside) {
            if (inside[0] > 0) parts.at(-1).push(at(inside[0]));
            else parts.at(-1).pop();
            parts.push(inside[1] < 1 ? [at(inside[1]), p[i]] : [p[i]]);
          } else parts.at(-1).push(p[i]);
        }
        return parts.filter((part) => part.length > 1);
      });
    const [first, ...others] = lines.filter((p) => lengthOf(p) > 2);
    if (!first) {
      gone.add(road);
      continue;
    }
    for (const p of others) {
      const part = { ...road };
      bound(part, p);
      part.p = p;
      rest.push(part);
    }
    road.p = first;
    bound(road, first);
  }
  map.roads.splice(0, map.roads.length, ...map.roads.filter((road) => !gone.has(road)), ...rest);
}

/**
 * Let the roads of `map` that lead to its `sites` go down in their cuttings. The part of a road
 * within one becomes a road of its own, at the end of the list, with `sunk` and the `levels` and
 * `banks` of a deck, so that its paint and its traffic lie on the ramp.
 */
export function sinkApproaches(map, sites, ground, bound = (road, p) => Object.assign(road, { p })) {
  for (const { moves } of sites)
    for (const [road, p] of moves) {
      road.aside = true;
      road.p = p;
      bound(road, p);
    }
  interruptPaths(map, sites, bound);
  for (const site of sites) {
    const { frame, start, at, rows } = site;
    const along = (q) => frame.from(q)[0];
    /**
     * The part of a road within the cutting, with its heights. `line` leads out of the tunnel,
     * but a road that is `turned` leads into it.
     */
    const sunken = (line, turned) => {
      const p = [];
      line.forEach((q, i) => {
        if (i) {
          const from = line[i - 1],
            [s0, s1] = [along(from), along(q)];
          for (const r of [...rows].reverse())
            if (r < s0 - 0.05 && r > s1 + 0.05)
              p.push([0, 1].map((k) => mix(from[k], q[k], (s0 - r) / (s0 - s1))));
        }
        p.push(q);
      });
      if (turned) p.reverse();
      const middle = frame.from(p[turned ? p.length - 1 : 0])[1],
        mouth = site.mouths.find(([a, b]) => middle > a - 1 && middle < b + 1) ?? site.mouths[0],
        floor = floorOf(site, mouth, ground);
      return {
        p, sunk: true,
        levels: p.map((q) => floor.at(...frame.from(q))),
        banks: p.map((q) => floor.lean(along(q)) * METRES * (turned ? 1 : -1)),
      };
    };
    for (const roads of site.approaches) {
      let end = frame.to(0, 0);
      for (const road of roads) {
        const turned = gap(road.p[0], end) > gap(road.p.at(-1), end),
          p = turned ? [...road.p].reverse() : [...road.p];
        // The first part of what the map calls the tunnel still lies in the open.
        if (at > 0 && road === roads[0]) {
          p.unshift(frame.to(at + 0.9, frame.from(p[0])[1]));
          road.longer = true;
        }
        const stop = p.findIndex((q) => along(q) < start + 0.05);
        if (!stop || road.sunk) break;
        const { fresh } = road;
        delete road.fresh;
        const inner = stop < 0 ? [...p] : p.slice(0, stop);
        // It goes on into the dark, up to where the tunnel shows.
        while (inner.length > 1 && along(inner[0]) > at && along(inner[1]) > at) inner.shift();
        const [s, t] = frame.from(inner[0]);
        if (s > at - 12) inner[0] = frame.to(at + 0.9, t);
        end = p.at(-1);
        // Two points at one place have no direction.
        if (stop < 0) {
          const part = inner.length > 1 ? inner : p;
          Object.assign(road, sunken(part, turned));
          bound(road, road.p);
          if (fresh) map.roads.push(road);
          continue;
        }
        const [s0, s1] = [along(p[stop - 1]), along(p[stop])],
          cut = [0, 1].map((k) => mix(p[stop - 1][k], p[stop][k], (s0 - start) / (s0 - s1 || 1))),
          part = { ...road, ...sunken([...inner, cut], turned) },
          rest = [cut, ...p.slice(gap(p[stop], cut) < 0.3 && stop < p.length - 1 ? stop + 1 : stop)];
        bound(part, part.p);
        map.roads.push(part);
        if (lengthOf(rest) < 1) {
          // All of it goes down.
          if (!fresh) map.roads.splice(map.roads.indexOf(road), 1);
          road.sunk = true;
          break;
        }
        road.p = turned ? rest.reverse() : rest;
        bound(road, road.p);
        if (fresh) map.roads.push(road);
        break;
      }
    }
  }
}

/* ---------- Drawing ---------- */

function build(site, ground, compact, toneAt) {
  const { frame, pits, start, at, lanes, mouths, rows, depth, short, kind } = site;
  const slab = slabOf(depth),
    vertices = [],
    index = [];
  const { ux, uz, to } = frame;
  const front = [-ux, 0, -uz],
    backward = [ux, 0, uz],
    rightward = [-uz, 0, ux],
    leftward = [uz, 0, -ux],
    up = [0, 1, 0],
    down = [0, -1, 0];
  const land = (s, t) => ground(...to(s, t));
  const point = (s, t, y) => {
    const [x, z] = to(s, t);
    return [x, y, z];
  };
  /**
   * The light of the lamps after dark: metres since the last one, and how much is missing. It
   * goes on from that of the road, and the last lamps are those of the portal.
   */
  const rounds = Math.round((at - start) / LAMP_STEP.desktop),
    last = rounds * LAMP_STEP.desktop,
    weak = DIM[kind] ?? 0.2;
  const lit = (s, less = 0) => [
    s > at ? last + s - at : mix(rounds ? 6.5 : -6.5, last, (s - start) / (at - start)),
    1 - (1 - weak) * (1 - less),
  ];
  /**
   * Rows of two points that share their edges, all facing along n. `tones` holds one or two for
   * each row, and `lights` what lit() tells.
   */
  function strip(pairs, n, tones, code = SOLID, lights = null) {
    const k = vertices.length;
    pairs.forEach((pair, i) =>
      pair.forEach((v, j) => {
        const tone = Array.isArray(tones) ? tones[i] : tones;
        vertices.push([...v, ...n, Array.isArray(tone) ? tone[j] : tone, ...(lights?.[i][j] ?? [0, 0]), code]);
      }),
    );
    let facing = 0;
    for (let i = 1; i < pairs.length && Math.abs(facing) < 1e-12; i++) {
      const [[p, q], [r, s]] = [pairs[i - 1], pairs[i]],
        a = s.map((v, e) => v - p[e]),
        b = r.map((v, e) => v - q[e]);
      facing =
        (a[1] * b[2] - a[2] * b[1]) * n[0] + (a[2] * b[0] - a[0] * b[2]) * n[1] + (a[0] * b[1] - a[1] * b[0]) * n[2];
    }
    for (let i = k; i < vertices.length - 2; i += 2)
      index.push(...(facing > 0 ? [i, i + 1, i + 3, i, i + 3, i + 2] : [i, i + 3, i + 1, i, i + 2, i + 3]));
  }
  /** Upright and square to the road, between the heights `low` and `high`, which depend on t. */
  const board = (s, t0, t1, low, high, tone, code, n = front) =>
    strip([t0, t1].map((t) => [point(s, t, low(t)), point(s, t, high(t))]), n, tone, code);
  const metres = (n) => n * VERTICAL;
  const crest = (s, t) => land(s, t) + metres(RAIL);
  // The walls darken on their way down, where less of the sky lights them.
  const sunken = rows.map((s) => CONCRETE.clone().multiplyScalar(1 - 0.38 * sinks((s - start) / (at - start))));

  for (const pit of pits) {
    const floors = pit.mouths.map((mouth) => floorOf(site, mouth, ground));
    const roof = (floor) => (t) => floor.at(at, t) + metres(depth - slab);
    pit.mouths.forEach(([a, b], k) => {
      const floor = floors[k],
        { t: middle, w } = lanes[mouths.indexOf(pit.mouths[k])];
      /* The way down, from just below the edge of the land. */
      const tone = (s, t) => {
        const own = toneAt?.(kind, ...to(s, t)) ?? ASPHALT;
        return own.clone().lerp(DARK, 0.3 * sinks((s - start) / (at - start)) ** 2);
      };
      strip(
        [
          [a, b].map((t) => point(start - 0.4, t, land(start - 0.4, t) - metres(0.05))),
          ...rows.map((s) => [a, b].map((t) => point(s, t, floor.at(s, t)))),
        ],
        up,
        [start, ...rows].map((s) => [tone(s, a), tone(s, b)]),
        STREETLIT,
        [start - 0.4, ...rows].map((s) => [lit(s), lit(s)]),
      );

      /* What shows of the tunnel. It stays below the land behind the portal. */
      const inside = RECESS.find((d) =>
        [0.5, 1].every((u) => [a, b].every((t) => land(at + d * u, t) > roof(floor)(t) + metres(0.2)))) ?? RECESS.at(-1);
      const end = at + inside,
        dim = [CONCRETE.clone().multiplyScalar(0.4), DARK];
      strip(
        [at, end].map((s) => [a, b].map((t) => point(s, t, floor.at(at, t)))),
        up, [tone(at, middle).multiplyScalar(0.8), DARK],
        STREETLIT, [[lit(at), lit(at)], [lit(end, 1), lit(end, 1)]],
      );
      strip([at, end].map((s) => [a, b].map((t) => point(s, t, roof(floor)(t)))), down, [BLACK, DARK]);
      for (const [t, n] of [[a, rightward], [b, leftward]])
        strip([at, end].map((s) => [point(s, t, floor.at(at, t)), point(s, t, roof(floor)(t))]), n, dim);
      board(end, a, b, (t) => floor.at(at, t), roof(floor), DARK);
      if (short) return;
      // The height limit in yellow and black, and lamps below it.
      const from = Math.max(a + 0.3, middle - w / 2 + 0.3),
        till = Math.min(b - 0.3, middle + w / 2 - 0.3),
        parts = Math.min(4, Math.max(1, Math.round((till - from) / 3.3))),
        bars = Math.max(3, Math.round((b - a) / (compact ? 4 : 1.6))),
        over = (h) => (t) => roof(floor)(t) + metres(h);
      for (let i = 0; i < bars; i++)
        board(at - 0.06, mix(a, b, i / bars), mix(a, b, (i + 1) / bars), over(0), over(0.35), i % 2 ? BLACK : YELLOW);
      for (let i = 0; i < parts; i++) {
        const t = mix(from, till, (i + 0.5) / parts);
        board(at - 0.08, t - 0.4, t + 0.4, over(0.45), over(0.62), AMBER, LAMP);
      }
    });

    /* The front above the openings, with a parapet on the land. */
    const { left, right } = pit,
      first = roof(floors[0]),
      last = roof(floors.at(-1)),
      low = (t) => (pit.mouths.length > 1 && t > (left + right) / 2 ? last : first)(t);
    const edges = [left, right];
    board(at, left, right, low, (t) => crest(at, t), CONCRETE);
    board(at + WALL, left, right, (t) => land(at + WALL, t) - metres(SKIRT), (t) => crest(at, t), CONCRETE, SOLID, backward);
    strip([at, at + WALL].map((s) => edges.map((t) => point(s, t, crest(at, t)))), up, COPING);
    for (const [t, n] of [[left, leftward], [right, rightward]])
      strip([at, at + WALL].map((s) => [point(s, t, land(at, t) - metres(SKIRT)), point(s, t, crest(at, t))]), n, CONCRETE);

    /* Barriers between the carriageways, up to a pier in the portal. */
    for (let i = 1; i < pit.mouths.length; i++) {
      const [t0, t1] = [pit.mouths[i - 1][1], pit.mouths[i][0]],
        floor = (s, t) => (t === t0 ? floors[i - 1] : floors[i]).at(s, t),
        top = (s) => Math.max(floor(s, t0), floor(s, t1)) + metres(DIVIDER);
      for (const [t, n] of [[t0, leftward], [t1, rightward]])
        strip(rows.map((s) => [point(s, t, floor(s, t)), point(s, t, top(s))]), n, CONCRETE);
      strip(rows.map((s) => [t0, t1].map((t) => point(s, t, top(s)))), up, COPING);
      board(start, t0, t1, (t) => floor(start, t), () => top(start), CONCRETE);
      board(at, t0, t1, (t) => floor(at, t), low, PIER);
      const bands = short || compact ? 0 : 5;
      for (let k = 0; k < bands; k++)
        board(at - 0.06, t0, t1, ...[k, k + 1].map((n) => () => top(at) + metres((n * 2) / bands)), k % 2 ? BLACK : YELLOW);
    }

    /* Retaining walls: they hold the land and end a little above it. */
    for (const [outer, side, floor] of [[left, 1, floors[0]], [right, -1, floors.at(-1)]]) {
      const inner = outer + side * WALL,
        [inward, outward] = side > 0 ? [rightward, leftward] : [leftward, rightward];
      strip(
        rows.map((s) => [point(s, inner, floor.at(s, inner) - metres(0.1)), point(s, inner, crest(s, outer))]),
        inward,
        rows.map((_, i) => [sunken[i], CONCRETE]),
        STREETLIT,
        rows.map((s) => [lit(s, 0.45), lit(s, 0.9)]),
      );
      strip(rows.map((s) => [point(s, outer, land(s, outer) - metres(SKIRT)), point(s, outer, crest(s, outer))]), outward, CONCRETE);
      strip(rows.map((s) => [point(s, outer, crest(s, outer)), point(s, inner, crest(s, outer))]), up, COPING);
      const [t0, t1] = [outer, inner].sort((a, b) => a - b),
        foot = land(start, outer),
        bands = short || compact ? 1 : 3;
      for (let k = 0; k < bands; k++)
        board(
          start, t0, t1,
          () => foot + metres(k ? (RAIL * k) / bands : -SKIRT), () => foot + metres((RAIL * (k + 1)) / bands),
          short ? CONCRETE : k % 2 ? BLACK : YELLOW,
        );
    }
  }
  return { vertices, index };
}

const PIECE = 15; // metres, longest post, so that each stands at the height of its ground
/**
 * What stops a walker at a mouth, as posts for createObstacles() in walk.js: the whole edge of
 * each cutting, also where the road goes down. Nobody walks into a tunnel.
 */
function postsOf({ frame, pits, start, at }, ground) {
  const posts = [],
    { ux, uz, to } = frame;
  const block = (s0, s1, t0, t1) => {
    const n = Math.ceil((s1 - s0) / PIECE),
      m = Math.ceil((t1 - t0) / PIECE),
      along = (s1 - s0) / n / 2,
      across = (t1 - t0) / m / 2;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < m; k++) {
        const [x, z] = to(s0 + along * (2 * i + 1), t0 + across * (2 * k + 1));
        posts.push({ x, z, y: ground(x, z), ex: ux, ez: uz, along, across, radius: 0 });
      }
  };
  for (const { left, right } of pits) {
    block(start, at, left, left + WALL);
    block(start, at, right - WALL, right);
    block(at, at + WALL, left, right);
    block(start, start + 0.2, left, right);
  }
  return posts;
}

/** The outlines that the terrain has to leave open for the mouths of a map. */
export const cuttings = (sites = []) => sites.flatMap(({ pits }) => pits.map(({ outline }) => outline));

/**
 * Add the mouths to the `batch` of the bridge decks: those that loadRegion() has planned, or
 * those of a `source`. `toneAt(kind, x, z)` tells the color of a road there. Returns their
 * number, the vertices used, `views`: the start of each approach as { x, z, yaw }, looking
 * into it, and the `posts` that a walker cannot pass.
 */
export function addUnderpasses(batch, map, ground, compact = false, { source, toneAt } = {}) {
  const count = { portals: 0, vertices: 0, views: [], posts: [] };
  for (const site of (!source && map.underpasses) || planUnderpasses(map, source)) {
    const { vertices, index } = build(site, ground, compact, toneAt),
      first = vertices.map((v) => batch.push(...v))[0];
    for (const i of index) batch.index.push(first + i);
    count.portals++;
    count.vertices += vertices.length;
    if (site.walked) count.posts.push(...postsOf(site, ground));
    const { frame, start, length, wide } = site,
      [x, z] = frame.to(start, 0);
    count.views.push({ x, z, yaw: Math.atan2(-frame.ux, -frame.uz), wide, length });
  }
  return count;
}
