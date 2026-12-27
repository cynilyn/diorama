// Fields, meadows and open ground on the regional map, baked into the terrain textures
// of region.js. All patterns are anchored to the origin of the map, so close-ups join
// and lie exactly on the overview. No colour here may be bluer than red: the ground
// shader takes such pixels for water.

import { inside } from "./block-paving.js";
import { LOOKS, USES } from "./european-fields.js";
import { european } from "./theme.js";

export const UNIT = 150; // metres
export const FIELD = 240; // metres, one tile of farmland
export const GRAIN = 160; // pixels, one tile of grain
export const BERM = 1.6; // metres between two plots
const TRACK = 4; // metres, the farm track along the head of the plots
// Pixels per unit. The ground has some 1500 of them close up and 400 to 1500 in the overview, see
// close-grounds.js. A tile has to be a whole number of pixels wide in all of them, or the overview drifts away.
export const density = {
  near: 1280, far: 320, wood: 240, woodFar: 45, meadow: 800, meadowFar: 400, tuft: 117, patch: 30,
};
const PATCH_ANGLE = 0.6; // keeps the repeats of the two grain layers apart
const TURN = Math.PI / 36; // so that both halves of a field that was cut agree
const SEAM = 0.02; // units, edges this level may be cuts

export const fieldTones = {
  bank: "#a9ac68",
  shade: "#54693a",
  track: "#cdbf93",
  rut: "#a8966b",
  weed: "#7e9148",
  straw: "#c3bd7c",
  light: "#c4c386", // where the sun meets a bank
  concrete: "#b8b2a2",
  ditch: "#7d8c70",
  furrow: "#7d6547",
  film: "#4d4a44", // over the ridges, against weeds
  ear: "#a5bd62", // the tips of the rice
  gleam: "#c9d3c4", // of the sky on the water
  rice: ["#759842", "#81a04a", "#6a8e3b", "#7b9b46"],
  young: "#8aaca4", // the water between plants that were set a week ago
  sprout: "#7fa351",
  soil: "#a88c62",
};
export const grainTones = { light: [176, 186, 104], dark: [54, 88, 42] };

// How strongly the grain shows. The ground of a block has none: it is paved.
export const grainOf = {
  open: 1,
  grass: 1,
  cemetery: 0.9,
  military: 0.9,
  park: 1,
  golf: 0.8,
  sand: 0.5,
};
const GROVE = 0.75; // the same patches, over the canopy of woods
/** How strongly the weeds of open country show. Lawns that are mown have none. */
export const weedsOf = { open: 1, military: 0.8, cemetery: 0.5, grass: 0.45 };
const WEED_ANGLE = 0.37;
/** Where a mapped field gives way, should their outlines overlap. */
export const town = new Set([
  "residential", "industrial", "commercial", "school", "hospital", "playground", "pitch",
]);

/**
 * The plots of one tile in metres: two rows of long paddies, some 30 m wide as after
 * Korean land consolidation. In early summer the rice stands close, and the plots that were
 * planted last still show their water. Only the few `dry` fields have ridges, which `across`
 * turns. A lower dike parts some paddies at the share `dike` of their length.
 * Those of a European town tell their `use`, see european-fields.js, the strength of their `rows`, and may have a tone
 * `far` away.
 */
export function fieldPlots() {
  const widths = [
    [30, 27, 33, 30, 24, 36, 30, 30],
    [36, 30, 24, 30, 33, 27, 36, 24],
  ];
  const starts = [TRACK, 124, FIELD];
  return widths.flatMap((row, j) => {
    let x = 0;
    return row.map((w, i) => {
      const n = (i * 5 + j * 3) % 11,
        dry = n === 3 || n === 9,
        young = n === 1 || n === 6;
      const plot = {
        x: x + BERM / 2,
        z: starts[j] + BERM / 2,
        w: w - BERM,
        d: starts[j + 1] - starts[j] - BERM,
        crop: dry ? "dry" : young ? "young" : "rice",
        tone: dry ? fieldTones.soil : young ? fieldTones.young : fieldTones.rice[(i * 3 + j + (i >> 2)) % 4],
        across: n === 9,
        dike: dry || (i + j) % 3 === 2 ? 0 : 0.35 + 0.1 * ((i * 2 + j) % 4),
      };
      if (european) {
        const use = USES[j][i],
          { tones, rows, far } = LOOKS[use];
        Object.assign(plot, { use, crop: use, dike: 0, tone: tones[i % tones.length], far, rows });
      }
      x += w;
      return plot;
    });
  });
}

