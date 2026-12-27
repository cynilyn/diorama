// The lots of ordinary buildings on the regional map: paved aprons, plazas, yards, lawns
// and car parks, painted into the terrain textures of region.js. They follow the mapped
// footprints, so that neighbours merge into one block. The plan is made once from the
// whole map, hence the overview and every close-up agree. Lengths are in metres unless
// noted. The ground shader takes tones for water whose blue exceeds red by 0.1 in linear light.

import {
  boxOf, createIndex, gap, infill, inside, planBlocks, putPaving, signedArea,
} from "./block-paving.js";
import { createKeepOff, createParkingEvidence, isHome } from "./car-park-rules.js";
import { createParkedNearby } from "./mapped-parks.js";
import { LOT_REACH, createStreetReach } from "./street-reach.js";
import { blockGround, CEMENT, lotLand, paintGardens, planGardens } from "./block-ground.js";
import { homePlots } from "./home-plots.js";
import { paintParcels, planParcels } from "./parcels.js";

/** Must stay below the margin of the building boxes in region.js, 30 m. */
export const REACH = 24;
const STEEP = 0.12;
const CLEAR = 0.5; // metres between a car park and any wall
const SERVED = 40; // from a building to a mapped car park that is taken for its own

export const lotTones = {
  garden: "#668e4a",
  court: "#cbc4b8",
  plaza: "#d5cdc0",
  yard: "#b6b1a6",
  paving: "#cbc3b7",
  pad: "#838a8c",
  walk: "#dcd4c6",
  apron: "#aea89f",
  bay: "#e8e6de",
};
// Upwards. Whole layers are painted at a time, so that no lot covers its neighbour's walk.
const order = [
  "block", "garden", "court", "yard", "paving", "plaza", "pad", "walk", "apron",
  "front", "drive", "entry", // see block-paving.js
];

/** Green, water and sports grounds keep their own surface. */
const kept = new Set([
  "wood", "park", "grass", "golf", "cemetery", "farmland", "playground", "pitch", "sand", "water",
]);

