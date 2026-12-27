// How cars get into the car parks and the estates of a town. A plan only draws the outline of a car
// park. Its way in follows from here: from the closest street where nobody waits, turns or crosses,
// over the pavement and straight into an aisle. An aisle is told together with it, so that the bays,
// which engine/mapped-parks.js draws along it, never lie in the way. A car park or an estate that no car
// can reach is a fault, see faults.mjs.
import { along, areaOf, between, boxAround, boxOf, crossesOf, gap, inside, lengthOf, meet, middleOf, toLine } from "./geometry.mjs";
import { createTaken, pavedBeside } from "./taken.mjs";

/** Metres across a way into a car park, for one car in and one out, and across the aisle behind it, which has bays on both sides. */
export const DRIVE = 5.8,
  WITHIN = 5;
const STALL = 5, // the same rows as in engine/mapped-parks.js: the depth of a bay,
  AISLE = 6, // the way between two rows,
  EDGE = 0.4, // from the kerb to the first of them,
  TURN = 6, // what those in the middle leave free at both ends,
  PAIR = 5, // and the width of two bays
  LANE = 16, // metres across a car park from which on an aisle runs that way, or there is no room to turn at its ends
  MODULE = 2 * STALL + AISLE,
  END = 3, // from the end of an aisle to the kerb
  REACH = 26, // to the edge of the street at most
  STEEP = 0.14, // that a way in climbs at most
  APART = 4, // between its mouth and the next one beside it
  LIT = 26, // from the middle of a junction with lights, whose crossings lie 15 m away
  STOP = 14, // from the middle of a bus stop
  RIM = 8; // from the end of a street or the edge of the town
const QUEUE = 5.4, // between the pavement and the barrier, so that nobody waits on it
  BOOTH = 900; // square metres from which on somebody sits at the gate, or it has only one arm
/** Half the width of the ground at a gate that no car is parked on, and how far it goes on behind the barrier. */
export const GATE = { wide: 4.4, behind: 4 };
/** Metres from a home to the lane of its estate at most. */
export const DOOR = 25;

const major = ({ lanes }) => Boolean(lanes);
/** Metres along a line to its place `near`, as toLine() tells it. */
const placeOn = (p, near) => lengthOf(p.slice(0, near.i)) + gap(p[near.i - 1], near.at);
/** The points of a line, and others every 3 m between them. */
const pointsOf = (p) => p.flatMap((q, i) => (i ? [...Array.from({ length: Math.max(0, Math.ceil(gap(p[i - 1], q) / 3) - 1) }, (_, n) => along([p[i - 1], q], 3 * (n + 1))), q] : [q]));
/** Where a line runs through an outline, as [from, to] sorted: the one on which the coordinate `k` is `at`. */
function spansOf(ring, k, at) {
  const cuts = ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length];
    return a[k] > at !== b[k] > at ? [a[1 - k] + ((b[1 - k] - a[1 - k]) * (at - a[k])) / (b[k] - a[k])] : [];
  }).sort((a, b) => a - b);
  return cuts.flatMap((from, i) => (i % 2 ? [] : [[from, cuts[i + 1]]]));
}
/** The stretches that two such lists share. */
const shared = (p, q) => p.flatMap(([a, b]) => q.flatMap(([c, d]) => (Math.min(b, d) > Math.max(a, c) ? [[Math.max(a, c), Math.min(b, d)]] : [])));
const drivable = ({ kind, over, drive }) => kind !== "path" && !over && !drive;

/** Whether a street is a lane of an estate: it serves the homes, and does not divide their ground into blocks. */
export function isInner({ kind, p }, zoneAt) {
  if (kind !== "service") return false;
  const l = lengthOf(p),
    n = Math.ceil(l / 4);
  let own = 0;
  for (let i = 0; i <= n; i++) if (zoneAt(along(p, (l * i) / n)) === "estate") own++;
  return own > 0.6 * (n + 1);
}

/**
 * The ways into the car parks of a complete() plan as { ring, drives, gate, mouth }, or { ring } alone where
 * none fits. `streets` are all streets and lanes, `things` what the plan puts on the ground, `stops` where
 * buses stop and `signals` the junctions with lights. `drives` are the lanes to add, `mouth` is the
 * place { street, at, s } where they leave their street, and `gate` that of the barrier as { at, u, booth },
 * u being the way in. One that belongs to an estate has no gate.
 */