/** The tone of the rows on European plots. */
const ROWS = { stubble: "#a88f47", green: "#5c8038", ploughed: "#7d6547" };
/** What stands on the ridges of the dry plots, in turn: how far apart the ridges are, how wide each is, and the tone and the size of its plants. */
const ROW = FIELD / 512; // metres between two rows of rice: four pixels, so that they melt into one even tone from afar
const ridges = [
  { every: 3 * ROW, wide: 0.9, plant: 0.62, dash: [0.02, 0.86], leaf: "#6f9a44", light: "#a9c46c" }, // cabbages
  { every: 3 * ROW, wide: 0.85, film: true, plant: 0.4, dash: [0.02, 0.62], leaf: "#5c8a3c", light: "#86ad55" }, // peppers in black film
  { every: 2 * ROW, wide: 0.6, plant: 0.45, dash: [0.5, 0.22], leaf: "#5f8a3f", light: "#8bab58" }, // beans and potatoes
];
/** One plot of a European town. From a `distant` place the vines are not drawn that stand on it, so that it has their tone. */
function drawPlot(plot, { rect, lines, dab, rand, distant }) {
  const { x, z, w, d, use, tone, far = tone, rows } = plot;
  rect(distant ? far : tone, 1, x, z, w, d);
  // Drills or furrows, and the two wheels of a cart every some metres.
  if (rows) {
    lines(plot, { every: 2 * ROW, wide: 0.36, from: 0.3, tone: ROWS[use], alpha: rows });
    if (use !== "ploughed") for (const from of [4, 5.4]) lines(plot, { every: 11.25, wide: 0.3, from, tone: fieldTones.rut, alpha: 0.45 });
  }
  // The soil is not the same everywhere, and grass grows in tufts.
  for (let i = 0; i < 26; i++) {
    const r = 1 + 2.4 * rand();
    dab(x + r + (w - 2 * r) * rand(), z + r + (d - 2 * r) * rand(), r, i % 2 ? fieldTones.straw : fieldTones.weed, 0.07);
  }
  if (use === "meadow") for (let i = 0; i < 260; i++) dab(x + 0.3 + (w - 0.6) * rand(), z + 0.3 + (d - 0.6) * rand(), 0.14 + 0.2 * rand(), i % 3 ? fieldTones.weed : fieldTones.straw, 0.4);
  // Long grass at the edges.
  rect(fieldTones.shade, 0.35, x, z, 0.4, d);
  rect(fieldTones.shade, 0.35, x, z, w, 0.4);
}
/**
 * The plots with all that grows on them: rice in rows, the water between plants that were just set, ridges
 * of vegetables, banks with grass on them, the ruts of the track, and beside it the ditch that brings the water.
 */
