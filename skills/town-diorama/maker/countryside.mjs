// What an old European town has and hardly any plan tells: a brook that winds, streets that were never laid out with a
// ruler, and farms between the fields. Of 34 plans by four models, 28 had water as straight as a ruler, a third were
// a chessboard, and none had a farm on its fields.
import { pavementOf, ROAD_METRES } from "../engine/road-metres.js";
import { LANDMARKS, outlineOf } from "../engine/landmark-kinds.js";
import { along, between, boxOf, crossesOf, curve, gap, inside, lengthOf, randomizerAt, rectangle, toLine } from "./geometry.mjs";
import { steepest } from "./faults.mjs";
import { groundsOf, hit, obstacles } from "./landmarks.mjs";
import { JOIN } from "./streets.mjs";
import { thingsOf } from "./taken.mjs";
import { streamOf } from "./water.mjs";

/** Metres of its lowest ground from which on a town stands on a block of earth. */
export const LOFTY = 25;
const WIND = {
    straight: 1.03, // times as long as the way from end to end: what winds more was drawn so on purpose
    step: 9, // metres between two points of the new line
    long: [95, 150], // metres from one bend to the next but one
    far: { drain: 4, stream: 9, river: 13 }, // metres to each side at most
    edge: 30, // metres from the edge of the town in which it runs straight, as a lane beside it would end in its bank
    grow: 0.35, // metres to the side for each metre of room, so that bridges and quays stay where they are
    room: 3, // metres between the bed and what stands beside it
    climb: 0.7, // metres that the ground may rise from the old line to the new one
  },
  SWING = {
    even: 0.62, // of the length of all streets in two directions only, from which on a town is a chessboard
    lines: [2, 5], // streets side by side in each of the two, and in both together, that make one. A crossroads is none
    side: [40, 20], // metres that such a one is long, and from the next, at least
    askew: 4, // degrees that still count as the same direction
    long: [215, 285], // metres from one bend to the next but one
    far: 12, // metres to the side at most
    grow: 0.22, // metres to the side for each metre of room
    step: 9,
    cell: 8,
  },
  VALLEY = { from: 2, most: 14, side: 0.17, step: 6, tilt: 0.3 }, // metres that water may climb before a valley is cut for it, that a valley is deep at most, and how much its sides rise on each metre: less than a street may, and how much lower ground may become that has to stay level
  LINK = { least: 40, most: 75, clear: 4.5, wide: -0.2, steep: 0.17 }, // metres of a ring that is worth a way, of a street that joins it to the others, from its middle to what stands there, how steep that may be, and how far the way of a second one has to turn from the first, as a cosine
  FARM = {
    each: 42000, // m² of fields to a farm
    most: 5,
    step: 14, // metres between two places at a street
    yard: 4, // metres from the pavement to its ground
    around: 14, // metres of fields on all sides
    apart: 120, // metres from one to the next
    away: 45, // and to another landmark
    town: [40, 90], // from the houses of the town: at least, and best
    rise: 3, // metres of slope on its ground
  };

/** Pylons, golf courses and cable cars, which obstacles() does not know, as { name, ring }. */
const farOut = ({ size, holes, ranges, powerLines, cableCars }) =>
  thingsOf({ size, holes, ranges, powerLines, cableCars, sea: [], streams: [], rail: [], underpasses: [], flyovers: [], subways: [], sites: [], pitches: [], parking: [], playgrounds: [], fuel: [], tall: [], aprons: [], rows: [], areas: [], streets: [] }, [])
    .map(({ name, ring, room = ring }) => ({ name, ring: room }));
/** Lines and outlines that water may not come near, as { line, reach } or { ring }. */
const beside = (plan) => [
  ...farOut(plan),
  ...obstacles({ ...plan, streams: [], landmarks: [] }).filter(({ name }) => name !== "the sea"),
  ...groundsOf(plan.landmarks).map((ring) => ({ ring })),
  ...plan.landmarks.flatMap(({ ring }) => (Array.isArray(ring) ? [{ ring }] : [])),
  ...plan.areas.map(({ ring }) => ({ ring })),
  ...[...plan.quays, ...plan.piers].map(([wide, p]) => ({ line: p, reach: wide / 2 })),
  ...plan.aprons.map((ring) => ({ ring })),
  ...plan.stops.map((q) => ({ line: [q, q], reach: 3 })),
  ...plan.paths.map((p) => ({ line: curve(p), reach: 1 })),
  ...plan.trams.map(({ p }) => ({ line: curve(p), reach: 3 })),
];
const farFrom = (q, { line, ring, reach = 0 }) => (ring ? (inside(ring, q) ? 0 : toLine(ring, q, true).d) : toLine(line, q).d - reach);