export function carParkWays(plan, { streets, things, stops, signals }) {
  const taken = createTaken(),
    half = plan.size / 2,
    ways = [];
  taken.add(...things.filter(({ kind }) => !["parking", "apron", "row"].includes(kind)));
  const open = streets.filter(drivable);
  /** Whether nothing stands in the way of a drive that is `w` wide, but for the place whose car park it is. */
  const unblocked = (line, ring, w) => {
    for (const thing of taken.near(boxOf(line), 12)) {
      if (thing.kind === "site" && between([...ring, ring[0]], thing.ring) < 6) continue;
      if (thing.ring && between(line, thing.ring) < w / 2 + 1) return false;
      if (thing.p && !thing.ring && (crossesOf(line, thing.p).length || line.some((q) => toLine(thing.p, q).d < (thing.reach ?? thing.w / 2) + w / 2 + 1))) return false;
    }
    return !plan.sites.some(({ buildings }) => buildings.some(({ p }) => between(line, p) < w / 2 + 1));
  };
  /** Whether a drive finds its way over the pavement, from the street up to the car park. */
  const free = (line, ring) => {
    if (!unblocked(line, ring, DRIVE) || plan.parking.some((other) => other !== ring && between(line, other) < DRIVE)) return false;
    const l = lengthOf(line);
    return Math.abs(plan.height(line[0]) - plan.height(line.at(-1))) < STEEP * l;
  };
  /** Whether a mouth in a street, `s` metres along it on its `side`, is in nobody's way. */
  const quiet = (street, s, side) => {
    const { p } = street,
      at = along(p, s),
      total = lengthOf(p);
    if (at.some((n) => Math.abs(n) > half - RIM) || s < RIM || s > total - RIM) return false;
    if (signals.some((q) => gap(q, at) < LIT)) return false;
    if (stops.some((q) => {
      if (!q) return false;
      const near = toLine(p, q);
      return near.d < 12 && Math.abs(placeOn(p, near) - s) < STOP && ((q[1] - near.at[1]) * near.u[0] - (q[0] - near.at[0]) * near.u[1]) * side > 0;
    })) return false;
    // Neither beside the mouth of another street nor beside that of the car park before.
    for (const other of open) {
      if (other === street) continue;
      const near = toLine(other.p, at);
      if (near.d < other.w / 2 + DRIVE / 2 + APART) return false;
    }
    return !ways.some(({ mouth }) => mouth && gap(mouth.at, at) < DRIVE + 2 * APART);
  };
  /** Where a line of metres from `q` along `u` first comes to a street, as { street, s, side, far }, `far` being its edge. */
  const ahead = (q, u, inner) => {
    const end = [q[0] + u[0] * (REACH + 12), q[1] + u[1] * (REACH + 12)];
    let first = null;
    for (const street of open)
      for (let i = 1; i < street.p.length; i++) {
        const [a, b] = [street.p[i - 1], street.p[i]],
          met = meet(q, end, a, b);
        if (!met) continue;
        const d = met[0] * (REACH + 12);
        if (first && first.d <= d) continue;
        const l = gap(a, b),
          across = Math.abs(u[0] * (b[1] - a[1]) - u[1] * (b[0] - a[0])) / l;
        first = { street, d, across, s: lengthOf(street.p.slice(0, i)) + met[1] * l, side: Math.sign((q[1] - a[1]) * (b[0] - a[0]) - (q[0] - a[0]) * (b[1] - a[1])) };
      }
    if (!first || first.across < 0.6 || Boolean(first.street.inner) !== inner) return null;
    const far = first.d - first.street.w / 2 / first.across;
    return far > 0.5 && far < REACH && quiet(first.street, first.s, first.side) ? { ...first, far } : null;
  };

  /** The best way into one car park. */
  function wayInto(ring) {
    const inner = plan.zoneAt(middleOf(ring)) === "estate",
      box = boxAround(ring),
      size = Math.abs(areaOf(ring));
    // A street of the plan that leads in is the way in already.
    const own = open.find(({ p }) => pointsOf(p).some((q) => inside(ring, q)));
    if (own) return throughStreet(ring, own, inner, size);
    let best = null;
    for (const [u, long, wide] of [[box.u, box.long, box.short], [[-box.u[1], box.u[0]], box.short, box.long]]) {
      if (long < Math.min(LANE, box.long) || long < 2 * END + 4) continue;
      const v = [-u[1], u[0]],
        at = (s, t) => [0, 1].map((k) => box.at[k] + u[k] * s + v[k] * t),
        flat = ring.map((q) => [u, v].map((n) => (q[0] - box.at[0]) * n[0] + (q[1] - box.at[1]) * n[1])),
        first = EDGE + STALL + AISLE / 2;
      /** The stretches along u that lie in the car park all the way from t0 to t1. */
      const band = (t0, t1) => [t0 + 0.05, (t0 + t1) / 2, t1 - 0.05].map((t) => spansOf(flat, 1, t)).reduce(shared);
      // The bays on both sides of the aisles along u, one of which is at `t`.
      const baysAt = (t) => {
        let pairs = 0;
        for (let m = t - Math.ceil((t + wide / 2) / MODULE) * MODULE; m < wide / 2 + MODULE; m += MODULE) {
          const lane = band(m - AISLE / 2, m + AISLE / 2);
          for (const way of lane.length ? [-1, 1] : []) {
            const [front, back, next] = [AISLE / 2, AISLE / 2 + STALL, AISLE / 2 + MODULE].map((d) => m + way * d),
              behind = band(Math.min(back, next), Math.max(back, next)).length;
            for (const [a, b] of shared(band(Math.min(front, back), Math.max(front, back)), lane)) pairs += Math.max(0, Math.floor((b - a - 2 * (behind ? TURN : EDGE)) / PAIR));
          }
        }
        return 2 * pairs;
      };
      // Aisles are counted from either kerb. A car park of one row has its aisle beside that.
      const starts = wide < first + AISLE / 2 ? [wide / 2 - AISLE / 2, AISLE / 2 - wide / 2]
        : [...new Set([-1, 1].flatMap((side) => Array.from({ length: Math.ceil(wide / MODULE) }, (_, i) => side * (first + i * MODULE - wide / 2))))].filter((t) => Math.abs(t) + AISLE / 2 <= wide / 2 + 0.01);
      for (const t of starts) {
        // An aisle is as long as the car park is there, which may end at a slant or go around a corner.
        const [low, high] = band(t - WITHIN / 2, t + WITHIN / 2).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0] ?? [0, 0];
        if (high - low < 2 * END + 4) continue;
        const middle = (low + high) / 2,
          edges = spansOf(flat, 1, t).find(([a, b]) => a < middle && b > middle),
          bays = baysAt(t);
        const judge = (score, make) => {
          if (!best || score > best.score) {
            const made = make();
            // All of it has to lie in the car park, and nothing on it.
            if (made && [[made.door, ...made.drives[0].slice(1)], ...made.drives.slice(1)].every((line) => pointsOf(line).slice(1).every((q) => inside(ring, q)) && unblocked(line, ring, WITHIN))) best = { ...made, score };
          }
        };
        const suits = ({ street, far }) => (major(street) ? 6 : street.kind === "service" ? 0 : 3) - far * 0.6;
        for (const way of [-1, 1]) {
          // Along the aisle, in at one of its ends.
          const end = edges[way > 0 ? 1 : 0],
            door = at(end, t),
            met = ahead(door, u.map((n) => n * way), inner);
          if (met) judge(bays + 12 + suits(met), () => {
            const mouth = along(met.street.p, met.s),
              behind = at(end - way * Math.min((high - low) / 2, QUEUE + GATE.behind), t);
            return free([mouth, door], ring) ? { met, mouth, drives: [[mouth, behind], [behind, at(way > 0 ? low + END : high - END, t)]], door, u: u.map((n) => -n * way) } : null;
          });
          // Or across the row before the first aisle, close to one of its ends or in its middle.
          for (const share of [-1, 1, -0.6, 0.6, 0.25, -0.25, 0]) {
            const s = middle + share * ((high - low) / 2 - END),
              kerb = spansOf(flat, 0, s).find(([a, b]) => a < t && b > t)?.[way > 0 ? 1 : 0];
            if (kerb === undefined || Math.abs(kerb - t) > first + 1) continue;
            const gate = at(s, kerb),
              side = ahead(gate, v.map((n) => n * way), inner);
            if (side) judge(bays - 4 + suits(side), () => {
              const mouth = along(side.street.p, side.s);
              return free([mouth, gate], ring)
                ? { met: side, mouth, drives: [[mouth, at(s, t)], [at(low + END, t), at(high - END, t)]], door: gate, u: v.map((n) => -n * way) } : null;
            });
          }
        }
      }
    }
    if (!best) return { ring };
    const { met: { street, s, far }, mouth, drives, door, u } = best;
    return {
      ring, mouth: { street, at: mouth, s }, drives: drives.map((p, i) => ({ kind: "service", w: i ? WITHIN : DRIVE, p, drive: true })),
      gate: inner ? null : gateAt(door, u, far - pavedBeside(street), size),
    };
  }
  /** The barrier behind the outline of a car park, `before` metres from the pavement. */
  const gateAt = (door, u, before, size) => {
    const deep = Math.max(1.5, QUEUE - before);
    return { at: [0, 1].map((k) => door[k] + u[k] * deep), u, booth: size >= BOOTH };
  };
  /** A street that the plan itself leads into a car park. Only a service street that ends there has a barrier. */
  function throughStreet(ring, street, inner, size) {
    const l = lengthOf(street.p),
      found = { ring, drives: [], mouth: null, gate: null },
      p = [street.p, street.p.toReversed()].find((line) => !inside(ring, line[0]) && inside(ring, line.at(-1)));
    if (!p || street.kind !== "service") return found;
    const from = open.find((other) => other !== street && toLine(other.p, p[0]).d < 0.2);
    if (from && !from.inner) found.mouth = { street: from, at: p[0], s: placeOn(from.p, toLine(from.p, p[0])) };
    for (let s = 0; s < l; s += 0.5) {
      const [q, next] = [along(p, s), along(p, s + 0.5)];
      if (!inside(ring, next)) continue;
      const u = [0, 1].map((k) => (next[k] - q[k]) / gap(q, next));
      if (!inner && !street.inner) found.gate = gateAt(next, u, from ? s - from.w / 2 - pavedBeside(from) : s, size);
      break;
    }
    return found;
  }

  for (const ring of plan.parking) ways.push(wayInto(ring));
  return ways;
}

