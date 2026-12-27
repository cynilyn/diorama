import { shopEntrances } from "#town/places.js";
import { alike, crossingDepth, isMajor, isRamp } from "./road-flow.js";
import { pavementOf } from "./road-metres.js";
import { toVerge } from "./country-verges.js";

// How high the pavements of the regional map stand above the ground: one profile for
// the kerbs of the map, the ground of a walk and whatever stands on a pavement. Pure
// numbers, without a scene.
//
// Places and crossings are in units of the map, as in road-paint.js. Segments are those
// of indexStreets() in walk-paving.js, which hold metres. Heights are real metres, not
// yet exaggerated: multiply by VERTICAL of walk-path.js for units.

// Per unit of the map. Not imported, as walk-path.js may well want this file.
const METRES = 150;
/** Metres from the carriageway to the top of a full kerb. */
export const RISE = 0.15;
/** Metres along which a pavement comes down: 1 in 16, nowhere steeper than 1 in 10. */
export const RUN = 2.4;
const EPS = 0.005; // metres; positions may have been through a Float32Array
const LANDING = 0.5; // metres kept level beside lanes and tracks. Beside streets it is the whole corner of two pavements
const TWIN = 32; // metres between the two directions of a divided road, at most
const LINE = 25; // metres along a street that count as the same one
const CELL = 40; // metres
const DRIVEWAY = 1.5; // metres that the sides of retail-driveways.js spread, and a little
const DRIVEWAY_REACH = 12; // metres from the lot to the kerb, at most

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
/** 0 to 1 over the length of a ramp. */
function ramp(q) {
  if (q <= 0) return 0;
  if (q >= RUN) return 1;
  const t = q / RUN;
  return t * t * (3 - 2 * t);
}
const key = (i, j) => (i + 32768) * 65536 + j + 32768;
const cell = (n) => Math.floor(n / CELL);
function put(cells, item, x0, x1, z0, z1) {
  for (let i = cell(x0); i <= cell(x1); i++)
    for (let j = cell(z0); j <= cell(z1); j++) {
      const k = key(i, j),
        list = cells.get(k);
      if (list) list.push(item);
      else cells.set(k, [item]);
    }
}

// Widths follow from the kind, as in indexStreets(), so that shorter segments do as well.
const closed = new Set(["rail", "runway"]);
const level = new Set(["motorway", "service", ...closed]);
/** Only surface streets have a raised pavement. Ramps are 7 m wide, see region.js. */
const raised = (seg) => !level.has(seg.kind) && !isRamp(seg) && !seg.road?.bridge;

const driveways = shopEntrances.map(({ ends: [a, b], out }) => {
  const wide = Math.hypot(b[0] - a[0], b[1] - a[1]) * METRES;
  return {
    x: a[0] * METRES, z: a[1] * METRES, wide,
    ux: ((b[0] - a[0]) * METRES) / wide,
    uz: ((b[1] - a[1]) * METRES) / wide,
    ox: out[0], oz: out[1],
  };
});
const drivewayCells = new Map(); // the few places that have to look at one
for (const o of driveways) {
  // The corners of all that its ramps reach, and a metre to spare.
  const det = o.ux * o.oz - o.uz * o.ox,
    more = RUN + 1,
    xs = [],
    zs = [];
  for (const s of [-DRIVEWAY - more, o.wide + DRIVEWAY + more])
    for (const d of [-more, DRIVEWAY_REACH + more]) {
      xs.push(o.x + (s * o.oz - d * o.uz) / det);
      zs.push(o.z + (d * o.ux - s * o.ox) / det);
    }
  put(drivewayCells, o, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs));
}
/** 0 to 1 over a ramp around a corner. Math.hypot() is slow, and seldom needed. */
function rampAround(a, b) {
  if (a >= RUN || b >= RUN) return 1;
  return ramp(a === 0 ? b : b === 0 ? a : Math.hypot(a, b));
}

/**
 * The profile for many places. `segments` has to hold every street within some 40 m of
 * them; neither list may change afterwards. Returns (x, z) => metres above the ground.
 */
