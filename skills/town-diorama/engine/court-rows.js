// Courts with a size of their own: how large each sort is, how many of them lie on a ground, and
// the rows that they stand in, which share their lines of sight. Pure geometry in map units, sizes
// in metres.

import { createKeepOff } from "./car-park-rules.js";
import { sizeOf, wrap } from "./plan-geometry.js";

/** The `size` of the lines, the `least` ground around them, and what one court usually takes. */
export const COURTS = {
  tennis: { size: [23.8, 11], least: [27, 13.5], usual: [37, 19] },
  basketball: { size: [28, 15], least: [28.6, 15.8], usual: [33, 19] },
  badminton: { size: [13.4, 6.1], least: [14, 6.8], usual: [17, 9.5] },
  volleyball: { size: [18, 9], least: [19, 10], usual: [28, 17] },
  jokgu: { size: [15, 6.5], least: [15.6, 7.2], usual: [19, 11] },
};
/** What the sport of a plan means here. A "lawn" has no lines, and "hard" is a ground for wheels. */
const TAGS = {
  soccer: "football", futsal: "football", american_football: "football", rugby: "football", field_hockey: "football",
  basketball: "basketball", streetball: "basketball",
  tennis: "tennis", soft_tennis: "tennis",
  badminton: "badminton", volleyball: "volleyball", jokgu: "jokgu", foot_volleyball: "jokgu",
  baseball: "baseball", softball: "baseball",
  running: "running", athletics: "running",
  skateboard: "hard", roller_skating: "hard", skating: "hard", bmx: "hard",
  croquet: "gateball", gateball: "gateball",
  golf: "lawn", archery: "lawn", shooting: "lawn", equestrian: "lawn", cycling: "lawn",
};
/** The sport of an area as pitch-plan.js calls it, or undefined where the map tells none. */
export const tagOf = ({ sport }) =>
  sport?.split(";").map((name) => TAGS[name.trim()]).find(Boolean);

const LEVEL = 0.08; // two ways to lay out courts that differ less than this fit equally well
/**
 * The courts on a ground of `L` by `W` metres as { u, v, turned, l, w }: the middle of the ground
 * of each, whether it lies across the long side, and the size of its ground. Where both ways fit,
 * they lie from north to south, as the sun is in nobody's eyes then. `north` is the share of that
 * in the direction of the long side, from 0 to 1. A `grid` of { n, m, turned } is one that is
 * mapped: `n` courts end to end, `m` side by side.
 */
export function courtsIn(kind, L, W, north = 0, grid = null) {
  const { size, least, usual } = COURTS[kind];
  const count = (room, k) => {
    let n = Math.max(1, Math.round(room / usual[k]));
    while (n > 1 && room / n < least[k]) n--;
    return n;
  };
  const ways = [[L, W], [W, L]].map(([along, across], turned) => {
    const { n, m } = grid ?? { n: count(along, 0), m: count(across, 1) },
      [l, w] = [along / n, across / m],
      cut = l < size[0] || w < size[1]; // the lines would not fit
    return { n, m, l, w, turned, off: Math.abs(Math.log(l / usual[0])) + Math.abs(Math.log(w / usual[1])) + (cut ? 9 : 0) };
  });
  const near = Math.abs(ways[0].off - ways[1].off) < LEVEL,
    alone = ways.every(({ n, m }) => n * m === 1), // it lies along the longer side
    way = grid ? grid.turned : !alone && (near ? north < 0.5 : ways[1].off < ways[0].off);
  const { n, m, l, w, turned } = ways[Number(way)];
  const courts = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const [along, across] = [((i + 0.5) / n - 0.5) * n * l, ((j + 0.5) / m - 0.5) * m * w];
      courts.push({ u: turned ? across : along, v: turned ? along : across, turned: Boolean(turned), l, w });
    }
  return courts;
}

