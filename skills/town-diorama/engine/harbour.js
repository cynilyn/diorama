// Small harbours: breakwaters of concrete with tetrapods on their slopes, or of boulders in an old European town, floating piers and the boats
// that lie there. The plan tells where lighthouses and piers are. A narrow strip of land between two
// waters that leads to a lighthouse is a breakwater. The rules choose the boats.

import * as T from "three";
import { addBar } from "./bars.js";
import { inside } from "./block-paving.js";
import { isJetty } from "./pier-gear.js";
import { addSloop } from "./european-quays.js";
import { european } from "./theme.js";

const REACH = 900, // metres from a lighthouse that its breakwater is followed at most
  LEADS = 450, // metres from it that some of every piece of its breakwater is within
  STRIP = 42, // metres from the way along it to the water on both sides
  HEAD = 81, // and from its end to the water all around
  OPEN = [80, 160, 260, 400, 600], // metres at which the sea is looked for
  STEP = 6, // metres between the places that are looked at
  GAP = 4, // places without water beside them that a breakwater goes on over
  APART = 3.1, // metres along the wall between two blocks of a row
  ROW = 2.4, // and between two rows
  SUNK = 2, // rows in the water before the slope
  BLOCK = 3.3, // metres from tip to tip
  RIM = 5, // metres of rubble along the edge of the slope, half of them in the water
  BERTH = 5.5, // metres of the slab at the harbour, unless the way needs them
  LEAST = 50, // metres of a breakwater
  QUAY = 8; // metres of concrete that one walks on
const LEGS = [[0, 1, 0], ...[0, 1, 2].map((i) => [0.943 * Math.cos((i * 2 * Math.PI) / 3), -1 / 3, 0.943 * Math.sin((i * 2 * Math.PI) / 3)])]; // of a tetrapod
const tones = european ? { rock: "#8d8775", block: "#a9a28f", gap: "#625e52", quay: "#b8ae99", joint: "#a2977f" } : { rock: "#8f938d", block: "#b3b5ac", gap: "#5f645f", quay: "#c3c4bd", joint: "#abaca4" };
const HUT = { least: 7, raft: [5.4, 4.6], room: [3, 2.6], high: 2.1, ridge: 0.8, eaves: 0.35 }; // metres of a pier in a pond with an angler's hut at its end, and of that
const LIT = -3; // as in known-detail.js
const concrete = (european ? ["#a8a08c", "#958d7b", "#b6ae9b"] : ["#b4b5ad", "#a3a59d", "#c0c0b8"]).map((hex) => new T.Color(hex)),
  deck = new T.Color("#d5cfc0"),
  hulls = ["#f2f1ea", "#f2f1ea", "#e3e8ea", "#2f4f6d", "#3f7f86"].map((hex) => new T.Color(hex)),
  cabin = new T.Color("#dfe4e4"),
  mast = new T.Color("#cfd3d3"),
  sail = new T.Color("#3f6f97"),
  timber = new T.Color("#cfb48a"),
  hut = { wall: new T.Color("#e4e2d8"), roofs: ["#3f74a8", "#4a7f64", "#a8503f"].map((hex) => new T.Color(hex)), pane: new T.Color("#ffd98f") };

const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Metres from a place on the land to the water along u, v, up to `most`. It looks every 3 m first. */
function toWater(wet, [x, z], u, v, unit, most = STRIP) {
  const there = (m) => wet(x + (u * m) / unit, z + (v * m) / unit);
  for (let m = 3; m <= most; m += 3) if (there(m)) return there(m - 2) ? m - 2 : there(m - 1) ? m - 1 : m;
  return Infinity;
}

/**
 * The breakwaters that lead to `lights`, { x, z } each, along the `ways` { p } on the land. Each has
 * the way `p`, the outline `ring` of the whole strip, the part `slope` of it that faces the sea, the
 * line of its `wall`, the `quay` on its other side, and the `blocks` on the slope. `wet(x, z)` tells whether a place is water.
 */
