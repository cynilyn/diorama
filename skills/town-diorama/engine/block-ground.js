// What the ground of a block is made of, and what becomes of the ground that its houses leave. A
// block has one surface: cement where most houses have a yard, or else the pavers or slabs of its
// zone. Whatever lies between the yards is that surface as well, or a garden that is whole: a
// rectangle with an edging, large enough to be meant. Nothing else in a block is green, but for the
// beds of yard-beds.js, the strips behind garden walls and the planters before the shops. Lengths
// are in metres unless noted, points in map units.

import { blockTones, boxOf, closer, createIndex, inside, signedArea } from "./block-paving.js";
import { corners } from "./fuel-stations.js";
import { homePlots } from "./home-plots.js";
import { pavementOf } from "./road-metres.js";
import { BANK } from "./riverbanks.js";
import { european } from "./theme.js";
import { planUrbanBlocks } from "./urban-blocks.js";

/** Built land below the lots, cooler than the open country. */
export const lotLand = {
  residential: european ? "#8b9f5e" : "#ccc4b7", // gardens lie behind the houses of old European towns
  industrial: european ? "#b9ab8b" : "#b4b1aa", // trodden earth and cinders in the one, concrete in the other
  commercial: "#cec6b9",
};
export const CEMENT = blockTones.old;
export const gardenTones = { lawn: "#4f8038", soil: "#86705a", edging: "#c4beb1", crops: ["#5f8436", "#7d9a45", "#4c7338", "#8a9a3e"] };

const VACANT = 1500, // square metres of the largest lot that the plan leaves to a kitchen garden, not to a farm
  LEAST = 24, // square metres of the smallest garden
  NARROW = 3.5, // and its width
  MOST = [20, 13], // along its street and away from it
  DOOR = 0.4, // to both sides of the way to a door, besides APART
  APART = 1.2, // between a garden and all that is around it
  TALL = 13, // metres from which on a house is no home with a garden
  TOWN = { known: 26, shop: 12 }, // metres from a named place and from a shop or an office within which nobody grows vegetables
  EVEN = 0.1; // steepest ground, as a share
/** Metres that a garden keeps off the middle of a way, besides APART. */
const side = ({ kind, w }) => (kind === "path" ? 1 : kind === "rail" ? 8 : w / 2 + (pavementOf({ kind }) || 0.1) + 0.2);

const middleOf = (p) => [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length);
const sizeOf = (p, unit) => Math.abs(signedArea(p)) * unit * unit;

/** Takes the small fields among houses out of `areas` and returns their outlines, for planGardens(). */
export function takeVacant(areas, unit) {
  const homes = areas.filter(({ kind }) => kind === "residential"),
    vacant = areas.filter(({ kind, rings: [p] }) => kind === "farmland" && sizeOf(p, unit) < VACANT && homes.some(({ rings }) => inside(rings, middleOf(p))));
  for (const field of vacant) areas.splice(areas.indexOf(field), 1);
  return vacant.map(({ rings: [p] }) => p);
}

const grounds = new WeakMap();
/** The ground of the blocks of a map: `of(area)` is its tone, `at(x, z)` that of a place, or null outside of all blocks. */
export function blockGround(map, unit) {
  if (grounds.has(map)) return grounds.get(map);
  const zones = createIndex(),
    homes = homePlots(map, unit),
    tones = new Map();
  for (const area of map.areas) if (lotLand[area.kind]) zones.add(boxOf(area.rings[0]), area);
  const zoneAt = (x, z) => [...zones.near([x, x, z, z])].findLast(({ rings }) => inside(rings, [x, z]));
  const count = new Map();
  for (const b of map.buildings) {
    const zone = zoneAt(...middleOf(b.p));
    if (zone?.kind !== "residential") continue;
    const own = count.get(zone) ?? [0, 0];
    own[homes.has(b) ? 0 : 1]++;
    count.set(zone, own);
  }
  for (const area of map.areas) {
    if (!lotLand[area.kind]) continue;
    const [low, tall] = count.get(area) ?? [0, 0];
    tones.set(area, low && low >= tall ? CEMENT : lotLand[area.kind]);
  }
  const ground = { zoneAt, of: (area) => tones.get(area), at: (x, z) => tones.get(zoneAt(x, z)) ?? null };
  grounds.set(map, ground);
  return ground;
}

/** The largest rectangle of true cells in a grid, as [size, i0, j0, i1, j1], no longer than `most` each way. */
function largest(cells, wide, deep, [long, broad]) {
  let best = [0];
  const high = new Int16Array(wide);
  for (let j = 0; j < deep; j++) {
    for (let i = 0; i < wide; i++) high[i] = cells[j * wide + i] ? high[i] + 1 : 0;
    for (let i = 0; i < wide; i++) {
      let low = broad;
      for (let k = i; k < wide && k - i < long && (low = Math.min(low, high[k])); k++) {
        const size = low * (k - i + 1);
        if (size > best[0] && Math.min(low, k - i + 1) >= NARROW) best = [size, i, j - low + 1, k + 1, j + 1];
      }
    }
  }
  return best;
}

