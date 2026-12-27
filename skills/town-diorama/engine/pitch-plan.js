import { COURTS, courtsIn, tagOf } from "./court-rows.js";
import { crosses, inscribe, odd, sizeOf, stadium, wrap } from "./plan-geometry.js";
import { noise } from "./region-facades.js";

// What the mapped sports grounds are: what the plan tells of them, see grounds.js, and by
// their outlines where it tells nothing. The close-up models of neighborhood.js and the painted map
// of pitch-paint.js both ask here, so that they agree.

const UNIT = 150; // metres
export const LANES = 9.5; // metres, the lanes of a running track together, on a large one
const SLACK = 3; // metres that a field may reach over the edge of the lanes around it
const TWIN = 0.75; // the same for what is mapped twice, with and without the verge around it
const FAN = 0.45; // share of a ground that a baseball field takes at least
const TURF = 0.35; // share of a track's ground from which a field in it is the one it surrounds

const SCHOOLS = new Set(["1", "2", "3"]), // levels whose yards are of sand
  YARD = 900 / UNIT ** 2, // from which a ground at such a school is its yard
  TRACKED = new Set(["running", "football", "hard"]); // tags of what may have lanes around it, or for wheels

const meet = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];
export const lanesOf = (width) => Math.min(LANES, width * 0.16);

/** From metres along and across a plot to the map. */
const spotOn = ({ x, z, c, s }) => ([u, v]) => [x + (u * c - v * s) / UNIT, z + (u * s + v * c) / UNIT];
const metresOf = ({ a, b }) => [2 * a * UNIT, 2 * b * UNIT];

/**
 * The share of its rectangle in which a running track fits into an outline, or 0 where there is
 * none: its ends are round, so that no corner of the rectangle belongs to it, or one that was
 * drawn roughly.
 */
export function trackIn(ring, whole) {
  const [L, W] = metresOf(whole),
    aspect = L / W;
  if (L < 85 || W < 40 || aspect <= 1.3 || aspect >= 3 || ring.length < 5) return 0;
  // Eight lanes of 400 m take 177 by 93 m. What is far larger is the whole ground of a stadium.
  if (L > 220 && W > 120) return 0;
  const spot = spotOn(whole);
  const holds = (p) => odd(ring, ...spot(p));
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [i * L * 0.475, j * W * 0.475]);
  if (corners.filter(holds).length > 1) return 0;
  for (let k = 0.96; k > 0.77; k -= 0.03) if (stadium(L * k, W * k, 8).every(holds)) return k;
  return 0;
}

/** Points in even rows all over a plot that lie within an outline, and at least its middle. */
function spotsIn(ring, whole, rows) {
  const [L, W] = metresOf(whole),
    spot = spotOn(whole);
  const list = [[0, 0]];
  for (let i = 1; i < rows; i++)
    for (let j = 1; j < rows; j++) list.push([(i / rows - 0.5) * L, (j / rows - 0.5) * W]);
  return list.map(spot).filter(([x, z]) => odd(ring, x, z));
}
/** The largest field in an outline that holds none around its middle, `least` metres wide, or null. */
export function fieldIn(ring, whole, least = 20) {
  const [L, W] = metresOf(whole),
    shape = Math.min(1.6, Math.max(1.3, L / W));
  let best = null;
  for (const [x, z] of spotsIn(ring, whole, 9))
    for (let wide = best ? best.b * 2 * UNIT + 1 : least; ; wide++) {
      const plot = { ...whole, x, z, a: (wide * shape) / 2 / UNIT, b: wide / 2 / UNIT };
      if (crosses(plot, ring)) break;
      best = plot;
    }
  return best;
}
/**
 * Where a baseball field fits best: the largest quarter of a circle in an outline, with some room
 * behind the home plate, as the square plot that baseball() in neighborhood.js takes, or null.
 */
export function diamondIn(ring, whole) {
  const DIRECTIONS = 24,
    BEHIND = 5.5; // metres
  let best = null;
  for (const [x, z] of spotsIn(ring, whole, 11))
    for (let k = 0; k < DIRECTIONS; k++) {
      const t = (k * 2 * Math.PI) / DIRECTIONS + Math.atan2(whole.s, whole.c),
        home = { x, z, c: Math.cos(t), s: Math.sin(t) },
        spot = spotOn(home);
      const holds = (p) => odd(ring, ...spot(p));
      for (let reach = best ? best.reach + 3 : 42; ; reach += 3) {
        const base = Math.min(27.4, reach / 2);
        const rim = [0, 1, 2, 3, 4, 5, 6].map((i) => [reach * Math.cos((i * Math.PI) / 12), reach * Math.sin((i * Math.PI) / 12)]);
        if (![[-BEHIND, -BEHIND], [base, -BEHIND], [-BEHIND, base], ...rim].every(holds)) break;
        const half = (reach + 9) / 2, // the plate lies 7 m from both edges
          [u, v] = spot([half - 7, half - 7]);
        best = { reach, plot: { ...home, x: u, z: v, a: half / UNIT, b: half / UNIT } };
      }
    }
  return best?.plot ?? null;
}

/** What a field without a tag is that is no running track, by its size in metres. `fill` is the
 * share of its rectangle that it covers and `n` chance. */
export function sportOf(L, W, fill, n) {
  const aspect = L / W;
  if (L > 220 && W > 120) return null;
  if (W >= 50 && aspect < 1.35 && fill < 0.9) return "baseball";
  if (W >= 31 && W <= 40 && aspect < 2.3 && n < 0.5) return "tennis";
  if (L >= 36 && W >= 16) return "football";
  if (L >= 32 && W >= 15) return "tennis";
  // Long and narrow ones are for foot volleyball or badminton, over a net.
  if (L >= 18 && W >= 10) return W < 12.5 && aspect > 1.6 ? "small" : "basketball";
  return L >= 9 && W >= 4.5 ? "small" : null;
}

