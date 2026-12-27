import { hongKong } from "./city-style.js";
import * as T from "three";
import {
  createHeights, drivewayRanges, facesOf, SLOPES, stationsOf, VERTICAL, weldFaces, weldTops,
} from "./curb-geometry.js";
import { LIFTS } from "./deck-ends.js";
import { D_ASPHALT, D_PAVEMENT } from "./d-street.js";
import { shopViews } from "#town/places.js";
import { PIT_EDGE } from "./terrain-cuts.js";
import { edges as creases } from "./terrain-grid.js";
import { pavementOf } from "./road-metres.js";
import { european } from "./theme.js";
import { alike, isMajor, isRamp, isStreet, lanesEachWay, lanesOfOneWay, travelOf } from "./road-flow.js";

// Lane markings, kerbs and pavements of the regional close-up, as pieces in the mesh of
// a chunk: no draw call, no texture and nothing per frame. The painted map underneath
// has texels of more than a metre, too coarse for a line. Pavements stand a kerb above
// the road, by the profile of sidewalk-profile.js, with a granite face toward it.
//
// On a walk, walk-paving.js covers the streets nearby. These pieces lie below it, so
// that they only show where its paving has faded out.

const METRES = 150; // per unit
export const ROAD_LIFT = 0.0002; // units; the paving of a walk starts at 0.00035
const DECK_LIFT = 0.0015;
/** What paint keeps above a road or deck: no step may show in the lines where one goes on in the other. */
function liftOn({ deck, road }, x, z) {
  if (!deck) return ROAD_LIFT;
  if (!road?.seat) return DECK_LIFT;
  // Along the deck: its edges are as far from its end as its middle is.
  const { p } = road,
    off = Math.min(...[[p[0], p[1]], [p.at(-1), p.at(-2)]].map(([[a, b], [u, v]]) =>
      Math.abs(((x - a) * (u - a) + (z - b) * (v - b)) / Math.hypot(u - a, v - b))));
  return ROAD_LIFT + (DECK_LIFT - ROAD_LIFT) * Math.min(1, off / LIFTS);
}
// The face of a kerb ends level with the paving of a walk, so that no slit is left below.
export const FACE_LIFT = 0.00035;
/** Code of the `facade` attribute: dissolves into the tone in `span` far away. */
export const ROAD = -5;
/**
 * Most vertices of a chunk. Dense chunks get plainer pavements, and if even those are too
 * many, side streets here and there stay level: never half a street, nor a whole area.
 * Phones then also leave the dashes of some roads out before a major street goes level.
 */
export const ROAD_BUDGET = { desktop: 62000, compact: 20000 };
const LANE_ROOM = 2000; // of these, kept near a shortcut for the kerbs before its shops
// With less than this part left beside the lane paint, a phone tries plain ribbons first.
const CROWDED = 0.6;
// Layers: lane paint is 0 to 2. A ribbon is the plain form of a kerb and its pavement,
// one top with a granite face, and takes the place of both.
const MAIN_KERB = 3,
  MAIN_PAVEMENT = 4,
  SIDE_KERB = 5,
  SIDE_PAVEMENT = 6,
  MAIN_RIBBON = 7,
  SIDE_RIBBON = 8,
  LANE_KERB = 9;
const KERB = 0.35, // metres
  EDGE = 0.55, // from the kerb to the edge line, as in walk-paving.js
  CROSSING = 6.5, // metres kept free on both sides of a crossing
  STUB = 4, // metres; shorter paint between two openings is left out
  BEVEL = 0.3; // metres cut off the corner of a kerb at a junction
// Metres that a piece may stray from the profile, and the length of the kerbstones that
// can be told apart before the shops of a shortcut.
const TOLERANCE = { desktop: 0.008, compact: 0.02 },
  STONE = { desktop: 2, compact: 5 };
const RIBBON_TOLERANCE = 0.03, // the same for ribbons, on slopes
  RIBBON_EXACT = 0.01, // and where they are level or at their full height
  LEVEL = 0.004; // metres; what is lower does not stand up
// Radians that a street may turn along one ribbon, whose pavers all lie the same way.
const BEND = 0.14;
const QUARTERS = 4; // parts of a chunk, each way, that take turns when room is short

/** Carriageways by kind, shared with the painted map. */
export const asphalt = D_ASPHALT;
export const pavementTone = hongKong ? "#c49a87" : D_PAVEMENT;

const color = (hex) => new T.Color(hex);
const spanOf = ({ r, g, b }) => [r, g, b].map((n) => Math.round(n * 65535)).concat(0);
const YELLOW = color("#e6b640"),
  KERB_LINE = color("#ffca38"),
  WHITE = color("#fbfaf5"),
  CENTRE_LINE = hongKong ? WHITE.clone() : YELLOW,
  BLUE = color("#2f6fc4"), // of bus lanes
  KERBSTONE = color("#a7a59b"),
  PAVER = color(pavementTone),
  FACE = color("#bcb9ae"), // sawn granite, a little lighter as it stands upright
  BACK = color("#a39d8e");
// Neighbouring stones differ a little, so that their joints show without any lines.
const shades = (tone) => [1, 0.93, 1.05].map((n) => tone.clone().multiplyScalar(n));
const STONES = shades(KERBSTONE),
  FACES = shades(FACE);
const under = Object.fromEntries(
  Object.entries(asphalt).map(([kind, hex]) => [kind, spanOf(color(hex))]),
);
const underPavement = spanOf(PAVER),
  underDeck = spanOf(color("#7a8685"));

