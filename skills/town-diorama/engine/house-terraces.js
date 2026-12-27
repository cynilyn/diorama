// Low houses on a hillside. Nobody builds on the slope itself: a wall of stones holds a level yard, the
// house stands on that, and steps lead up to it from the lane, through a gate. The outlines of the yards
// are those of home-plots.js. Where the ground falls less than a doorstep or two, they stay as they are.
// Lengths are in metres, points in map units; heights within a yard count from its level.

import { Color } from "three";
import { inside } from "./block-paving.js";
import { indexBoxes } from "./box-index.js";
import { CLAD } from "./known-places.js";
import { FINISH } from "./roof-finish.js";
import { wallPen } from "./wall-pen.js";

const LEAST = 0.8, // metres that the ground falls below a yard that is worth a wall
  MOST = 4.6, // and at most
  HIGH = 2.2, // from which a smaller yard is better
  SLIM = 1.6, // metres beside a house that a yard keeps, however steep it is
  NARROW = 2.4, // metres between a house and its lane that are no yard, if steps have no room there
  LIFT = 0.06, // of the yard above the highest ground in it
  WIDE = 1.2, // of the steps
  TREAD = 0.28,
  RISER = 0.19,
  LANDING = 0.9, // metres that stay free at the top of the steps
  OFF = 0.3, // from the steps to the house
  RIM = 0.7, // a side that is narrower is only the foot of the house
  DEEP = 0.5; // metres that a wall goes on below the ground
const SOLID = -1;
const paint = (list) => list.map((hex) => new Color(hex));
const C = {
  yard: paint(["#b4b4b2", "#a7a8a7", "#bdbdbb", "#9fa2a1", "#adaeb0"]),
  stone: paint(["#a8a296", "#9a958b", "#b3aa9a", "#8f8d86"]), cement: paint(["#b7b4ac", "#c2bdb1"]),
  wall: paint(["#cdc6b8", "#a0644e", "#d6d0c4", "#93604c", "#c9d0cb", "#d8c7a8"]), lid: paint(["#8d8a84", "#a7a196"]),
  step: new Color("#c4c0b6"), riser: new Color("#a5a198"), post: paint(["#8d8a84", "#7d5b49"]), leaf: paint(["#3f5e54", "#35516b", "#7a4438", "#6b6f52"]),
  rail: new Color("#8c9698"), tub: paint(["#8f4a38", "#7c4334", "#5b6f78"]), green: paint(["#5f8a3e", "#76a04a", "#4f7a3a"]), jar: paint(["#5b3a2a", "#6a4532", "#4a3026"]),
};
const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const offLine = (p, x, z) => {
  let best = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [[a, b], [c, d]] = [p[j], p[i]],
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
    best = Math.min(best, Math.hypot(x - a - t * (c - a), z - b - t * (d - b)));
  }
  return best;
};
/** The four edges of an outline as { a, ux, uz, nx, nz, l, at(s, out) }, where `out` is negative within it. */
const edgesOf = (ring, unit) => ring.map((a, i) => {
  const b = ring[(i + 1) % ring.length],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit,
    [ux, uz] = [((b[0] - a[0]) * unit) / l, ((b[1] - a[1]) * unit) / l],
    [nx, nz] = [uz, -ux];
  return { a, ux, uz, nx, nz, l, at: (s, out) => [a[0] + (s * ux + out * nx) / unit, a[1] + (s * uz + out * nz) / unit] };
});

const boxOf = (p) => [0, 1].flatMap((k) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))]);
/**
 * The outline of a yard whose `sides` were as deep as `were`, and now are `sides`. One that is only the foot of the
 * house is none at all, as the wall of the house holds the ground there.
 */
function heldBy(outline, were, sides, unit) {
  const edges = edgesOf(outline, unit),
    back = sides.map(({ deep }, i) => were[i].deep - (deep < RIM ? -0.05 : deep));
  // The first corner of an edge is on the edge before it as well.
  return outline.map((q, i) => [0, 1].map((k) => {
    const [own, before] = [edges[i], edges[(i + 3) % 4]];
    return q[k] - (back[i] * (k ? own.nz : own.nx) + back[(i + 3) % 4] * (k ? before.nz : before.nx)) / unit;
  }));
}