/**
 * All pitches of a map, the larger first, so that a field lies on the track around it, as
 * { area, whole, fit, sport, courts, soil, track, host, holds, skip }. `whole` is the rectangle
 * around it and `fit` the one that its field takes in it, if any. `courts` are those on `fit`, see
 * courtsIn(). `track` is the share of `whole` that a track takes, and `soil` what lies inside: the
 * yards of schools are of "sand". `holds` are the grounds inside it. `skip` tells that another one
 * shows it: a field that does not fit between the lanes gives way to the one that is drawn there,
 * and what is mapped twice to its twin.
 */
export function planPitches(areas) {
  const all = areas
    .filter((a) => a.kind === "pitch")
    .map((area) => ({ area, size: sizeOf(area.rings[0]), whole: wrap(area.rings[0]), tag: tagOf(area), holds: [] }))
    .filter(({ whole, size }) => whole && size > 0)
    .sort((a, b) => b.size - a.size);
  const schools = areas.filter(({ kind, level }) => kind === "school" && SCHOOLS.has(level));
  all.forEach((pitch, i) => {
    const { area, area: { rings: [ring], box }, size, whole } = pitch,
      [L, W] = metresOf(whole);
    // Those around it. A track may be mapped as a ring, with this field in its hole.
    const around = all.slice(0, i).filter((o) =>
      !o.skip && meet(o.area.box, box) && odd(o.area.rings[0], whole.x, whole.z));
    // The lanes around a field are a ground of their own, however narrow.
    const twin = around.some((o) =>
      size > TWIN * o.size && (o.tag !== "running" || pitch.tag === "running")
        && Math.hypot(o.whole.x - whole.x, o.whole.z - whole.z) < 5 / UNIT);
    pitch.host = around.findLast((o) => o.size > size * 1.3 || (o.tag === "running" && !twin));
    const inTrack = pitch.host?.track,
      { tag } = pitch;
    pitch.soil = schools.some(({ rings: [outline] }) => odd(outline, whole.x, whole.z)) ? "sand" : "turf";
    pitch.track = inTrack || !(tag === undefined || TRACKED.has(tag)) ? 0 : trackIn(ring, whole);
    pitch.sport = pitch.track ? "track"
      : tag ? (tag === "lawn" ? null : tag)
      : pitch.soil === "sand" && (size > YARD || area.invented) ? "yard"
      : sportOf(L, W, size / (4 * whole.a * whole.b), noise(whole.x, whole.z));
    if (pitch.sport === "baseball") {
      pitch.fit = diamondIn(ring, whole);
      if (!pitch.fit) pitch.sport = tag ? null : "football"; // a cage to bat in has no diamond
    }
    pitch.fit ??= inscribe(whole, ring);
    if (["football", "yard"].includes(pitch.sport)) pitch.fit ??= fieldIn(ring, whole);
    if (pitch.sport in COURTS) pitch.fit ??= fieldIn(ring, whole, 6);
    if (pitch.fit && pitch.sport in COURTS) {
      const { a, b, c, s } = pitch.fit,
        { grid } = pitch.area; // of a row that is mapped court by court
      pitch.courts = courtsIn(pitch.sport, 2 * a * UNIT, 2 * b * UNIT, Math.abs(s),
        grid && { ...grid, turned: Math.abs(grid.axis[0] * c + grid.axis[1] * s) < 0.7 });
    }
    pitch.skip = twin || Boolean(inTrack && size > TURF * pitch.host.size && !between(ring, pitch.host));
    if (!pitch.skip) pitch.host?.holds.push(pitch);
  });
  for (const outfield of all) {
    const { sport, size, holds, whole: { a, b } } = outfield;
    if (sport !== "baseball" || outfield.tag) continue;
    // The bowl of a stadium is about as round, but has its field inside.
    if (holds.some((o) => o.sport === "football" && o.size > 0.15 * size)) outfield.sport = null;
    if (size > 0.75 * 4 * a * b) continue; // what bends around an infield covers less
    // Where the outfield of a ballpark is mapped apart from its infield, the parts show the field
    // themselves. No diamond belongs on the one, and no court on the others.
    const parts = all.filter((o) => o !== outfield && !o.host && o.size < 0.2 * size && on(outfield.whole, o.whole)),
      { area: { rings: [ring] }, whole, fit } = outfield;
    if (parts.some((o) => o.whole.a < 1.3 * o.whole.b)) for (const part of [outfield, ...parts]) part.sport = null;
    // What a diamond would leave empty for the most part is no fan, but say an L between houses.
    else if (Math.PI * (fit.a - 4.5 / UNIT) ** 2 < FAN * size)
      Object.assign(outfield, { sport: "football", fit: inscribe(whole, ring) ?? fieldIn(ring, whole) });
  }
  return all;
}
const on = ({ x, z, c, s, a, b }, { x: u, z: v }) =>
  Math.abs((u - x) * c + (v - z) * s) < a && Math.abs((v - z) * c - (u - x) * s) < b;
/** Whether an outline keeps to the turf inside the lanes of a track. */
function between(ring, { whole, track }) {
  const [L, W] = metresOf(whole).map((m) => m * track),
    band = 2 * (lanesOf(W) - SLACK);
  const turf = stadium(L - band, W - band, 12).map(spotOn(whole));
  return ring.filter(([x, z]) => odd(turf, x, z)).length >= ring.length * 0.9;
}

const plans = new WeakMap();
/** The plan of a map by area, made once. */
export function pitchesOf(map) {
  if (!plans.has(map)) plans.set(map, new Map(planPitches(map.areas).map((p) => [p.area, p])));
  return plans.get(map);
}
