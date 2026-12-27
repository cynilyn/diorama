// The fields around an old European town, plot by plot as land-detail.js paints them: straw in rolls on the
// stubble, vines in rows, and meadows with haycocks or with cows and sheep behind a fence of wood. At the
// roads stand hay wagons and stacks of logs. yard-stock.js places and draws them with all else that stands about.
import { Color } from "three";
import { addTurned } from "./bars.js";

const paint = (list) => list.map((hex) => new Color(hex));
const [timber, pale, dark, iron, straw, hay, water, white, fleece] = paint(["#8a6a48", "#b39468", "#4c3a2c", "#3c3a38", "#d6b862", "#b9a552", "#5f7f86", "#efe9dc", "#e9e2d0"]),
  cows = paint(["#9a5635", "#8a4a2e", "#b06d42", "#efe9dc"]),
  leaves = paint(["#5c7d38", "#6a8a3e", "#527234", "#748f42"]);

/** What the plots of one tile are used for, in the two rows of fieldPlots(). */
export const USES = [
  ["stubble", "meadow", "green", "vines", "vines", "meadow", "ploughed", "green"],
  ["meadow", "green", "stubble", "vines", "meadow", "ploughed", "stubble", "meadow"],
];
/** How each looks on the ground: its tone, how strong its furrows are, and the tone from afar where something stands on it. */
export const LOOKS = {
  stubble: { tones: ["#cbb468", "#d2bb72"], rows: 0.1 },
  meadow: { tones: ["#8aa653", "#94ac5b"], rows: 0 },
  green: { tones: ["#7f9b4d", "#8d9f52"], rows: 0.42 },
  ploughed: { tones: ["#a98c5f", "#a3865b"], rows: 0.24 },
  vines: { tones: ["#a9a263", "#a39e60"], rows: 0, far: "#869150" },
};
/** Half the length and the width at the roads, and how many of a hundred are of each kind. */
export const AT_ROADS = { bales: [4.6, 1, 34], wagon: [3.4, 1.2, 34], logs: [2.4, 1.1, 32] };
/** And on the plots. The width of those that end in 0 is that of their plot. */
export const ON_PLOTS = { scattered: [8.5, 5.5], cocks: [10, 0], herd: [12.6, 0], vines: [5.9, 0] };

/**
 * What stands on a plot `long` by `wide` metres, as { kind, at, half }: `at` metres along it from its
 * middle. `luck(k)` is from 0 to 1.
 */
export function onPlot(use, long, wide, luck) {
  const cells = (count, choose) => Array.from({ length: count }, (_, k) => {
    const kind = choose(luck(k)),
      [half, across] = ON_PLOTS[kind] ?? [];
    return kind ? [{ kind, at: ((k + 0.5) / count - 0.5) * long, half: [half, across || wide / 2 - 1.6] }] : [];
  }).flat();
  if (use === "stubble") return cells(5, (n) => (n < 0.62 ? "scattered" : null));
  if (use === "meadow") return cells(4, (n) => (n < 0.44 ? "herd" : n < 0.68 ? "cocks" : null));
  if (use === "vines") return cells(Math.floor(long / 12), () => "vines");
  return [];
}

/**
 * Draws one of them, or tells false. `at(s, t)` is a place in map units, `low(s, t)` the metres of the ground there above
 * the base, `up(y)` a height in units, `flat` the metres of height that look like one of width, `block` and `bar` those of yard-stock.js, `own(k)` luck from 0 to 1.
 */
