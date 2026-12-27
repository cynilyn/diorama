// What belongs to a place although nobody thinks of telling it. A subway station is four stairs beside a
// street, which nobody finds from above, so a hall with a small square stands beside it. And whoever plays at
// a driving range comes by car, so it has a car park at a street. A power line that leads out of the town ends
// at its edge, and there it hangs on a last pylon instead of in the air.
import { pavementOf, ROAD_METRES } from "../engine/road-metres.js";
import { along, between, curve, gap, inside, lengthOf, meet, middleOf, rectangle, toLine, withinSquare } from "./geometry.mjs";
import { lightsOf } from "./stops.mjs";
import { called, hallOf, PYLON_ROOM, thingsOf } from "./taken.mjs";
import { carParkWays } from "./ways-in.mjs";

const HALL = { sizes: [[26, 14, 8], [18, 11, 6], [14, 10, 4]], beside: 2, high: 6, reach: 96, step: 6, rise: 1.6, less: 24, away: 36 }; // metres: along and away from the street and before it, to the next, up, and along the street from the station. Then how much further off it may lie to be of the next larger size, and to show its front
const SEEN = [0.42, 0.91]; // where a town is looked at from at first, so that a hall with its back there shows neither its doors nor its name
const PARK = { sizes: [[34, 17], [24, 17]], off: 12.5, near: 30, step: 6, street: 22, rise: 2.5, lane: { most: 90, w: 5.5, steep: 0.14 } }; // `lane` leads to one that lies further off
const LAST = { in: 2, step: 4, aside: [0, -8, 8, -16, 16, -24, 24], span: [60, 450], most: 0.6, rise: 9, near: 20 }; // metres of the last pylon of a power line: from its ground to the edge, between two places to try along the line and beside it, to the next pylon, what share of the way there it may move in, how much its feet differ in height, and how close to the edge a pylon is the last one itself
const FIELDS = new Set(["wood", "farmland", "park"]); // areas that a pylon may stand in
const BUILT = new Set(["old", "village", "hamlet", "centre", "villa", "hill", "waterfront", "station", "yard"]); // zones that have room for a hall between their houses
const NONE = new Set(["wood", "estate", "school"]); // and those without room for a car park of others

const overlap = (p, q) => p.some((a) => inside(q, a)) || q.some((a) => inside(p, a)) || p.some((a, i) => q.some((c, k) => meet(a, p[(i + 1) % p.length], c, q[(k + 1) % q.length])));
const drawn = ({ straight, p }) => (straight ? p : curve(p));
const streetsOf = (plan) => plan.streets.map((street) => ({ ...street, p: drawn(street), w: street.w ?? ROAD_METRES[street.kind], room: (street.w ?? ROAD_METRES[street.kind]) / 2 + pavementOf(street) }));

/** Tells for outlines whether nothing else of a plan lies there and the ground is level but for `rise` metres. */
function freeIn(plan, streets, soft = new Set()) {
  const things = thingsOf(plan, streets),
    areas = plan.areas.filter(({ kind }) => !["grass", "residential", "commercial"].includes(kind) && !soft.has(kind)).map(({ ring }) => ring),
    half = plan.size / 2 - 3;
  return (ring, rise) => {
    if (!ring.every((q) => q.every((n) => Math.abs(n) < half))) return false;
    const line = [...ring, ring[0]],
      levels = [...ring, middleOf(ring)].map(plan.height);
    return Math.max(...levels) - Math.min(...levels) <= rise &&
      streets.every(({ p, room }) => between(p, ring) >= room + 0.2) &&
      things.every(({ kind, ring: own, room = own, p, w = 0, reach = w / 2 }) => (p ? between(p, ring) > reach + 2 : true) && (!room || (kind === "sea" ? !ring.some((q) => inside(own, q)) : !overlap(room, ring)))) &&
      areas.every((own) => !overlap(own, ring)) && plan.fences.every((p) => !p.some((q, i) => i && line.some((r, k) => k && meet(p[i - 1], q, line[k - 1], r))));
  };
}

