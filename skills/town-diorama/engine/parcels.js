// The parcels of the blocks: every building has its own piece of ground, and they meet without a gap, as
// they do in the land register. A block that is one sheet of cement from street to street looks like a table
// on which somebody has put houses. The border between two buildings is a straight line halfway between them.
// What a parcel is paved with follows from its use. Lengths are in metres, points in map units.
import { boxOf, createIndex, inside, signedArea } from "./block-paving.js";
import { blockGround, CEMENT, lotLand } from "./block-ground.js";
import { european } from "./theme.js";

const REACH = 11, // metres that a parcel goes on from its building where nothing else ends it
  LEAST = 30, // square metres of a parcel that is painted
  LOW = 9, // metres from which on a home is let by the floor, see home-plots.js
  SEAM = 0.28; // metres of the line between two of them
/**
 * What they are paved with, by use. In an old quarter without warmth, or the ground shader lays flagstones on
 * them, or with so much that it lays bricks.
 */
export const parcelTones = {
  home: ["#b9bab7", "#a4a7a7", "#aeafad", "#c1c1bd", "#9da1a2", "#ab8576", "#98a499"],
  flats: ["#a88072", "#979c9e", "#b1b2b0", "#b08d7b", "#a2a5a5"],
  shop: ["#bcbdba", "#8f9496", "#aeafad", "#a9897b", "#c4c4c0"],
  works: ["#a4a6a5", "#979a9a"],
  known: ["#c1c1bd", "#b6b7b4"],
  farm: ["#b3a07f", "#a99474", "#bdab8c", "#b4b3b0", "#ae9b7c"], // trodden earth, now and then with old cement
  crops: ["#7f6c57"],
  // Among offices the slabs of the block are the usual ones.
  town: ["#cec6b9", "#c1b9ac", "#d6cfc3", "#b08d7b", "#94999a", "#cbbfae"],
  seam: "#84888a",
};

const hash = ([x, z], salt) => {
  let n = Math.imul(Math.round(x * 200) + salt, 374761393) + Math.imul(Math.round(z * 200), 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** The convex outline around some points. */
function hullOf(points) {
  const list = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    half = (all) => all.reduce((out, q) => {
      while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 0) out.pop();
      return [...out, q];
    }, []).slice(0, -1);
  return list.length < 3 ? list : [...half(list), ...half([...list].reverse())];
}
/** The directions at right angles to the sides of an outline. */
const normalsOf = (p) => p.map((a, i) => {
  const b = p[(i + 1) % p.length],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
});
const reachOf = (p, [u, v]) => {
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    const d = p[i][0] * u + p[i][1] * v;
    if (d < low) low = d;
    if (d > high) high = d;
  }
  return [low, high];
};
/** The direction in which two convex outlines lie furthest apart, as { n, a, b }: the first ends at `a` along it and the other begins at `b`. */
function between(p, q, normals) {
  let best = null;
  for (const n of normals) {
    const [low, high] = reachOf(p, n),
      [from, to] = reachOf(q, n);
    if (!best || from - high > best.b - best.a) best = { n, a: high, b: from };
    // And the other way round, where all that is low is high.
    if (low - to > best.b - best.a) best = { n: [-n[0], -n[1]], a: -low, b: -to };
  }
  return best;
}
/** The part of a convex outline up to `d` along the direction `n`. */
function upTo(p, [u, v], d) {
  const out = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      [s, t] = [a, b].map(([x, z]) => x * u + z * v - d);
    if (s <= 0) out.push(a);
    if (s < 0 !== t < 0 && s !== t) out.push([a[0] + ((b[0] - a[0]) * s) / (s - t), a[1] + ((b[1] - a[1]) * s) / (s - t)]);
  });
  return out;
}

const useOf = ({ known, type, h, farm }) => (known ? "known" : farm ? "farm" : type === 3 ? "works" : type === 2 ? "shop" : type === 1 || h >= LOW ? "flats" : "home");

/**
 * The parcels of a map as { p, box, tone, use }, each a convex outline. `gardens` are those of planGardens(),
 * which have a parcel as well, and `sites` the boxes of places with ground of their own. An old European town has
 * none: gardens lie behind its houses, see `lotLand`.
 */