/** Metres around the shop shortcuts within which service lanes have kerbs as well. */
export const LANE_REACH = 75;
/** The part of a segment close to a shop shortcut, as metres along it, or null. */
function shopStretch({ a, l, ux, uz }) {
  let from = Infinity,
    to = -Infinity;
  for (const { x, z } of shopViews) {
    const dx = (x - a[0]) * METRES,
      dz = (z - a[1]) * METRES;
    const s = dx * ux + dz * uz,
      half = Math.sqrt(Math.max(0, LANE_REACH ** 2 - (dz * ux - dx * uz) ** 2));
    if (!half || s + half <= 0 || s - half >= l * METRES) continue;
    // A segment that passes both places also keeps its kerbs on the short way between.
    from = Math.min(from, s - half);
    to = Math.max(to, s + half);
  }
  return from < to ? [from, to] : null;
}

/* ---------- Lines ---------- */

/** A road next to a segment, in metres along the segment and to its right. */
function relative(seg, o) {
  const at = ([x, z]) => {
    const dx = (x - seg.a[0]) * METRES,
      dz = (z - seg.a[1]) * METRES;
    return [dx * seg.ux + dz * seg.uz, dz * seg.ux - dx * seg.uz];
  };
  const [sa, ta] = at(o.a),
    [sb, tb] = at(o.b);
  const l = Math.hypot(sb - sa, tb - ta);
  return { o, sa, ta, sb, tb, l, us: (sb - sa) / l, ut: (tb - ta) / l };
}
/**
 * Where the line `t` metres to the right runs within `r` metres of a road, as [from,
 * to] or null. A round road reaches beyond its ends, like a stroke with round caps.
 */
export function covers({ sa, ta, sb, tb, l, us, ut }, t, r, round) {
  let low = -Infinity,
    high = Infinity;
  // Each limit has the form least < slope * s + offset < most.
  const limit = (slope, offset, least, most) => {
    if (Math.abs(slope) < 1e-9) {
      if (offset <= least || offset >= most) high = -Infinity;
      return;
    }
    const p = (least - offset) / slope,
      q = (most - offset) / slope;
    low = Math.max(low, Math.min(p, q));
    high = Math.min(high, Math.max(p, q));
  };
  limit(-ut, (t - ta) * us + sa * ut, -r, r);
  limit(us, (t - ta) * ut - sa * us, 0, l);
  let hit = low < high ? [low, high] : null;
  if (round)
    for (const [s, q] of [[sa, ta], [sb, tb]]) {
      const half = Math.sqrt(Math.max(0, r * r - (t - q) ** 2));
      if (half) hit = hit ? [Math.min(hit[0], s - half), Math.max(hit[1], s + half)] : [s - half, s + half];
    }
  return hit;
}
/** What is left of from..to without the cuts, in pieces of at least `least`. */
export function remaining(from, to, cuts, least = 1) {
  const free = [];
  let at = from;
  for (const [a, b] of cuts.filter(Boolean).sort((p, q) => p[0] - q[0])) {
    if (Math.min(a, to) - at >= least) free.push([at, Math.min(a, to)]);
    at = Math.max(at, b);
  }
  if (to - at >= least) free.push([at, to]);
  return free;
}

const ON = 0.6 / METRES; // units from the end of a road to the line of the one that it joins
/** Whether two carriageways of one direction part or join here, as where a bus lane ends. */
function merging(seg, { o, us }) {
  if (!alike(o, seg) || us * travelOf(seg) * travelOf(o) < 0.8) return false;
  // Whoever drew the map did not always give the other road a point there.
  const ends = ({ line }, { line: other }) =>
    [line[0].a, line.at(-1).b].some(([x, z]) =>
      other.some(({ a, l, ux, uz }) => {
        const t = Math.max(0, Math.min(l, (x - a[0]) * ux + (z - a[1]) * uz));
        return Math.hypot(a[0] + ux * t - x, a[1] + uz * t - z) < ON;
      }));
  return ends(seg, o) || ends(o, seg);
}
/** How a road beside or across a segment interrupts its paint: a radius, or null. */
function paintCut(seg, { o, sa, ta, sb, tb, us, joined }, edge) {
  if (o.kind === "rail") return { r: Math.max(4.5, o.w / 2) + 1, round: true };
  if (!isStreet(o)) return null;
  // An edge line only opens at the mouth of the street; it passes the far side.
  if (Math.abs(us) < 0.8) return edge ? { r: o.w / 2 + 1 } : { r: o.w / 2 + 4, round: true };
  const l = seg.l * METRES;
  const shared = Math.min(l, Math.max(sa, sb)) - Math.max(0, Math.min(sa, sb));
  if (shared < 1.5) return null; // the same street goes on under another number
  if (Math.max(Math.abs(ta), Math.abs(tb)) < 0.4)
    return o.rank < seg.rank ? { r: o.w / 2 } : null; // mapped twice, painted once
  // The other carriageway of a divided road.
  if (alike(o, seg) && Math.abs(us) > 0.97 && Math.abs(ta + tb) >= (seg.flow ? 6 : 10) && !joined)
    return null;
  // Slip roads and bus lanes end at the wider street, whose lanes go on.
  return o.w < seg.w && !edge ? null : { r: o.w / 2 };
}