/** The plan with a hall for each station of its `subways` that has none, if there is room at one of its streets. An old European town only gets the stairs, as the hall is a Korean building. */
export function withHalls(plan) {
  if (!plan.subways.length || plan.theme === "european") return plan;
  const streets = streetsOf(plan),
    sites = [...plan.sites];
  for (const station of plan.subways) {
    const { name, x, z } = station;
    if (hallOf({ ...plan, sites }, station)) continue;
    const free = freeIn({ ...plan, sites }, streets),
      ways = streets.filter(({ kind, p }) => kind !== "service" && toLine(p, [x, z]).d < 45);
    let best = null;
    for (const [n, [wide, deep, before]] of HALL.sizes.entries()) {
      for (const { p, room, kind } of ways) {
        const near = toLine(p, [x, z]),
          here = lengthOf(p.slice(0, near.i)) + gap(p[near.i - 1], near.at);
        for (let off = -HALL.reach; off <= HALL.reach; off += HALL.step) {
          const s = here + off;
          if (s < 12 || s > lengthOf(p) - 12) continue;
          const at = along(p, s),
            { u } = toLine(p, along(p, s + 0.1)),
            far = Math.abs(off) + near.d + (kind === "minor" ? 25 : 0) + n * HALL.less;
          for (const side of [-1, 1]) {
            const front = side * (u[1] * SEEN[0] - u[0] * SEEN[1]), // 1 if it looks there
              worth = far + (HALL.away * (1 - front)) / 2;
            if (best && best.worth <= worth) continue;
            const place = (a, b) => [0, 1].map((k) => at[k] + u[k] * a + [-u[1], u[0]][k] * side * b),
              box = (a, from, to) => [place(-a, from), place(a, from), place(a, to), place(-a, to)],
              keep = box(wide / 2 + HALL.beside, room + 0.4, room + before + deep + 1);
            if (!BUILT.has(plan.zoneAt(middleOf(keep))) || !free(keep, HALL.rise)) continue;
            best = { worth, site: { known: [called(name), "metro"], keep, buildings: [{ p: box(wide / 2, room + before, room + before + deep), h: HALL.high, type: 2 }] } };
          }
        }
      }
    }
    if (best) sites.push(best.site);
  }
  return sites.length > plan.sites.length ? { ...plan, sites } : plan;
}

/**
 * The plan with its `powerLines` as far as they lie in the town. Where one leads out of it a last pylon stands at the
 * edge. If the pylon before is too close to it that one moves there, and if there is no room the line ends at it.
 */
export function withLastPylons(plan) {
  const half = plan.size / 2,
    beyond = (q) => q.some((n) => Math.abs(n) > half);
  if (!plan.powerLines.some(({ p }) => p.some(beyond))) return plan;
  const streets = streetsOf(plan),
    powerLines = [];
  for (const [n, line] of plan.powerLines.entries()) {
    if (!line.p.some(beyond)) {
      powerLines.push(line);
      continue;
    }
    const before = powerLines.length,
      room = PYLON_ROOM[line.kv ?? 154],
      parts = withinSquare(line.p, half),
      others = [...powerLines, ...plan.powerLines.slice(n + 1), { ...line, p: line.p.filter((q) => !beyond(q)) }],
      free = freeIn({ ...plan, powerLines: others.filter(({ p }) => p.length) }, streets, FIELDS),
      own = (q) => line.p.some((o) => gap(o, q) < 0.01);
    /** The pylon for the end `q` of a part towards `next`, as close to the edge as there is room, or null. `far` is the one that it is linked to. */
    const last = (q, next, far = next) => {
      const l = gap(q, next),
        u = [0, 1].map((k) => (next[k] - q[k]) / l);
      for (let s = LAST.in; s <= Math.max(LAST.in, l * LAST.most); s += LAST.step)
        for (const t of LAST.aside) {
          const at = [0, 1].map((k) => {
            const m = q[k] + u[k] * s + [-u[1], u[0]][k] * t, most = half - 3 - room / 2 - 0.1;
            return Math.round(Math.max(-most, Math.min(most, m)) * 10) / 10;
          });
          if (gap(at, far) < LAST.span[0] || gap(at, far) > LAST.span[1] || !free(rectangle(...at, room, room), LAST.rise)) continue;
          return at;
        }
      return null;
    };
    /** A part whose first place gets its pylon. */
    const ended = ([q, ...p]) => {
      if (own(q)) return [q, ...p];
      const at = last(q, p[0]);
      if (at) return [at, ...p];
      const moved = p.length > 1 && gap(q, p[0]) > LAST.near && gap(q, p[0]) < LAST.span[0] + LAST.near && last(q, p[0], p[1]);
      return moved ? [moved, ...p.slice(1)] : p;
    };
    for (const part of parts) {
      const p = ended(part);
      if (p.length < 2) continue;
      const q = ended(p.reverse()).reverse();
      if (q.length > 1) powerLines.push({ ...line, p: q });
    }
    if (powerLines.length === before) throw new Error(`The power line from [${line.p[0].map(Math.round).join(", ")}] has no two pylons in the town, which reaches ${half} m from its middle to each side, so that no wire can hang there. Lead it across a corner or along a side of the town, with a pylon ${LAST.span[0] + LAST.near} m or more within the edge.`);
  }
  return { ...plan, powerLines };
}

