import * as T from "three";
import { themeAt } from "./district-themes.js";

// Miniature details for the parks, playgrounds and sports grounds of
// neighborhood.js. Everything is drawn with its pen, in metres on a plot that has
// already been checked, so it joins the chunk's own mesh and keeps clear of roads.
// Each prop faces a free part of the plot that the basic equipment leaves over.

const LIT = -3; // `facade` code of lamps, as in region.js
const C = Object.fromEntries(
  Object.entries({
    white: "#fbf7e8",
    wood: "#a5754c",
    dark: "#4a5350",
    steel: "#d5d9d3",
    sand: "#ecd8a4",
    leaf: "#5d8f5a",
    stone: "#c9c0ab",
    red: "#b5654a",
    yellow: "#d6ac5c",
    mint: "#8dab92",
    frost: "#c5d8d7",
    glow: "#ffdc9a",
  }).map(([name, hex]) => [name, new T.Color(hex)]),
);

const looks = new Map();
/** The district's id with its accent and trim as colours. */
export function lookAt(x, z) {
  const { id, accent, trim } = themeAt(x, z);
  const key = `${id} ${accent} ${trim}`;
  if (!looks.has(key))
    looks.set(key, { id, accent: new T.Color(accent), trim: new T.Color(trim) });
  return looks.get(key);
}

const rect = (u, v, w, d) => [
  [u - w / 2, v - d / 2],
  [u + w / 2, v - d / 2],
  [u + w / 2, v + d / 2],
  [u - w / 2, v + d / 2],
];

/** A stone tub with a clipped shrub. */
function planter(p) {
  p.box(0, 0, 0.95, 0.95, 0, 0.5, C.stone, C.leaf);
  p.box(0, 0, 0.7, 0.7, 0.5, 0.85, C.leaf);
  p.roof(0, 0, 0.5, 0.85, 1.15, 6, C.leaf);
}
/** Two bands of colour to crawl or walk through, spanning u. */
function arch(p, r, outer, inner) {
  const steps = 5;
  [[r, outer], [r - 0.32, inner]].forEach(([size, color]) => {
    const at = (i) => {
      const t = (i * Math.PI) / steps;
      return [Math.cos(t) * size, Math.sin(t) * size * 1.25, 0];
    };
    for (let i = 0; i < steps; i++) p.bar(at(i), at(i + 1), 0.34, color);
  });
}
/** A seat under a small roof beside a pitch, `deep` metres from back to front. */
/**
 * The bench of a team in its `color`, `deep` metres from front to back with its shelter(). Its
 * `back` is on the side of +v, or of -v if that is -1.
 */
function dugout(p, deep, color, compact, back = 1) {
  p.box(0, back * deep * 0.12, 4.6, deep * (compact ? 0.55 : 0.3), 0, 0.5, color);
  if (!compact) p.box(0, back * deep * 0.29, 4.6, 0.08, 0.5, 0.95, color);
}
/** Frosted panes in a frame behind and above a dugout(). */
function shelter(p, deep, color, back = 1) {
  const [front, rear] = [(-back * deep) / 2, (back * deep) / 2],
    [high, low] = [2.25, 1.95];
  const pane = (corners) => [false, true].forEach((under) => p.slope(corners, C.frost, under));
  pane([[-2.5, high, front], [2.5, high, front], [2.5, low, rear], [-2.5, low, rear]]);
  pane([[-2.5, 0.25, rear], [2.5, 0.25, rear], [2.5, low, rear], [-2.5, low, rear]]);
  for (const u of [-2.5, 2.5]) {
    pane([[u, 0.25, front * 0.3], [u, 0.25, rear], [u, low, rear], [u, (high + low) / 2, front * 0.3]]);
    for (const [v, top] of [[front, high], [rear, low]]) p.box(u, v, 0.08, 0.08, 0, top, C.steel);
  }
  for (const u of [-2.5, 0, 2.5]) p.bar([u, high + 0.03, front], [u, low + 0.03, rear], 0.07, C.steel);
  p.bar([-2.55, high + 0.03, front], [2.55, high + 0.03, front], 0.1, color);
}
function scoreboard(p, { accent, trim }) {
  for (const u of [-1.6, 1.6]) p.box(u, 0, 0.18, 0.18, 0, 2, C.steel);
  p.box(0, 0, 4.4, 0.35, 2, 4, accent, trim);
  for (const u of [-1.1, 1.1]) p.box(u, 0, 1.3, 0.42, 2.5, 3.5, C.glow, C.dark, LIT);
}
function balls(p) {
  p.box(0, 0, 1.3, 0.45, 0, 0.35, C.dark);
  for (const [i, u] of [-0.4, 0, 0.4].entries())
    p.box(u, 0, 0.32, 0.32, 0.35, 0.67, [C.red, C.yellow, C.mint][i]);
}