/**
 * Everything on one segment as draw(layer, tone, base, from, to, ta, tb, half):
 * metres along the segment, then the middle of the strip to its right at both ends of
 * the segment, and half its width. Pavements come in both forms, of which only one may
 * be drawn: kerb and pavement, or a ribbon. Their strips also tell what shapes them:
 * - `side`, 1 on the right of the segment and -1 on its left;
 * - `kerb`, whether this is the kerb, and `back`, whether nothing raised lies behind it;
 * - `ribbon`, whether this is the plain form of both;
 * - `ranges`, the stretches of the segment in which its height may change;
 * - `stones`, the stretch in which single kerbstones show, or null;
 * - `cut`, whether something else cuts it off at its start and at its end.
 */
export function layRoad(index, seg, crossings, compact, draw) {
  const { a, b, w, kind } = seg;
  const deck = Boolean(seg.deck),
    lane = kind === "service";
  // Service lanes stay plain, except for their kerbs before the shops of a shortcut.
  const stretch = lane && !deck ? shopStretch(seg) : null;
  if (kind === "rail" || (lane && !stretch)) return;
  const l = seg.l * METRES,
    ramp = isRamp(seg) && !lane,
    major = isMajor(seg);
  if (!major && !ramp && !lane && deck) return;
  const others = [];
  for (const { seg: o } of index.near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, l / 2 + 24))
    // A bridge passes over what is below. Lanes of a car park often meet themselves.
    if (o !== seg && (lane || o.line !== seg.line) && Boolean(o.deck) === deck)
      others.push(relative(seg, o));
    // Kerbs and pavements end at the wall of a cutting beside them.
    else if (o.road?.sunk && !deck) others.push(relative(seg, { ...o, w: o.w + 2 * PIT_EDGE }));
  for (const other of others) other.joined = merging(seg, other);

  // Strips of neighbouring segments meet on the bisector of a bend.
  const from = (t) => t * seg.miter[0],
    to = (t) => l + t * seg.miter[1];
  const sidesOf = ([ta, tb], half) => [Math.min(ta, tb) - half, Math.max(ta, tb) + half];
  function strip(layer, tone, base, [ta, tb], half, cutsAt, dash, raised, beside) {
    const sides = sidesOf([ta, tb], half);
    const cuts = cutsAt(sides);
    const start = Math.min(...sides.map(from)),
      end = Math.max(...sides.map(to));
    // Leftovers between cuts are dropped, but not the short steps of a curve.
    for (const [s0, s1] of remaining(start, end, cuts, Math.min(1, (end - start) * 0.9))) {
      if (s0 > start + 1e-6 && s1 < end - 1e-6) {
        // Between two openings: no stray dab of paint, and no kerb without its pavement.
        if (layer < MAIN_KERB && s1 - s0 < STUB) continue;
        if (beside && !beside.some(([p, q]) => p < s1 && q > s0)) continue;
      }
      if (!dash) {
        const cut = raised && [s0 > start + 1e-6, s1 < end - 1e-6];
        draw(layer, tone, base, s0, s1, ta, tb, half, raised && { ...raised, cut });
        continue;
      }
      // Counted along the whole road, so that the rhythm survives its bends.
      const [on, period] = dash;
      for (let k = Math.floor((seg.dashes + s0) / period); k * period < seg.dashes + s1; k++) {
        const p = Math.max(s0, k * period - seg.dashes),
          q = Math.min(s1, k * period + on - seg.dashes);
        if (q - p > 0.3) draw(layer, tone, base, p, q, ta, tb, half);
      }
    }
  }

  const twin = major ? index.twin(seg, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) : null;
  const bus = Boolean(seg.flow?.bus),
    median = twin && !twin.alone ? -twin.travel : 0; // the side of the oncoming traffic
  if (major || ramp) {
    const base = under[kind] ?? underDeck;
    const zebras = [];
    for (const [x, z] of crossings) {
      const dx = (x - a[0]) * METRES,
        dz = (z - a[1]) * METRES;
      const s = dx * seg.ux + dz * seg.uz;
      if (s <= -CROSSING || s >= l + CROSSING || Math.abs(dz * seg.ux - dx * seg.uz) >= w / 2 + 2)
        continue;
      // One across the mouth of a side street leaves the lines of this road alone.
      const own = index.pick(x, z, 12, (o, d) => d - o.w * 0.1 + (o.deck ? 1 : 0))?.seg;
      if (own && own.line !== seg.line && Math.abs(own.ux * seg.ux + own.uz * seg.uz) < 0.8) continue;
      zebras.push([s - CROSSING, s + CROSSING]);
    }
    const cutting = (edge, middle) => {
      const blockers = others
        .map((other) => [other, paintCut(seg, other, edge || (middle && other.joined))])
        .filter(([, cut]) => cut);
      return (sides) => [
        ...zebras,
        ...blockers.flatMap(([other, { r, round }]) => sides.map((t) => covers(other, t, r, round))),
      ];
    };
    const inner = cutting(false),
      outer = cutting(true);
    const edges = seg.ends.map((wide) => wide / 2 - EDGE),
      dash = kind === "motorway" ? [10, 20] : compact ? [8, 22] : [3, 8];
    const fast = kind === "motorway" || ramp;
    if (twin) {
      // Lanes of one direction. The gap may change along the way.
      const gapAt = (p) => {
        const found = index.twin(seg, ...p);
        return found?.travel === twin.travel ? found.gap : twin.gap;
      };
      const middle = [gapAt(a), gapAt(b)].map((gap, i) => Math.min(seg.ends[i] / 2, gap / 2) - 0.45),
        left = -twin.travel;
      // A bus lane may join from the middle of the road, through this line.
      strip(0, twin.alone ? WHITE : CENTRE_LINE, base, middle.map((t) => t * left), 0.12, cutting(false, true));
      const lanes = lanesOfOneWay(seg);
      for (let i = 1; i < lanes; i++)
        strip(1, WHITE, base, middle.map((t, k) => left * (t - ((t + edges[k]) * i) / lanes)), 0.11, inner, dash);
      strip(2, bus ? BLUE : WHITE, base, edges.map((edge) => -left * edge), bus ? 0.12 : 0.1, outer);
    } else if (!european || lanesEachWay(seg) > 1) { // the setts of old European streets have no lines
      // Four lanes and more have a double line between the directions. Both lines end at
      // the same place, also where a street joins at an angle.
      const each = lanesEachWay(seg);
      if (!fast && each > 1 && !compact)
        for (const t of [-0.24, 0.24]) strip(0, european ? WHITE : CENTRE_LINE, base, [t, t], 0.1, () => inner([-0.34, 0.34]));
      else if (!fast) strip(0, CENTRE_LINE, base, [0, 0], 0.13, inner);
      const lanes = kind === "motorway" && !ramp ? [-w / 6, w / 6] : [-1, 1].flatMap((side) => Array.from({ length: each - 1 }, (_, i) => (side * w * (i + 1)) / 2 / each));
      for (const t of lanes) strip(1, WHITE, base, [t, t], 0.11, inner, dash);
      for (const side of [-1, 1]) strip(2, hongKong ? KERB_LINE : WHITE, base, edges.map((edge) => side * edge), 0.1, outer);
    }
  }

  // Kerbs stop wherever another carriageway begins, and pavements at its kerb: two
  // tones on one spot would flicker.
  if (deck || ramp || kind === "motorway") return;
  const open = (margin) => (sides) =>
    others.flatMap((other) => {
      const { kind, w } = other.o;
      const r = (kind === "rail" ? Math.max(4.5, w / 2) : w / 2) + margin;
      return sides.map((t) => covers(other, t, r));
    });
  if (lane) {
    // On the last layer, so that a full chunk gives these up before anything else.
    const ends = [[-Infinity, stretch[0]], [stretch[1], Infinity]],
      mouths = open(0);
    for (const t of [-(w + KERB) / 2, (w + KERB) / 2])
      strip(LANE_KERB, KERBSTONE, underPavement, [t, t], KERB / 2, (sides) => [...ends, ...mouths(sides)]);
    return;
  }

  // Where the profile may leave its full height: at crossings, driveways, whatever
  // opens the pavement, and the ends of the street and of the other carriageway.
  const level = drivewayRanges(seg);
  for (const [x, z] of crossings) {
    const dx = (x - a[0]) * METRES,
      dz = (z - a[1]) * METRES,
      s = dx * seg.ux + dz * seg.uz;
    if (s > -CROSSING && s < l + CROSSING && Math.abs(dz * seg.ux - dx * seg.uz) < w / 2 + 6)
      level.push([s - CROSSING, s + CROSSING]);
  }
  if (!seg.line[seg.k - 1]) level.push([0, SLOPES]);
  if (!seg.line[seg.k + 1]) level.push([l - SLOPES, l]);
  for (const { o, sa, sb, us } of others)
    if (alike(o, seg) && Math.abs(us) > 0.95)
      for (const s of [sa, sb]) level.push([s - SLOPES, s + SLOPES]);
  const stones = shopStretch(seg),
    pavement = pavementOf(seg);
  for (const side of [-1, 1]) {
    // Between two carriageways there is a kerb if there is room, but no pavement.
    if ((bus || side === median) && twin.gap < w + 1.5) continue;
    const kerb = side * (w / 2 + KERB / 2),
      walk = (side * (w + KERB + pavement)) / 2;
    const paved = side !== median && !bus;
    const ranges = others.flatMap((other) => {
      const r = Math.max(other.o.kind === "rail" ? 4.5 : 0, other.o.w / 2) + SLOPES;
      return [w / 2, w / 2 + pavement].map((t) => covers(other, side * t, r, true)).filter(Boolean);
    });
    // Grass takes the place of both in the open country.
    const verges = (seg.road?.verges?.[side] ?? []).map((run) => run.map((s) => s - seg.from)).filter(([s0, s1]) => s1 > 0 && s0 < l);
    const raised = { side, ranges: [...level, ...ranges, ...verges.flat().map((s) => [s - SLOPES, s + SLOPES])], stones };
    const mouths = (margin) => (sides) => [...open(margin)(sides), ...verges.map(([s0, s1]) => [s0 <= 0 ? -Infinity : s0, s1 >= l ? Infinity : s1])];
    // The pavement behind the kerb, as strip() will leave it.
    let behind = null;
    if (paved) {
      const sides = sidesOf([walk, walk], (pavement - KERB) / 2),
        start = Math.min(...sides.map(from)),
        end = Math.max(...sides.map(to));
      behind = remaining(start, end, mouths(KERB)(sides), Math.min(1, (end - start) * 0.9));
    }
    strip(
      major ? MAIN_KERB : SIDE_KERB, KERBSTONE, underPavement, [kerb, kerb], KERB / 2, mouths(0),
      null, { ...raised, kerb: true, back: !paved }, behind,
    );
    if (!paved) continue;
    strip(
      major ? MAIN_PAVEMENT : SIDE_PAVEMENT, PAVER, underPavement, [walk, walk],
      (pavement - KERB) / 2, mouths(KERB), null, { ...raised, kerb: false, back: true },
    );
    // It ends at the kerbs of other streets as well, which may not be ribbons.
    const whole = side * (w / 2 + pavement / 2);
    strip(
      major ? MAIN_RIBBON : SIDE_RIBBON, PAVER, underPavement, [whole, whole], pavement / 2,
      mouths(KERB), null, { ...raised, kerb: false, back: true, ribbon: true },
    );
  }
}

