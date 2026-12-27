// Cable cars: keeps the houses of the rules out of the way of the cabins, which come down to the ground at the ends of
// a line, and sets pylons where a plan has them too far apart or in the wrong place.
import { cableRoom, HIGH, planRopes, SWATH, tooLow } from "../engine/cable-line.js";
import { pavementOf, ROAD_METRES } from "../engine/road-metres.js";
import { along, between, curve, gap, inside, lengthOf, meet, rectangle, toLine } from "./geometry.mjs";
import { ROPEWAY, thingsOf } from "./taken.mjs";

const METRES = { unit: 1, vertical: 1 };
/** How steeply the line may rise from a pylon, so that its cabins pass below the arm of that. */
export const CLIMBS = 0.8;
/** Metres of the three below a cabin that may be missing. */
export const LOW = 1;
/** Degrees that a line may turn by at a pylon. */
export const TURNS = 25;
/** Things that no pylon may stand on, by their names in thingsOf(). Streets come on top. */
const KEPT = new Set(["sea", "stream", "pond", "flyover", "hole", "range", "exit", "pitch", "parking", "playground", "fuel", "railway", "site", "tall", "pylon", "ropeway"]);
/** Metres that pylons may be high: as usual, and taller where those do not do. */
export const HEIGHTS = [HIGH, 28, 36];
const SPAN = [35, 250], // metres from one stand to the next
  PLACE = {
    step: 5, // metres from one place for a pylon to the next
    clear: 1, // metres between its feet and what else is there
    slack: 0.9, // metres of LOW that a new line may use
    open: 60, // metres from a station in which its move may help
    each: 60, // metres of unevenness that one pylon less is worth
    moves: [5, -5, 10, -10, 15, -15], // metres that a station may move along its line, away from the other one and toward it
    rough: 1, // metres by which the first look at a span may be wrong
    tries: 400, // ways from station to station that are looked at closely
    aside: 25, // metres that told pylons may stand off the straight line for it to take their place
  };

/** Tells of an outline and the height of a house whether a cabin would hit it. */
export function cabinsOver({ cableCars, height }) {
  const ground = (x, z) => height([x, z]),
    ropes = planRopes(cableCars, { ...METRES, ground }).map((line, i) => ({ line, p: cableCars[i].p }));
  return (ring, high) => ropes.some(({ line, p }) => {
    if (between(p, ring) >= SWATH) return false;
    // What is too low without the house is no fault of it.
    const top = (x, z) => (inside(ring, [x, z]) ? ground(x, z) + high : -1000);
    return Boolean(tooLow(line, top, METRES));
  });
}

const crossing = (p, o) => p.some((b, i) => i && o.some((d, k) => k && meet(p[i - 1], b, o[k - 1], d)));
/** The height of what lies or stands at a place below the line `p`: the ground, houses, streets with their lorries and trains. */
export function topsUnder({ height, rail }, p, { streets, buildings }) {
  const lines = [...(rail?.length ? [[curve(rail), 5, 8]] : []), ...streets.filter(({ kind, lane }) => kind !== "path" && !lane).map(({ p, w, over }) => [p, w, over ? 12 : 4])], // no lorries in the lanes, which the rules have made
    under = buildings.filter(({ p: ring }) => between(p, ring) < SWATH),
    crossed = lines.filter(([o, w]) => crossing(p, o) || o.some((q) => toLine(p, q).d < w / 2 + SWATH) || p.some((q) => toLine(o, q).d < w / 2 + SWATH));
  return (x, z) => height([x, z]) + Math.max(0, ...under.filter(({ p: ring }) => inside(ring, [x, z])).map(({ h }) => h), ...crossed.filter(([o, w]) => toLine(o, [x, z]).d < w / 2).map(([, , high]) => high));
}
/** The pylons of a `line` of planRopes() from which it rises too steeply, as [number, rise]. */
export const steepFrom = (line) => line.stands.flatMap(({ end }, i) => {
  if (end) return [];
  const s = line.marks[i + 1],
    rise = Math.max(...[-2, 2].map((d) => line.at(s + d, 0)[1] - line.at(s, 0)[1])) / 2;
  return rise > CLIMBS ? [[i, rise]] : [];
});
/** Degrees that a line turns by at one of its points. */
export function turnAt(p, i) {
  const [a, b] = [[p[i - 1], p[i]], [p[i], p[i + 1]]].map(([m, n]) => Math.atan2(n[1] - m[1], n[0] - m[0]));
  return (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180) / Math.PI;
}
const turnsOf = (p) => p.slice(1, -1).map((_, i) => turnAt(p, i + 1));

