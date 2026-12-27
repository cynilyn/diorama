// Contact shade around the buildings of the regional map, painted into the terrain
// textures of region.js. It leans away from the usual sun, and the walls that face the
// sun return a little warm light. The sun itself moves and casts its own shadows.
// Every layer is one path stroked once, so that neighbours merge instead of adding up.
// Lengths are in metres unless noted.

const NEUTRAL = "#2b2d2c",
  COOL = "#1c2c3c", // skylight only: alleys and the foot of the shaded walls
  WARM = "#ffe2ae";

/** Where the shade leans, on the map: away from the sun of main.js. */
export const lean = [0.81, -0.586];

/**
 * In painting order. Only buildings that shade as far as `reach` join a layer. `shift`
 * moves it along `lean`. It never exceeds the reach, or the ground at a wall would
 * stay bare. The overview has pixels of 4.5 m, where the steps between would not show: it
 * takes the few layers with a `far` alpha, which stands for those left out as well.
 */
export const shadeLayers = [
  // Many faint steps, as few strong ones show as rings on pale paving.
  { reach: 10, shift: 2, alpha: 0.023, far: 0.08, tone: NEUTRAL },
  { reach: 9, shift: 2.5, alpha: 0.023, tone: NEUTRAL },
  { reach: 8, shift: 3, alpha: 0.025, tone: NEUTRAL },
  { reach: 7, shift: 3, alpha: 0.026, tone: NEUTRAL },
  { reach: 6, shift: 3, alpha: 0.028, far: 0.1, tone: NEUTRAL },
  { reach: 5.4, shift: 2.8, alpha: 0.028, tone: NEUTRAL },
  { reach: 4.8, shift: 2.5, alpha: 0.028, tone: NEUTRAL },
  { reach: 4.3, shift: 2.3, alpha: 0.028, tone: NEUTRAL },
  // Below the inner shade, which keeps the foot of the walls grounded.
  { reach: 3, shift: -3, alpha: 0.04, far: 0.15, tone: WARM },
  { reach: 3.8, shift: 2, alpha: 0.038, far: 0.2, tone: COOL },
  { reach: 3.3, shift: 1.9, alpha: 0.04, tone: COOL },
  { reach: 2.8, shift: 1.8, alpha: 0.046, tone: COOL },
  { reach: 2.4, shift: 1.6, alpha: 0.046, tone: COOL },
  { reach: 2, shift: 1.4, alpha: 0.057, tone: COOL },
  { reach: 1.6, shift: 1.2, alpha: 0.057, tone: COOL },
  // The crease at the foot of a wall.
  { reach: 1.3, shift: 1, alpha: 0.14, tone: COOL },
  { reach: 0.7, shift: 0.6, alpha: 0.2, tone: COOL },
];

/** How far a building shades the open ground: tall ones further, slender ones less. */
export function shadeReach({ p, h }, unit) {
  let twice = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) twice += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return Math.min(2 + h * 0.2, 1.5 + Math.sqrt(Math.abs(twice) / 2) * unit * 0.5);
}

const BAND = 400; // buildings in one path, as very long paths are slow to stroke
const REACH = 13; // metres from a wall that any shade gets, with its shift
/**
 * Paint the shade of `buildings` on a context scaled to map units. Belongs on top of
 * land and below water, paving and roads, which cover what reaches them. With the `rect` of
 * the map that fills the canvas, many buildings are painted in bands of whole rows of pixels.
 * Every pixel still gets each layer once, so that no seam shows.
 */
export function paintContactShade(ctx, buildings, { unit, detailed, rect = null }) {
  const bands = rect ? Math.ceil(buildings.length / BAND) : 1;
  if (bands < 2) return paintShade(ctx, buildings, unit, detailed);
  const [x, z, w, d] = rect,
    { height } = ctx.canvas,
    row = (k) => z + (d * Math.round((height * k) / bands)) / height,
    spans = buildings.map(({ p }) => {
      const zs = p.map((q) => q[1]);
      return [Math.min(...zs) - REACH / unit, Math.max(...zs) + REACH / unit];
    });
  for (let k = 0; k < bands; k++) {
    const [from, to] = [row(k), row(k + 1)],
      near = buildings.filter((_, i) => spans[i][0] < to && spans[i][1] > from);
    if (!near.length) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, from, w, to - from);
    ctx.clip();
    paintShade(ctx, near, unit, detailed);
    ctx.restore();
  }
}
function paintShade(ctx, buildings, unit, detailed) {
  const reaches = buildings.map((b) => shadeReach(b, unit));
  ctx.save();
  ctx.lineJoin = detailed ? "round" : "bevel";
  for (const { reach, shift, alpha: close, far, tone } of shadeLayers) {
    const alpha = detailed ? close : far;
    if (!alpha) continue;
    const dx = (lean[0] * shift) / unit,
      dz = (lean[1] * shift) / unit;
    ctx.beginPath();
    buildings.forEach(({ p }, n) => {
      if (reaches[n] < reach) return;
      p.forEach(([x, z], i) => (i ? ctx.lineTo(x + dx, z + dz) : ctx.moveTo(x + dx, z + dz)));
      ctx.closePath();
    });
    ctx.strokeStyle = tone;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = (reach * 2) / unit; // the inner half lies below the building
    ctx.stroke();
  }
  ctx.restore();
}
