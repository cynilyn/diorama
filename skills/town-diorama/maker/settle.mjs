// Puts right what a plan tells only roughly. Whoever writes one thinks in level rectangles, while the
// streets beside them run at a slant: halls, offices and courts are turned until they stand along
// their street. A court between houses also gets a green of its own, as bare paving around it looks forgotten.
import { pavementOf, ROAD_METRES } from "../engine/road-metres.js";
import { along, between, curve, gap, grown, inside, lengthOf, meet, middleOf, rectangle, toLine } from "./geometry.mjs";
import { groundsOf } from "./landmarks.mjs";
import { JOIN } from "./streets.mjs";
import { thingsOf } from "./taken.mjs";
import { POND, pondsOf, streamOf } from "./water.mjs";

const TURN = { least: 1.5, most: 25, reach: 45 }; // degrees that something is turned by, and metres to the street that it follows
/** Metres of green on each side of a court: what it has anywhere, and how far it goes on to reach a pavement. */
const GREEN = { usual: 5, street: 13, least: 1.5 };
const LEAD = 30, // metres that a street is led on
  FURTHER = 80, // and a main one, as those lead somewhere
  OUTSIDE = new Set(["farm", "wood", "meadow"]), // where a main one goes on as far as the town does, since none ends in a field
  MAIN = new Set(["primary", "secondary", "tertiary"]),
  CLIMB = 0.2; // how steep it may become there
const OWN = new Set(["school", "estate", "golf"]); // zones that have a green around their courts already
const FACES = new Set(["hanok"]); // stands as its yard has it, and not as the street does

const overlap = (p, q) =>
  p.some((a) => inside(q, a)) || q.some((a) => inside(p, a)) ||
  p.some((a, i) => q.some((c, k) => meet(a, p[(i + 1) % p.length], c, q[(k + 1) % q.length])));
const drawn = ({ straight, p }) => (straight ? p : curve(p));
const turned = (ring, [x, z], degrees) => {
  const a = (degrees * Math.PI) / 180,
    [c, s] = [Math.cos(a), Math.sin(a)];
  return ring.map(([u, v]) => [x + (u - x) * c - (v - z) * s, z + (u - x) * s + (v - z) * c]);
};
/** Which way the longest side of an outline runs, in degrees. */
const wayOf = (ring) => {
  const sides = ring.map((a, i) => [a, ring[(i + 1) % ring.length]]),
    [a, b] = sides.sort((m, n) => gap(...n) - gap(...m))[0];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
};
const slantOf = ({ p }, { p: q }) => Math.abs(((((wayOf(p) - wayOf(q) + 45) % 90) + 90) % 90) - 45);
const middleOfSide = (a, b) => a.map((n, k) => (n + b[k]) / 2);
const courtOf = ([x, z, , wide, deep, turn], more = 0) => rectangle(x, z, wide + more, deep + more, turn);

/** All that something may not be turned onto, as `lines` with the `room` that they take to each side, and as `rings`. */
export function barriersOf(plan) {
  const lines = [
      ...plan.streets.map((street) => ({ p: drawn(street), room: (street.w ?? ROAD_METRES[street.kind]) / 2 + pavementOf(street) })),
      ...plan.streams.map(streamOf).map(({ p, reach }) => ({ p, room: reach })),
      ...(plan.rail.length ? [{ p: curve(plan.rail), room: 5 }] : []),
      ...plan.flyovers.map((over) => ({ p: drawn(over), room: (over.w ?? ROAD_METRES[over.kind]) / 2 + 2 })),
      ...plan.underpasses.map(({ p, w = 8 }) => ({ p, room: w / 2 + 2 })),
    ],
    rings = [
      ...plan.sites.map(({ keep }) => keep), ...plan.pitches.map((pitch) => courtOf(pitch, 2)), ...plan.parking, ...plan.ranges, ...plan.aprons, ...(plan.sea.length ? [plan.sea] : []), ...pondsOf(plan).map(({ p }) => grown(p, POND.bank)),
      ...plan.playgrounds.map((q) => rectangle(...q, 12, 12)), ...plan.fuel.map((q) => rectangle(...q, 24, 24)), ...plan.tall.map(([, x, z]) => rectangle(x, z, 8, 8)),
    ];
  return { lines, rings };
}

const OPEN = new Set(["wood", "grass", "farmland"]), // areas that streets go through
  FAIR = new Set(["hole", "pylon", "ropeway"]); // things that barriersOf() leaves out, as halls are not turned onto them