export function planBreakwaters(lights, ways, wet, unit, bound) {
  const list = [];
  /** Metres from a place to the closest light. */
  const dark = ([a, b]) => lights.reduce((least, { x, z }) => Math.min(least, Math.hypot(a - x, b - z) * unit), Infinity);
  for (const { p } of ways) {
    if (!p.some((q) => dark(q) < 2 * REACH)) continue;
    let run = [],
      lost = 0; // at its end, which are as wide as the last one that was found
    const end = () => {
      run.length -= lost;
      lost = 0;
      if (run.length * STEP >= LEAST && run.some(({ q }) => dark(q) < LEADS)) {
        // Two of them on two ways that meet leave no gap.
        const [a, b] = [[run[0], -1], [run.at(-1), 1]].map(([o, way]) => {
          const q = [o.q[0] + (o.u * way * STEP * 1.5) / unit, o.q[1] + (o.v * way * STEP * 1.5) / unit];
          return wet(...q) ? [] : [{ ...o, q }];
        });
        list.push(strip([...a, ...run, ...b], wet, unit, bound));
      }
      run = [];
    };
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.max(1, Math.round((l * unit) / STEP)),
        [u, v] = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)];
      for (let k = 0; k < n + Number(i === p.length - 1); k++) {
        const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
          near = dark(q) > REACH || wet(...q) ? Infinity : toWater(wet, q, v, -u, unit),
          off = [near, Number.isFinite(near) ? toWater(wet, q, -v, u, unit) : Infinity];
        if (off.every(Number.isFinite)) {
          run.push({ q, u, v, off });
          lost = 0;
        } else if (run.length && lost < GAP && !wet(...q)) {
          run.push({ q, u, v, off: run.at(-1).off, guessed: true });
          lost++;
        } else end();
      }
    }
    end();
  }
  return list;
}

