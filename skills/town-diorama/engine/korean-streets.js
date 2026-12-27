import { Color } from "three";
import { addBar, addTurned } from "./bars.js";
import { flatPieces } from "./road-paint.js";
import { pavementOf } from "./road-metres.js";
import { isMajor, isRamp, lanesEachWay } from "./road-flow.js";

// What tells a street in Korea from one elsewhere: the red ground and the yellow signs before a school, yellow
// and white humps in the lanes, and what stands at the back of the pavement: a letter box, a bin for old clothes with
// the bags of the day beside it, the cabinet of the power company, a rack with banners.
//
// planStreets() finds the places once for the whole town, addPaint() and addThings() draw those of a chunk into its mesh.

const SOLID = -1, // codes of the `facade` attribute, see buildingMaterial() in region.js
  PAINT = -4;
const LIFT = 0.0007, // units above the ground, as the bars of a crossing
  OVER = 0.00025; // and of the number above the red ground
const tone = (hex) => new Color(hex);
const C = {
  red: tone("#a8523f"), white: tone("#f4f2ea"), yellow: tone("#e3ae2c"), steel: tone("#8d9698"), dark: tone("#444d50"),
  post: tone("#c23a2c"), slot: tone("#5a1f1a"), bin: ["#3f7a52", "#4b6f9a", "#c98a3a"].map(tone), bag: ["#e9e6da", "#dfe3e0", "#e8d9a0", "#d9e4ec"].map(tone),
  cabinet: ["#8f9a8c", "#a3a79b"].map(tone), lid: tone("#7a8478"), cloth: tone("#e9e6dc"), foot: tone("#b3aea2"),
};
/** What is written on the signs, for the picture of the words, see signMaterial(). */
const ZONE = "어린이보호구역",
  LIMIT = "30",
  BANNERS = ["산불 조심", "김장 나눔 행사", "마을 노래자랑", "벼룩시장 열립니다", "건강검진 받으세요", "봄맞이 대청소", "도서관 회원 모집", "어르신 한글교실", "불법 주차 금지", "전통시장 장날"];
export const streetWords = [ZONE, LIMIT, ...BANNERS];
const plate = { board: "#e8b730", ink: "#26292b", shine: [0.1, 0.02] },
  limit = { board: "#f4f2ea", ink: "#b8352a", shine: [0.1, 0.02] },
  cloths = [["#f2efe6", "#2b4a7a"], ["#e9c23f", "#8c2f24"], ["#f2efe6", "#a83a2e"], ["#3f7a5a", "#f7f3e6"], ["#2f5f95", "#f7f3e6"], ["#f2efe6", "#2f6a4a"]].map(([board, ink]) => ({ board, ink, shine: [0.05, 0.02] }));

const ZONED = new Set(["minor", "tertiary", "secondary", "primary"]),
  SCHOOLS = new Set(["school", "kindergarten"]);
const FAR = 85, // metres from the middle of a school to its street
  GATE = 24, // from there to the red ground, on both sides
  PATCH = 10, // its length along the street
  HUMP = 3.2, // that of a hump
  EVERY = 74, // metres from one hump to the next
  MOUTH = 11, // from a hump to the edge of another street
  LIVED = 16, // to the next house, as nobody builds one between fields
  STRAIGHT = 0.985; // the cosine that a street may turn by below paint

const noise = (x, z, k = 0) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
/** The segment of a road some metres from its start, and the place there, or null beyond its ends. */
function placeOn(line, metres, unit) {
  const seg = line.find((o) => metres >= o.from && metres <= o.from + o.l * unit);
  if (!seg) return null;
  const s = (metres - seg.from) / unit;
  return { seg, x: seg.a[0] + seg.ux * s, z: seg.a[1] + seg.uz * s, ux: seg.ux, uz: seg.uz, at: metres };
}
const lengthOf = (line, unit) => (line.length ? line.at(-1).from + line.at(-1).l * unit : 0);

/**
 * Where paint and things go: { patches, humps, signs, spots }. `index` is that of regional-streets.js and `crossings` are
 * places [x, z] of the map. The `spots` are only wishes, as what else stands there is known when a chunk is drawn.
 */