/* ---------- Pieces ---------- */

/** Cut a convex outline where f, linear in the plane, is 0: [below, above]. */
function split(outline, f) {
  const below = [],
    above = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length],
      u = f(p),
      v = f(q);
    if (u <= 0) below.push(p);
    if (u >= 0) above.push(p);
    if (u * v < 0) {
      const t = u / (u - v),
        cut = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      below.push(cut);
      above.push(cut);
    }
  });
  return [below, above];
}
const area = (a, b, c) => ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) / 2;
/** Without corners that add nothing. Null if too little is left. */
function tidy(outline) {
  let p = outline;
  for (let i = 0; i < p.length && p.length > 2; )
    if (area(p.at(i - 1), p[i], p[(i + 1) % p.length]) < 1e-9) {
      p = p.filter((_, k) => k !== i);
      i = 0;
    } else i++;
  return p.length > 2 ? p : null;
}
const FLAT = 0.0001; // units that a piece may stray from the ground, half of what it is lifted
/** Where a line from p to q leaves the ground most, as { off, crease }, among the edges that it passes. */
function strays(p, q, height, worst) {
  const [from, to] = [height(...p), height(...q)];
  for (const f of creases) {
    const [u, v] = [f(p), f(q)];
    if (Math.abs(v - u) < 1e-6) continue;
    for (let n = Math.ceil(Math.min(u, v) + 1e-6); n < Math.max(u, v) - 1e-6; n++) {
      const t = (n - u) / (v - u),
        off = Math.abs(height(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) - from - (to - from) * t);
      if (off > worst.off) worst = { off, crease: (r) => f(r) - n };
    }
  }
  return worst;
}
/**
 * Cut an outline at the edges of the terrain's triangles, so that every part lies on the ground. Where that
 * is as good as flat it stays whole: `height(x, z)` is its height in units.
 */