function drawField(ctx, pixels, distant = false) {
  const k = pixels / FIELD,
    rand = sequence(2203),
    dab = dabber(ctx, pixels, FIELD),
    rect = (tone, alpha, ...r) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = tone;
      ctx.fillRect(...r);
    };
  ctx.setTransform(k, 0, 0, k, 0, 0);
  rect(fieldTones.bank, 1, 0, 0, FIELD, FIELD);
  /** Lines along a plot, `every` so many metres, or across it. */
  const lines = ({ x, z, w, d, across }, { every, wide, dash = [], tone, alpha = 1, from = every / 2, wander = 0 }) => {
    ctx.beginPath();
    for (let at = from; at < (across ? d : w) - every * 0.3; at += every) {
      const o = wander * (rand() - 0.5), start = 0.35 + rand() * (dash[1] ?? 0);
      if (across) (ctx.moveTo(x + start, z + at + o), ctx.lineTo(x + w - 0.35, z + at + o));
      else (ctx.moveTo(x + at + o, z + start), ctx.lineTo(x + at + o, z + d - 0.35));
    }
    ctx.setLineDash(dash);
    ctx.lineCap = dash.length ? "round" : "butt";
    ctx.lineWidth = wide;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = tone;
    ctx.stroke();
    ctx.setLineDash([]);
  };
  // Grass on the banks, thicker here and there.
  for (const { x, z, w, d } of fieldPlots())
    for (let i = 0; i < 150; i++) {
      const s = rand() * (w + d), r = 0.12 + 0.26 * rand();
      dab(s < w ? x + s : x - BERM / 2 + (rand() - 0.5), s < w ? z - BERM / 2 + (rand() - 0.5) : z + s - w, r, rand() < 0.6 ? fieldTones.weed : fieldTones.straw, 0.5);
    }
  // The track with its ruts, and grass between and beside them.
  rect(fieldTones.track, 1, 0, 0.3, FIELD, TRACK - 0.9);
  for (const z of [0.9, 2.3]) rect(fieldTones.rut, 0.55, 0, z, FIELD, 0.42);
  for (let i = 0; i < 520; i++) dab(rand() * FIELD, [0.3, 1.8, 3.1][i % 3] + (rand() - 0.5) * 0.3, 0.1 + 0.16 * rand(), fieldTones.weed, 0.6);
  rect(fieldTones.concrete, 1, 0, TRACK - 0.45, FIELD, 1);
  rect(fieldTones.ditch, 1, 0, TRACK - 0.2, FIELD, 0.5);
  let dry = 0;
  for (const plot of fieldPlots()) {
    if (plot.use) {
      drawPlot(plot, { rect, lines, dab, rand, distant });
      continue;
    }
    const { x, z, w, d, crop, tone, dike } = plot;
    rect(tone, 1, x, z, w, d);
    if (crop === "dry") {
      const { every, wide, film, plant, dash, leaf, light } = ridges[dry++ % ridges.length];
      lines(plot, { every, wide: every - wide, from: 0, tone: fieldTones.furrow, alpha: 0.7 });
      if (film) lines(plot, { every, wide, tone: fieldTones.film, alpha: 0.9 });
      lines(plot, { every, wide: plant, dash, tone: leaf });
      lines(plot, { every, wide: plant * 0.42, dash, tone: light, alpha: 0.75 });
    } else if (crop === "young") {
      for (let i = 0; i < 22; i++) dab(x + w * (0.2 + 0.6 * rand()), z + d * (0.06 + 0.88 * rand()), 2 + 3 * rand(), fieldTones.gleam, 0.045);
      lines(plot, { every: 2 * ROW, wide: 0.24, dash: [0.02, 0.5], tone: fieldTones.sprout, wander: 0.08 });
    } else {
      lines(plot, { every: ROW, wide: 0.17, from: 0, tone: fieldTones.shade, alpha: 0.27 });
      lines(plot, { every: ROW, wide: 0.24, dash: [0.12, 0.46], tone: fieldTones.ear, alpha: 0.3 });
      // Stands a little higher or thinner in patches, as the soil has it.
      for (let i = 0; i < 26; i++) {
        const r = 1 + 2.4 * rand();
        dab(x + r + (w - 2 * r) * rand(), z + r + (d - 2 * r) * rand(), r, i % 2 ? fieldTones.ear : fieldTones.shade, 0.07);
      }
    }
    ctx.setTransform(k, 0, 0, k, 0, 0);
    if (dike) {
      rect(fieldTones.bank, 1, x, z + d * dike, w, 0.8);
      rect(fieldTones.shade, 0.5, x, z + d * dike + 0.8, w, 0.35);
      for (let i = 0; i < 40; i++) dab(x + rand() * w, z + d * dike + 0.1 + 0.6 * rand(), 0.12 + 0.16 * rand(), fieldTones.weed, 0.55);
    }
    // The bank stands above the plot and shades its western and northern edge. Water stands at its foot.
    rect(fieldTones.shade, 0.6, x, z, 0.4, d);
    rect(fieldTones.shade, 0.6, x, z, w, 0.4);
    rect(fieldTones.light, 0.55, x - 0.28, z, 0.28, d);
    // A sluice from the ditch.
    if (z < TRACK + BERM && crop !== "dry") {
      rect(fieldTones.concrete, 1, x + w * 0.5, TRACK + 0.1, 0.7, 1.5);
      rect(fieldTones.ditch, 1, x + w * 0.5 + 0.2, TRACK + 0.1, 0.3, 1.5);
    }
  }
  ctx.globalAlpha = 1;
}

