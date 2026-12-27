import { footprint } from "./building-types.js";
import { moved } from "./known-detail.js";
import { within } from "./known-places.js";

// The car park with open storeys that many a town office, market and shopping street has: floors with a rail of
// concrete around them, cars behind it, a dark core with lamps, a stair tower at one end and more cars on the
// roof. known-small.js hands over its tools as `kit`. `u` counts from the end of the front with the stairs.

const SOLID = -1,
  LIT = -3,
  CLOTH = -4; // glows softly in its own colour at night
const STOREY = 3.1,
  RAIL = 1.05, // metres of wall around each floor
  SLAB = 0.4,
  BAY = 2.6,
  NOSE = 3.4, // from the wall to the middle of a car. Its shade on the floor ends before the rail
  DEEP = 5.6, // from the wall to the end of a bay
  STAIRS = { from: 0.15, wide: 3.3, deep: 4.6, over: 2.9 };

/** Pure. The storeys of a car park `tall` metres high, and the gate in its front: metres from the end with the stairs, and half of its width. */
export const storeysOf = (tall) => Math.max(2, Math.round(tall / STOREY));
export function gateOf({ length }) {
  const half = length < 17 ? 2.2 : 3.2;
  return { u: Math.max(STAIRS.from + STAIRS.wide + 0.9 + half, Math.min(length * 0.62, length - half - 0.8)), half };
}
/** Pure. The middles of the bays along a wall of `l` metres, none of them in a corner that belongs to the next wall. */
export function baysAlong(l) {
  const room = l - 2 * (DEEP + 0.4),
    n = Math.max(0, Math.floor(room / BAY));
  return Array.from({ length: n }, (_, i) => l / 2 + (i - (n - 1) / 2) * BAY);
}

/** Pure. Metres from the corner of two walls, one after the other, to the middle of the first column along either. */
export function cornerRoom(p, q) {
  const [turn, on] = [Math.abs(p.ux * q.uz - p.uz * q.ux), p.ux * q.ux + p.uz * q.uz];
  // Inside the corner the angle is sharp where the walls turn back. It is 0.5 m from the face of a column to its back.
  return 0.25 + (on < 0 ? Math.min(3, (0.5 * -on) / Math.max(turn, 0.1)) : 0);
}

