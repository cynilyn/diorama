import { reserved } from "./street-lamps.js";
import { indexPlaces } from "./box-index.js";
import { noise } from "./region-facades.js";
import { odd } from "./plan-geometry.js";
import { pavementOf } from "./road-metres.js";
import { isMajor, isRamp } from "./road-flow.js";
import { STANDS } from "./park-gates.js";
import { LANTERN_OUT } from "./lamp-rhythm.js";
import { european } from "./theme.js";
import { beside as parallel, lengthsOf, placeOn } from "./traffic-net.js";
import { finish } from "./road-paint.js";

// People who walk along the streets: down the pavement, around the corner and on, over the mouths of
// lanes but over no street with traffic, where crossings are for that. Their ways are found once,
// and where somebody is follows from the time alone, so that nothing has to be kept or simulated.

const METRES = 150; // per unit
const CLOSED = new Set(["rail", "runway", "motorway", "trunk"]),
  LANES = new Set(["minor", "service"]);
/**
 * Metres from the kerb to the middle of a way, the first that is free. Trees, hedges and lamps stand before
 * it. A street begins with the second, where two can walk side by side, if that leads as far. All are nearer to
 * the kerb where the pavement is narrow. The lanes between houses have none, so that people walk in their middle,
 * but for those of a European town, whose lanterns stand at the kerb.
 */
const OUT = { street: [2.1, 2.7, 3.4, 4.4], lane: european ? [1.3, 1.45, 1.6] : [0.6, 1, 1.6], path: [0, 0.8, -0.8] };
/** The middle and eight places around it. With four the corner of a house could reach in between them. */
const ring = (r) => [[0, 0], ...Array.from({ length: 8 }, (_, i) => [r * Math.cos((i * Math.PI) / 4), r * Math.sin((i * Math.PI) / 4)])].map((q) => q.map((n) => n / METRES));
const AROUND = ring(0.6), // what a way keeps off a house, on all sides
  ELBOW = ring(0.35); // and somebody who walks beside it
const NARROW = 0.3, // metres to the right of the middle, so that people pass each other
  FRIEND = 0.62, // metres between two who walk together
  ROW = 1.75, // metres from the kerb of a street to somebody beside its trees
  EDGE = european ? LANTERN_OUT + 0.4 : 0.25, // and from that of a lane, whose lanterns two of them would walk into
  BEHIND = 1.1, // metres that a friend falls back where there is no room for two
  COMPANY = 0.3, // part of those who are not alone
  EASE = 3, // metres over which somebody steps aside for what is in the way
  LEAST = 24, // metres of a way around a block that is worth walking
  ASIDE = 3, // metres before a bridge on which they turn to the line of its pavement
  BODY = 0.3, // metres from the middle of somebody to the shoulder
  SHORT = 60, // and of one with two ends, where people have to turn back
  CORNER = 11, // metres from the end of one pavement to the next around a corner
  TAIL = 8, // points at the end of a way that may lie beyond a corner
  CLEAR = 1.5; // metres between two ways
const PACE = 1.3, // metres per second
  SWAY = [1.2, 0.11], // metres that somebody gets ahead and falls back, and how fast
  MEET = 0.75, // metres between two ways that cross there
  SHARP = -0.1, // cosine of the sharpest turn between two points of a way
  TURN = 2; // metres of walking that it takes to turn around
/** Metres of way for each walker, and the most of them in a town. */
const CROWD = { desktop: { each: 17, most: 620 }, compact: { each: 40, most: 130 } };
const part = (n) => n - Math.floor(n);
/** Whether people walk at both sides of a road and not on it. */
const street = ({ kind }) => kind !== "path" && kind !== "service";