export function planStreets({ roads, buildings }, index, { unit, crossings }) {
  const patches = [], humps = [], signs = [], spots = [];
  const metres = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) * unit;
  /** Whether a street goes straight on for some metres both ways, on the ground, and meets no other within `mouth` metres of its kerb. */
  function open(line, at, reach, mouth) {
    const spot = placeOn(line, at, unit),
      ends = [at - reach, at + reach].map((s) => placeOn(line, s, unit));
    if (!spot || ends.some((o) => !o || o.ux * spot.ux + o.uz * spot.uz < STRAIGHT) || spot.seg.deck || ends.some(({ seg }) => seg.deck)) return null;
    if (spot.seg.road.sunk || crossings.some(([x, z]) => Math.hypot(x - spot.x, z - spot.z) * unit < reach + 5)) return null;
    const met = index.near(spot.x, spot.z, reach + mouth + 12).some(({ seg, foot }) => seg.line !== line && foot.d * unit < seg.w / 2 + mouth);
    return met || index.built(spot.x, spot.z, 1) ? null : spot;
  }
  // Schools, and the street that each of them lies at.
  for (const { p, known } of buildings) {
    if (!SCHOOLS.has(known?.kind)) continue;
    const x = p.reduce((sum, q) => sum + q[0], 0) / p.length,
      z = p.reduce((sum, q) => sum + q[1], 0) / p.length,
      hit = index.pick(x, z, FAR, (seg, d) => (ZONED.has(seg.kind) && !seg.deck && !isRamp(seg) && !seg.flow?.oneway && index.settled(...seg.a, 40) ? d - seg.w / 2 : Infinity));
    if (!hit) continue;
    const { seg, foot } = hit,
      gate = seg.from + foot.t * unit;
    for (const way of [-1, 1])
      for (const more of [0, 6, 12, -6, 18]) {
        const spot = open(seg.line, gate + way * (GATE + more), PATCH / 2, 2);
        if (!spot) continue;
        // A gym or a second school may share the street.
        if (patches.some((o) => metres(o, spot) < 2.5 * PATCH)) break;
        patches.push(spot);
        signs.push({ ...spot, way: -way }); // whoever drives in sees it
        break;
      }
  }
  for (const road of roads) {
    if (!ZONED.has(road.kind) || road.bridge) continue;
    const line = index.segments(road),
      long = lengthOf(line, unit);
    if (!line.length) continue;
    const major = isMajor(road);
    if (!major && road.w >= 5)
      for (let at = Math.min(long / 2, EVERY / 2), k = 0; at < long; at += EVERY, k++) {
        if (long < 34) break;
        const spot = [0, 7, -7, 14, -14].map((more) => open(line, at + more, HUMP / 2, MOUTH)).find(Boolean);
        if (!spot || noise(spot.x, spot.z) > 0.66 || !index.settled(spot.x, spot.z, LIVED)) continue;
        if ([...patches, ...humps].some((o) => metres(o, spot) < 20)) continue;
        humps.push(spot);
      }
    const kinds = major ? [["post", 210], ["cabinet", 125], ["banners", 110]] : road.w >= 5 ? [["clothes", 78]] : [];
    for (const [n, [kind, every]] of kinds.entries())
      for (let at = every * (0.25 + 0.5 * noise(line[0].a[0], line[0].a[1], n)), k = 0; at < long; at += every, k++)
        {
          const o = placeOn(line, at, unit);
          // Two streets that meet share theirs.
          if (o && !spots.some((q) => q.kind === kind && metres(o, q) < every * 0.6)) spots.push({ kind, line, at, x: o.x, z: o.z, side: noise(at, k, n) < 0.5 ? 1 : -1 });
        }
  }
  return { patches, humps, signs, spots };
}

/* ---------- Paint ---------- */

/** What of a convex outline lies where `t` is between two limits; its corners are [s, t]. */
function between(outline, low, high) {
  for (const [limit, sign] of [[low, 1], [high, -1]])
    outline = outline.flatMap((p, i) => {
      const q = outline[(i + 1) % outline.length],
        [u, v] = [sign * (p[1] - limit), sign * (q[1] - limit)],
        cut = u * v < 0 ? [[p[0] + ((q[0] - p[0]) * u) / (u - v), limit]] : [];
      return u >= 0 ? [p, ...cut] : cut;
    });
  return outline;
}
/** The strokes of "30", as rectangles [across, along, wide, long] in a field that is 1 by 1 and read from below. */
const THREE = [[0.21, 0.94, 0.42, 0.12], [0.21, 0.5, 0.42, 0.12], [0.21, 0.06, 0.42, 0.12], [0.36, 0.5, 0.12, 1]],
  NOUGHT = [[0.79, 0.94, 0.42, 0.12], [0.79, 0.06, 0.42, 0.12], [0.64, 0.5, 0.12, 1], [0.94, 0.5, 0.12, 1]];