export function flatPieces(outline, height) {
  const done = [],
    open = [outline];
  while (open.length) {
    const p = tidy(open.pop());
    if (!p) continue;
    let worst = { off: FLAT, crease: null };
    for (let i = 0; i < p.length; i++) {
      worst = strays(p[i], p[(i + 1) % p.length], height, worst);
      if (i > 1 && i < p.length - 1) worst = strays(p[0], p[i], height, worst); // within the fan
    }
    const parts = worst.crease ? split(p, worst.crease).filter((part) => part.length > 2) : [];
    if (parts.length > 1) open.push(...parts.reverse());
    else done.push(p);
  }
  return done;
}

const SEGMENTS = 700, // of the roads of a chunk, laid out in one step
  STRIPS = 260; // cut in one step

/**
 * Add the paint, kerbs and pavements of a chunk to its close-up `batch`. `size` is
 * that of the chunk in units; everything is cut at its border, where the next chunk
 * goes on. Returns the number of vertices.
 */
export const addRoadPaint = (...args) => finish(roadPaintSteps(...args));
/** Run a generator to its end, and return what it returns. */
export function finish(steps) {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}
/** The same in steps, a generator that yields wherever the rest may wait for the next frame. */
export function* roadPaintSteps(batch, chunk, index, crossings, [wide, deep], compact = false) {
  const x0 = chunk.x,
    x1 = x0 + wide,
    z0 = chunk.z,
    z1 = z0 + deep;
  const near = ([x, z], margin) =>
    x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin;
  const zebras = crossings.filter((node) => near(node, 0.1));
  const borders = [([x]) => x0 - x, ([x]) => x - x1, ([, z]) => z0 - z, ([, z]) => z - z1];
  const layers = Array.from({ length: LANE_KERB + 1 }, () => []); // strips, not yet cut
  const device = compact ? "compact" : "desktop";
  const heightAt = createHeights(index, chunk, [wide, deep], crossings);
  // Where one side of a segment is divided: kerb and pavement alike, or its ribbon.
  const plans = new Map(),
    ribbonPlans = new Map();

  let laid = 0;
  for (const road of chunk.roads ?? []) {
    for (const seg of index.segments(road)) {
      const { a, b, ux, uz } = seg;
      if (
        Math.max(a[0], b[0]) < x0 - 0.1 || Math.min(a[0], b[0]) > x1 + 0.1 ||
        Math.max(a[1], b[1]) < z0 - 0.1 || Math.min(a[1], b[1]) > z1 + 0.1
      )
        continue;
      const l = seg.l * METRES,
        inner = seg.w / 2, // metres to the face of the kerb
        outer = inner + pavementOf(seg);
      const place = (s, t) => [a[0] + (ux * s - uz * t) / METRES, a[1] + (uz * s + ux * t) / METRES];
      const along = ([x, z]) => ((x - a[0]) * ux + (z - a[1]) * uz) * METRES,
        aside = ([x, z]) => ((z - a[1]) * ux - (x - a[0]) * uz) * METRES;
      /** Height of the pavement at a place, looked up just within its edges. */
      function height(s, t) {
        // Beyond an end, in the wedge of a bend, both segments look at the same spot.
        const end = Math.max(0, Math.min(l, s)),
          aim = Math.max(inner + 0.02, Math.min(outer - 0.02, Math.abs(t)));
        const k = aim / Math.hypot(s - end, t);
        return heightAt(...place(end + (s - end) * k, t * k));
      }
      /** Where to divide a strip, in metres along the segment. */
      function divisions({ side, ranges, stones, kerb, ribbon }, from, to) {
        const known = ribbon ? ribbonPlans : plans;
        let plan = known.get(ranges);
        if (!plan) {
          const sample = (s) => [height(s, side * inner), height(s, side * outer)];
          plan = ribbon
            ? stationsOf(ranges, 0, l, sample, RIBBON_TOLERANCE, RIBBON_EXACT)
            : stationsOf(ranges, 0, l, sample, TOLERANCE[device]);
          known.set(ranges, plan);
        }
        const places = [...plan];
        if (kerb && stones) {
          const step = STONE[device],
            last = Math.min(to, stones[1]);
          for (let k = Math.ceil(Math.max(from, stones[0]) / step); k * step < last; k++)
            if (plan.every((s) => Math.abs(s - k * step) > 0.4)) places.push(k * step);
        }
        return places.filter((s) => s > from + 0.05 && s < to - 0.05).sort((p, q) => p - q);
      }
      /** A piece of a raised strip with its heights and upright faces. */
      function raise({ side, kerb, back, ribbon, stones, cut }, from, to, p, piece) {
        const at = p.map((q) => [along(q), side * aside(q)]),
          h = at.map(([s, t]) => height(s, side * t));
        const same = (n, m) => Math.abs(n - m) < 1e-4;
        const both = (test) => (i, j) => test(at[i]) && test(at[j]);
        const road = both(([, t]) => same(t, inner)),
          first = both(([s]) => same(s, from)),
          last = both(([s]) => same(s, to)),
          bevelled = [
            both(([s, t]) => same(s - from + t - inner, BEVEL)),
            both(([s, t]) => same(to - s + t - inner, BEVEL)),
          ];
        const rear = both(([, t]) => same(t, kerb ? inner + KERB : outer));
        const s = at.reduce((sum, q) => sum + q[0], 0) / at.length;
        const shade =
          kerb && stones && s > stones[0] && s < stones[1]
            ? (((Math.floor(s / STONE[device]) * 5) % 3) + 3) % 3
            : 0;
        piece.h = h;
        if (kerb) piece.tone = STONES[shade];
        piece.faces = facesOf(p, h, (i, j) =>
          ((kerb || ribbon) && road(i, j)) ||
          (cut[0] && (first(i, j) || (kerb && bevelled[0](i, j)))) ||
          (cut[1] && (last(i, j) || (kerb && bevelled[1](i, j)))),
        );
        piece.shade = kerb ? FACES[shade] : FACE;
        if (back) piece.backs = facesOf(p, h, rear);
      }
      /** The flat pieces of a strip. */
      function cutStrip(tone, base, from, to, ta, tb, half, raised) {
        const corner = (s, side) => {
          const middle = ta + ((tb - ta) * Math.max(0, Math.min(l, s))) / l,
            t = middle + side * half;
          const at = Math.max(t * seg.miter[0], Math.min(l + t * seg.miter[1], s));
          return place(at, t);
        };
        let outline = [corner(from, 1), corner(to, 1), corner(to, -1), corner(from, -1)];
        const limits = [...borders];
        if (raised?.kerb && to - from > 4 * BEVEL) {
          const off = (p) => raised.side * aside(p) - inner - BEVEL;
          if (raised.cut[0]) limits.push((p) => from - along(p) - off(p));
          if (raised.cut[1]) limits.push((p) => along(p) - to - off(p));
        }
        for (const f of limits)
          if (outline.some((p) => f(p) > 0)) {
            [outline] = split(outline, f);
            if (outline.length < 3) return [];
          }
        outline = tidy(outline);
        if (!outline) return [];
        const parts = [],
          pieces = [];
        if (raised)
          for (const s of divisions(raised, from, to)) {
            const [before, after] = split(outline, (p) => along(p) - s);
            if (before.length > 2) parts.push(before);
            outline = after;
            if (outline.length < 3) break;
          }
        if (outline.length > 2) parts.push(outline);
        for (const p of seg.deck ? parts : parts.flatMap((part) => flatPieces(part, (x, z) => index.surface(seg, x, z)))) {
          const x = p.reduce((sum, q) => sum + q[0], 0) / p.length,
            z = p.reduce((sum, q) => sum + q[1], 0) / p.length;
          if (!seg.deck && index.built(x, z)) continue;
          const piece = { p, seg, tone, base };
          if (raised) raise(raised, from, to, p, piece);
          // On phones a ribbon leaves its level ends to the pavement of the painted map.
          if (compact && raised?.ribbon && Math.max(...piece.h) < LEVEL) continue;
          pieces.push(piece);
        }
        return pieces;
      }

      layRoad(index, seg, zebras, compact, (layer, tone, base, from, to, ta, tb, half, raised) => {
        let run;
        layers[layer].push({
          road, seg, raised,
          length: to - from,
          middle: place((from + to) / 2, (ta + tb) / 2),
          cut: () => cutStrip(tone, base, from, to, ta, tb, half, raised),
          /** Where a corner is: metres along the segment, and whether on the road's side. */
          spot: (q) => [along(q), Math.abs(aside(q)) < Math.abs(ta) - half + 0.001],
          // Cut when it is first asked for, as most chunks need only one form.
          get run() {
            return (run ??= runOf(this));
          },
        });
      });
      laid++;
    }
    if (laid > SEGMENTS) {
      laid = 0;
      yield;
    }
  }
  yield;

  let count = 0;
  const most = ROAD_BUDGET[device];
  const pushTops = ({ corners, fans }) => {
    const ids = corners.map(({ q: [x, z], h, piece: { seg, tone, base } }) =>
      batch.push(
        x, index.surface(seg, x, z) + liftOn(seg, x, z) + h * VERTICAL, z,
        0, 1, 0, tone, 0, 0, ROAD, base,
      ),
    );
    for (const fan of fans)
      for (let i = 2; i < fan.length; i++)
        batch.index.push(ids[fan[0]], ids[fan[i - 1]], ids[fan[i]]);
    count += corners.length;
  };
  const pushWalls = (seg, walls) => {
    for (const { nx, nz, posts, spans, shade } of walls) {
      const lows = posts.map(({ q: [x, z], h }) => {
        const y = index.surface(seg, x, z);
        const low = batch.push(x, y, z, nx, 0, nz, shade, 0, 0, ROAD, underPavement);
        const high = batch.push(
          x, y + FACE_LIFT + h * VERTICAL, z, nx, 0, nz, shade, 0, 0, ROAD, underPavement,
        );
        return [low, high];
      });
      for (const [i, j] of spans) {
        const [a, d] = lows[i],
          [b, c] = lows[j];
        batch.index.push(a, b, c, a, c, d);
      }
      count += posts.length * 2;
    }
  };

  // Lane paint first. Its pieces share their corners wherever they touch.
  const paintStyle = ({ seg, tone }) =>
    seg.deck ? `|${seg.rank}.${seg.k}` : `|${seg.kind}${tone === WHITE ? "w" : tone === BLUE ? "b" : "y"}`;
  const weldPaint = (strips) =>
    weldTops(strips.flatMap((strip) => (strip.pieces ??= strip.cut())), paintStyle);
  const sizeOf = (meshes) => meshes.reduce((sum, { corners }) => sum + corners.length, 0);
  let paint = [];
  for (const n of [0, 1, 2]) {
    const mesh = weldPaint(layers[n]);
    if (sizeOf([...paint, mesh]) > most) break;
    paint.push(mesh);
  }
  yield;

  // Pavements leave room for the kerbs of lanes wherever there might be any.
  const reach = LANE_REACH / METRES;
  const usable = most - (shopViews.some(({ x, z }) => near([x, z], reach)) ? LANE_ROOM : 0);
  let room = usable - sizeOf(paint);
  const fine = (n) => [...layers[n], ...layers[n + 1]];
  const [mainRibbons, sideRibbons] = [MAIN_RIBBON, SIDE_RIBBON].map((n) => joinRibbons(layers[n]));
  // Where not even the ribbons of the major streets fit, nothing finer will.
  const tight = () => compact && !allWithin(mainRibbons, room);
  const crowded = compact && room < most * CROWDED;
  if (crowded) yield* cutAhead(mainRibbons, room);
  let chosen = null;
  // From the finest form to the plainest.
  if (!crowded || !tight())
    for (const form of [
      [...fine(MAIN_KERB), ...fine(SIDE_KERB)],
      [...fine(MAIN_KERB), ...sideRibbons],
      [...mainRibbons, ...sideRibbons],
    ]) {
      yield* cutAhead(form, room);
      chosen = allWithin(form, room);
      if (chosen) break;
    }
  if (!chosen) {
    yield* cutAhead(mainRibbons);
    const thin = tight();
    if (thin) {
      // Middle and edge lines stay. Dashes and the edges of slip roads make way.
      const isSlip = ({ seg }) => isRamp(seg);
      const edges = layers[2].filter((strip) => !isSlip(strip)),
        slips = layers[2].filter(isSlip);
      const least = sizeOf([weldPaint(layers[0]), weldPaint(edges)]);
      if (least <= usable) {
        const optional = paintByRoad([...layers[1], ...slips], (strips) => sizeOf([weldPaint(strips)]));
        const kept = new Set(
          spread(optional, usable - least - costOf(mainRibbons), chunk, [wide, deep]).flatMap(({ parts }) => parts),
        );
        const isKept = (strip) => kept.has(strip);
        paint = [layers[0], layers[1].filter(isKept), [...edges, ...slips.filter(isKept)]].map(weldPaint);
        room = usable - sizeOf(paint);
      }
    }
    const main = spread(mainRibbons, room, chunk, [wide, deep]);
    if (!thin) yield* cutAhead(sideRibbons);
    // The paint has taken what was left, so side streets need not be tried.
    const side = thin ? [] : spread(sideRibbons, room - costOf(main), chunk, [wide, deep]);
    chosen = [...main, ...side];
  }
  yield;
  paint.forEach(pushTops);
  for (const { seg, run } of chosen) {
    run.tops.forEach(pushTops);
    pushWalls(seg, run.walls);
  }
  // The backs, away from the road, are the first thing to do without.
  const backs = chosen.reduce((sum, { run }) => sum + costOfWalls(run.backs), 0);
  if (costOf(chosen) + backs <= room) for (const { seg, run } of chosen) pushWalls(seg, run.backs);

  const lanes = layers[LANE_KERB];
  if (count + costOf(lanes) <= most) for (const { run } of lanes) run.tops.forEach(pushTops);
  return count;
}