/** Tells whether places on `ways` that are `wanted` lie within some metres of a point, up to 2. A place is { x, z, way, i, n }, the i-th of n. */
export function placesOf(ways) {
  const around = indexPlaces(ways.flatMap((way) => way.map(([x, z], i, { length: n }) => ({ x, z, way, i, n }))), 2, ({ x, z }) => [x, z]);
  return (x, z, metres, wanted) => {
    const list = around(x, z);
    for (let k = 0; k < list.length; k++) {
      const o = list[k];
      if (Math.abs(o.x - x) < metres && Math.abs(o.z - z) < metres && Math.hypot(o.x - x, o.z - z) < metres && wanted(o)) return true;
    }
    return false;
  };
}
const inner = ({ i, n }) => i >= TAIL && i < n - TAIL;

/**
 * No two ways may lead over each other, as people would walk through each other. The later one ends
 * before the earlier, and one that only just reaches over the other ends before it.
 */
function apart(ways) {
  const order = new Map(ways.map((way, n) => [way, n])),
    near = placesOf(ways);
  return ways.flatMap((way, n) => {
    const parts = [[]];
    way.forEach((q, i) => {
      const last = !inner({ i, n: way.length });
      if (near(q[0], q[1], CLEAR, (o) => o.way !== way && inner(o) && (last || order.get(o.way) < n))) parts.push([]);
      else parts.at(-1).push(q);
    });
    return parts.filter((part) => part.length > 3);
  });
}

/** Turns a way around. Its points hold the room at the right and at the left. */
const reverse = (way) => way.reverse().forEach((q) => ([q[2], q[3]] = [q[3], q[2]]));

/** Joins ways around the corners, the closest ends first, in steps. */
function* joined(ways, free) {
  const near = placesOf(ways),
    ends = ways.flatMap((way) => [0, 1].map((last) => ({ way, last, at: last ? way.at(-1) : way[0] }))),
    cells = new Map(),
    key = (i, j) => i * 65536 + j,
    pairs = [];
  ends.forEach((end, n) => {
    const [i, j] = end.at.map((v) => Math.floor(v / CORNER));
    for (const u of [-1, 0, 1])
      for (const v of [-1, 0, 1])
        for (const other of cells.get(key(i + u, j + v)) ?? []) {
          const d = Math.hypot(other.at[0] - end.at[0], other.at[1] - end.at[1]);
          if (d < CORNER) pairs.push({ d, a: other, b: end });
        }
    if (!cells.has(key(i, j))) cells.set(key(i, j), []);
    cells.get(key(i, j)).push(end);
    end.n = n;
  });
  pairs.sort((p, q) => p.d - q.d || p.a.n - q.a.n || p.b.n - q.b.n);
  const chains = new Set(ways),
    home = new Map(ends.map((end) => [end, end.way])); // of the ends that are left
  for (const { a, b } of pairs) {
    yield;
    const [one, two] = [home.get(a), home.get(b)];
    if (!one || !two || (one === two && one.length < LEAST)) continue;
    if (!free(a.at, b.at, (x, z) => near(x, z, 0.8, (o) => o.way !== a.way && o.way !== b.way && inner(o)))) continue;
    home.delete(a);
    home.delete(b);
    if (one !== two) {
      if (one[0] === a.at) reverse(one);
      if (two[0] !== b.at) reverse(two);
    }
    // Both may reach a little beyond the corner. They meet where they cross, as far from both ends as they
    // come so close: any nearer to one of them, and people would go on and come back.
    const most = (way) => Math.min(TAIL, Math.floor(way.length / 2) - 1);
    let cut = [0, 0],
      least = MEET;
    for (let i = 0; i < most(one); i++)
      for (let j = 0; j < most(two); j++) {
        const [p, q] = [one[one.length - 1 - i], two[j]],
          d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < MEET && (i + j > cut[0] + cut[1] || (i + j === cut[0] + cut[1] && d < least))) [cut, least] = [[i, j], d];
      }
    one.length -= cut[0];
    two.splice(0, cut[1]);
    const [p, q] = [one.at(-1), two[0]],
      steps = Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]));
    p[2] = p[3] = q[2] = q[3] = 0;
    for (let k = 1; k < steps; k++) one.push([p[0] + ((q[0] - p[0]) * k) / steps, p[1] + ((q[1] - p[1]) * k) / steps, 0, 0]);
    if (one === two) {
      one.closed = true;
      one.push(one[0]);
      continue;
    }
    for (const o of two) one.push(o);
    chains.delete(two);
    for (const [end, way] of home) if (way === two) home.set(end, one);
  }
  return [...chains];
}

