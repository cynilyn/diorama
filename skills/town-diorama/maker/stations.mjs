// Room for the small station of engine/small-station.js. A plan tells no more than its name and place. The
// railway is made straight and level there, the side with more room gets the house and the forecourt,
// and nothing else is built on their ground.
import { groundsOf } from "./landmarks.mjs";
import { along, between, curve, gap, grown, inside, lengthOf, meet, rectangle, toLine } from "./geometry.mjs";

/** Metres that the station takes: half of its length, what lies behind its platforms, and how far the forecourt reaches. */
export const ROOM = { half: 69, back: 12, front: 56 };
const FAR = 10, // metres from the line within which a station belongs to it
  STRAIGHT = 76, // metres of straight track to each side
  EASE = { least: 26, most: 130, each: 13 }, // metres around the station in which the ground goes back to its own height, and those for each metre of the difference
  LEVEL = 0.4, // metres by which the ground may differ without being levelled
  WATER = 20, // metres from the sea over which the ground goes back to its own height, or the shore would be lifted
  BENT = 8, // metres that the line may be moved to be straight
  TOUCH = 11, // metres by which something may reach into the ground of a station, whose ends hold no more than platforms
  NEAR = 60, // metres from its forecourt within which a street has to come
  STUB = 12; // metres of a street that are still worth keeping

/** The ground of a station at `at` whose line runs in the direction `u`, with the house to the right of it, or to the left. */
const groundOf = ([x, z], [a, b], right) => {
  const side = right ? 1 : -1,
    deep = ROOM.front + ROOM.back,
    off = (side * (ROOM.front - ROOM.back)) / 2;
  return rectangle(x - b * off, z + a * off, 2 * ROOM.half, deep, (Math.atan2(b, a) * 180) / Math.PI);
};
const overlap = (p, q) => p.some((a) => inside(q, a)) || q.some((a) => inside(p, a)) ||
  p.some((a, i) => q.some((c, k) => meet(a, p[(i + 1) % p.length], c, q[(k + 1) % q.length])));

/** Metres by which the ground of an outline with four corners is higher or lower than at a place. */
const offBy = (height, at, [a, b, , c]) => Math.max(...Array.from({ length: 9 }, (_, i) => [0, 0.5, 1].map((v) => Math.abs(height(a.map((n, k) => n + ((b[k] - n) * i) / 8 + (c[k] - n) * v)) - height(at)))).flat());

/** The parts of a line that lie outside of an outline. */
function outsideOf(p, ring) {
  const l = lengthOf(p),
    n = Math.max(1, Math.ceil(l / 1)),
    parts = [];
  let from = null;
  for (let i = 0; i <= n + 1; i++) {
    const out = i <= n && !inside(ring, along(p, (l * i) / n));
    if (out && from === null) from = i;
    if (!out && from !== null) {
      parts.push([(l * from) / n, (l * (i - 1)) / n]);
      from = null;
    }
  }
  return parts.filter(([a, b]) => b - a > STUB).map(([a, b]) => {
    let at = 0;
    const between = p.filter((q, i) => {
      at += i ? gap(p[i - 1], q) : 0;
      return at > a + 0.01 && at < b - 0.01;
    });
    return [along(p, a), ...between, along(p, b)];
  });
}

/** Whether one of some streets comes close to the ground of a station on the side of its house. One behind the railway is no help. */
function reaches(lines, ring, { at: [x, z], way: [u, v] }) {
  const side = ([px, pz]) => (px - x) * v - (pz - z) * u,
    house = Math.sign(side(middle(ring)));
  return lines.some((p) => {
    const l = lengthOf(p);
    return Array.from({ length: Math.ceil(l / 4) + 1 }, (_, i) => along(p, Math.min(l, i * 4))).some((q) => side(q) * house > 4 && (inside(ring, q) || toLine(ring, q, true).d < NEAR));
  });
}