/**
 * A cable car that roped() can set pylons on: with more of them where two stand too far apart, and on the straight way between
 * its stations if they bend the line too much, but stand nearly on that way.
 */
export function eased(car) {
  const { p } = car,
    ends = [p[0], p.at(-1)],
    evenly = (a, b) => {
      const n = Math.ceil(gap(a, b) / 150);
      return Array.from({ length: n }, (_, i) => along([a, b], (gap(a, b) * (i + 1)) / n));
    };
  if (p.length > 2 && Math.max(...turnsOf(p)) > TURNS && gap(...ends) >= SPAN[0] && p.every((q) => toLine(ends, q).d <= PLACE.aside)) return { ...car, p: [p[0], ...evenly(...ends)], loose: true };
  if (p.every((q, i) => !i || gap(p[i - 1], q) <= SPAN[1])) return car;
  return { ...car, p: p.flatMap((q, i) => (!i ? [q] : gap(p[i - 1], q) <= SPAN[1] ? [q] : evenly(p[i - 1], q))), loose: true };
}

/**
 * The plan with pylons that keep the cabins of its cable cars above the ground, houses and streets. A line that is right
 * stays as it is, and so do the stations, unless no pylons do and a few metres are enough. What cannot be mended stays as
 * well, and faultsOf() tells of it.
 */