/** Smooth noise from -1 to 1 that repeats after `cells`. */
function lattice(x, y, cells) {
  const value = (i, j) => {
    let n = Math.imul((i % cells) + 1, 374761393) + Math.imul((j % cells) + 1, 668265263);
    n = Math.imul(n ^ (n >>> 13) ^ cells, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const i = Math.floor(x),
    j = Math.floor(y);
  const ease = (t) => t * t * (3 - 2 * t);
  const u = ease(x - i),
    v = ease(y - j);
  return (
    (value(i, j) * (1 - u) + value(i + 1, j) * u) * (1 - v) +
    (value(i, j + 1) * (1 - u) + value(i + 1, j + 1) * u) * v
  );
}
/** RGBA of the grain: dry straw and denser green, both thin enough to stay subtle. */
export function grainPixels(size = GRAIN) {
  const out = new Uint8ClampedArray(size * size * 4),
    noise = new Float32Array(size * size);
  let mean = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let n = 0;
      for (const [cells, weight] of [[4, 0.4], [9, 0.3], [19, 0.18], [43, 0.12]])
        n += weight * lattice((x / size) * cells, (y / size) * cells, cells);
      noise[y * size + x] = n;
      mean += n / noise.length;
    }
  // Balanced, so that the grain hardly shifts the average tone.
  noise.forEach((value, i) => {
    const n = value - mean;
    out.set(n > 0 ? grainTones.light : grainTones.dark, i * 4);
    out[i * 4 + 3] = Math.min(0.24, Math.abs(n) * 0.58) * 255;
  });
  return out;
}

/** Returns dab(x, z, r, tone, alpha), which draws a dot in metres on a tile that is `side` wide. */
function dabber(ctx, size, side) {
  const k = size / side;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  return (x, z, r, tone, alpha) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = tone;
    ctx.beginPath();
    // Those at a border go on beyond the opposite one.
    for (const u of [x - side, x, x + side])
      for (const v of [z - side, z, z + side]) {
        if (u < -r || v < -r || u > side + r || v > side + r) continue;
        ctx.moveTo(u + r, v);
        ctx.arc(u, v, r, 0, 7);
      }
    ctx.fill();
  };
}

const MEADOW = 210; // metres, one tile of open country
/** Bare soil, tall grass and straw, and the shade of both. All are greener than the paving. */
export const weedTones = {
  soil: "#a5a55f",
  shade: "#4d6630",
  tall: ["#6d8a41", "#75924a", "#637f3b", "#7f9648"],
  light: ["#b4bd70", "#a6b562", "#c2c283"],
  flower: "#eef0cf",
  shrub: "#4f7a35",
  top: "#7d9c48",
};
let meadow;
/**
 * What grows in one tile of land that nobody tends, always the same: patches where the `soil` shows,
 * tall grass in drifts, tussocks, `shrubs` and specks of `flowers`. Places and radii in metres.
 */
