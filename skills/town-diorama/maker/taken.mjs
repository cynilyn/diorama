// The one record of the ground that is already taken while a town is made. All that lies on it is
// listed here once, with its outline and with how far others stay away. The lanes and the houses ask
// here before they are laid, and faults.mjs lays everything down once more and names what meets.
import { pavementOf, ROAD_METRES } from "../engine/road-metres.js";
import { along, between, boxOf, curve, grown, inside, lengthOf, rectangle, toLine } from "./geometry.mjs";
import { greensOf } from "./settle.mjs";
import { pondsOf, streamOf } from "./water.mjs";

/** Metres beside a road that are its own: the pavement of a street, or a little of a lane or a path. */
export const pavedBeside = (road) => pavementOf(road) || ({ path: 0.6, service: 0.2 }[road.kind] ?? 0);
/** Metres from the edge of a line to a house of the rules, beside a street from its pavement. */
const HOUSE = { railway: 12.5, sea: 8, stream: 7, street: 0.3, underpass: 3, flyover: 4, row: 2 };
/** Metres of the stairs down to a subway, as engine/subway-exits.js sets them beside a street. */
export const STAIRS = { long: 10.5, wide: 4.2, kerb: 0.95, door: 4, most: 28, street: 60, alone: 93 };
/** Metres around a driving range that houses leave free. Within 7 the engine takes a building for the house of its bays. */
const BAYS = 12;
/** Metres across a thing whose width a plan leaves to the engine. */
export const WIDE = { chimney: 4, mast: 1, lighthouse: 4.4, silo: 8, tank: 6, watertower: 12, lookout: 11 };
/** Metres that a station and a pylon of a cable car take along and across. */
export const ROPEWAY = { station: [15, 13], pylon: [4, 4] };
/** Metres across the feet of a pylon, by the voltage of its line in kV, and across the ground that `footings` of engine/region.js keeps free there, with a metre around it. */
export const PYLON = { 154: 6.4, 345: 9.5 };
export const PYLON_ROOM = { 154: 12.4, 345: 16.4 };
const FUEL = { wide: 38, deep: 36, roof: 7 }; // a petrol station with its concrete, and the least roof of one
export const PLAY = { room: 20, least: 5 }; // the engine turns and moves a playground, and takes the largest that fits

/** The fairway around the line of a hole, from its tee to its green. The engine puts the green at the wider end. */
export function fairwayOf(hole) {
  const line = curve(hole),
    l = lengthOf(line),
    n = Math.ceil(l / 12),
    sides = [[], []];
  for (let i = 0; i <= n; i++) {
    const [a, q, b] = [-1, 0, 1].map((k) => along(line, Math.max(0, Math.min(l, (l * i) / n + k)))),
      d = Math.hypot(b[0] - a[0], b[1] - a[1]),
      half = i === 0 ? 7 : i === n ? 11 : 10 + (7 * i) / n;
    sides.forEach((side, k) => side.push([q[0] - ((b[1] - a[1]) / d) * half * (k ? -1 : 1), q[1] + ((b[0] - a[0]) / d) * half * (k ? -1 : 1)]));
  }
  return [...sides[0], ...sides[1].reverse()];
}

/**
 * The stairs of the `subways`: { name, at, ring, room }, `at` being the first step. They lie beside the
 * closest street of the plan and lead toward their station. Without `exits` there are two on each side
 * of its street. `apart` is what the lanes leave free, or the engine would take one for the street.
 */
