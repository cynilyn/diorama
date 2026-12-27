// Railway tracks and small bridges on the painted ground of the regional map. From far away a
// track is a line on its bed. The crisp crop of near views, see focus-ground.js, has the pixels
// for sleepers and for both rails. Lengths are in metres unless noted, and all tones are greys
// or dark browns, which the ground shader of region.js leaves without flagstones.

export const BED = 9, // of the ground that belongs to one track
  GAUGE = 1.435,
  CONTACT = 5.3; // of the wire that the trains touch, above the rails
const BALLAST = 5.4,
  SLEEPER = 2.6,
  RAIL = 0.17;
const YARD = 0.4; // of an industrial area that its tracks cover, from which it is a railway's
/** Along the track. Real ones lie at 0.6, which would be a grey band on any screen. */
export const SLEEPERS = { long: 0.45, gap: 0.75 };
/** Pixels per metre from which both rails, and then single sleepers, can be told apart. */
export const FINE = { rails: 1.5, sleepers: 2.2 };
export const tones = {
  far: "#93918d",
  bed: "#8b8986",
  ballast: "#9a9895",
  band: "#7d7871",
  sleeper: "#655c50",
  rail: "#4f5452",
  shine: "#b9bbb6",
};

const GRIT = { side: 128, pixels: 6 }; // of one tile of crushed stone, and those of a metre
let grit = null;
/** Crushed stone: light and dark specks that leave the tone below as it is on average. */
function gritTile(context) {
  const ctx = context(GRIT.side, GRIT.side),
    image = ctx.createImageData(GRIT.side, GRIT.side);
  for (let i = 0; i < GRIT.side ** 2; i++) {
    let n = Math.imul(i + 1, 374761393);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n = (n ^ (n >>> 16)) >>> 0;
    image.data.set(n & 1 ? [214, 212, 208] : [66, 64, 61], i * 4);
    image.data[i * 4 + 3] = (n >>> 24) * 0.22;
  }
  ctx.putImageData(image, 0, 0);
  return ctx.canvas;
}

/** The stretches of a line that may show in `rect`, each with its distance from the start. */
export function stretches(p, [x, z, w, d], margin) {
  const found = [];
  let run = null,
    along = 0;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = p[i - 1],
      [u, v] = p[i];
    if (
      Math.max(a, u) > x - margin && Math.min(a, u) < x + w + margin &&
      Math.max(b, v) > z - margin && Math.min(b, v) < z + d + margin
    ) {
      if (!run) found.push((run = { along, p: [p[i - 1]] }));
      run.p.push(p[i]);
    } else run = null;
    along += Math.hypot(u - a, v - b);
  }
  return found;
}
/** A line beside `p`, `off` to its left. Corners are mitred, but never drawn out far. */
export function beside(p, off) {
  const normal = (i) => {
    const dx = p[i + 1][0] - p[i][0],
      dz = p[i + 1][1] - p[i][1],
      l = Math.hypot(dx, dz) || 1;
    return [dz / l, -dx / l];
  };
  return p.map(([x, z], i) => {
    const [a, b] = normal(Math.max(0, i - 1)),
      [u, v] = normal(Math.min(p.length - 2, i)),
      k = off / Math.max(0.5, 1 + a * u + b * v);
    return [x + (a + u) * k, z + (b + v) * k];
  });
}

const inside = (rings, [x, z]) => {
  let odd = false;
  for (const p of rings)
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > z !== p[j][1] > z &&
        x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
  return odd;
};
/**
 * The land of railways, which the map only knows as industrial. Beds of tracks cover all of it
 * and more, as they overlap in yards, while a siding takes a few hundredths of a factory.
 */
export function railLand(areas, roads, unit) {
  const tracks = roads.filter(({ kind }) => kind === "rail");
  return new Set(areas.filter(({ kind, rings, box: [x0, x1, z0, z1] }) => {
    if (kind !== "industrial") return false;
    const size = rings.reduce((sum, p, n) => {
      const area = p.reduce((s, [a, b], i) => {
        const [c, d] = p[(i + 1) % p.length];
        return s + (a * d - b * c) / 2;
      }, 0);
      return sum + Math.abs(area) * (n ? -1 : 1);
    }, 0);
    let length = 0;
    for (const { p } of tracks)
      for (const run of stretches(p, [x0, z0, x1 - x0, z1 - z0], 0))
        run.p.slice(1).forEach(([u, v], i) => {
          const [a, b] = run.p[i],
            l = Math.hypot(u - a, v - b),
            steps = Math.ceil((l * unit) / BED);
          for (let k = 0; k < steps; k++) {
            const t = (k + 0.5) / steps;
            if (inside(rings, [a + (u - a) * t, b + (v - b) * t])) length += l / steps;
          }
        });
    return (length * BED) / unit > YARD * size;
  }));
}
/** Crushed stone as a fill for map units, or null where only the tone matters. */
function gravel(ctx, { unit, scale, context }) {
  if (scale / unit < FINE.rails) return null;
  const fill = ctx.createPattern((grit ??= gritTile(context)), "repeat");
  fill.setTransform(new DOMMatrix().scale(1 / GRIT.pixels / unit));
  return fill;
}
/** The ground of yards, below the beds of their tracks. */
export function paintRailLand(ctx, areas, options) {
  if (!areas.length) return;
  ctx.beginPath();
  for (const { rings } of areas)
    for (const p of rings) {
      p.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      ctx.closePath();
    }
  for (const fill of [tones.bed, gravel(ctx, options)]) {
    if (!fill) continue;
    ctx.fillStyle = fill;
    ctx.fill("evenodd");
  }
}

/**
 * Draw all `tracks` at once, so that the bed of one never hides the next. The transform of
 * `ctx` maps map units, and `scale` is in pixels per unit. `context(w, h)` makes a new canvas.
 */
export function paintTracks(ctx, tracks, options) {
  if (!tracks.length) return;
  const { rect, unit, scale } = options;
  const fine = scale / unit; // pixels per metre
  const lines = tracks.flatMap(({ p }) => stretches(p, rect, BED / unit));
  const stroke = (list, color, metres, pixels = 0) => {
    ctx.beginPath();
    for (const p of list) p.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.lineWidth = Math.max(metres / unit, pixels / scale);
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const all = lines.map(({ p }) => p);
  ctx.save();
  if (fine < FINE.rails) {
    stroke(all, tones.far, BED, 2);
    stroke(all, "#5d6664", 0.9, 0.8);
    ctx.restore();
    return;
  }
  stroke(all, tones.bed, BED);
  stroke(all, tones.ballast, BALLAST);
  stroke(all, gravel(ctx, options), BALLAST);
  ctx.lineCap = "butt";
  if (fine < FINE.sleepers) stroke(all, tones.band, SLEEPER);
  else {
    ctx.setLineDash([SLEEPERS.long / unit, SLEEPERS.gap / unit]);
    for (const { p, along } of lines) {
      // Sleepers stay where they are, whatever part of the track a crop shows.
      ctx.lineDashOffset = along;
      stroke([p], tones.sleeper, SLEEPER);
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
  const rails = all.flatMap((p) => [-1, 1].map((side) => beside(p, (side * GAUGE) / 2 / unit)));
  stroke(rails, tones.rail, RAIL * 2, 1);
  if (fine >= 2 * FINE.sleepers) stroke(rails, tones.shine, RAIL * 0.7);
  ctx.restore();
}