/** Leaves out the points of a way at which one would go on and come back, where a straight line is `free`. */
function straighten(way, free) {
  if (way.closed) way.pop();
  const around = (i) => way[way.closed ? (i + way.length) % way.length : i];
  for (let i = 0; i < way.length && way.length > 4; i++) {
    const [p, q, r] = [around(i - 1), way[i], around(i + 1)];
    if (!p || !r) continue;
    const [a, b, c, d] = [q[0] - p[0], q[1] - p[1], r[0] - q[0], r[1] - q[1]];
    // Two turns right after each other are one.
    if ((Math.hypot(a, b) > 0.5 && a * c + b * d >= SHARP * Math.hypot(a, b) * Math.hypot(c, d)) || !free(p, r, () => false)) continue;
    way.splice(i, 1);
    i = Math.max(-1, i - 3); // the points before it may lead back now
  }
  if (way.closed) way.push(way[0]);
}
/** People draw together before a narrow place, not at it. */
function easeRooms(way) {
  const n = way.length - (way.closed ? 1 : 0),
    around = (list, i) => Array.from({ length: 2 * EASE + 1 }, (_, k) => list[way.closed ? (i + k - EASE + n) % n : i + k - EASE] ?? 0);
  for (const side of [2, 3]) {
    const own = way.map((q) => q[side]),
      least = own.slice(0, n).map((_, i) => Math.min(...around(own, i)));
    for (let i = 0; i < n; i++) way[i][side] = around(least, i).reduce((a, b) => a + b) / (2 * EASE + 1);
  }
}

const FEW = 24; // places that are looked at in one step
/** What `ask(q, i)` tells of each `q` of a list, in steps. */
function* each(list, ask) {
  const told = [];
  for (const [i, q] of list.entries()) {
    if (i % FEW === FEW - 1) yield;
    told.push(ask(q, i));
  }
  return told;
}

/**
 * The ways along the streets of a map as lists of points [x, z, right, left] in metres, with the room for a
 * second person on both sides from 0 to 1. `moving` are the roads with traffic, and `occupied(x, z, metres)`
 * tells where a thing of the map stands. Where `vacant(x, z, metres)` holds there is none so close to the place, nor to any
 * other within these metres, which saves most of the questions. It takes a second or more in a town, so it yields wherever the
 * rest may wait. planWays() does all of it at once.
 */
