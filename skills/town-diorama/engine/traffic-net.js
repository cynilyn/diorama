import { hongKong } from "./city-style.js";
import { crossingDepth, isMajor, lanesEachWay, lanesOfOneWay, travelOf } from "./road-flow.js";
import { deckLevels } from "./walk-path.js";

// The lanes of the main streets as a net on which traffic.js lets cars drive: one path for each lane
// from a junction to the stop line of the next, and one for each way across a junction. Pure
// geometry in metres. Heights stay in the units of the map.

const METRES = 150; // per unit
const KINDS = new Set(["tertiary", "secondary", "primary", "trunk"]);
const STEP = 2, // metres between two points of a path
  TIGHT = 3.2, // metres between the middles of two cars that would touch in a bend
  JOINT = 4, // metres before and after a place where a road only goes on under another number
  STRAIGHT = 0.866, // cosine of the sharpest bend there, 30 degrees. Beyond it the inner lanes would cross each other
  LEAST = 6, // metres that are left of a lane between two junctions
  SHORT = 45; // metres of a street that may not hold a stop line, a crossing and somebody behind them
const BUS = 9.6, // metres, as in traffic.js
  ROOM = BUS + 2, // of a lane between two junctions
  VERGE = 16, // metres from a stop to the lane, as some stand back from their corner
  ASIDE = 14; // metres along the lane that a bus may stand from the middle of its stop
/** Metres from the middle of a zebra crossing to where cars stop before it. */
export const HOLD = (deep) => deep / 2 + 2.4;

const key = ([x, z]) => `${Math.round(x * 1000)},${Math.round(z * 1000)}`;
// Trams have their streets for themselves, and nobody drives over their tracks.
const drivable = (road) => KINDS.has(road.kind) && isMajor(road) && !road.flow?.bus && !road.tram;

/** Lengths from the start of a line to each of its points, whose first two numbers are its place. */
export function lengthsOf(p) {
  let sum = 0;
  return p.map((q, i) => (i ? (sum += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1])) : 0));
}
/** The point `s` metres along a line, with everything else that its points hold. */
function pointAt(p, at, s) {
  let i = 1;
  while (i < p.length - 1 && at[i] < s) i++;
  const t = Math.max(0, Math.min(1, (s - at[i - 1]) / (at[i] - at[i - 1] || 1)));
  return p[i - 1].map((n, k) => n + (p[i][k] - n) * t);
}
/** The part of a line between two lengths, with a point every STEP metres or so. */
function cut(p, from, to) {
  const at = lengthsOf(p),
    n = Math.max(1, Math.round((to - from) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => pointAt(p, at, from + ((to - from) * i) / n));
}
/** A line `t` metres to the right of another one. */
export function beside(p, t) {
  return p.map(([x, z, ...rest], i) => {
    const [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]],
      way = (q, r) => {
        const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
        return [(r[0] - q[0]) / l, (r[1] - q[1]) / l];
      };
    const u = way(a, p[i] === a ? b : p[i]),
      v = way(p[i] === b ? a : p[i], b),
      [mx, mz] = [u[0] + v[0], u[1] + v[1]],
      l = Math.hypot(mx, mz) || 1,
      // Further out in a bend, so that the lane keeps its width.
      far = t / Math.max(0.5, (mx * u[0] + mz * u[1]) / l);
    return [x - (mz / l) * far, z + (mx / l) * far, ...rest];
  });
}

/** Where a line in metres sets out to, over its first 12 metres. */
function aimOf(line) {
  const q = pointAt(line, lengthsOf(line), 12),
    far = Math.hypot(q[0] - line[0][0], q[1] - line[0][1]) || 1;
  return { ux: (q[0] - line[0][0]) / far, uz: (q[1] - line[0][1]) / far };
}
/** Whether a street only goes on at a place, given the ways that lead from there. */
const straight = (arms) => arms.length === 2 && arms[0].ux * arms[1].ux + arms[0].uz * arms[1].uz < -STRAIGHT;
const lanesOf = (road) => (travelOf(road) ? lanesOfOneWay(road) : lanesEachWay(road));
const sameLanes = (a, b) => Boolean(travelOf(a)) === Boolean(travelOf(b)) && lanesOf(a) === lanesOf(b);

