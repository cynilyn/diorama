import { inside } from "./block-paving.js";
import { noise, seedOf } from "./region-facades.js";
import { hongKong } from "./city-style.js";
import { reflectedNeon } from "./hong-kong/night.js";
import { hasLamps, LAMP_STEP } from "./lamp-rhythm.js";
import { isMajor } from "./road-flow.js";
import { european } from "./theme.js";
import { deckLevels } from "./walk-path.js";

// The light that falls on the ground of the regional map after dark, painted once into
// the emissive texture of the terrain. A texel is 6.7 m, so a pool of light is some five
// texels wide. Everything is laid with "lighten": where lights meet, the brighter one
// counts, so that no junction burns out however many roads end there.
//
// The pools approximate the lamps. They follow the ideal rhythm of each road of the map,
// while placeLamps() in street-lamps.js, which serves the close-up chunk by chunk, shifts
// or drops lamps at crossings, stops, buildings and landmarks, moves them off medians and
// widens the gaps of a crowded chunk. Only a free road has exactly one pool per lamp;
// elsewhere a pool may lie some metres off its lamp or have none. A European town is small, and its lanterns are
// seen with their light, so there all of them are placed first and handed over as `posts`.

const METRES = 150; // per unit
const BLOCK = 3; // units that share one tone of lamps
const SHOP_CELL = 0.4; // units; service lanes in or next to a cell with shops are lit

export { LAMP_STEP };

const TRAFFIC = { motorway: 0.3, trunk: 0.34, primary: 0.4, secondary: 0.6 }; // units between two cars
/**
 * Night traffic: a fixed scatter of head and tail lights on the main roads, as lists of three
 * numbers for each. In random order, so that the first part of them thins every road evenly.
 */
export function trafficLights(roads, ground, rand) {
  const position = [],
    color = [];
  for (const road of roads) {
    const { p, kind, sunk } = road,
      gap = TRAFFIC[kind];
    if (!gap) continue;
    const levels = deckLevels(road, ground);
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        dx = p[i][0] - x,
        dz = p[i][1] - z,
        l = Math.hypot(dx, dz);
      for (let d = rand() * gap; d < l; d += gap * (0.4 + rand() * 1.2)) {
        const side = rand() < 0.5 ? -1 : 1,
          o = side * 0.02;
        const u = x + (dx * d - dz * o) / l,
          v = z + (dz * d + dx * o) / l;
        // They ride on the deck of a flyover, and down a ramp below the land.
        const deck = levels ? levels[i - 1] + ((levels[i] - levels[i - 1]) * d) / l : -1;
        position.push(u, sunk ? deck + 0.03 : Math.max(ground(u, v) + 0.075, deck + 0.03), v);
        color.push(...(side < 0 ? [1, 0.23, 0.12] : [1, 0.93, 0.74]));
      }
    }
  }
  for (let i = position.length / 3 - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    for (const list of [position, color])
      for (let k = 0; k < 3; k++) [list[i * 3 + k], list[j * 3 + k]] = [list[j * 3 + k], list[i * 3 + k]];
  }
  return { position, color };
}

/**
 * The lamps of bridges, whose decks are lit by region.js: for every stretch of every road the
 * metres since a lamp at both of its ends, of which there is one at each multiple of
 * LAMP_STEP.desktop. A bridge consists of many roads. For their light to go on from one to the
 * next, there is a lamp wherever one of them ends, also halfway along another. The distances
 * between are stretched to fit, so that lamps really stand 16 to 48 m apart. Where there is no
 * room for a second one, the light does not fade at all.
 */
export function deckLamps(roads) {
  const step = LAMP_STEP.desktop,
    ends = new Set(roads.flatMap(({ p }) => [String(p[0]), String(p.at(-1))]));
  return roads.map(({ p }) => {
    const spans = [];
    for (let from = 0, to; from < p.length - 1; from = to) {
      const reached = [0];
      for (to = from; to === from || (to < p.length - 1 && !ends.has(String(p[to]))); to++)
        reached.push(reached.at(-1) + Math.hypot(p[to + 1][0] - p[to][0], p[to + 1][1] - p[to][1]) * METRES);
      const length = reached.at(-1),
        pace = length && (Math.round(length / step) * step) / length;
      for (let i = 1; i < reached.length; i++) {
        const start = (reached[i - 1] * pace) % step; // small, for the shaders of phones
        spans.push([start, start + (reached[i] - reached[i - 1]) * pace]);
      }
    }
    return spans;
  });
}