/** One toy that tells the district, within 3 by 1.8 metres. */
export function districtToy(p, { id, accent, trim }) {
  if (id === "lake") {
    // A sailing boat.
    p.box(0, 0, 2.6, 1, 0.1, 0.7, accent, C.wood);
    p.box(0, 0, 0.14, 0.14, 0.7, 3, C.wood);
    for (const [u, color] of [[1.1, trim], [-0.9, C.white]]) {
      // Leaning a little, so that each side has its own light.
      const sail = [[u * 0.1, 0.9, 0.3], [u, 0.9, 0.3], [u * 0.1, 2.9, 0]];
      p.slope(sail, color);
      p.slope(sail, color, true);
    }
  } else if (id === "station" || id === "central") {
    // An engine with one carriage.
    p.box(-0.85, 0, 1.3, 1, 0.15, 0.95, accent);
    p.box(-0.55, 0, 0.7, 1, 0.95, 1.65, trim, accent);
    p.box(-1.2, 0, 0.26, 0.26, 0.95, 1.5, C.dark);
    p.box(0.75, 0, 1.4, 1, 0.15, 1.05, C.yellow, trim);
  } else if (id === "campus") {
    // Coloured pencils, points up.
    [[-0.9, 1.5, accent], [0, 2.2, trim], [0.9, 1.8, C.yellow]].forEach(([u, h, color]) => {
      p.box(u, 0, 0.5, 0.5, 0, h, color);
      p.roof(u, 0, 0.36, h, h + 0.6, 4, C.sand);
    });
  } else if (id === "nightmarket" || id === "market") {
    // A string of lanterns, lit at night.
    for (const u of [-1.4, 1.4]) p.box(u, 0, 0.16, 0.16, 0, 2.6, C.wood);
    p.bar([-1.4, 2.5, 0], [1.4, 2.5, 0], 0.1, C.dark);
    [accent, C.glow, trim].forEach((color, i) =>
      p.box((i - 1) * 0.85, 0, 0.5, 0.5, 1.75, 2.4, color, C.dark, LIT),
    );
  } else if (id === "roadside") {
    // A little car.
    for (const u of [-0.7, 0.7]) p.box(u, 0, 0.5, 1.3, 0, 0.5, C.dark);
    p.box(0, 0, 2.3, 1.1, 0.3, 0.9, accent);
    p.box(-0.15, 0, 1.2, 1, 0.9, 1.5, C.white, trim);
  } else {
    // Two toadstools.
    for (const [u, r, h, color] of [[-0.6, 0.85, 1.2, accent], [0.8, 0.6, 0.8, trim]]) {
      p.box(u, 0, 0.36, 0.36, 0, h, C.white);
      p.roof(u, 0, r, h, h + 0.7, 6, color);
    }
  }
}

/** Where the teams of a sport sit on `L` by `W` metres: [pen, depth, colour, back] of each. */
function benches(p, sport, L, W, { accent, trim }) {
  if (sport === "football") {
    const edge = Math.min(3, W * 0.05);
    if (edge < 0.8) return [];
    return [[-1, accent], [1, trim]].map(([side, color]) =>
      [p.move(side * L * 0.14, W / 2 - edge / 2), Math.min(1.6, edge * 0.8), color, 1]);
  }
  if (sport !== "baseball") return [];
  const base = Math.min(27.4, (Math.min(L, W) - 9) * 0.5),
    home = p.move(7 - L / 2, 7 - W / 2);
  return [
    [home.move(base * 0.7, -4.7), 1.6, accent, -1],
    [home.move(-4.7, base * 0.7, Math.PI / 2), 1.6, trim, 1],
  ];
}
/** The shelters over the benches of sportProps(). */
export function shelters(p, sport, L, W, look) {
  for (const [q, deep, color, back] of benches(p, sport, L, W, look)) shelter(q, deep, color, back);
}