/** How many ways lead on from each point of some lines. */
function degreesOf(lines) {
  const arms = new Map();
  for (const { p } of lines) p.forEach((q, i) => arms.set(key(q), (arms.get(key(q)) ?? 0) + (i > 0) + (i < p.length - 1)));
  return arms;
}
/**
 * The streets from one junction to the next, as { road, roads, p, line }, `line` being in metres and `roads`
 * all that it follows. `posts` are more places at which to part them.
 */
function streetsOf(roads, posts, ground) {
  const arms = degreesOf(roads),
    list = [];
  for (const road of roads) {
    const levels = deckLevels(road, ground),
      points = road.p,
      line = points.map(([x, z], i) => [x * METRES, z * METRES, levels ? levels[i] : NaN]); // NaN: on the ground
    for (let from = 0, i = 1; i < line.length; i++) {
      if (i < line.length - 1 && arms.get(key(points[i])) < 3 && !posts.has(key(points[i]))) continue;
      const street = { road, roads: [road], p: points.slice(from, i + 1), line: line.slice(from, i + 1), raised: Boolean(levels) };
      from = i;
      if (lengthsOf(street.line).at(-1) >= 1) list.push(street);
    }
  }
  return list;
}
/** Those that lead on at both ends, or out of the town. What only leads to a dead end is left out. */
function through(streets, leaves) {
  for (let list = streets; ; ) {
    const arms = degreesOf(list),
      kept = list.filter(({ p }) => [p[0], p.at(-1)].every((q) => leaves(q) || arms.get(key(q)) > 1));
    if (kept.length === list.length) return list;
    list = kept;
  }
}
/**
 * Joins the streets again at which nothing else comes in, except at `posts`: the pieces of a road, also where it has
 * the same point twice, and a road that goes on as another one, like at both ends of a bridge. A short piece before a junction would have no room for
 * a stop line of its own, so it is joined even to one of other lanes. Both then have those of the narrower one.
 */
function mended(streets, posts) {
  const list = [...streets],
    ends = ({ p }) => [key(p[0]), key(p.at(-1))],
    turned = (o) => (travelOf(o.road) ? null : { ...o, p: o.p.toReversed(), line: o.line.toReversed() });
  for (const k of new Set(list.flatMap(ends))) {
    const meet = list.filter((o) => ends(o).includes(k));
    if (posts.has(k) || meet.length !== 2 || meet.flatMap(ends).filter((o) => o === k).length !== 2) continue;
    if (ends(meet[0])[0] === k) meet.reverse();
    const a = ends(meet[0])[1] === k ? meet[0] : turned(meet[0]),
      b = ends(meet[1])[0] === k ? meet[1] : turned(meet[1]);
    if (!a || !b) continue;
    if (a.road !== b.road) {
      const goesOn = travelOf(a.road) === travelOf(b.road) && straight([aimOf(a.line.toReversed()), aimOf(b.line)]);
      if (!goesOn || (!sameLanes(a.road, b.road) && Math.min(...[a, b].map(({ line }) => lengthsOf(line).at(-1))) > SHORT)) continue;
    }
    const joint = Number.isNaN(a.line.at(-1)[2]) ? b.line[0] : a.line.at(-1); // that of the bridge
    list[list.indexOf(meet[0])] = {
      road: b.road.w < a.road.w ? b.road : a.road,
      roads: [...new Set([...a.roads, ...b.roads])],
      p: [...a.p, ...b.p.slice(1)],
      line: [...a.line.slice(0, -1), joint, ...b.line.slice(1)],
      raised: a.raised || b.raised,
    };
    list.splice(list.indexOf(meet[1]), 1);
  }
  return list;
}
/** The points of roads at which lights stand: at a junction, or else where an alley comes in or people cross. */
function postsOf(roads, signals) {
  const arms = degreesOf(roads),
    posts = new Set();
  for (const [x, z] of signals) {
    const near = roads.flatMap(({ p }) => p).map((q) => ({ k: key(q), d: Math.hypot(q[0] - x, q[1] - z) * METRES })).filter(({ d }) => d < 12),
      meets = near.filter(({ k }) => arms.get(k) > 2);
    if (meets.length) for (const { k } of meets) posts.add(k);
    else if (near.length) posts.add(near.reduce((a, b) => (b.d < a.d ? b : a)).k);
  }
  return posts;
}