const NEXT = 8, // metres between two courts of one row at most
  TILT = 0.26, // that two of a row may be turned against each other, 15 degrees
  ALIKE = 0.7, // share of the size of one that the other has at least
  LOOSE = 2, // metres that a court may lie off the even steps of its row
  ROOM = 0.4, // metres left between two that have to be drawn smaller
  VERGE = 1.5, // metres of the common ground of a row beyond the ends of its courts
  ROUGH = 0.8, // share of its rectangle that a ground drawn with a few corners covers
  CORNERS = 8;

const mean = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Places along a line in groups that lie closer than `gap`, as a list of [index, ...]. */
function clusters(places, gap) {
  const order = places.map((_, i) => i).sort((a, b) => places[a] - places[b]),
    groups = [];
  for (const i of order) {
    const last = groups.at(-1);
    if (last && places[i] - places[last.at(-1)] < gap) last.push(i);
    else groups.push([i]);
  }
  return groups;
}
/** Even steps for places in rising order, where they are nearly even already. */
function evenly(places) {
  if (places.length < 3) return places;
  const step = median(places.slice(1).map((n, i) => n - places[i])),
    k = places.map((n) => Math.round((n - places[0]) / step)); // a gap for a hut is some steps wide
  const [mk, mp] = [mean(k), mean(places)],
    wide = k.reduce((sum, n, i) => sum + (n - mk) * (places[i] - mp), 0) / k.reduce((sum, n) => sum + (n - mk) ** 2, 0),
    even = k.map((n) => mp + wide * (n - mk));
  return even.every((n, i) => Math.abs(n - places[i]) < LOOSE) ? even : places;
}

/**
 * Draw the mapped courts of a map as rectangles, those of a row in one direction, equally large
 * and evenly spaced, and none smaller than it is played on, if there is room. A row without gaps
 * becomes one ground with a `grid` of { n, m, axis }, see courtsIn(), as such courts share their
 * surface. Changes `areas` in place, and `bound(area, ring)` renews the box. A row that would come
 * to lie on a building or a street stays as it was. Returns how many courts got straight.
 */
