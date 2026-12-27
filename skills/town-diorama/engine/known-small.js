import { footprint } from "./building-types.js";
import { CLAD, DRIVES, axisOf, middleOf, within } from "./known-places.js";
import { createDeck, gateOf } from "./known-deck.js";
import { OFFICE_COURTS, createOffices } from "./known-offices.js";
import { SITE_GATE, createSite } from "./known-site.js";
import { FINISH } from "./roof-finish.js";

// The smaller places of a town that everybody knows: the fire station, the bath house, the church, the
// kindergarten, the parking tower, the car park with open storeys, the inn and the building site. known-detail.js draws them with its own tools, handed
// over as `kit`. As there, `shapes` are what makes a place one from afar and `closeups` the rest.
// Each keeps a clean piece of wall above its way in for its name, see `names`.

const SOLID = -1,
  LIT = -3,
  CLOTH = -4;
/** What stands on the walls of car parks besides their names. */
export const PARK_WORD = "주차";
/** Metres of the forecourt to both sides of its middle, and how deep it is. */
export const SMALL_COURTS = { fire: [26, 13], bath: [8, 6], church: [9, 9], kindergarten: [22, 12], parkingtower: [7, 10], parkingdeck: [13, 9], inn: [9, 7], construction: [26, 7], metro: [11, 7], ...OFFICE_COURTS };