/**
 * The plan with a valley wherever its water would climb over a swell of the ground. A hill that is
 * too high for that stays, and faultsOf() tells of it.
 */
export function withValleys(plan) {
  if (plan.cityStyle || !plan.streams.length) return plan;
  const half = plan.size / 2,
    // What has to stay level: a valley would tilt it.
    level = [...plan.sites.map(({ keep }) => keep), ...plan.pitches.map(([x, z, , wide, deep, turn]) => rectangle(x, z, wide, deep, turn)), ...plan.parking, ...plan.stations.flatMap(({ ground }) => (ground ? [ground] : [])), ...(plan.rail.length ? [plan.rail] : [])],
    valleys = plan.streams.flatMap((stream) => {
      const { p, reach, deep: bed } = streamOf(stream),
        long = lengthOf(p),
        n = Math.max(1, Math.round(long / VALLEY.step)),
        places = Array.from({ length: n + 1 }, (_, i) => along(p, (long * i) / n)).filter((q) => q.every((v) => Math.abs(v) <= half + 1)),
        /** The ground along the water if it runs this way, never higher than before. */
        down = (list) => list.reduce((levels, q) => [...levels, Math.min(plan.height(q), levels.at(-1) ?? Infinity)], []),
        dug = (levels) => Math.max(0, ...places.map((q, i) => plan.height(q) - levels[i])),
        [levels, back] = [down(places), down([...places].reverse()).reverse()],
        floor = dug(levels) <= dug(back) ? levels : back,
        deep = dug(floor);
      // One that is told to have no bed runs in a pipe.
      if (!bed || places.length < 2 || deep <= VALLEY.from || deep > VALLEY.most) return [];
      const valley = { places, floor, reach };
      if (level.some((line) => Array.from({ length: Math.ceil(lengthOf(line) / 5) + 1 }, (_, i) => along(line, i * 5)).some((q) => sideOf(valley, q) < plan.height(q) - VALLEY.tilt))) return [];
      const far = reach + deep / VALLEY.side,
        [x0, x1, z0, z1] = boxOf(places);
      return [{ ...valley, box: [x0 - far, x1 + far, z0 - far, z1 + far] }];
    });
  if (!valleys.length) return plan;
  const { height } = plan;
  return {
    ...plan,
    height: (q) => valleys.reduce((h, { box: [x0, x1, z0, z1], ...valley }) => (q[0] < x0 || q[0] > x1 || q[1] < z0 || q[1] > z1 ? h : Math.min(h, sideOf(valley, q))), height(q)),
  };
}
/** The height of the ground at a place as a valley leaves it: its floor beside the water, and from there on up its side. */
function sideOf({ places, floor, reach }, q) {
  const { d, i, t } = nearest(places, q);
  return floor[i] + (floor[i + 1] - floor[i]) * t + VALLEY.side * Math.max(0, d - reach);
}
/** The piece of a line that lies closest to a place: its number, how far along it, and the metres to it. */
function nearest(p, q) {
  let best = { d: Infinity };
  for (let i = 0; i + 1 < p.length; i++) {
    const [[a, b], [c, e]] = [p[i], p[i + 1]],
      t = Math.max(0, Math.min(1, ((q[0] - a) * (c - a) + (q[1] - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2 || 1))),
      d = Math.hypot(q[0] - a - (c - a) * t, q[1] - b - (e - b) * t);
    if (d < best.d) best = { d, i, t };
  }
  return best;
}

/** The plan of a European town on lower ground, if it would stand on a block of earth many metres thick. */
export function lowered(plan) {
  if (plan.theme !== "european" || plan.sea.length) return plan;
  const half = plan.size / 2;
  let lowest = Infinity;
  for (let x = -half; x <= half; x += 6) for (let z = -half; z <= half; z += 6) lowest = Math.min(lowest, plan.height([x, z]));
  if (!(lowest > LOFTY)) return plan;
  const { height } = plan,
    by = Math.round(lowest) - 6;
  return { ...plan, height: (q) => height(q) - by };
}

/** The plan with bends in water that was drawn straight, wherever nothing stands beside it. The ditches between Korean fields are straight. */
export function winding(plan) {
  if (plan.cityStyle || !plan.streams.length) return plan;
  const things = beside(plan),
    half = plan.size / 2;
  return {
    ...plan,
    streams: plan.streams.map((stream) => {
      // The curve through points that lie far apart and then close together runs back on itself.
      const { p: smooth, reach, deep } = streamOf(stream),
        p = lengthOf(smooth) > WIND.straight * lengthOf(stream.p) ? stream.p : smooth,
        long = lengthOf(p);
      if (!deep || stream.straight || (plan.theme !== "european" && stream.kind === "drain") || long < WIND.long[0] || long > WIND.straight * gap(p[0], p.at(-1))) return stream;
      // Where another stream flows in, it stays as well.
      const others = [...things, ...plan.streams.filter((o) => o !== stream).map((o) => ({ line: streamOf(o).p, reach: -reach }))],
        rand = randomizerAt(Math.round(long), p[0]),
        [wave, short] = [WIND.long[0] + (WIND.long[1] - WIND.long[0]) * rand(), 0.55 + 0.1 * rand()],
        [a, b] = [rand(), rand()].map((n) => n * 2 * Math.PI),
        n = Math.max(2, Math.round(long / WIND.step)),
        line = Array.from({ length: n + 1 }, (_, i) => {
          const s = (long * i) / n,
            q = along(p, s),
            [from, to] = [along(p, Math.max(0, s - 3)), along(p, Math.min(long, s + 3))],
            l = gap(from, to) || 1,
            free = Math.min(s, long - s, half - WIND.edge - Math.max(...q.map(Math.abs)), ...others.map((o) => farFrom(q, o) - reach - WIND.room)),
            most = Math.max(0, Math.min(WIND.far[stream.kind], free * WIND.grow)),
            swing = 0.68 * Math.sin((2 * Math.PI * s) / wave + a) + 0.32 * Math.sin((2 * Math.PI * s) / (wave * short) + b),
            at = (d) => [q[0] - ((to[1] - from[1]) / l) * d, q[1] + ((to[0] - from[0]) / l) * d];
          // Beyond the town nobody looks, but it has to end there.
          for (let d = most * swing; Math.abs(d) > 0.5; d *= 0.6) if (Math.abs(plan.height(at(d)) - plan.height(q)) < WIND.climb) return at(d);
          return q;
        });
      return line.every((q, i) => q.some((v) => Math.abs(v) > half) || gap(q, along(p, (long * i) / n)) < 0.01) ? stream : { ...stream, p: line };
    }),
  };
}

/**
 * The plan of a European town with streets from each ring that touches no other to the closest ones around it. Seven of
 * ten small models draw the four sides of their square and forget the way there.
 */
export function linked(plan) {
  if (plan.theme !== "european") return plan;
  const streets = [...plan.streets],
    things = beside({ ...plan, streets: [] }).concat(plan.streams.map(streamOf).map(({ p, reach }) => ({ line: p, reach })), plan.sea.length ? [{ ring: plan.sea }] : [], plan.fences.map((p) => ({ line: p, reach: 0 }))),
    drawn = streets.map((street) => (street.straight ? street.p : curve(street.p))),
    touch = (a, b) => crossesOf(a, b).length > 0 || [[a, b], [b, a]].some(([o, line]) => [o[0], o.at(-1)].some((q) => toLine(line, q).d < JOIN)),
    /** Whether nothing stands on a line, but for what begins at the streets on both of its ends. */
    clearOf = (way) => things.every((o) => (o.ring ? between(way, o.ring) > LINK.clear : crossesOf(way, o.line).length === 0 && Math.min(...way.map((e) => toLine(o.line, e).d), ...o.line.map((e) => toLine(way, e).d)) > LINK.clear + o.reach)),
    half = plan.size / 2,
    // What leads there without a street, as for faultsOf().
    walls = [plan.rail, ...plan.underpasses.map(({ p }) => p), ...plan.flyovers.map(({ p }) => p), ...plan.fences].filter((p) => p.length > 1),
    waters = plan.streams.map(streamOf),
    led = (line) => walls.some((o) => touch(line, o)) || waters.some(({ p, reach }) => crossesOf(line, p).length || [line[0], line.at(-1)].some((q) => toLine(p, q).d < reach + JOIN)),
    /** Whether streets lead around something, as a square does. A lone street in the fields is none of it. */
    closes = (group) => group.some((i) => gap(drawn[i][0], drawn[i].at(-1)) < JOIN) || group.reduce((sum, i, n) => sum + group.slice(0, n).filter((k) => touch(drawn[i], drawn[k])).length, 0) >= group.length,
    done = new Set();
  for (let round = 0; round < 6; round++) {
    const left = new Set(drawn.keys()),
      groups = [];
    for (const from of left) {
      const group = [from];
      left.delete(from);
      for (const i of group) for (const k of left) if (touch(drawn[i], drawn[k])) (group.push(k), left.delete(k));
      groups.push(group);
    }
    if (groups.length < 2) break;
    const long = (group) => group.reduce((sum, i) => sum + lengthOf(drawn[i]), 0),
      main = groups.reduce((a, b) => (long(b) > long(a) ? b : a)),
      // One that leads out of the town, or that the plan calls blind, is alone on purpose.
      alone = groups.find((group) => group !== main && long(group) > LINK.least && closes(group) && !group.some((i) => led(drawn[i])) && !group.some((i) => plan.streets[i]?.blind || drawn[i].some((q) => q.some((v) => Math.abs(v) > half - JOIN))) && !done.has(String(drawn[group[0]][0])));
    if (!alone) break;
    done.add(String(drawn[alone[0]][0]));
    const others = drawn.filter((_, i) => !alone.includes(i)),
      ways = alone.flatMap((i) => (streets[i].straight ? drawn[i] : streets[i].p)).flatMap((q) => others.map((line) => ({ q, ...toLine(line, q) })))
        .filter(({ q, d, at }) => d > JOIN && d < LINK.most && steepest([q, at], plan.height).steep < LINK.steep && Math.abs(plan.height(q) - plan.height(at)) < LINK.steep * d && clearOf([along([q, at], Math.min(6, d / 2)), along([q, at], d - Math.min(6, d / 2))]) &&
          // It leaves the ring outwards, and meets no street on its way.
          drawn.every((line, i) => crossesOf([along([q, at], 1), along([q, at], d - 1)], line).length === 0 && (!alone.includes(i) || toLine(line, along([q, at], 6)).d > 4)))
        .sort((a, b) => a.d - b.d),
      first = ways[0];
    if (!first) continue;
    const way = ({ q, at, d }) => [(at[0] - q[0]) / d, (at[1] - q[1]) / d],
      second = ways.find((o) => gap(o.q, first.q) > 15 && way(o)[0] * way(first)[0] + way(o)[1] * way(first)[1] < LINK.wide);
    for (const { q, at } of [first, second].filter(Boolean)) {
      streets.push({ kind: "minor", p: [q, at], straight: true, busy: false });
      drawn.push([q, at]);
    }
  }
  return streets.length > plan.streets.length ? { ...plan, streets } : plan;
}

/** How much of the length of the streets runs in the two directions that most of them have, from 0 to 1. Nothing if hardly any run side by side. */
export function chessboard(streets) {
  const parts = streets.flatMap(({ p }) => p.slice(1).map((q, i) => [((((Math.atan2(q[1] - p[i][1], q[0] - p[i][0]) * 180) / Math.PI) % 90) + 90) % 90, gap(p[i], q)])),
    all = parts.reduce((sum, [, l]) => sum + l, 0) || 1;
  const askew = (a, way) => Math.min(Math.abs(a - way), 90 - Math.abs(a - way)),
    [share, way] = Array.from({ length: 90 }, (_, way) => [parts.reduce((sum, [a, l]) => sum + (askew(a, way) < SWING.askew ? l : 0), 0) / all, way]).reduce((a, b) => (b[0] > a[0] ? b : a)),
    /** How many of them lie side by side along a direction, in radians. */
    beside = (along) => {
      const [u, v] = [Math.cos(along), Math.sin(along)],
        offs = streets.flatMap(({ p }) => p.slice(1).flatMap((q, i) => {
          const [dx, dz] = [q[0] - p[i][0], q[1] - p[i][1]],
            l = Math.hypot(dx, dz);
          return l > SWING.side[0] && Math.abs(dx * u + dz * v) > Math.cos((SWING.askew * Math.PI) / 180) * l ? [((p[i][1] + q[1]) * u - (p[i][0] + q[0]) * v) / 2] : [];
        })).sort((a, b) => a - b);
      return offs.reduce(([n, last], off) => (off - last > SWING.side[1] ? [n + 1, off] : [n, last]), [0, -Infinity])[0];
    },
    [a, b] = [0, 90].map((more) => beside(((way + more) * Math.PI) / 180));
  return Math.min(a, b) >= SWING.lines[0] && a + b >= SWING.lines[1] ? share : 0;
}

/**
 * The plan of a European town whose streets were drawn as a chessboard, with all of them bent together: each place moves
 * the same way whichever street it belongs to, so that all junctions stay. Around squares and other places, at the
 * water and at the edge of the town nothing moves. A plan with `grid: true` keeps its streets.
 */
export function bent(plan) {
  if (plan.theme !== "european" || plan.grid || chessboard(plan.streets) < SWING.even) return plan;
  const half = plan.size / 2,
    streets = new Set(plan.streets),
    fixed = [
      ...beside({ ...plan, streets: [], paths: [] }),
      ...plan.streams.map(streamOf).map(({ p, reach }) => ({ line: p, reach: reach + 6 })),
      ...(plan.sea.length ? [{ line: plan.shore, reach: 8 }] : []),
      // The streets around a square are as straight as its sides.
      ...plan.landmarks.filter(({ kind }) => kind === "square").map(({ x, z }) => ({ line: [[x, z], [x, z]], reach: 34 })),
    ].map((o) => ({ ...o, reach: (o.reach ?? 0) + 12 })),
    rand = randomizerAt(plan.seed, [half, streets.size]),
    waves = [0, 1].map(() => ({ way: rand() * 2 * Math.PI, long: SWING.long[0] + (SWING.long[1] - SWING.long[0]) * rand(), from: rand() * 2 * Math.PI })),
    // How far each place moves, on a grid, as the zones ask for it many thousand times.
    n = Math.ceil(plan.size / SWING.cell),
    cell = plan.size / n,
    shifts = Array.from({ length: (n + 1) ** 2 }, (_, i) => {
      const q = [(i % (n + 1)) * cell - half, Math.floor(i / (n + 1)) * cell - half],
        free = Math.min(half - Math.max(...q.map(Math.abs)), ...fixed.map((o) => farFrom(q, o) - (o.ring ? o.reach : 0))),
        far = Math.max(0, Math.min(SWING.far, free * SWING.grow));
      return waves.map(({ way, long, from }) => far * Math.sin((2 * Math.PI * (q[0] * Math.cos(way) + q[1] * Math.sin(way))) / long + from));
    }),
    shift = (q) => {
      const [x, z] = q.map((v) => Math.max(0, Math.min(n - 1e-9, (v + half) / cell))),
        [i, j] = [Math.floor(x), Math.floor(z)],
        [a, b, c, d] = [0, 1, n + 1, n + 2].map((k) => shifts[j * (n + 1) + i + k]);
      return [0, 1].map((k) => (a[k] * (1 - x + i) + b[k] * (x - i)) * (1 - z + j) + (c[k] * (1 - x + i) + d[k] * (x - i)) * (z - j));
    },
    moved = (q) => {
      const by = shift(q);
      return [q[0] + by[0], q[1] + by[1]];
    },
    /** The place that has moved to `q`. */
    before = (q) => {
      let o = q;
      for (let k = 0; k < 4; k++) {
        const by = shift(o);
        o = [q[0] - by[0], q[1] - by[1]];
      }
      return o;
    },
    drawn = plan.streets.map((street) => (street.straight ? street.p : curve(street.p))),
    winds = (p) => {
      const long = lengthOf(p),
        pieces = Math.max(1, Math.round(long / SWING.step)),
        own = p.map((_, i) => lengthOf(p.slice(0, i + 1))), // its own points stay among them
        at = [...own, ...Array.from({ length: pieces - 1 }, (_, i) => ((i + 1) * long) / pieces).filter((s) => own.every((o) => Math.abs(o - s) > 3))].sort((a, b) => a - b);
      return at.map((s) => moved(along(p, s)));
    };
  return {
    ...plan,
    streets: plan.streets.map((street, i) => ({ ...street, p: winds(drawn[i]), straight: true, busy: Boolean(street.busy ?? street.straight) })),
    // The quarters move with their streets, or a strip of each would lie across the next one.
    zoneAt: (q) => plan.zoneAt(before(q)),
    fences: plan.fences.map(winds),
    paths: plan.paths.map((p) => winds(curve(p))),
  };
}

/** The plan of a European town with farms at the streets and tracks through its fields, if it tells none itself. */
export function withFarms(plan) {
  if (plan.theme !== "european" || plan.landmarks.some(({ kind }) => kind === "farmstead")) return plan;
  const half = plan.size / 2,
    { wide, deep } = LANDMARKS.farmstead,
    field = (q) => plan.zoneAt(q) === "farm",
    homes = [];
  let fields = 0;
  for (let x = -half + 6; x < half; x += 12) for (let z = -half + 6; z < half; z += 12) {
    const zone = plan.zoneAt([x, z]);
    if (zone === "farm") fields += 144;
    if (["burgher", "row", "terrace", "cottage", "chalet"].includes(zone)) homes.push([x, z]);
  }
  const wanted = Math.min(FARM.most, Math.round(fields / FARM.each));
  if (!wanted) return plan;
  const things = obstacles({ ...plan, landmarks: [] }).concat(farOut(plan), plan.subways.map(({ x, z }) => ({ name: "a subway station", line: [[x, z], [x, z]], reach: 30 })), groundsOf(plan.landmarks).map((ring) => ({ name: "a landmark", ring })), plan.landmarks.flatMap(({ ring }) => (Array.isArray(ring) ? [{ name: "a vineyard", ring }] : [])),
      plan.areas.map(({ ring }) => ({ name: "an area", ring })), plan.paths.map((p) => ({ name: "a path", line: curve(p), reach: 2 })), plan.trams.map(({ p }) => ({ name: "a tram", line: curve(p), reach: 5 }))),
    marks = plan.landmarks.map(({ x, z, ring }) => (ring ? ring[0] : [x, z])),
    places = plan.streets.flatMap((street) => {
      const p = street.straight ? street.p : curve(street.p),
        out = (street.w ?? ROAD_METRES[street.kind]) / 2 + pavementOf(street) + FARM.yard + deep / 2;
      return Array.from({ length: Math.floor(lengthOf(p) / FARM.step) }, (_, i) => (i + 0.5) * FARM.step).flatMap((s) => {
        const q = along(p, s),
          [a, b] = [along(p, s - 2), along(p, s + 2)],
          l = gap(a, b) || 1;
        return [-1, 1].map((side) => {
          const n = [(-(b[1] - a[1]) / l) * side, ((b[0] - a[0]) / l) * side],
            face = (Math.atan2(-n[0], -n[1]) * 180) / Math.PI;
          return { kind: "farmstead", x: Math.round(q[0] + n[0] * out), z: Math.round(q[1] + n[1] * out), turn: Math.round(((face % 360) + 360) % 360) };
        });
      });
    }).filter((farm) => {
      const { x, z } = farm,
        ring = outlineOf(farm),
        r = Math.max(wide, deep) / 2 + FARM.around,
        heights = ring.map(plan.height);
      return Math.max(Math.abs(x), Math.abs(z)) < half - r && Array.from({ length: 12 }, (_, k) => [x + r * Math.cos((k * Math.PI) / 6), z + r * Math.sin((k * Math.PI) / 6)]).filter(field).length >= 9 && ring.every(field) &&
        Math.max(...heights) - Math.min(...heights) < FARM.rise && marks.every((q) => gap(q, [x, z]) > FARM.away) && !hit(outlineOf(farm, 1), things, half);
    }).map((farm) => ({ ...farm, far: Math.min(FARM.town[1], ...homes.map((q) => gap(q, [farm.x, farm.z]))) })).filter(({ far }) => far >= FARM.town[0]).sort((a, b) => b.far - a.far || Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)),
    farms = [];
  for (const { far, ...farm } of places) if (farms.length < wanted && farms.every((o) => gap([o.x, o.z], [farm.x, farm.z]) > FARM.apart)) farms.push({ ...farm, quiet: true });
  return farms.length ? { ...plan, landmarks: [...plan.landmarks, ...farms] } : plan;
}