/** The lowest and the highest ground in a yard. It bends at every point of its grid, so it is looked at everywhere. */
function heightsIn(outline, ground, unit) {
  const [edge, next] = edgesOf(outline, unit),
    [m, n] = [edge.l, next.l].map((l) => Math.max(2, Math.ceil(l)));
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i <= m; i++)
    for (let j = 0; j <= n; j++) {
      const y = ground(...edge.at((edge.l * i) / m, (-next.l * j) / n));
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  return [low, high];
}

/**
 * The way up into a yard at `level` (a height of the map): { edge, s, d, n, turn, hole } with the lowest climb, or null.
 * It is `s` metres along an edge, `d` metres high in `n` steps. With `turn` they lead along the wall, that way, and
 * else straight in. `hole` is what they take of the yard, as [s0, s1, depth].
 */
function wayUp(edges, sides, house, level, { ground, unit, vertical }) {
  let best = null;
  const below = (q) => (level - ground(...q)) / vertical,
    clear = (edge, s0, s1, o0, o1) => {
      for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
        const q = edge.at(s0 + ((s1 - s0) * i) / 4, o0 + ((o1 - o0) * j) / 4);
        if (inside([house], q) || offLine(house, ...q) * unit < OFF) return false;
      }
      return true;
    };
  edges.forEach((edge, k) => {
    if (!sides[k].lane) return;
    const deep = edges[(k + 1) % 4].l;
    for (let s = WIDE / 2 + 0.3; s <= edge.l - WIDE / 2 - 0.3; s += 0.4) {
      const [s0, s1] = [s - WIDE / 2, s + WIDE / 2];
      for (const turn of [0, 1, -1]) {
        // Steps along the wall begin on a landing, which is above all of the ground below it.
        const d = Math.max(0, Math.min(...[s0, s, s1].flatMap((o) => (turn ? [0.3, -WIDE] : [0.3]).map((out) => below(edge.at(o, out)))))),
          n = Math.ceil(d / RISER),
          run = Math.max(0, n - 1) * TREAD;
        if (turn && n < 4) continue;
        const cost = d + (turn ? 0.5 : 0);
        if (best && best.cost <= cost) continue;
        const hole = turn > 0 ? [s0, s1 + run, WIDE] : turn < 0 ? [s0 - run, s1, WIDE] : [s0, s1, run];
        if (hole[0] < 0.3 || hole[1] > edge.l - 0.3 || hole[2] + LANDING > deep - 0.3) continue;
        // Whoever comes up needs room to walk on.
        const top = turn > 0 ? [hole[1], hole[1] + LANDING, 0, -WIDE] : turn < 0 ? [hole[0] - LANDING, hole[0], 0, -WIDE] : [s0, s1, -run, -run - LANDING];
        if (top[0] < 0 || top[1] > edge.l || !clear(edge, hole[0], hole[1], 0, -hole[2]) || !clear(edge, ...top)) continue;
        // The ground must not come through the steps.
        const free = Array.from({ length: n }, (_, i) => {
          const y = d - ((i + (turn ? 0 : 1)) * d) / n,
            q = turn ? edge.at(turn > 0 ? s1 + (i - 0.5) * TREAD : s0 - (i - 0.5) * TREAD, -WIDE / 2) : edge.at(s, -(i + 0.5) * TREAD);
          return below(q) > y - 0.12;
        }).every(Boolean);
        if (free) best = { cost, edge: k, s, d, n, turn, hole };
      }
    }
  });
  return best;
}

/**
 * Raises the yards of the `plots` of home-plots.js that lie on a slope. Each of them gets a `terrace`, { b, ring, edges, sides,
 * level, way }, and its walls and its gate are those of that. Returns the terraces. `shut(b)` tells of houses that get none.
 */