/* ---------- What fits into a chunk ---------- */

const costOfWalls = (walls) => walls.reduce((sum, { posts }) => sum + posts.length * 2, 0);
const costOf = (strips) => strips.reduce((sum, { run }) => sum + run.cost, 0);

/** Strips of paint by their road, for spread(). */
function paintByRoad(strips, sizeOf) {
  const roads = new Map();
  for (const strip of strips) {
    if (!roads.has(strip.road)) roads.set(strip.road, []);
    roads.get(strip.road).push(strip);
  }
  return [...roads].map(([road, parts]) => ({
    road, parts,
    middle: [0, 1].map((k) => parts.reduce((sum, { middle }) => sum + middle[k], 0) / parts.length),
    run: { cost: sizeOf(parts) },
  }));
}

/** Ribbons that go on over the gentle bends of a street, given in the order of the map. */
function joinRibbons(strips) {
  const joined = [],
    open = new Map(); // the last ribbon of every road, by its side
  for (const strip of strips) {
    const { road, seg, raised } = strip;
    if (!open.has(road)) open.set(road, {});
    const sides = open.get(road),
      before = sides[raised.side],
      last = before?.parts.at(-1);
    if (
      last && last.seg.k === seg.k - 1 && !last.raised.cut[1] && !raised.cut[0] &&
      before.seg.ux * seg.ux + before.seg.uz * seg.uz >= Math.cos(BEND)
    ) {
      before.parts.push(strip);
      continue;
    }
    let run;
    const ribbon = {
      road, seg, middle: strip.middle, parts: [strip],
      get run() {
        return (run ??= runOf(...this.parts));
      },
    };
    sides[raised.side] = ribbon;
    joined.push(ribbon);
  }
  return joined;
}