/**
 * The net of a map: { paths, junctions, roads }, `roads` being those that it covers.
 *
 * A path has `pts` [x, z, y], their lengths `at`, its `length` and the `next` ones. That of a lane has
 * its `junction` and `arm` there, or none where it leaves the town, and `enters` where it comes in. One
 * across a junction has `turn` (-1 left, 0, 1 right) and `clash`, the paths that it may not share the
 * junction with. `signals` are places [x, z] in units and `zebras` crossings { x, z, ux, uz, seg }.
 * `stops` are bus stops { x, z, fx, fz } that face the street. The lane at their kerb has in `stops`
 * how far along it the middle of a bus stands.
 */
export function planNet(map, { ground, bounds, signals = [], zebras = [], stops = [], drivingSide = hongKong ? -1 : 1 }) {
  const [x0, x1, z0, z1] = bounds,
    leaves = ([x, z]) => Math.min(x - x0, x1 - x, z - z0, z1 - z) < 2 / METRES,
    major = map.roads.filter(drivable);
  const posts = postsOf(major, signals);
  let streets = streetsOf(major, posts, ground);
  for (;;) {
    const list = mended(through(streets, leaves), posts),
      plan = layOut(list, { leaves, posts, zebras });
    if (!plan.crowded && !plan.idle) return lead(plan, { ground, stops, drivingSide });
    // Between two junctions close to each other nobody finds room, and in the end all would wait for each
    // other. The least of the streets there is left to the parked cars, and lights at what is no junction
    // any more go out.
    if (plan.idle) posts.delete(plan.idle);
    streets = list.filter((street) => !plan.crowded?.includes(street));
  }
}