/** Brightest colours of the ground, as sRGB. LED streets are warm white, not orange. */
export const glow = {
  streets: [[164, 128, 86], [156, 131, 96], [146, 134, 110]],
  motorway: [150, 116, 76],
  shops: [[152, 115, 73], [146, 119, 83], [138, 121, 96]],
  station: [102, 114, 120],
  works: [118, 118, 110],
};
// Lanterns stand over a pale pavement and not over asphalt. Their light is that of a flame, and weaker, or it would burn
// the paving and white cars out.
if (european) {
  glow.streets = [[158, 119, 58], [154, 119, 64], [150, 119, 70]];
  glow.station = [92, 70, 40];
  glow.shops = [[146, 112, 60], [142, 112, 66], [136, 112, 74]];
}
// Side streets keep the warmer lamps, wide roads have the whiter ones. The classes
// between them have either, by district.
const warmer = glow.streets.slice(0, 2),
  whiter = glow.streets.slice(1);
const lampTones = { minor: warmer, service: warmer, trunk: whiter, primary: whiter };

// Reach and strength of a pool, and the strength of the even light below the pools,
// which keeps the network readable from afar.
const streets = {
  motorway: { base: 0.58, pool: 0.82, step: 48, radius: 24 },
  trunk: { base: 0.46, pool: 1, radius: 21 },
  primary: { base: 0.44, pool: 1, radius: 21 },
  secondary: { base: 0.38, pool: 0.92, radius: 19 },
  tertiary: { base: 0.31, pool: 0.8, radius: 17 },
  minor: { base: 0.2, pool: 0.46, step: 56, radius: 14 },
  service: { base: 0, pool: 0.5, step: 36, radius: 11 },
};
// Low lanterns light less of the street, and that better.
if (european) Object.assign(streets, { tertiary: { base: 0.3, pool: 0.86, radius: 13 }, minor: { base: 0.2, pool: 0.78, radius: 11 } });

const ink = (tone, k = 1) => `rgb(${tone.map((n) => Math.round(n * k)).join(",")})`;
const pick = (list, x, z) =>
  list[Math.floor(noise(Math.floor(x / BLOCK), Math.floor(z / BLOCK)) * list.length)];
const toneOf = ({ kind, p }) =>
  kind === "motorway" ? glow.motorway : pick(lampTones[kind] ?? glow.streets, ...p[0]);

/**
 * Call `visit(x, z, ux, uz, k)` every `step` metres of a line, counted from its start as
 * placeLamps() does, so that the pools lie below the lamps of a road without obstacles.
 */
export function alongRoad(p, step, visit) {
  let length = 0;
  for (let i = 1; i < p.length; i++)
    length += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * METRES;
  if (length < 12) return;
  let at = Math.min(step, length) / 2,
    from = 0,
    k = 0;
  for (let i = 1; i < p.length; i++) {
    const [x, z] = p[i - 1],
      dx = p[i][0] - x,
      dz = p[i][1] - z,
      l = Math.hypot(dx, dz);
    if (!l) continue;
    for (; at < from + l * METRES; at += step) {
      const t = (at - from) / METRES / l;
      visit(x + dx * t, z + dz * t, dx / l, dz / l, k++);
    }
    from += l * METRES;
  }
}