export function* waySteps(map, { index, stops, moving, occupied = () => false, vacant = () => false, bounds: [x0, x1, z0, z1] }) {
  // Nobody walks between the cars of a car park.
  const parks = (map.parks ?? []).flatMap(({ ground }) => ground);
  const trunks = placesOf([(map.planted ?? []).map(([x, z]) => [x * METRES, z * METRES])]);
  const inTown = (x, z) => Math.min(x - x0, x1 - x, z - z0, z1 - z) * METRES > 1;
  // As far before a barrier without a booth as before one with it, or people would turn in there and come back.
  const gates = (map.gates ?? []).map(({ x, z, dx, dz, booth }) => ({ x: x * METRES, z: z * METRES, dx, dz, half: [STANDS[booth ? "booth" : "machine"][0] / 2, STANDS.booth[1] / 2] }));
  /** Whether a place lies within some metres of what stands at the way into a car park. */
  const atGate = (x, z, metres) => gates.some(({ x: a, z: b, dx, dz, half: [wide, deep] }) =>
    Math.abs((x - a) * dz - (z - b) * dx) < wide + metres && Math.abs((x - a) * dx + (z - b) * dz) < deep + metres);
  /** Whether nobody can walk at a place in metres, on the way beside `road` and `kerb` metres from it at least. */
  function barred(x, z, road, around = AROUND, kerb = 0.25, wide = 0.6) {
    const [u, v] = [x / METRES, z / METRES];
    if (!inTown(u, v)) return true;
    const far = Math.max(0.65, wide), // reaches a little beyond all of `around`
      empty = !index.settled(u, v, far) && vacant(u, v, far);
    if ((!empty && (index.built(u, v, 0.45) || around.some(([a, b]) => index.built(u + a, v + b)))) || (!road?.walks && index.wet(u, v)) || reserved(u, v) || parks.some((ring) => odd(ring, u, v)) || trunks(x, z, wide + 0.2, () => true) ||
      (map.tall ?? []).some((o) => Math.hypot(o.x * METRES - x, o.z * METRES - z) < o.wide / 2 + wide + 0.2) || (!empty && occupied(u, v, wide)) || atGate(x, z, wide)) return true;
    for (const { x: a, z: b, ex, ez, fx, fz, size } of stops) {
      const [dx, dz] = [x - a * METRES, z - b * METRES];
      if (Math.abs(dx * ex + dz * ez) < size.along + 0.3 && Math.abs(dx * fx + dz * fz) < size.across + 0.6) return true;
    }
    return index.near(u, v, index.across).some(({ seg, foot }) => {
      const d = foot.d * METRES - seg.w / 2;
      if (seg.road === road && !street(road)) return false;
      if ((seg.deck && !seg.road.walks) || seg.kind === "rail") return d < 2;
      // The parapet of a bridge and the posts at its ends, for a path that comes from the side.
      const along = ((u - seg.a[0]) * seg.ux + (v - seg.a[1]) * seg.uz) * METRES;
      if (seg.deck && seg.road !== road && along > -1 && along < seg.l * METRES + 1 && Math.abs(d - pavementOf(seg) - 0.4) < 0.4 + BODY) return true;
      if (seg.road === road || (kerb === ROW && !LANES.has(seg.kind) && seg.kind !== "path")) return d < kerb;
      return (moving.has(seg.road) || isMajor(seg)) && d < 0.3;
    });
  }
  const free = (a, b, crowded) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.ceil(l);
    for (let i = 1; i < n; i++) {
      const q = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
      if (barred(...q) || crowded(...q)) return false;
    }
    return true;
  };

  /** The ways along one side of a road, `outs` metres from its middle, whose points at each of these are `rows`. */
  function* trace(road, outs, rows, open) {
    const near = rows[0].map((_, i) => outs.findIndex((_, k) => open[k][i])),
      // They step aside before what is in the way, not at it.
      wide = near.map((_, i) => Math.max(...near.slice(Math.max(0, i - EASE), i + EASE + 1))),
      parts = [[]];
    for (const [i, n] of near.entries()) {
      if (i % FEW === FEW - 1) yield;
      if (n < 0) {
        parts.push([]);
        continue;
      }
      const around = wide.slice(Math.max(0, i - EASE), i + EASE + 1).map((k) => outs[k]),
        out = around.reduce((a, b) => a + b) / around.length,
        k = Math.max(1, outs.findIndex((o) => o >= out - 1e-6)),
        t = (out - outs[k - 1]) / (outs[k] - outs[k - 1]),
        q = [0, 1].map((j) => rows[k - 1][i][j] + (rows[k][i][j] - rows[k - 1][i][j]) * t);
      if (barred(...q, road)) parts.push([]);
      else parts.at(-1).push(q);
    }
    return parts.filter((part) => part.length > 3);
  }
  const ways = [],
    rank = ({ kind }) => (kind === "path" ? 2 : LANES.has(kind) ? 1 : 0);
  for (const road of map.roads.toSorted((a, b) => rank(a) - rank(b))) {
    const { kind, bridge, flow } = road;
    if (CLOSED.has(kind) || (bridge && !road.walks) || flow?.bus || (isRamp(road) && isMajor(road))) continue;
    const line = road.p.map(([x, z]) => [x * METRES, z * METRES]),
      length = lengthsOf(line).at(-1),
      count = Math.round(length),
      row = rank(road) === 0 && !bridge, // of trees
      beside = street(road);
    if (count < 4) continue;
    const pavement = pavementOf(road),
      nearer = Math.max(0, OUT.street[0] + NARROW + BODY + 0.15 - pavement), // the back of a pavement is free as well
      steps = OUT.street.map((n) => n - nearer),
      first = rank(road) ? pavement / 2 : steps[0], // on a deck
      // On a deck two find room side by side if both of them stay between its kerb and its parapet.
      pairs = Math.min(first, pavement - first - 0.05) >= NARROW + FRIEND + BODY,
      outs = beside ? (bridge ? [first, first + 0.05] : row ? steps : OUT.lane).map((n) => road.w / 2 + n) : OUT.path,
      // The places before a bridge are left out, so that the way leads over to it in a gentle line.
      close = [line[0], line.at(-1)].map((q) => road.on?.some(([x, z]) => Math.hypot(x - q[0], z - q[1]) < 0.2));
    for (const side of beside ? [-1, 1] : [1]) {
      const twin = beside && index.twin(index.segments(road)[0], ...road.p[0]);
      if (twin && !twin.alone && side === -twin.travel) continue; // the median
      // A point every metre or so, at each distance from the kerb.
      const rows = outs.map((out) => {
          const pts = parallel(line, side * out),
            path = { pts, at: lengthsOf(pts) };
          path.length = path.at.at(-1);
          return Array.from({ length: count + 1 }, (_, i) => placeOn(path, (path.length * i) / count, []).slice(0, 2));
        }),
        open = [];
      for (const list of rows) open.push(yield* each(list, (q, i) => !((close[0] && i < ASIDE) || (close[1] && i > count - ASIDE)) && !barred(...q, road)));
      let parts = yield* trace(road, outs, rows, open);
      if (row) {
        const sum = (list) => list.reduce((n, { length }) => n + length, 0),
          roomy = yield* trace(road, outs.slice(1), rows.slice(1), open.slice(1));
        // Nor at the price of a gap, before which people would turn back.
        if (roomy.length <= parts.length && sum(roomy) > 0.95 * sum(parts)) parts = roomy;
      }
      for (const part of parts) {
        ways.push(yield* each(part, ([x, z], i) => {
          const [a, b] = [part[Math.max(0, i - 1)], part[Math.min(part.length - 1, i + 1)]],
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
            beyond = (NARROW + FRIEND) / l,
            [rx, rz] = [(a[1] - b[1]) * beyond, (b[0] - a[0]) * beyond],
            room = (s) => Number(bridge ? pairs : !barred(x + rx * s, z + rz * s, road, ELBOW, row ? ROW : beside ? EDGE : 0.25, 0.35));
          return [x, z, room(1), room(-1)];
        }));
      }
    }
  }
  const all = (yield* joined(apart(ways), free)).filter((way) => lengthsOf(way).at(-1) >= (way.closed ? LEAST : SHORT));
  for (const way of all) {
    yield;
    straighten(way, free);
    easeRooms(way);
  }
  return all;
}
export const planWays = (...args) => finish(waySteps(...args));