/** The arm of the next junction that a street comes to from its `arm`, or none at the edge of the town, and the metres to there. */
function nextOf(arm) {
  let { edge, end } = arm,
    { length } = edge;
  for (;;) {
    const node = edge.ends[1 - end],
      there = node.arms.find((o) => o.edge === edge && o.end === 1 - end);
    if (!node.free) return { other: node.edge ? null : there, length };
    ({ edge, end } = node.arms.find((o) => o !== there));
    length += edge.length;
  }
}
/** The junctions that streets meet at, and how far from them cars stop. */
function layOut(streets, { leaves, posts, zebras }) {
  const nodes = new Map(),
    degree = degreesOf(streets);
  const nodeAt = (q) => {
    const k = key(q);
    if (!nodes.has(k)) nodes.set(k, { x: q[0] * METRES, z: q[1] * METRES, signal: posts.has(k), arms: [], edge: leaves(q) && degree.get(k) === 1 });
    return nodes.get(k);
  };
  const known = streets.map((street) => {
    const { road, roads, p, line, raised } = street,
      ends = [nodeAt(p[0]), nodeAt(p.at(-1))],
      edge = { street, road, roads, line, length: lengthsOf(line).at(-1), ends, raised };
    [line, line.toReversed()].forEach((l, end) => {
      ends[end].arms.push({ edge, end, w: road.w, ...aimOf(l), in: [], out: [] });
    });
    return edge;
  });

  // Which junctions have lights, and which arm goes with which. Both ends of a street agree.
  const junctions = [...nodes.values()].filter((node) => !node.edge);
  for (const node of junctions) {
    // Where lanes end, one after the other drives on, as at a junction.
    node.free = straight(node.arms) && !node.signal && sameLanes(...node.arms.map(({ edge }) => edge.road));
    const main = node.arms.reduce((a, b) => (b.w > a.w ? b : a));
    for (const arm of node.arms) {
      const along = Math.abs(arm.ux * main.ux + arm.uz * main.uz);
      arm.phase = along > Math.SQRT1_2 ? 0 : 1;
      const wide = Math.max(0, ...node.arms.filter((o) => Math.abs(o.ux * arm.ux + o.uz * arm.uz) < 0.8).map((o) => o.w / 2));
      arm.clear = node.free ? JOINT : wide + 1.5;
      arm.stop = node.free ? JOINT : arm.clear + 3;
    }
  }
  // A zebra crossing before a junction moves the stop line behind it. It belongs to the closest one.
  const marks = zebras.map((zebra) => ({ ...zebra, x: zebra.x * METRES, z: zebra.z * METRES, deep: crossingDepth(zebra.seg), lanes: [] }));
  for (const mark of marks) {
    let best = null;
    for (const node of junctions) {
      const away = Math.hypot(mark.x - node.x, mark.z - node.z);
      if (node.free || away > (best?.away ?? 32)) continue;
      const arm = node.arms.find((o) => o.edge.roads.includes(mark.seg.road) && ((mark.x - node.x) * o.ux + (mark.z - node.z) * o.uz) / away > 0.9),
        // Who comes in at the edge of the town right before it stops at the junction itself.
        room = arm && arm.edge.length - (arm.edge.ends[1 - arm.end].edge ? LEAST : 0);
      if (arm && away + HOLD(mark.deep) < room) best = { node, arm, away };
    }
    if (!best) continue;
    const { node, arm, away } = best;
    arm.stop = Math.max(arm.stop, away + HOLD(mark.deep));
    arm.past = Math.max(arm.past ?? 0, away + mark.deep / 2 + 0.3);
    if (node.signal) Object.assign(mark, { node, phase: arm.phase });
  }
  const armsOf = (edge) => edge.ends.map((node, end) => node.arms.find((arm) => arm.edge === edge && arm.end === end));
  let crowded = null,
    idle = null;
  for (const [node, arm] of junctions.filter(({ free }) => !free).flatMap((node) => node.arms.map((arm) => [node, arm]))) {
    const { other, length } = nextOf(arm);
    if (!other) {
      // Nor is there room between a junction and the edge of the town.
      if (node.arms.length > 2 && length - arm.clear < ROOM) crowded = [arm.edge.street];
    } else if (length - Math.max((arm.past ?? arm.clear) + other.stop, (other.past ?? other.clear) + arm.stop) < ROOM) {
      // Somebody has to stand between them, clear of the crossings behind the one and before the other.
      const ends = [[node, arm], [other.edge.ends[other.end], other]],
        plain = ends.find(([o]) => o.signal && straight(o.arms));
      if (plain) idle = key([plain[0].x / METRES, plain[0].z / METRES]);
      else {
        // Whatever crosses the street at one of its ends goes as a whole, so that no corner is left of it.
        const aside = ends.map(([{ arms }, own]) => arms.filter((o) => o !== own && o.ux * own.ux + o.uz * own.uz > -STRAIGHT)).filter(({ length: n }) => n),
          widest = (arms) => Math.max(...arms.map(({ w }) => w));
        crowded = [...aside, [arm]].reduce((least, arms) => (widest(arms) < widest(least) ? arms : least)).map(({ edge }) => edge.street);
      }
    }
    if (crowded || idle) break;
  }
  for (const edge of known) {
    const both = armsOf(edge);
    for (const [k, b] of both.entries()) {
      if (edge.ends[k].edge) continue; // out of the town
      const a = both[1 - k],
        spare = edge.length - LEAST - (a.clear ?? 0);
      if (b.stop <= spare) continue;
      // Two junctions close to each other share what there is.
      b.stop = Math.max(1, Math.min(b.stop, spare));
      b.clear = Math.min(b.clear, b.stop);
    }
  }
  return { known, nodes, junctions, marks, crowded, idle };
}

