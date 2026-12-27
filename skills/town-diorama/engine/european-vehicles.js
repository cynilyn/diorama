import * as T from "three";

// Buses and delivery vans of a European town, for drawVehicle() in lane-life.js: a short bonnet with a dark
// radiator, mudguards of their own, a roof with round edges and what the guests brought tied on top of it.
// Made up after a photograph in the public domain of a post coach of the 1940s. No maker's badge, no livery.

const color = (hex) => new T.Color(hex);
const CREAM = color("#ece2c8"), // pillars and the band above the panes. Never as bright as white, which moving-town.js takes for paint
  SILVER = color("#c9cbc4"),
  GLASS = color("#35495a"),
  DARK = color("#22292d"),
  GRILLE = color("#39423f"),
  STEEL = color("#b3b8b6"),
  LAMP = color("#f2ead0"), // these two as in lane-life.js, by which moving-town.js knows the lamps
  BRAKE = color("#b3231c"),
  BOARD = color("#f2b23e"),
  CABIN = color("#35495b"), // the panes of those with guests, a hair off GLASS
  LUGGAGE = ["#8a5a35", "#5d6f4a", "#a8804f", "#6b3f2c"].map(color);

/** What of a bus shines by night besides its lamps, for moving-town.js: how much of its own colour or of a warm light. */
export const GLOWS = { board: BOARD, cabin: CABIN };

/** What they cost, for the budget of lane-life.js. */
export const COSTS = {
  van: { triangles: 234, vertices: 456 },
  bus: { triangles: 362, vertices: 706 },
  minibus: { triangles: 326, vertices: 634 },
};

/** Metres of the bonnet, the front wheels before the middle and the rear ones behind it, heights of the sill and the roof. */
const FORM = {
  bus: { nose: 1.35, wheels: [3.65, -2.9], sill: 1.4, tall: 2.8 },
  minibus: { nose: 1.15, wheels: [2.5, -2.05], sill: 1.32, tall: 2.6 },
  van: { nose: 1.2, wheels: [1.95, -1.75], sill: 1.3, tall: 2.3 },
};

/**
 * Draws one with the tools of drawVehicle(). Places are [s, q, h]: metres ahead of the middle, to the right
 * and above the road.
 */