/**
 * Who walks along the `ways` of planWays(), as { path, start, look … }. `standing(x, z)` is the level of the
 * ground. strollAt() tells where they are. All who walk one way are as fast, so that nobody has to pass.
 */
export function planStrolls(ways, standing, compact = false) {
  const { each, most } = CROWD[compact ? "compact" : "desktop"],
    paths = ways.map((way) => {
      const pts = way.map(([x, z]) => [x, z, standing(x / METRES, z / METRES)]),
        at = lengthsOf(pts),
        length = at.at(-1);
      return { pts, at, length, closed: Boolean(way.closed), rooms: { pts: way.map((q) => [q[2], q[3], 0]), at, length } };
    }),
    total = paths.reduce((sum, { length }) => sum + length, 0),
    gap = Math.max(each, (total * (1 + COMPANY)) / most),
    // Footpaths come last. In a town full of people luck may have used up the number before, and nobody would walk there.
    last = european ? most * 1.1 : most,
    strolls = [];
  let left = gap / 2;
  for (const path of paths) {
    const { closed, length } = path;
    for (; left < length; left += gap * (0.5 + part(noise(left, length)))) {
      const look = noise(path.pts[0][0] + left, path.pts[0][1]),
        back = part(look * 7) >= 0.5,
        o = {
          path, look, back, phase: look * 97,
          // Who walks back comes by at the other side of the way.
          start: !back ? left : closed ? length - left : 2 * length + TURN - left,
          pace: PACE * (0.82 + 0.36 * part((length + (closed && back ? 0.5 : 0)) * 13.7)),
        };
      if (strolls.length >= last) return strolls;
      strolls.push(o);
      if (part(look * 31) < COMPANY && strolls.length < last) strolls.push({ ...o, look: part(look * 41), friend: true });
    }
    left -= length;
  }
  return strolls;
}