export function planParcels(map, { unit, gardens = [], sites = [] }) {
  if (european) return [];
  const { areas, roads, streams = [], buildings, estates = [], oldYards = [] } = map,
    blocks = blockGround(map, unit),
    things = createIndex(), // with a parcel each
    lines = createIndex(), // where a parcel ends: { a, b, off }
    far = (2 * REACH) / unit;
  const line = (a, b, off = 0) => lines.add(boxOf([a, b], off), { p: [a, b], off, n: normalsOf([a, b]) }),
    around = (p) => p.forEach((a, i) => line(a, p[(i + 1) % p.length]));
  for (const { p, w, kind } of roads) if (kind !== "path") for (let i = 1; i < p.length; i++) line(p[i - 1], p[i], w / 2 / unit);
  for (const { p, w } of streams) for (let i = 1; i < p.length; i++) line(p[i - 1], p[i], w / 2 / unit);
  for (const { rings } of areas) for (const p of rings) around(p);
  for (const [a, b, c, d] of sites) around([[a, c], [b, c], [b, d], [a, d]]);
  for (const { ring } of [...estates, ...oldYards]) around(ring);
  const kept = [...estates, ...oldYards].map(({ ring }) => ({ ring, box: boxOf(ring) })),
    all = [];
  const add = (p, use, seed) => {
    const hull = hullOf(p),
      box = boxOf(hull),
      middle = [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2],
      zone = blocks.zoneAt(...middle);
    if (hull.length < 3 || !zone || kept.some(({ ring, box: b }) => middle[0] > b[0] && middle[0] < b[1] && middle[1] > b[2] && middle[1] < b[3] && inside([ring], middle))) return;
    const thing = { hull, box, n: normalsOf(hull), use: use !== "crops" && blocks.of(zone) !== CEMENT ? "town" : use, seed };
    all.push(thing);
    things.add(box, thing);
  };
  for (const b of buildings) add(b.p, useOf(b), hash(b.p[0], 41));
  for (const { p, kind } of gardens) add(p, kind === "crops" ? "crops" : "home", hash(p[0], 42));
  const out = [];
  for (const thing of all) {
    const { hull, box, n, use, seed } = thing,
      wide = boxOf(hull, far),
      meets = (b) => b[0] < wide[1] && b[1] > wide[0] && b[2] < wide[3] && b[3] > wide[2],
      [a, b, c, d] = boxOf(hull, REACH / unit);
    let p = [[a, c], [b, c], [b, d], [a, d]];
    // No further than REACH from its walls, whichever way they run.
    for (const o of n) for (const way of [o, [-o[0], -o[1]]]) p = upTo(p, way, reachOf(hull, way)[1] + REACH / unit);
    for (const other of things.near(wide)) {
      if (other === thing || !meets(other.box) || p.length < 3) continue;
      const { n: way, a: from, b: to } = between(hull, other.hull, [...n, ...other.n]);
      p = upTo(p, way, (from + to) / 2);
    }
    for (const other of lines.near(wide)) {
      if (p.length < 3) break;
      const { n: way, a: from, b: to } = between(hull, other.p, [...n, ...other.n]);
      if (to - from > -0.5 / unit) p = upTo(p, way, Math.max(from, to - other.off));
    }
    if (p.length < 3 || Math.abs(signedArea(p)) * unit * unit < LEAST) continue;
    const tones = parcelTones[use];
    out.push({ p, box: boxOf(p), use, tone: tones[Math.floor(seed * tones.length)] });
  }
  return out;
}

const trace = (ctx, p) => {
  p.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
  ctx.closePath();
};
/** Paint the parcels that meet `rect` on a context scaled to map units, or with `bare` only the lines between them, that wide and in that tone. */
export function paintParcels(ctx, parcels, [x, z, w, d], { unit, detailed = true, bare = null }) {
  const list = parcels.filter(({ box: b }) => b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z);
  if (!list.length) return;
  const tones = new Map();
  for (const o of list) tones.set(o.tone, [...(tones.get(o.tone) ?? []), o]);
  ctx.save();
  ctx.lineJoin = "round";
  if (!bare)
    for (const [tone, own] of tones) {
      ctx.beginPath();
      for (const { p } of own) trace(ctx, p);
      ctx.fillStyle = tone;
      ctx.fill("nonzero");
    }
  if (detailed) {
    ctx.beginPath();
    for (const { p } of list) trace(ctx, p);
    ctx.lineWidth = (bare?.wide ?? SEAM) / unit;
    ctx.strokeStyle = bare?.tone ?? parcelTones.seam;
    ctx.stroke();
  }
  ctx.restore();
}
