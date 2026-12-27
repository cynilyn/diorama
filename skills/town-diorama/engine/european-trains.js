// The trains of an old European town: an engine under steam with its tender, and two carriages with a door to every
// compartment. Drawn into the batch of trains.js in metres, along it, up from the rails and across it. No railway had these.
import { Color } from "three";

const tone = (hex) => new Color(hex);
const C = {
  black: tone("#2b2f31"), green: tone("#2f5443"), rim: tone("#a8462f"), brass: tone("#c79a45"), steel: tone("#8d9494"), coal: tone("#1d1f20"), smoke: tone("#e9e8e2"),
  roof: tone("#6b6c68"), cream: tone("#e6d9b8"), glass: tone("#3d525c"), wood: tone("#4b3a30"), lamp: tone("#fff0c4"), tail: tone("#d8503c"), coat: [tone("#7c3228"), tone("#3e5d43")],
};
const PLAIN = -1,
  LIT = -3; // codes of buildingMaterial() in region.js
const FLAT = 1 / 1.65; // heights are drawn as many times as large, so a round thing is lower in these metres

function toolsOf(batch) {
  const face = (list, n, color, code = PLAIN) => {
    const k = list.map(([s, h, t]) => batch.push(s, h, t, ...n, color, 0, 0, code))[0];
    for (let i = 1; i < list.length - 1; i++) batch.index.push(k, k + i, k + i + 1);
  };
  const box = (a, b, t0, t1, h0, h1, color, lid = color) => {
    face([[a, h0, t1], [b, h0, t1], [b, h1, t1], [a, h1, t1]], [0, 0, 1], color);
    face([[b, h0, t0], [a, h0, t0], [a, h1, t0], [b, h1, t0]], [0, 0, -1], color);
    face([[b, h0, t1], [b, h0, t0], [b, h1, t0], [b, h1, t1]], [1, 0, 0], color);
    face([[a, h0, t0], [a, h0, t1], [a, h1, t1], [a, h1, t0]], [-1, 0, 0], color);
    face([[a, h1, t1], [b, h1, t1], [b, h1, t0], [a, h1, t0]], [0, 1, 0], lid);
  };
  /** A round thing along the train, `r` metres thick around h. */
  const lying = (a, b, h, r, color, front = color, sides = 12) => {
    const at = (i) => [Math.sin((i * 2 * Math.PI) / sides), Math.cos((i * 2 * Math.PI) / sides)];
    for (let i = 0; i < sides; i++) {
      const [[t0, y0], [t1, y1]] = [at(i), at(i + 1)],
        n = [0, (y0 + y1) / 2, (t0 + t1) / 2];
      face([[a, h + y0 * r * FLAT, t0 * r], [a, h + y1 * r * FLAT, t1 * r], [b, h + y1 * r * FLAT, t1 * r], [b, h + y0 * r * FLAT, t0 * r]], n, color);
    }
    const ring = Array.from({ length: sides }, (_, i) => at(i));
    face(ring.map(([t, y]) => [b, h + y * r * FLAT, t * r]), [1, 0, 0], front);
    face(ring.map(([t, y]) => [a, h + y * r * FLAT, t * r]).reverse(), [-1, 0, 0], color);
  };
  /** A round thing that stands at s, by rings of [height, radius]. */
  const standing = (s, t, rings, color, sides = 8) => {
    for (let k = 1; k < rings.length; k++) {
      const [[h0, r0], [h1, r1]] = [rings[k - 1], rings[k]];
      for (let i = 0; i < sides; i++) {
        const [a, b] = [i, i + 1].map((j) => (j * 2 * Math.PI) / sides),
          m = (a + b) / 2,
          p = (r, w, h) => [s + r * Math.cos(w), h, t + r * Math.sin(w)];
        face([p(r0, b, h0), p(r0, a, h0), p(r1, a, h1), p(r1, b, h1)], [Math.cos(m), (r0 - r1) / (Math.abs(h1 - h0) + 0.01), Math.sin(m)], color);
      }
    }
    const [h, r] = rings.at(-1);
    if (r > 0.02) face(Array.from({ length: sides }, (_, i) => [s + r * Math.cos((-i * 2 * Math.PI) / sides), h, t + r * Math.sin((-i * 2 * Math.PI) / sides)]), [0, 1, 0], color);
  };
  /** A wheel on each side, with its hub. */
  const wheels = (s, r, color, out = 0.86) => {
    for (const way of [-1, 1]) {
      const disc = (size, t, c) => {
        const ring = Array.from({ length: 14 }, (_, i) => [s + size * Math.cos((i * 2 * Math.PI) / 14), r * FLAT + size * FLAT * Math.sin((i * 2 * Math.PI) / 14), way * t]);
        face(way > 0 ? ring : ring.reverse(), [0, 0, way], c);
      };
      disc(r, out, C.steel);
      disc(r * 0.86, out + 0.01, color);
      disc(r * 0.24, out + 0.05, C.black);
    }
  };
  return { face, box, lying, standing, wheels };
}