/** The line `p` without what is less than `most` beside a straight way: the shore is only known to a metre. */
function straight(p, most) {
  const [a, b] = [p[0], p.at(-1)],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let far = most,
    at = 0;
  p.forEach(([x, z], i) => {
    const d = Math.abs((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / l;
    if (d > far) [far, at] = [d, i];
  });
  return at ? [...straight(p.slice(0, at + 1), most).slice(0, -1), ...straight(p.slice(at), most)] : [a, b];
}

/**
 * Which of `points`, one beside each place of the `run`, go on along the way. On the inner side of a
 * bend the lines at right angles to the way cross, so that the points after it start behind the ones before.
 * Where no water was found the point is a guess, and those before and after it tell more.
 */
export function goingOn(points, run) {
  const kept = [];
  points.forEach((q, i) => {
    if (run[i].guessed) return;
    const back = (k) => (q[0] - points[k][0]) * (run[i].u + run[k].u) + (q[1] - points[k][1]) * (run[i].v + run[k].v) <= 0;
    while (kept.length && back(kept.at(-1))) kept.pop();
    kept.push(i);
  });
  return new Set(kept);
}

/** One of them along the places `run`. */
function strip(run, wet, unit, bound) {
  // The slope is on the side of the open sea.
  const water = [-1, 1].map((s) => run.reduce((sum, { q, u, v }) =>
      sum + OPEN.filter((m) => wet(q[0] - (v * m * s) / unit, q[1] + (u * m * s) / unit)).length, 0)),
    sea = Number(water[1] > water[0]),
    side = sea ? 1 : -1,
    at = ({ q, u, v }, metres) => [q[0] - (v * metres * side) / unit, q[1] + (u * metres * side) / unit],
    foot = (o) => Math.min(QUAY / 2 + 1.5, o.off[sea] * 0.6);
  // Around its head, from the harbour to the sea. Where the land goes on there is none.
  const o = run.at(-1),
    from = Math.atan2(-o.u * side, o.v * side);
  let head = Array.from({ length: 15 }, (_, i) => {
    const a = from + (side * (i + 1) * Math.PI) / 16,
      [c, s] = [Math.cos(a), Math.sin(a)],
      m = toWater(wet, o.q, c, s, unit, HEAD),
      out = (metres) => [o.q[0] + (c * metres) / unit, o.q[1] + (s * metres) / unit];
    return Number.isFinite(m) && { q: out(m), out, wall: Math.max(Math.min(6, m * 0.6), m - 22) };
  });
  if (!head.every(Boolean)) head = [];
  // Its wall is a smooth arc, however uneven the shore is.
  const arc = Math.min(...head.map((h) => h.wall));
  const beside = (metres) => {
    const points = run.map((r) => at(r, metres(r))),
      on = goingOn(points, run);
    return { points, on, line: points.filter((_, i) => on.has(i)) };
  };
  const outer = beside((r) => r.off[sea]).line,
    top = beside(foot),
    inner = beside((r) => -r.off[1 - sea]),
    wall = [...top.line, ...head.map((h) => h.out(arc)).reverse()],
    slope = [...outer, ...head.map((h) => h.q).reverse(), ...[...wall].reverse()],
    ring = [...inner.line, ...head.map((h) => h.q), ...[...outer].reverse()],
    deck = [...wall, ...inner.line.toReversed()],
    joints = run.flatMap((_, i) => (i % 2 || !top.on.has(i) || !inner.on.has(i) ? [] : [[top.points[i], inner.points[i]]]));
  // The wall of the harbour stands just outside the land, so that no beach shows before it.
  const quay = [straight(beside((r) => -r.off[1 - sea] - 0.4).line, 1.3 / unit), Math.min(BERTH, ...run.map((r) => r.off[1 - sea] - 1.8))];
  return bound({ p: run.map(({ q }) => q), ring, slope, wall, blocks: pile(wall, slope, wet, unit), quay, deck, joints }, ring, 0.05);
}

/**
 * The blocks before a `wall`, in rows from it down into the water, and more in the gaps of the upper rows:
 * { x, z, size, turn, lie, up } each, with how it lies and the metres that it is above the ground.
 */
function pile(wall, slope, wet, unit) {
  const blocks = [],
    lengths = wall.slice(1).map((q, i) => Math.hypot(q[0] - wall[i][0], q[1] - wall[i][1]) * unit),
    long = lengths.reduce((a, b) => a + b, 0);
  /** `s` metres along the wall and `t` before it. */
  const at = (s, t) => {
    let i = 0;
    while (i < lengths.length - 1 && s > lengths[i]) s -= lengths[i++];
    const [a, b] = [wall[i], wall[i + 1]],
      [u, v] = [0, 1].map((k) => (b[k] - a[k]) / (lengths[i] || 1)); // units for a metre
    const middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      out = inside([slope], [middle[0] - v, middle[1] + u]) ? 1 : -1;
    return [a[0] + u * s - v * t * out, a[1] + v * s + u * t * out];
  };
  const near = (q, metres) => blocks.some((o) => Math.hypot(o.x - q[0], o.z - q[1]) * unit < metres && o.up > 0 === metres < 2.3);
  const put = (s, t, up) => {
    const luck = (salt) => pick(s, t + up, salt),
      q = at(s + 0.9 * (luck(1) - 0.5), t + 0.7 * (luck(2) - 0.5)),
      dry = inside([slope], q);
    if ((dry || (!up && wet(...q))) && !near(q, up ? 2.2 : 2.4))
      blocks.push({ x: q[0], z: q[1], size: BLOCK * (0.94 + 0.12 * luck(3)), turn: luck(4) * 7, lie: luck(5), up: dry || up ? up : -0.9 });
    return dry;
  };
  for (let k = 0; k * APART < long; k++) {
    let sunk = 0;
    for (let row = 0; sunk < SUNK && row < 14; row++) if (!put((k + (row % 2) / 2) * APART, 1.7 + row * ROW, 0)) sunk++;
    put((k + 0.25) * APART, 1.5, 1.5);
    if (k % 2) put((k + 0.6) * APART, 1.7 + ROW, 1.3);
  }
  return blocks;
}

/** Paints the breakwaters in a rectangle, over the banks of the water. */
export function paintBreakwaters(ctx, list, [x, z, w, d], { unit, detailed }) {
  const trace = (p, close) => {
    ctx.beginPath();
    p.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    if (close) ctx.closePath();
  };
  ctx.setLineDash([]);
  ctx.lineCap = "butt";
  for (const { slope, deck, joints, box: b } of list) {
    if (b[0] > x + w || b[1] < x || b[2] > z + d || b[3] < z) continue;
    // The rubble goes on into the water, so that no beach shows at its foot.
    for (const [p, tone, rim] of [[slope, detailed ? tones.gap : tones.rock, RIM], [deck, tones.quay, 1.2]]) {
      trace(p, true);
      ctx.fillStyle = ctx.strokeStyle = tone;
      ctx.lineWidth = rim / unit;
      ctx.stroke();
      ctx.fill();
    }
    if (!detailed) continue;
    ctx.beginPath();
    for (const [a, c] of joints) {
      ctx.moveTo(...a);
      ctx.lineTo(...c);
    }
    ctx.strokeStyle = tones.joint;
    ctx.lineWidth = 0.3 / unit;
    ctx.stroke();
  }
}

/** How far x, z is from the line between two points. */
function gap([ax, az], [bx, bz], x, z) {
  const [u, v] = [bx - ax, bz - az],
    t = Math.max(0, Math.min(1, ((x - ax) * u + (z - az) * v) / (u * u + v * v || 1)));
  return Math.hypot(ax + u * t - x, az + v * t - z);
}

/** A rough boulder with flat faces that rests at `y`. */
function addBoulder(batch, [x, y, z], reach, turn, tone) {
  const ring = (n, h, wide, salt) => Array.from({ length: n }, (_, i) => {
      const a = turn + salt + (i * 2 * Math.PI) / n,
        r = reach * wide * (0.8 + 0.4 * pick(x + i, z, salt));
      return [x + r * Math.cos(a), y + reach * (h + 0.25 * (pick(x, z + i, salt) - 0.5)), z + r * Math.sin(a)];
    }),
    [low, high] = [ring(6, -0.45, 0.9, 1), ring(6, 0.35, 0.72, 1.4)],
    top = [x + reach * 0.2 * (pick(x, z, 7) - 0.5), y + reach * 0.72, z];
  const face = (a, b, c) => {
    const [u, v] = [b, c].map((q) => q.map((n, k) => n - a[k])),
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      l = Math.hypot(...n) || 1,
      k = [a, b, c].map((q) => batch.push(...q, ...n.map((m) => m / l), tone, 0, 0, -1))[0];
    batch.index.push(k, k + 1, k + 2);
  };
  low.forEach((a, i) => {
    const j = (i + 1) % 6;
    face(a, high[i], low[j]);
    face(low[j], high[i], high[j]);
    face(high[i], top, high[j]);
  });
}

/** The blocks of concrete on their slopes in a rectangle, each four legs from one middle, or boulders. */
export function addTetrapods(batch, list, [x, z, w, d], { ground, unit }) {
  // They keep their shape instead of growing upwards like all else on the map.
  const metre = 1 / unit;
  for (const { blocks, wall = [] } of list)
    for (const { x: a, z: c, size, turn, lie, up } of blocks) {
      if (a < x || a >= x + w || c < z || c >= z + d) continue;
      if (european) {
        // None is so large that it lies through the wall.
        const room = wall.slice(1).reduce((least, q, i) => Math.min(least, gap(wall[i], q, a, c)), Infinity) - 0.4 * metre,
          reach = Math.min(size * (0.4 + 0.24 * lie) * metre, room / 1.1);
        if (reach < 0.5 * metre) continue;
        addBoulder(batch, [a, ground(a, c) + (size * 0.18 + up * 0.7) * metre, c], reach, turn, concrete[Math.floor(pick(a, c, 3) * concrete.length)]);
        continue;
      }
      const tone = concrete[Math.floor(pick(a, c, 3) * concrete.length)],
        middle = [a, ground(a, c) + (size * 0.25 + up) * metre, c],
        // Half of them stand on three legs, the others were tipped over.
        tilt = lie < 0.5 ? 0.6 * lie : 0.7 + 1.2 * lie,
        [ct, st, cy, sy] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn)],
        reach = size * 0.52 * metre;
      for (const [i, k, j] of LEGS) {
        const [e, h] = [i * ct + k * st, k * ct - i * st];
        if (h < -0.8) continue; // out of sight
        addBar(batch, middle, [a + (e * cy - j * sy) * reach, middle[1] + h * reach, c + (e * sy + j * cy) * reach], size * 0.36 * metre, tone, { slim: 0.7, caps: "end", sides: 6 });
      }
    }
}