export function createDeck({ C, unit, vertical, ground, compact, noise, levelOf, girdle, name, pane, from, span, same, word }) {
  /** How far the dark core stays behind the walls. A narrow house has no room for bays. */
  function depthOf(t) {
    for (const by of [DEEP + 0.5, 3, 1.4]) {
      const ring = moved(t.pts, -by, unit);
      if (ring.every(({ x, y }) => within(t.b.p, x, y)) && ring.every((q, i) => {
        const k = (i + 1) % ring.length;
        return (ring[k].x - q.x) * (t.pts[k].x - t.pts[i].x) + (ring[k].y - q.y) * (t.pts[k].y - t.pts[i].y) > 0;
      })) return by;
    }
    return 0.6;
  }
  function parts(t, front) {
    const floors = storeysOf(t.tall),
      gate = gateOf(front);
    return { floors, storey: t.tall / floors, gate: { ...gate, s: from(t, front, gate.u) }, stairs: span(t, front, STAIRS.from, STAIRS.from + STAIRS.wide) };
  }
  function shape(t, front) {
    const { floors, storey, gate, stairs } = parts(t, front),
      { wall, roof, mark, parts: { shade, floor, trim } } = t.b.tones;
    girdle(t, t.deep, t.tall - SLAB, -depthOf(t), shade);
    girdle(t, t.deep, 0.02, 0.01, trim, { top: floor });
    for (let k = 1; k <= floors; k++) girdle(t, k * storey - SLAB, k * storey, 0.01, wall, { top: k < floors ? floor : roof });
    for (const o of t.sides) {
      const l = o.l * unit,
        rails = same(o, front.side) ? [[0, gate.s - gate.half], [gate.s + gate.half, l]] : [[0, l]];
      for (let k = 0; k <= floors; k++) for (const [a, b] of k ? [[0, l]] : rails) if (b - a > 0.3) t.block(o, a, b, -0.22, 0.01, k * storey - 0.05, k * storey + RAIL, wall);
      // Columns between every two bays, but none in the gate.
      const count = Math.max(1, Math.round(l / ((compact ? 4 : 2) * BAY)));
      // In a sharp corner they stand further in, or they would come out of the other wall.
      const n = t.sides.length,
        at = t.sides.indexOf(o),
        [first, last] = [[t.sides[(at + n - 1) % n], o], [o, t.sides[(at + 1) % n]]].map(([p, q]) => cornerRoom(p, q));
      for (let i = 0; i <= count; i++) {
        const m = Math.min(l - last, Math.max(first, (l * i) / count));
        if (!same(o, front.side) || Math.abs(m - gate.s) > gate.half + 0.2) t.block(o, m - 0.22, m + 0.22, -0.5, 0.06, t.deep, t.tall - 0.1, trim);
      }
    }
    // The stairs, with a strip of glass over all floors. In a sharp corner they are no deeper than the wall beside them allows.
    let back = Math.min(STAIRS.deep, footprint(t.b.p, unit) / (front.side.l * unit) - 1.6);
    while (back > 0.4 && !stairs.every((s) => within(t.b.p, ...t.at(front.side, s, -back)))) back -= 0.2;
    t.block(front.side, stairs[0], stairs[1], -back, 0.25, t.deep, t.tall + STAIRS.over, mark, { top: C.pale });
    for (let k = 0; k <= floors; k++) pane(t, front.side, stairs[0] + 0.5, stairs[1] - 0.5, k * storey + (k ? 0.5 : 0), k * storey + 2.3, 0.3, C.glass, { kind: k ? LIT : SOLID });
    return true;
  }
  function near(t, front, shrubs, cars) {
    const { side } = front,
      { floors, storey, gate, stairs } = parts(t, front),
      { parts: { warn, sign, floor } } = t.b.tones,
      inner = depthOf(t),
      base = levelOf(t, side, gate.s, gate.half),
      roomy = inner > DEEP,
      placed = [];
    // At night each floor lies in the light of its lamps. These themselves are below the ceiling, where only people in the street see them.
    const [out, edge, back] = [-0.24, 0.01, -inner].map((by) => moved(t.pts, by, unit)),
      /** What reaches from the rails to the core all around, `y` metres up, seen from above or from below. */
      storeyFace = (ring, y, way, color) => ring.forEach((a, i) => {
        const j = (i + 1) % ring.length;
        t.face([a, ring[j], back[j], back[i]].map(({ x, y: z }) => [x, t.up(y), z]), [0, way, 0], color, CLOTH);
      });
    for (let k = 0; k < floors; k++) {
      storeyFace(out, k * storey + 0.03, 1, floor);
      storeyFace(edge, (k + 1) * storey - SLAB + 0.005, -1, C.pale);
    }
    for (const o of t.sides) for (let k = 0; k < floors; k++) {
      const l = o.l * unit;
      if (l > 2 * inner + 2) pane(t, o, inner + 0.6, l - inner - 0.6, k * storey + 2.15, k * storey + 2.35, 0.06 - inner, C.warm, { kind: LIT });
    }
    // Cars with their noses to the rails, and on the roof between white lines.
    const line = (o, m, y) => t.face([[m - 0.06, -0.4], [m + 0.06, -0.4], [m + 0.06, -DEEP], [m - 0.06, -DEEP]].map(([s, u]) => {
      const [x, z] = t.at(o, s, u);
      return [x, t.up(y), z];
    }), [0, 1, 0], C.line);
    if (roomy) t.sides.forEach((o, n) => {
      const bays = baysAlong(o.l * unit),
        front = same(o, side),
        clear = (m, k) => !front || ((k > 0 || Math.abs(m - gate.s) > gate.half + BAY / 2) && (m + BAY / 2 < stairs[0] - 0.2 || m - BAY / 2 > stairs[1] + 0.2));
      for (let k = compact ? floors : 0; k <= floors; k++) for (const [i, m] of bays.entries()) {
        if (!clear(m, k)) continue;
        const top = k === floors;
        if (top) for (const way of i ? [1] : [-1, 1]) line(o, m + (way * BAY) / 2, t.tall + 0.03);
        const own = noise(t.seed * 31 + n * 7.1 + i, k * 3.7 + 1.3);
        if (own > (top ? 0.5 : 0.62)) continue;
        const [x, z] = t.at(o, m, -NOSE),
          way = own < 0.2 ? -1 : 1;
        // Two walls that meet in a sharp corner would share a place.
        if (placed.some((o) => o.k === k && Math.hypot(o.x - x, o.z - z) * unit < 2.5)) continue;
        placed.push({ x, z, k });
        cars.push({ x, z, y: t.up(k * storey + 0.05), ux: way * o.nx, uz: way * o.nz, rise: 0, lean: 0, size: 1, look: noise(i + n * 5, k + t.seed) });
      }
    });
    // The floor lies on the highest ground below the house. A ramp leads up to it where the gate lies lower.
    const step = (t.crest - ground(...t.at(side, gate.s, 0.3))) / vertical,
      ramp = Math.min(7 * step, front.deep - 0.5);
    if (step > 0.12 && ramp > 0.5) {
      const [a, b] = [gate.s - gate.half, gate.s + gate.half],
        on = (s, o, top) => {
          const [x, z] = t.at(side, s, o);
          return [x, top ? t.up(0.03) : ground(x, z) + 0.003, z];
        };
      t.face([on(a, 0.02, true), on(b, 0.02, true), on(b, ramp), on(a, ramp)], [0, 1, 0], C.apron2);
      for (const [s, way] of [[a, -1], [b, 1]]) t.face([on(s, 0.02), on(s, 0.02, true), on(s, ramp)], [way * side.ux, 0, way * side.uz], C.concrete);
    }
    // Above the gate a dark board with the name, below it a bar for all that is too high, and a barrier on both lanes.
    const over = storey - SLAB;
    t.block(side, gate.s - gate.half - 0.5, gate.s + gate.half + 0.5, 0, 0.16, over, storey + RAIL, sign);
    name(t, side, gate.s, 2 * gate.half, (over + storey + RAIL) / 2, 0.95, 0.18, { board: "#33393d", ink: "#f4f1e6", shine: [0.05, 0.9] });
    name(t, side, (stairs[0] + stairs[1]) / 2, STAIRS.wide - 0.5, t.tall + STAIRS.over / 2 + 0.35, 1.5, 0.28, { board: "#f1eee6", ink: "#3f5a69", shine: [0.75, 0.05] }, word);
    for (let i = 0, n = compact ? 4 : 10; i < n; i++) {
      const [a, b] = [i, i + 1].map((j) => gate.s - gate.half + (2 * gate.half * j) / n);
      t.block(side, a, b, 0.05, 0.17, over - 0.35, over - 0.13, i % 2 ? C.dark : warn);
    }
    for (const way of [-1, 1]) {
      t.block(side, gate.s + way * (gate.half + 0.05) - 0.12, gate.s + way * (gate.half + 0.05) + 0.12, 0.1, 0.34, 0, 1.1, warn, { base });
      if (compact) continue;
      const ends = [gate.s + way * (gate.half - 0.1), gate.s + way * 0.45].sort((a, b) => a - b);
      t.block(side, ends[0], ends[1], -0.75, -0.66, 0.85, 0.97, way > 0 ? warn : C.white);
      t.block(side, gate.s + way * (gate.half - 0.25) - 0.16, gate.s + way * (gate.half - 0.25) + 0.16, -0.95, -0.55, 0, 1.05, C.steel);
    }
    if (!compact) t.block(side, gate.s - 0.3, gate.s + 0.3, -2.6, -0.5, 0, 0.18, C.pale);
  }
  return { shape, near };
}
