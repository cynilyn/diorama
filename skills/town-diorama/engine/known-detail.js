import * as T from "three";
import { FAMILY, footprint, withFamily } from "./building-types.js";
import { DRIVES, axisOf, horseshoe, middleOf, ownRoof, planFronts, roomIn, within } from "./known-places.js";
import { createCampus, LEAST } from "./known-campus.js";
import { createHospital } from "./known-hospital.js";
import { createHotel } from "./known-hotel.js";
import { createSchool, SCHOOL_COURT } from "./known-school.js";
import { createSmall, SMALL_COURTS } from "./known-small.js";
import { addGoods, footOf, ROOM } from "./shop-goods.js";
import { endDoor } from "./yard-stock.js";
import { goodsOf, street } from "./sign-words.js";
import { BUS_YARD, createTerminal, planBusYards, yardLamps } from "./known-terminal.js";
import { yardCover } from "./old-yards.js";
import { pavementOf } from "./road-metres.js";
import { FINISH } from "./roof-finish.js";

// Draws the known places of known-places.js by their sort. What gives a place its shape goes
// with the skyline, as a stadium must be one from afar too. Ways in, signs, steps and the like
// come with the close-up. All of it joins the mesh that the chunk has anyway, but for the names,
// which shop-signs.js writes. They are the invented ones of the plan, and nothing here is that of a brand.

/** Most vertices of the close-ups of the known places in a chunk, besides its old houses: all of these are drawn, with 850 each at most (a phone has 350). */
export const KNOWN_CAP = { desktop: 52000, compact: 9000 };
const SOLID = -1,
  LIT = -3, // glows at night, see buildingMaterial()
  CLOTH = -4; // glows softly in its own colour
const LIFT = 0.0022; // units of paving above the terrain, as in shop-pavement.js

const tone = (hex) => new T.Color(hex);
const C = {
  white: tone("#efeee8"), stone: tone("#cbc5b7"), pale: tone("#d9d4c7"), dark: tone("#3d464a"),
  glass: tone("#6f8790"), warm: tone("#e9d9b6"), steel: tone("#b9bfbe"), concrete: tone("#a7a7a0"),
  paving: tone("#bdb6a7"), paving2: tone("#aea797"), band: tone("#857c6e"), step: tone("#c9c3b4"),
  turf: tone("#4d8a45"), turf2: tone("#5a9850"), track: tone("#a5583f"), line: tone("#e8ebe4"),
  roofway: tone("#8c9190"), roofway2: tone("#858a8a"), loading: tone("#d9b04a"), green: tone("#4f9a78"), pad: tone("#4a7f63"), soil: tone("#6f6552"),
  timber: tone("#6b4a33"), door: tone("#c3a274"), rock: tone("#9b958a"), leaf: tone("#5d8a45"),
  post: tone("#7a4630"), paper: tone("#eee3c8"), gable: tone("#a5674a"), plaster: tone("#dcd8cc"),
  apron: tone("#b3b2aa"), apron2: tone("#aaa9a2"), tyre: tone("#24272a"), beacon: tone("#4f7296"), alarm: tone("#b63a30"), sand: tone("#cdb98c"),
};
const cloths = ["#a47f6c", "#b8a27a", "#7b949c", "#8c9a80", "#a39a8c"].map(tone);
// Seats of a stadium come in blocks of several colours, all of them bleached by the sun.
const seating = ["#a98279", "#8398a6", "#8fa08f", "#bdb193"].map(tone);
const awnings = ["#a8644f", "#c29a5a", "#5f8489", "#758a66"].map(tone);
/** What fills the back of a stall, seen as a whole. */
const shelves = ["#b08a5c", "#8a9a72", "#a8705a", "#c2ad82"].map(tone);
/** The bands of coaches, whose bodies are white. No firm's. */
const liveries = ["#4d7f86", "#b07a45", "#7c5a72", "#6f8a55", "#9a5a4c"].map(tone);
const noise = (x, z) => {
  const n = Math.sin(x * 91.7 + z * 247.3) * 24634.6345;
  return n - Math.floor(n);
};

const HALLWAY = 2.3; // half of the way into a market
const LAMP = 9; // metres along a market from one pool of light to the next
const STALL = 2; // metres that the cloth over a stall reaches. Half of the goods stand before it, or nobody would see them from above
/** What the stalls of a market sell of all that shop-goods.js can draw, and the plates on their cloths. */
const stallWords = street.market.filter((word) => ["fruit", "greens", "fish", "dry"].includes(goodsOf[word]?.[0])),
  stallPlates = [{ board: "#f3f1ea", ink: "#2f5d4a", shine: [0.4, 0.05] }, { board: "#f1e2b4", ink: "#8a3a2c", shine: [0.4, 0.05] }, { board: "#33506a", ink: "#f4f1e6", shine: [0.1, 0.7] }];

/** The outline, counter-clockwise as sidesOf() has it, moved `by` metres outwards. */
export function moved(pts, by, unit) {
  return pts.map((b, i) => {
    const a = pts[(i + pts.length - 1) % pts.length],
      c = pts[(i + 1) % pts.length],
      n = [[a, b], [b, c]].map(([p, q]) => {
        const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
        return [(q.y - p.y) / l, -(q.x - p.x) / l];
      }),
      k = Math.max(0.45, 1 + n[0][0] * n[1][0] + n[0][1] * n[1][1]);
    return new T.Vector2(b.x + ((n[0][0] + n[1][0]) * by) / k / unit, b.y + ((n[0][1] + n[1][1]) * by) / k / unit);
  });
}
/** Whether an outline still runs the way of `pts` along each of its walls. */
const sound = (pts, other) =>
  pts.every((a, i) => {
    const k = (i + 1) % pts.length;
    return (pts[k].x - a.x) * (other[k].x - other[i].x) + (pts[k].y - a.y) * (other[k].y - other[i].y) > 0;
  });

/** How far a point is from the line between two others. */
function gapTo([a, b], [c, d], x, z) {
  const [u, v] = [c - a, d - b],
    k = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
  return Math.hypot(a + u * k - x, b + v * k - z);
}

/** The plate of a name: board, letters and how much of each shines at night, as in sign-words.js. */
const plate = { board: "#f1efe8", ink: "#24384c", shine: [0.45, 0.05] };