export function createSmall({ C, unit, vertical, ground, compact, noise, skin, wayIn, levelOf, girdle, planters, name, kept }) {
  /**
   * Of a front the part before which its court lies: `length` metres from `start` on, with `mid` between
   * them. The whole wall is `wall` metres long.
   */
  function zoned(front, kind) {
    const { length: wall, s } = front,
      length = Math.min(wall, 2 * SMALL_COURTS[kind][0]),
      start = Math.max(0, Math.min(wall - length, s - length / 2));
    return { ...front, wall, length, start, mid: start + length / 2 };
  }
  /** The front of a building, or its longest wall where there is no room for one. */
  function frontOf(t) {
    const { front, known: { kind } } = t.b;
    if (front) return zoned(front, kind);
    const side = t.sides.reduce((a, b) => (b.l > a.l ? b : a)),
      length = side.l * unit;
    return zoned({ side, length, s: length / 2, free: 0 }, kind);
  }
  /** Whether two sides are the same wall, as they are made anew for each part of the work. */
  const same = (o, { a }) => o.a.x === a.x && o.a.y === a.y;
  const first = (t) => t.seed < 0.5; // which end of the front has the way in
  /** Metres along the front that lie `u` from the end with the way in. */
  const from = (t, { start, length }, u) => start + (first(t) ? u : length - u);
  const span = (t, front, u0, u1) => [u0, u1].map((u) => from(t, front, u)).sort((a, b) => a - b);
  /** How deep a building is behind its front, about. */
  const depthOf = (t, { wall }) => footprint(t.b.p, unit) / wall;
  /** The first of some places [s, o] on the roof around which a and b metres are free, or nothing. */
  const roomFor = (t, side, a, b, spots) =>
    spots.find(([s, o]) => [[-a, -b], [a, -b], [a, b], [-a, b]].every(([i, k]) => within(t.b.p, ...t.at(side, s + i, o + k))));

  /** An upright pane `out` metres before a wall. There are dozens, so each is a single face. */
  function pane(t, side, s0, s1, y0, y1, out, color, { kind = SOLID, base = t.crest } = {}) {
    t.face([[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([s, y]) => {
      const [x, z] = t.at(side, s, out);
      return [x, t.up(y, base), z];
    }), [side.nx, 0, side.nz], color, kind);
  }
  /** A window in a pale frame with a sill. At night some of them are lit. */
  function window(t, side, s, y, wide, tall, { frame = C.white, share = 0.4, glass = C.glass } = {}) {
    pane(t, side, s - wide / 2 - 0.12, s + wide / 2 + 0.12, y - 0.1, y + tall + 0.1, 0.05, frame);
    pane(t, side, s - wide / 2, s + wide / 2, y, y + tall, 0.09, glass, { kind: noise(s + y, t.seed) < share ? LIT : SOLID });
  }
  /** Flat paving between two places along a wall and before it, over the terrain. `tone(i, j)` colours its slabs. */
  function pave(t, side, [s0, s1], [o0, o1], tone, { size = 3, lift = 0.0022 } = {}) {
    const step = compact ? 2 * size : size,
      [n, m] = [s1 - s0, o1 - o0].map((l) => Math.max(1, Math.round(l / step)));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++)
        t.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => {
          const [x, z] = t.at(side, s0 + ((s1 - s0) * a) / n, o0 + ((o1 - o0) * b) / m);
          return [x, ground(x, z) + lift, z];
        }), [0, 1, 0], tone(i, j, n, m));
  }
  /** A parapet, the head of the stairs and two machines, on a roof that roof-detail.js leaves alone. */
  function roofTop(t, side, taken = [], { head = true } = {}) {
    const y = t.tall,
      deep = depthOf(t, { wall: side.l * unit }),
      l = side.l * unit;
    for (const o of t.sides) t.block(o, 0, o.l * unit, -0.35, 0, y - 0.1, y + 0.9, t.b.tones.wall, { top: C.pale });
    const free = (a, b) => (spots) => roomFor(t, side, a + 0.6, b + 0.6, spots.filter(([s, o]) => !taken.some(([u, v, r]) => Math.hypot(u - s, v - o) < r + Math.max(a, b))));
    const spots = [0.3, 0.7, 0.5, 0.15, 0.85].flatMap((f) => [0.6, 0.35, 0.8].map((g) => [f * l, -g * deep])),
      stairs = head && free(1.8, 1.4)(spots);
    if (stairs) {
      const [s, o] = stairs;
      taken.push([s, o, 2.3]);
      t.block(side, s - 1.8, s + 1.8, o - 1.4, o + 1.4, y, y + 2.4, t.b.tones.plant, { top: C.pale });
      pane({ ...t, at: (_, a, b) => t.at(side, a, o + 1.4 + b) }, side, s - 0.9, s, y + 0.1, y + 2, 0.06, C.dark);
    }
    const machines = free(1.6, 0.8)(spots);
    if (!machines) return;
    const [s, o] = machines;
    for (const way of compact ? [-1] : [-1, 1]) {
      const m = s + way * 0.95;
      t.block(side, m - 0.75, m + 0.75, o - 0.6, o + 0.6, y, y + 1.1, C.pale);
      if (compact) continue;
      const on = [[-0.75, -0.6], [0.75, -0.6], [0.75, 0.6], [-0.75, 0.6]];
      t.face(on.map(([a, b]) => {
        const [x, z] = t.at(side, m + a, o + b);
        return [x, t.up(y + 1.13), z];
      }), [0, 1, 0], C.pale, SOLID, on.map(([a, b]) => [a / 0.5, b / 0.5]), FINISH.fan);
    }
  }
  /**
   * A gabled roof along the longer way of an outline, `eave` metres up, with walls of the clad `clad` below
   * its ends. Tells the direction of its ridge and how high that lies.
   */
  function gable(t, { eave, rise, over = 0.6, clad }) {
    const { roof, wall } = t.b.tones,
      [ux, uz] = axisOf(t.b.p),
      [cx, cz] = middleOf(t.b.p),
      local = t.b.p.map(([x, z]) => [((x - cx) * ux + (z - cz) * uz) * unit, ((z - cz) * ux - (x - cx) * uz) * unit]),
      [s0, s1, o0, o1] = [0, 1].flatMap((k) => [Math.min(...local.map((q) => q[k])), Math.max(...local.map((q) => q[k]))]),
      mid = (o0 + o1) / 2,
      on = ([s, o, y]) => [cx + (s * ux - o * uz) / unit, t.up(eave + y), cz + (s * uz + o * ux) / unit],
      drop = (over * rise) / ((o1 - o0) / 2), // the eaves go on down the slope
      slope = Math.hypot((o1 - o0) / 2 + over, rise + drop),
      long = s1 - s0 + 2 * over,
      dark = roof.clone().multiplyScalar(0.72);
    for (const [o, way] of [[o0, -1], [o1, 1]]) {
      const low = [[s0 - over, o + way * over, -drop], [s1 + over, o + way * over, -drop]],
        out = [-way * uz * 0.5, 1, way * ux * 0.5];
      t.face([...low, [s1 + over, mid, rise], [s0 - over, mid, rise]].map(on), out, roof, SOLID, [[0, slope], [long, slope], [long, 0], [0, 0]], FINISH.sheet);
      t.face([...low, ...low.toReversed().map(([s, q, y]) => [s, q, y - 0.3])].map(on), [-way * uz, 0, way * ux], dark);
      // From the street one looks up at the eaves.
      t.face([...low.map(([s, q, y]) => [s, q, y - 0.3]), [s1 + over, mid, rise - 0.3], [s0 - over, mid, rise - 0.3]].map(on), out.map((n) => -n), dark);
    }
    for (const [s, way] of [[s0, -1], [s1, 1]]) {
      const out = [way * ux, 0, way * uz],
        ends = [[s, o0, 0], [s, o1, 0], [s, mid, rise]];
      t.face(ends.map(on), out, wall, SOLID, ends.map(([, o, y]) => [o - o0, eave + y]), [(o1 - o0) * 10, (eave + rise + 2) * 10, clad, FINISH.clad]);
      const edge = [[o0 - over, -drop], [mid, rise], [o1 + over, -drop]].map(([o, y]) => [s + way * over, o, y]);
      for (const [a, b] of [[edge[0], edge[1]], [edge[1], edge[2]]]) t.face([a, b, [b[0], b[1], b[2] - 0.3], [a[0], a[1], a[2] - 0.3]].map(on), out, C.white);
    }
    return { ux, uz, high: eave + rise };
  }

  // -------------------------------------------------------- Fire station

  const DOOR = 3.8; // metres, as heights are drawn larger than widths
  /** The gates of a fire station along its front, beside the room with the way in. */
  function gatesOf(t, front) {
    const room = Math.max(4.6, front.length * 0.2),
      wide = Math.min(front.length - room - 0.5, 26),
      count = Math.max(1, Math.min(5, Math.round(wide / 5))),
      pitch = wide / count;
    return { room, wide, pitch, list: Array.from({ length: count }, (_, i) => room + (i + 0.5) * pitch) };
  }
  function fireStation(t) {
    const front = frontOf(t),
      { side, length, start, mid } = front,
      { mark, parts } = t.b.tones,
      { room, wide, pitch, list } = gatesOf(t, front),
      base = levelOf(t, side, mid, length / 2 - 0.5),
      deep = depthOf(t, front),
      ends = span(t, front, room, room + wide);
    // Red gates between piers, below a plain band.
    for (const u of list) {
      const [a, b] = span(t, front, u - pitch / 2 + 0.4, u + pitch / 2 - 0.4);
      t.block(side, a, b, 0, 0.14, -0.4, DOOR, mark, { base });
    }
    for (let i = 0; i <= list.length; i++) {
      const [a, b] = span(t, front, room + i * pitch - 0.4, room + i * pitch + 0.4);
      t.block(side, Math.max(start, a), Math.min(start + length, b), 0, 0.6, -0.4, DOOR, parts.trim, { base });
    }
    t.block(side, ...ends, 0, 0.6, DOOR, DOOR + 1.5, parts.trim, { base });
    girdle(t, t.tall - 0.9, t.tall - 0.35, 0.12, mark);
    // The tower in which hoses hang to dry stands at the back.
    const spot = roomFor(t, side, 1.9, 1.9, [length - 2.4, length - 4, length / 2].map((u) => [from(t, front, u), 2.4 - deep]));
    if (!spot) return;
    const [s, o] = spot,
      top = t.tall + 8;
    t.block(side, s - 1.8, s + 1.8, o - 1.8, o + 1.8, t.tall - 0.1, top, parts.trim, { finish: FINISH.clad, style: CLAD.stone });
    t.block(side, s - 2, s + 2, o - 2, o + 2, top, top + 0.5, C.pale);
    t.block(side, s - 1.86, s + 1.86, o - 1.86, o + 1.86, top - 1.5, top - 0.9, mark);
    for (const o1 of [o + 1.8, o - 1.8]) for (const y of [2.2, 4.4]) t.block(side, s - 0.6, s + 0.6, o1 - 0.08, o1 + 0.08, t.tall + y, t.tall + y + 1.3, C.dark);
  }
  function fireStationNear(t, front) {
    const { side, length, mid, free } = front,
      { parts } = t.b.tones,
      { room, pitch, list } = gatesOf(t, front),
      base = levelOf(t, side, mid, length / 2 - 0.5),
      width = pitch - 0.8;
    wayIn(t, { side, s: from(t, front, room / 2), free: Math.min(free, 5) }, { half: Math.min(1.9, room / 2 - 0.4), tall: 3, deep: 1.6, posts: 0 });
    list.forEach((u, i) => {
      const m = from(t, front, u);
      // Folding leaves with a row of panes at the height of the eyes, and a lamp above.
      for (const y of compact ? [1.9] : [1.9, 2.75]) pane(t, side, m - width / 2 + 0.25, m + width / 2 - 0.25, y, y + 0.5, 0.17, C.dark, { base });
      if (compact) return;
      for (const k of [-0.25, 0, 0.25]) pane(t, side, m + k * width - 0.05, m + k * width + 0.05, 0, DOOR, 0.2, t.b.tones.mark.clone().multiplyScalar(0.7), { base });
      t.block(side, m - 0.35, m + 0.35, 0.6, 0.95, DOOR + 0.15, DOOR + 0.4, C.warm, { base, kind: LIT });
      // A white line on the apron between two gates.
      if (i) pave(t, side, span(t, front, u - pitch / 2 - 0.08, u - pitch / 2 + 0.08), [1, front.deep - 0.6], () => C.line, { size: 3, lift: 0.0026 });
    });
    roofTop(t, side, [[from(t, front, length - 2.4), 2.4 - depthOf(t, front), 3]]);
    if (front.deep >= 9.5) engine(t, side, from(t, front, list[Math.floor(list.length / 2)]), Math.min(1.8, front.deep - 9), parts);
  }
  /** A red engine without a word on it, that stands before its gate and looks at the street. */
  function engine(t, side, s, o, { engine: red }) {
    const y = ground(...t.at(side, s, o + 4)),
      put = (a, b, c, d, e, f, color, look) => t.block(side, s + a, s + b, o + c, o + d, e * 0.8, f * 0.8, color, { base: y, ...look }); // as flat as cars are
    for (const way of [-1, 1]) for (const c of [0.9, 5.5]) put(way * 1.2 - 0.18, way * 1.2 + 0.18, c, c + 1.05, 0.05, 1.05, C.tyre);
    put(-1.15, 1.15, 0.1, 7.6, 0.55, 0.95, C.dark);
    put(-1.22, 1.22, 0, 5, 0.9, 2.9, red);
    put(-1.22, 1.22, 5.15, 7.7, 0.7, 3, red);
    put(-1.25, 1.25, 5.7, 7.76, 1.75, 2.6, C.dark, { top: red });
    put(-1.24, 1.24, -0.03, 7.73, 1.2, 1.4, C.white, { top: red });
    if (compact) return;
    for (const [c, d] of [[0.3, 1.7], [1.9, 3.3], [3.5, 4.8]]) put(-1.26, 1.26, c, d, 1.5, 2.7, C.steel, { top: red });
    for (const k of [-0.75, -0.2]) put(k - 0.06, k + 0.06, 0.1, 5.6, 3.02, 3.16, C.steel);
    for (let c = 0.4; c < 5.5; c += 0.7) put(-0.75, -0.2, c, c + 0.1, 3.04, 3.12, C.steel);
    put(-0.9, 0.9, 6.6, 6.95, 3, 3.25, C.beacon, { kind: CLOTH });
  }

  // ---------------------------------------------------------- Bath house

  function bathHouse(t) {
    const front = frontOf(t),
      { side, length } = front,
      { mark, parts } = t.b.tones,
      deep = depthOf(t, front),
      storey = t.tall / Math.max(2, Math.round(t.tall / 3.4));
    // Nobody looks into a bath: short windows right below each ceiling, and few of them.
    for (const o of t.sides) {
      const l = o.l * unit,
        count = Math.floor((l - 1) / (compact ? 5 : 3.2));
      for (let y = storey; y < t.tall + 0.1; y += storey)
        for (let i = 0; i < count; i++) {
          const s = ((i + 0.5) / count) * l;
          if ((same(o, side) && y < storey * 1.5) || noise(s + y, l) < 0.25) continue;
          window(t, o, s, y - 1.25, 1.1, 0.6, { share: 0.55 });
        }
    }
    girdle(t, storey - 0.15, storey + 0.2, 0.1, mark);
    girdle(t, t.tall - 0.35, t.tall + 0.05, 0.16, mark, { top: t.b.tones.roof });
    // The chimney of its boiler, at the back.
    const spot = roomFor(t, side, 1.4, 1.4, [length - 1.9, length / 2, 1.9].map((u) => [from(t, front, u), 1.9 - deep])) ?? [front.mid, -deep / 2],
      [x, z] = t.at(side, ...spot),
      pale = noise(t.seed, 3) < 0.4,
      n = 12,
      ring = (r) => Array.from({ length: n }, (_, i) => [x + (r * Math.cos((i / n) * 2 * Math.PI)) / unit, z + (r * Math.sin((i / n) * 2 * Math.PI)) / unit]),
      top = t.tall + 10,
      wide = (y) => 1.25 - (0.45 * (y - t.tall)) / 10,
      tube = (y0, y1, color, by = 0) => tubes.push([y0, y1, color, by]),
      tubes = [];
    tube(t.tall - 0.1, top, pale ? parts.pale : parts.brick);
    tube(top - 1, top - 0.5, pale ? parts.brick : parts.pale, 0.05);
    tube(top - 2.4, top - 1.9, pale ? parts.brick : parts.pale, 0.05);
    for (const [y0, y1, color, by] of tubes) round(t, ring(wide(y0) + by), ring(wide(y1) + by), y0, y1, color, [x, z]);
    t.drum(x, z, wide(top) - 0.2, top - 0.1, top + 0.04, C.dark, { n: 8 });
    // Water tanks on a stand.
    const tanks = roomFor(t, side, 2.8, 1.4, [0.35, 0.6, 0.5].map((f) => [from(t, front, f * length), -0.62 * deep]));
    if (!tanks) return;
    const [s, o] = tanks;
    t.block(side, s - 2.6, s + 2.6, o - 1.2, o + 1.2, t.tall, t.tall + 0.7, C.concrete);
    for (const way of [-1, 1]) t.drum(...t.at(side, s + way * 1.3, o), 1.1, t.tall + 0.7, t.tall + 2.7, way < 0 ? parts.tank : parts.pale, { n: 10 });
  }
  /** A round wall between two rings, and what lies on it, lit as round. */
  function round(t, low, high, y0, y1, color, [x, z]) {
    low.forEach((a, i) => {
      const k = (i + 1) % low.length;
      t.face([[a[0], t.up(y0), a[1]], [low[k][0], t.up(y0), low[k][1]], [high[k][0], t.up(y1), high[k][1]], [high[i][0], t.up(y1), high[i][1]]],
        [(a[0] + low[k][0]) / 2 - x, 0, (a[1] + low[k][1]) / 2 - z], color);
    });
    t.face(high.map(([u, v]) => [u, t.up(y1), v]), [0, 1, 0], color);
  }
  function bathHouseNear(t, front, shrubs) {
    const { side, s, length, free } = front,
      deep = depthOf(t, front),
      base = wayIn(t, { ...front, free: Math.min(free, 5) }, { half: Math.min(2.3, length / 2 - 0.8), tall: 3, deep: 2.2, color: t.b.tones.mark });
    // Panes of frosted glass beside the way in.
    for (const way of [-1, 1]) if (length / 2 > 5.4) t.block(side, s + way * 4.3 - 0.8, s + way * 4.3 + 0.8, 0, 0.12, 0.9, 2.3, C.pale, { base, kind: CLOTH });
    roofTop(t, side, [[from(t, front, length - 1.9), 1.9 - deep, 1.8], [from(t, front, 0.35 * length), -0.62 * deep, 3]], { head: length > 14 });
    planters(t, front, shrubs, 3.6);
  }

  // -------------------------------------------------------------- Church

  const TOWER = 2.4; // half of its width
  function church(t) {
    const front = frontOf(t),
      { side, s } = front,
      { wall, roof, parts } = t.b.tones,
      eave = Math.min(t.tall, 9),
      across = Math.min(...t.sides.map((o) => o.l)) * unit,
      { ux, uz, high } = (t.batch.add(t.b.p, t.foot, t.up(eave), (t.up(eave) - t.foot) / vertical, wall, roof, SOLID, { finish: FINISH.clad, style: t.b.clad }),
        gable(t, { eave, rise: Math.min(6, across * 0.34), clad: t.b.clad }));
    // Tall, narrow windows with a point between buttresses, along the nave.
    for (const o of t.sides) {
      const l = o.l * unit,
        long = Math.abs(o.ux * ux + o.uz * uz) > 0.9,
        count = Math.max(1, Math.floor((l - 1.5) / (compact ? 5.4 : 3.6)));
      if (l < 6) continue;
      if (!long) {
        // Three windows in the gable behind the altar, the one in the middle higher.
        if (o.nx * side.nx + o.nz * side.nz < -0.9) for (const k of [-1, 0, 1]) lancet(t, o, l / 2 + k * 2.1, 2.6, eave - (k ? 1.7 : 0.4));
        continue;
      }
      for (let i = 0; i < count; i++) {
        const m = ((i + 0.5) / count) * l;
        if (same(o, side) && Math.abs(m - s) < TOWER + 1.2) continue;
        lancet(t, o, m, 1.6, eave - 1.7);
      }
      for (let i = 0; !compact && i <= count; i++) {
        const m = Math.max(0.4, Math.min(l - 0.4, (i / count) * l));
        if (!same(o, side) || Math.abs(m - s) > TOWER + 0.8) t.block(o, m - 0.3, m + 0.3, 0, 0.5, -1, eave - 1.2, wall, { top: C.pale });
      }
    }
    // A square tower before the front, with a pointed roof and a plain cross.
    const top = high + 2.6,
      [o0, o1] = [-2 * TOWER + 0.8, 0.8],
      mid = (o0 + o1) / 2;
    t.block(side, s - TOWER, s + TOWER, o0, o1, -2, top, wall, { finish: FINISH.clad, style: t.b.clad });
    for (const y of [eave, top - 0.35]) t.block(side, s - TOWER - 0.2, s + TOWER + 0.2, o0 - 0.2, o1 + 0.2, y, y + 0.35, C.pale);
    const corners = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => t.at(side, s + a, mid + b)),
      spire = top + 5.2;
    skin(t, [{ p: corners(TOWER + 0.45), y: t.up(top) }, { p: corners(0.05), y: t.up(spire) }], roof, { mark: FINISH.sheet, close: true });
    t.block(side, s - 0.22, s + 0.22, mid - 0.22, mid + 0.22, spire - 0.4, spire + 2.6, parts.cross, { kind: LIT });
    t.block(side, s - 1.05, s + 1.05, mid - 0.2, mid + 0.2, spire + 1.35, spire + 1.65, parts.cross, { kind: LIT });
    // Openings of the belfry on all four sides, and a tall window on the front.
    const sided = [side, ...[1, 2, 3].map((k) => turned(side, k))];
    sided.forEach((way, k) => {
      const pen = { ...t, at: (_, a, b) => { const c = [[a, TOWER + b], [TOWER + b, -a], [-a, -TOWER - b], [-TOWER - b, a]][k]; return t.at(side, s + c[0], mid + c[1]); } };
      for (const a of [-0.85, 0.85]) lancet(pen, way, a, top - 2.9, top - 0.9, { wide: 0.8, kind: SOLID, glass: C.dark });
    });
    lancet({ ...t, at: (o, a, b) => t.at(o, a, b + 0.8) }, side, s, 5, eave + 1.2, { wide: 1.2 });
  }
  const turned = (o, k) => [o, { ...o, nx: o.ux, nz: o.uz }, { ...o, nx: -o.nx, nz: -o.nz }, { ...o, nx: -o.ux, nz: -o.uz }][k];
  /** A pointed window in a pale surround. */
  function lancet(t, side, s, y0, y1, { wide = 1.1, kind = CLOTH, glass = t.b.tones.parts.glass } = {}) {
    if (y1 - 0.7 * wide < y0 + 0.2) return; // a low wall has no room for one
    for (const [grow, out, color, code] of [[0.2, 0.06, C.pale, SOLID], [0, 0.11, glass, kind]]) {
      const w = wide / 2 + grow;
      t.face([[-w, y0 - grow], [w, y0 - grow], [w, y1 - 0.7 * wide], [0, y1 + grow], [-w, y1 - 0.7 * wide]].map(([a, y]) => {
        const [x, z] = t.at(side, s + a, out);
        return [x, t.up(y), z];
      }), [side.nx, 0, side.nz], color, code);
    }
  }
  function churchNear(t, front, shrubs) {
    const { side, s, deep } = front,
      base = levelOf(t, side, s, 3),
      steps = Math.min(3, Math.floor(deep - 1));
    // Stone steps up to doors of wood in the foot of the tower.
    for (let i = 0; i < steps; i++) t.block(side, s - 2.6 - 0.3 * i, s + 2.6 + 0.3 * i, 0.3, 2 + 0.55 * i, -0.6, 0.6 - 0.2 * i, C.step, { base });
    t.block(side, s - 1.45, s + 1.45, 0.8, 0.95, 0.6, 3.7, C.pale, { base });
    for (const way of [-1, 1]) t.block(side, s + way * 0.62 - 0.58, s + way * 0.62 + 0.58, 0.9, 1.02, 0.6, 3.3, C.timber, { base });
    if (!compact) for (const way of [-1, 1]) t.block(side, s + way * 0.62 - 0.35, s + way * 0.62 + 0.35, 1, 1.06, 1.9, 2.9, t.b.tones.parts.glass, { base, kind: CLOTH });
    t.block(side, s - 1.7, s + 1.7, 0.7, 1.9, 3.75, 3.95, C.pale, { base });
    t.block(side, s - 0.25, s + 0.25, 1.1, 1.5, 3.45, 3.75, C.warm, { base, kind: LIT });
    planters(t, front, shrubs, 4.2);
  }

  // -------------------------------------------------------- Kindergarten

  const YARD_WAY = 3.4; // metres from the end of the front to the middle of the way in
  function kindergarten(t) {
    const front = frontOf(t),
      { side, length, mid } = front,
      { roof, parts } = t.b.tones,
      deep = depthOf(t, front),
      base = levelOf(t, side, mid, length / 2 - 0.5);
    girdle(t, t.tall - 0.25, t.tall + 0.06, 0.25, C.white, { top: roof });
    kindergartenWalls(t, front);
    // A bay like a small house stands at the end of the way in, and boxes around the windows beside it.
    const wide = Math.min(6.4, length * 0.32),
      [a, b] = span(t, front, YARD_WAY - wide / 2, YARD_WAY + wide / 2),
      back = -Math.min(deep - 0.5, 7),
      m = (a + b) / 2,
      ridge = t.tall + 2.6,
      eave = t.tall + 0.5,
      out = 0.9;
    t.block(side, a, b, back, out, -1, eave, parts.bays[0], { finish: FINISH.clad, style: CLAD.stone });
    const on = (s, o, y) => {
      const [x, z] = t.at(side, s, o);
      return [x, t.up(y), z];
    };
    for (const [o, way] of [[out, 1], [back, -1]]) t.face([on(a, o, eave), on(b, o, eave), on(m, o, ridge)], [way * side.nx, 0, way * side.nz], parts.bays[0]);
    for (const [s, way] of [[a, -1], [b, 1]]) {
      const low = [s + way * 0.4, eave - 0.32],
        tilt = [way * side.ux * 0.5, 1, way * side.uz * 0.5];
      t.face([on(low[0], back - 0.4, low[1]), on(low[0], out + 0.5, low[1]), on(m, out + 0.5, ridge), on(m, back - 0.4, ridge)], tilt, parts.roof, SOLID,
        [[0, 4], [8, 4], [8, 0], [0, 0]], FINISH.sheet);
      for (const [o, face] of [[out + 0.5, 1], [back - 0.4, -1]])
        t.face([on(low[0], o, low[1]), on(m, o, ridge), on(m, o, ridge - 0.35), on(low[0], o, low[1] - 0.35)], [face * side.nx, 0, face * side.nz], C.white);
      t.face([on(low[0], back - 0.4, low[1]), on(low[0], out + 0.5, low[1]), on(low[0], out + 0.5, low[1] - 0.35), on(low[0], back - 0.4, low[1] - 0.35)], [way * side.ux, 0, way * side.uz], C.white);
    }
    const from0 = YARD_WAY + wide / 2 + 0.8,
      count = Math.max(1, Math.floor((length - from0 - 0.4) / 4.4)),
      pitch = (length - from0 - 0.4) / count;
    for (let i = 0; i < count; i++) {
      const s = from(t, front, from0 + (i + 0.5) * pitch),
        tint = parts.bays[(i + 1) % parts.bays.length],
        w = Math.min(1.7, pitch / 2 - 0.35);
      for (const [y0, y1] of [[0.7, 2.7], [4.1, 5.9]]) {
        if (y1 > t.tall - 0.3) continue;
        const ground0 = y0 < 3 ? { base } : {};
        t.block(side, s - w - 0.2, s + w + 0.2, 0, 0.5, y0 - 0.2, y1 + 0.2, tint, ground0);
        t.block(side, s - w, s + w, 0.4, 0.54, y0, y1, C.glass, { ...ground0, kind: noise(s, y0) < 0.4 ? LIT : SOLID });
        if (!compact) t.block(side, s - 0.06, s + 0.06, 0.5, 0.6, y0, y1, C.white, ground0);
      }
    }
  }
  const CLASS = { pitch: 3.5, from: 1.5, floors: [[1, 2.6], [4.2, 5.8]] }; // of the windows on the other walls, in metres
  /** What is on the walls beside and behind: windows as { side, s, y0, y1, half, tint }, a panel of battens and the slide. */
  function classrooms(t, front) {
    const { bays } = t.b.tones.parts,
      windows = [],
      others = t.sides.filter((o) => !same(o, front.side) && o.l * unit > 4.5),
      facing = (o) => -(o.nx * front.side.nx + o.nz * front.side.nz),
      back = others.filter((o) => facing(o) > 0.7).sort((a, b) => b.l - a.l)[0],
      panels = [];
    others.forEach((side, n) => {
      const l = side.l * unit,
        count = Math.max(1, Math.floor((l - 2 * CLASS.from + 1.4) / CLASS.pitch)),
        pitch = (l - 2 * CLASS.from + 1.4) / count;
      for (let i = 0; i < count; i++) {
        const s = CLASS.from - 0.7 + (i + 0.5) * pitch;
        CLASS.floors.forEach(([y0, y1], k) => {
          if (y1 > t.tall - 0.5) return;
          const own = noise(i * 3.7 + n * 11, k * 5.1 + t.seed * 7),
            slim = own < 0.28; // a washroom
          windows.push({ side, s, y0: slim ? y1 - 0.8 : y0, y1, half: slim ? 0.45 : Math.min(1.15, pitch / 2 - 0.4), tint: !slim && own > 0.66 ? bays[(i + n + k) % bays.length] : null, up: k > 0 });
        });
      }
      // Battens of a quiet tone around the upper storey at one end of a long wall.
      if (l > 9 && t.tall > 6.2) panels.push({ side, s0: 0.15, s1: 0.8 + pitch * Math.max(1, Math.floor(count / 3)), y0: 3.55, y1: t.tall - 0.3, tint: bays[(n + 1) % bays.length] });
    });
    const slide = slideOf(t, back),
      door = slide && slide.s - slide.way * 0.55; // the middle of the way out to it, where no window is
    return { windows: windows.filter((o) => !slide || o.side !== back || !o.up || Math.abs(o.s - door) > o.half + 0.85), panels, slide };
  }
  const SLIDE = { long: 6.4, out: [0.35, 1.45], high: 3.5 };
  /** A chute from the upper floor for a hurry, along the wall at the back, if nothing is in its way. */
  function slideOf(t, side) {
    if (!side || t.tall < 6.2) return null;
    const l = side.l * unit;
    if (l < SLIDE.long + 5) return null;
    for (const [s, way] of [[l - 1.6, -1], [1.6, 1]])
      if ([0, 0.5, 1].every((k) => !kept(...t.at(side, s + way * (SLIDE.long + 2.5) * k, SLIDE.out[1] + 0.5)))) {
        // How high the ground lies at its end.
        const foot = (ground(...t.at(side, s + way * SLIDE.long, (SLIDE.out[0] + SLIDE.out[1]) / 2)) - t.crest) / vertical;
        if (Math.abs(foot) < 1.2) return { side, s, way, foot };
      }
    return null;
  }
  function kindergartenWalls(t, front) {
    const { windows, panels } = classrooms(t, front);
    for (const { side, s0, s1, y0, y1, tint } of panels) pane(t, side, s0, s1, y0, y1, 0.03, tint);
    for (const { side, s, y0, y1, half: w, tint } of windows) {
      pane(t, side, s - w - (tint ? 0.3 : 0.12), s + w + (tint ? 0.3 : 0.12), y0 - (tint ? 0.3 : 0.12), y1 + (tint ? 0.3 : 0.12), 0.06, tint ?? C.white);
      pane(t, side, s - w, s + w, y0, y1, 0.1, C.glass, { kind: noise(s + y0, t.seed + side.nx) < 0.3 ? LIT : SOLID });
    }
  }
  function kindergartenBehind(t, front) {
    const { windows, panels, slide } = classrooms(t, front),
      { bays, roof } = t.b.tones.parts;
    for (const { side, s, y0, y1, half: w, up } of windows) {
      if (compact) break;
      t.block(side, s - w - 0.15, s + w + 0.15, 0, 0.2, y0 - 0.12, y0 - 0.02, C.white);
      if (w < 0.6) continue;
      pane(t, side, s - 0.04, s + 0.04, y0, y1, 0.13, C.white);
      // Rails before the windows upstairs.
      if (up) for (const y of [0.25, 0.55, 0.85]) t.block(side, s - w, s + w, 0.2, 0.25, y0 + y, y0 + y + 0.05, C.white);
    }
    if (!compact) for (const { side, s0, s1, y0, y1, tint } of panels) {
      const shade = tint.clone().multiplyScalar(0.78),
        n = Math.round((s1 - s0) / 0.42);
      // Between the windows only.
      for (let i = 0; i <= n; i++) {
        const s = s0 + ((s1 - s0) * i) / n;
        if (!windows.some((o) => o.side === side && o.up && Math.abs(o.s - s) < o.half + 0.4)) t.block(side, s - 0.04, s + 0.04, 0, 0.1, y0, y1, shade);
      }
    }
    if (!slide) return;
    // The landing with its rail on two posts, and the chute between two cheeks, that ends level.
    const { side, s, way, foot } = slide,
      [o0, o1] = SLIDE.out,
      at = (u, o, y) => {
        const [x, z] = t.at(side, s + way * u, o);
        return [x, t.up(y), z];
      },
      between = (u0, u1) => [s + way * u0, s + way * u1].sort((a, b) => a - b);
    t.block(side, ...between(-1.1, 0.1), 0, o1, SLIDE.high - 0.2, SLIDE.high, C.pale);
    for (const u of [-1, 0]) t.block(side, ...between(u - 0.06, u + 0.06), o1 - 0.14, o1 - 0.02, -0.5, SLIDE.high, C.white);
    for (const y of [0.5, 1]) t.block(side, ...between(-1.1, 0.1), o1 - 0.07, o1, SLIDE.high + y, SLIDE.high + y + 0.06, C.white);
    pane(t, side, ...between(-1, -0.1), SLIDE.high, SLIDE.high + 2, 0.13, roof);
    // Its end follows the ground there.
    const line = [[0.1, SLIDE.high], [SLIDE.long - 1.2, foot + 0.55], [SLIDE.long, foot + 0.4]];
    line.slice(1).forEach(([u1, y1], i) => {
      const [u0, y0] = line[i],
        l = Math.hypot(u1 - u0, y1 - y0),
        [nu, ny] = [(y0 - y1) / l, (u1 - u0) / l],
        up = [side.ux * way * nu, ny, side.uz * way * nu];
      t.face([at(u0, o0, y0), at(u1, o0, y1), at(u1, o1, y1), at(u0, o1, y0)], up, C.pale);
      for (const o of [o0, o1]) for (const k of [-1, 1])
        t.face([at(u0, o, y0 - 0.12), at(u1, o, y1 - 0.12), at(u1, o, y1 + 0.42), at(u0, o, y0 + 0.42)], [side.nx * k, 0, side.nz * k], bays[1]);
    });
    const middle = (o0 + o1) / 2;
    for (const [u, y] of [[2.4, SLIDE.high - 0.05 - ((SLIDE.high - foot - 0.55) * 2.3) / (SLIDE.long - 1.3)], [SLIDE.long - 0.6, foot + 0.42]]) t.block(side, ...between(u - 0.05, u + 0.05), middle - 0.05, middle + 0.05, Math.min(0, foot) - 0.4, y, C.white);
  }
  function kindergartenNear(t, front) {
    kindergartenBehind(t, front);
    const { side, length, deep, free } = front,
      { parts } = t.b.tones,
      door = from(t, front, YARD_WAY);
    wayIn(t, { side, s: door, free: free + 0.9 }, { half: 1.6, tall: 2.9, deep: 2.4, wall: 0.9, lobby: false, color: parts.roof });
    roofTop(t, side, [[door, -3, 5]]);
    if (deep < 5) return;
    // The yard beside the way in: soft ground within a low fence.
    const [s0, s1] = span(t, front, YARD_WAY + 2.2, length - 0.6),
      far = deep - 0.5;
    pave(t, side, [s0, s1], [1.2, far], (i, j) => ((i * 5 + j * 3) % 7 < 2 ? parts.ground[1] : parts.ground[0]), { size: 2, lift: 0.0027 });
    fence(t, side, [[s0, far], [s1, far]], parts);
    fence(t, side, [[s0, 0.6], [s0, far]], parts);
    fence(t, side, [[s1, 0.6], [s1, far]], parts);
    if (s1 - s0 > 7 && far > 5) playthings(t, side, (s0 + s1) / 2, 1 + far / 2, s1 - s0, parts);
  }
  /** Low pickets between two places before a wall, in pieces that follow the ground. */
  function fence(t, side, [[s0, o0], [s1, o1]], { bays }) {
    const l = Math.hypot(s1 - s0, o1 - o0),
      n = Math.max(1, Math.round(l / 2)),
      along = Math.abs(s1 - s0) > Math.abs(o1 - o0),
      bar = (k0, k1, thick, y0, y1, color) => {
        const [a, b] = [k0, k1].map((k) => [s0 + (s1 - s0) * k, o0 + (o1 - o0) * k]),
          base = ground(...t.at(side, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
        if (along) t.block(side, a[0], b[0], a[1] - thick, a[1] + thick, y0, y1, color, { base });
        else t.block(side, a[0] - thick, a[0] + thick, a[1], b[1], y0, y1, color, { base });
      };
    for (let i = 0; i < n; i++) {
      bar(i / n, (i + 1) / n, 0.04, 0.78, 0.88, C.white);
      bar(i / n, i / n + 0.12 / l, 0.07, -0.2, 1.05, bays[i % bays.length]);
      if (compact) continue;
      bar(i / n, (i + 1) / n, 0.04, 0.22, 0.32, C.white);
      for (let k = 1; k < 5; k++) bar((i + k / 5) / n - 0.04 / l, (i + k / 5) / n + 0.04 / l, 0.03, 0.05, 0.95, C.white);
    }
  }
  /** A small tower with a slide, and a sandpit. */
  function playthings(t, side, s, o, wide, { bays, roof }) {
    const base = ground(...t.at(side, s, o)) + 0.0027,
      G = 1.35, // as large as three children on it need
      put = (a, b, c, d, y0, y1, color, look) => t.block(side, s + a * G, s + b * G, o + c * G, o + d * G, y0, y1, color, { base, ...look });
    for (const a of [-0.7, 0.7]) for (const c of [-0.7, 0.7]) put(a - 0.07, a + 0.07, c - 0.07, c + 0.07, -0.2, 2, C.steel);
    put(-0.8, 0.8, -0.8, 0.8, 0.95, 1.07, bays[2]);
    if (!compact) for (const c of [-0.78, 0.72]) put(-0.75, 0.75, c, c + 0.06, 1.07, 1.45, bays[1]);
    const ring = (r) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => t.at(side, s + a * G, o + b * G));
    skin(t, [{ p: ring(1.05), y: t.up(2, base) }, { p: ring(0.05), y: t.up(2.7, base) }], roof, { close: true });
    // The slide, and the steps on the other side.
    const on = (a, c, y) => {
      const [x, z] = t.at(side, s + a * G, o + c * G);
      return [x, t.up(y, base), z];
    };
    t.face([on(0.8, -0.35, 1.05), on(0.8, 0.35, 1.05), on(3, 0.35, 0.2), on(3, -0.35, 0.2)], [side.ux * 0.4, 1, side.uz * 0.4], C.steel);
    for (const c of [-0.42, 0.42]) for (const way of [-1, 1])
      t.face([on(0.8, c, 1.25), on(3, c, 0.4), on(3, c, 0.15), on(0.8, c, 0.95)], [way * side.nx, 0, way * side.nz], bays[0]);
    if (compact) return;
    for (const [a, y] of [[-1.2, 0.65], [-1.6, 0.32]]) put(a, a + 0.42, -0.4, 0.4, -0.2, y, bays[3]);
    if (wide < 11) return;
    put(-4.8, -2.4, -1.1, 1.1, -0.3, 0.3, C.timber);
    put(-4.65, -2.55, -0.95, 0.95, 0, 0.33, C.sand);
    // A bench for those who wait, along the fence.
    put(3.6, 4, -0.9, 0.9, 0.3, 0.45, C.timber);
    for (const c of [-0.7, 0.6]) put(3.7, 3.9, c, c + 0.1, 0, 0.3, C.steel);
  }

  // ------------------------------------------------------- Parking tower

  const LIFT_DOOR = 2.9,
    BAND = [8.2, 3.3]; // metres below the roof between which its walls are coloured, with a plain word on them
  function parkingTower(t) {
    const front = frontOf(t),
      { side, s, length } = front,
      { mark, parts } = t.b.tones,
      base = levelOf(t, side, s, Math.min(3, length / 2 - 0.3)),
      half = Math.min(1.9, length / 2 - 0.9);
    // Folded edges, a coloured band with a stripe down the front, and louvres above it where the machines are.
    for (const o of t.sides) for (const m of [0, o.l * unit]) t.block(o, m - 0.25, m + 0.25, -0.25, 0.16, -1, t.tall + 0.5, parts.trim);
    if (t.tall > 18) girdle(t, t.tall - BAND[0], t.tall - BAND[1], 0.07, mark);
    if (t.tall > 12.5) t.block(side, s - half * 0.62, s + half * 0.62, 0, 0.12, 8.5, t.tall - BAND[1] - 0.1, mark);
    for (const o of t.sides) {
      const m = (o.l * unit) / 2,
        w = Math.min(2.2, m - 0.8);
      if (w > 0.6) for (let i = 0; i < 4; i++) t.block(o, m - w, m + w, 0, 0.14, t.tall - 2.6 + i * 0.5, t.tall - 2.35 + i * 0.5, C.dark, { top: C.steel });
    }
    girdle(t, t.tall - 0.1, t.tall + 0.7, 0.3, parts.trim);
    // The gate for one car.
    t.block(side, s - half - 0.45, s + half + 0.45, 0, 0.35, -0.4, LIFT_DOOR + 0.7, C.dark, { base });
    t.block(side, s - half, s + half, 0.3, 0.42, 0, LIFT_DOOR, C.steel, { base });
  }
  function parkingTowerNear(t, front, shrubs, cars) {
    const { side, s, length, deep } = front,
      base = levelOf(t, side, s, Math.min(3, length / 2 - 0.3)),
      half = Math.min(1.9, length / 2 - 0.9),
      { parts, plant } = t.b.tones;
    for (let i = 1; i < (compact ? 3 : 7); i++) pane(t, side, s - half, s + half, (i / (compact ? 3 : 7)) * LIFT_DOOR, (i / (compact ? 3 : 7)) * LIFT_DOOR + 0.06, 0.46, C.concrete, { base });
    t.block(side, s - half, s + half, 0.36, 0.7, LIFT_DOOR + 0.25, LIFT_DOOR + 0.45, C.warm, { base, kind: LIT });
    // Bumpers with stripes beside the gate, two lamps and the box with the buttons.
    for (const way of [-1, 1]) for (let i = 0; i < 4; i++) t.block(side, s + way * (half + 0.35) - 0.14, s + way * (half + 0.35) + 0.14, 0.35, 0.65, i * 0.3, (i + 1) * 0.3, i % 2 ? C.dark : parts.warn, { base });
    if (!compact) {
      t.block(side, s + half + 0.6, s + half + 1.15, 0.1, 0.4, 0.8, 1.6, C.pale, { base });
      for (const [y, tint] of [[2.3, parts.warn], [2.65, C.green]]) t.block(side, s + half + 0.75, s + half + 1, 0.1, 0.35, y, y + 0.25, tint, { base, kind: CLOTH });
    }
    // The sheets of the walls meet in lines.
    const top = t.tall > 18 ? t.tall - BAND[0] : t.tall - 3;
    for (const o of t.sides) for (let y = 4.4; y < top - 1; y += compact ? 7.2 : 3.6) t.block(o, 0.25, o.l * unit - 0.25, 0, 0.05, y, y + 0.1, parts.trim);
    if (t.tall > 18) for (const o of t.sides) {
      const l = o.l * unit;
      if (l > 5) name(t, o, l / 2, Math.min(5.4, l - 1.4), t.tall - (BAND[0] + BAND[1]) / 2, 2.6, 0.16, plates.tower, PARK_WORD);
    }
    // On its roof the housing of the lift.
    t.block(side, s - length * 0.25, s + length * 0.25, -depthOf(t, front) * 0.7, -depthOf(t, front) * 0.3, t.tall, t.tall + 2, plant, { top: C.pale });
    if (deep < 7.4) return;
    // The disc that turns a car around.
    const [x, z] = t.at(side, s, Math.min(4.4, deep - 3)),
      y = ground(x, z),
      disc = (r, lift, color) => t.face(Array.from({ length: compact ? 12 : 24 }, (_, i, list = 24 / (compact ? 12 : 24)) => {
        const angle = ((i * list) / 24) * 2 * Math.PI;
        return [x + (r * Math.cos(angle)) / unit, y + lift, z + (r * Math.sin(angle)) / unit];
      }), [0, 1, 0], color);
    disc(2.95, 0.0034, C.dark);
    disc(2.75, 0.0037, C.steel);
    disc(1.9, 0.004, parts.disc);
    if (noise(t.seed, 7) < 0.6) cars.push({ x, y: y + 0.004, z, ux: -side.nx, uz: -side.nz, rise: 0, lean: 0, size: 1, look: noise(t.seed, 9) });
  }

  // ------------------------------------------------------- Subway hall

  /** A hall of glass between two walls of stone, below a broad roof in the colour of the line, and a tall sign at the corner. */
  function metroHall(t) {
    const front = frontOf(t),
      { side } = front,
      { mark, wall, parts } = t.b.tones,
      deep = depthOf(t, front),
      long = side.l * unit,
      high = t.tall,
      bays = Math.max(3, Math.round((long - 2.4) / 3)),
      pitch = (long - 2.4) / bays;
    // What hangs over people has an underside.
    const under = (s0, s1, o0, o1, y, color) => t.face([[s0, o0], [s1, o0], [s1, o1], [s0, o1]].map(([a, o]) => {
      const [x, z] = t.at(side, a, o);
      return [x, t.up(y, t.crest), z];
    }), [0, -1, 0], color);
    // Panes all along the front, with some light behind them at night.
    pane(t, side, 1.2, long - 1.2, 0.1, high - 0.2, 0.06, parts.glass, { kind: LIT });
    for (let i = 0; i <= bays; i++) t.block(side, 1.2 + i * pitch - 0.12, 1.2 + i * pitch + 0.12, 0, 0.35, -0.6, high, parts.frame);
    for (const o of t.sides) if (!same(o, side)) {
      const l = o.l * unit;
      pane(t, o, l * 0.2, l * 0.8, 2.6, high - 0.5, 0.06, parts.glass, { kind: LIT });
    }
    // The broad roof with its coloured edge, and a lantern above it.
    t.block(side, -1.6, long + 1.6, -deep - 1, 3.4, high, high + 1.5, mark, { top: mark });
    t.block(side, -1.7, long + 1.7, -deep - 1.1, 3.5, high - 0.12, high + 0.1, parts.pale);
    under(-1.7, long + 1.7, -deep - 1.1, 3.5, high - 0.12, parts.pale);
    t.block(side, long * 0.14, long * 0.86, -deep * 0.82, -deep * 0.2, high + 1.4, high + 3, parts.glass, { kind: LIT, top: wall });
    t.block(side, long * 0.14 - 0.5, long * 0.86 + 0.5, -deep * 0.82 - 0.5, -deep * 0.2 + 0.5, high + 3, high + 3.45, parts.pale);
    under(long * 0.14 - 0.5, long * 0.86 + 0.5, -deep * 0.82 - 0.5, -deep * 0.2 + 0.5, high + 3, parts.pale);
    for (const s of [0.6, long - 0.6]) t.block(side, s - 0.18, s + 0.18, 2.6, 2.95, -0.8, high, parts.frame);
    // The sign, as high as the houses around it.
    const s = first(t) ? long + 0.2 : -0.2,
      top = 15;
    t.block(side, s - 0.55, s + 0.55, 1.4, 4.2, -0.8, top, parts.pale);
    t.block(side, s - 0.62, s + 0.62, 1.3, 4.3, top - 5.4, top + 0.3, mark, { kind: CLOTH, top: mark });
    under(s - 0.62, s + 0.62, 1.3, 4.3, top - 5.4, mark);
    for (const way of [-1, 1]) t.block(side, s + way * 0.62 - 0.05, s + way * 0.62 + 0.05, 2, 3.6, top - 3.5, top - 1.9, parts.pale, { kind: LIT });
  }
  function metroHallNear(t, front, shrubs) {
    const { side, s, free, length } = front;
    wayIn(t, { side, s, free: Math.min(free, 5) }, { half: Math.min(2.6, length / 2 - 1.5), tall: 3, deep: 1.4, posts: 0, color: t.b.tones.mark });
    planters(t, front, shrubs, 5);
  }

  // ----------------------------------------------------------------- Inn

  function inn(t) {
    const front = frontOf(t),
      { side } = front,
      { mark, parts } = t.b.tones,
      floors = Math.max(3, Math.round(t.tall / 3.1)),
      storey = t.tall / floors;
    for (const o of t.sides) {
      const l = o.l * unit,
        count = Math.floor((l - 0.8) / (compact ? 3.4 : 2.7));
      for (let k = 1; k < floors; k++)
        for (let i = 0; i < count; i++) window(t, o, ((i + 0.5) / count) * l, k * storey + 0.95, 1.15, 1.05, { share: 0.45 });
    }
    // A plain band above the ground floor, where the walls change, and a fin at one corner.
    girdle(t, -1.5, storey - 0.5, 0.08, parts.base);
    t.block(side, ...span(t, front, 0.1, 0.8), 0, 0.55, storey - 0.5, t.tall + 1.6, mark);
    girdle(t, t.tall - 0.3, t.tall + 0.06, 0.3, parts.trim, { top: t.b.tones.roof });
  }
  /** Where guests drive in below the rooms, and where they walk in, from the end of the front. */
  const innWays = ({ length }) => ({ drive: Math.max(length * 0.68, length - 3.2), walk: Math.min(length * 0.26, 3.4) });
  function innNear(t, front) {
    const { side, free, length } = front,
      { parts, mark } = t.b.tones,
      { drive, walk } = innWays(front),
      m = from(t, front, drive),
      base = levelOf(t, side, m, 2),
      wide = Math.min(1.9, length * 0.2),
      tall = 2.55,
      out = Math.max(0.5, Math.min(3.4, free - 0.8));
    // A porch over the way to the cars. Strips hang before it, so that nobody sees who has come.
    t.block(side, m - wide - 0.35, m + wide + 0.35, -0.1, out + 0.15, tall, tall + 0.75, parts.trim, { base });
    for (const way of [-1, 1]) t.block(side, m + way * (wide + 0.2) - 0.15, m + way * (wide + 0.2) + 0.15, 0, out, -0.5, tall, parts.base, { base });
    pane(t, side, m - wide, m + wide, -0.2, tall, 0.12, C.dark, { base });
    const count = compact ? 5 : 11;
    for (let i = 0; i < count; i++) {
      const s = m - wide + ((i + 0.5) / count) * 2 * wide,
        w = (0.44 * 2 * wide) / count,
        low = 0.55 + 0.25 * noise(i, t.seed),
        lean = 0.14 * (noise(i, 5) - 0.3);
      for (const way of [1, -1]) {
        const q = (a, y, o) => {
          const [x, z] = t.at(side, a, o);
          return [x, t.up(y, base), z];
        };
        t.face([q(s - w, low, out - 0.1 + lean), q(s + w, low, out - 0.1 + lean), q(s + w, tall, out - 0.1), q(s - w, tall, out - 0.1)], [way * side.nx, 0, way * side.nz], parts.strips[i % parts.strips.length], CLOTH);
      }
    }
    wayIn(t, { side, s: from(t, front, walk), free: Math.min(free, 4) }, { half: Math.min(1.5, length * 0.14), tall: 2.7, deep: 1.7, posts: 0, color: mark });
  }

  const site = createSite({ C, unit, vertical, compact, noise, levelOf, name, pane }),
    deck = createDeck({ C, unit, vertical, ground, compact, noise, levelOf, girdle, name, pane, from, span, same, word: PARK_WORD });

  const offices = createOffices({ C, unit, vertical, ground, compact, levelOf, wayIn, girdle, planters, frontOf, depthOf, roomFor, roofTop, gable, window, same });

  // -------------------------------------------------------------- Names

  const plates = {
    fire: { board: "#e6e2d8", ink: "#8d2f26", shine: [0.3, 0.05] },
    church: { board: "#4b4038", ink: "#f0e8d8", shine: [0.05, 0.8] },
    kindergarten: { board: "#f5efe0", ink: "#6a4a30", shine: [0.4, 0.05] },
    tower: { board: "#f1eee6", ink: "#3f5a69", shine: [0.75, 0.05] },
    metro: { board: "#f4f2ea", ink: "#22343f", shine: [0.45, 0.6] },
    inn: { board: "#5a3a36", ink: "#fbe9cf", shine: [0.2, 1] },
    ...offices.plates,
  };
  /** Where the name of a place goes on its front: the middle along it and up, the size of the plate, and how far out. */
  const names = {
    ...offices.names,
    fire(t, front) {
      const { room, wide } = gatesOf(t, front);
      return { s: from(t, front, room + wide / 2), y: DOOR + 0.75, wide: Math.min(12, wide - 0.8), tall: 1.2, out: 0.62 };
    },
    bath(t, { s, length }) {
      const storey = t.tall / Math.max(2, Math.round(t.tall / 3.4));
      return { s, y: storey + 0.98, wide: Math.min(8, length - 1.6), tall: Math.min(1.3, storey - 1.75), out: 0.06 };
    },
    church: (t, { s }) => ({ s, y: 4.38, wide: 2 * TOWER - 0.5, tall: 0.72, out: 0.84 }),
    kindergarten: (t, front) => ({
      s: from(t, front, YARD_WAY), y: Math.min(4.5, t.tall - 0.3), wide: Math.min(6.4, front.length * 0.32) - 0.6, tall: 1.05, out: 0.94,
    }),
    parkingtower: (t, { s, length }) => ({ s, y: 5.9, wide: Math.min(7, length - 1.2), tall: 1.3, out: 0.14 }),
    metro: (t, { mid, length }) => ({ s: mid, y: t.tall + 0.78, wide: Math.min(9, length - 3), tall: 1.15, out: 3.46 }),
    inn(t, { mid, length }) {
      const storey = t.tall / Math.max(3, Math.round(t.tall / 3.1));
      return { s: mid, y: 1.5 * storey + 1.475, wide: Math.min(8, length - 2.2), tall: Math.min(1.15, storey - 1.35), out: 0.12 };
    },
  };
  function hang(t, front) {
    const { kind } = t.b.known,
      { s, y, wide, tall, out } = names[kind](t, front),
      base = kind === "bath" || kind === "inn" || kind === "metro" ? t.crest : levelOf(t, front.side, s, 2);
    if (tall > 0.5) name(t, front.side, s, wide, y + (base - t.crest) / vertical, tall, out, plates[kind]);
    // A station is looked for from all sides, so that its name runs around the edge of the roof.
    if (kind === "metro")
      for (const o of t.sides) {
        const l = o.l * unit;
        if (!same(o, front.side)) name(t, o, l / 2, Math.min(9, l - 1), y, tall, Math.abs(o.nx * front.side.nx + o.nz * front.side.nz) > 0.5 ? 1.06 : 1.66, plates[kind]);
      }
  }

  // ------------------------------------------------------------ Outside

  const drive = (t, { side, s, half: reach, deep }) => deep >= 3 && pave(t, side, [s - reach, s + reach], [0, deep], (i, j) => ((i + j) % 2 ? C.apron : C.apron2));
  const walk = (t, { side, s, half: reach, deep }) => {
    if (deep < 2.5) return;
    pave(t, side, [s - reach, s + reach], [0, deep], (i, j) => ((i + j) % 2 ? C.paving : C.paving2), { size: 1.6 });
    for (const m of [s - reach, s + reach - 0.35]) pave(t, side, [m, m + 0.35], [0, deep], () => C.step, { size: 3, lift: 0.0026 });
  };
  return {
    pave,
    shapes: {
      fire: fireStation,
      bath: bathHouse,
      church: (t) => (church(t), true),
      kindergarten,
      parkingtower: parkingTower,
      inn,
      metro: metroHall,
      construction: (t) => site.shape(t, frontOf(t)),
      parkingdeck: (t) => deck.shape(t, frontOf(t)),
      ...offices.shapes,
    },
    closeups: Object.fromEntries(Object.entries({
      fire: fireStationNear, bath: bathHouseNear, church: churchNear, kindergarten: kindergartenNear, parkingtower: parkingTowerNear, inn: innNear, metro: metroHallNear, construction: site.near, parkingdeck: deck.near, ...offices.closeups,
    }).map(([kind, draw]) => [kind, (t, front, ...lists) => {
      const own = zoned(front, kind);
      draw(t, own, ...lists);
      if (names[kind]) hang(t, own);
    }])),
    /** The floors before them: plain concrete for cars, and small slabs within a narrow kerb for people. */
    floors: { fire: drive, parkingtower: drive, parkingdeck: drive, inn: drive, construction: drive, bath: walk, church: walk, kindergarten: walk, metro: walk, post: walk, police: walk, hall: walk },
    /**
     * Where cars cross the pavement to a front, in metres along it as { s, half }, or null. `wall` is a
     * front and `seed` that of its building.
     */
    driveOf(b, seed, wall) {
      const { kind } = b.known;
      if (!DRIVES.has(kind)) return null;
      const t = { seed },
        front = zoned(wall, kind);
      if (kind === "parkingtower") return { s: front.s, half: 2.4 };
      if (kind === "parkingdeck") return { s: from(t, front, gateOf(front).u), half: gateOf(front).half - 0.3 };
      if (kind === "inn") return { s: from(t, front, innWays(front).drive), half: 1.8 };
      if (kind === "construction") return { s: from(t, front, SITE_GATE), half: 2.6 };
      const { room, wide } = gatesOf(t, front);
      return { s: from(t, front, room + wide / 2), half: wide / 2 - 0.6 };
    },
    /** Where people come and go before a front, in metres along it, and how far to both sides they do. */
    wayOf(b, seed, wall) {
      if (!SMALL_COURTS[b.known.kind]) return null;
      const t = { seed },
        front = zoned(wall, b.known.kind),
        at = (u, reach) => ({ s: from(t, front, u), half: reach });
      if (b.known.kind === "fire") return at(gatesOf(t, front).room / 2, 2);
      if (b.known.kind === "kindergarten") return at(YARD_WAY, 1.5);
      if (b.known.kind === "parkingdeck") return at(1.8, 0);
      if (b.known.kind === "inn") return at(innWays(front).walk, 2);
      if (b.known.kind === "construction") return at(SITE_GATE, 0);
      if (b.known.kind === "parkingtower") return at(Math.max(0.6, front.length / 2 - 3.4), 0);
      return null;
    },
  };
}