function hash([x, z], salt) {
  let n = Math.imul(Math.round(x * 200) + salt, 374761393) + Math.imul(Math.round(z * 200), 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The layers of a lot as [layer, reach, tone], and how likely it has a car park if it may. */
function style({ type, h }, area) {
  if (isHome({ type, h }))
    return {
      layers: [
        ["court", 15, lotTones.court], // on which yard-beds.js lays its lawns
        ["walk", 5, lotTones.walk],
        ["apron", 2, lotTones.apron],
      ],
      parking: 0.6, from: 6,
    };
  if (type === 3)
    return { layers: [["yard", 13, lotTones.yard], ["apron", 2, lotTones.apron]], parking: 0.5, from: 3 };
  if (type === 2 || area > 900)
    return {
      layers: [["plaza", 12, lotTones.plaza], ["walk", 5, lotTones.walk], ["apron", 2, lotTones.apron]],
      parking: 0.45, from: 6,
    };
  return { layers: [["paving", 8, lotTones.paving], ["apron", 1.5, lotTones.apron]], parking: 0 };
}

/** In a block of cement, all is of that up to the walls. */
const cementStyle = { layers: [["paving", 6, CEMENT]], parking: 0, from: 0 };
/** A lone building without a street: worn grass at its foot, no paving and no car park. */
const remoteStyle = { layers: [["garden", 4, lotTones.garden]], parking: 0, from: 0 };

/** A car park along one of the two longest walls that has room for it, in map units. */
function parkingPad(p, { from, room, unit, blocked, pick }) {
  const most = Math.min(16, room - from);
  if (most < 11) return null;
  const turn = Math.sign(signedArea(p));
  const walls = p
    .map((a, i) => {
      const b = p[(i + 1) % p.length];
      return { a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) };
    })
    .sort((a, b) => b.l - a.l)
    .slice(0, 2)
    .filter(({ l }) => l * unit >= 20);
  if (pick < 0.5) walls.reverse();
  for (const { a, b, l } of walls) {
    const ux = (b[0] - a[0]) / l,
      uz = (b[1] - a[1]) / l;
    const half = Math.min(l * 0.42 * unit, 28);
    const cx = (a[0] + b[0]) / 2,
      cz = (a[1] + b[1]) / 2;
    /** `s` metres along the wall from its middle, `o` metres away from it. */
    const at = (s, o) => [
      cx + (ux * s + uz * turn * o) / unit,
      cz + (uz * s - ux * turn * o) / unit,
    ];
    // All along the wall if there is room, else beside one of its ends, else with one row only.
    for (const depth of most > 11 ? [most, 11] : [most])
      for (const [share, aside] of half >= 14 ? [[1, 0], [0.6, 0.4], [0.6, -0.4]] : [[1, 0]]) {
        const [s0, s1] = [half * (aside - share), half * (aside + share)];
        // With the bed in front. Its own building counts too, as a wing may reach into it.
        const plot = [at(s0, from - 1.6), at(s1, from - 1.6), at(s1, from + depth), at(s0, from + depth)];
        if (blocked(plot, { wall: CLEAR })) continue;
        const bays = [];
        for (const [near, far] of depth >= 16 ? [[from, from + 5], [from + depth - 5, from + depth]] : [[from, from + 5]])
          for (let s = s0 + 1; s <= s1 - 1; s += 5) bays.push([at(s, near), at(s, far)]);
        return {
          outline: [at(s0, from), at(s1, from), at(s1, from + depth), at(s0, from + depth)],
          bed: [at(s0, from - 0.8), at(s1, from - 0.8)],
          bays,
        };
      }
  }
  return null;
}

/**
 * Plan the lots of a whole map. `ground(x, z)` is its height in map units, `sites` are
 * boxes of modelled landmarks, which bring their own ground. Leaves the map as it is.
 */
export function planLots(map, { unit, ground = () => 0, sites = [] }) {
  const { areas, roads, streams, buildings, parks } = map,
    homes = homePlots(map, unit),
    blocks = blockGround(map, unit);
  const margin = REACH / unit;
  const borders = createIndex(),
    lands = createIndex(),
    footprints = createIndex();
  for (const { p } of buildings) {
    const box = boxOf(p);
    footprints.add(box, { p, box });
  }
  const keep = [
    ...areas.filter((a) => kept.has(a.kind)),
    ...sites.map(([a, b, c, d]) => ({ kind: "site", rings: [[[a, c], [b, c], [b, d], [a, d]]] })),
  ];
  for (const area of keep) {
    lands.add(boxOf(area.rings[0]), area);
    for (const ring of area.rings)
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        borders.add(boxOf([a, b]), { a, b, kind: area.kind });
      });
  }
  const towns = createIndex();
  for (const area of areas) if (lotLand[area.kind]) towns.add(boxOf(area.rings[0]), area);
  const blocked = createKeepOff({ roads, streams, buildings, parks }, unit),
    mayPark = createParkingEvidence(buildings, unit),
    parked = createParkedNearby(parks ?? [], unit);

  const served = createStreetReach(roads, unit, LOT_REACH);
  const lots = [],
    level = [];// those that get ways to the street
  for (const b of buildings) {
    const { p } = b,
      spot = boxOf([p[0]]);
    const commercial = [...towns.near(spot)].some((a) => a.kind === "commercial" && inside(a.rings, p[0]));
    if ([...lands.near(spot)].some((a) => inside(a.rings, p[0]))) continue;
    if (map.estates?.some(({ homes: own }) => own.includes(b))) continue; // see estate-grounds.js
    let room = REACH;
    for (const s of borders.near(boxOf(p, margin)))
      for (let i = 0; i < p.length && room > 0; i++)
        room = Math.min(room, gap(p[i], p[(i + 1) % p.length], s.a, s.b) * unit);
    const [x0, x1, z0, z1] = boxOf(p),
      x = (x0 + x1) / 2,
      z = (z0 + z1) / 2;
    const slope = Math.hypot(
      ground(x + margin, z) - ground(x - margin, z),
      ground(x, z + margin) - ground(x, z - margin),
    ) / (2 * margin);
    if (slope > STEEP) room = Math.min(room, 3); // no terraces that the terrain lacks
    room = Math.floor(room); // few widths, few strokes
    if (room < 1) continue;
    const area = Math.abs(signedArea(p)) * unit * unit;
    const box = boxOf(p, margin);
    let close = -1; // not counting itself
    for (const { box: o } of footprints.near(box))
      if (o[0] < box[1] && o[1] > box[0] && o[2] < box[3] && o[3] > box[2]) close++;
    // Estates and dense or commercial blocks have lanes of their own that maps leave out.
    const own = blocks.at(x, z),
      remote = !own && b.type !== 1 && close < 3 && !served(p);
    // Around a yard of cement all is cement: flagstones would show as splinters beside it.
    const old = own ? own === CEMENT : !remote && homes.has(b),
      { layers: all, parking, from } = remote ? remoteStyle : old ? cementStyle : style(b, area),
      layers = own ? all.filter(([layer]) => layer === "apron") : all; // a block is one surface already
    const lot = {
      p,
      box,
      layers: [
        ...layers.map(([layer, reach, tone]) => ({ layer, reach: Math.min(reach, room), tone })),
        ...(own ? [] : infill(b, area, { commercial, dense: close >= 3, room, old })),
      ],
      // Before a terminal is the yard of its coaches, see known-terminal.js, and around a market are its stalls.
      pad: !["terminal", "market"].includes(b.known?.kind) && hash(p[0], 2) < parking && mayPark(b) && !parked(p, SERVED)
        ? parkingPad(p, { from, room, unit, blocked, pick: hash(p[0], 3) })
        : null,
    };
    lots.push(lot);
    if (slope <= STEEP && !remote) level.push({ b, lot, commercial, old, yard: homes.has(b) && (old || homes.walledIn(b)) });
  }
  planBlocks(level, { unit, roads, streams, footprints, borders, yards: map.oldYards });
  return lots;
}