/**
 * The gardens of a map as { p, box, kind, seed }: `p` is a rectangle with its longest side first, and
 * `kind` tells "crops" in rows from "flowers". Lots that the plan has left empty come first, then
 * the gaps between the yards in blocks of cement. The rest stays paved, as `lots` lie there.
 */
export function planGardens(map, { unit, ground = () => 0, sites = [], lots = [] }) {
  const { areas, roads, streams = [], buildings, parks = [], fuel = [], vacant = [] } = map,
    blocks = blockGround(map, unit),
    solids = createIndex(),
    gardens = [];
  // Outlines and lines that a garden keeps off, `r` metres on top of APART.
  const add = (p, r = 0, open = false) => {
    const box = boxOf(p, (r + APART) / unit);
    solids.add(box, { p, box, r: (r + APART) / unit, open });
  };
  for (const { kind, rings } of areas) if (!lotLand[kind]) for (const ring of rings) add(ring);
  for (const [a, b, c, d] of sites) add([[a, c], [b, c], [b, d], [a, d]]);
  // Nobody grows cabbages where coaches and ambulances drive.
  for (const { p, known } of buildings) add(p, known ? { terminal: 45, hospital: 40 }[known.kind] ?? 5 : 0.8);
  for (const { ground: own } of parks) for (const p of own) add(p);
  for (const { apron } of fuel) add(corners(apron));
  for (const { ring } of [...(map.estates ?? []), ...(map.oldYards ?? [])]) add(ring);
  for (const { p } of map.footings ?? []) add(p);
  for (const road of roads) for (let i = 1; i < road.p.length; i++) add([road.p[i - 1], road.p[i]], side(road), true);
  for (const { p, w } of streams) for (let i = 1; i < p.length; i++) add([p[i - 1], p[i]], w / 2 + BANK, true);
  for (const { pad, paving } of lots) for (const p of [...(pad ? [pad.outline] : []), ...(paving ? [...paving.fronts.map((o) => o.p), ...paving.drives, ...paving.entries] : [])]) add(p, -0.4);
  // Within reach of a garden wall there is room to pass, but no more than that. A yard without walls all around
  // has none: what its house leaves is a garden as well, but for the way to the door and for a car.
  const plots = homePlots(map, unit);
  for (const plot of buildings.length ? plots.near(boxOf(buildings.flatMap(({ p }) => p), 0.2)) : []) {
    const { b, floor, outline, sides, pieces, gate, terrace, cars } = plot;
    if (terrace || (gate && pieces.length && plots.shut(plot, () => true))) add(floor, -0.4);
    else {
      const o = middleOf(b.p);
      sides.forEach(({ lane }, i) => lane && add([o, middleOf([outline[i], outline[(i + 1) % 4]])], DOOR, true));
      for (const { x, z, ux, uz } of cars) add([[x - (2.4 * ux) / unit, z - (2.4 * uz) / unit], [x + (2.4 * ux) / unit, z + (2.4 * uz) / unit]], 0.9, true);
    }
  }

  const free = (x, z) => {
    const at = [x, z];
    for (const { p, box: b, r, open } of solids.near([x, x, z, z])) {
      if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
      if (!open && inside([p], at)) return false;
      for (let i = open ? 1 : 0; i < p.length; i++) if (closer(at, at, p[(i + p.length - 1) % p.length], p[i], r)) return false;
    }
    return blocks.zoneAt(x, z)?.kind === "residential";
  };
  // Rows of cabbages belong to homes. Beside an office, a shop or the town hall the same ground is a lawn with flowers.
  const busy = createIndex();
  for (const { p, type, h, known } of buildings) if (known || type === 2 || h >= TALL) {
    const reach = (known ? TOWN.known : TOWN.shop) / unit;
    busy.add(boxOf(p, reach), { p, reach });
  }
  const amongHomes = (p) => {
    const [a, b, c, d] = boxOf(p),
      edges = p.map((q, i) => [q, p[(i + 1) % p.length]]);
    return ![...busy.near([a, b, c, d])].some(({ p: own, reach }) => edges.some(([q, r]) => own.some((o, i) => closer(q, r, o, own[(i + 1) % own.length], reach))));
  };
  /** Lays the largest gardens that fit into an outline, one after the other, along its longest side. */
  function fill(ring, more, crops) {
    const [a, b] = ring.map((q, i) => [q, ring[(i + 1) % ring.length]]).reduce((most, o) => (Math.hypot(o[1][0] - o[0][0], o[1][1] - o[0][1]) > Math.hypot(most[1][0] - most[0][0], most[1][1] - most[0][1]) ? o : most)),
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      local = ring.map(([x, z]) => [((x - a[0]) * ux + (z - a[1]) * uz) * unit, ((z - a[1]) * ux - (x - a[0]) * uz) * unit]),
      [s0, s1, t0, t1] = boxOf(local, more),
      at = (s, t) => [a[0] + (ux * s - uz * t) / unit, a[1] + (uz * s + ux * t) / unit],
      [wide, deep] = [Math.floor(s1 - s0), Math.floor(t1 - t0)];
    if (Math.min(wide, deep) < NARROW || wide * deep < LEAST) return;
    const cells = Uint8Array.from({ length: wide * deep }, (_, n) => free(...at(s0 + (n % wide) + 0.5, t0 + Math.floor(n / wide) + 0.5)));
    for (;;) {
      const [size, i0, j0, i1, j1] = largest(cells, wide, deep, MOST);
      if (size < LEAST) return;
      let p = [at(s0 + i0, t0 + j0), at(s0 + i1, t0 + j0), at(s0 + i1, t0 + j1), at(s0 + i0, t0 + j1)];
      if (j1 - j0 > i1 - i0) p = [...p.slice(1), p[0]];
      const heights = p.map((q) => ground(...q));
      if ((Math.max(...heights) - Math.min(...heights)) * unit > EVEN * 1.65 * Math.hypot(i1 - i0, j1 - j0)) return;
      const seed = Math.abs(Math.round(p[0][0] * 7919 + p[0][1] * 104729));
      gardens.push({ p, box: boxOf(p), kind: (crops || seed % 3) && amongHomes(p) ? "crops" : "flowers", seed });
      add(p, 1);
      // And a way around it.
      for (let j = Math.max(0, j0 - 2); j < Math.min(deep, j1 + 2); j++) cells.fill(0, j * wide + Math.max(0, i0 - 2), j * wide + Math.min(wide, i1 + 2));
    }
  }
  for (const ring of vacant) fill(ring, 0, true);
  for (const { p, box: [a, b, c, d] } of planUrbanBlocks(map, { unit, ground, sites }))
    if (blocks.at((a + b) / 2, (c + d) / 2) === CEMENT) fill(p, 2, false);
  return gardens;
}