export function exitsOf({ subways, streets, streams, sea }) {
  if (!subways.length) return [];
  const waters = streams.map(streamOf),
    open = streets.map((street) => ({ ...street, p: street.straight ? street.p : curve(street.p) })).filter(({ kind }) => !["path", "service"].includes(kind)).map((street) => ({ ...street, w: street.w ?? ROAD_METRES[street.kind] })),
    closest = (q) => open.map((street) => ({ street, foot: toLine(street.p, q) })).sort((a, b) => a.foot.d - a.street.w / 2 - b.foot.d + b.street.w / 2)[0];
  return subways.flatMap(({ name, x, z, exits }) => {
    const seat = (q, side) => {
      const near = closest(q);
      if (!near) return null;
      const { street: { w, p }, foot: { d, at, u } } = near,
        s = side ?? ((q[1] - at[1]) * u[0] - (q[0] - at[0]) * u[1] < 0 ? -1 : 1),
        out = [-u[1] * s, u[0] * s],
        edge = w / 2 + STAIRS.kerb,
        // One that is told in the middle of a block comes to the kerb.
        lost = d - w / 2 > STAIRS.most && d <= STAIRS.street,
        off = side || lost ? edge + STAIRS.wide / 2 : Math.max(edge + STAIRS.wide / 2, d),
        far = off - w / 2,
        way = (x - at[0]) * u[0] + (z - at[1]) * u[1] < 0 ? -1 : 1,
        place = (along, across) => [0, 1].map((k) => at[k] + u[k] * way * along + out[k] * across),
        box = (from, to, low, high) => [place(from, low), place(to, low), place(to, high), place(from, high)];
      return {
        name, at: place(0, off), told: lost ? q : null, far, p, u,
        ring: box(0, STAIRS.long, off - STAIRS.wide / 2, off + STAIRS.wide / 2),
        room: box(-STAIRS.door, STAIRS.long + 2, w / 2, off + STAIRS.wide / 2 + 2.2),
        apart: box(-far - 3.5, Math.max(far, STAIRS.long) + 3.5, w / 2, off + far + 3.5),
      };
    };
    if (exits) return exits.map((q) => seat(q)).filter(Boolean);
    const main = closest([x, z]);
    if (!main || main.foot.d > STAIRS.street) return [];
    const { p } = main.street,
      { i, at } = main.foot,
      here = lengthOf(p.slice(0, i)) + Math.hypot(at[0] - p[i - 1][0], at[1] - p[i - 1][1]),
      free = ({ p: own, ring }) => open.every((street) => street.p === own || between(street.p, ring) > street.w / 2 + 0.5) &&
        waters.every(({ p: water, reach }) => between(water, ring) > reach) && !ring.some((q) => inside(sea, q));
    return [-1, 1].flatMap((end) => [-1, 1].flatMap((side) => {
      // Not where another street comes in.
      for (const by of [35, 28, 42, 22, 50, 60]) {
        const s = here + end * by;
        if (s < 0 || s > lengthOf(p)) continue;
        const exit = seat(along(p, s), side);
        if (exit.p === p && free(exit)) return [exit];
      }
      return [];
    }));
  });
}

const STATION = { near: 15, size: 0.4, hall: 0.5, reach: 130, usual: 25 }; // metres from the middle of a station to a place named after it, units that a view of its stairs shows, and the degrees from which places are looked at
/** The name on the hall of a subway station. */
export const called = (name) => (/[역站]$/.test(name) ? name : `${name}역`);
/** The site of the hall of a station of the `subways`: the one with its name, or one close by that has the name of no other. */
export function hallOf(plan, { name, x, z }) {
  const halls = plan.sites.filter(({ known, keep }) => known?.[1] === "metro" && keep.some(([a, b]) => Math.hypot(a - x, b - z) < STATION.reach)),
    others = new Set(plan.subways.filter((o) => o.name !== name).map((o) => called(o.name)));
  return halls.find(({ known }) => called(known[0]) === called(name)) ?? halls.find(({ known }) => !others.has(called(known[0])));
}
/**
 * Where a place of `sites3d` is looked at, as { name, x, z, size, az }. Of a station of the `subways` only
 * the stairs show, and houses hide them from the side, so it is looked at along the street, at one of them.
 */