/**
 * The plan with streets that end a little before the next one, or before the edge of the town, led on to it.
 * One that ends further off is a blind street, as there are many, and `open` tells that the plan did not say so.
 */
export function ledOn(plan) {
  const half = plan.size / 2,
    lines = plan.streets.map(drawn),
    { lines: barriers, rings } = barriersOf(plan),
    walls = barriers.slice(plan.streets.length), // all but the streets
    closed = [...rings, ...plan.areas.filter(({ kind }) => !OPEN.has(kind)).map(({ ring }) => ring), ...plan.stations.flatMap(({ ground }) => (ground ? [ground] : [])), ...groundsOf(plan.landmarks)],
    fair = thingsOf(plan, plan.streets).filter(({ kind }) => FAIR.has(kind)).map(({ ring }) => ring);
  const streets = plan.streets.map((street, n) => {
    const p = lines[n],
      side = (street.w ?? ROAD_METRES[street.kind]) / 2 + pavementOf(street);
    if (street.blind || gap(p[0], p.at(-1)) < JOIN) return street; // a ring has no ends
    let [first, last] = [null, null],
      blind = false;
    for (const end of [0, 1]) {
      const q = end ? p.at(-1) : p[0],
        before = along(end ? p : [...p].reverse(), Math.max(0, lengthOf(p) - 8)),
        l = gap(before, q);
      const meets = (o, room) => lines.some((line, k) => k !== n && toLine(line, o).d < room) || o.some((m) => Math.abs(m) >= half - room),
        ends = walls.some(({ p: line, room }) => toLine(line, q).d < room + JOIN) || plan.fences.some((line) => toLine(line, q).d < JOIN) || closed.some((ring) => toLine(ring, q, true).d < JOIN);
      if (l < 1 || ends || meets(q, JOIN)) continue;
      let to = null;
      let reach = MAIN.has(street.kind) ? FURTHER : LEAD;
      for (let s = 1; s <= reach && !to; s++) {
        const o = q.map((m, k) => m + ((m - before[k]) / l) * s);
        if (s % 4 === 0 && Math.abs(plan.height(o) - plan.height(o.map((m, k) => m - ((q[k] - before[k]) / l) * 4))) > 4 * CLIMB) break;
        if (plan.fences.some((line) => toLine(line, o).d < 1) || closed.some((ring) => inside(ring, o)) || fair.some((ring) => inside(ring, o) || toLine(ring, o, true).d < side) || walls.some(({ p: line, room }) => toLine(line, o).d < room)) break;
        if (meets(o, 1)) to = o;
        else if (reach > LEAD && OUTSIDE.has(plan.zoneAt(o))) reach = s + FURTHER;
      }
      if (!to) blind = true;
      else if (end) last = to;
      else first = to;
    }
    if (!first && !last) return blind ? { ...street, blind, open: true } : street;
    lines[n] = [...(first ? [first] : []), ...p, ...(last ? [last] : [])]; // so that the next ones meet it there
    return { ...street, p: [...(first ? [first] : []), ...p, ...(last ? [last] : [])], straight: true, ...(blind && { blind, open: true }) };
  });
  return { ...plan, streets };
}