/** The lanes and the ways across the junctions of a plan of layOut(). */
function lead({ known, nodes, junctions, marks }, { ground, stops, drivingSide }) {
  const paths = [];
  const add = (path) => {
    path.at = lengthsOf(path.pts);
    path.length = path.at.at(-1);
    const [xs, zs] = [0, 1].map((k) => path.pts.map((q) => q[k]));
    path.box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    paths.push(Object.assign(path, { id: paths.length, cars: [], zebras: [], stops: [] }));
    return path;
  };
  const onGround = ([x, z, y]) => [x, z, Number.isNaN(y) ? ground(x / METRES, z / METRES) : y];
  for (const edge of known) {
    const { road, line, length, ends } = edge,
      travel = travelOf(road);
    for (const dir of [1, -1]) {
      if (travel === -dir) continue;
      const [start, goal] = dir > 0 ? ends : ends.toReversed(),
        [first, last] = dir > 0 ? [0, 1] : [1, 0],
        a = start.arms.find((arm) => arm.edge === edge && arm.end === first),
        b = goal.arms.find((arm) => arm.edge === edge && arm.end === last),
        count = lanesOf(road),
        way = dir > 0 ? line : line.toReversed();
      for (let i = 0; i < count; i++) {
        // Lane zero always borders the kerb.
        const offset = travel ? road.w / 2 - (road.w * (i + 0.5)) / count : (road.w * (count - i - 0.5)) / 2 / count,
          t = drivingSide * offset,
          whole = beside(way, t),
          full = lengthsOf(whole).at(-1),
          part = (from, to) => cut(whole, (from / length) * full, (to / length) * full).map(onGround);
        const lane = add({
          lane: i, road, side: t, junction: goal.edge ? null : goal, arm: b, from: a, enters: Boolean(start.edge), next: [],
          pts: part(start.edge ? 0 : a.clear, length - (goal.edge ? 0 : b.stop)),
        });
        // What lies between the stop line and the junction itself.
        lane.lead = goal.edge ? null : part(length - b.stop, length - b.clear);
        a.out[i] = lane;
        b.in[i] = lane;
      }
    }
  }

  for (const node of junctions) {
    node.ways = [];
    for (const arm of node.arms) {
      const others = node.arms.filter((o) => o !== arm).map((o) => {
        // Seen by who arrives: 0 straight on, positive towards the kerb.
        const turn = Math.atan2(-arm.ux * o.uz + arm.uz * o.ux, -arm.ux * o.ux - arm.uz * o.uz);
        return { arm: o, turn: Math.abs(turn) < 0.6 ? 0 : drivingSide * Math.sign(turn), sharp: Math.abs(turn) };
      }).filter(({ arm: o, sharp }) => o.out.length && (sharp < 2.7 || node.free));
      if (!others.length) continue;
      arm.in.forEach((lane, i) => {
        const inner = i === arm.in.length - 1,
          fit = others.filter(({ turn }) => turn === 0 || (turn > 0 ? i === 0 : inner)),
          wanted = fit.length ? fit : [others.reduce((a, b) => ((b.turn > 0) === i < arm.in.length / 2 ? b : a))];
        for (const { arm: to, turn } of wanted) {
          const out = to.out[turn < 0 ? to.out.length - 1 : Math.min(i, to.out.length - 1)],
            deck = arm.edge.raised || to.edge.raised,
            p = lane.lead.at(-1),
            q = out.pts[0],
            handle = 0.5 * Math.hypot(q[0] - p[0], q[1] - p[1]);
          const count = Math.max(3, Math.ceil((2.4 * handle) / STEP));
          const bend = Array.from({ length: count }, (_, k) => {
            const t = (k + 1) / count,
              s = 1 - t,
              [c0, c1, c2, c3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t],
              x = c0 * p[0] + c1 * (p[0] - arm.ux * handle) + c2 * (q[0] - to.ux * handle) + c3 * q[0],
              z = c0 * p[1] + c1 * (p[1] - arm.uz * handle) + c2 * (q[1] - to.uz * handle) + c3 * q[1];
            return [x, z, deck ? p[2] + (q[2] - p[2]) * t : ground(x / METRES, z / METRES)];
          });
          const path = add({ turn: turn * drivingSide, junction: node, arm, to, next: [out], pts: [...lane.lead, ...bend], origin: lane, across: true });
          lane.next.push(path);
          node.ways.push(path);
        }
      });
    }
    // Ways that come too close to each other. Those from one lane follow each other instead.
    for (const a of node.ways) {
      a.clash = new Set();
      a.apart = a.length; // metres from its start where it has left the others of its lane
      for (const b of node.ways) {
        if (a === b) continue;
        const near = a.pts.map((q) => Math.min(...b.pts.map((o) => Math.hypot(o[0] - q[0], o[1] - q[1]))));
        if (a.origin === b.origin) {
          const k = near.findIndex((d) => d > 1.45 * TIGHT); // as the one before may stand across
          if (k > 0) a.apart = Math.min(a.apart, a.at[k]);
        } else if (!node.free && !(a.arm === b.arm && !a.turn && !b.turn && a.next[0] !== b.next[0]) && near.some((d) => d < TIGHT)) a.clash.add(b);
      }
    }
  }
  // Lanes that nothing goes on from would stop there for good.
  for (const lane of paths) if (lane.junction && !lane.across && !lane.next.length) lane.closed = true;

  for (const mark of marks) {
    const { x, z, ux, uz } = mark;
    for (const path of paths) {
      const [x0, x1, z0, z1] = path.box,
        far = mark.seg.w / 2 + 1;
      if (x < x0 - far || x > x1 + far || z < z0 - far || z > z1 + far) continue;
      let best = null;
      path.pts.forEach((q, i) => {
        if (!i) return;
        const p = path.pts[i - 1],
          [a, b] = [p, q].map((o) => (o[0] - x) * ux + (o[1] - z) * uz);
        if (a > 0 === b > 0) return;
        const t = a / (a - b),
          at = [0, 1].map((k) => p[k] + (q[k] - p[k]) * t),
          side = (at[1] - z) * ux - (at[0] - x) * uz;
        if (Math.abs(side) < mark.seg.w / 2) best = { zebra: mark, s: path.at[i - 1] + (path.at[i] - path.at[i - 1]) * t, side };
      });
      if (!best) continue;
      path.zebras.push(best);
      mark.lanes.push({ path, ...best });
    }
  }
  for (const path of paths) {
    path.zebras.sort((a, b) => a.s - b.s);
    // Cars that stop there would stand on the crossing right behind a junction.
    path.keep = Math.max(0, ...path.zebras.filter(({ s }) => s < 16).map(({ zebra, s }) => s + zebra.deep / 2 + 0.3));
    for (const next of path.next) (next.before ??= []).push(path);
  }
  for (const { x, z, fx, fz } of stops) {
    let best = null;
    for (const path of paths) {
      if (path.across || path.lane !== 0) continue;
      path.pts.forEach((q, i) => {
        const p = path.pts[i - 1];
        if (!p) return;
        const l = path.at[i] - path.at[i - 1] || 1,
          [ux, uz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l],
          [dx, dz] = [x * METRES - p[0], z * METRES - p[1]],
          t = Math.max(0, Math.min(l, dx * ux + dz * uz)),
          d = Math.hypot(dx - ux * t, dz - uz * t);
        // On the kerb side, and with its open side to it.
        if (d < (best?.d ?? VERGE) && drivingSide * (dz * ux - dx * uz) > 0 && drivingSide * (fx * uz - fz * ux) > 0.7) best = { d, path, s: path.at[i - 1] + t };
      });
    }
    if (!best) continue;
    // Clear of the junctions at both ends and of every crossing.
    const { path, s } = best,
      ranges = [];
    let from = Math.max(BUS / 2 + 1, path.keep + BUS / 2);
    for (const { zebra, s: at } of path.zebras) {
      ranges.push([from, at - HOLD(zebra.deep) - BUS / 2]);
      from = at + zebra.deep / 2 + 1 + BUS / 2;
    }
    ranges.push([from, path.length - BUS / 2 - 1]);
    const places = ranges.filter(([a, b]) => b >= a).map(([a, b]) => Math.max(a, Math.min(b, s)));
    const place = places.sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0];
    if (Math.abs(place - s) < ASIDE) path.stops.push(place);
  }
  return { paths, junctions, zebras: marks, roads: new Set(known.flatMap(({ roads }) => roads)) };
}

/** The place `s` metres along a path as [x, z, y, ux, uz], written into `out`. */
export function placeOn(path, s, out) {
  const { pts, at } = path;
  let i = Math.min(pts.length - 1, Math.max(1, Math.ceil((s / path.length) * (pts.length - 1))));
  while (i > 1 && at[i - 1] > s) i--;
  while (i < pts.length - 1 && at[i] < s) i++;
  const [p, q] = [pts[i - 1], pts[i]],
    l = at[i] - at[i - 1] || 1,
    t = (s - at[i - 1]) / l; // beyond the ends it goes straight on
  out[0] = p[0] + (q[0] - p[0]) * t;
  out[1] = p[1] + (q[1] - p[1]) * t;
  out[2] = p[2] + (q[2] - p[2]) * t;
  out[3] = (q[0] - p[0]) / l;
  out[4] = (q[1] - p[1]) / l;
  return out;
}