/** The plan with a car park for each of its `ranges` that has none beside it. */
export function withRangeParks(plan) {
  if (!plan.ranges.length) return plan;
  const streets = streetsOf(plan),
    parking = [...plan.parking],
    lanes = [];
  for (const range of plan.ranges) {
    if (parking.some((ring) => between([...ring, ring[0]], range) < PARK.near)) continue;
    const now = { ...plan, parking },
      free = freeIn(now, streets),
      found = [];
    for (const [n, [long, deep]] of PARK.sizes.entries())
      range.forEach((a, i) => {
        const b = range[(i + 1) % range.length],
          l = gap(a, b),
          u = [0, 1].map((k) => (b[k] - a[k]) / l),
          middle = middleOf(range),
          out = (middle[0] - a[0]) * -u[1] + (middle[1] - a[1]) * u[0] > 0 ? -1 : 1; // away from the range
        for (let s = long / 2 - 6; s <= l - long / 2 + 6; s += PARK.step) {
          const place = (e, o) => [0, 1].map((k) => a[k] + u[k] * (s + e) + [-u[1], u[0]][k] * out * o),
            ring = [place(-long / 2, PARK.off), place(long / 2, PARK.off), place(long / 2, PARK.off + deep), place(-long / 2, PARK.off + deep)],
            far = Math.min(...streets.filter(({ kind }) => kind !== "service").map(({ p, room }) => between(p, ring) - room));
          if (far > PARK.lane.most || NONE.has(plan.zoneAt(middleOf(ring)))) continue;
          found.push({ ring, worth: far + 30 * n - 0.1 * Math.min(0, l - long) + (l > 1.3 * Math.min(...range.map((q, k) => gap(q, range[(k + 1) % range.length]))) ? 4 : 0) });
        }
      });
    const { signals } = lightsOf(plan);
    for (const { ring } of found.sort((a, b) => a.worth - b.worth)) {
      if (!free(ring, PARK.rise)) continue;
      const own = { ...now, parking: [ring] },
        [{ drives }] = carParkWays(own, { streets, things: thingsOf(own, streets), stops: plan.stops, signals }),
        // Told as a street, so that the lanes which the rules lead between the houses later keep clear of it.
        lane = drives ? { kind: "service", w: PARK.lane.w, p: drives[0].p, straight: true } : laneTo(plan, ring, streets, free);
      if (!lane) continue;
      lanes.push(lane);
      parking.push(ring);
      break;
    }
  }
  return parking.length > plan.parking.length ? { ...plan, parking, streets: [...plan.streets, ...lanes] } : plan;
}

/** A lane from the closest street straight into a car park, or null if something is in its way. */
function laneTo(plan, ring, streets, free) {
  const { most, w, steep } = PARK.lane,
    middle = middleOf(ring),
    near = streets.filter(({ kind }) => kind !== "service").map((street) => ({ ...street, ...toLine(street.p, middle) })).sort((a, b) => a.d - b.d)[0];
  if (!near || near.d > most) return null;
  const u = [0, 1].map((k) => (middle[k] - near.at[k]) / near.d),
    at = (s, t = 0) => [0, 1].map((k) => near.at[k] + u[k] * s + [-u[1], u[0]][k] * t);
  let edge = 0;
  while (!inside(ring, at(edge)) && edge < near.d) edge += 0.5;
  const from = near.room + 1;
  if (edge - from > 2) for (let s = from; s < edge - 0.5; s += 12) {
    const to = Math.min(edge - 0.5, s + 12);
    if (!free([at(s, -w / 2), at(to, -w / 2), at(to, w / 2), at(s, w / 2)], 12 * steep + 0.4)) return null;
  }
  return { kind: "service", w, p: [near.at, at(edge + 6)], straight: true };
}