export function meadowPlan() {
  if (meadow) return meadow;
  const rand = sequence(4711),
    any = () => rand() * MEADOW,
    pick = (list) => list[Math.floor(rand() * list.length)],
    plan = { soil: [], clumps: [], shrubs: [], flowers: [] };
  /** `n` places in a patch that is `long` and `wide` metres from its middle, and thinner outwards. */
  function patch(n, long, wide, add) {
    const x = any(), z = any(), turn = rand() * 3.14, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i < n; i++) {
      const out = long * (rand() + rand() - 1), off = wide * (rand() + rand() - 1);
      add(x + c * out - s * off, z + s * out + c * off);
    }
  }
  for (let i = 0; i < 16; i++) {
    const long = 4 + 8 * rand();
    patch(18, long, long * 0.4, (x, z) => plan.soil.push([x, z, 0.9 + 2.4 * rand()]));
  }
  for (let i = 0; i < 40; i++) {
    const long = 6 + 12 * rand(), tone = pick(weedTones.tall), light = pick(weedTones.light);
    patch(44, long, long * 0.4, (x, z) => plan.clumps.push([x, z, 0.4 + 1.1 * rand() * rand() + 0.3 * rand(), tone, light]));
    if (i % 5 < 2) patch(1 + Math.floor(rand() * 3), 5, 5, (x, z) => plan.shrubs.push([x, z, 0.7 + 0.8 * rand()]));
  }
  for (let i = 0; i < 380; i++) plan.clumps.push([any(), any(), 0.3 + 0.7 * rand() * rand(), pick(weedTones.tall), pick(weedTones.light)]);
  for (let i = 0; i < 9; i++) patch(40, 11, 7, (x, z) => plan.flowers.push([x, z, 0.16 + 0.1 * rand()]));
  return (meadow = plan);
}
/** The same in every size, each with its shade away from the sun, as in contact-shade.js. */
function drawMeadow(ctx, size) {
  const dab = dabber(ctx, size, MEADOW),
    { soil, clumps, shrubs, flowers } = meadowPlan();
  for (const [x, z, r] of soil) dab(x, z, r, weedTones.soil, 0.2);
  for (const [x, z, r] of clumps) dab(x + r * 0.4, z - r * 0.29, r * 1.1, weedTones.shade, 0.26);
  for (const [x, z, r, tone, light] of clumps) {
    dab(x, z, r, tone, 0.6);
    dab(x - r * 0.3, z + r * 0.22, r * 0.45, light, 0.4);
  }
  for (const [x, z, r] of shrubs) {
    dab(x + r * 0.5, z - r * 0.36, r * 1.15, weedTones.shade, 0.5);
    dab(x, z, r, weedTones.shrub, 0.8);
    dab(x - r * 0.3, z + r * 0.22, r * 0.5, weedTones.top, 0.6);
  }
  for (const [x, z, r] of flowers) dab(x, z, r, weedTones.flower, 0.75);
  ctx.globalAlpha = 1;
}
/**
 * The shrubs of open country in `rect`, where the ground shows them, as [x, z, radius] in units
 * and in an order that favors no side.
 */
export function weedShrubs([x0, z0, w, d], isOpen) {
  const side = MEADOW / UNIT,
    c = Math.cos(WEED_ANGLE), s = Math.sin(WEED_ANGLE),
    corners = [[x0, z0], [x0 + w, z0], [x0, z0 + d], [x0 + w, z0 + d]].map(([x, z]) => [c * x + s * z, c * z - s * x]),
    from = (k) => Math.floor(Math.min(...corners.map((p) => p[k])) / side),
    to = (k) => Math.floor(Math.max(...corners.map((p) => p[k])) / side),
    out = [];
  // Some lie just beyond the tile that they belong to.
  for (const [a, b, r] of meadowPlan().shrubs)
    for (let i = from(0) - 1; i <= to(0) + 1; i++)
      for (let j = from(1) - 1; j <= to(1) + 1; j++) {
        const u = i * side + a / UNIT, v = j * side + b / UNIT,
          x = c * u - s * v, z = s * u + c * v;
        if (x >= x0 && x < x0 + w && z >= z0 && z < z0 + d && isOpen(x, z)) out.push([x, z, r / UNIT]);
      }
  return out;
}

const WOOD = 160; // metres, one tile of the floor of woods
/** Tones of the bushes below the trees, from their shade up to the tops that the sun reaches. */
export const bushTones = {
  shade: "#122a12",
  body: ["#1f441c", "#2a5220", "#335c24", "#1e4726"],
  light: ["#517f30", "#6b973c", "#44712c"],
};
/**
 * Bushes and saplings by the hundred, so that no lawn shows between the crowns. The same ones in
 * every size, as the overview has to match the close-ups. `rand` is a sequence of its own.
 */