export function makeWalkwayHeight(segments, crossings = []) {
  const streets = new Map(),
    zebras = new Map(),
    ends = new Map(); // of the streets with a pavement, by their place
  const endKey = (x, z) => Math.round(x * 10) + "," + Math.round(z * 10);

  for (const seg of segments) {
    if (seg.kind === "path") continue; // footpaths lie level
    const { ax, az, bx, bz, ux, uz, l } = seg;
    const item = {
      seg, ax, az, bx, bz, ux, uz, l,
      half: closed.has(seg.kind) ? Math.max(4.5, seg.w / 2) : seg.w / 2,
      host: raised(seg),
      wide: pavementOf(seg),
      links: [undefined, undefined], // the street that goes on at the start and the end
      line: null, stops: null, twins: null, // see survey()
    };
    const reach = item.half + Math.max(item.wide, LANDING) + RUN;
    put(
      streets, item,
      Math.min(ax, bx) - reach, Math.max(ax, bx) + reach,
      Math.min(az, bz) - reach, Math.max(az, bz) + reach,
    );
    if (!item.host) continue;
    for (const end of [0, 1]) {
      const k = end ? endKey(bx, bz) : endKey(ax, az),
        there = ends.get(k);
      if (there) there.push({ item, end });
      else ends.set(k, [{ item, end }]);
    }
  }

  /* ---------- What a street meets, found when it is first asked for ---------- */

  /** The best way on from an end of a street, or null. */
  function onward(item, end) {
    const { seg, ux, uz } = item,
      way = end ? 1 : -1;
    let best = null,
      most = 0.5;
    const place = end ? endKey(item.bx, item.bz) : endKey(item.ax, item.az);
    for (const o of ends.get(place)) {
      if (o.item === item) continue;
      const other = o.item.seg;
      if (
        seg.road && other.road === seg.road && o.end !== end &&
        // Without `from`, metres from the start of the road, the shared point has to do.
        !(Math.abs(end ? other.from - seg.from - seg.l : seg.from - other.from - other.l) >= 0.01)
      )
        return o;
      const straight = way * (o.end ? -1 : 1) * (ux * o.item.ux + uz * o.item.uz);
      const score = straight - Math.abs(other.w - seg.w) * 0.02;
      if (straight <= 0.5 || score <= most) continue;
      most = score;
      best = o;
    }
    return best;
  }
  /** The same, but only if that street goes on here as well: no side street does. */
  function link(item, end) {
    if (item.links[end] !== undefined) return item.links[end];
    const next = onward(item, end),
      back = next && onward(next.item, next.end);
    return (item.links[end] = back?.item === item && back.end === end ? next : null);
  }
  function survey(item) {
    item.line = new Set([item]);
    item.stops = [];
    for (const end of [0, 1]) {
      let at = { item, end },
        gone = 0;
      while (gone < LINE) {
        const next = link(at.item, at.end);
        if (!next) {
          // Where the pavement ends, and the direction that leads there.
          const { ax, az, bx, bz, ux, uz } = at.item,
            way = at.end ? 1 : -1;
          // On a paved bridge it goes on, see paveBridges().
          const on = at.item.seg.road?.on?.some(([x, z]) => Math.hypot(x - (at.end ? bx : ax), z - (at.end ? bz : az)) < 0.2);
          if (gone < RUN && !on)
            item.stops.push({ x: at.end ? bx : ax, z: at.end ? bz : az, ux: ux * way, uz: uz * way });
          break;
        }
        if (item.line.has(next.item)) break;
        item.line.add(next.item);
        gone += next.item.l;
        at = { item: next.item, end: 1 - next.end };
      }
    }
    // The other carriageway of a divided road, by the rules of road-paint.js.
    const twins = new Set(),
      { seg, ax, az, bx, bz, ux, uz } = item;
    if (isMajor(seg))
      for (let i = cell(Math.min(ax, bx) - TWIN); i <= cell(Math.max(ax, bx) + TWIN); i++)
        for (let j = cell(Math.min(az, bz) - TWIN); j <= cell(Math.max(az, bz) + TWIN); j++)
          for (const o of streets.get(key(i, j)) ?? [])
            if (
              alike(o.seg, seg) && !item.line.has(o) &&
              (!seg.road || o.seg.road !== seg.road) &&
              Math.abs(ux * o.ux + uz * o.uz) >= 0.97
            )
              twins.add(o);
    item.twins = [...twins];
  }

  /* ---------- Crossings ---------- */

  for (const [u, v] of crossings) {
    const x = u * METRES,
      z = v * METRES;
    const found = [];
    for (const o of streets.get(key(cell(x), cell(z))) ?? []) {
      if (closed.has(o.seg.kind)) continue;
      const t = clamp((x - o.ax) * o.ux + (z - o.az) * o.uz, 0, o.l);
      const fx = o.ax + o.ux * t,
        fz = o.az + o.uz * t,
        d = Math.hypot(x - fx, z - fz);
      if (d < o.half + Math.max(o.wide, LANDING)) found.push({ o, x: fx, z: fz, score: d - o.seg.w * 0.1 });
    }
    const least = Math.min(...found.map(({ score }) => score));
    for (const { o, x: fx, z: fz, score } of found) {
      // At a bend both parts of the street are equally close.
      if (score > least + 0.05) continue;
      const zebra = {
        x: fx, z: fz, ux: o.ux, uz: o.uz,
        along: crossingDepth(o.seg) / 2 + 0.3,
        aside: o.half + o.wide,
      };
      const reach = Math.hypot(zebra.along, zebra.aside) + RUN;
      put(zebras, zebra, fx - reach, fx + reach, fz - reach, fz + reach);
    }
  }

  /* ---------- The profile ---------- */

  const close = [], // streets around the place, and the distances to their kerbs
    gaps = [];
  let count = 0; // of them; the lists keep their length, which saves allocations

  // What height() reads of the streets of a cell, side by side: most are too far away.
  const FIELDS = 7;
  const packed = new Map();
  function pack(k) {
    const items = streets.get(k);
    let found = null; // nothing rises where no street has a pavement
    if (items?.some((o) => o.host)) {
      const data = new Float64Array(items.length * FIELDS);
      items.forEach((o, i) => {
        const reach = o.half + Math.max(o.wide, LANDING) + RUN;
        data.set([o.ax, o.az, o.ux, o.uz, o.l, o.half, reach * reach], i * FIELDS);
      });
      found = { items, data, zebras: zebras.get(k) ?? none, driveways: drivewayCells.get(k) ?? none };
    }
    packed.set(k, found);
    return found;
  }
  let lastKey = NaN, // neighbours are mostly asked for one after the other
    last = null;

  /** The share of a full kerb at a place on the pavement of a street, or 0 beside it. */
  function shareOn(item, x, z) {
    const { ax, az, ux, uz, l, half, wide } = item;
    const dx = x - ax,
      dz = z - az,
      s = dx * ux + dz * uz,
      lateral = dz * ux - dx * uz;
    if (s < -EPS || s > l + EPS) {
      // Beyond an end only the wedge on the outside of a bend belongs to the pavement.
      const next = link(item, s < 0 ? 0 : 1);
      if (!next) return 0;
      const { item: o, end } = next,
        px = end ? o.bx : o.ax,
        pz = end ? o.bz : o.az;
      if (((x - px) * o.ux + (z - pz) * o.uz) * (end ? -1 : 1) > EPS) return 0;
    }
    if (!item.line) survey(item);
    const side = lateral < 0 ? -1 : 1;
    let share = item.seg.road?.verges ? ramp(toVerge(item.seg.road, side, item.seg.from + clamp(s, 0, l))) : 1;
    for (const stop of item.stops)
      share = Math.min(share, ramp((stop.x - x) * stop.ux + (stop.z - z) * stop.uz));
    for (const o of item.twins) {
      const t = (x - o.ax) * o.ux + (z - o.az) * o.uz,
        foot = clamp(t, 0, o.l),
        past = Math.abs(t - foot) - LANDING;
      if (past >= RUN) continue;
      const gap =
        side * ((o.az + o.uz * foot - az) * ux - (o.ax + o.ux * foot - ax) * uz);
      if (gap <= 1 || gap >= TWIN) continue;
      share = Math.min(share, Math.max(ramp(past), ramp(gap - TWIN + RUN)));
    }
    for (let i = 0; i < count && share > 0; i++) {
      const o = close[i],
        past = gaps[i] - (o.host ? o.wide : LANDING);
      if (past >= RUN) continue;
      // Only what opens this side of the street: nothing happens across from a mouth.
      const p = side * ((o.az - az) * ux - (o.ax - ax) * uz),
        q = side * ((o.bz - az) * ux - (o.bx - ax) * uz);
      if (Math.max(p, q) < 0.5 || Math.min(p, q) - o.half > half + wide) continue;
      if (!item.line.has(o)) share = Math.min(share, ramp(past));
    }
    return share;
  }

  return function height(u, v) {
    const x = u * METRES,
      z = v * METRES;
    const k = key(cell(x), cell(z));
    if (k !== lastKey) {
      last = packed.get(k);
      if (last === undefined) last = pack(k);
      lastKey = k;
    }
    if (!last) return 0;
    const { items, data } = last;
    count = 0;
    let beside = false;
    for (let i = 0, at = 0; i < items.length; i++, at += FIELDS) {
      const dx = x - data[at],
        dz = z - data[at + 1],
        ux = data[at + 2],
        uz = data[at + 3],
        l = data[at + 4];
      let t = dx * ux + dz * uz;
      if (t < 0) t = 0;
      else if (t > l) t = l;
      const ex = dx - ux * t,
        ez = dz - uz * t;
      const square = ex * ex + ez * ez;
      if (square > data[at + 6]) continue;
      const gap = Math.sqrt(square) - data[at + 5];
      if (gap < -EPS) return 0; // on a carriageway or on tracks
      const o = items[i];
      close[count] = o;
      gaps[count++] = gap;
      if (gap <= o.wide + EPS && o.host) beside = true;
    }
    if (!beside) return 0;

    let share = 0;
    for (let i = 0; i < count && share < 1; i++)
      if (gaps[i] <= close[i].wide + EPS && close[i].host)
        share = Math.max(share, shareOn(close[i], x, z));
    if (!share) return 0;
    for (const o of last.zebras) {
      const dx = x - o.x,
        dz = z - o.z;
      const s = Math.max(0, Math.abs(dx * o.ux + dz * o.uz) - o.along),
        t = Math.max(0, Math.abs(dz * o.ux - dx * o.uz) - o.aside);
      share = Math.min(share, rampAround(s, t));
    }
    for (const o of last.driveways) {
      const dx = x - o.x,
        dz = z - o.z;
      const s = dx * o.ux + dz * o.uz,
        d = dx * o.ox + dz * o.oz;
      const beyond = Math.max(-DRIVEWAY - s, s - o.wide - DRIVEWAY, 0),
        off = Math.max(-d, d - DRIVEWAY_REACH, 0);
      share = Math.min(share, rampAround(beyond, off));
    }
    return share < 1e-6 ? 0 : RISE * share; // nothing left of rounding on a landing
  };
}

const none = [];
const profiles = new WeakMap(); // by the list of segments, then by that of crossings
/**
 * Metres that the pavement rises above the ground at x, z; 0 beside pavements. Calls
 * with the same two lists share one profile. near() of indexStreets() makes a new list
 * every time, so keep that list, or use makeWalkwayHeight(), for more than a few places.
 */
export function walkwayHeight(x, z, segments, crossings = none) {
  let known = profiles.get(segments);
  if (!known) profiles.set(segments, (known = new WeakMap()));
  let height = known.get(crossings);
  if (!height) known.set(crossings, (height = makeWalkwayHeight(segments, crossings)));
  return height(x, z);
}