/** The engine looks along +s. All of it lies within the length of a car. */
export function drawEngine(batch) {
  const { face, box, lying, standing, wheels } = toolsOf(batch);
  box(-1.6, 8.7, -0.7, 0.7, 0.5, 0.95, C.black);
  box(8.7, 9.05, -1.3, 1.3, 0.42, 0.85, C.rim);
  for (const t of [-0.85, 0.85]) lying(9.05, 9.4, 0.62, 0.2, C.steel, C.black, 8);
  for (const t of [-0.95, 0.95]) box(9.05, 9.35, t - 0.16, t + 0.16, 0.52, 0.74, C.steel);
  for (const s of [0.2, 2.2, 4.2]) wheels(s, 0.86, C.rim);
  for (const s of [6.4, 7.9]) wheels(s, 0.46, C.rim);
  // Cylinders in front, and the rod that joins the great wheels.
  for (const way of [-1, 1]) {
    const [t0, t1] = way > 0 ? [0.92, 1.38] : [-1.38, -0.92];
    box(6.3, 7.9, t0, t1, 0.4, 0.95, C.black);
    box(0, 6.3, way > 0 ? 1 : -1.08, way > 0 ? 1.08 : -1, 0.38, 0.48, C.steel);
  }
  box(-1.4, 8.2, -1.3, 1.3, 1.08, 1.16, C.rim, C.black);
  // The boiler, with bands of brass, a chimney and a dome.
  lying(0.4, 7.3, 1.95, 0.98, C.green);
  lying(7.3, 8.3, 1.95, 1.02, C.black, C.black);
  lying(8.3, 8.36, 1.95, 0.7, C.steel, C.black);
  for (const s of [2.3, 4.6, 6.9]) lying(s, s + 0.12, 1.95, 1.01, C.brass);
  standing(7.8, 0, [[2.4, 0.3], [3.35, 0.26], [3.36, 0.38], [3.55, 0.42]], C.black);
  standing(4, 0, [[2.4, 0.42], [2.8, 0.42], [3, 0.3], [3.08, 0.12]], C.brass);
  standing(2.2, 0, [[2.4, 0.3], [2.85, 0.28]], C.green);
  // The cab, open towards the tender.
  box(-1.5, 0.5, -1.32, 1.32, 1.16, 3.05, C.green);
  box(-1.95, 0.75, -1.45, 1.45, 3.05, 3.2, C.black);
  for (const way of [-1, 1]) {
    const pane = [[-0.95, 2.1], [0, 2.1], [0, 2.8], [-0.95, 2.8]].map(([s, h]) => [s, h, way * 1.34]);
    face(way > 0 ? pane : pane.reverse(), [0, 0, way], C.glass, LIT);
    // It looks out past the boiler.
    const t0 = way > 0 ? 1.03 : -1.25;
    face([[0.52, 2.3, t0 + 0.22], [0.52, 2.3, t0], [0.52, 2.8, t0], [0.52, 2.8, t0 + 0.22]], [1, 0, 0], C.glass, LIT);
    // Lamps on the beam.
    box(8.75, 9, way * 0.95 - 0.16, way * 0.95 + 0.16, 0.86, 1.14, C.black);
    face([[9.01, 0.89, way * 0.95 + 0.13], [9.01, 0.89, way * 0.95 - 0.13], [9.01, 1.1, way * 0.95 - 0.13], [9.01, 1.1, way * 0.95 + 0.13]], [1, 0, 0], C.lamp, LIT);
  }
  // The tender with its coal.
  box(-9.1, -2.3, -1.1, 1.1, 0.5, 0.9, C.black);
  for (const s of [-8, -5.7, -3.4]) wheels(s, 0.52, C.rim);
  box(-9.2, -2.2, -1.36, 1.36, 0.9, 2.15, C.green, C.black);
  for (const way of [-1, 1]) box(-9.2, -2.2, Math.min(way * 1.36, way * 1.38), Math.max(way * 1.36, way * 1.38), 1.95, 2.02, C.brass);
  for (const [s, t, r, h] of [[-3.6, 0.2, 0.95, 2.6], [-5, -0.25, 1.05, 2.75], [-6.5, 0.2, 0.95, 2.6], [-7.7, -0.1, 0.7, 2.4]]) standing(s, t, [[2.1, r], [(h + 2.1) / 2, r * 0.75], [h, r * 0.25]], C.coal, 7);
  // Steam trails behind the chimney, in puffs that have grown into each other.
  for (let i = 0; i < 13; i++) {
    const r = 0.34 + i * 0.075 + 0.12 * Math.sin(i * 2.4),
      [x, t] = [7.7 - i * 0.62, (0.1 + i * 0.035) * Math.sin(i * 2.7)],
      h = Math.min(4.95 - r * 0.52, 3.75 + 1.1 * (1 - Math.exp(-i / 4)) + 0.13 * Math.sin(i * 1.9)); // it drifts below bridges
    standing(x, t, [[h - r * 0.55, r * 0.35], [h - r * 0.3, r * 0.86], [h, r], [h + r * 0.3, r * 0.82], [h + r * 0.52, r * 0.36]], C.smoke, 9);
  }
}