export function viewsOf(plan) {
  const exits = exitsOf(plan);
  return plan.sites3d.map(([name, x, z, size]) => {
    const station = plan.subways.find((o) => Math.hypot(o.x - x, o.z - z) < (/역/.test(name) ? STATION.near : 2)),
      [exit] = station ? exits.filter((o) => o.name === station.name).sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - z) - Math.hypot(b.at[0] - x, b.at[1] - z)) : [];
    const hall = station && hallOf(plan, station);
    if (hall) {
      // Over its square, from the street.
      const [a, b, c] = hall.buildings[0].p,
        out = [a[0] - c[0] + b[0] - hall.buildings[0].p[3][0], a[1] - c[1] + b[1] - hall.buildings[0].p[3][1]];
      return { name, x: (a[0] + c[0]) / 2, z: (a[1] + c[1]) / 2, size: Math.min(size, STATION.hall), az: Math.round(((Math.atan2(out[0], out[1]) * 180) / Math.PI + 25 + 540) % 360 - 180) };
    }
    if (!exit) return { name, x, z, size };
    const along = (Math.atan2(exit.u[0], exit.u[1]) * 180) / Math.PI,
      off = (az) => Math.abs(((az - STATION.usual + 540) % 360) - 180),
      az = off(along) <= off(along + 180) ? along : along + 180;
    return { name, x: exit.at[0], z: exit.at[1], size: Math.min(size, STATION.size), az: Math.round(((az + 540) % 360) - 180) };
  });
}

/** What a street is worth as the one before a named building, as in planFronts() of engine/known-places.js. */
const WORTH = { primary: 30, trunk: 26, secondary: 28, tertiary: 24, minor: 16, service: 9 };
const FORECOURT = { reach: 50, wide: 26, wall: 9, slim: 6, house: 8 }; // metres. A gap of less than `house` holds no building
/**
 * The ground between the named buildings and their streets, which the rules would build on where a `keep` ends
 * before it: { ring, name } for each that has no wall with open ground up to a street. It leads from the
 * wall that the engine would make its front. Schools look at their yard, and a temple stands where it stands.
 * With `all` those come as well that a plan has left free itself.
 */
export function forecourtsOf({ sites, streams, sea, rail, parking, pitches }, streets, all = false) {
  const open = streets.filter(({ kind, over, inner }) => WORTH[kind] && !over && !inner).map((street) => ({ w: ROAD_METRES[street.kind], ...street })),
    waters = streams.map(streamOf);
  return sites.flatMap((site, n) => {
    const { keep, buildings, known } = site;
    if (!known || !buildings?.length || ["school", "hanok"].includes(known[1])) return [];
    const others = [...sites.filter((_, k) => k !== n).map((other) => other.keep), ...parking, ...pitches.map(([x, z, , wide, deep, turn]) => rectangle(x, z, wide, deep, turn))],
      barred = (q) => others.some((ring) => inside(ring, q)) || inside(sea, q) || waters.some(({ p: water, reach }) => toLine(water, q).d < reach) || (rail.length && toLine(rail, q).d < 6),
      { p } = buildings[0],
      middle = [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length),
      fronts = p.flatMap((a, i) => {
        const b = p[(i + 1) % p.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < (known[1] === "parkingtower" ? FORECOURT.slim : FORECOURT.wall)) return [];
        const from = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
          u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
          side = (from[0] - middle[0]) * u[1] - (from[1] - middle[1]) * u[0] > 0 ? 1 : -1,
          out = [u[1] * side, -u[0] * side],
          place = (s, o) => [0, 1].map((k) => from[k] + u[k] * s + out[k] * o);
        let half = Math.min(l, { hospital: FORECOURT.wide + 12, terminal: FORECOURT.wide + 12 }[known[1]] ?? FORECOURT.wide) / 2, // with a way for ambulances, or bays for coaches
          kept = 0; // metres before the wall that the plan itself leaves free
        for (let o = 1; o <= FORECOURT.reach; o++) {
          const q = place(0, o);
          if (inside(keep, q)) kept = o;
          if (barred(q)) return [];
          // As wide as the ground is free on both sides.
          for (let s = 1; s < half; s++) if (barred(place(s, o)) || barred(place(-s, o))) half = s - 1;
          if (half < FORECOURT.slim / 2) return [];
          const road = open.find(({ p: line, w }) => toLine(line, q).d < w / 2);
          if (road) return [{ out: o, free: kept > o - pavedBeside(road) - FORECOURT.house, worth: WORTH[road.kind] - 0.35 * o + 0.3 * Math.min(l, 50), ring: [place(-half, 0.5), place(half, 0.5), place(half, o), place(-half, o)] }];
        }
        return [];
      });
    if (!fronts.length || (!all && fronts.some(({ free }) => free))) return [];
    return [{ name: known[0], ring: fronts.sort((a, b) => b.worth - a.worth)[0].ring }];
  });
}

