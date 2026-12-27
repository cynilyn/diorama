// Cuts and fills the ground below streets that climb too steeply, as it is done for real ones. Whoever writes
// a plan thinks of the hill and not of its slope, so this was the fault that plans were sent back for most often.
import { pavementOf, ROAD_METRES } from "../engine/road-metres.js";
import { along, curve, gap, inside, lengthOf, toLine } from "./geometry.mjs";
import { streamOf } from "./water.mjs";

const STEP = 4, // metres from one place of a street to the next, and between those of the ground that is told
  JOINT = 5, // metres within which two streets have the same height
  LIMIT = { street: 0.19, path: 0.38 }, // how steep they become
  MOST = 9, // metres that the ground is moved at most. A street that needs more is sent back
  EASE = { least: 18, most: 60, each: 9 }, // metres beside a street in which the ground goes back to its own height, and those for each metre of the difference
  STILL = 16, // metres from the sea, a railway and a station in which it does so as well
  BANK = 6; // and from the bank of a stream, whose bed would be dammed
const PASSES = 8;
const done = new WeakSet(); // heights that are graded already
const smooth = (m) => m * m * (3 - 2 * m);

/** The places of all streets as { q, room, steep, near: [[place, metres]] }, joined where they meet. */
function netOf(lines) {
  const places = [],
    cells = new Map();
  const cell = (q) => q.map((n) => Math.floor(n / JOINT));
  lines.forEach(({ p, room, steep }, line) => {
    const long = lengthOf(p),
      n = Math.max(1, Math.round(long / STEP));
    for (let i = 0; i <= n; i++) {
      const place = { q: along(p, (long * i) / n), room, steep, line, near: [] };
      if (i) {
        const last = places.at(-1),
          l = gap(last.q, place.q);
        last.near.push([place, l]);
        place.near.push([last, l]);
      }
      places.push(place);
    }
  });
  for (const place of places) {
    const [i, k] = cell(place.q);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) for (const other of cells.get(`${a} ${b}`) ?? []) {
      const l = gap(place.q, other.q);
      if (other.line === place.line || l > JOINT) continue;
      other.near.push([place, l]);
      place.near.push([other, l]);
    }
    const key = `${i} ${k}`;
    if (cells.has(key)) cells.get(key).push(place);
    else cells.set(key, [place]);
  }
  return places;
}

/** The lowest heights above those of `places` from which no way between two of them climbs too steeply. With `side` -1 the highest below them. */
function hull(places, side) {
  const at = new Map(places.map((place) => [place, side * place.own])),
    queue = [...places],
    waits = new Set(queue);
  for (let i = 0; i < queue.length; i++) {
    const place = queue[i];
    waits.delete(place);
    for (const [other, l] of place.near) {
      const most = at.get(place) - Math.min(place.steep, other.steep) * l;
      if (most <= at.get(other) + 1e-6) continue;
      at.set(other, most);
      if (!waits.has(other)) queue.push(other), waits.add(other);
    }
  }
  return at;
}

/**
 * The plan with a `height()` that no street climbs more steeply than cars and people can. The ground of all
 * others stays as it was, and so do the shore, the railway, the stations and the landmarks.
 */
export function graded(plan) {
  if (done.has(plan.height)) return plan;
  // Where streets lie close together one pass leaves a little of what is too steep.
  let made = plan;
  for (let i = 0; i < PASSES; i++) {
    const height = heightOf(made);
    if (!height) break;
    made = { ...made, height };
  }
  done.add(made.height);
  return made;
}

