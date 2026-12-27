import { C, groundOf, markGround } from "./neighborhood.js";
import { pitchesOf } from "./pitch-plan.js";

// Sports grounds painted into the ground of region.js, with the surface and lines of the close-up
// models. Those stand only where the ground is nearly level, which most running tracks are not on.
// Without the paint, the largest grounds of a town would be plain lawns.

const UNIT = 150; // metres
const MOWN = 7; // metres of turf that one pass of the mower leaves lighter
const CLAY = "#a8674a",
  CUT = "#cfe39a"; // over the turf, see MOWN
const FAINT = 0.09; // pixels, thinner lines would only cost time

/** No surface may be bluer than red, as the ground shader takes such pixels for water. */
function toneOf(color, turf) {
  if (color === C.grass) return turf;
  return color.b - color.r > -0.02 ? CLAY : `#${color.getHexString()}`;
}

/** The pen of neighborhood.js, with colours on a canvas in map units. What stands up is left out. */
export function flatPen(ctx, { x, z, c, s }, scale, turf) {
  const at = (u, v) => [x + (u * c - v * s) / UNIT, z + (u * s + v * c) / UNIT];
  function trace(points, closed) {
    ctx.beginPath();
    points.forEach(([u, v], i) => (i ? ctx.lineTo(...at(u, v)) : ctx.moveTo(...at(u, v))));
    if (closed) ctx.closePath();
  }
  const none = () => {};
  return {
    at,
    flat(points, h, color) {
      trace(points, true);
      const mown = color === C.mown;
      ctx.globalAlpha = mown ? 0.13 : 1;
      ctx.fillStyle = mown ? CUT : toneOf(color, turf);
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    line(points, width, h, color, closed = false) {
      if ((width / UNIT) * scale < FAINT) return;
      trace(points, closed);
      ctx.lineWidth = width / UNIT;
      ctx.strokeStyle = toneOf(color, turf);
      ctx.stroke();
    },
    box: none,
    prism: none,
    slope: none,
    bar: none,
    roof: none,
    move(u, v, turn = 0) {
      const [px, pz] = at(u, v),
        p = Math.cos(turn),
        q = Math.sin(turn);
      return flatPen(ctx, { x: px, z: pz, c: c * p - s * q, s: s * p + c * q }, scale, turf);
    },
  };
}

/** Turf in the stripes of its last cut, across the long side. */
function mow(ctx, { x, z, c, s, a, b }) {
  const step = MOWN / UNIT;
  ctx.save();
  ctx.transform(c, s, -s, c, x, z);
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = CUT;
  for (let at = -a; at < a; at += 2 * step) ctx.fillRect(at, -b, step, 2 * b);
  ctx.restore();
}

/** Paint the pitches that meet `rect` on `turf`; `scale` is in pixels per unit. */
export function paintPitches(ctx, map, [x, z, w, d], scale, turf) {
  for (const pitch of pitchesOf(map).values()) {
    const { area: { rings: [ring], box }, whole, fit, sport, holds } = pitch;
    if (pitch.skip || box[0] > x + w || box[1] < x || box[2] > z + d || box[3] < z) continue;
    ctx.save();
    ctx.beginPath();
    // What a track is mapped around belongs to it as well.
    ring.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
    ctx.closePath();
    const { tone, paved } = groundOf(pitch);
    ctx.fillStyle = paved ? toneOf(tone, turf) : turf;
    ctx.fill();
    ctx.clip();
    ctx.lineJoin = "miter";
    ctx.lineCap = "butt";
    const size = ({ a, b }) => [2 * a * UNIT, 2 * b * UNIT];
    const [L, W] = size(whole),
      [l, wide] = size(fit ?? whole);
    const pen = (plot) => flatPen(ctx, plot, scale, turf),
      pens = { q: pen(whole), p: pen(fit ?? whole), L, W, l, w: wide };
    const drawn = (fit || sport === "track")
      && markGround(pitch, pens, false, holds.length > 0);
    if (!drawn && !paved) mow(ctx, whole);
    ctx.restore();
  }
}