/** The plan with a straight and level line, and with free ground, at each station that is not its `own`. */
export function withStations(plan) {
  let { rail, streets, sites, height } = plan;
  const taken = []; // by the stations before
  const stations = plan.stations.map((station) => {
    const { x, z, own } = station;
    if (!rail.length || station.ground) return station;
    let line = curve(rail);
    if (toLine(line, [x, z]).d > FAR) return station;
    const measure = () => {
      let s = 0;
      for (let t = 0, d = Infinity; t <= lengthOf(line); t += 0.5) {
        const e = gap(along(line, t), [x, z]);
        if (e < d) [s, d] = [t, e];
      }
      return s;
    };
    // Its platforms need track on both sides, also at the end of a line.
    const s = lengthOf(line) < 2 * ROOM.half ? lengthOf(line) / 2 : Math.max(ROOM.half, Math.min(lengthOf(line) - ROOM.half, measure())),
      near = along(line, s),
      [a, b] = [along(line, Math.max(0, s - STRAIGHT)), along(line, Math.min(lengthOf(line), s + STRAIGHT))],
      l = gap(a, b),
      u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    if (own) return { ...station, turn: Math.atan2(-u[1], u[0]) };
    const t = (near[0] - a[0]) * u[0] + (near[1] - a[1]) * u[1],
      at = [a[0] + u[0] * t, a[1] + u[1] * t],
      bent = Math.max(...Array.from({ length: 39 }, (_, i) => toLine([a, b], along(line, Math.max(0, Math.min(lengthOf(line), s - STRAIGHT + i * 4)))).d));
    if (bent > 0.3) {
      // Points close together on the straight part, or the curve would swing out between them.
      const before = line.filter((q) => (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1] < -12),
        after = line.filter((q) => (q[0] - b[0]) * u[0] + (q[1] - b[1]) * u[1] > 12);
      rail = [...before, ...Array.from({ length: 11 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10]), ...after];
      line = curve(rail);
    }
    const lines = streets.map((street) => (street.straight ? street.p : curve(street.p))),
      things = [...sites.filter(({ buildings }) => buildings.length).map(({ keep }) => keep), ...plan.parking, ...plan.ranges, ...plan.pitches.map(([px, pz, , wide, deep, turn]) => rectangle(px, pz, wide, deep, turn)),
        ...plan.playgrounds.map((q) => rectangle(...q, 12, 12)), ...plan.fuel.map((q) => rectangle(...q, 24, 24)), ...(plan.sea.length ? [plan.sea] : []), ...groundsOf(plan.landmarks), ...taken],
      others = [...plan.streams, ...plan.underpasses, ...plan.flyovers].map(({ p }) => p),
      free = sites.filter(({ buildings, keep }) => !buildings.length && !taken.includes(keep)).map(({ keep }) => keep);
    // Ground that the plan keeps free on one side tells where the house belongs.
    const cost = (ring) => {
      const crossed = lines.reduce((sum, p) => {
          const parts = outsideOf(p, ring);
          return sum + (between(p, ring) > 0 ? 0 : parts.length > 1 ? 400 : lengthOf(p) - parts.reduce((m, q) => m + lengthOf(q), 0));
        }, 0),
        beyond = ring.filter((q) => q.some((n) => Math.abs(n) > plan.size / 2)).length;
      // On a level piece of ground, and away from the sea, or a cliff would be left there.
      const shore = plan.sea.length && between([...plan.sea, plan.sea[0]], ring) < EASE.least ? 200 : 0;
      return crossed + shore + (reaches(lines, ring, { at, way: u }) ? 0 : 150 + Math.min(plan.size, ...lines.map((p) => between(p, ring))) / 10) + 10 * offBy(height, at, ring) + 400 * (things.filter((o) => overlap(o, grown(ring, -TOUCH))).length + others.filter((p) => between(p, ring) <= 0).length + beyond) -
        300 * Number(free.some((keep) => inside(keep, middle(ring)))) - 5 * Number(plan.zoneAt(middle(ring)) === "station");
    };
    const right = groundOf(at, u, true),
      left = groundOf(at, u, false),
      ring = cost(right) <= cost(left) + 0.5 ? right : left,
      turn = Math.atan2(-u[1], u[0]) + (ring === right ? 0 : Math.PI);
    // A street ends before the ground of the station, as people go on from there on foot.
    streets = streets.flatMap((street, i) => {
      if (between(lines[i], ring) > 0) return [street];
      const parts = outsideOf(lines[i], ring);
      return parts.length > 1 ? [street] : parts.map((p) => ({ ...street, p, straight: true })); // one that goes through is told as a fault
    });
    if (!free.some((keep) => ring.every((q) => inside(keep, q) || toLine(keep, q, true).d < 0.5))) sites = [...sites, { keep: ring, buildings: [] }];
    taken.push(ring);
    const before = height,
      level = before(at);
    if (offBy(before, at, ring) > LEVEL) {
      const ease = Math.max(EASE.least, Math.min(EASE.most, EASE.each * offBy(before, at, grown(ring, EASE.least))));
      height = (q) => {
        const d = inside(ring, q) ? 0 : toLine(ring, q, true).d,
          f = d / ease;
        if (f >= 1) return before(q);
        const smooth = (m) => m * m * (3 - 2 * m),
          shore = d && plan.sea.length ? (inside(plan.sea, q) ? 0 : smooth(Math.min(1, toLine(plan.sea, q, true).d / WATER))) : 1;
        return before(q) + (level - before(q)) * (1 - smooth(f)) * shore;
      };
    }
    return { name: station.name, x: at[0], z: at[1], turn, ground: ring, bent };
  });
  return { ...plan, rail, streets, sites, height, stations };
}
const middle = (ring) => [0, 1].map((k) => ring.reduce((sum, q) => sum + q[k], 0) / ring.length);

