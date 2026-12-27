// The works of an old European town: halls of brick with tall windows below a flat arch, a roof of slate with a vent along
// its ridge, and over wide halls one like the teeth of a saw, whose upright sides are glass. european-walls.js paints their
// walls. What such works have was learnt from photographs in the public domain; none of them is one of those. Pure.
import { Color } from "three";
import { FINISH } from "./roof-finish.js";

const tone = (hex) => new Color(hex);
const slates = ["#4f565c", "#5a5f63", "#474d54", "#655c58"].map(tone),
  C = { coping: tone("#cdbf9f"), iron: tone("#3c4346"), glass: tone("#7d949b"), vent: tone("#5b4436") };
const LIT = -3, // code of the `facade` attribute, a window that shines at night
  NARROW = 8.5, // metres of half a hall, up to which one roof spans all of it
  TOOTH = 7.2, // metres from one tooth to the next
  HIGH = 2.7, // metres of its glass
  OVER = 0.35, // metres that the slates reach beyond the walls
  STEEP = 0.55;

/** The faces of the roof over a hall as steepRoof() of european-roofs.js has them. `wall` is the colour of its brick. */
export function worksRoof({ s0, s1, t0, t1 }, { wall, n, compact }) {
  const turned = t1 - t0 > s1 - s0,
    at = (a, b, y) => (turned ? [b, a, y] : [a, b, y]),
    [a0, a1, b0, b1] = turned ? [t0, t1, s0, s1] : [s0, s1, t0, t1],
    [mid, half] = [(b0 + b1) / 2, (b1 - b0) / 2],
    slate = slates[Math.floor(n(1) * slates.length)],
    edge = slate.clone().multiplyScalar(0.62),
    faces = [];
  const face = (points, out, color, more) => faces.push({ points: points.map((p) => at(...p)), out: at(...out), color, ...more });
  const slated = (points, out, uv) => face(points, out, slate, { finish: { mark: FINISH.tiles, uv } });
  const box = (x0, x1, y0, y1, h0, h1, color, lid = color) => {
    for (const [y, way] of [[y0, -1], [y1, 1]]) face([[x0, y, h0], [x1, y, h0], [x1, y, h1], [x0, y, h1]], [0, way, 0], color);
    for (const [x, way] of [[x0, -1], [x1, 1]]) face([[x, y0, h0], [x, y1, h0], [x, y1, h1], [x, y0, h1]], [way, 0, 0], color);
    face([[x0, y0, h1], [x1, y0, h1], [x1, y1, h1], [x0, y1, h1]], [0, 0, 1], lid);
  };
  if (half > NARROW) {
    // A saw. Its ends rise in brick along the teeth, and a pale coping lies on all walls.
    const count = Math.max(2, Math.round((a1 - a0) / TOOTH)),
      step = (a1 - a0) / count,
      slope = Math.hypot(step, HIGH);
    for (let i = 0; i < count; i++) {
      const [x0, x1] = [a0 + i * step, a0 + (i + 1) * step];
      slated([[x0, b0, HIGH], [x0, b1, HIGH], [x1, b1, 0.1], [x1, b0, 0.1]], [HIGH / step, 0, 1], [[0, 0], [2 * half, 0], [2 * half, slope], [0, slope]]);
      face([[x0, b0, 0], [x0, b1, 0], [x0, b1, HIGH], [x0, b0, HIGH]], [-1, 0, 0], C.iron);
      const panes = compact ? 1 : Math.max(2, Math.round((2 * half) / 3.2)),
        wide = (2 * half) / panes;
      for (let k = 0; k < panes; k++) {
        const y = b0 + k * wide;
        face([[x0 - 0.04, y + 0.12, 0.45], [x0 - 0.04, y + wide - 0.12, 0.45], [x0 - 0.04, y + wide - 0.12, HIGH - 0.2], [x0 - 0.04, y + 0.12, HIGH - 0.2]], [-1, 0, 0], C.glass, n(40 + i * 7 + k) < 0.7 ? { code: LIT } : {});
      }
      for (const [b, way] of [[b0, -1], [b1, 1]]) {
        face([[x0, b, 0], [x1, b, 0], [x0, b, HIGH]], [0, way, 0], wall);
        if (!compact) face([[x0, b + way * 0.08, HIGH - 0.22], [x1, b + way * 0.08, -0.12], [x1, b + way * 0.08, 0.14], [x0, b + way * 0.08, HIGH + 0.06]], [0, way, 0], C.coping);
      }
    }
    return faces;
  }
  const rise = Math.max(1.6, half * STEEP),
    [l, r, low, high] = [a0 - 0.12, a1 + 0.12, b0 - OVER, b1 + OVER],
    slope = Math.hypot(high - mid, rise),
    levelAt = (b) => 0.14 + rise * (1 - Math.abs(b - mid) / (high - mid));
  for (const [b, way] of [[low, -1], [high, 1]]) {
    slated([[l, b, 0.14], [r, b, 0.14], [r, mid, 0.14 + rise], [l, mid, 0.14 + rise]], [0, way * STEEP, 1], [[0, slope], [r - l, slope], [r - l, 0], [0, 0]]);
    face([[l, b, 0], [r, b, 0], [r, b, 0.14], [l, b, 0.14]], [0, way, 0], edge);
  }
  face([[l, low, 0], [r, low, 0], [r, high, 0], [l, high, 0]], [0, 0, -1], edge);
  for (const [a, way] of [[l, -1], [r, 1]]) {
    face([[a, b0, 0], [a, b1, 0], [a, b1, levelAt(b1) - 0.03], [a, mid, levelAt(mid) - 0.03], [a, b0, levelAt(b0) - 0.03]], [way, 0, 0], wall);
    if (compact) continue;
    for (const side of [-1, 1]) {
      const b = mid + side * (high - mid),
        x = a + way * 0.06;
      face([[x, b, -0.1], [x, b, 0.24], [x, mid, 0.24 + rise], [x, mid, rise - 0.16]], [way, 0, 0], C.coping);
    }
    // A round window below the ridge, as good as it gets from eight corners.
    const [y, R] = [rise * 0.42, Math.min(0.9, rise * 0.26)];
    const round = (size, off, color, more) => face(Array.from({ length: 8 }, (_, i) => [a + way * off, mid + size * Math.sin((i * Math.PI) / 4), y + (size * Math.cos((i * Math.PI) / 4)) / 1.65]), [way, 0, 0], color, more);
    round(R + 0.22, 0.04, C.coping);
    round(R, 0.08, C.iron, { code: LIT });
  }
  // The vent stands on the ridge, with slats at both sides and a small roof of its own.
  const long = r - l,
    [v0, v1] = [l + long * 0.18, r - long * 0.18],
    w = Math.min(1.3, half * 0.3),
    [foot, top] = [levelAt(mid + w) - 0.1, 0.14 + rise + 0.75];
  if (long < 12) return faces;
  box(v0, v1, mid - w, mid + w, foot, top, C.vent);
  for (const way of [-1, 1]) {
    face([[v0 - 0.2, mid + way * (w + 0.25), top], [v1 + 0.2, mid + way * (w + 0.25), top], [v1 + 0.2, mid, top + 0.65], [v0 - 0.2, mid, top + 0.65]], [0, way * 0.5, 1], slate);
    face([[way < 0 ? v0 - 0.2 : v1 + 0.2, mid - w - 0.25, top], [way < 0 ? v0 - 0.2 : v1 + 0.2, mid + w + 0.25, top], [way < 0 ? v0 - 0.2 : v1 + 0.2, mid, top + 0.65]], [way, 0, 0], C.vent);
    if (compact) continue;
    // Panes in the slates let light in.
    const count = Math.floor((long - 4) / 5.5);
    for (let i = 0; i < count; i++) {
      const a = l + 2 + ((long - 4) * (i + 0.5)) / count,
        [p, q] = [mid + way * (high - mid) * 0.72, mid + way * (high - mid) * 0.46];
      face([[a - 0.6, p, levelAt(p) + 0.06], [a + 0.6, p, levelAt(p) + 0.06], [a + 0.6, q, levelAt(q) + 0.06], [a - 0.6, q, levelAt(q) + 0.06]], [0, way * STEEP, 1], C.glass, n(80 + i + way) < 0.5 ? { code: LIT } : {});
    }
  }
  return faces;
}
export const slateTone = (n) => slates[Math.floor(n * slates.length)];