function drawBushes(ctx, size, rand) {
  const dab = dabber(ctx, size, WOOD),
    pick = (list) => list[Math.floor(rand() * list.length)];
  for (let i = 0; i < 900; i++) {
    const x = rand() * WOOD, z = rand() * WOOD, r = 1.6 + 3 * rand() * rand() + rand(),
      tone = pick(bushTones.body), light = pick(bushTones.light);
    dab(x + r * 0.36, z - r * 0.26, r * 1.05, bushTones.shade, 0.45); // as in contact-shade.js
    for (let n = 0; n < 6; n++) {
      const a = rand() * 6.28, out = r * 0.6 * rand();
      dab(x + Math.cos(a) * out, z + Math.sin(a) * out, r * (0.4 + 0.25 * rand()), tone, 0.7);
    }
    for (let n = 0; n < 5; n++) {
      const a = rand() * 6.28, out = r * 0.5 * rand();
      dab(x - r * 0.24 + Math.cos(a) * out, z + r * 0.17 + Math.sin(a) * out, r * (0.12 + 0.16 * rand()), light, 0.5);
    }
  }
  ctx.globalAlpha = 1;
}

/** Numbers from 0 to 1, always the same ones after a `seed`. */
function sequence(seed) {
  let n = seed;
  return () => ((n = Math.imul(n ^ (n >>> 15), 2246822519) + 1640531527), ((n ^ (n >>> 13)) >>> 0) / 4294967296);
}
/** Small patterns, drawn once. `context(w, h)` returns that of a new canvas. */
export function landTextures(context, rand) {
  const tile = (size, draw) => {
    const ctx = context(size, size);
    draw(ctx, size);
    return ctx.canvas;
  };
  const field = (k) => Math.round((FIELD / UNIT) * k),
    wood = (k) => Math.round((WOOD / UNIT) * k),
    meadow = (k) => Math.round((MEADOW / UNIT) * k),
    seed = 1 + Math.floor(rand() * 2 ** 31),
    near = tile(field(density.near), (ctx, size) => drawField(ctx, size)),
    distant = european ? tile(field(density.near), (ctx, size) => drawField(ctx, size, true)) : near;
  return {
    near,
    // The same picture, halved twice: each pixel then holds the average of a row.
    far: [2, 4].reduce((image, by) => tile(field(density.near) / by, (ctx, size) => ctx.drawImage(image, 0, 0, size, size)), distant),
    wood: tile(wood(density.wood), (ctx, size) => drawBushes(ctx, size, sequence(seed))),
    woodFar: tile(wood(density.woodFar), (ctx, size) => drawBushes(ctx, size, sequence(seed))),
    meadow: tile(meadow(density.meadow), (ctx, size) => drawMeadow(ctx, size)),
    meadowFar: tile(meadow(density.meadowFar), (ctx, size) => drawMeadow(ctx, size)),
    grain: tile(GRAIN, (ctx, size) => {
      const image = ctx.createImageData(size, size);
      image.data.set(grainPixels(size));
      ctx.putImageData(image, 0, 0);
    }),
  };
}

/**
 * The direction of the plots of a field, from its mapped edges. Plots are rectangular,
 * so edges at right angles count as one direction.
 */
export function fieldAngle([ring]) {
  let c = 0,
    s = 0;
  ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    const dx = u - x,
      dz = v - z;
    if (Math.abs(dx) <= SEAM || Math.abs(dz) <= SEAM) return;
    const l = Math.hypot(dx, dz),
      a = 4 * Math.atan2(dz, dx);
    c += l * Math.cos(a);
    s += l * Math.sin(a);
  });
  return Math.round(Math.atan2(s, c) / 4 / TURN) * TURN;
}

/**
 * How the plots of a field lie: { angle, shift } with the metres that the first of them is moved by. Greenhouses are set
 * into the plots and not across them, so a field with `yards` of them (see greenhouseYards()) takes its way from the
 * largest one: its tunnels run along the plots, a bank passes beside them and the track before their ends.
 */
export function fieldFrame(rings, yards = []) {
  const sizeOf = ({ s, t }) => (s[1] - s[0]) * (t[1] - t[0]),
    yard = yards.filter(({ x, z }) => inside(rings, [x, z])).sort((a, b) => sizeOf(b) - sizeOf(a))[0];
  if (!yard) return { angle: fieldAngle(rings), shift: [0, 0] };
  const { x, z, u, v, s, t } = yard,
    angle = Math.atan2(-u, v), // so that the tunnels run down the tile
    [c, n] = [Math.cos(angle), Math.sin(angle)],
    // Across the tile the yard runs the other way around.
    [a, b] = [(x * c + z * n - t[1]) * UNIT, (z * c - x * n + s[0]) * UNIT];
  return { angle, shift: [a - BERM / 2, b - TRACK - BERM / 2] };
}

