// High voltage lines: pylons of steel lattice, and the wires between them. The map tells the places,
// the voltage and the number of circuits, and the heights are what is usual for these in Korea. Lines in the ground of substations hang from low portals.

import * as T from "three";
import { addBar } from "./bars.js";

// Metres for lines of 154 kV and of more: height, width of the feet, reach of the arms, the length
// of the insulators, and how much higher a pylon with four circuits is.
const SIZES = [
  { from: 0, high: 38, foot: 6.4, arm: 4.6, chain: 1.6, more: 14 },
  { from: 300, high: 56, foot: 9.5, arm: 7.6, chain: 3.2, more: 18 },
];
const WAIST = 0.6, // share of the height at which the legs meet
  NECK = 1.7, // metres across above it
  ARMS = [0.68, 0.8, 0.92], // shares of the height
  PORTAL = 13, // metres
  STRAIGHT = 6, // metres that a line may bend where no pylon is told of
  SAG = 0.00011, // metres for each square metre of the span, 10 m of 300
  TIGHT = 0.012, // share of the span that a wire sags at least
  CLEAR = 9, // metres above the ground that a long span is drawn tighter for
  PIECES = 10; // of a wire between two pylons
const steel = new T.Color("#bcc5c4"),
  dark = new T.Color("#a4afae");

/** Lines take no light, so they need a colour of their own after dark. */
export const WIRE = { day: "#c3cccb", night: "#3f4d5c" };

const sizeOf = (kv) => SIZES.findLast(({ from }) => kv >= from);
const key = ([x, z]) => `${x.toFixed(3)} ${z.toFixed(3)}`;

/**
 * The `pylons` of the lines `wires` of outdoors.js as { x, z, u, v, kv, circuits, high, portal }, the
 * way u, v being along the line, and the `spans` between them as pairs of these.
 */