/** Draws the red ground and the humps whose middle is `here`. Phones go without the letters on it. */
export function addPaint(batch, { patches, humps }, { unit, ground, compact, here }) {
  function paint({ x, z, ux, uz }, outline, color, kind = PAINT, lift = LIFT) {
    if (outline.length < 3) return;
    let p = outline.map(([s, t]) => [x + (ux * s - uz * t) / unit, z + (uz * s + ux * t) / unit]);
    const area = p.reduce((sum, [a, b], i) => sum + a * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * b, 0);
    if (area > 0) p = p.reverse();
    for (const piece of flatPieces(p, ground)) {
      const [first] = piece.map(([u, v]) => batch.push(u, ground(u, v) + lift, v, 0, 1, 0, color, 0, 0, kind));
      for (let i = 2; i < piece.length; i++) batch.index.push(first, first + i - 1, first + i);
    }
  }
  const field = (s0, s1, t0, t1) => [[s0, t0], [s1, t0], [s1, t1], [s0, t1]];
  for (const spot of patches) {
    if (!here(spot.x, spot.z)) continue;
    const { seg } = spot,
      half = seg.w / 2,
      major = isMajor(seg),
      each = major ? lanesEachWay(seg) : 1,
      lane = half / each;
    for (const side of major ? [-1, 1] : [0]) {
      // Between the lines that road-paint.js draws, so that these stay as they are. A lane has none.
      const fields = side ? Array.from({ length: each }, (_, i) => [i * lane + 0.42, i === each - 1 ? half - 0.8 : (i + 1) * lane - 0.25]) : [[-half + 0.35, half - 0.35]];
      for (const [i, [from, to]] of fields.entries()) {
        const [t0, t1] = side ? [Math.min(side * from, side * to), Math.max(side * from, side * to)] : [from, to],
          // Traffic keeps right, and reads the number from there.
          way = side || 1,
          wide = Math.min(2.1, (t1 - t0) * 0.72),
          long = compact ? 0 : PATCH * 0.45,
          mid = (t0 + t1) / 2;
        const strokes = long && i === fields.length - 1 ? [...THREE, ...NOUGHT].map(([a, s, w, l]) => {
          const [u, v] = [way * (s - 0.5) * long, mid + way * (a - 0.5) * wide];
          return field(u - (l * long) / 2, u + (l * long) / 2, v - (w * wide) / 2, v + (w * wide) / 2);
        }) : [];
        paint(spot, field(-PATCH / 2, PATCH / 2, t0, t1), C.red, SOLID);
        for (const stroke of strokes) paint(spot, stroke, C.white, PAINT, LIFT + OVER);
      }
    }
  }
  for (const spot of humps) {
    if (!here(spot.x, spot.z)) continue;
    const half = spot.seg.w / 2 - 0.25,
      wide = compact ? 1.4 : 0.7,
      lean = 1.3;
    // Slanting bars of yellow and white in turn.
    for (let t = -half - lean, k = 0; t < half; t += wide, k++)
      paint(spot, between([[-HUMP / 2, t], [HUMP / 2, t + lean], [HUMP / 2, t + lean + wide], [-HUMP / 2, t + wide]], -half, half), k % 2 ? C.white : C.yellow);
  }
}

/* ---------- Things ---------- */