/** The way of the street that is closest to a place, in degrees. */
function turnOf(streets, q) {
  const near = streets.filter(({ kind }) => kind !== "path").map(({ p }) => toLine(p, q)).sort((a, b) => a.d - b.d)[0];
  return near?.u ? (Math.atan2(near.u[1], near.u[0]) * 180) / Math.PI : 0;
}

/**
 * All that a complete() plan puts on the ground beside its `streets`, in the order in which it is
 * laid. A thing has a `kind`, a `name`, and an outline `ring` or a line `p` that is `w` wide. `room`
 * is a larger outline that the lanes and houses of the rules leave to it, and `apart` one for the lanes alone.
 */
export function thingsOf(plan, streets) {
  const greens = new Map(greensOf(plan).map(({ n, ring }) => [n, ring])),
    spot = (kind, name, at, wide, room) => ({ kind, name, at, ring: rectangle(...at, wide, wide), room });
  return [
    // Others keep away from the shore. The rest of the outline lies beyond the town.
    ...(plan.sea.length ? [{ kind: "sea", name: "the sea", ring: plan.sea, p: plan.shore, w: 0 }] : []),
    ...plan.streams.map((stream) => ({ ...streamOf(stream), kind: "stream", name: "a stream" })),
    ...pondsOf(plan).map(({ p }) => ({ kind: "pond", name: "a pond", ring: p, room: grown(p, 5) })),
    ...(plan.rail.length ? [{ kind: "railway", name: "the railway", p: curve(plan.rail), w: 5 }] : []),
    ...plan.underpasses.map(({ p, w = 8 }) => ({ kind: "underpass", name: "an underpass", p, w })),
    ...plan.flyovers.map(({ p, w, kind, straight }) => ({ kind: "flyover", name: "a flyover", p: straight ? p : curve(p), w: w ?? ROAD_METRES[kind] })),
    ...plan.holes.map((hole) => ({ kind: "hole", name: "a hole of the golf course", at: hole[0], ring: fairwayOf(hole) })),
    ...plan.ranges.map((ring) => ({ kind: "range", name: "a driving range", ring, room: grown(ring, BAYS) })),
    ...exitsOf(plan).map(({ at, told, ring, room, apart }) => ({ kind: "exit", name: told ? `a subway exit (told at [${told.map(Math.round).join(", ")}], brought to the kerb)` : "a subway exit", at, ring, room, apart })),
    ...plan.sites.map(({ keep, buildings }) => ({ kind: "site", name: "the `keep` of a site", ring: keep, empty: !buildings.length })),
    ...plan.pitches.map(([x, z, sport, wide, deep, turn], n) => ({
      kind: "pitch", sport, name: `a pitch (${sport || "school yard"})`, at: [x, z], ring: rectangle(x, z, wide, deep, turn), room: greens.get(n) ?? rectangle(x, z, wide + 6, deep + 6, turn),
    })),
    ...plan.parking.map((ring) => ({ kind: "parking", name: "a car park", ring })),
    ...plan.playgrounds.map((q) => spot("playground", "a playground", q, PLAY.least, rectangle(...q, PLAY.room, PLAY.room))),
    ...plan.fuel.map((q) => spot("fuel", "a petrol station", q, FUEL.roof, rectangle(...q, FUEL.wide, FUEL.deep, turnOf(streets, q)))),
    ...plan.tall.map(([kind, x, z, wide]) => {
      const across = wide || WIDE[kind];
      return spot("tall", `a ${kind}`, [x, z], across, rectangle(x, z, across + 2, across + 2));
    }),
    ...plan.powerLines.flatMap(({ p, kv }) => p.map((q) => spot("pylon", "a pylon", q, PYLON[kv ?? 154], rectangle(...q, PYLON_ROOM[kv ?? 154], PYLON_ROOM[kv ?? 154])))),
    ...plan.cableCars.flatMap(({ p }) => p.map((q, i) => {
      const end = i === 0 || i === p.length - 1,
        [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]],
        [long, wide] = ROPEWAY[end ? "station" : "pylon"],
        ring = rectangle(...q, long, wide, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI);
      return { kind: "ropeway", name: end ? "a station of a cable car" : "a pylon of a cable car", at: q, ring, room: ring };
    })),
    ...plan.aprons.map((ring) => ({ kind: "apron", name: "an apron", ring })),
    ...plan.rows.map((p) => ({ kind: "row", name: "a row of trees", p, w: 0 })),
  ];
}
/** A street or a lane as such a thing. */
export const streetThing = (road) => ({ kind: "street", name: `a street (${road.kind})`, p: road.p, w: road.w, road });