/**
 * Strips one after the other, cut to pieces that share their corners: the tops, the faces
 * and the backs. The corners of a top go around it, along the street, as markPavement() of
 * sidewalk-finish.js takes the direction of the pattern from the longest edge.
 */
function runOf(...strips) {
  const pieces = strips.flatMap((strip, part) =>
      strip.cut().map((piece) => Object.assign(piece, { part, spot: strip.spot })),
    ),
    bend = strips.length > 1 ? BEND + 0.001 : undefined,
    tones = new Map(),
    shades = new Map();
  for (const piece of pieces) {
    if (!tones.has(piece.tone)) tones.set(piece.tone, []);
    tones.get(piece.tone).push(piece);
    if (!piece.faces?.length) continue;
    if (!shades.has(piece.shade)) shades.set(piece.shade, []);
    shades.get(piece.shade).push(...piece.faces);
  }
  const tops = [...tones.values()].map((group) => {
    const { corners, fans } = weldTops(group);
    const at = corners.map(({ q, piece }) => [...piece.spot(q), piece.part]);
    // Up along the road, and back down on the other side.
    const order = corners
      .map((_, i) => i)
      .sort((i, j) => {
        const [s, front, part] = at[i],
          [r, facing, other] = at[j];
        if (front !== facing) return facing - front;
        return (part - other || s - r) * (front ? 1 : -1);
      });
    const places = [];
    order.forEach((i, n) => (places[i] = n));
    return { corners: order.map((i) => corners[i]), fans: fans.map((fan) => fan.map((i) => places[i])) };
  });
  const walls = [...shades].flatMap(([shade, faces]) =>
    weldFaces(faces, bend).map((wall) => ({ ...wall, shade })),
  );
  const backs = weldFaces(pieces.flatMap((piece) => piece.backs ?? []), bend).map((wall) => ({
    ...wall, shade: BACK,
  }));
  const cost = tops.reduce((sum, { corners }) => sum + corners.length, 0) + costOfWalls(walls);
  return { tops, walls, backs, cost };
}