export function drawField({ kind, half: [a, b] }, { batch, unit, at, flat, low, up, block, bar, wheel, own, compact }) {
  /** Boxes around s, t in a frame of their own that is turned: (x0, x1, y0, y1, half the width, color). */
  const turned = (s, t, turn) => {
    const [c, d] = [Math.cos(turn), Math.sin(turn)],
      ground = low(s, t),
      put = (x, w) => at(s + c * x - d * w, t + d * x + c * w);
    return (x0, x1, y0, y1, w0, w1, color, top = color) => batch.add([put(x0, w0), put(x1, w0), put(x1, w1), put(x0, w1)], up(ground + y0), up(ground + y1), y1 - y0, color, top, -1);
  };
  const cow = (s, t, turn, coat, lies) => {
    const part = turned(s, t, turn),
      sink = lies ? 0.5 : 0;
    if (!lies) for (const x of compact ? [0.05] : [-0.72, 0.62]) for (const w of [-0.27, 0.13]) part(x, x + 0.15, 0, 0.6, w, w + 0.14, coat);
    part(-0.95, 0.85, 0.55 - sink, 1.16 - sink, -0.36, 0.36, coat);
    part(-0.88, 0.78, 1.16 - sink, 1.28 - sink, -0.22, 0.22, coat);
    part(0.8, 1.42, 0.95 - sink, 1.36 - sink, -0.14, 0.14, coat);
    if (compact) return;
    part(1.36, 1.56, 0.92 - sink, 1.16 - sink, -0.1, 0.1, white);
    // Those that are white have dark patches.
    if (coat === cows[3]) part(-0.5, 0.25, 0.62 - sink, 1.29 - sink, -0.37, 0.37, dark);
    part(1.12, 1.18, 1.34 - sink, 1.46 - sink, -0.24, 0.24, pale);
  };
  const sheep = (s, t, turn) => {
    const part = turned(s, t, turn);
    if (!compact) for (const x of [-0.34, 0.24]) part(x, x + 0.1, 0, 0.3, -0.15, 0.15, dark);
    part(-0.5, 0.45, 0.26, 0.72, -0.27, 0.27, fleece);
    part(0.42, 0.72, 0.48, 0.76, -0.1, 0.1, dark);
  };
  const draw = {
    vines() {
      const rows = Math.max(1, Math.floor((2 * b - 0.6) / 2.6)),
        steep = Math.abs(low(-a, 0) - low(a, 0)) > 0.4,
        parts = compact && !steep ? 1 : 3, // on a slope one long piece would hang in the air
        long = (2 * a) / parts;
      for (let j = 0; j < rows; j++) {
        const t = (j - (rows - 1) / 2) * 2.6;
        for (let k = 0; k < parts; k++) {
          const n = own(j * parts + k),
            s = -a + (k + 0.5) * long,
            foot = low(s, t),
            wide = 0.3 + 0.1 * n;
          const [side, top] = [leaves[Math.floor(n * leaves.length)], leaves[1 + 2 * (k % 2)]];
          if (compact) {
            block(s - long / 2 + 0.1, s + long / 2 - 0.1, t - wide, t + wide, foot + 0.3, foot + 1.35, side, top);
            continue;
          }
          // Leaves hang wide below and thin out above, between the stakes that hold the wires.
          const shift = 0.12 * (own(j * parts + k + 200) - 0.5);
          block(s - long / 2 + 0.25, s + long / 2 - 0.25, t - wide, t + wide, foot + 0.4, foot + 0.95, side, top);
          block(s - long / 2 + 0.5 * n, s + long / 2 - 0.9 * (1 - n), t + shift - wide * 0.55, t + shift + wide * 0.55, foot + 0.95, foot + 1.2 + 0.4 * n, side, top);
          block(s - long / 2 - 0.04, s - long / 2 + 0.04, t - 0.04, t + 0.04, low(s - long / 2, t) - 0.1, low(s - long / 2, t) + 1.65, timber);
        }
      }
    },
    herd() {
      const [x, y] = [a - 0.3, b - 0.3],
        rim = [[-x, -y], [x, -y], [x, y], [-x, y]],
        step = compact ? 5.4 : 3.1;
      rim.forEach(([s0, t0], i) => {
        const [s1, t1] = rim[(i + 1) % 4],
          count = Math.max(2, Math.round(Math.hypot(s1 - s0, t1 - t0) / step)),
          place = (k) => [s0 + ((s1 - s0) * k) / count, t0 + ((t1 - t0) * k) / count];
        for (let k = 0; k < count; k++) {
          const [p, q] = [place(k), place(k + 1)];
          block(p[0] - 0.08, p[0] + 0.08, p[1] - 0.08, p[1] + 0.08, low(...p) - 0.2, low(...p) + 1.12, timber);
          // The gate has a brace from one corner to the other.
          const gate = i === 0 && k === count >> 1;
          for (const h of compact ? [0.8] : gate ? [0.35, 0.65, 0.95] : [0.5, 0.92]) bar([...p, low(...p) + h], [...q, low(...q) + h], 0.09, gate ? pale : timber, { sides: 3, caps: false });
          if (gate && !compact) bar([...p, low(...p) + 0.35], [...q, low(...q) + 0.95], 0.08, pale, { sides: 3, caps: false });
        }
      });
      // A trough at the fence.
      block(-x + 1, -x + 3, y - 1.5, y - 0.8, low(-x + 2, y - 1.1) - 0.1, low(-x + 2, y - 1.1) + 0.5, timber, water);
      const flock = own(0) < 0.42,
        [cs, ct] = [(own(1) - 0.5) * (x - 5) * 2 * 0.7, (own(2) - 0.5) * (y - 5) * 0.8],
        way = own(3) * 6.28,
        places = [];
      for (let k = 0; places.length < (flock ? 11 : 6) && k < 40; k++) {
        const far = flock ? [4.6, 3.6] : [x - 3, y - 3.4],
          s = (flock ? cs : 0) + (own(k * 2 + 10) - 0.5) * 2 * far[0],
          t = (flock ? ct : 0) + (own(k * 2 + 11) - 0.5) * 2 * far[1];
        if (Math.abs(s) > x - 1.6 || Math.abs(t) > y - 2.6 || places.some(([p, q]) => Math.hypot(p - s, q - t) < (flock ? 1.35 : 3))) continue;
        places.push([s, t]);
        const turn = way + (own(k + 60) - 0.5) * (flock ? 1.6 : 4);
        if (flock) sheep(s, t, turn);
        else cow(s, t, turn, cows[own(4) < 0.3 ? 3 : Math.floor(own(k + 90) * 3)], own(k + 120) < 0.3);
      }
    },
    cocks() {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        if (own(i * 3 + j) < 0.2) continue;
        const [s, t] = [(i - 1.5) * a * 0.55 + 1.4 * (own(i + j * 4 + 20) - 0.5), (j - 1) * (b - 2) * 0.72 + 1.4 * (own(i * 5 + j + 40) - 0.5)],
          [x, z] = at(s, t),
          y = low(s, t),
          r = 0.85 + 0.25 * own(i * 7 + j);
        addTurned(batch, x, z, [[up(y - 0.1), r / unit], [up(y + 0.55), (r * 0.92) / unit, hay], [up(y + 1.25), (r * 0.5) / unit, straw], [up(y + 1.6), 0.04 / unit, hay]], compact ? 5 : 8);
      }
    },
    wagon() {
      for (const s of [-1.15, 1.15]) for (const t of [-0.8, 0.8]) wheel(s, t, 0.5, 0.12, dark);
      block(-1.8, 1.8, -0.62, 0.62, 0.55, 0.7, timber);
      for (const t of [-0.78, 0.72]) for (const h of [0.75, 1.05]) block(-1.85, 1.85, t, t + 0.06, h, h + 0.09, pale);
      if (!compact) for (const s of [-1.8, -0.6, 0.6, 1.8]) for (const t of [-0.78, 0.72]) block(s - 0.04, s + 0.04, t, t + 0.06, 0.6, 1.25, timber);
      if (own(0) < 0.75) {
        block(-1.75, 1.75, -0.68, 0.68, 0.7, 1.45, straw, hay);
        block(-1.4, 1.45, -0.5, 0.5, 1.45, 1.85, hay, straw);
      }
      bar([1.8, 0, 0.6], [3.35, 0, 0.2], 0.1, timber, { sides: 4 });
    },
    logs() {
      const wide = 0.36;
      for (let y = 0; y < (compact ? 2 : 4); y++) for (let k = 0; k < 5 - y; k++) {
        const t = (k - (4 - y) / 2) * wide,
          h = (wide / 2 + y * wide * 0.87) * flat;
        bar([-1.9 + 0.3 * own(y * 5 + k), t, h], [1.9 + 0.3 * own(y * 5 + k + 30), t, h], wide * 0.96, own(y + k * 4) < 0.5 ? timber : pale, { sides: 6 });
      }
      for (const s of [-1.3, 1.3]) for (const t of [-1.02, 0.94]) block(s - 0.05, s + 0.05, t, t + 0.08, -0.1, 1.15, iron);
    },
  }[kind];
  if (!draw) return false;
  draw();
  return true;
}