/** The outline of a garden as the ring of a bed of yard-beds.js, with round corners. Like those it has the lawn on its left. */
export function bedOf({ p: outline }) {
  const p = [...outline].reverse();
  return Float32Array.from(p.flatMap((q, i) => {
    const before = p[(i + 3) % 4], after = p[(i + 1) % 4];
    return [[before, 0.12], [before, 0.03], [after, 0.03], [after, 0.12]].flatMap(([o, k]) => [q[0] + (o[0] - q[0]) * k, q[1] + (o[1] - q[1]) * k]);
  }));
}

const trace = (ctx, p) => {
  p.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
  ctx.closePath();
};
/** Paint the gardens that meet `rect` on a context scaled to map units. */
export function paintGardens(ctx, gardens, [x, z, w, d], { unit }) {
  for (const kind of ["crops", "flowers"]) {
    const list = gardens.filter(({ kind: own, box: b }) => own === kind && b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z);
    if (!list.length) continue;
    ctx.beginPath();
    for (const { p } of list) trace(ctx, p);
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.7 / unit;
    ctx.strokeStyle = gardenTones.edging;
    ctx.stroke();
    ctx.fillStyle = kind === "crops" ? gardenTones.soil : gardenTones.lawn;
    ctx.fill("nonzero");
    if (kind === "flowers") continue;
    for (const garden of list)
      for (const { a, b, tone } of rowsOf(garden, unit)) {
        ctx.beginPath();
        ctx.moveTo(...a);
        ctx.lineTo(...b);
        ctx.lineCap = "butt";
        ctx.lineWidth = 0.6 / unit;
        ctx.strokeStyle = gardenTones.crops[tone];
        ctx.stroke();
      }
  }
}
const ROW = 1.3; // metres from one row to the next
/** The rows of a kitchen garden, along its longest side: { a, b, tone, length }, some with another plant. */
export function rowsOf({ p, seed }, unit) {
  const [o, e, , f] = p,
    long = Math.hypot(e[0] - o[0], e[1] - o[1]) * unit,
    deep = Math.hypot(f[0] - o[0], f[1] - o[1]) * unit,
    count = Math.floor((deep - 0.8) / ROW),
    at = (s, t) => [0, 1].map((k) => o[k] + ((e[k] - o[k]) * s) / long + ((f[k] - o[k]) * t) / deep);
  return Array.from({ length: count }, (_, i) => {
    const t = deep / 2 + (i - (count - 1) / 2) * ROW;
    return { a: at(0.7, t), b: at(long - 0.7, t), tone: (seed + Math.floor((i + (seed % 3)) / 3)) % 4, length: long - 1.4 };
  });
}