/** The strips if all of them fit, or null as soon as they do not. */
function allWithin(strips, room) {
  let left = room;
  for (const { run } of strips) if ((left -= run.cost) < 0) return null;
  return strips;
}

/** Cut strips a few at a time, no further than allWithin() looks at them with this `room`. */
function* cutAhead(strips, room = Infinity) {
  let left = room,
    fresh = 0;
  for (const strip of strips) {
    if (!strip.known) {
      strip.known = true;
      if (++fresh % STRIPS === 0) yield;
    }
    if ((left -= strip.run.cost) < 0) return;
  }
}

/**
 * Whole streets for as long as there is room. The quarter of the chunk that has got the
 * least so far is next, so that no part of the map goes without.
 */
function spread(strips, room, { x, z }, [wide, deep]) {
  const streets = new Map();
  for (const strip of strips) {
    if (!strip.run.cost) continue;
    if (!streets.has(strip.road)) streets.set(strip.road, []);
    streets.get(strip.road).push(strip);
  }
  const quarters = new Map();
  const part = (n, from, size) =>
    Math.max(0, Math.min(QUARTERS - 1, Math.floor(((n - from) / size) * QUARTERS)));
  for (const own of streets.values()) {
    const [u, v] = [0, 1].map((k) => own.reduce((sum, { middle }) => sum + middle[k], 0) / own.length);
    const k = part(u, x, wide) * QUARTERS + part(v, z, deep);
    if (!quarters.has(k)) quarters.set(k, { spent: 0, waiting: [] });
    const cost = costOf(own),
      metres = own.reduce((sum, { parts }) => sum + parts.reduce((n, { length }) => n + length, 0), 0);
    quarters.get(k).waiting.push({ own, cost, worth: metres / cost });
  }
  // Those with the longest kerbs for their vertices first.
  for (const { waiting } of quarters.values()) waiting.sort((p, q) => q.worth - p.worth);
  const taken = [];
  let left = room;
  for (let open = [...quarters.values()]; open.length; open = open.filter((q) => q.waiting.length)) {
    const next = open.reduce((p, q) => (q.spent < p.spent ? q : p));
    const { own, cost } = next.waiting.shift();
    if (cost > left) continue;
    left -= cost;
    next.spent += cost;
    taken.push(...own);
  }
  return taken;
}