/** Around the lines of a pitch of the given sport, never on its field of play. */
export function sportProps(p, sport, L, W, look, compact) {
  const { accent, trim } = look,
    seats = () => {
      for (const [q, deep, color, back] of benches(p, sport, L, W, look)) dugout(q, deep, color, compact, back);
    };
  if (sport === "football") {
    const edge = Math.min(3, W * 0.05),
      a = L / 2 - Math.min(3, L * 0.05),
      b = W / 2 - edge;
    if (edge < 0.8) return [];
    const props = [seats];
    if (compact) return props;
    props.push(
      () => {
        for (const u of [-a, a])
          for (const v of [-b, b]) {
            p.box(u, v, 0.14, 0.14, 0, 2, C.white);
            p.box(u - Math.sign(u) * 0.5, v, 0.9, 0.12, 1.3, 2, u * v > 0 ? accent : trim);
          }
      },
      () => scoreboard(p.move(0, edge / 2 - W / 2), look),
    );
    return props;
  }
  if (sport === "basketball") {
    const v = W / 2 - 0.5;
    const props = [
      () => {
        for (const [u, color] of [[-L * 0.2, accent], [L * 0.2, trim]])
          p.box(u, v, 3.6, 0.5, 0, 0.5, color);
      },
    ];
    if (!compact) props.push(() => balls(p.move(0, v)));
    return props;
  }
  if (sport === "tennis")
    // The umpire's high chair stands at the net.
    return [
      () => {
        p.box(1, 6.1, 0.8, 0.7, compact ? 0 : 1.5, 1.7, accent);
        if (compact) return;
        for (const u of [0.7, 1.3]) p.box(u, 6.1, 0.12, 0.6, 0, 1.5, C.white);
        p.box(1, 6.4, 0.8, 0.1, 1.7, 2.5, trim);
        balls(p.move(4, 6.1));
      },
    ];
  if (sport === "baseball") return [seats];
  if (sport === "track") {
    const band = Math.min(9.5, W * 0.16),
      v = (band - W) / 2,
      straight = (L - W) / 2;
    return [
      () => {
        // Hurdles across the back straight.
        for (const [i, k] of [-0.6, -0.2, 0.2, 0.6].entries()) {
          const u = k * straight;
          p.box(u, v, 0.18, band * 0.7, 0.8, 1.15, i % 2 ? trim : accent);
          if (!compact)
            for (const side of [-1, 1]) p.box(u, v + side * band * 0.33, 0.14, 0.14, 0, 0.8, C.white);
        }
      },
    ];
  }
  if (["small", "badminton", "volleyball", "jokgu"].includes(sport)) return [() => p.box(0, W / 2 - 0.4, 2.4, 0.5, 0, 0.5, accent)];
  return [];
}

/** An arch of leaves over each end of the short path of garden(). */
export const gardenProps = (p, W, compact) =>
  compact ? [] : [-1, 1].map((side) => () => arch(p.move(0, side * (W / 2 - 1.2)), 1.6, C.leaf, C.wood));

/** Tubs on the round terrace of a pavilion, between it and the edge. */
export const pavilionProps = (p, compact) => [
  () => {
    for (const [i, j] of compact ? [[-1, 1], [1, -1]] : [[-1, 1], [1, -1], [1, 1], [-1, -1]])
      planter(p.move(i * 3.25, j * 3.25));
  },
];

/** A chequered blanket with a basket, and a table under a parasol. */
export function picnic(p, L, W, look, compact) {
  const { accent, trim } = look,
    out = L * 0.25;
  const blanket = p.move(-out, 0);
  blanket.flat(rect(0, 0, 3, 2.4), 0.08, C.white);
  for (const [u, v] of [[-1, -0.8], [1, -0.8], [0, 0], [-1, 0.8], [1, 0.8]])
    blanket.flat(rect(u, v, 1, 0.8), 0.12, accent);
  blanket.box(0.95, 0.75, 0.7, 0.5, 0.1, 0.55, C.wood, C.yellow);
  const table = p.move(out, 0);
  table.box(0, 0, 1.9, 0.9, 0.6, 0.8, C.wood);
  table.box(0, 0, 0.14, 0.14, 0, 2.7, C.white);
  table.roof(0, 0, 1.7, 2.4, 3.2, compact ? 6 : 8, trim);
  if (compact) return;
  for (const v of [-0.95, 0.95]) table.box(0, v, 1.9, 0.4, 0, 0.42, accent);
  blanket.box(-0.7, 0.1, 0.4, 0.4, 0.1, 0.2, C.white, C.red);
  if (L >= 11) districtToy(p.move(0, 1.2 - W / 2), look);
}