export function planTerraces(plots, buildings, { ground, unit, vertical, shut = () => false }) {
  const near = indexBoxes(buildings),
    list = [];
  for (const plot of plots) {
    const { b } = plot;
    if (b.shop || b.stilts || b.known || shut(b)) continue;
    // Most yards are level, and none falls more than the whole of its plot. That is known soonest.
    const whole = heightsIn(plot.outline, ground, unit);
    if ((whole[1] - whole[0]) / vertical < LEAST) continue;
    const others = near(boxOf(plot.outline)).filter((o) => o.p !== b.p),
      meets = (ring) => {
        const around = edgesOf(ring, unit).flatMap((edge) => Array.from({ length: Math.floor(edge.l * 2) + 1 }, (_, i) => edge.at(i / 2, 0)));
        return others.some(({ p }) => p.some((q) => inside([ring], q)) || around.some((q) => inside([p], q)));
      };
    // The corners of a yard may reach into the house next door, which stands at another angle, and a deep yard on a
    // steep slope would need a wall as high as a house. Then it is made smaller.
    let sides = plot.sides,
      best = null;
    for (let i = 0; i < 8 && !(best && best.fall <= HIGH); i++) {
      const outline = heldBy(plot.outline, plot.sides, sides, unit);
      if (!meets(outline)) {
        const span = heightsIn(outline, ground, unit),
          fall = (span[1] - span[0]) / vertical;
        if (!best || fall < best.fall - 0.2) best = { sides, outline, high: span[1], fall };
      }
      // The room before the house is the last to go, as the steps need it.
      const most = best && sides.some(({ lane, deep }) => !lane && deep > SLIM);
      sides = sides.map((side) => ({ ...side, deep: side.deep > (best ? SLIM : 0) && !(most && side.lane) ? side.deep * 0.75 : side.deep }));
    }
    if (!best || best.fall < LEAST || best.fall > MOST) continue;
    let { outline } = best,
      edges = edgesOf(outline, unit);
    sides = best.sides;
    let level = best.high + LIFT * vertical;
    const way = wayUp(edges, sides, b.p, level, { ground, unit, vertical });
    // Where the steps have no room, the yard is only behind the house.
    if (!way && sides.some(({ lane, deep }) => lane && deep < NARROW)) {
      sides = sides.map((side) => (side.lane && side.deep < NARROW ? { ...side, deep: 0 } : side));
      outline = heldBy(plot.outline, plot.sides, sides, unit);
      edges = edgesOf(outline, unit);
      level = heightsIn(outline, ground, unit)[1] + LIFT * vertical;
    }
    // A house right at the lane needs no gate, as its door opens to that.
    if (!way && !sides.some(({ lane, deep }) => lane && deep < RIM)) continue;
    const gate = way && edges[way.edge];
    plot.terrace = { b, ring: outline, box: boxOf(outline), edges, sides, level, way, h: 3 };
    plot.gate = way && [gate.at(way.s - WIDE / 2, 0), gate.at(way.s + WIDE / 2, 0)];
    plot.pieces = [];
    Object.assign(plot, { bed: null, tree: null, cars: [] });
    list.push(plot.terrace);
  }
  return list;
}

/** What asks about terraces: `at(x, z, metres)` gives the one within some metres of a place, and `of(p)` that of a house by its outline. */
export function terraceIndex(terraces, unit) {
  const near = indexBoxes(terraces),
    houses = new Map(terraces.map((t) => [t.b.p, t]));
  return {
    at: (x, z, metres = 0) => {
      const r = metres / unit;
      return near([x - r, x + r, z - r, z + r]).find(({ ring }) => inside([ring], [x, z]) || (r && offLine(ring, x, z) < r));
    },
    of: (p) => houses.get(p),
  };
}
/** Whether a place on a terrace is on its steps or right above them, `metres` around it. */
export function onSteps({ edges, way }, x, z, unit, metres = 0) {
  if (!way) return false;
  const { a, ux, uz, nx, nz } = edges[way.edge],
    [dx, dz] = [(x - a[0]) * unit, (z - a[1]) * unit],
    [s, o] = [dx * ux + dz * uz, -(dx * nx + dz * nz)],
    [s0, s1, deep] = way.hole;
  return s > s0 - metres && s < s1 + metres && o > -metres && o < deep + LANDING + metres;
}