/** The ground at the gate of a car park that is left free, as an outline. */
export function clearAt({ at, u }) {
  const v = [-u[1], u[0]],
    place = (a, b) => [0, 1].map((k) => at[k] + u[k] * a + v[k] * b);
  return [place(-QUEUE, -GATE.wide), place(GATE.behind, -GATE.wide), place(GATE.behind, GATE.wide), place(-QUEUE, GATE.wide)];
}

/** Where the lanes of the estates leave a street, as { street, at, s }. */
export function estateMouths(streets) {
  const inner = streets.filter((street) => street.inner);
  return inner.flatMap(({ p }) => [p[0], p.at(-1)]).flatMap((at) => {
    const street = streets.filter((o) => drivable(o) && !o.inner).find((o) => toLine(o.p, at).d < 0.2);
    return street ? [{ street, at, s: placeOn(street.p, toLine(street.p, at)) }] : [];
  });
}

/** The `lanes` of estates that a car gets to from one of the `mouths`, over others of them if need be. */
function reachedFrom(mouths, lanes) {
  const touch = (p, o) => [p[0], p.at(-1)].some((q) => toLine(o, q).d < 0.2),
    reached = new Set(lanes.filter(({ p }) => mouths.some(({ at }) => toLine(p, at).d < 0.2)));
  for (const { p } of reached) for (const lane of lanes) if (touch(p, lane.p) || touch(lane.p, p)) reached.add(lane);
  return [...reached];
}