/** Whether a place on a field lies in one of the plots that were just planted and stand under water. */
export function wetPlots(rings, yards = []) {
  const { angle, shift } = fieldFrame(rings, yards),
    [c, n] = [Math.cos(angle), Math.sin(angle)],
    young = fieldPlots().filter(({ crop }) => crop === "young"),
    on = (m, moved) => (((m * UNIT - moved) % FIELD) + FIELD) % FIELD;
  return ([x, z]) => {
    const [s, t] = [on(x * c + z * n, shift[0]), on(z * c - x * n, shift[1])];
    return young.some((plot) => s > plot.x && s < plot.x + plot.w && t > plot.z && t < plot.z + plot.d);
  };
}

const meet = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];
/** Whether a field lies within `area`, as the plots of a farming college do on its campus. */
const within = ({ rings: [ring] }, area) => ring.filter((q) => inside(area.rings, q)).length > ring.length * 0.8;

/**
 * Details for one painting in map units. `areas` are all that it shows. `open(rect)`
 * covers the unmapped ground. `area(a, base)` calls `base()`, which has to trace and
 * fill the area, and works its detail into that path. `grain(kind)` does so for a path that
 * somebody else has filled. `yards` are those of the greenhouses.
 */
export function landDetail(ctx, textures, areas, detailed, yards = []) {
  const pattern = (image, k) => {
    const fill = ctx.createPattern(image, "repeat");
    fill.setTransform(new DOMMatrix().scale(1 / k));
    return fill;
  };
  const field = detailed ? "near" : "far",
    wood = detailed ? "wood" : "woodFar",
    meadow = detailed ? "meadow" : "meadowFar";
  const fills = {
    field: pattern(textures[field], density[field]),
    wood: pattern(textures[wood], density[wood]),
    meadow: pattern(textures[meadow], density[meadow]),
    patch: pattern(textures.grain, density.patch),
    tuft: detailed && pattern(textures.grain, density.tuft),
  };
  // The path is fixed already, so turning the context only turns the pattern.
  function lay(fill, angle = 0, alpha = 1, shift = null) {
    ctx.save();
    ctx.rotate(angle);
    if (shift) ctx.translate(shift[0] / UNIT, shift[1] / UNIT);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.fill("evenodd");
    ctx.restore();
  }
  function grain(kind) {
    const alpha = grainOf[kind];
    if (!alpha) return;
    lay(fills.patch, PATCH_ANGLE, alpha);
    if (detailed && kind !== "residential") lay(fills.tuft, 0, alpha);
    if (weedsOf[kind]) lay(fills.meadow, WEED_ANGLE, weedsOf[kind]);
  }
  const built = areas.filter((a) => town.has(a.kind));
  function leaveOut({ rings }, [x0, x1, z0, z1]) {
    ctx.beginPath();
    ctx.rect(x0, z0, x1 - x0, z1 - z0);
    for (const ring of rings) {
      ring.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      ctx.closePath();
    }
    ctx.clip("evenodd");
  }
  return {
    grain,
    open([x, z, w, d]) {
      ctx.beginPath();
      ctx.rect(x, z, w, d);
      grain("open");
    },
    area(a, base) {
      if (a.kind === "farmland") {
        ctx.save();
        for (const b of built) if (meet(a.box, b.box) && !within(a, b)) leaveOut(b, a.box);
        base();
        const { angle, shift } = fieldFrame(a.rings, yards);
        lay(fills.field, angle, 1, shift);
        ctx.restore();
        return;
      }
      if (a.kind === "wood") {
        // The bends of its edge would lie as green specks on the lots beyond a lane.
        ctx.save();
        for (const b of built) if (meet(a.box, b.box) && !within(a, b)) leaveOut(b, a.box);
        base();
        lay(fills.wood);
        lay(fills.patch, PATCH_ANGLE, GROVE); // stands some 200 m across
        ctx.restore();
        return;
      }
      base();
      grain(a.kind);
    },
  };
}