/** Tells whether a point is within a cell of a building with shops. */
function shopStreets(shops) {
  const cells = new Set(),
    key = (i, j) => i * 4096 + j;
  for (const { box } of shops) {
    const i = Math.floor((box[0] + box[1]) / 2 / SHOP_CELL),
      j = Math.floor((box[2] + box[3]) / 2 / SHOP_CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cells.add(key(i + a, j + b));
  }
  return (x, z) => cells.has(key(Math.floor(x / SHOP_CELL), Math.floor(z / SHOP_CELL)));
}

/**
 * Paint the night of `map` on a black canvas whose transform is in map units.
 * Buildings know their `shop` from classify(). `lots` are outlines of forecourts,
 * `stations` points [x, z], `lamps` those below the lamps on poles with the metres that they light, `works` the sites of
 * works-yard.js, `posts` all lamps of the streets as placeLamps() returns them, and `context(w, h)` makes a small canvas for the pools.
 */
export function paintNightStreets(
  ctx, map, { lots = [], stations = [], works = [], lamps = [], posts = null, compact = false, context },
) {
  const sprites = new Map();
  // Black corners change nothing under "lighten", so a pool needs no transparency.
  function sprite(tone) {
    if (sprites.has(tone)) return sprites.get(tone);
    const own = context(32, 32),
      fade = own.createRadialGradient(16, 16, 0, 16, 16, 16);
    for (const [at, k] of [[0, 1], [0.25, 0.9], [0.5, 0.63], [0.75, 0.28], [1, 0]])
      fade.addColorStop(at, ink(tone, k));
    own.fillStyle = fade;
    own.fillRect(0, 0, 32, 32);
    sprites.set(tone, own.canvas);
    return own.canvas;
  }
  function pool(x, z, metres, tone, strength) {
    const r = metres / METRES;
    ctx.globalAlpha = strength;
    ctx.drawImage(sprite(tone), x - r, z - r, 2 * r, 2 * r);
  }
  function stroke(p, metres, style, close) {
    ctx.beginPath();
    for (const [x, z] of p) ctx.lineTo(x, z);
    if (close) ctx.closePath();
    ctx.lineWidth = metres / METRES;
    ctx.strokeStyle = style;
    ctx.stroke();
  }

  ctx.lineJoin = ctx.lineCap = "round";
  ctx.globalCompositeOperation = "lighten";
  ctx.globalAlpha = 1;
  const shops = map.buildings.filter((b) => b.shop),
    shopping = shopStreets(shops),
    onSite = (x, z) =>
      works.some(({ box: b, rings }) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && inside(rings, [x, z])),
    lit = (x, z) => shopping(x, z) || onSite(x, z);

  // Even light first: the carriageway, and a fainter verge that softens its edge.
  for (const road of map.roads) {
    const { kind, p, w } = road,
      base = streets[kind]?.base;
    if (!base) continue;
    const tone = toneOf(road);
    stroke(p, w + 16, ink(tone, base * 0.45));
    stroke(p, w + 3, ink(tone, base));
  }
  // Shop windows light the pavement before them; the building covers the other half.
  const spill = (p, tone, k) => {
    stroke(p, 26, ink(tone, k * 0.42), true);
    stroke(p, 11, ink(tone, k), true);
  };
  // Some fronts are brighter than others.
  for (const { p, box } of shops) {
    const base = glow.shops[Math.floor(noise(box[0], box[2]) * glow.shops.length)];
    spill(p, hongKong ? reflectedNeon(seedOf(p), base) : base, 0.74 + 0.22 * noise(box[2], box[0]));
  }
  for (const p of lots) spill(p, glow.shops[1], 1);

  for (const road of map.roads) {
    const { kind, p, w, bridge } = road,
      street = streets[kind];
    // The deck of a bridge has a light of its own, so the ground below gets no pools.
    if (!street || (bridge && (w >= 6 || isMajor(road)))) continue;
    const lamps = hasLamps(road); // those of street-lamps.js
    if (lamps && posts) continue;
    const step = lamps ? LAMP_STEP[compact ? "compact" : "desktop"] : street.step ?? 48,
      radius = street.radius * (lamps && compact ? 1.25 : 1),
      tone = toneOf(road),
      out = lamps ? (w / 2 - 1.2) / METRES : 0; // below the head of the lamp
    alongRoad(p, step, (x, z, ux, uz, k) => {
      if (kind === "service" && !lit(x, z)) return;
      const side = k % 2 ? -out : out;
      // No two lamps are quite alike.
      const strength = street.pool * (0.84 + 0.16 * noise(x, z));
      const [u, v] = [x - uz * side, z + ux * side];
      pool(u, v, radius, tone, strength);
    });
  }
  for (const { head: [x, z], seg: { road } } of posts ?? []) {
    const { pool: strength, radius } = streets[road.kind];
    pool(x, z, radius * (compact ? 1.25 : 1), toneOf(road), strength * (0.84 + 0.16 * noise(x, z)));
  }
  for (const [x, z, reach = 11] of lamps) pool(x, z, reach, warmer[0], 0.85);
  // A mast over each half of a car park.
  for (const { parks } of works)
    for (const { outline: [a, b, c, d] } of parks)
      for (const t of [0.26, 0.74]) {
        const [x, z] = [0, 1].map((k) => ((a[k] + d[k]) * (1 - t) + (b[k] + c[k]) * t) / 2);
        pool(x, z, 25, glow.works, 0.9);
      }
  // Station plazas and subway entrances have cool white light.
  for (const [x, z] of stations) pool(x, z, 34, glow.station, 1);
  ctx.globalAlpha = 1;
}