const CELL = 50; // metres of the squares by which things are found
/** An empty record of such things. */
export function createTaken() {
  const cells = new Map(),
    things = [];
  const cellsOf = ([x0, x1, z0, z1], by, visit) => {
    for (let i = Math.floor((x0 - by) / CELL); i <= Math.floor((x1 + by) / CELL); i++)
      for (let j = Math.floor((z0 - by) / CELL); j <= Math.floor((z1 + by) / CELL); j++) visit(`${i} ${j}`);
  };
  /** The things that may lie within `by` metres of a box, in the order in which they were laid. */
  function near(box, by = 0) {
    const found = new Set();
    cellsOf(box, by, (key) => cells.get(key)?.forEach((n) => found.add(n)));
    return [...found].sort((a, b) => a - b).map((n) => things[n]);
  }
  return {
    near,
    add(...list) {
      for (const thing of list) {
        // The box of a long line would hold half the town, so each piece of it counts on its own.
        const { p = [], ring, room, w = 0 } = thing,
          boxes = [ring, room].filter(Boolean).map(boxOf).concat(p.slice(1).map((q, i) => boxOf([p[i], q])));
        for (const box of boxes) cellsOf(box, w / 2, (key) => cells.set(key, (cells.get(key) ?? new Set()).add(things.length)));
        things.push(thing);
      }
    },
    /** The outlines that no lane may cross. */
    outlines: () => things.filter(({ kind, ring }) => ring && kind !== "sea").map(({ ring, room = ring, apart = room }) => apart),
    /**
     * Tells for places on a `lot` whether a house of the rules may stand there, `front` metres from
     * the pavement of the street that it `faces` and `side` metres from any other.
     */
    forHouse(lot, { faces, front, side = HOUSE.street }) {
      const [x0, x1, z0, z1] = boxOf(lot),
        within = ([a, b, c, d], [x, z], by) => x > a - by && x < b + by && z > c - by && z < d + by;
      const taken = near([x0, x1, z0, z1], 20).map(({ kind, ring, room = ring, p, w = 0, road }) => {
        const from = w / 2 + (road ? pavedBeside(road) + (road === faces ? front : side) : HOUSE[kind]);
        // Of a long line only the pieces near the lot are asked, as this is asked for very often.
        const pieces = (p ?? []).slice(1).map((b, i) => ({ line: [p[i], b], box: boxOf([p[i], b]) })).filter(({ box: [a, b, c, d] }) => a < x1 + from && b > x0 - from && c < z1 + from && d > z0 - from),
          box = room && boxOf(room);
        return (q) => (room && within(box, q, 0.4) && (inside(room, q) || toLine(room, q, true).d < 0.4)) || pieces.some(({ line, box: own }) => within(own, q, from) && toLine(line, q).d < from);
      });
      return (q) => !taken.some((there) => there(q));
    },
  };
}