export function roped(plan) {
  if (!plan.cableCars.length) return plan;
  const streets = [...plan.streets, ...plan.flyovers.map((o) => ({ ...o, over: true }))].map((o) => ({ ...o, p: o.straight ? o.p : curve(o.p), w: o.w ?? ROAD_METRES[o.kind] })),
    buildings = plan.sites.flatMap((site) => site.buildings),
    ground = (x, z) => plan.height([x, z]),
    lineOf = (p, high) => planRopes([{ p, high }], { ...METRES, ground })[0],
    cableCars = plan.cableCars.map(({ loose, ...told }, n) => {
      const car = loose ? told : plan.cableCars[n];
      const right = (p, high) => Math.max(0, ...turnsOf(p)) <= TURNS && !steepFrom(lineOf(p, high)).length && !(tooLow(lineOf(p, high), topsUnder(plan, p, { streets, buildings }), METRES)?.metres > LOW),
        things = [
          ...thingsOf({ ...plan, cableCars: plan.cableCars.filter((_, i) => i !== n) }, streets).filter(({ kind, empty }) => KEPT.has(kind) && !empty).map(({ ring, p, w = 0 }) => (ring ? { ring } : { p, room: w / 2 })),
          ...streets.map((o) => ({ p: o.p, room: o.w / 2 + pavementOf(o) })),
        ],
        free = (q, clear = PLACE.clear) => things.every(({ ring, p, room }) => (ring ? !inside(ring, q) && toLine(ring, q, true).d : toLine(p, q).d - room) > ROPEWAY.pylon[0] / 2 + clear);
      if (!loose && car.p.slice(1, -1).every((q) => free(q, 0)) && right(car.p, car.high)) return car;
      // What lies below is the same whatever the pylons, so it is looked at once.
      const below = (line) => {
        const seen = new Map(),
          top = topsUnder(plan, line, { streets, buildings });
        return (x, z) => {
          const key = Math.round(x) * 1e5 + Math.round(z);
          if (!seen.has(key)) seen.set(key, top(Math.round(x), Math.round(z)));
          return seen.get(key);
        };
      };
      const laid = (way, high, top) => {
        const p = Math.max(0, ...turnsOf(way)) <= TURNS && pylonsAlong(way, { free, lineOf: (line) => lineOf(line, high), top, height: plan.height, high });
        return p && right(p, high) ? { p, ...(high !== HIGH && { high }) } : null;
      };
      // No lower than the plan tells.
      const heights = HEIGHTS.filter((high) => high >= (car.high ?? HIGH));
      // Along the line as it is told, and then straight from station to station, or a little further.
      const ends = [car.p[0], car.p.at(-1)],
        reach = Math.max(...PLACE.moves) / gap(...ends),
        [from, to] = [-reach, 1 + reach].map((t) => [0, 1].map((k) => ends[0][k] + (ends[1][k] - ends[0][k]) * t)),
        [near, straight] = [below(car.p), below([from, to])];
      for (const high of heights) for (const [way, top] of [[car.p, near], [ends, straight]]) {
        const found = laid(way, high, top);
        if (found) return found;
      }
      // A street right before a station is in the way of any line, so that station gives way. That helps nowhere else.
      const highest = heights.at(-1);
      if (!pylonsAlong(ends, { free, lineOf: (line) => lineOf(line, highest), top: straight, height: plan.height, high: highest, open: PLACE.open })) return car;
      const long = gap(...ends),
        holds = (q) => q.every((v) => Math.abs(v) <= plan.size / 2 - 10) && rectangle(...q, ...ROPEWAY.station, (Math.atan2(ends[1][1] - ends[0][1], ends[1][0] - ends[0][0]) * 180) / Math.PI).concat([q]).every((o) => free(o, -ROPEWAY.pylon[0] / 2));
      for (const by of PLACE.moves) for (const end of [0, 1]) {
        const on = (end ? long + by : -by) / long,
          q = [0, 1].map((k) => ends[0][k] + (ends[1][k] - ends[0][k]) * on),
          way = end ? [ends[0], q] : [q, ends[1]];
        if (long + by < SPAN[0] || !holds(q)) continue;
        for (const high of heights) {
          const found = laid(way, high, straight);
          if (found) return found;
        }
      }
      return car;
    });
  return cableCars.every((car, i) => car === plan.cableCars[i]) ? plan : { ...plan, cableCars };
}