/** Whether a line runs through an outline, and not only along its edge or up to it. */
const entersFar = (p, ring) => Array.from({ length: Math.ceil(lengthOf(p) / 2) }, (_, i) => along(p, i * 2)).some((q) => inside(ring, q) && toLine(ring, q, true).d > 1.5);
/** What is in the way of the stations of a complete() plan. */
export function stationFaults(plan, at) {
  const long = plan.rail.length ? lengthOf(curve(plan.rail)) : 0;
  return plan.stations.flatMap(({ name, x, z, turn, ground: whole, bent }, n) => {
    if (!whole) return [];
    if (long < 2 * ROOM.half) return [`The railway is ${Math.round(long)} m long, but the platforms of the station ${name} alone take ${2 * ROOM.half} m.`];
    if (bent > BENT) return [`The railway bends by ${Math.round(bent)} m at the station ${name} at ${at([x, z])}, where it has to be straight for ${2 * STRAIGHT} m. Draw it straight there, or move the station to where it is.`];
    const ground = grown(whole, -TOUCH),
      way = [Math.cos(turn), -Math.sin(turn)];
    const inWay = [
      ...plan.streets.filter((street) => entersFar(street.straight ? street.p : curve(street.p), ground))
        .map(({ name: told, kind }) => `the ${kind} street${told ? ` "${told}"` : ""}`),
      ...plan.stations.slice(0, n).filter((o) => o.ground && overlap(o.ground, ground)).map((o) => `the station ${o.name}`),
      ...plan.sites.filter(({ keep, buildings }) => buildings.length && overlap(keep, ground)).map(({ known, keep }) => (known ? `the site of ${known[0]}` : `the site at ${at(middle(keep))}`)),
      ...plan.pitches.filter(([px, pz, , wide, deep, turn]) => overlap(rectangle(px, pz, wide, deep, turn), ground)).map(([px, pz]) => `the pitch at ${at([px, pz])}`),
      ...plan.parking.filter((ring) => overlap(ring, ground)).map((ring) => `the car park at ${at(middle(ring))}`),
      ...[...plan.streams, ...plan.underpasses, ...plan.flyovers].filter(({ p }) => between(p, ground) <= 0).map(({ kind, p }) => `the ${kind} from ${at(p[0])}`),
      ...(ground.some((q) => q.some((n) => Math.abs(n) > plan.size / 2 + 1)) ? ["the edge of the town"] : []),
    ];
    const reached = reaches(plan.streets.map((street) => (street.straight ? street.p : curve(street.p))), whole, { at: [x, z], way });
    if (!inWay.length && !reached) return [`The house of the station ${name} at ${at([x, z])} stands around ${at(middle(whole))}, where it has room, but no street comes within ${NEAR} m of its forecourt on that side of the railway. Lead one there, or keep ${ROOM.front} m beside the railway free of streets and sites on the side of the town.`];
    return inWay.length ? [`The station ${name} at ${at([x, z])} has no room, neither on this side of the railway nor on the other: ${inWay.join(", ")} ${inWay.length > 1 ? "are" : "is"} in the way. Its house and its forecourt take ${2 * ROOM.half} m along the line and ${ROOM.front} m to one side of it. Move the station along the line or what is in its way.`] : [];
  });
}