export function planWires(wires, unit) {
  const at = new Map(),
    spans = [];
  for (const { p, kv, circuits, posts } of wires) {
    // Points without a pylon are only kept where the line bends or ends.
    const stands = p.map((q, i) => ({ q, post: posts[i] })).filter(({ q, post }, i, all) => {
      if (post !== "-" || !i || i === all.length - 1) return true;
      const [a, b] = [p[i - 1], p[i + 1]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return (Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / l) * unit > STRAIGHT;
    });
    const own = stands.map(({ q, post }, i) => {
      const portal = post === "p" || (post === "-" && (i === 0 || i === stands.length - 1)),
        size = sizeOf(kv),
        high = portal ? PORTAL : size.high + (circuits > 2 ? size.more : 0);
      let pylon = at.get(key(q));
      if (!pylon) at.set(key(q), pylon = { x: q[0], z: q[1], ways: [], kv, circuits, high, portal });
      // Where lines meet, the largest tells what stands there.
      if (high > pylon.high) Object.assign(pylon, { kv, circuits, high, portal });
      return pylon;
    });
    own.forEach((b, i) => {
      if (!i) return;
      const a = own[i - 1],
        l = Math.hypot(b.x - a.x, b.z - a.z);
      if (!l) return;
      const way = [(b.x - a.x) / l, (b.z - a.z) / l];
      a.ways.push(way);
      b.ways.push(way);
      spans.push({ a, b, circuits: circuits || 1 });
    });
  }
  const pylons = [...at.values()].filter(({ ways }) => ways.length);
  for (const o of pylons) {
    // Halfway between the ways of all wires, whichever way each of them is told.
    const [first] = o.ways,
      sum = o.ways.reduce(([a, b], [u, v]) => {
        const s = u * first[0] + v * first[1] < 0 ? -1 : 1;
        return [a + s * u, b + s * v];
      }, [0, 0]),
      l = Math.hypot(...sum);
    [o.u, o.v] = l > 1e-6 ? sum.map((n) => n / l) : first;
    delete o.ways;
  }
  return { pylons, spans };
}

/** Where the wires hang on a pylon: [metres to its right, metres high], the first on its left side. */
function hooks({ kv, circuits, high, portal }) {
  if (portal) return [[-4, high], [0, high], [4, high], [-4, high], [0, high], [4, high]];
  const { arm, chain } = sizeOf(kv);
  const levels = circuits > 2 ? [0.5, 0.59, 0.68, 0.77, 0.86, 0.95] : ARMS;
  return [-1, 1].flatMap((side) => levels.map((share, i) => [side * arm * (i % 3 === 1 ? 1.12 : 1), share * high - chain]));
}

/** The body of a pylon with its arms, and the bracing if `detailed`, or a portal. */
export function addPylon(batch, pylon, { ground, unit, vertical }, detailed = false) {
  const { x, z, u, v, high, kv, circuits, portal } = pylon,
    { foot, arm, chain } = sizeOf(kv),
    y = ground(x, z),
    /** Metres along the line, to its right and up. */
    at = (s, t, h) => [x + (u * s - v * t) / unit, y + h * vertical, z + (v * s + u * t) / unit],
    bar = (a, b, metres, tone = steel) => addBar(batch, a, b, metres / unit, tone);
  if (portal) {
    if (detailed) return;
    for (const t of [-6.5, 6.5]) bar(at(0, t, -1), at(0, t, high + 1), 0.7);
    bar(at(0, -6.5, high), at(0, 6.5, high), 0.6);
    return;
  }
  const waist = high * (circuits > 2 ? 0.44 : WAIST),
    half = (h) => (h < waist ? foot + ((NECK - foot) * h) / waist : NECK) / 2,
    corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const leg = ([s, t], h) => at(s * half(h), t * half(h), h);
  if (detailed) {
    const steps = [0, 0.3, 0.55, 0.78, 1].map((n) => n * waist);
    for (let h = waist; h < high - 4; h += 4) steps.push(Math.min(high - 1, h + 4));
    corners.forEach((c, i) => {
      const next = corners[(i + 1) % 4];
      for (let k = 1; k < steps.length; k++) {
        bar(leg(c, steps[k - 1]), leg(next, steps[k]), 0.24, dark);
        if (steps[k] <= waist) bar(leg(next, steps[k - 1]), leg(c, steps[k]), 0.24, dark);
      }
    });
  } else {
    for (const c of corners) {
      bar([leg(c, 0)[0], Math.min(leg(c, 0)[1], ground(leg(c, 0)[0], leg(c, 0)[2])) - 0.005, leg(c, 0)[2]], leg(c, waist), 0.55);
      bar(leg(c, waist), at(0, 0, high), 0.45);
    }
  }
  for (const [t, h] of hooks(pylon)) {
    const tip = at(0, t, h + chain),
      side = Math.sign(t) * (NECK / 2);
    if (detailed) bar(tip, at(0, t, h), 0.3, dark);
    else {
      for (const s of [-NECK / 2, NECK / 2]) bar(at(s, side, h + chain), tip, 0.32);
      bar(at(0, side * 0.6, h + chain + arm * 0.3), tip, 0.28);
    }
  }
}

/** The part from 0 to 1 of the way from `a` to `b` that lies within the bounds, or null. */
function within([x0, x1, z0, z1], a, b) {
  let [from, to] = [0, 1];
  for (const [p, d, low, high] of [[a.x, b.x - a.x, x0, x1], [a.z, b.z - a.z, z0, z1]]) {
    if (Math.abs(d) < 1e-9) {
      if (p < low || p > high) return null;
      continue;
    }
    const [s, t] = [(low - p) / d, (high - p) / d];
    [from, to] = [Math.max(from, Math.min(s, t)), Math.min(to, Math.max(s, t))];
  }
  return to - from > 1e-6 ? [from, to] : null;
}

/** The wires of all `spans` within `bounds` as lines, with a sag as of their own weight, or null. */
export function wireLines(spans, { ground, unit, vertical, bounds }) {
  const position = [];
  for (const { a, b, circuits } of spans) {
    const part = within(bounds, a, b);
    if (!part) continue;
    const l = Math.hypot(b.x - a.x, b.z - a.z) * unit,
      [from, to] = [hooks(a), hooks(b)],
      // Both pylons may look along the line or against it.
      way = [(b.x - a.x) * unit / l, (b.z - a.z) * unit / l],
      facing = ({ u, v }) => (u * way[0] + v * way[1] < 0 ? -1 : 1);
    const place = (o, [t, h]) => [
      o.x - (o.v * t * facing(o)) / unit, ground(o.x, o.z) + h * vertical, o.z + (o.u * t * facing(o)) / unit];
    // Over a wide valley or a hill in between, where the lowest wire would touch the ground.
    const [ya, yb] = [a, b].map((o) => ground(o.x, o.z) + Math.min(...hooks(o).map(([, h]) => h)) * vertical);
    let sag = SAG * l * l;
    for (let k = 1; k < PIECES; k++) {
      const t = k / PIECES,
        room = (ya + (yb - ya) * t - ground(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) / vertical - CLEAR;
      sag = Math.min(sag, Math.max(room / (4 * t * (1 - t)), TIGHT * l));
    }
    const pairs = [];
    const n = Math.min(from.length, to.length, circuits === 1 ? 3 : 12);
    // The sides stay the same, also between pylons of three and of six levels.
    for (let i = 0; i < n; i++) {
      const pickOf = (list) => list[n === list.length ? i : (i < n / 2 ? 0 : list.length / 2) + (i % (n / 2))] ?? list[i];
      pairs.push([place(a, pickOf(from)), place(b, pickOf(to)), sag]);
    }
    if (!a.portal && !b.portal) pairs.push([place(a, [0, a.high]), place(b, [0, b.high]), sag * 0.8]);
    for (const [p, q, deep] of pairs) {
      const point = (t) => [
        p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 4 * t * (1 - t) * deep * vertical, p[2] + (q[2] - p[2]) * t];
      for (let i = 0; i < PIECES; i++)
        for (const k of [i, i + 1]) position.push(...point(part[0] + ((part[1] - part[0]) * k) / PIECES));
    }
  }
  if (!position.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  const lines = new T.LineSegments(g, new T.LineBasicMaterial({ color: WIRE.day, transparent: true, opacity: 0.5 }));
  lines.name = "wires";
  return lines;
}
/** How strongly the wires show in a view that is `width` units wide: from afar nobody sees them. */
export const wireShade = (width) => 0.6 * Math.max(0, Math.min(1, (26 - width) / 20));