export function straightenCourts({ areas, roads, buildings }, unit, bound) {
  const list = [];
  for (const area of areas) {
    if (area.kind !== "pitch" || area.rings.length > 1 || area.rings[0].length > CORNERS) continue;
    const kind = tagOf(area),
      plot = kind in COURTS && wrap(area.rings[0]);
    if (!plot || sizeOf(area.rings[0]) < ROUGH * 4 * plot.a * plot.b) continue;
    // Those near to a square have no long side to go by.
    list.push({ area, kind, x: plot.x * unit, z: plot.z * unit, l: 2 * plot.a * unit, w: 2 * plot.b * unit, t: Math.atan2(plot.s, plot.c) });
  }
  const root = list.map((_, i) => i),
    find = (i) => (root[i] === i ? i : (root[i] = find(root[i])));
  const alike = (a, b) => Math.min(a, b) > ALIKE * Math.max(a, b);
  list.forEach((a, i) => {
    for (let j = 0; j < i; j++) {
      const b = list[j];
      if (a.kind !== b.kind || Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > a.l + b.l + 2 * NEXT) continue;
      if (Math.abs(Math.sin(a.t - b.t)) > Math.sin(TILT) || !alike(a.l, b.l) || !alike(a.w, b.w)) continue;
      const [c, s] = [Math.cos(a.t), Math.sin(a.t)],
        u = Math.abs((b.x - a.x) * c + (b.z - a.z) * s),
        v = Math.abs((b.z - a.z) * c - (b.x - a.x) * s);
      const [l, w] = [(a.l + b.l) / 2, (a.w + b.w) / 2];
      if ((u < l + NEXT && v < w / 2) || (v < w + NEXT && u < l / 2)) root[find(i)] = find(j);
    }
  });
  const rows = new Map();
  list.forEach((o, i) => rows.set(find(i), [...(rows.get(find(i)) ?? []), o]));
  const off = createKeepOff({ roads: roads.filter(({ kind }) => kind !== "path"), streams: [], buildings }, unit);
  const gone = new Set();
  let straight = 0;
  for (const row of rows.values()) {
    const [x, z] = [mean(row.map((o) => o.x)), mean(row.map((o) => o.z))];
    let turn = Math.atan2(...["sin", "cos"].map((f) => row.reduce((sum, o) => sum + Math[f](2 * o.t) * o.l, 0))) / 2;
    const l = median(row.map((o) => o.l)),
      w = median(row.map((o) => o.w));
    /** The courts in the direction of the row: places along and across it, and who shares them. */
    const lay = () => {
      const [c, s] = [Math.cos(turn), Math.sin(turn)],
        us = row.map((o) => (o.x - x) * c + (o.z - z) * s),
        vs = row.map((o) => (o.z - z) * c - (o.x - x) * s);
      return { c, s, us, vs, columns: clusters(us, l / 2), lines: clusters(vs, w / 2) };
    };
    // A long row tells its direction better than the short sides of its courts do.
    const { us, vs, columns, lines } = lay();
    let [lean, sure] = [0, row.reduce((sum, o) => sum + (o.l * o.l) / 2, 0)];
    for (const [groups, along, across, sign] of [[lines, us, vs, 1], [columns, vs, us, -1]])
      for (const group of groups) {
        const [a, b] = [mean(group.map((i) => along[i])), mean(group.map((i) => across[i]))];
        for (const i of group) {
          lean += sign * (along[i] - a) * (across[i] - b);
          sure += (along[i] - a) ** 2;
        }
      }
    turn += Math.atan(lean / sure);
    const at = lay(),
      place = [at.us, at.vs].map((places, k) => {
        const groups = [at.columns, at.lines][k],
          even = evenly(groups.map((group) => mean(group.map((i) => places[i])))),
          found = [];
        groups.forEach((group, n) => group.forEach((i) => (found[i] = even[n])));
        return { found, even, step: Math.min(Infinity, ...even.slice(1).map((n, i) => n - even[i])) };
      });
    const { size } = COURTS[row[0].kind],
      whole = l > size[0] * ALIKE && w > size[1] * ALIKE; // else a court for children, or half a one
    const [long, wide] = [l, w].map((n, k) =>
      Math.min(whole ? Math.max(n, size[k] + 0.8) : n, place[k].step - ROOM));
    const rectangle = ([u0, u1], [v0, v1]) =>
      [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) =>
        [(x + u * at.c - v * at.s) / unit, (z + u * at.s + v * at.c) / unit]);
    const around = (n, size) => [n - size / 2, n + size / 2],
      rings = row.map((_, i) => rectangle(around(place[0].found[i], long), around(place[1].found[i], wide)));
    const keep = { wall: 0, way: 0 };
    if (rings.some((ring, i) => off(ring, keep) && !off(row[i].area.rings[0], keep))) continue;
    straight += row.length;
    const [n, m] = place.map(({ even }) => even.length),
      steps = place.map(({ even, step }) => even.slice(1).every((v, i) => v - even[i] < step + 1)); // no gap
    const single = courtsIn(row[0].kind, long, wide).length === 1;
    if (row.length > 1 && row.length === n * m && single && steps.every(Boolean)) {
      const [us, vs] = place.map(({ even, step }, k) => {
        const size = k ? wide : long,
          verge = even.length > 1 ? (step - size) / 2 : VERGE;
        return [even[0] - size / 2 - verge, even.at(-1) + size / 2 + verge];
      });
      const ring = rectangle(us, vs),
        [{ area }] = row;
      if (!off(ring, keep)) {
        area.rings = [ring];
        area.grid = { n, m, axis: [at.c, at.s] };
        bound(area, ring);
        for (const o of row.slice(1)) gone.add(o.area);
        continue;
      }
    }
    row.forEach(({ area }, i) => {
      area.rings = [rings[i]];
      bound(area, rings[i]);
    });
  }
  if (gone.size) areas.splice(0, areas.length, ...areas.filter((area) => !gone.has(area)));
  return straight;
}