/** The wall with its coping between the way and the slope, in a rectangle. */
export function addSeaWalls(batch, list, [x, z, w, d], { ground, unit, vertical }) {
  for (const { wall } of list)
    for (let i = 1; i < wall.length; i++) {
      const [a, b] = [wall[i - 1], wall[i]],
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (m[0] < x || m[0] >= x + w || m[1] < z || m[1] >= z + d) continue;
      for (const [half, low, high, tone] of [[0.35, -0.5, 1.15, concrete[2]], [0.5, 1.15, 1.35, deck]])
        addWall(batch, a, b, half / unit, (q, top) => ground(...q) + (top ? high : low) * vertical, tone);
    }
}

/** An upright slab from `a` to `b`, `half` as wide to each side; `at(q, top)` is the height of its edges. */
function addWall(batch, a, b, half, at, tone) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    [nx, nz] = [(-(b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half],
    ring = [[a, -1], [b, -1], [b, 1], [a, 1]].map(([q, s]) => ({ q, x: q[0] + nx * s, z: q[1] + nz * s })),
    face = (list, n) => {
      const k = list.map((v) => batch.push(...v, ...n, tone, 0, 0, -1))[0];
      batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
  ring.forEach((p, i) => {
    const r = ring[(i + 1) % 4],
      d = Math.hypot(r.x - p.x, r.z - p.z);
    face([[p.x, at(p.q, true), p.z], [r.x, at(r.q, true), r.z], [r.x, at(r.q, false), r.z], [p.x, at(p.q, false), p.z]], [(r.z - p.z) / d, 0, (p.x - r.x) / d]);
  });
  face(ring.toReversed().map(({ q, x, z }) => [x, at(q, true), z]), [0, 1, 0]);
}

/** A boat of `long` metres that lies along u, v, with a mast or as a fishing boat. */
function boat(batch, x, y, z, [u, v], long, sails, { unit, vertical }) {
  const tone = hulls[Math.floor(pick(x, z, 21) * hulls.length)],
    wide = long * 0.32,
    at = (s, t) => [x + (u * s * long - v * t * wide) / unit, z + (v * s * long + u * t * wide) / unit],
    hull = [[-0.5, -0.4], [0.12, -0.5], [0.36, -0.3], [0.5, 0], [0.36, 0.3], [0.12, 0.5], [-0.5, 0.4]],
    up = (m) => y + m * vertical;
  batch.add(hull.map(([s, t]) => at(s, t)), up(-0.2), up(1.1), 1.3, tone, sails ? timber : hulls[0], -1);
  const box = (s0, s1, t, y0, y1, wall) => batch.add([at(s0, -t), at(s1, -t), at(s1, t), at(s0, t)], up(y0), up(y1), y1 - y0, wall, cabin, -1);
  if (sails) {
    box(-0.12, 0.2, 0.24, 1.1, 1.7, cabin);
    const [mx, mz] = at(0.08, 0),
      high = long * 1.25;
    addBar(batch, [mx, up(1), mz], [mx, up(high), mz], 0.16 / unit, mast);
    // The sail lies furled on its boom.
    const [bx, bz] = at(-0.36, 0);
    addBar(batch, [mx, up(2.5), mz], [bx, up(2.4), bz], 0.34 / unit, sail);
  } else {
    box(-0.3, 0.02, 0.3, 1.1, 3, cabin);
    const [mx, mz] = at(0.16, 0);
    addBar(batch, [mx, up(1), mz], [mx, up(4.6), mz], 0.14 / unit, mast);
  }
}

/** The hut in which anglers sit over the water of a reservoir, on a raft at the end `q` of a pier that comes along u, v. */
function addHut(batch, q, y, [u, v], { unit, vertical }) {
  const at = (s, t) => [q[0] + (u * s - v * t) / unit, q[1] + (v * s + u * t) / unit],
    up = (m) => y + m * vertical,
    [long, wide] = HUT.raft.map((m) => m / 2),
    [l, w] = HUT.room.map((m) => m / 2),
    roof = hut.roofs[Math.floor(pick(...q, 31) * hut.roofs.length)],
    box = (s0, s1, t0, t1, low, high, side, top = side, kind = -1) => batch.add([at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)], up(low), up(high), high - low, side, top, kind);
  box(-long, long, -wide, wide, -0.3, 0.62, concrete[2], timber);
  const floor = 0.62,
    eaves = floor + HUT.high,
    ridge = eaves + HUT.ridge;
  box(-l, l, -w, w, floor, eaves, hut.wall);
  // Windows look out on the water on three sides, and the door back to the shore.
  for (const t of [-w - 0.06, w]) box(-0.7, 0.7, t, t + 0.06, floor + 0.8, floor + 1.7, hut.pane, hut.wall, LIT);
  box(l, l + 0.06, -0.8, 0.8, floor + 0.8, floor + 1.7, hut.pane, hut.wall, LIT);
  box(-l - 0.06, -l, -0.45, 0.45, floor, floor + 1.85, roof);
  // The roof, with its ridge along the pier.
  const face = (points, n) => {
    const k = points.map(([s, t, m]) => { const [x, z] = at(s, t); return batch.push(x, up(m), z, ...n, points.length === 3 ? hut.wall : roof, 0, 0, -1); })[0];
    for (let i = 2; i < points.length; i++) batch.index.push(k, k + i - 1, k + i);
  };
  const [e, o] = [l + HUT.eaves, w + HUT.eaves],
    low = eaves - (HUT.ridge * HUT.eaves) / w,
    slope = Math.hypot(HUT.ridge, w);
  for (const side of [-1, 1]) {
    const n = [(-v * side * HUT.ridge) / slope, w / slope, (u * side * HUT.ridge) / slope],
      plane = [[-e, side * o, low], [e, side * o, low], [e, 0, ridge], [-e, 0, ridge]];
    face(side > 0 ? plane : plane.reverse(), n);
    const gable = [[side * l, -w, eaves], [side * l, w, eaves], [side * l, 0, ridge]];
    face(side > 0 ? gable.reverse() : gable, [u * side, 0, v * side]);
  }
}

/** The floating `piers` of outdoors.js, with boats beside those that branch off. */
export function addPiers(batch, piers, { ground, unit, vertical }, own) {
  for (const pier of piers) {
    const { p, wide } = pier;
    if (!wide) {
      if (!own(...p[0])) continue; // it may reach into the next part of the map
      const y = Math.max(...p.map(([x, z]) => ground(x, z)));
      batch.add(p, y - vertical, y + 1.1 * vertical, 2.1, concrete[0], deck, -1);
      continue;
    }
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!l || !own((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
      const [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        half = wide / 2 / unit,
        y = ground(...a);
      batch.add([[-1, a], [-1, b], [1, b], [1, a]].map(([s, q]) => [q[0] - v * half * s, q[1] + u * half * s]),
        y - 0.3 * vertical, y + 0.6 * vertical, 0.9, concrete[2], deck, -1);
      const metres = l * unit;
      if (pier.pond) {
        if (pier.hut && !european && i === p.length - 1 && metres >= HUT.least && !isJetty(pier, unit)) addHut(batch, b, y, [u, v], { unit, vertical });
        continue;
      }
      if (metres > 26 || isJetty(pier, unit)) continue;
      // A finger: a boat on each side, most of the time.
      for (const side of [-1, 1]) {
        if (pick(a[0], a[1], 12 + side) < 0.22) continue;
        const long = Math.min(11, Math.max(6, metres * (0.75 + 0.2 * pick(b[0], b[1], side)))),
          off = (wide / 2 + long * 0.18 + 0.6) / unit,
          share = 0.5 + 0.1 * pick(a[0], b[1], 5),
          // None lies with its stern in the quay behind a short pier.
          m = european ? Math.max(share, (long / 2 + 0.4) / metres) : share;
        (european ? addSloop : boat)(batch, a[0] + u * l * m - v * side * off, y, a[1] + v * l * m + u * side * off, [u, v], long, pick(a[1], b[0], side) < 0.7, { unit, vertical });
      }
    }
  }
}