export function createKnown(map, { ground, unit, vertical, seat, sidesOf, compact = false, names: placeNames = [] }) {
  planFronts(map, { sidesOf, unit });
  const known = map.buildings.filter((b) => b.known),
    courts = known.filter((b) => b.front && b.known.lead).map((b) => ({ ...b.front, building: b, ...courtOf(b) }));

  /** The paved ground before a front: half its width along the wall, and how deep it is. */
  function courtOf({ front: { length, free, street }, known: { kind } }) {
    const [wide, deep] = { civic: [26, 14], culture: [24, 14], campus: [16, 10], hotel: [14, 12], arena: [22, 14], school: SCHOOL_COURT, market: [60, 9], ...SMALL_COURTS }[kind] ?? [15, 9];
    return { half: Math.min(wide, length / 2 - 0.5), deep: DRIVES.has(kind) && street && free < 24 ? free : Math.min(deep, free) };
  }

  const inYard = yardCover(map.oldYards ?? [], unit);
  /** A number of its own for each building, from 0.05 to 0.95. */
  const seedOf = ({ p }) => 0.05 + 0.9 * noise(p[0][0], p[0][1]);

  // -------------------------------------------------------------- Drawing

  /** The walls of a building, among them that of its front itself, as sidesOf() makes new ones each time. */
  const wallsOf = ({ p, front }) => sidesOf(p).sides.map((o) => (front && o.a.x === front.side.a.x && o.a.y === front.side.a.y ? front.side : o));
  /** A point of the map `s` metres along a wall and `o` before it. */
  const at = ({ a, ux, uz, nx, nz }, s, o) => [a.x + (s * ux + o * nx) / unit, a.y + (s * uz + o * nz) / unit];
  function tools(batch, b) {
    const { foot, top, rise } = seat(b),
      crest = foot + rise * vertical,
      { pts } = sidesOf(b.p),
      sides = wallsOf(b),
      seed = seedOf(b);
    const up = (metres, base = crest) => base + metres * vertical;
    /** A block before a wall, from s0 to s1 along it, o0 to o1 before it and y0 to y1 above `base`. */
    function block(side, s0, s1, o0, o1, y0, y1, color, { top: lid = color, kind = SOLID, base = crest, ...look } = {}) {
      batch.add([at(side, s0, o0), at(side, s1, o0), at(side, s1, o1), at(side, s0, o1)],
        up(y0, base), up(y1, base), y1 - y0, color, lid, kind, look);
    }
    const glass = (more = {}) => ({ kind: 2 + seed, style: withFamily(2 << 3, FAMILY.glazed), top: C.steel, ...more });
    /** A flat face through points [x, y, z] of the map, seen from the side of `out`. `mark` is a finish, or the whole span of a wall. */
    function face(points, out, color, kind = SOLID, uv, mark = 0) {
      // From the diagonals, as the four corners of a slope may not lie in one plane.
      const [a, q, c, d = c] = points,
        u = c.map((v, i) => v - a[i]),
        v = d.map((w, i) => w - q[i]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        l = Math.hypot(...n) || 1,
        way = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 : 1,
        order = points.map((_, i) => i);
      if (way < 0) order.reverse();
      const [first] = order.map((i) =>
        batch.push(...points[i], (way * n[0]) / l, (way * n[1]) / l, (way * n[2]) / l, color, ...(uv?.[i] ?? [0, 0]), kind, Array.isArray(mark) ? mark : mark ? [0, 0, 0, mark] : undefined));
      for (let i = 2; i < order.length; i++) batch.index.push(first, first + i - 1, first + i);
    }
    /** An upright drum around a point of the map. */
    function drum(x, z, r, y0, y1, color, { n = 12, base = crest, ...look } = {}) {
      const ring = Array.from({ length: n }, (_, i) => [x + (r * Math.cos((i / n) * 2 * Math.PI)) / unit, z + (r * Math.sin((i / n) * 2 * Math.PI)) / unit]);
      batch.add(ring, up(y0, base), up(y1, base), y1 - y0, color, look.top ?? color, look.kind ?? SOLID);
    }
    /** A plate on posts before a wall, bright below at night. */
    function canopy(side, s0, s1, deep, y, base, { thick = 0.5, color = C.white, posts = 2, from = -0.1, inset = 0.8 } = {}) {
      block(side, s0, s1, from, deep, y, y + thick, color, { base });
      const q = [[s0, from], [s1, from], [s1, deep], [s0, deep]].map(([s, o]) => {
        const [x, z] = at(side, s, o);
        return [x, up(y, base) - 0.0004, z];
      });
      face(q, [0, -1, 0], C.warm, CLOTH);
      for (let i = 0; i < posts; i++) {
        const s = s0 + inset + ((s1 - s0 - 2 * inset) * (posts === 1 ? 0.5 : i / (posts - 1))),
          [x, z] = at(side, s, deep - inset);
        block(side, s - 0.2, s + 0.2, deep - inset - 0.2, deep - inset + 0.2, (ground(x, z) - base) / vertical - 0.3, y, C.steel, { base });
      }
    }
    // Metres below the highest ground around it at which its piers begin: on a slope as deep as its walls.
    const deep = Math.min(-2.6, (foot - crest) / vertical);
    return { b, batch, foot, top, crest, deep, pts, sides, seed, at, up, block, glass, face, drum, canopy, ground, metre: vertical, tall: (top - crest) / vertical };
  }
  /** The highest ground along a part of a front, on which its doors stand. */
  function levelOf(t, side, s, half) {
    return Math.max(...[-1, -0.5, 0, 0.5, 1].map((k) => ground(...t.at(side, s + k * half, 0.6))));
  }

  // ------------------------------------------------------- Common parts

  /** Glass doors between dark frames below a plate, all as wide as `half` to both sides. */
  function wayIn(t, { side, s, free }, { half = 6, tall = 4.4, deep = 4, color, posts = 2, wall = 0, lobby = free > 6 } = {}) {
    const base = levelOf(t, side, s, half),
      out = wall + (lobby ? 2.2 : 0.35); // a lobby stands proud where there is room
    t.block(side, s - half, s + half, -0.3, out, -0.4, tall, C.glass, t.glass({ base, top: C.pale }));
    // The doors themselves, which light the pavement at night.
    const doors = compact ? 1 : Math.max(1, Math.round(half / 3));
    for (let i = 0; i < doors; i++) {
      const m = s + (i - (doors - 1) / 2) * 3.4;
      t.block(side, m - 1.35, m + 1.35, out, out + 0.12, 0, 2.7, C.warm, { base, kind: LIT });
      if (!compact) for (const k of [-1.35, 0, 1.35]) t.block(side, m + k - 0.07, m + k + 0.07, out + 0.1, out + 0.2, 0, 2.8, C.dark, { base });
    }
    const reach = Math.min(out + deep, free - 0.4);
    if (reach > out + 0.8) t.canopy(side, s - half - 1, s + half + 1, reach, tall, base, { color, posts });
    return base;
  }
  /** Paving with a narrow dark band around it, laid over the terrain in pieces. */
  function court(t, { side, s, half, deep }) {
    if (deep < 3) return;
    const long = compact ? 6 : 3,
      band = Math.min(0.6, half / 2),
      /** Where the slabs between two places begin and end. */
      cuts = (from, to) => {
        const n = Math.max(1, Math.round((to - from) / long));
        return Array.from({ length: n + 1 }, (_, k) => from + ((to - from) * k) / n);
      },
      along = [s - half, ...cuts(s - half + band, s + half - band), s + half],
      out = [...cuts(0, deep - band), deep];
    for (let i = 0; i < along.length - 1; i++)
      for (let j = 0; j < out.length - 1; j++) {
        const [s0, s1, o0, o1] = [along[i], along[i + 1], out[j], out[j + 1]],
          rim = i === 0 || j === out.length - 2 || i === along.length - 2;
        t.face([[s0, o0], [s1, o0], [s1, o1], [s0, o1]].map(([u, o]) => {
          const [x, z] = t.at(side, u, o);
          return [x, ground(x, z) + LIFT, z];
        }), [0, 1, 0], rim ? C.band : (i + j) % 2 ? C.paving : C.paving2);
      }
  }
  /** Low walls of stone with shrubs in them, on both sides of the way in. */
  function planters(t, { side, s, half, deep }, shrubs, clear = 8, ways = [-1, 1]) {
    if (deep < 5 || half < clear + 3) return;
    for (const way of ways) {
      const [s0, s1] = [s + way * clear, s + way * (half - 1)].sort((a, b) => a - b),
        [o0, o1] = [deep * 0.45, deep * 0.45 + 1.8],
        base = ground(...t.at(side, (s0 + s1) / 2, o0));
      t.block(side, s0, s1, o0, o1, -0.4, 0.55, C.stone, { top: C.soil, base });
      for (let m = s0 + 0.8; m < s1 - 0.4; m += compact ? 2.6 : 1.5) {
        const [x, z] = t.at(side, m, (o0 + o1) / 2),
          own = noise(x, z);
        shrubs.push([x, base + 0.5 * vertical, z, (0.6 + 0.25 * own) / unit, C.leaf, own * 6.28, 0.85 + 0.3 * own]);
      }
    }
  }
  /** Poles with plain cloths. */
  function flags(t, { side, s, deep }, along, count = 3) {
    if (deep < 6) return;
    for (let i = 0; i < count; i++) {
      const m = s + along + i * 2.6,
        o = deep - 1.6,
        base = ground(...t.at(side, m, o));
      t.block(side, m - 0.07, m + 0.07, o - 0.07, o + 0.07, -0.3, 9.5, C.steel, { base });
      t.block(side, m + 0.07, m + 2, o - 0.02, o + 0.02, 7.9, 9.3, [C.white, cloths[2], cloths[3]][i % 3], { base, kind: CLOTH });
    }
  }
  /** Long cloths on a wall, on both sides of the way in, in the colour of the place and a pale one. */
  function banners(t, { side, s, length }, from, count, low, high) {
    if (high - low < 4) return;
    for (let i = 0; i < count; i++)
      for (const way of [-1, 1]) {
        const m = s + way * (from + i * 4.2);
        if (m < 2 || m > length - 2) continue;
        t.block(side, m - 0.9, m + 0.9, 0, 0.35, low, high, i % 2 ? cloths[Math.floor(t.seed * 5)] : t.b.tones.mark);
      }
  }
  /** A plate with the name of the place and a strip of colour, lit at night. */
  function sign(t, side, s, wide, y, out = 0.1, mark = t.b.tones.mark) {
    t.block(side, s - wide / 2, s + wide / 2, out, out + 0.35, y, y + 1.9, C.white, { kind: LIT });
    t.block(side, s + wide / 2 - 0.5, s + wide / 2, out + 0.34, out + 0.5, y, y + 1.9, mark);
    name(t, side, s - 0.25, wide - 0.9, y + 0.95, 1.7, out + 0.37);
  }
  /** The name of the place, for signsMesh(): its middle `s`, `y` and `out`, and the size of its plate in metres. */
  function name(t, side, s, wide, y, tall, out, look = plate, word = placeNames[t.b.known.place]) {
    t.names?.push({ a: [side.a.x, side.a.y], ux: side.ux, uz: side.uz, nx: side.nx, nz: side.nz, foot: t.crest, s, y, wide, tall, lip: out, word, look });
  }
  /** Bands around a building, `y0` to `y1` metres up, and `proud` of its walls. */
  function girdle(t, y0, y1, proud, color, look = {}) {
    const ring = moved(t.pts, proud, unit);
    if (!sound(t.pts, ring)) return;
    batchAdd(t, ring, y0, y1, color, look);
    if (proud >= 0.8) soffit(t, ring, y0, look.kind === LIT ? C.warm : color);
  }
  /** The lower side of what reaches over the walls, as people below look up at it. */
  function soffit(t, ring, y, color, base = t.crest) {
    const under = ({ x, y: z }) => [x, t.up(y, base), z];
    t.pts.forEach((a, i) => {
      const k = (i + 1) % t.pts.length;
      t.face([a, t.pts[k], ring[k], ring[i]].map(under), [0, -1, 0], color);
    });
  }
  const batchAdd = (t, ring, y0, y1, color, { kind = SOLID, top = color, base = t.crest, ...look } = {}) =>
    t.batch.add(ring.map(({ x, y }) => [x, y]), t.up(y0, base), t.up(y1, base), y1 - y0, color, top, kind, look);

  // ------------------------------------------------------ Walls without shops

  /** The gates of each kind, see gatesOf(): most of them, whether they are at the back end, and which walls they may be in. */
  const GATES = { bigbox: [6, false, 0.3], store: [3, false, -0.2], culture: [2, true, 0.3] };
  const YARD = 8; // metres before the gates that stay free for lorries
  /** Calls `draw(from, to, i, count)` for bays of about `wide` metres along a wall, and `pier(s)` between them. */
  function bays(l, wide, draw, pier) {
    const count = Math.max(1, Math.round(l / wide));
    for (let i = 0; i < count; i++) draw((i / count) * l, ((i + 1) / count) * l, i, count);
    for (let i = 0; i <= count; i++) pier(Math.min(l - 0.4, Math.max(0.4, (i / count) * l)));
  }
  /**
   * The walls of a hall besides its front: piers of stone on a plinth, the glass of the foyer around the
   * corner, and further back, where the stage and its rooms are, pairs of narrow windows.
   */
  function flanks(t) {
    const { front } = t.b,
      { wall } = t.b.tones,
      pale = wall.clone().lerp(C.white, 0.4),
      high = t.tall - 1;
    girdle(t, t.deep, 1.1, 0.22, C.stone);
    const gates = front && gatesOf(t, front);
    for (const side of t.sides) {
      const l = side.l * unit;
      if (side === front?.side || l < 9) continue;
      /** Whether a part of this wall is where the gates of the stage are. */
      const gate = (s0, s1) => gates?.side === side && s1 > gates.from - 0.2 && s0 < gates.to + 0.2;
      const near = (s) => {
        if (!front) return false;
        const [x, z] = t.at(side, s, 0),
          { a, nx, nz } = front.side;
        return ((x - a.x) * nx + (z - a.y) * nz) * unit > -13;
      };
      bays(l, compact ? 9 : 5, (from, to) => {
        const m = (from + to) / 2;
        if (near(m)) return t.block(side, from + 0.8, to - 0.8, 0, 0.16, 1.4, high - 2.2, C.glass, t.glass());
        for (const y of compact ? [high * 0.55] : [3.4, high * 0.36, high * 0.62].filter((y, i, all) => (!i || y > all[0] + 3) && (y > 6 || !gate(from, to))))
          for (const way of [-0.75, 0.75]) t.block(side, m + way - 0.28, m + way + 0.28, 0, 0.12, y, y + 2.3, C.glass, t.glass());
      }, (s) => t.block(side, s - 0.35, s + 0.35, -0.1, 0.5, gate(s - 0.35, s + 0.35) ? 5.8 : t.deep, high, pale));
    }
  }
  /** The walls of a large shop besides its front: a plinth, flat piers and between them in turn high windows, a panel in the colour of the shop and louvres. */
  function sheds(t) {
    const { front } = t.b,
      { wall, mark } = t.b.tones,
      dark = wall.clone().multiplyScalar(0.86),
      top = t.tall - 3.6; // below the band in the colour of the shop
    if (top < 6) return;
    girdle(t, t.deep, 0.9, 0.16, C.stone);
    const gates = front && gatesOf(t, front);
    for (const side of t.sides) {
      const l = side.l * unit;
      if (side === front?.side || l < 14) continue;
      bays(l, compact ? 14 : 8, (from, to, i) => {
        const m = (from + to) / 2,
          half = (to - from) / 2 - 0.9,
          low = gates?.side === side && to > gates.from && from < gates.to ? 6 : 1.8,
          sort = i % 4;
        if (sort === 1) {
          if (top - 0.7 > low + 2) t.block(side, m - half, m + half, 0, 0.14, Math.max(low, top - 6), top - 0.7, mark.clone().lerp(C.white, 0.06));
        } else if (sort === 3) for (let k = 0; k < (compact ? 1 : 3); k++) t.block(side, m - 1.3, m + 1.3, 0, 0.18, top - 1.3 - k * 0.6, top - 0.9 - k * 0.6, dark.clone().multiplyScalar(0.55));
        else t.block(side, m - half, m + half, 0, 0.12, top - 2.3, top - 0.8, C.glass, t.glass());
      }, (s) => t.block(side, s - 0.3, s + 0.3, -0.1, 0.3, gates?.side === side && s > gates.from - 0.5 && s < gates.to + 0.5 ? 5.8 : t.deep, top, dark));
    }
  }
  /** Steel doors for an emergency below a lamp, one for every 26 metres of the walls that have neither the way in nor gates. */
  function exits(t, front, gates) {
    for (const side of t.sides) {
      const l = side.l * unit;
      if (side === front.side || l < 12) continue;
      const count = Math.max(1, Math.round(l / 26));
      for (let i = 0; i < count; i++) {
        const s = ((i + 0.5) / count) * l + 2; // beside a pier, if there is one in the middle
        if (s > l - 2 || (gates?.side === side && s > gates.from - 1.5 && s < gates.to + 1.5)) continue;
        if (housed(...t.at(side, s, 1.2))) continue; // against the wall of a neighbour
        const base = levelOf(t, side, s, 0.9);
        t.block(side, s - 0.95, s + 0.95, 0, 0.24, -0.3, 2.45, C.dark, { base });
        t.block(side, s - 0.8, s + 0.8, 0.2, 0.3, 0, 2.2, C.steel, { base });
        t.block(side, s - 1.1, s + 1.1, 0, 1, 2.7, 2.82, C.steel, { base });
        t.block(side, s - 0.25, s + 0.25, 0.24, 0.36, 2.48, 2.64, C.warm, { base, kind: LIT });
      }
    }
  }
  /** The outside of a stadium up to `high` metres: concrete piers, gates between them, cloths above these and a parapet with flags. */
  function arcade(t, high) {
    const { mark } = t.b.tones,
      { front } = t.b,
      tints = [mark, mark.clone().lerp(C.white, 0.55), C.white, mark.clone().lerp(C.dark, 0.35)];
    let run = 0;
    for (const side of t.sides) {
      const l = side.l * unit;
      if (l < 4) continue;
      t.block(side, 0, l, -0.1, 0.7, high - 1.3, high + 0.9, C.pale);
      bays(l, compact ? 12 : 6.5, (from, to) => {
        const m = (from + to) / 2,
          half = (to - from) / 2 - 0.6;
        run++;
        if (side === front?.side && Math.abs(m - front.s) < 12) return;
        const base = levelOf(t, side, m, half);
        t.block(side, m - half, m + half, 0, 0.12, -0.6, 4 + (t.crest - base) / vertical, C.dark, { base });
        // Every third gate is open, and light falls out of it.
        if (run % 3 === 0) t.block(side, m - half * 0.5, m + half * 0.5, 0.1, 0.2, -0.6, 2.9, C.warm, { kind: LIT, base });
        else if (!compact) for (const k of [-0.5, 0, 0.5]) t.block(side, m + k * half - 0.06, m + k * half + 0.06, 0.1, 0.2, -0.6, 4, C.steel, { base });
        if (high > 11 && run % 4) t.block(side, m - half, m + half, 0, 0.3, 5.4, Math.min(high - 2.6, 11.5), tints[run % 4]);
      }, (s) => t.block(side, s - 0.4, s + 0.4, -0.1, 1.1, t.deep, high - 1.3, C.concrete));
      if (!compact && l > 10) {
        const s = l / 2;
        t.block(side, s - 0.07, s + 0.07, 0.2, 0.34, high, high + 6.4, C.steel);
        t.block(side, s + 0.07, s + 2, 0.25, 0.29, high + 4.9, high + 6.3, tints[run % 3]);
      }
    }
  }

  // ------------------------------------------------------------- Roofs

  /** Rings of an outline drawn together around its middle, or nothing if it bends too much. */
  function rings(pts, steps) {
    const [x, z] = middleOf(pts.map((q) => [q.x, q.y]));
    const round = pts.every((a, i) => {
      const c = pts[(i + 1) % pts.length];
      return (a.x - x) * (c.y - z) - (a.y - z) * (c.x - x) > 0;
    });
    return round ? steps.map((k) => pts.map((q) => [x + (q.x - x) * k, z + (q.y - z) * k])) : null;
  }
  /** A skin from ring to ring, each { p: [x, z][], y } in units of the map. */
  function skin(t, [first, ...rest], color, { mark = 0, out = 1, kind = SOLID, close = false, panels = false, rows = false, flow = false } = {}) {
    let down = 0,
      last = first;
    for (const next of rest) {
      const tint = Array.isArray(color) ? color[rest.indexOf(next) % color.length] : color,
        deep = Math.hypot(last.p[0][0] - next.p[0][0], last.p[0][1] - next.p[0][1]) * unit;
      let run = 0;
      last.p.forEach((a, i) => {
        const k = (i + 1) % last.p.length,
          l = Math.hypot(last.p[k][0] - a[0], last.p[k][1] - a[1]) * unit,
          [yl, yn] = [last, next].map(({ y }) => (Array.isArray(y) ? [y[i], y[k]] : [y, y])),
          // Along the wall wherever a point lies, so that lines on the skin run straight up from the wall.
          along = ([x, z]) => (((x - first.p[0][0]) * (last.p[k][0] - a[0]) + (z - first.p[0][1]) * (last.p[k][1] - a[1])) * unit * unit) / Math.max(l, 0.01);
        t.face([[a[0], yl[0], a[1]], [last.p[k][0], yl[1], last.p[k][1]], [next.p[k][0], yn[1], next.p[k][1]], [next.p[i][0], yn[0], next.p[i][1]]],
          // Upright skins look out of the ring, as up and down say nothing about them.
          [(last.p[k][1] - a[1]) * 0.05, out * (Math.max(l, 0.1) / unit), (a[0] - last.p[k][0]) * 0.05], panels && i % 2 ? tint.clone().multiplyScalar(0.93) : tint, kind,
          mark && (flow ? [[along(a), down], [along(last.p[k]), down], [along(next.p[k]), down + deep], [along(next.p[i]), down + deep]] : [[run, down], [run + l, down], [run + l, down + deep], [run, down + deep]]).map(([u, v]) => (rows ? [v * 0.7, 9] : [u, v])), mark);
        run += l;
      });
      down += deep;
      last = next;
    }
    if (close) {
      const y = Array.isArray(last.y) ? Math.max(...last.y) : last.y;
      const at = last.p.map(([x, z]) => t.batch.push(x, y, z, 0, 1, 0, Array.isArray(color) ? color[0] : color, 0, 0, SOLID));
      for (const [a, b, c] of T.ShapeUtils.triangulateShape(last.p.map(([x, z]) => new T.Vector2(x, z)), [])) t.batch.index.push(at[a], at[c], at[b]);
    }
  }
  /**
   * Seats that fall towards the field which an outline bends around, or nothing if it does not.
   * Such stands are open to the sky: the roof is that of the main stand on the other side.
   */
  function stands(t) {
    const bend = horseshoe(t.b.p, unit),
      { wall } = t.b.tones;
    if (!bend) return false;
    const deep = t.pts.map((q) => bend.depth([q.x, q.y])),
      foot = Math.min(12, Math.max(...deep) * 0.6), // metres behind the wall where the seats may end
      low = Math.max(3, t.tall * 0.25),
      level = (depth) => t.up(t.tall - (t.tall - low) * Math.min(1, depth / foot)),
      high = deep.map(level),
      [cx, cz] = middleOf(bend.hull);
    t.pts.forEach((a, i) => {
      const k = (i + 1) % t.pts.length,
        c = t.pts[k],
        l = Math.hypot(c.x - a.x, c.y - a.y) * unit,
        n = [((c.y - a.y) * unit) / l, 0, ((a.x - c.x) * unit) / l],
        span = [Math.round(l * 10), Math.round(t.tall * 10), t.b.clad, FINISH.clad],
        first = t.batch.push(a.x, t.foot, a.y, ...n, wall, 0, 0, SOLID, span);
      t.batch.push(a.x, high[i], a.y, ...n, wall, 0, (high[i] - t.foot) / vertical, SOLID, span);
      t.batch.push(c.x, high[k], c.y, ...n, wall, l, (high[k] - t.foot) / vertical, SOLID, span);
      t.batch.push(c.x, t.foot, c.y, ...n, wall, l, 0, SOLID, span);
      t.batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
    // The floor below the slope, which shows only where that leaves a gap.
    const slab = t.pts.map((q) => t.batch.push(q.x, t.up(low - 0.4), q.y, 0, 1, 0, C.concrete, 0, 0, SOLID));
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(t.pts, [])) t.batch.index.push(slab[a], slab[c], slab[b]);
    // Seats in blocks between stairs, with a walk halfway up. Rows show as the ribs of a sheet do.
    const long = compact ? 14 : 7,
      outer = t.sides.map((side) => bend.depth(t.at(side, (side.l * unit) / 2, 0)) < 2);
    let run = 0;
    t.sides.forEach((side, i) => {
      const l = side.l * unit;
      if (!outer[i] || l < 2) return;
      // Where the wall bends, both blocks at the corner end on the line between them.
      const inward = [-1, 1].map((way) => {
        const k = (i + way + t.sides.length) % t.sides.length,
          next = t.sides[k],
          same = outer[k] && next.nx * side.nx + next.nz * side.nz > 0.5 ? next : side,
          [x, z] = [side.nx + same.nx, side.nz + same.nz],
          half = x * side.nx + z * side.nz;
        return [-x / half, -z / half];
      });
      const count = Math.max(1, Math.round(l / long));
      // Outside, a dark walk below the seats runs behind the piers that carry them.
      t.block(side, 0, l, -0.1, 0.25, t.tall * 0.3, t.tall * 0.48, C.dark);
      t.block(side, 0, l, -0.1, 0.9, t.tall - 1.2, t.tall + 0.9, C.stone);
      for (let n = 0; n < count; n++) {
        const [s0, s1] = [(n / count) * l, ((n + 1) / count) * l],
          room = roomBehind(t, side, (s0 + s1) / 2);
        t.block(side, (s0 + s1) / 2 - 0.45, (s0 + s1) / 2 + 0.45, -0.1, 1.1, -2, t.tall - 1.2, C.pale);
        run += s1 - s0;
        if (room < 1.5 || room > 60) continue;
        const slope = (s, o, lift) => {
          const [x, z] = t.at(side, s, 0),
            [ix, iz] = [0, 1].map((k) => inward[0][k] + ((inward[1][k] - inward[0][k]) * s) / l);
          return [x + (ix * o) / unit, level((o / room) * Math.min(room, foot)) + lift * vertical, z + (iz * o) / unit];
        };
        t.face([slope(s0, 0, 0), slope(s1, 0, 0), slope(s1, room, 0), slope(s0, room, 0)], [0, 1, 0], C.concrete);
        if (room < 6) continue;
        const tint = seating[Math.floor(run / 45) % seating.length],
          gap = Math.min(0.5, (s1 - s0) * 0.15),
          tiers = compact ? [[1, room - 1]] : [[1, room * 0.5 - 0.8], [room * 0.5 + 0.8, room - 1]];
        for (const [o0, o1] of tiers)
          t.face([slope(s0 + gap, o0, 0.35), slope(s1 - gap, o0, 0.35), slope(s1 - gap, o1, 0.35), slope(s0 + gap, o1, 0.35)], [0, 1, 0],
            tint, SOLID, [[o0 * 0.7, 9], [o0 * 0.7, 9], [o1 * 0.7, 9], [o1 * 0.7, 9]], FINISH.sheet);
      }
    });
    lamps(t, bend.hull, [cx, cz]);
    return true;
  }
  /** Four towers of lamps on the rim of a stadium. */
  function lamps(t, hull, [cx, cz]) {
    const [ux, uz] = axisOf(hull);
    for (const [i, k] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const [dx, dz] = [i * ux - k * uz, i * uz + k * ux],
        // The corner of the hull that lies furthest that way.
        [x, z] = hull.reduce((best, q) => ((q[0] - cx) * dx + (q[1] - cz) * dz > (best[0] - cx) * dx + (best[1] - cz) * dz ? q : best)),
        [px, pz] = [x + (cx - x) * 0.02, z + (cz - z) * 0.02];
      t.drum(px, pz, 0.8, -1, t.tall + 22, C.steel, { n: 6 });
      t.drum(px, pz, 3.2, t.tall + 20, t.tall + 24, C.warm, { n: 4, kind: LIT, top: C.steel });
    }
  }
  /** The main stand of a stadium: seats that rise from the field below a roof that hangs over them. */
  function mainStand(t) {
    const { field } = t.b.known,
      { wall, roof } = t.b.tones,
      [cx, cz] = middleOf(t.b.p),
      l = Math.hypot(field[0] - cx, field[1] - cz) || 1,
      facing = (o) => ((o.nx * (field[0] - cx) + o.nz * (field[1] - cz)) / l) * o.l,
      side = t.sides.reduce((best, o) => (facing(o) > facing(best) ? o : best)),
      long = side.l * unit,
      deep = footprint(t.b.p, unit) / long,
      back = deep * 0.7,
      steps = compact ? 4 : 8,
      high = t.tall * 0.62;
    // Rooms behind the seats, with a glazed one for the press above them.
    t.block(side, 0, long, -deep, -back, -2, t.tall, wall, { top: C.concrete, finish: FINISH.clad, style: t.b.clad });
    t.block(side, 1.5, long - 1.5, -back - 0.1, -back + 0.5, high + 1, t.tall - 0.8, C.glass, t.glass());
    for (const [y0, y1] of [[0.4, 3.4], [t.tall * 0.42, t.tall * 0.42 + 2.2], [t.tall * 0.7, t.tall * 0.7 + 2.2]])
      t.block(side, 3, long - 3, -deep - 0.25, -deep, y0, y1, C.glass, t.glass());
    for (let i = 0; i < steps; i++) {
      const [o0, o1] = [i, i + 1].map((k) => -back + (k / steps) * back),
        y = high + ((2.4 - high) * (i + 0.5)) / steps;
      t.block(side, 0, long, o0, o1, -2, y, C.concrete);
      const blocks = compact ? 3 : 9;
      for (let k = 0; k < blocks; k++)
        t.block(side, (k / blocks) * long + 0.6, ((k + 1) / blocks) * long - 0.6, o0 + (0.25 * back) / steps, o1 - 0.1, y, y + 0.35, seating[k * 3 < blocks ? 0 : k * 3 < 2 * blocks ? 1 : 2]);
    }
    // The roof rises towards the field.
    const on = (s, o, y) => {
        const [x, z] = t.at(side, s, o);
        return [x, t.up(y), z];
      },
      edge = [[-1, -deep - 1, t.tall + 3], [long + 1, -deep - 1, t.tall + 3], [long + 1, -back * 0.18, t.tall + 7], [-1, -back * 0.18, t.tall + 7]],
      under = edge.map(([s, o, y]) => on(s, o, y - 0.9));
    t.face(edge.map((q) => on(...q)), [0, 1, 0], roof, SOLID, [[0, 0], [long, 0], [long, deep], [0, deep]], FINISH.sheet);
    t.face(under, [0, -1, 0], C.steel);
    edge.forEach((q, i) => {
      const k = (i + 1) % 4,
        out = [[0, -1], [1, 0], [0, 1], [-1, 0]][i];
      t.face([on(...q), on(...edge[k]), under[k], under[i]], [out[0] * side.ux + out[1] * side.nx, 0, out[0] * side.uz + out[1] * side.nz], C.white);
    });
    const posts = Math.max(2, Math.round(long / (compact ? 24 : 12)));
    for (let i = 0; i <= posts; i++) {
      const s = 0.6 + (i / posts) * (long - 1.2);
      t.block(side, s - 0.25, s + 0.25, -back - 0.6, -back - 0.1, t.tall - 0.5, t.tall + 3.2, C.steel);
      if (!compact) t.block(side, s - 0.15, s + 0.15, -deep, -deep + 0.3, t.tall - 0.5, t.tall + 2.3, C.steel);
    }
  }
  /** Metres from a wall through its building to the next one. */
  function roomBehind(t, side, s) {
    const [x, z] = t.at(side, s, 0);
    let most = Infinity;
    for (const o of t.sides) {
      if (o === side) continue;
      // Where the way inwards meets the other wall.
      const [ax, az] = [o.a.x - x, o.a.y - z],
        cross = -side.nx * o.uz + side.nz * o.ux;
      if (Math.abs(cross) < 1e-6) continue;
      const far = ((ax * o.uz - az * o.ux) / cross) * unit,
        along = ((ax * -side.nz - az * -side.nx) / cross) * unit;
      if (far > 0.5 && along >= 0 && along <= o.l * unit) most = Math.min(most, far);
    }
    return most;
  }
  /** A hall below a flat dome of ribbed sheets, with a band of glass at its foot. */
  function hall(t) {
    const { wall, roof, mark } = t.b.tones,
      eaves = t.tall * 0.7,
      dome = rings(moved(t.pts, 1.2, unit), [1, 0.9, 0.74, 0.52, 0.26]);
    const wallTop = dome ? t.up(eaves) : t.top;
    t.batch.add(t.b.p, t.foot, wallTop, (wallTop - t.foot) / vertical, wall, roof, SOLID, { finish: FINISH.clad, style: t.b.clad });
    girdle(t, 0.8, Math.min(5, eaves * 0.4), 0.3, C.glass, t.glass());
    girdle(t, eaves - 1.6, eaves - 0.5, 0.4, mark);
    if (!dome) return girdle(t, t.tall - 0.3, t.tall + 0.9, 1.4, roof);
    const rise = t.tall * 0.42;
    skin(t, [[1, 0], [0.9, 0.24], [0.74, 0.52], [0.52, 0.8], [0.26, 0.96]].map(([, y], i) => ({ p: dome[i], y: t.up(eaves + y * rise) })), roof, { mark: FINISH.sheet, close: true, panels: true });
    batchAdd(t, moved(t.pts, 1.2, unit), eaves - 0.5, eaves, roof);
    soffit(t, moved(t.pts, 1.2, unit), eaves - 0.5, roof);
  }
  /** Seats around a pitch, with a roof above both long sides. */
  function bowl(t) {
    const { wall, roof, mark } = t.b.tones,
      [cx, cz] = middleOf(t.pts.map((q) => [q.x, q.y])),
      reach = t.pts.reduce((sum, q) => sum + Math.hypot(q.x - cx, q.y - cz), 0) * (unit / t.pts.length),
      // As deep as the field leaves room for, which has its real size.
      narrow = Math.min(...t.sides.map(({ a, nx, nz }) => ((a.x - cx) * nx + (a.y - cz) * nz) * unit)),
      inner = Math.max(0.45, 1 - Math.max(10, Math.min(38, narrow - 37)) / narrow),
      at = (k) => (inner + (1 - inner) * k),
      ring = rings(t.pts, [1, 0.985, at(0.7), at(0.66), at(0.33), at(0), 1.02, 0.72]),
      high = Math.max(t.tall, 20);
    if (!ring) return hall(t);
    const y = (metres) => t.up(metres);
    // An open wall: the faces of add() without its lid.
    t.pts.forEach((a, i) => {
      const c = t.pts[(i + 1) % t.pts.length],
        l = Math.hypot(c.x - a.x, c.y - a.y) * unit,
        out = [c.y - a.y, 0, a.x - c.x];
      const span = [Math.round(l * 10), Math.round(high * 10), t.b.clad, FINISH.clad];
      const n = out.map((v) => (v * unit) / l),
        first = t.batch.push(a.x, t.foot, a.y, ...n, wall, 0, 0, SOLID, span);
      t.batch.push(a.x, y(high), a.y, ...n, wall, 0, high, SOLID, span);
      t.batch.push(c.x, y(high), c.y, ...n, wall, l, high, SOLID, span);
      t.batch.push(c.x, t.foot, c.y, ...n, wall, l, 0, SOLID, span);
      t.batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
    arcade(t, high);
    const seats = [C.pale, mark, C.concrete, mark.clone().lerp(C.white, 0.35)];
    skin(t, [{ p: ring[0], y: y(high) }, { p: ring[1], y: y(high) }, { p: ring[2], y: y(high * 0.6) }, { p: ring[3], y: y(high * 0.55) }, { p: ring[5], y: y(2) }], seats, { mark: FINISH.sheet, rows: true, panels: true });
    skin(t, [{ p: ring[5], y: y(2) }, { p: ring[5].map(([x, z]) => [x + (cx - x) * 1e-4, z + (cz - z) * 1e-4]), y: y(0) }], C.concrete);
    // The field: grass in stripes, with the lines of football.
    const flat = ring[5].map(([x, z]) => t.batch.push(x, y(0.3), z, 0, 1, 0, C.turf, 0, 0, SOLID));
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(ring[5].map(([x, z]) => new T.Vector2(x, z)), [])) t.batch.index.push(flat[a], flat[c], flat[b]);
    const [ux, uz] = lengthways(t.pts),
      place = (s, o) => [cx + (s * ux - o * uz) / unit, cz + (s * uz + o * ux) / unit];
    // In a small stadium the field is smaller, so that its corners do not lie below the stands.
    let size = 1;
    while (size > 0.3 && ![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([s, o]) => within(ring[5], ...place(s * (52.5 * size + 1.5), o * (34 * size + 1.5))))) size -= 0.02;
    const on = (s, o, h) => {
        const [x, z] = place(s * size, o * size);
        return [x, y(h), z];
      },
      patch = (s0, s1, o0, o1, color, h) => t.face([on(s0, o0, h), on(s1, o0, h), on(s1, o1, h), on(s0, o1, h)], [0, 1, 0], color);
    for (let i = 0; i < 10; i += 2) patch(-52.5 + i * 10.5, -42 + i * 10.5, -34, 34, C.turf2, 0.38);
    const line = (s0, s1, o0, o1) => patch(s0, s1, o0, o1, C.line, 0.46);
    for (const o of [-34, 34]) line(-52.5, 52.5, o - 0.25, o + 0.25);
    for (const s of [-52.5, 0, 52.5]) line(s - 0.25, s + 0.25, -34, 34);
    for (const way of [-1, 1]) {
      const [s0, s1] = [way * 52.5, way * 36].sort((a, b) => a - b);
      for (const o of [-20, 20]) line(s0, s1, o - 0.25, o + 0.25);
      line(way * 36 - 0.25, way * 36 + 0.25, -20, 20);
    }
    for (let i = 0; i < 16; i++) {
      const [a, b] = [i, i + 1].map((k) => (k / 16) * 2 * Math.PI),
        q = (angle, r) => on(r * Math.cos(angle), r * Math.sin(angle), 0.46);
      t.face([q(a, 8.9), q(b, 8.9), q(b, 9.4), q(a, 9.4)], [0, 1, 0], C.line);
    }
    // Roofs hang over the long sides alone.
    t.pts.forEach((_, i) => {
      const k = (i + 1) % t.pts.length,
        [mx, mz] = [(ring[0][i][0] + ring[0][k][0]) / 2 - cx, (ring[0][i][1] + ring[0][k][1]) / 2 - cz];
      if (Math.abs(mx * ux + mz * uz) > 0.62 * Math.hypot(mx, mz)) return;
      const [a, b, c, d] = [[6, i, 3], [6, k, 3], [7, k, 6.5], [7, i, 6.5]].map(([r, n, h]) => [ring[r][n][0], y(high + h), ring[r][n][1]]);
      t.face([a, b, c, d], [0, 1, 0], roof);
      t.face([a, b, c, d].map(([x, h, z]) => [x, h - 0.6 * vertical, z]), [0, -1, 0], C.steel);
      const lip = (p, q) => t.face([p, q, [q[0], q[1] - 0.6 * vertical, q[2]], [p[0], p[1] - 0.6 * vertical, p[2]]], [p[0] - cx, 0, p[2] - cz], roof);
      lip(a, b);
    });
    // A tower of lamps beyond each corner of the field, on the highest row.
    for (const [s, o] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      let far = reach * 0.4;
      while (far < reach * 2 && within(ring[0], ...place(s * (far + 3), o * (far + 3)))) far++;
      const [x, z] = place(s * far, o * far);
      t.drum(x, z, 0.7, high * 0.4, high + 16, C.steel, { n: 6 });
      t.drum(x, z, 3, high + 14, high + 18, C.warm, { n: 4, kind: LIT, top: C.steel });
    }
  }
  /** Along the longer side of the smallest rectangle around an outline. The longest line within it would be a diagonal. */
  function lengthways(pts) {
    let best = [1, 0],
      least = Infinity;
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length],
        l = Math.hypot(b.x - a.x, b.y - a.y);
      if (!l) return;
      const [ux, uz] = [(b.x - a.x) / l, (b.y - a.y) / l],
        [long, wide] = [[ux, uz], [-uz, ux]].map(([x, z]) => {
          const at = pts.map((q) => q.x * x + q.y * z);
          return Math.max(...at) - Math.min(...at);
        });
      if (long * wide < least * 0.999) [least, best] = [long * wide, long >= wide ? [ux, uz] : [-uz, ux]];
    });
    return best;
  }
  /** Long vaults with strips of daylight over the stalls. */
  function vaults(t) {
    const { roof } = t.b.tones,
      [ux, uz] = axisOf(t.b.p),
      [cx, cz] = middleOf(t.b.p),
      local = t.b.p.map(([x, z]) => [((x - cx) * ux + (z - cz) * uz) * unit, ((z - cz) * ux - (x - cx) * uz) * unit]),
      [s0, s1, o0, o1] = [0, 1].flatMap((k) => [Math.min(...local.map((q) => q[k])), Math.max(...local.map((q) => q[k]))]);
    if (footprint(t.b.p, unit) < 0.85 * (s1 - s0) * (o1 - o0)) return girdle(t, t.tall - 0.2, t.tall + 0.8, 0.8, roof);
    const count = Math.max(1, Math.round((o1 - o0) / 18)),
      wide = (o1 - o0) / count,
      rise = wide * 0.2,
      steps = compact ? 4 : 6,
      on = (s, o, y) => [cx + (s * ux - o * uz) / unit, t.up(t.tall + y), cz + (s * uz + o * ux) / unit];
    for (let n = 0; n < count; n++) {
      const arc = Array.from({ length: steps + 1 }, (_, i) => {
        const angle = Math.PI * (i / steps);
        return [o0 + wide * (n + 0.5 - Math.cos(angle) / 2), rise * Math.sin(angle) + 0.1];
      });
      for (let i = 0; i < steps; i++) {
        const [[a, ya], [b, yb]] = [arc[i], arc[i + 1]],
          day = i === steps / 2 || i === steps / 2 - 1;
        t.face([on(s0 - 1, a, ya), on(s1 + 1, a, ya), on(s1 + 1, b, yb), on(s0 - 1, b, yb)], [0, 1, 0], day ? C.white : roof, SOLID,
          [[0, 0], [s1 - s0, 0], [s1 - s0, 3], [0, 3]], FINISH.sheet);
      }
      for (const [s, way] of [[s0 - 1, -1], [s1 + 1, 1]]) {
        const out = [way * ux, 0, way * uz],
          front = s + way * 0.03;
        t.face(arc.map(([o, y]) => on(s, o, y)), out, C.glass);
        // The glass at both ends is held by a rim and by bars that stand on the beam below.
        const middle = o0 + wide * (n + 0.5),
          inner = arc.map(([o, y]) => [middle + (o - middle) * 0.95, y * 0.88]);
        for (let i = 0; i < steps; i++) t.face([[arc[i], arc[i + 1]], [inner[i + 1], inner[i]]].flat().map(([o, y]) => on(front, o, y)), out, C.pale);
        if (!compact) for (const [o, y] of inner.slice(1, -1)) t.face([on(front, o - 0.1, 0.1), on(front, o + 0.1, 0.1), on(front, o + 0.1, y), on(front, o - 0.1, y)], out, C.pale);
      }
    }
    // A beam on the walls carries them, also where they reach over the ends. One sees its lower side from the street.
    const beam = [[s0 - 1.05, o0 - 0.3], [s1 + 1.05, o0 - 0.3], [s1 + 1.05, o1 + 0.3], [s0 - 1.05, o1 + 0.3]];
    t.batch.add(beam.map(([s, o]) => on(s, o, 0)).map(([x, , z]) => [x, z]), t.up(t.tall - 0.45), t.up(t.tall + 0.12), 0.57, C.steel, roof, SOLID);
    t.face(beam.map(([s, o]) => on(s, o, -0.45)), [0, -1, 0], C.dark);
  }
  /** A place to land on a high roof: a green disc with a white ring and mark. */
  function helipad(t) {
    const room = roomIn(t.b.p, (17 / unit) ** 2, [1]);
    if (!room) return;
    const [x, z] = middleOf(room),
      y = t.tall + 3.2;
    t.drum(x, z, 8.4, y, y + 0.7, C.steel, { n: 20, top: C.pad });
    t.drum(x, z, 1.2, t.tall, y, C.concrete, { n: 6 });
    if (compact) return;
    const on = (r, i) => [x + (r * Math.cos((i / 20) * 2 * Math.PI)) / unit, t.up(y + 0.76), z + (r * Math.sin((i / 20) * 2 * Math.PI)) / unit];
    for (let i = 0; i < 20; i++) t.face([on(6.6, i), on(6.6, i + 1), on(7.2, i + 1), on(7.2, i)], [0, 1, 0], C.line);
    const bar = (a, b, c, d) => t.face([[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => [x + u / unit, t.up(y + 0.76), z + v / unit]), [0, 1, 0], C.line);
    bar(-2.4, -1.5, -3, 3);
    bar(1.5, 2.4, -3, 3);
    bar(-1.5, 1.5, -0.45, 0.45);
  }

  // ------------------------------------------------------ Shapes, by sort

  /** What shows from afar, drawn with the skyline. True if it takes the place of the block. */
  const shapes = {
    arena(t) {
      if (t.b.known.field) mainStand(t);
      else if (t.b.known.open) bowl(t);
      else if (!stands(t)) hall(t);
      return true;
    },
    store(t) {
      const { mark } = t.b.tones;
      girdle(t, t.tall - 2.4, t.tall - 1.2, 0.35, mark);
      if (!t.b.front) return;
      // The corner that is seen most is all glass.
      const { side, length } = t.b.front,
        wide = Math.min(22, length * 0.3),
        i = t.sides.indexOf(side),
        square = (o) => Math.abs(o.ux * side.ux + o.uz * side.uz) < 0.35,
        ends = [[length - wide, length + 0.5, t.sides[(i + 1) % t.sides.length]], [-0.5, wide, t.sides[(i + t.sides.length - 1) % t.sides.length]]];
      const [s0, s1] = ends.find(([, , next]) => square(next) && next.l * unit > 12) ?? [length / 2 - wide / 2, length / 2 + wide / 2, null];
      t.block(side, s0, s1, -Math.min(wide, 14), 0.5, 0.2, t.tall + 1, C.glass, t.glass({ top: C.white }));
    },
    bigbox(t) {
      const { mark } = t.b.tones;
      girdle(t, t.tall - 3.4, t.tall - 0.8, 0.3, mark);
      sheds(t);
      if (!t.b.front) return;
      const { side, s, length } = t.b.front,
        half = Math.min(11, length / 2 - 1);
      // A block in the colour of the shop above a front of glass.
      t.block(side, s - half, s + half, -5, 1.4, Math.min(8, t.tall * 0.42), t.tall + 2.2, mark, { finish: FINISH.clad, style: 1, top: C.steel });
      t.block(side, s - half + 0.4, s + half - 0.4, -5, 1.1, -1, Math.min(8, t.tall * 0.42), C.glass, t.glass());
    },
    hospital(t) {
      const { known: { tower }, h } = t.b;
      const lead = known.find((b) => b.known.place === t.b.known.place && b.front),
        [nx, nz] = lead ? [lead.front.side.nx, lead.front.side.nz] : [0, 1],
        // Two walls may look the same way, so the front itself comes first, where this building has it.
        side = t.sides.find((o) => o === t.b.front?.side) ?? t.sides.reduce((best, o) => (o.nx * nx + o.nz * nz > best.nx * nx + best.nz * nz ? o : best));
      hospital.wards(t, side);
      if (tower || h >= 40) helipad(t);
      if (tower || h >= 22) {
        // A white cross on a plate, as signs for first aid have it, on the walls that face the front. No firm's.
        const s = side.l * unit - Math.min(7, (side.l * unit) / 2),
          y = t.tall - 7;
        t.block(side, s - 3.4, s + 3.4, 0, 0.45, y - 2.6, y + 4.2, C.green);
        t.block(side, s - 2.2, s + 2.2, 0.45, 0.6, y, y + 1.6, C.white, { kind: LIT });
        t.block(side, s - 0.8, s + 0.8, 0.45, 0.62, y - 1.4, y + 3, C.white, { kind: LIT });
      }
    },
    culture(t) {
      const { roof, wall } = t.b.tones;
      girdle(t, t.tall - 1, t.tall + 0.06, 1.8, C.white, { top: roof });
      const area = footprint(t.b.p, unit);
      if (t.tall > 7) flanks(t);
      // Above the stage of a theatre hangs its scenery.
      if (t.b.known.tag === "theatre" && area > 1200) {
        const { side } = t.b.front ?? {},
          [x, z] = middleOf(t.b.p),
          room = roomIn(t.b.p, (0.2 * area) / unit ** 2, [1.8, 1.4, 1], side ? [x - (side.nx * 12) / unit, z - (side.nz * 12) / unit] : [x, z]);
        if (room) t.batch.add(room, t.top, t.up(t.tall + 8), 8, wall, roof, SOLID, { finish: FINISH.clad, style: 0 });
      }
      if (!t.b.front) return;
      const { side, s, length } = t.b.front,
        half = Math.min(length * 0.34, 26);
      t.block(side, s - half, s + half, -1, 0.9, 0, t.tall * 0.78, C.glass, t.glass());
    },
    civic(t) {
      if (!t.b.front) return;
      const { side, s, length } = t.b.front,
        half = Math.min(9, length * 0.2);
      t.block(side, s - half, s + half, -4, 1.2, 0, t.tall + 2.6, C.glass, t.glass({ top: C.white }));
    },
    market: vaults,
    terminal(t) {
      girdle(t, t.tall - 1, t.tall + 0.06, 2.2, C.white, { top: t.b.tones.roof });
      const yard = busYards.find(({ building }) => building === t.b);
      if (yard) terminal.shelter(t, yard);
      if (!t.b.front) return;
      // The hall is higher than the rest, below a roof that floats over its glass.
      const { side, s, length } = t.b.front,
        half = Math.min(10, length / 2 - 2);
      t.block(side, s - half, s + half, -9, 2.6, 0, t.tall + 2.4, C.glass, t.glass());
      t.block(side, s - half - 1.4, s + half + 1.4, -10, 4.4, t.tall + 2.4, t.tall + 3.1, C.white, { top: t.b.tones.roof });
      t.block(side, s - half, s + half, 2.5, 2.9, t.tall - 3.4, t.tall + 0.4, t.b.tones.mark);
    },
  };

  // ---------------------------------------------------- Close-ups, by sort

  /** An open way into a market hall, with a lit passage behind it and its name above. */
  function hallway(t, side, s, named) {
    const base = levelOf(t, side, s, HALLWAY);
    t.block(side, s - HALLWAY, s + HALLWAY, 0, 0.3, -0.4, 4, t.b.tones.mark, { base });
    t.block(side, s - HALLWAY + 0.35, s + HALLWAY - 0.35, 0.25, 0.34, 0, 3.6, C.dark, { base });
    t.block(side, s - HALLWAY + 0.9, s + HALLWAY - 0.9, 0.3, 0.38, 0, 2.9, C.warm, { base, kind: LIT });
    if (named) name(t, side, s, 2 * HALLWAY + 1.6, 4.75 + (base - t.crest) / vertical, 1.1, 0.32);
  }
  const closeups = {
    store(t, front, shrubs) {
      // Shop windows two storeys high along every wall near the way in.
      if (t.tall > 12)
        for (const side of t.sides) {
          const l = side.l * unit;
          if (l < 12 || side.nx * front.side.nx + side.nz * front.side.nz < -0.2) continue;
          t.block(side, 1.2, l - 1.2, -0.1, 0.4, -0.3, 7.4, t.b.tones.wall, { kind: 0.2 + 0.7 * t.seed, shop: true, style: withFamily(Math.floor(t.seed * 1023), FAMILY.stone), top: C.white });
        }
      wayIn(t, front, { half: 8, tall: 5.6, deep: 4.5 });
      sign(t, front.side, front.s, 12, Math.min(8.6, t.tall - 3.5), 0.4);
      banners(t, front, 14, compact ? 1 : 3, 9, Math.min(t.tall - 3.4, 22));
      planters(t, front, shrubs, 10);
      // Behind, where there are no shop windows, goods come in.
      docks(t, front);
    },
    bigbox(t, front, shrubs, cars) {
      const base = wayIn(t, front, { half: 7, tall: 4.6, deep: 4, wall: 1.1, lobby: false }),
        { side, s } = front;
      sign(t, side, s, 13, Math.max(8.4, t.tall - 2.6), 1.4, C.pale);
      exits(t, front, docks(t, front));
      // Two shelters for trolleys.
      if (!compact && front.deep > 5)
        for (const way of [-1, 1]) {
          const m = s + way * 12;
          if (m < 3 || m > front.length - 3) continue;
          t.canopy(side, m - 2.6, m + 2.6, 3.4, 2.5, base, { thick: 0.15, from: 1, posts: 2, inset: 0.3 });
          for (let i = 0; i < 4; i++) t.block(side, m - 2 + i, m - 1.4 + i, 1.4, 3, 0, 1, C.steel, { base });
        }
      roofPark(t, cars);
    },
    hospital(t, front, shrubs) {
      if (front.free > 7) {
        wayIn(t, front, { half: 7, tall: 5, deep: 8, posts: 3 });
      } else wayIn(t, front, { half: 6, tall: 4.6 });
      sign(t, front.side, front.s, 9, Math.min(7.4, t.tall - 2.4), 0.1, C.green);
      const drive = courts.find(({ building }) => building === t.b)?.drive;
      planters(t, front, shrubs, 9, drive ? [Math.sign(front.s - drive.s)] : undefined);
      if (drive) hospital.emergency(t, front.side, drive);
      // Patients walk in a garden on the lower roof.
      if (known.some((b) => b.known.tower && b.known.place === t.b.known.place)) {
        const { side, length } = front;
        // Beds of ten metres with gaps between them.
        for (let from = 5; from + 10 < length - 4; from += 15) {
          t.block(side, from, from + 10, -7.4, -3, t.tall - 0.1, t.tall + 0.5, C.stone, { top: C.turf });
          for (let i = 0; !compact && i < 11; i++) {
            const [m, n, own] = [noise(from + i, t.seed), noise(i, from), noise(i + 3, from + 7)],
              [x, z] = t.at(side, from + 0.8 + 8.4 * m, -6.8 + 3.2 * n);
            shrubs.push([x, t.top + 0.45 * vertical, z, (0.55 + 0.6 * own) / unit, C.leaf, own * 6.28, 0.9]);
          }
        }
      }
    },
    culture(t, front, shrubs) {
      const { side, s, length, deep } = front,
        half = Math.min(length * 0.34, 26);
      // Slender piers carry the roof before the glass.
      const count = compact ? 4 : Math.max(4, Math.round((2 * half) / 4.5));
      for (let i = 0; i <= count; i++) {
        const m = s - half + (i / count) * 2 * half;
        t.block(side, m - 0.22, m + 0.22, 0.9, 1.7, -0.6, t.tall - 0.4, C.white);
      }
      wayIn(t, { ...front, free: Math.min(front.free, 5.9) }, { half: 6, tall: 4.2, deep: 4.8 });
      if (deep > 6)
        for (let i = 0; i < 3; i++) {
          const base = levelOf(t, side, s, half * 0.7);
          t.block(side, s - half * 0.7 - i, s + half * 0.7 + i, 1.7, 5.2 + i * 0.7, -0.6, 0.45 - i * 0.15, C.step, { base });
        }
      name(t, side, s, Math.min(2 * half - 1, 16), t.tall - 1.9, 1.7, 1.9);
      banners(t, front, half + 3, 2, 3, Math.min(t.tall - 2, 14));
      planters(t, front, shrubs, 12);
      // Scenery comes in at the back.
      if (t.tall > 7) docks(t, front);
    },
    arena(t, front, shrubs) {
      wayIn(t, front, { half: 9, tall: 5, deep: 5.5, posts: 4 });
      planters(t, front, shrubs, 13);
      flags(t, front, 10, 4);
    },
    civic(t, front, shrubs) {
      const base = wayIn(t, { ...front, free: Math.min(front.free, 5.9) }, { half: 8, tall: 5.4, deep: 5, posts: compact ? 2 : 5 }),
        { side, s, deep } = front;
      if (deep > 7) for (let i = 0; i < 2; i++) t.block(side, s - 10 - i, s + 10 + i, 0.4, 6.4 + i * 0.7, -0.6, 0.3 - i * 0.15, C.step, { base });
      flags(t, front, 11);
      planters(t, front, shrubs, 12);
      name(t, side, s, Math.min(9, front.length * 0.2) * 2 - 0.8, t.tall + 1.5, 1.7, 1.25);
    },
    market(t, front) {
      // Stalls below cloths along the walls, and at both ends and in front a way into the hall.
      const longest = Math.max(...t.sides.map((o) => o.l * unit)),
        goods = [];
      for (const side of t.sides) {
        const l = side.l * unit;
        if (l < 14) continue;
        const count = Math.floor(l / (compact ? 12 : 6)),
          door = side === front.side ? front.s : endDoor(l, longest);
        if (door !== null) hallway(t, side, door, side !== front.side);
        for (let i = 0; i < count; i++) {
          const s = ((i + 0.5) / count) * l,
            half = l / count / 2 - 0.3;
          if (door !== null && Math.abs(s - door) < half + HALLWAY) continue;
          const base = ground(...t.at(side, s, 1)),
            cloth = awnings[(i + Math.floor(t.seed * 4)) % awnings.length];
          const q = (m, o, y) => {
            const [x, z] = t.at(side, m, o);
            return [x, t.up(y, base), z];
          };
          for (const way of [1, -1]) // from above, and from below it
            t.face([q(s - half, 0.02, 4.1), q(s + half, 0.02, 4.1), q(s + half, STALL, 3.1), q(s - half, STALL, 3.1)], [side.nx * 0.2 * way, way, side.nz * 0.2 * way], cloth, CLOTH);
          t.face([q(s - half, STALL, 3.1), q(s + half, STALL, 3.1), q(s + half, STALL, 2.7), q(s - half, STALL, 2.7)], [side.nx, 0, side.nz], cloth, CLOTH);
          const own = noise(s, l),
            word = stallWords[Math.floor(noise(l, s) * stallWords.length)],
            sign = { a: t.at(side, 0, STALL - 1.05), ux: side.ux, uz: side.uz, nx: side.nx, nz: side.nz },
            kind = goodsOf[word][0],
            wide = ROOM[kind][0] + 0.15,
            n = Math.max(1, Math.floor((2 * half - 0.4) / wide)),
            put = Array.from({ length: n }, (_, k) => ({ kind, s: s + (k - (n - 1) / 2) * wide, sign, n: noise(s + k, l) })).filter((item) => footOf(item, { unit, vertical, level: ground }) !== null),
            // The shop behind is open and lit. Now and then one is shut, and so is one on a slope where no box would stand.
            shut = own < 0.14 || !put.length;
          t.block(side, s - half + 0.15, s + half - 0.15, 0, 0.06, -0.3, 2.7, shut ? C.steel : C.dark, { base });
          if (shut) continue;
          t.block(side, s - half + 0.4, s + half - 0.4, 0.05, 0.09, 1.75, 2.45, C.warm, { base, kind: LIT });
          // Below that lamp are shelves, all that shows of the shop from above.
          for (let k = 0; k < 2; k++) t.block(side, s - half + 0.5, s + half - 0.5, 0.05, 0.1, 0.3 + k * 0.7, 0.78 + k * 0.7, shelves[(i + k * 2 + Math.floor(own * 9)) % shelves.length], { base, kind: CLOTH });
          if (compact) continue;
          for (const way of [-1, 1]) t.block(side, s + way * half - 0.04, s + way * half + 0.04, STALL - 0.16, STALL - 0.08, -0.3, 2.8, C.steel, { base });
          name(t, side, s, Math.min(2.4, 2 * half - 0.6), 2.9 + (base - t.crest) / vertical, 0.5, STALL + 0.03, stallPlates[Math.floor(own * 40) % stallPlates.length], word);
          goods.push(...put);
        }
      }
      // By chance, so that a very long hall that has too many lacks some on all sides, and not all on the last.
      if (goods.length) addGoods(t.batch, goods.sort((p, q) => p.n - q.n), { unit, vertical, level: ground });
      sign(t, front.side, front.s, 10, Math.max(5, t.tall - 3));
    },
    terminal(t, front, shrubs) {
      const half = Math.min(10, front.length / 2 - 2);
      wayIn(t, front, { half: Math.min(7, half), tall: 4.8, deep: 4, wall: 2.6, lobby: false });
      name(t, front.side, front.s, 2 * half - 2, t.tall - 1.5, 2.7, 2.94, { board: "#f1efe8", ink: "#24384c", shine: [0.45, 0.05] });
      planters(t, front, shrubs, half + 2);
      const yard = busYards.find(({ building }) => building === t.b);
      if (yard) terminal.yard(t, yard, shrubs);
    },
  };
  /**
   * Where gates for lorries are, in the longest wall away from the way in, or null: { side, places, from, to } in metres
   * along it. If they are to be `behind`, they begin at the end of the wall that is further from the way in. `turn` is the
   * cosine of the least angle between that wall and the front.
   */
  function gatesOf(t, front) {
    const [most, behind, turn] = GATES[t.b.known.kind];
    const side = t.sides.filter((o) => o !== front.side && o.nx * front.side.nx + o.nz * front.side.nz < turn).sort((a, b) => b.l - a.l)[0];
    if (!side || side.l * unit < 24) return null;
    const count = Math.min(compact ? 3 : 6, most, Math.floor((side.l * unit) / 8)),
      { a, nx, nz } = front.side,
      far = ([x, z]) => (x - a.x) * nx + (z - a.y) * nz,
      flip = behind && far(t.at(side, side.l * unit, 0)) < far(t.at(side, 0, 0)),
      along = (s) => (flip ? side.l * unit - s : s),
      [from, to] = [2.4, 5 + (count - 1) * 5.6 + 2.6].map(along).sort((p, q) => p - q);
    const out = yardOf(t, { side, from, to });
    // No lorry gets there, so the wall is one like the others.
    return out < 3 ? null : { side, places: Array.from({ length: count }, (_, i) => along(5 + i * 5.6)), from, to, out };
  }
  const inBox = ({ box: b }, x, z, by = 0) => !b || (x > b[0] - by && x < b[1] + by && z > b[2] - by && z < b[3] + by),
    housed = (x, z) => map.buildings.some((o) => inBox(o, x, z) && within(o.p, x, z));
  const along = (list, x, z, more) => (list ?? []).some((o) => inBox(o, x, z, (o.w / 2 + more) / unit) && o.p.some((q, i) => i && gapTo(o.p[i - 1], q, x, z) * unit < o.w / 2 + more)),
    onPath = (x, z) => along(map.roads.filter(({ kind }) => kind === "path"), x, z, 0.4);
  /** Whether a yard cannot reach to a place: houses, streets with their pavements, water, fields of sport and the barriers of car parks. */
  function keptFree(x, z) {
    return housed(x, z) ||
      (map.areas ?? []).some((o) => (o.kind === "water" || o.kind === "pitch") && inBox(o, x, z) && within(o.rings[0], x, z)) ||
      along(map.roads.filter(({ kind }) => kind !== "path"), x, z, 3) || along(map.streams, x, z, 1) ||
      (map.gates ?? []).some((o) => Math.hypot(o.x - x, o.z - z) * unit < 5);
  }
  /** How many metres before the gates are free. */
  function yardOf(t, { side, from, to }) {
    let out = 0;
    const steps = Math.ceil((to - from) / 2.5),
      row = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
    while (out < YARD && row.every((s) => !keptFree(...t.at(side, s, out + 1)))) out++;
    return out;
  }
  function docks(t, front) {
    const gates = gatesOf(t, front);
    if (!gates) return null;
    const { side, places, from, to, out } = gates;
    for (const s of places) {
      const base = levelOf(t, side, s, 1.8);
      t.block(side, s - 1.9, s + 1.9, 0, 0.3, 0, 4.4, C.dark, { base });
      t.block(side, s - 1.6, s + 1.6, 0.28, 0.4, 0, 4, C.steel, { base });
    }
    t.canopy(side, from, to, 3.4, 5, levelOf(t, side, places[0], 1.8), { thick: 0.35, posts: 0, color: C.steel });
    // Asphalt with yellow lines, on which nobody parks.
    const patch = (s0, s1, o0, o1, color, lift) => {
      const steps = Math.max(1, Math.round((s1 - s0) / 4));
      for (let i = 0; i < steps; i++) {
        const [a, c] = [i, i + 1].map((k) => s0 + ((s1 - s0) * k) / steps);
        t.face([[a, o0], [c, o0], [c, o1], [a, o1]].map(([s, o]) => {
          const [x, z] = t.at(side, s, o);
          return [x, ground(x, z) + lift, z];
        }), [0, 1, 0], color);
      }
    };
    for (const o of [0, out / 2]) patch(from, to, o, o + out / 2, C.roofway, LIFT);
    for (const [s0, s1, o0, o1] of [[from, to, out - 0.15, out], ...[from, ...places.slice(1).map((s, i) => (s + places[i]) / 2), to].map((s) => [s - 0.08, s + 0.08, 0.6, out])]) patch(s0, s1, o0, o1, C.loading, LIFT * 1.6);
    return gates;
  }
  /** Bays and cars on the roof of a large shop, and the shed over its ramp. */
  function roofPark(t, cars) {
    const area = footprint(t.b.p, unit);
    if (area < 4500) return;
    const room = [0.6, 0.45, 0.3].map((share) => roomIn(t.b.p, (area * share) / unit ** 2, [2, 1.5, 1.1])).find(Boolean);
    if (!room) return;
    const [a, b, , d] = room,
      [w, h] = [Math.hypot(b[0] - a[0], b[1] - a[1]) * unit, Math.hypot(d[0] - a[0], d[1] - a[1]) * unit],
      [u, v] = [[(b[0] - a[0]) / w, (b[1] - a[1]) / w], [(d[0] - a[0]) / h, (d[1] - a[1]) / h]],
      on = (s, o, y) => [a[0] + s * u[0] + o * v[0], t.up(t.tall + y), a[1] + s * u[1] + o * v[1]],
      patch = (s0, s1, o0, o1, color, y) => t.face([on(s0, o0, y), on(s1, o0, y), on(s1, o1, y), on(s0, o1, y)], [0, 1, 0], color);
    patch(0, w, 0, h, C.roofway, 0.12);
    const rows = Math.min(compact ? 2 : 6, Math.floor((h + 6) / 16.4)); // a lane between two rows of bays
    for (let r = 0; r < rows; r++)
      for (const [o, way] of [[r * 16.4 + 0.4, 1], [r * 16.4 + 11, -1]]) {
        if (o + 5 > h) continue;
        const bays = Math.min(30, Math.floor((w - 8) / 2.6));
        for (let i = 0; i <= bays; i++) {
          const s = 4 + i * 2.6;
          if (!compact) patch(s - 0.08, s + 0.08, o, o + 5, C.line, 0.18);
          const [x, y, z] = on(s + 1.3, o + 2.5, 0.12),
            n = noise(x * 3, z * 3);
          if (i < bays && n < 0.42) cars.push({ x, y, z, ux: v[0] * unit * way, uz: v[1] * unit * way, rise: 0, lean: 0, size: 1, look: (n * 91) % 1 });
        }
      }
    const [x, , z] = on(w - 5, h - 4, 0);
    t.batch.add([[-4, -7], [4, -7], [4, 7], [-4, 7]].map(([s, o]) => [x + s * u[0] + o * v[0], z + s * u[1] + o * v[1]]), t.top, t.up(t.tall + 4), 4, C.pale, C.steel, SOLID);
  }

  const small = createSmall({ C, unit, vertical, ground, compact, noise, skin, wayIn, levelOf, girdle, planters, name, kept: (x, z) => keptFree(x, z) || onPath(x, z) });
  const school = createSchool({ C, unit, vertical, ground, compact, noise, wayIn, levelOf, girdle, planters, flags, name, vaults });
  const hotel = createHotel({ C, unit, compact, noise, wayIn, girdle, planters, name, housed });
  const hospital = createHospital({ C, unit, compact, name, levelOf, pave: small.pave, buildings: map.buildings });
  const campus = createCampus({ C, unit, compact, noise, wayIn, girdle, planters, flags, name, kept: (x, z) => keptFree(x, z) || onPath(x, z) });
  const terminal = createTerminal({ C, unit, compact, noise, name, levelOf, pave: small.pave, liveries });
  Object.assign(shapes, small.shapes, { school: school.shape, hotel: hotel.shape, campus: (t) => (t.tall < LEAST ? shapes.civic : campus.shape)(t) });
  Object.assign(closeups, small.closeups, { school: school.near, hotel: hotel.near, campus: (t, ...more) => (t.tall < LEAST ? closeups.civic : campus.near)(t, ...more) });
  for (const o of courts) {
    o.way = small.wayOf(o.building, seedOf(o.building), o) ?? { s: o.s, half: o.half };
    o.drive = o.building.known.kind === "hospital" ? hospital.driveOf(o.building, o) : small.driveOf(o.building, seedOf(o.building), o);
  }
  const busYards = planBusYards(known, {
    sidesOf: wallsOf, at, unit, height: (x, z) => ground(x, z) / vertical,
    around(own, metres) {
      const [l, r, n, f] = own.box.map((v, i) => v + ((i % 2 ? 1 : -1) * metres) / unit),
        near = (list) => (list ?? []).filter(({ box: b }) => !b || (b[0] < r && b[1] > l && b[2] < f && b[3] > n)),
        [roads, houses, lots] = [map.roads, map.buildings, map.parks].map(near),
        grounds = near(map.areas).filter(({ kind }) => kind === "water" || kind === "pitch"),
        carries = ({ kind, bridge }) => kind !== "path" && kind !== "rail" && !bridge,
        on = (o, x, z, more = 0) => o.p.some((q, i) => i && gapTo(o.p[i - 1], q, x, z) * unit < o.w / 2 + more);
      return {
        street(x, z) {
          const road = roads.find((o) => carries(o) && on(o, x, z));
          return road ? (road.kind === "service" ? 0.5 : pavementOf(road)) : null;
        },
        shut: (x, z) =>
          houses.some((o) => o !== own && inBox(o, x, z) && within(o.p, x, z)) ||
          grounds.some((o) => inBox(o, x, z) && within(o.rings[0], x, z)) ||
          roads.some((o) => !carries(o) && on(o, x, z, 1)) ||
          lots.some(({ mapped, ground: rings }) => mapped && rings.some((ring) => within(ring, x, z))),
      };
    },
  });
  const drives = courts.filter(({ drive }) => drive).concat(busYards.flatMap(({ building, side, out, ways }) => ways.map((s) => ({ building, side, deep: out, drive: { s, half: BUS_YARD.gate, deep: out } })))),
    /** The places before gates for lorries, and those of coaches. */
    yards = known.filter(({ front }) => front).flatMap((building) => {
      if (!GATES[building.known.kind] || (building.known.kind === "culture" && (seat(building).top - seat(building).foot) / vertical - seat(building).rise <= 7)) return [];
      const t = { b: building, sides: wallsOf(building), at },
        gates = gatesOf(t, building.front);
      return gates ? [{ building, ...gates }] : [];
    }).concat(busYards);
  /** Metres along the wall of a court and before it, or nothing further than `far` from its building. */
  function onCourt({ building: { box }, side: { a, ux, uz, nx, nz } }, x, z, far) {
    if (x < box[0] - far / unit || x > box[1] + far / unit || z < box[2] - far / unit || z > box[3] + far / unit) return null;
    const [dx, dz] = [(x - a.x) * unit, (z - a.y) * unit];
    return [dx * ux + dz * uz, dx * nx + dz * nz];
  }

  // ---------------------------------------------------------- Old houses

  /** A ridge of stacked tiles on a line of plaster through points [x, z, y] of the map, in metres `wide` and `tall`, and seen from below if it is `open`. */
  function spine(t, line, wide, tall, open = false) {
    const { roof } = t.b.tones,
      dark = roof.clone().multiplyScalar(0.72),
      ways = line.slice(1).map((q, i) => {
        const [dx, dz] = [q[0] - line[i][0], q[1] - line[i][1]],
          l = Math.hypot(dx, dz) || 1;
        return [dx / l, dz / l];
      }),
      // Where it bends, both pieces end on the line that halves the angle.
      across = line.map((_, i) => {
        const [[u, v], [r, s]] = [ways[Math.max(0, i - 1)], ways[Math.min(ways.length - 1, i)]],
          k = Math.max(0.5, 1 + u * r + v * s);
        return [-(v + s) / k, (u + r) / k];
      }),
      on = (i, k, up) => [line[i][0] + (across[i][0] * k * wide) / 2 / unit, line[i][2] + up * vertical, line[i][1] + (across[i][1] * k * wide) / 2 / unit];
    for (let b = 1; b < line.length; b++) {
      const a = b - 1,
        [u, v] = ways[a];
      for (const k of [-1, 1]) for (const [y0, y1, color] of compact ? [[-0.25, tall, dark]] : [[-0.25, tall * 0.45, C.plaster], [tall * 0.45, tall, dark]])
        t.face([on(a, k, y0), on(b, k, y0), on(b, k, y1), on(a, k, y1)], [-v * k, 0, u * k], color);
      if (open) t.face([on(a, -1, -0.25), on(b, -1, -0.25), on(b, 1, -0.25), on(a, 1, -0.25)], [0, -1, 0], C.post);
      t.face([on(a, -1, tall), on(b, -1, tall), on(b, 1, tall), on(a, 1, tall)], [0, 1, 0], roof);
      for (const [q, way] of [[a, a === 0 && -1], [b, b === line.length - 1 && 1]])
        if (way) t.face([on(q, -1, -0.25), on(q, 1, -0.25), on(q, 1, tall), on(q, -1, tall)], [u * way, 0, v * way], dark);
    }
  }
  /**
   * The roof of a house with four corners: slopes on all sides, of which those at both ends stop halfway
   * below an upright gable, and eaves that swing up towards the corners. False if it is no such house.
   */
  function gabled(t, eave) {
    const { pts } = t,
      { roof } = t.b.tones,
      long = (i) => Math.hypot(pts[(i + 1) % 4].x - pts[i % 4].x, pts[(i + 1) % 4].y - pts[i % 4].y) * unit,
      first = long(0) + long(2) >= long(1) + long(3) ? 0 : 1,
      // Across the ridge, which is less than the shorter walls where the corners are not square.
      half = Math.min(long(first + 1), long(first + 3), (2 * footprint(t.b.p, unit)) / (long(first) + long(first + 2))) / 2,
      bulges = pts.every((q, i) => {
        const [p, n] = [pts.at(i - 1), pts[(i + 1) % 4]];
        return (q.x - p.x) * (n.y - q.y) - (q.y - p.y) * (n.x - q.x) > 0;
      });
    if (half < 1.2 || !bulges) return false;
    const inset = Math.min(half, Math.min(long(first), long(first + 2)) / 2) * 0.42,
      [low, mid] = [moved(pts, 1.15, unit), moved(pts, -inset, unit)].map((ring) => pts.map((_, i) => {
        const q = ring[(i + first) % 4];
        return [q.x ?? q[0], q.y ?? q[1]];
      }));
    if (!sound(pts, moved(pts, -inset, unit)) || !sound(pts, moved(pts, 1.15, unit))) return false;
    const high = Math.max(1.6, half * 0.72),
      [y0, y1, y2] = [t.up(eave - 0.15), t.up(eave + high * 0.36), t.up(eave + high)],
      swing = compact ? 0 : 0.5 * vertical,
      mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f),
      parts = compact ? [0, 1] : [0, 0.22, 0.78, 1],
      raised = (f) => (f === 0 || f === 1 ? swing : 0),
      // The ridge runs from the middle of one gable to that of the other.
      ends = [mix(mid[3], mid[0], 0.5), mix(mid[1], mid[2], 0.5)],
      above = [ends[0], ends[1], ends[1], ends[0]];
    for (let i = 0; i < 4; i++) {
      const [a, b, c, d] = [low[i], low[(i + 1) % 4], mid[(i + 1) % 4], mid[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        out = [v, 0, -u],
        /** Along the eaves and up from them, so that the rolls of tiles run straight and end at the ridges. */
        at = ([x, z]) => [((x - a[0]) * u + (z - a[1]) * v) * unit, Math.abs((x - a[0]) * -v + (z - a[1]) * u) * unit],
        slope = (lo, hi, yl, yh) => parts.slice(1).forEach((to, k) => {
          const q = [mix(...lo, parts[k]), mix(...lo, to), mix(...hi, to), mix(...hi, parts[k])],
            ys = [yl(parts[k]), yl(to), yh, yh];
          t.face(q.map(([x, z], n) => [x, ys[n], z]), [0, 1, 0], roof, SOLID, q.map(at), FINISH.giwa);
        });
      slope([a, b], [d, c], (f) => y0 + raised(f), y1);
      if (i % 2 === 0) slope([d, c], [above[i], above[(i + 1) % 4]], () => y1, y2);
      else {
        const top = ends[i === 1 ? 1 : 0];
        t.face([[d[0], y1, d[1]], [c[0], y1, c[1]], [top[0], y2, top[1]]], out, C.gable);
      }
      // The edge of the tiles, and the boards that carry them.
      const wall = [pts[(i + first) % 4], pts[(i + first + 1) % 4]].map(({ x, y }) => [x, y]);
      parts.slice(1).forEach((to, k) => {
        const f = parts[k],
          [p, q] = [mix(a, b, f), mix(a, b, to)],
          [yp, yq] = [y0 + raised(f), y0 + raised(to)],
          [r, s] = [mix(...wall, f), mix(...wall, to)];
        t.face([[p[0], yp - 0.28 * vertical, p[1]], [q[0], yq - 0.28 * vertical, q[1]], [q[0], yq, q[1]], [p[0], yp, p[1]]], out, C.pale);
        t.face([[p[0], yp - 0.28 * vertical, p[1]], [q[0], yq - 0.28 * vertical, q[1]], [s[0], t.up(eave - 0.1), s[1]], [r[0], t.up(eave - 0.1), r[1]]], [0, -1, 0], C.post);
      });
    }
    // The ridges: down the hips, up along the gables, and the highest one with raised ends.
    for (let i = 0; i < 4; i++) spine(t, [[...low[i], y0 + swing], [...mid[i], y1], [...above[i], y2]], 0.42, 0.26, true);
    const lift = compact ? 0 : 0.25 * vertical;
    spine(t, [[...ends[0], y2 + lift], ...(compact ? [] : [0.2, 0.8]).map((f) => [...mix(...ends, f), y2]), [...ends[1], y2 + lift]], 0.5, 0.5);
    return true;
  }
  function oldHouse(t) {
    // On a slope it is dug in on one side and stands on a low wall on the other.
    const heights = t.pts.map(({ x, y }) => ground(x, y)),
      floor = Math.min(...heights) + 0.55 * (Math.max(...heights) - Math.min(...heights));
    t = { ...t, crest: floor, up: (metres, base = floor) => base + metres * vertical };
    /** A post or a door. There are thousands of them in a village, so each is a single face. */
    const plate = (side, s0, s1, out, y0, y1, color, kind) =>
      t.face([[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([s, y]) => {
        const [x, z] = t.at(side, s, out);
        return [x, t.up(y), z];
      }), [side.nx, 0, side.nz], color, kind);
    const { b, pts } = t,
      { roof, wall } = b.tones,
      straw = b.known.straw,
      eave = straw ? 2.1 : 2.7,
      around = t.sides.reduce((sum, o) => sum + o.l * unit, 0),
      half = footprint(b.p, unit) / around, // of a long house, half as deep as it is
      at = (by) => moved(pts, by, unit);
    batchAdd(t, at(straw ? 0.25 : 0.7), -2, straw ? 0.2 : 0.5, C.rock);
    let way = null; // the door in the sun, with the steps up to it
    t.batch.add(b.p, t.foot, t.up(eave), eave, wall, roof, SOLID);
    if (!compact) batchAdd(t, at(0.06), eave - 0.4, eave, straw ? C.timber : C.post);
    for (const side of t.sides) {
      const l = side.l * unit,
        bays = Math.max(1, Math.round(l / (straw ? 3.6 : 2.7)));
      if (l < 2) continue;
      for (let i = 0; i < bays; i++) {
        const s = (i / bays) * l;
        if (!compact) plate(side, Math.max(0, s - 0.16), s + 0.16, 0.12, 0, eave - 0.3, straw ? C.timber : C.post);
        // Doors of paper on a lattice, more of them on the sunny side.
        const m = s + l / bays / 2;
        if (l / bays <= 2 || noise(m, l + t.seed) >= (side.nz > 0.3 ? 0.85 : 0.35)) continue;
        if (straw || compact) {
          plate(side, m - 0.75, m + 0.75, 0.1, 0.4, 2, C.door, LIT);
          continue;
        }
        if (!way || side.nz > way.side.nz + 0.01 || (side === way.side && Math.abs(m - l / 2) < Math.abs(way.m - l / 2))) way = { side, m };
        plate(side, m - 0.95, m + 0.95, 0.08, 0.3, 2.2, C.post);
        for (const k of [-1, 1]) {
          plate(side, m + k * 0.45 - 0.38, m + k * 0.45 + 0.38, 0.1, 0.75, 2.08, C.paper, LIT);
          plate(side, m + k * 0.45 - 0.05, m + k * 0.45 + 0.05, 0.12, 0.75, 2.08, C.post);
        }
        for (const y of [1.15, 1.6]) plate(side, m - 0.83, m + 0.83, 0.12, y, y + 0.08, C.post);
      }
    }
    if (way) for (const [out, y] of [[1.1, 0.34], [1.5, 0.17]]) t.block(way.side, way.m - 1.1, way.m + 1.1, 0.6, out, -2, y, C.step, { base: floor });
    if (!straw && pts.length === 4 && gabled(t, eave)) return;
    // The roof: wide eaves, steeper towards the ridge, and corners that turn up under tiles.
    const between = (ring) => ring.flatMap((q, i) => {
      const n = ring[(i + 1) % ring.length];
      return compact ? [[q.x, q.y]] : [[q.x, q.y], [(q.x + n.x) / 2, (q.y + n.y) / 2]];
    });
    let deep = Math.min(half * 1.7, 5);
    while (deep > 0.6 && !sound(pts, at(-deep))) deep *= 0.8;
    const high = straw ? Math.max(1.4, deep * 0.75) : Math.max(1.5, deep * 0.72),
      lift = (y) => pts.flatMap(() => [t.up(eave + y + (straw || compact ? 0 : 0.35)), t.up(eave + y)].slice(0, compact ? 1 : 2));
    let wide = straw ? 0.7 : 1.15;
    while (wide > 0.2 && !sound(pts, at(wide))) wide *= 0.7; // a narrow yard between two wings
    const [low, mid, ridge] = [at(wide), at(-deep * (straw ? 0.35 : 0.5)), at(-deep * 0.93)].map(between);
    const profile = straw ? 0.62 : 0.4;
    skin(t, [{ p: low, y: lift(-0.15) }, { p: mid, y: t.up(eave + profile * high) }, { p: ridge, y: t.up(eave + high) }], roof,
      { mark: straw ? FINISH.straw : FINISH.giwa, close: true, flow: true });
    if (!straw) {
      const [l, m, r] = [low, mid, ridge].map((ring) => ring.filter((_, i) => compact || i % 2 === 0));
      pts.forEach((q, i) => {
        // Ridges run down to the outer corners only: water runs down in the others.
        const [p, n] = [pts.at(i - 1), pts[(i + 1) % pts.length]];
        if (((q.x - p.x) * (n.y - q.y) - (q.y - p.y) * (n.x - q.x)) > 0)
          spine(t, [[...l[i], t.up(eave + (compact ? -0.15 : 0.2))], [...m[i], t.up(eave + profile * high)], [...r[i], t.up(eave + high)]], 0.42, 0.3, true);
      });
    }
    // Its edge, seen from the street.
    skin(t, [{ p: low, y: lift(-0.45) }, { p: low, y: lift(-0.15) }], straw ? C.door : C.pale);
    skin(t, [{ p: low, y: lift(-0.45) }, { p: between(at(-0.1)), y: t.up(eave - 0.2) }], C.timber, { out: -1 });
  }

  // ------------------------------------------------------------ Outside

  return {
    /** Draws what the skyline needs of a known building. True if nobody else has to draw it. */
    shape(batch, b) {
      return shapes[b.known.kind]?.(tools(batch, b)) === true;
    },
    /** Outlines of the forecourts and of the yards of old houses, where no bed grows. */
    courts: (map.oldYards ?? []).map(({ ring }) => ring).concat(courts.flatMap((o) => (o.drive?.deep ? [o, { side: o.side, ...o.drive }] : [o])).concat(busYards.map(({ side, from, to, out }) => ({ side, s: (from + to) / 2, half: (to - from) / 2, deep: out }))).map(({ side, s, half, deep }) => [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([k, o]) => [
      side.a.x + ((s + k * half) * side.ux + o * deep * side.nx) / unit, side.a.y + ((s + k * half) * side.uz + o * deep * side.nz) / unit]))),
    /** Whether a building belongs to the skyline, however low it is. */
    seen: (b) => Boolean(b.known && b.known.kind !== "hanok"),
    /** Whether a point within `metres` lies in a yard of old houses, which is swept from afar as well. */
    inYard,
    ownRoof,
    /** The close-ups of the known places among some buildings: { shrubs, cars, names }, the last for signsMesh(). */
    near(batch, buildings) {
      const shrubs = [],
        cars = [],
        names = [],
        full = () => (batch.position.length - start) / 3 > KNOWN_CAP[compact ? "compact" : "desktop"];
      // Every old house is the only one to stand there, so none may be left out.
      for (const b of buildings) if (b.known?.kind === "hanok") oldHouse(tools(batch, b));
      const start = batch.position.length; // so the others are counted without them
      for (const b of buildings.filter((o) => o.front && o.known?.kind !== "hanok").sort((p, q) => p.known.place - q.known.place || q.known.lead - p.known.lead)) {
        if (full()) break;
        const front = { ...b.front, half: 0, deep: 0, ...(b.known.lead && courtOf(b)) },
          t = { ...tools(batch, b), names };
        if (!b.known.lead && b.known.kind !== "market") continue;
        (small.floors[b.known.kind] ?? court)(t, front);
        closeups[b.known.kind]?.(t, front, shrubs, cars);
      }
      return { shrubs, cars, names: names.filter(({ word }) => word) };
    },
    /** The points of the map below the lamps of the yards for coaches and of the stalls of markets. */
    lamps: busYards.flatMap((yard) => yardLamps(yard, at)).concat(known.filter((b) => b.known.kind === "market" && b.front).flatMap((b) => wallsOf(b).flatMap((side) => {
      // Before the stalls of a market, whose own lamps hang below the cloths.
      const l = side.l * unit,
        n = l < 14 ? 0 : Math.round(l / LAMP);
      // On a slope where no box stands the stalls are shut, see closeups.market.
      return Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * l)
        .filter((s) => footOf({ kind: "fruit", s, sign: { ...side, a: at(side, 0, STALL - 1.05) } }, { unit, vertical, level: ground }) !== null)
        .map((s) => at(side, s, STALL + 0.8)).filter(([x, z]) => !housed(x, z));
    }))),
    /** Where people come and go, as placePeople() wants it. */
    doors: courts.map(({ side: { a, ux, uz, nx, nz }, way: { s }, deep }) => [a.x + (s * ux + (deep * 0.7) * nx) / unit, a.y + (s * uz + deep * 0.7 * nz) / unit, "shop"]),
    /** Who is on the forecourts, on their way in or out or waiting, as placePeople() wants them. */
    visitors: courts.flatMap(({ side: { a, ux, uz, nx, nz }, way: { s, half }, deep, drive }, k) => {
      if (deep < 3 || half < 1) return [];
      return Array.from({ length: Math.min(compact ? 6 : 16, Math.round((half * deep) / 9)) }, (_, i) => {
        const [n, m] = [noise(k + 1.7, i * 3.1), noise(i * 5.3, k + 0.4)],
          // Most of them near the way in, and none in the planters beside it.
          u = (2 * n - 1) * Math.abs(2 * n - 1) * Math.max(half - 1, 1),
          o = deep >= 5 && Math.abs(u) > 3 ? deep * (0.45 + 0.5 * m) + 2.6 : 1.2 + m * (deep - 1.8),
          walking = noise(n, m) < 0.65,
          out = noise(m, n) < 0.5 ? 1 : -1;
        if (o > deep - 0.4 || (drive?.deep && Math.abs(s + u - drive.s) < drive.half + 1)) return null;
        return {
          x: a.x + ((s + u) * ux + o * nx) / unit, z: a.y + ((s + u) * uz + o * nz) / unit,
          ...(walking ? { ux: out * nx, uz: out * nz } : { ux: out * ux, uz: out * uz }), walking, look: n,
        };
      }).filter(Boolean);
    }).concat(busYards.flatMap((yard) => terminal.waiting(yard, at))),
    /** Whether a point within `metres` lies on a forecourt, below a canopy or in the yard of old houses. */
    covers: (x, z, metres = 0) =>
      inYard(x, z, metres) ||
      yards.some(({ building, side, from, to, out }) => {
        const [u, o] = onCourt({ building, side }, x, z, out + metres) ?? [Infinity];
        return u > from - metres && u < to + metres && o > -1 - metres && o < out + metres;
      }) ||
      courts.some((court) => {
        const [u, o] = onCourt(court, x, z, (court.drive?.deep ?? 26) + metres) ?? [Infinity];
        return (Math.abs(u - court.s) < court.half + metres && o > -1 - metres && o < court.deep + metres) ||
          (court.drive?.deep && Math.abs(u - court.drive.s) < court.drive.half + 1 + metres && o > -1 - metres && o < court.drive.deep + metres);
      }),
    /** Whether a point within `metres` lies where cars cross the pavement to a court. */
    drives: (x, z, metres = 0) =>
      drives.some((court) => {
        const deep = court.drive.deep ?? court.deep,
          [u, o] = onCourt(court, x, z, Math.max(deep, 27) + 5 + metres) ?? [Infinity];
        return Math.abs(u - court.drive.s) < court.drive.half + 1 + metres && o > -metres && o < deep + 5 + metres;
      }),
    /** Their dropped kerbs that begin in a `box`, as retail-driveways.js wants them. */
    gates: ([x0, x1, z0, z1]) => drives.flatMap(({ side: { a, ux, uz, nx, nz }, deep: near, drive: { s, half, deep = near } }) => {
      const at = (u) => [a.x + (u * ux + (deep - 0.2) * nx) / unit, a.y + (u * uz + (deep - 0.2) * nz) / unit],
        [x, z] = at(s - half);
      return x >= x0 && x < x1 && z >= z0 && z < z1 ? [{ ends: [at(s - half), at(s + half)], out: [nx, nz], top: 0.1, lift: 0.0021 }] : [];
    }),
  };
}