const SIZE = { post: [0.25, 0.3], clothes: [0.9, 0.3], cabinet: [0.9, 0.45], banners: [2.7, 0.35] }; // metres, half along the street and the radius of a walker's way around
const BACK = new Set(["clothes", "banners"]);
/** Draws one thing at a place with a frame along the street, `fx, fz` toward it. Returns what is written on it. */
const DRAW = {
  /** The red box for letters. */
  post({ box }, n, compact) {
    box(0, 0, 0.36, 0.32, 0, 0.16, C.dark);
    box(0, 0, 0.5, 0.42, 0.16, 1.18, C.post);
    if (compact) return;
    box(0, 0, 0.44, 0.36, 1.18, 1.28, C.post);
    box(0, 0.215, 0.32, 0.03, 0.92, 0.99, C.slot);
    box(0, 0.215, 0.3, 0.02, 0.5, 0.74, C.white);
  },
  /** The bin for old clothes, and rubbish bags that wait for the lorry. */
  clothes({ box, turned }, n, compact) {
    const color = C.bin[Math.floor(n * 97) % C.bin.length];
    box(-0.5, 0, 0.72, 0.56, 0.05, 1.42, color);
    if (compact) return;
    box(-0.5, 0, 0.8, 0.64, 1.42, 1.5, C.dark);
    box(-0.5, 0.29, 0.5, 0.05, 1.05, 1.26, C.dark);
    box(-0.5, 0.29, 0.44, 0.03, 0.55, 0.85, C.white);
    const bags = 1 + Math.floor(n * 31) % 4;
    for (let i = 0; i < bags; i++) {
      const r = 0.2 + 0.07 * ((n * 13 + i * 0.37) % 1),
        color = C.bag[(Math.floor(n * 53) + i) % C.bag.length];
      turned(0.2 + (i % 3) * 0.4, i > 2 ? 0.28 : -0.05 + 0.12 * (i % 2), [[0, r * 0.75], [r * 0.75, r, color], [r * 1.5, r * 0.55, color], [r * 1.85, 0.05, color], [r * 2.1, 0.09, color]], 7);
    }
  },
  /** The cabinet where the cables of the power company come up. */
  cabinet({ box }, n, compact) {
    const color = C.cabinet[n < 0.5 ? 0 : 1],
      wide = n * 7 % 1 < 0.5 ? 1.7 : 1.2;
    box(0, 0, wide + 0.16, 0.86, 0, 0.14, C.foot);
    box(0, 0, wide, 0.72, 0.14, 1.36, color);
    if (compact) return;
    box(0, 0, wide + 0.08, 0.8, 1.36, 1.44, C.lid);
    box(0, 0.365, 0.03, 0.02, 0.2, 1.3, C.lid);
    for (const s of [-0.2, 0.2]) box(s, 0.375, 0.05, 0.03, 0.7, 0.86, C.dark);
    box(-wide / 4 - 0.1, 0.368, 0.22, 0.02, 1, 1.2, C.yellow);
  },
  /** A rack with three banners, one above the other. */
  banners({ box, word }, n) {
    for (const s of [-2.6, 0, 2.6]) if (s || n < 2) box(s, s ? 0 : -0.1, 0.1, 0.1, 0, s ? 3.5 : 3.3, C.steel);
    for (const y of [0.72, 1.62, 2.52, 3.42]) box(0, -0.02, 5.2, 0.06, y - 0.03, y + 0.03, C.steel);
    for (let i = 0; i < 3; i++) {
      const look = cloths[(Math.floor(n * 61) + i * 5) % cloths.length],
        text = BANNERS[(Math.floor(n * 89) + i * 3) % BANNERS.length];
      box(0, 0.02, 4.9, 0.03, 0.8 + 0.9 * i, 1.54 + 0.9 * i, C.cloth);
      word(0, 0.05, 1.17 + 0.9 * i, 4.9, 0.74, text, look);
    }
  },
};

/** Draws with metres along the street, toward it and up. `signs` gets what signsMesh() of shop-signs.js needs. */
function penAt(batch, { x, z, ex, ez, fx, fz, foot }, { unit, vertical }, signs) {
  const at = (s, q) => [x + (ex * s + fx * q) / unit, z + (ez * s + fz * q) / unit];
  return {
    at,
    box: (s, q, long, deep, y0, y1, wall, roof = wall) => batch.add(
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(s + (a * long) / 2, q + (b * deep) / 2)),
      foot + (y0 ? y0 : -0.3) * vertical, foot + y1 * vertical, y1 - y0, wall, roof, SOLID,
    ),
    turned: (s, q, rings, sides) => addTurned(batch, ...at(s, q), rings.map(([y, r, color]) => [foot + y * vertical, r / unit, color]), sides),
    // The direction of a board leads to the left of whoever reads it, see signsMesh().
    word: (s, q, y, wide, tall, word, look) => signs.push({ a: at(s, q), ux: -fz, uz: fx, nx: fx, nz: fz, foot, s: 0, y, wide, tall, lip: 0.02, word, look }),
  };
}

/**
 * Draws the things of a chunk and the signs of its school streets. `free(x, z, metres)` tells whether nothing stands
 * and nobody passes around a place, `built` whether that is in a house, and `apart` whether it keeps off the poles. Returns `things` as { x, z, radius }, which
 * others keep off, and the `signs` with their words.
 */