/** A carriage of `k`th colour, and `last` the one with the red lamps at its end. */
export function drawCarriage(batch, k, last) {
  const { face, box, wheels } = toolsOf(batch),
    coat = C.coat[k % C.coat.length],
    half = 9.2;
  box(-half + 0.2, half - 0.2, -0.95, 0.95, 0.55, 0.95, C.wood);
  for (const s of [-7.4, -5.2, 5.2, 7.4]) wheels(s, 0.5, C.black);
  box(-half, half, -1.36, 1.36, 0.95, 1.95, coat);
  box(-half, half, -1.34, 1.34, 1.95, 3.05, C.cream);
  // The step on which one climbs in runs along all of it.
  for (const way of [-1, 1]) box(-half + 0.4, half - 0.4, Math.min(way * 1.36, way * 1.62), Math.max(way * 1.36, way * 1.62), 0.62, 0.7, C.wood);
  // A roof in three planes, with a raised part along its middle.
  for (const way of [-1, 1]) {
    const plane = [[-half - 0.15, 3.05, way * 1.48], [half + 0.15, 3.05, way * 1.48], [half + 0.15, 3.35, way * 0.7], [-half - 0.15, 3.35, way * 0.7]];
    face(way > 0 ? plane : plane.reverse(), [0, 1, way * 0.4], C.roof);
  }
  for (const end of [-1, 1]) {
    const gable = [[end * (half + 0.15), 3.02, 1.48], [end * (half + 0.15), 3.02, -1.48], [end * (half + 0.15), 3.35, -0.7], [end * (half + 0.15), 3.35, 0.7]];
    face(end > 0 ? gable : gable.reverse(), [end, 0, 0], C.roof);
  }
  box(-half + 0.8, half - 0.8, -0.7, 0.7, 3.3, 3.62, C.cream, C.roof);
  const COUNT = 7,
    step = (2 * half) / COUNT;
  for (let i = 0; i < COUNT; i++) {
    const s = -half + (i + 0.5) * step;
    for (const way of [-1, 1]) {
      const plate = (s0, s1, h0, h1, out, color, code) => {
        const list = [[s0, h0], [s1, h0], [s1, h1], [s0, h1]].map(([a, h]) => [a, h, way * out]);
        face(way > 0 ? list : list.reverse(), [0, 0, way], color, code);
      };
      plate(s - 0.33, s + 0.33, 2.08, 2.86, 1.37, C.glass, LIT); // in the door
      for (const by of [-0.8, 0.8]) plate(s + by - 0.3, s + by + 0.3, 2.08, 2.86, 1.37, C.glass, LIT);
      for (const by of [-0.42, 0.42]) plate(s + by - 0.03, s + by + 0.03, 1, 2.98, 1.375, C.wood);
      plate(s + 0.24, s + 0.34, 1.68, 1.76, 1.39, C.brass);
    }
  }
  if (last) for (const t of [-0.95, 0.95]) face([[-half - 0.02, 1.2, t - 0.16], [-half - 0.02, 1.2, t + 0.16], [-half - 0.02, 1.45, t + 0.16], [-half - 0.02, 1.45, t - 0.16]], [-1, 0, 0], C.tail, LIT);
}