const plans = new WeakMap(),
  gardens = new WeakMap();
const parcels = new WeakMap();
const BATCH = 400; // outlines in one path, as very long paths are slow to stroke

/** The lots that paintLots() planned for a map, or undefined before its first paint. */
export const plannedLots = (map) => plans.get(map);
/** The same for the parcels of parcels.js and the gardens of block-ground.js. */
export const plannedParcels = (map) => parcels.get(map) ?? [];
export const plannedGardens = (map) => gardens.get(map) ?? [];

/**
 * Paint the lots that meet `rect` on a context scaled to map units. Belongs on top of
 * land, below contact shade, water and roads. The overview leaves out what is finer
 * than its pixels. Without `tones` the parcels are left out, for yard-cover.js.
 */
export function paintLots(ctx, map, { rect: [x, z, w, d], unit, detailed, ground = () => 0, sites = [], tones = true }) {
  let lots = plans.get(map);
  if (!lots) {
    plans.set(map, (lots = planLots(map, { unit, ground, sites })));
    gardens.set(map, planGardens(map, { unit, ground, sites, lots }));
    parcels.set(map, planParcels(map, { unit, sites, gardens: gardens.get(map) }));
  }
  if (tones) paintParcels(ctx, parcels.get(map), [x, z, w, d], { unit, detailed });
  const groups = new Map();
  function put(layer, tone, width, points, mode) {
    const key = `${String(order.indexOf(layer)).padStart(2, "0")} ${tone} ${width}`;
    if (!groups.has(key)) groups.set(key, { tone, width, mode, paths: [] });
    groups.get(key).paths.push(points);
  }
  const bays = [];
  for (const { p, box, layers, pad, paving } of lots) {
    if (box[0] >= x + w || box[1] <= x || box[2] >= z + d || box[3] <= z) continue;
    for (const { layer, reach, tone } of layers)
      if (detailed || reach >= 4) put(layer, tone, reach * 2, p, "ring");
    if (paving) putPaving(put, paving, detailed);
    if (!pad) continue;
    put("pad", lotTones.pad, 0, pad.outline, "fill");
    if (!detailed) continue;
    bays.push(...pad.bays);
  }
  function draw({ tone, width, mode, paths }) {
    ctx.strokeStyle = ctx.fillStyle = tone;
    ctx.lineWidth = width / unit;
    for (let n = 0; n < paths.length; n += BATCH) {
      ctx.beginPath();
      for (const p of paths.slice(n, n + BATCH)) {
        p.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
        if (mode !== "line") ctx.closePath();
      }
      // Pads may overlap, whichever way they run. Filled one by one they never cancel.
      // Those of block-paving.js all run the same way and share a path.
      if (mode.startsWith("fill")) ctx.fill("nonzero");
      else ctx.stroke();
    }
  }
  ctx.save();
  ctx.lineCap = "butt";
  ctx.lineJoin = detailed ? "round" : "bevel";
  for (const key of [...groups.keys()].sort()) {
    const group = groups.get(key);
    if (group.mode === "fill") for (const p of group.paths) draw({ ...group, paths: [p] });
    else draw(group);
  }
  if (bays.length) {
    ctx.globalAlpha = 0.55;
    draw({ tone: lotTones.bay, width: 0.5, mode: "line", paths: bays });
  }
  ctx.restore();
  paintGardens(ctx, gardens.get(map), [x, z, w, d], { unit });
}