export function addThings(batch, plan, { unit, vertical, level, compact, here, free, built, apart, index }) {
  const things = [], signs = [];
  for (const { kind, line, at, side, x: nearX, z: nearZ } of plan.spots) {
    // Or each of the chunks around it would find a place of its own for it.
    if (!here(nearX, nearZ)) continue;
    const [half, room] = SIZE[kind];
    search: for (const way of [side, -side])
      for (const more of [0, 5, -5, 10, -10, 16, -16, 23, -23, 31, -31]) {
        const o = placeOn(line, at + more, unit);
        if (!o || o.seg.deck) continue;
        const { seg, ux, uz } = o,
          walk = pavementOf(seg),
          rack = kind === "banners",
          behind = BACK.has(kind),
          // In line with the poles and the lamps, and turned to those who walk by. Lanes have no room for that beside
          // their walkers, so there it is behind the pavement. Banners are for the drivers.
          out = seg.w / 2 + (behind ? walk + 0.2 : 0.2) + room,
          turn = behind ? way : -way,
          [ex, ez, fx, fz] = [turn * ux, turn * uz, turn * uz, -turn * ux],
          x = o.x - (way * uz * out) / unit,
          z = o.z + (way * ux * out) / unit;
        if (!here(x, z)) continue;
        const spots = [-half, 0, half].map((s) => [x + (ex * s) / unit, z + (ez * s) / unit]),
          // Nobody wants banners before a window.
          wall = rack ? [0.8, 2.5, 5] : [];
        if (!spots.every(([u, v]) => free(u, v, room) && apart(u, v))) continue;
        if (spots.some(([u, v]) => [0, ...wall].some((d) => built(u - (fx * d) / unit, v - (fz * d) / unit)))) continue;
        // Where a street bends or another one comes in, that place may be in the way of those who walk there.
        if (behind && spots.some(([u, v]) => index.near(u, v, 14).some(({ seg: other, foot: on }) => !other.deck && on.d * unit < other.w / 2 + pavementOf(other) + room))) continue;
        // Nor at the kerb in the mouth of another one, a lane without a pavement among them.
        if (!behind && spots.some(([u, v]) => index.near(u, v, 14).some(({ seg: other, foot: on }) => other.line !== seg.line && !other.deck && on.d * unit < other.w / 2 + room + 0.3))) continue;
        if (things.some((q) => Math.hypot(q.x - x, q.z - z) * unit < 9) || index.crossed(seg, x, z)) continue;
        const levels = spots.map(([u, v]) => level(u, v)),
          foot = Math.min(...levels);
        if (Math.max(...levels) - foot > 0.3 * vertical) continue; // it would stand askew
        DRAW[kind](penAt(batch, { x, z, ex, ez, fx, fz, foot }, { unit, vertical }, signs), noise(x, z), compact);
        for (let s = -half; s <= half + 1e-6; s += half) things.push({ x: x + (ex * s) / unit, z: z + (ez * s) / unit, radius: room, kind });
        break search;
      }
  }
  // At the right hand of whoever drives toward the school.
  for (const { seg, x, z, ux, uz, way } of plan.signs) {
    const [dx, dz] = [ux * way, uz * way],
      out = seg.w / 2 + 0.45,
      // A pole may stand just there.
      place = [4.2, 5.6, 2.8, 7].map((on) => [x - (dz * out + dx * on) / unit, z + (dx * out - dz * on) / unit]).find(([u, v]) => apart(u, v) && !built(u, v));
    if (!place || !here(...place)) continue;
    const [u, v] = place;
    const foot = level(u, v),
      pen = penAt(batch, { x: u, z: v, ex: -dz, ez: dx, fx: -dx, fz: -dz, foot }, { unit, vertical }, signs);
    addBar(batch, [u, foot - 0.3 * vertical, v], [u, foot + 3.5 * vertical, v], 0.09 / unit, C.steel);
    pen.box(0, 0.06, 1.7, 0.05, 2.95, 3.5, C.yellow);
    pen.word(0, 0.09, 3.22, 1.66, 0.5, ZONE, plate);
    pen.box(0, 0.06, 0.72, 0.05, 2.2, 2.88, C.post);
    pen.word(0, 0.09, 2.54, 0.58, 0.55, LIMIT, limit);
    things.push({ x: u, z: v, radius: 0.25, kind: "sign" });
  }
  return { things, signs };
}