/**
 * The faults of the ways in: car parks that nothing leads into, and homes of an estate that no lane passes.
 * `ways` are those of carParkWays().
 */
export function wayFaults(plan, { streets, areas, ways }) {
  const told = [],
    say = (q) => `[${q.map(Math.round).join(", ")}]`;
  for (const { ring, drives } of ways)
    if (!drives) told.push(`The car park at ${say(middleOf(ring))} has no way in. It takes a street within ${REACH} m of it, with a stretch before the car park that is ${LIT} m from the lights, ${STOP} m from a bus stop and clear of side streets and buildings, and room behind it for a straight aisle within its outline. In an estate it takes its inner lane. Move it, or lead a \`service\` street into it.`);
  const lanes = streets.filter(({ inner }) => inner),
    reached = reachedFrom(estateMouths(streets), lanes);
  for (const { zone, ring } of areas) {
    if (zone !== "estate") continue;
    const homes = plan.sites.flatMap(({ buildings }) => buildings).filter(({ type, p }) => type === 1 && inside(ring, middleOf(p)));
    if (!homes.length) continue;
    // Its lane may come through the ground of others before it gets there.
    if (!reached.some(({ p }) => pointsOf(p).some((q) => inside(ring, q)))) {
      told.push(`The estate around ${say(middleOf(ring))} has no way in for cars. Lead a \`service\` street from a street past its homes, with most of its length within the estate.`);
      continue;
    }
    for (const { p } of homes) if (Math.min(...lanes.map((lane) => between(lane.p, p))) > DOOR) told.push(`The flats at ${say(middleOf(p))} are more than ${DOOR} m from the lane of their estate. Lead it past them.`);
  }
  return told;
}