export function drawOldVehicle({ plate, axle, round, turn, plain, lit }, { type, half, wide, paint }) {
  const { nose, wheels, sill, tall } = FORM[type],
    van = type === "van",
    dim = paint.clone().multiplyScalar(0.72),
    body = half - nose; // where the bonnet begins
  /** Walls around an outline [s, q] that leads forward on the right, `narrow` metres smaller above, and a lid. */
  function hull(outline, h0, h1, tone, { narrow = 0, lid } = {}) {
    const mid = (Math.min(...outline.map(([s]) => s)) + Math.max(...outline.map(([s]) => s))) / 2,
      upper = outline.map(([s, q]) => [s - Math.sign(s - mid) * narrow, q - Math.sign(q) * narrow]);
    outline.forEach(([s, q], i) => {
      const j = (i + 1) % outline.length,
        [u, v] = outline[j],
        l = Math.hypot(u - s, v - q);
      plate([[s, q, h0], [u, v, h0], [...upper[j], h1], [...upper[i], h1]], turn((q - v) / l, (u - s) / l, narrow / (h1 - h0)), tone, plain);
    });
    if (lid) plate(upper.map(([s, q]) => [s, q, h1]), turn(0, 0, 1), lid, plain);
  }
  const block = (s0, s1, q0, q1, h0, h1, tone, more) => hull([[s0, q1], [s1, q1], [s1, q0], [s0, q0]], h0, h1, tone, more);
  /** The same upright strip on both sides. */
  function both(s0, s1, q, h0, h1, tone) {
    plate([[s0, q, h0], [s1, q, h0], [s1, q, h1], [s0, q, h1]], turn(0, 1, 0), tone, plain);
    plate([[s1, -q, h0], [s0, -q, h0], [s0, -q, h1], [s1, -q, h1]], turn(0, -1, 0), tone, plain);
  }
  const front = (s, q0, q1, h0, h1, tone, kind = plain) => plate([[s, q1, h0], [s, q0, h0], [s, q0, h1], [s, q1, h1]], turn(1, 0, 0), tone, kind),
    back = (s, q0, q1, h0, h1, tone) => plate([[s, q0, h0], [s, q1, h0], [s, q1, h1], [s, q0, h1]], turn(-1, 0, 0), tone, plain);

  // The body with corners cut off, below the panes in its own paint.
  const cut = van ? 0.14 : 0.34,
    ring = [[-half + cut, wide], [body - cut * 0.7, wide], [body, wide - cut], [body, cut - wide], [body - cut * 0.7, -wide], [-half + cut, -wide], [-half, cut - wide], [-half, wide - cut]];
  hull(ring, 0.42, sill, paint);
  block(-half + 0.3, body, -wide + 0.2, wide - 0.2, 0.14, 0.42, DARK);
  const head = tall - (van ? 0.3 : 0.42);
  if (van) hull(ring, sill, head, CREAM);
  else hull(ring, sill, head, CABIN);
  if (!van) hull(ring, head, head + 0.16, CREAM);
  hull(ring, van ? head : head + 0.16, tall, van ? CREAM : SILVER, { narrow: 0.26, lid: van ? CREAM : SILVER });
  both(-half + cut, body - cut * 0.7, wide + 0.02, sill - 0.08, sill, van ? dim : CREAM);

  // The bonnet between its mudguards, with the radiator before it.
  const [b0, b1] = [0.66, 0.5].map((n) => n * wide);
  hull([[body - 0.02, b0], [half - 0.12, b1], [half - 0.12, -b1], [body - 0.02, -b0]], 0.45, 1.08, paint);
  hull([[body - 0.02, b0], [half - 0.12, b1], [half - 0.12, -b1], [body - 0.02, -b0]], 1.08, 1.24, paint, { narrow: 0.1, lid: paint });
  block(half - 0.14, half - 0.02, -b1 + 0.04, b1 - 0.04, 0.42, 1.26, STEEL, { lid: STEEL });
  front(half, 0.12 - b1, b1 - 0.12, 0.5, 1.18, GRILLE);
  // Those at the back stand out from the body.
  for (const [s, long, out, narrow] of [[wheels[0], 0.66, 0.02, 0.14], [wheels[1], 0.7, 0.1, 0.07]])
    for (const way of [1, -1]) {
      const [q0, q1] = [way * (b1 + 0.02), way * (wide + out)].sort((a, b) => a - b);
      hull([[s - long, q1], [s + long, q1], [s + long, q0], [s - long, q0]], 0.62, 1.08, s > 0 ? DARK : dim, { narrow, lid: DARK });
    }
  for (const s of wheels) axle(s);
  // The lamps stand on a bar before the radiator, and the red ones where the back is flat.
  block(half - 0.16, half - 0.09, 0.1 - wide, wide - 0.1, 0.93, 1.01, STEEL, { lid: STEEL });
  for (const way of [1, -1]) {
    const q = way * (wide - 0.24),
      red = way * (wide - cut - 0.12);
    const rim = round(6, 0.17).map(([u, h]) => [half - 0.06, q - u, 0.98 + h]);
    plate(rim, turn(1, 0, 0), LAMP, plain);
    rim.forEach((p, i) => {
      const next = rim[(i + 1) % 6];
      plate([next, p, [half - 0.42, q, 0.95]], turn(-0.4, ((p[1] + next[1]) / 2 - q) / 0.17, ((p[2] + next[2]) / 2 - 0.98) / 0.17), STEEL, plain);
    });
    back(-half - 0.02, red - 0.1, red + 0.1, 0.62, 0.84, BRAKE);
  }
  block(half - 0.06, half + 0.02, -wide + 0.05, wide - 0.05, 0.4, 0.54, STEEL, { lid: STEEL });

  // The windscreen in two panes.
  if (van) {
    front(body + 0.02, 0.2 - wide, -0.05, sill + 0.04, head - 0.04, GLASS);
    front(body + 0.02, 0.05, wide - 0.2, sill + 0.04, head - 0.04, GLASS);
    both(body - 1, body - 0.2, wide + 0.02, sill + 0.06, head - 0.06, GLASS);
    // The box behind the driver has a frame in the paint of the van.
    both(0.24 - half, body - 1.2, wide + 0.02, sill + 0.12, sill + 0.22, paint);
    both(0.24 - half, body - 1.2, wide + 0.02, head - 0.16, head - 0.06, paint);
    back(-half - 0.02, -0.02, 0.02, 0.5, head - 0.06, DARK);
    for (const q of [-0.5, 0.5]) back(-half - 0.02, q - 0.22, q + 0.22, sill + 0.1, head - 0.12, GLASS);
    return;
  }
  front(body + 0.02, -0.05, 0.05, sill, head, CREAM);
  const first = cut - half,
    last = body - cut * 0.7,
    panes = type === "bus" ? 6 : 4;
  for (let i = 0; i <= panes; i++) {
    const s = first + ((last - first) * i) / panes;
    both(Math.max(first, s - 0.07), Math.min(last, s + 0.07), wide + 0.015, sill, head, CREAM);
  }
  // Guests, who are seen against the light.
  for (const i of type === "bus" ? [0, 2, 3] : [0, 2]) {
    const m = first + ((last - first) * (i + 0.45)) / panes;
    both(m - 0.2, m + 0.2, wide + 0.012, sill, sill + 0.3, DARK);
    both(m - 0.1, m + 0.1, wide + 0.012, sill + 0.3, sill + 0.58, DARK);
  }
  for (const q of [wide - cut - 0.06, cut + 0.06 - wide]) back(-half - 0.015, q - 0.06, q + 0.06, sill, head, CREAM);
  // Where it goes, a door towards the pavement and the spare wheel.
  front(body + 0.03, -0.52, 0.52, head - 0.02, head + 0.2, DARK);
  front(body + 0.05, -0.44, 0.44, head + 0.02, head + 0.16, BOARD, lit);
  const door = last - (last - first) / panes;
  plate([[door + 0.1, wide + 0.03, 0.46], [last - 0.15, wide + 0.03, 0.46], [last - 0.15, wide + 0.03, sill - 0.1], [door + 0.1, wide + 0.03, sill - 0.1]], turn(0, 1, 0), dim, plain);
  plate(round(8, 0.42).map(([u, h]) => [-half - 0.04, u, 0.92 + h]), turn(-1, 0, 0), DARK, plain);
  plate(round(6, 0.2).map(([u, h]) => [-half - 0.05, u, 0.92 + h]), turn(-1, 0, 0), STEEL, plain);
  // A rack on the roof with trunks and a tarpaulin.
  const r0 = -half + 0.6,
    r1 = type === "bus" ? 0.7 : 0.1;
  for (const q of [-0.62, 0.62]) block(r0, r1, q - 0.03, q + 0.03, tall, tall + 0.12, STEEL, { lid: STEEL });
  const load = type === "bus" ? [[0.1, 1.1, -0.5, 0.1, 0.34, 0], [0.2, 0.9, 0.16, 0.52, 0.24, 2], [1.3, 2.7, -0.5, 0.5, 0.3, 1], [2.95, 3.6, -0.45, 0.25, 0.36, 3]] : [[0.1, 1, -0.5, 0.05, 0.32, 0], [1.2, 2.2, -0.48, 0.48, 0.28, 1]];
  for (const [s0, s1, q0, q1, high, tone] of load) block(r0 + s0, r0 + s1, q0, q1, tall, tall + high, LUGGAGE[tone], { narrow: tone === 1 ? 0.14 : 0, lid: LUGGAGE[tone] });
}