/** The next height() of a plan, or null if its streets need none. */
function heightOf(plan) {
  const { height, sea } = plan,
    half = plan.size / 2,
    rail = plan.rail.length ? curve(plan.rail) : null,
    beds = plan.streams.map(streamOf),
    levels = plan.landmarks.flatMap(({ kind, ring }) => (ring && kind !== "vineyard" ? [ring] : [])), // so are these, up to a step of the grid beyond
    grounds = plan.stations.flatMap(({ ground }) => (ground ? [ground] : []));
  let lines = [
    ...plan.streets.map((street) => ({ p: street.straight ? street.p : curve(street.p), room: (street.w ?? ROAD_METRES[street.kind]) / 2 + pavementOf(street), steep: LIMIT.street })),
    ...plan.paths.map((p) => ({ p: curve(p), room: 2, steep: LIMIT.path })),
  ];
  let moved;
  // A street that would need a cutting like a gorge stays as it was drawn, and is told as a fault.
  for (;;) {
    const places = netOf(lines);
    for (const place of places) {
      place.own = height(place.q.map((n) => Math.max(-half, Math.min(half, n))));
      // A bridge does not follow the bed.
      place.wet = beds.some(({ p, reach }) => toLine(p, place.q).d < reach);
    }
    if (!places.every(({ own }) => Number.isFinite(own))) return null; // told as a mistake where the ground is made
    const dry = places.filter(({ wet }) => !wet);
    for (const place of dry) place.near = place.near.filter(([other]) => !other.wet);
    const [over, under] = [hull(dry, 1), hull(dry, -1)];
    for (const place of dry) place.by = (over.get(place) - under.get(place)) / 2 - place.own;
    const far = new Set(dry.filter(({ by }) => Math.abs(by) > MOST).map(({ line }) => line));
    moved = dry;
    if (!far.size) break;
    const worst = dry.reduce((most, place) => (Math.abs(place.by) > Math.abs(most.by) ? place : most)).line;
    lines = lines.filter((_, i) => i !== worst);
  }
  const changed = moved.filter(({ by }) => Math.abs(by) > 0.05);
  if (!changed.length) return null;
  // The difference on a grid, as the ground is asked for very often.
  const n = Math.ceil(plan.size / STEP) + 1,
    field = new Float64Array(n * n),
    reachOf = ({ by, room }) => room + Math.max(EASE.least, Math.min(EASE.most, EASE.each * Math.abs(by))),
    cells = Map.groupBy(moved, ({ q }) => q.map((m) => Math.floor(m / 20)).join(" ")),
    near = ([x, z], reach) => {
      const found = [],
        [i, k] = [x, z].map((m) => Math.floor(m / 20)),
        wide = Math.ceil(reach / 20);
      for (let a = i - wide; a <= i + wide; a++) for (let b = k - wide; b <= k + wide; b++) found.push(...(cells.get(`${a} ${b}`) ?? []));
      return found;
    };
  const touched = new Set();
  for (const place of changed) {
    const reach = reachOf(place),
      [i, k] = place.q.map((m) => (m + half) / STEP),
      wide = reach / STEP;
    for (let a = Math.max(0, Math.floor(i - wide)); a <= Math.min(n - 1, i + wide + 1); a++)
      for (let b = Math.max(0, Math.floor(k - wide)); b <= Math.min(n - 1, k + wide + 1); b++) touched.add(b * n + a);
  }
  const still = (q) => {
    const d = Math.min(sea.length ? (inside(sea, q) ? 0 : toLine(sea, q, true).d) : Infinity, rail ? toLine(rail, q).d - 6 : Infinity, ...grounds.map((ring) => (inside(ring, q) ? 0 : toLine(ring, q, true).d)), ...levels.map((ring) => (inside(ring, q) ? 0 : toLine(ring, q, true).d - 1.5 * STEP)));
    const bank = Math.min(Infinity, ...beds.map(({ p, reach }) => toLine(p, q).d - reach));
    return smooth(Math.max(0, Math.min(1, d / STILL))) * smooth(Math.max(0, Math.min(1, bank / BANK)));
  };
  for (const key of touched) {
    const q = [(key % n) * STEP - half, Math.floor(key / n) * STEP - half];
    let all = 0,
      sum = 0,
      share = 0;
    for (const place of near(q, EASE.most + 12)) {
      const d = gap(q, place.q),
        weight = 1 / (d ** 4 + 1);
      all += weight;
      sum += weight * place.by;
      if (Math.abs(place.by) > 0.05) share = Math.max(share, 1 - smooth(Math.max(0, Math.min(1, (d - place.room - STEP) / (reachOf(place) - place.room)))));
    }
    if (all) field[key] = (sum / all) * share * still(q);
  }
  const by = ([x, z]) => {
    const [i, k] = [x, z].map((m) => Math.max(0, Math.min(n - 1.001, (m + half) / STEP))),
      [a, b] = [Math.floor(i), Math.floor(k)],
      [u, v] = [i - a, k - b],
      at = b * n + a;
    return (field[at] * (1 - u) + field[at + 1] * u) * (1 - v) + (field[at + n] * (1 - u) + field[at + n + 1] * u) * v;
  };
  return (q) => height(q) + by(q);
}