/** The stations of a line with the fewest pylons between them that keep its cabins high enough, or null. Where it bends, one stays. */
function pylonsAlong(way, { free, lineOf, top, height, high, open = 0 }) {
  const long = lengthOf(way),
    bends = way.flatMap((q, i) => (i && i < way.length - 1 && turnAt(way, i) > 2 ? [{ s: lengthOf(way.slice(0, i + 1)), q, bend: true }] : [])),
    places = [
      { s: 0, q: way[0] },
      ...bends,
      ...Array.from({ length: Math.floor(long / PLACE.step) }, (_, i) => (i + 1) * PLACE.step).filter((s) => s < long).map((s) => ({ s, q: along(way, s) })).filter(({ q }) => free(q)),
      { s: long, q: way.at(-1) },
    ].sort((a, b) => a.s - b.s),
    last = places.length - 1,
    { stands } = lineOf(way),
    level = places.map(({ q }, i) => (i && i < last ? height(q) + high : stands.at(i ? -1 : 0).floor + stands.at(i ? -1 : 0).high)),
    // The highest ground below both cables, every other metre.
    tops = Array.from({ length: Math.floor(long / 2) + 1 }, (_, i) => {
      const [q, on] = [along(way, i * 2), along(way, Math.min(long, i * 2 + 1))],
        l = gap(q, on) || 1,
        [u, v] = [(on[0] - q[0]) / l, (on[1] - q[1]) / l];
      return Math.max(...[-1, 1].map((side) => top(q[0] - v * side * cableRoom.aside, q[1] + u * side * cableRoom.aside)));
    });
  /** Whether a cable without any weight would do, which is quickly told and lets through all that passes() does. */
  function mayPass(i, k) {
    const [a, b] = [places[i].s, places[k].s];
    // With `open`, a station may move, which makes the way to it longer or shorter.
    const moves = open && (!i || k === last) ? Math.max(...PLACE.moves) : 0;
    if (b - a < SPAN[0] - moves || b - a > SPAN[1] + moves || bends.some(({ s }) => s > a && s < b)) return false;
    // Only a station may stand at the lower end of a rope that rises so steeply. As it sags, it rises a little less there than the straight way, which the 0.3 allows for.
    if (!moves && (level[k] > level[i] ? i : k < last) && Math.abs(level[k] - level[i]) / (b - a) > CLIMBS + 0.3) return false;
    const [from, to] = [a + (i ? 0 : cableRoom.level), b - (k < last ? 0 : cableRoom.level)];
    for (let n = Math.ceil((a + (i ? 0 : 9)) / 2); n * 2 <= b - (k < last ? 0 : 9); n++) {
      const s = n * 2;
      if (Math.min(s, long - s) < open) continue;
      const cable = level[i] + (level[k] - level[i]) * Math.max(0, Math.min(1, (s - from) / (to - from))),
        need = cableRoom.need(Math.min(i ? Infinity : s, k < last ? Infinity : long - s));
      if (need - (cable - tops[n] - cableRoom.hang) > PLACE.slack + PLACE.rough) return false;
    }
    return true;
  }
  /** Whether the cabins pass from one place to another, which depends on nothing beyond these. */
  function passes(i, k) {
    const [a, b] = [places[i], places[k]],
      l = b.s - a.s;
    // A stand before the first and one behind the last make pylons of the two.
    const u = [0, 1].map((n) => (b.q[n] - a.q[n]) / l),
      off = (q, by) => q.map((v, n) => v + u[n] * by),
      p = [...(i ? [off(a.q, -50)] : []), a.q, b.q, ...(k < last ? [off(b.q, 50)] : [])],
      line = lineOf(p),
      from = i ? 50 : 0;
    if ([i && from + 2, k < last && from + l - 2].some((s) => s && line.at(s, 0)[1] - line.at(s < from + l / 2 ? from : from + l, 0)[1] > 2 * CLIMBS)) return false;
    return !(tooLow({ long: line.long, at: line.at }, (x, z) => {
      const s = (x - a.q[0]) * u[0] + (z - a.q[1]) * u[1];
      return s < 0 || s > l ? -1000 : top(x, z);
    }, METRES)?.metres > PLACE.slack);
  }
  const spans = places.map((_, k) => Array.from({ length: k }, (_, i) => i).filter((i) => mayPass(i, k))),
    sure = new Set();
  // The best way to each place from those before it. Only the spans of the best one are looked at closely, until all of them do.
  for (let n = 0; n < PLACE.tries; n++) {
    const best = places.map((_, i) => ({ cost: i ? Infinity : 0 }));
    for (let k = 1; k <= last; k++) for (const i of spans[k]) {
      const cost = best[i].cost + PLACE.each + (places[k].s - places[i].s) ** 2 / 1000;
      if (cost < best[k].cost) best[k] = { cost, from: i };
    }
    if (best[last].cost === Infinity) return null;
    const list = [last];
    while (list[0]) list.unshift(best[list[0]].from);
    const wrong = list.slice(1).map((k, m) => [list[m], k]).filter(([i, k]) => {
      if (open || sure.has(i * 1e4 + k)) return false; // the first look is enough
      if (!passes(i, k)) return true;
      sure.add(i * 1e4 + k);
      return false;
    });
    if (!wrong.length) return list.map((i) => places[i].q.map((v) => Math.round(v * 10) / 10));
    for (const [i, k] of wrong) spans[k] = spans[k].filter((o) => o !== i);
  }
  return null;
}