/** The plan with its buildings and courts along the streets beside them, where there is room to turn them. */
export function alongStreets(plan) {
  const { lines, rings } = barriersOf(plan),
    keeps = new Set(plan.sites.map(({ keep }) => keep)),
    vines = plan.landmarks.flatMap(({ kind, ring }) => (kind === "vineyard" ? [ring] : [])), // their lines lie around what stands there already
    laid = rings.filter((ring) => !keeps.has(ring)), // courts, car parks and the like
    streets = plan.streets.map((street) => ({ p: drawn(street), half: (street.w ?? ROAD_METRES[street.kind]) / 2 }));
  /** Degrees by which something with its longest side along `way` is off the closest street, or 0. */
  const offBy = (middle, way) => {
    const near = streets.map(({ p, half }) => ({ ...toLine(p, middle), half })).sort((a, b) => a.d - a.half - b.d + b.half)[0];
    if (!near?.u || near.d - near.half > TURN.reach) return 0;
    const street = (Math.atan2(near.u[1], near.u[0]) * 180) / Math.PI,
      off = ((((street - way + 45) % 90) + 90) % 90) - 45;
    return Math.abs(off) < TURN.least || Math.abs(off) > TURN.most ? 0 : off;
  };
  /** Whether an outline has room where it is turned to, or at least no less than before. */
  const fits = (ring, before) => ring.every((q) => q.every((n, k) => Math.abs(n) <= Math.max(plan.size / 2, ...before.map((o) => Math.abs(o[k]))))) &&
    lines.every(({ p, room }) => between(p, ring) >= Math.min(room, between(p, before)) - 0.01) &&
    !rings.some((other) => overlap(ring, other) && !overlap(before, other)) && !vines.some((other) => overlap(ring, other));
  const holds = (keep) => laid.some((ring) => inside(keep, middleOf(ring)));
  const sites = plan.sites.map((site) => {
    const { keep, buildings, known } = site;
    // What lies around a building within its site would no longer fit to it, and buildings that stand askew to each other were meant so.
    if (!buildings.length || FACES.has(known?.[1]) || holds(keep) || buildings.some((b) => slantOf(b, buildings[0]) > TURN.least) || plan.zoneAt(middleOf(keep)) === "farm") return site;
    const middle = middleOf(keep),
      off = offBy(middleOf(buildings[0].p), wayOf(buildings[0].p));
    if (!off) return site;
    const all = buildings.map((b) => ({ ...b, p: turned(b.p, middle, off) })),
      whole = turned(keep, middle, off);
    if (fits(whole, keep)) return { ...site, keep: whole, buildings: all };
    return all.every(({ p }) => p.every((q) => inside(keep, q))) && !vines.some((other) => overlap(keep, other)) ? { ...site, buildings: all } : site;
  });
  const pitches = plan.pitches.map((pitch) => {
    const [x, z, sport, wide, deep, turn] = pitch;
    if (!sport || OWN.has(plan.zoneAt([x, z])) || plan.sites.some(({ keep }) => inside(keep, [x, z]))) return pitch;
    const off = offBy([x, z], turn);
    return off && fits(courtOf([x, z, sport, wide, deep, turn + off]), courtOf(pitch)) ? [x, z, sport, wide, deep, turn + off] : pitch;
  });
  return { ...plan, sites, pitches };
}

/** The greens around the courts of a complete() plan that lie in no zone with greens of its own, as { n, ring } with the number of the pitch. */
export function greensOf(plan) {
  const { lines, rings } = barriersOf(plan),
    half = plan.size / 2 - 1,
    greens = [];
  plan.pitches.forEach((pitch, n) => {
    const [x, z, sport, wide, deep, turn] = pitch;
    if (!sport || OWN.has(plan.zoneAt([x, z])) || plan.areas.some(({ ring }) => inside(ring, [x, z]))) return;
    const own = courtOf(pitch),
      // On the ground of a hall it goes up to its walls.
      halls = plan.sites.filter(({ keep }) => inside(keep, [x, z])).flatMap(({ buildings }) => buildings.map(({ p }) => p)),
      others = [...rings.filter((ring) => !inside(ring, [x, z])), ...halls, ...greens.map(({ ring }) => ring)],
      a = (turn * Math.PI) / 180,
      at = (s, t) => [x + s * Math.cos(a) - t * Math.sin(a), z + s * Math.sin(a) + t * Math.cos(a)],
      reach = [0, 0, 0, 0], // to the west, the east, the north and the south of a court that is not turned
      ringOf = ([w, e, no, so]) => [at(-wide / 2 - w, -deep / 2 - no), at(wide / 2 + e, -deep / 2 - no), at(wide / 2 + e, deep / 2 + so), at(-wide / 2 - w, deep / 2 + so)],
      free = (ring) => ring.every((q) => q.every((m) => Math.abs(m) < half)) && lines.every(({ p, room }) => between(p, ring) >= room) && !others.some((other) => overlap(ring, other));
    if (!free(own)) return;
    for (const side of [0, 1, 2, 3]) {
      let to = 0,
        met = false;
      for (let m = 0.5; m <= GREEN.street; m += 0.5) {
        const ring = ringOf(reach.map((r, k) => (k === side ? m : r)));
        if (!free(ring)) {
          met = lines.some(({ p, room }, k) => k < plan.streets.length && between(p, ring) < room);
          break;
        }
        to = m;
      }
      reach[side] = met ? to : Math.min(to, GREEN.usual);
    }
    if (Math.max(...reach) < GREEN.least) return;
    // With a fifth point, as the engine takes a park with four for a pocket park, and sets a shelter and a lamp there.
    const [from, to, ...rest] = ringOf(reach);
    greens.push({ n, ring: [from, middleOfSide(from, to), to, ...rest] });
  });
  return greens;
}