/** Draws the `terraces`. `index` is that of terraceIndex() for all of the map. */
export function addTerraces(batch, terraces, index, { ground, unit, vertical, compact = false }) {
  for (const terrace of terraces) {
    const { b, edges, sides, level, way } = terrace,
      [x, z] = b.p[0],
      one = (tones, salt) => tones[Math.floor(pick(x, z, salt) * tones.length)],
      yard = one(C.yard, 1),
      stony = pick(x, z, 2) < 0.72,
      face = one(stony ? C.stone : C.cement, 3),
      wall = one(C.wall, 4),
      lid = one(C.lid, 5),
      railed = !compact && pick(x, z, 6) < 0.36,
      high = 0.85 + 0.35 * pick(x, z, 7);
    const down = (q) => (ground(...q) - level) / vertical;
    edges.forEach((edge, k) => {
      const { ux, uz, nx, nz, l, at } = edge,
        pen = wallPen(batch, { ...edge, foot: level }, { unit, vertical }),
        own = k === way?.edge,
        // Steps along the wall lie open to the lane.
        [g0, g1] = !own ? [l, l] : way.turn ? way.hole : [way.s - WIDE / 2, way.s + WIDE / 2];
      /** Stones up to the yard, between two places along the edge. */
      const hold = (s0, s1) => {
        if (s1 - s0 < 0.05) return;
        const n = Math.max(1, Math.ceil((s1 - s0) / 2)),
          low = Math.min(...Array.from({ length: n + 1 }, (_, i) => down(at(s0 + ((s1 - s0) * i) / n, 0)))) - DEEP,
          span = [Math.round((s1 - s0) * 10), Math.round(-low * 10), stony ? CLAD.tile : CLAD.stone, FINISH.clad],
          [first] = [[s1, low], [s0, low], [s0, 0], [s1, 0]].map(([s, y]) => {
            const [px, pz] = at(s, 0);
            return batch.push(px, level + y * vertical, pz, nx, 0, nz, face, s - s0, y - low, SOLID, span);
          });
        batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      };
      hold(0, g0);
      hold(g1, l);
      if (!way && k === 0) pen.quad([[l, 0, 0], [0, 0, 0], [0, -edges[1].l, 0], [l, -edges[1].l, 0]], [0, 1, 0], yard);
      if (own) {
        // The yard, but for the steps.
        const [h0, h1, deep] = way.hole,
          back = edges[(k + 1) % 4].l;
        for (const [s0, s1, o0, o1] of [[0, h0, 0, back], [h1, l, 0, back], [h0, h1, deep, back]])
          if (s1 - s0 > 0.01 && o1 - o0 > 0.01) pen.quad([[s1, -o0, 0], [s0, -o0, 0], [s0, -o1, 0], [s1, -o1, 0]], [0, 1, 0], yard);
        steps(pen, edge);
      }
      // What keeps people from falling down, but where the next yard is higher or the house is at the edge.
      if (sides[k].deep < RIM) return;
      const beyond = index.at(...at(l / 2, 0.5));
      if (beyond && beyond !== terrace && beyond.level > level + 0.4 * vertical) return;
      for (const [s0, s1] of [[0.02, g0 - (own ? 0.14 : 0.02)], [g1 + 0.14, l - 0.02]]) {
        if (s1 - s0 < 0.3) continue;
        if (!railed) {
          pen.box(s0, s1, -0.2, -0.04, 0, high, wall, wall, { back: true });
          pen.box(s0 - 0.01, s1 + 0.01, -0.24, -0.005, high, high + 0.08, lid, lid, { back: true });
          continue;
        }
        const n = Math.max(1, Math.round((s1 - s0) / 1.5));
        for (let i = 0; i <= n; i++) {
          const s = s0 + 0.03 + ((s1 - s0 - 0.06) * i) / n;
          pen.box(s - 0.025, s + 0.025, -0.15, -0.1, 0, 1, C.rail, C.rail, { back: true });
        }
        for (const y of [0.35, 0.65, 0.98]) pen.box(s0, s1, -0.145, -0.105, y, y + 0.04, C.rail, C.rail, { back: true });
      }
    });

    /** The steps with the sides of their hole, and the gate before them. */
    function steps(pen, { ux, uz, nx, nz, at }) {
      const { s, d, n, turn, hole: [h0, h1, deep] } = way,
        [s0, s1] = [s - WIDE / 2, s + WIDE / 2],
        along = [ux, 0, uz],
        against = [-ux, 0, -uz],
        outward = [nx, 0, nz],
        side = (p, o0, o1, dir, low) => pen.quad(dir > 0 ? [[p, -o1, low], [p, -o0, low], [p, -o0, 0], [p, -o1, 0]] : [[p, -o0, low], [p, -o1, low], [p, -o1, 0], [p, -o0, 0]], dir > 0 ? along : against, face),
        low = -d - DEEP;
      if (n > 0 && !turn) {
        side(s0, 0, deep, 1, low);
        side(s1, 0, deep, -1, low);
        for (let i = 0; i < n; i++) {
          const [y, o] = [-d + ((i + 1) * d) / n, i * TREAD];
          pen.quad([[s1, -o, y - d / n - (i ? 0 : DEEP)], [s0, -o, y - d / n - (i ? 0 : DEEP)], [s0, -o, y], [s1, -o, y]], outward, C.riser);
          if (i < n - 1) pen.quad([[s1, -o, y], [s0, -o, y], [s0, -o - TREAD, y], [s1, -o - TREAD, y]], [0, 1, 0], C.step);
        }
      } else if (n > 0) {
        const from = turn > 0 ? s1 : s0;
        pen.quad([[s1, 0, -d], [s0, 0, -d], [s0, -WIDE, -d], [s1, -WIDE, -d]], [0, 1, 0], C.step);
        pen.quad([[s1, 0, low], [s0, 0, low], [s0, 0, -d], [s1, 0, -d]], outward, C.riser);
        pen.quad([[h1, -deep, low], [h0, -deep, low], [h0, -deep, 0], [h1, -deep, 0]], outward, face);
        side(turn > 0 ? s0 : s1, 0, deep, turn, low);
        for (let i = 0; i < n; i++) {
          const y = -d + ((i + 1) * d) / n,
            p = from + turn * i * TREAD,
            q = p + turn * TREAD,
            [a, c] = turn > 0 ? [-deep, 0] : [0, -deep],
            [r0, r1] = [Math.min(p, q), Math.max(p, q)];
          pen.quad([[p, c, y - d / n], [p, a, y - d / n], [p, a, y], [p, c, y]], turn > 0 ? against : along, C.riser);
          if (i === n - 1) continue;
          pen.quad([[r1, 0, y], [r0, 0, y], [r0, -deep, y], [r1, -deep, y]], [0, 1, 0], C.step);
          pen.quad([[r1, 0, low], [r0, 0, low], [r0, 0, y], [r1, 0, y]], outward, face);
          if (!compact && i % 3 === 0) pen.box(r0 + 0.11, r0 + 0.16, -0.12, -0.07, y, y + 0.9, C.rail, C.rail, { back: true });
        }
        if (!compact) {
          // A rail that climbs with them.
          const e = from + turn * (n - 1) * TREAD,
            [[r0, y0], [r1, y1]] = [[from, d / n - d + 0.86], [e, 0.86]].sort((v, w) => v[0] - w[0]);
          for (const [o, to] of [[-0.06, outward], [-0.13, [-nx, 0, -nz]]]) {
            const face = [[r1, o, y1], [r0, o, y0], [r0, o, y0 + 0.06], [r1, o, y1 + 0.06]];
            pen.quad(to === outward ? face : face.reverse(), to, C.rail);
          }
          pen.quad([[r1, -0.06, y1 + 0.06], [r0, -0.06, y0 + 0.06], [r0, -0.13, y0 + 0.06], [r1, -0.13, y1 + 0.06]], [0, 1, 0], C.rail);
        }
        // Nobody falls into them from the yard.
        pen.box(h0, h1, -deep - 0.18, -deep - 0.02, 0, 0.9, wall, wall, { back: true });
        pen.box(h0 - 0.02, h1 + 0.02, -deep - 0.21, -deep + 0.01, 0.9, 0.98, lid, lid, { back: true });
      }
      if (turn && n > 0) {
        // The gate is at their upper end, and looks down on them.
        const end = turn > 0 ? h1 : h0,
          [mx, mz] = [-turn * ux, -turn * uz],
          [vx, vz] = [-mz, mx],
          inwards = vx * -nx + vz * -nz > 0;
        gateOf(wallPen(batch, { a: at(end, inwards ? 0 : -WIDE), ux: vx, uz: vz, nx: mx, nz: mz, foot: level }, { unit, vertical }), 0, WIDE, 0, -DEEP);
      } else gateOf(pen, s0, s1, d, low);
    }
    /** A gate between two places of a pen, `d` below the yard. */
    function gateOf(pen, s0, s1, d, low) {
      const post = one(C.post, 8),
        leaf = one(C.leaf, 9);
      for (const p of [s0 - 0.12, s1 + 0.12]) pen.box(p - 0.12, p + 0.12, -0.24, 0.02, low, -d + 2.15, post, lid, { back: true });
      pen.box(s0 - 0.35, s1 + 0.35, -0.55, 0.3, -d + 2.15, -d + 2.32, lid, lid, { back: true });
      pen.quad([[s0 - 0.35, 0.3, -d + 2.15], [s1 + 0.35, 0.3, -d + 2.15], [s1 + 0.35, -0.55, -d + 2.15], [s0 - 0.35, -0.55, -d + 2.15]], [0, -1, 0], post);
      // One leaf stands open, and shows the steps behind it.
      pen.box(s0, s0 + WIDE * 0.42, -0.14, -0.08, -d + 0.08, -d + 2.05, leaf, leaf, { back: true });
    }
    if (compact) continue;
    // Tubs with greens and jars of sauce along the wall, where the sun is.
    const k = sides.map((side, i) => [side.deep, i]).filter(([deep, i]) => deep > 1.5 && i !== way?.edge).sort((p, q) => q[0] - p[0])[0]?.[1];
    if (k === undefined) continue;
    const edge = edges[k],
      round = (s, o, r, y0, y1, color, top = color) =>
        batch.add(Array.from({ length: 7 }, (_, i) => edge.at(s + r * Math.cos((i * 2 * Math.PI) / 7), -o + r * Math.sin((i * 2 * Math.PI) / 7))), level + y0 * vertical, level + y1 * vertical, y1 - y0, color, top, SOLID);
    const from = 0.7 + pick(x, z, 16) * Math.max(0, edge.l - 5);
    for (let i = 0, s = from; i < 5 && s < edge.l - 0.7; i++, s += 0.62 + 0.5 * pick(x, z, 20 + i)) {
      const [px, pz] = edge.at(s, -0.65),
        luck = pick(px, pz, 11);
      if (luck > 0.8 || onSteps(terrace, px, pz, unit, 0.4) || inside([b.p], [px, pz]) || offLine(b.p, px, pz) * unit < 0.6) continue;
      if (luck < 0.58) {
        const r = 0.24 + 0.14 * pick(px, pz, 12);
        round(s, 0.65, r, 0, 0.17, one(C.tub, 40 + i));
        round(s, 0.65, r * 1.05, 0.17, 0.24 + 0.16 * pick(px, pz, 13), C.green[Math.floor(pick(px, pz, 14) * 3)]);
      } else {
        const glaze = C.jar[Math.floor(pick(px, pz, 15) * 3)];
        for (const [r, y0, y1] of [[0.22, 0, 0.1], [0.3, 0.1, 0.34], [0.23, 0.34, 0.43]]) round(s, 0.65, r, y0, y1, glaze);
      }
    }
  }
}