const seat = [0, 0, 0, 0, 0],
  behind = [0, 0, 0, 0, 0],
  before = [0, 0, 0, 0, 0];
const BEND = 0.8; // metres before and behind somebody that tell where they are heading, so that they swing around a corner
/** The room beside somebody whom strollAt() has placed, from 0 to 1, to their right or left. */
export function roomBeside({ path }, [, , , , , , here, turned], right) {
  placeOn(path.rooms, here, seat);
  return seat[right === Boolean(turned) ? 1 : 0];
}
/** Where somebody is after `time` seconds, as [x, z, y, ux, uz, metres walked, metres along the path, whether on the way back]. */
export function strollAt({ path, start, pace, phase, back, friend }, time, out) {
  const { length, closed, rooms } = path,
    cycle = closed ? length : 2 * (length + TURN),
    gone = start + pace * time + SWAY[0] * Math.sin(SWAY[1] * time + phase);
  /** Fills in where one is on the way after so many metres, and returns whether that is on the way back. */
  let s, here, turned;
  const go = (metres) => {
    s = ((metres % cycle) + cycle) % cycle;
    turned = closed ? back : s > length + TURN;
    here = closed ? (back ? length - s : s) : turned ? 2 * length + TURN - s : s;
    here = Math.max(0, Math.min(length, here));
  };
  go(gone);
  let aside = NARROW;
  if (friend) {
    // Side by side where there is room, and one after the other where there is none.
    placeOn(rooms, here, seat);
    const room = seat[turned ? 1 : 0];
    aside += FRIEND * room;
    go(gone + 0.12 - BEHIND * (1 - room * room));
  }
  const on = (n) => (closed ? (n + length) % length : Math.max(0, Math.min(length, n)));
  placeOn(path, here, seat);
  placeOn(path, on(here - BEND), behind);
  placeOn(path, on(here + BEND), before);
  const [x, z, y] = seat,
    l = Math.hypot(before[0] - behind[0], before[1] - behind[1]),
    way = turned ? -1 : 1,
    dx = (l > 0.1 ? (before[0] - behind[0]) / l : seat[3]) * way,
    dz = (l > 0.1 ? (before[1] - behind[1]) / l : seat[4]) * way,
    // At the ends they turn around.
    beyond = closed ? 0 : turned ? s - 2 * length - TURN : s - length,
    a = Math.max(0, beyond / TURN) * Math.PI,
    [c, d] = [Math.cos(a), Math.sin(a)];
  out[0] = x + (dx * d - dz * c) * aside;
  out[1] = z + (dz * d + dx * c) * aside;
  out[2] = y;
  out[3] = dx * c + dz * d;
  out[4] = dz * c - dx * d;
  out[5] = gone;
  out[6] = here;
  out[7] = turned;
  return out;
}
