// A station for a small town: a low house with a gable, two platforms, a footbridge and a forecourt.
// Made up. It stands at each of the `stations` of a plan that has no model of its own, see town-sites.js:
//   station("솔여울", [0, -100])
// draw(b) works in metres around the place, as if the railway ran from west to east with the house and the
// forecourt to the south of it. `turn` turns all of it, in radians counterclockwise. maker/stations.mjs chooses
// it, and keeps the ground free: 138 m along the line, from 12 m behind it to 56 m before it.

import { canopy, footbridge, gardenSide, goodsSide, oldForecourt, oldHouse, oldLamps, PLATFORM_LAMPS } from "./european-station.js";
import { european } from "./theme.js";

const WHITE = 0xf1ede2,
  CREAM = 0xe2d6bf,
  STONE = 0xcfcabb,
  BAND = 0xb3ab9b,
  STEEL = 0x66757a,
  DARK = 0x35454c,
  GLASS = 0x86aeb8,
  GLASS_DARK = 0x4d6a76,
  ROOF = 0x9a5240,
  CANOPY = 0x557f86,
  TOWER = 0x86aeb8, // of the footbridge
  YELLOW = 0xe3bd52,
  WOOD = 0x9b7452,
  RIDGE = 0x7c3f31,
  FRAME = 0xf7f4ea,
  NAVY = 0x2f4a68;

/** Evenly spaced positions from -reach to reach. */
const spread = (reach, count) => Array.from({ length: count }, (_, i) => -reach + (2 * reach * i) / (count - 1));

const PLATFORM = 6.5, // metres from the middle of the line to that of a platform
  WIDE = 5,
  LONG = 132,
  BRIDGE = 34; // where the footbridge crosses

function platform(b, side, name) {
  const z = side * PLATFORM;
  b.box(0, 0.55, z, LONG, 1.1, WIDE, STONE);
  if (!european) b.box(0, 1.14, z - side * (WIDE / 2 - 0.7), LONG - 1, 0.08, 0.35, YELLOW, 0, true);
  // A long canopy at the house, a short one opposite. The posts of the old one leave the stairs of the footbridge free.
  const [from, to] = side > 0 ? [-32, european ? 20 : 26] : [-20, 20],
    [m, l] = [(from + to) / 2, to - from];
  if (european) canopy(b, from, to, z);
  else {
    b.box(m, 4.5, z, l, 0.25, WIDE - 0.4, WHITE);
    b.roof(m, 4.95, z, l, 0.65, WIDE - 0.2, CANOPY, { top: [l, 1] });
  }
  if (!european) for (const x of spread(l / 2 - 2, Math.round(l / 7))) b.box(m + x, 2.8, z, 0.3, 3.4, 0.3, STEEL, 0, true);
  for (const x of spread(l / 2 - 8, 4)) b.box(m + x, 1.55, z + side * 0.9, 2.6, 0.3, 0.7, WOOD, 0, true);
  for (const x of [-52, 48]) {
    b.box(x, 2.3, z + side * 1.4, 0.15, 2.4, 0.15, STEEL, 0, true);
    b.sign(x, 3.1, z + side * 1.25, 3.6, 0.9, name, side > 0 ? Math.PI : 0);
  }
  if (european) for (const x of PLATFORM_LAMPS) lamp(b, x, 1.1, z + side * 1.9);
  else for (const x of spread(LONG / 2 - 4, 9)) b.box(x, 3.2, z + side * 2.1, 0.14, 4.2, 0.14, STEEL, 0, true);
  for (const [x, turn] of [[-26, 0.4], [-9, 2.2], [3, 1.2], [14, 5]]) b.person(x + side * 3, 1.1, z + side * 0.6, turn);
}

function bridge(b) {
  // Two towers of stairs and lifts, and a glazed way between them.
  for (const side of [-1, 1]) {
    const z = side * (PLATFORM + 0.4);
    b.box(BRIDGE + 3.4, 4.6, z, 3.2, 7.4, 3.2, TOWER);
    b.box(BRIDGE + 3.4, 2.4, z + side * 1.64, 1.4, 2.2, 0.1, WHITE, 0, true, true);
    b.box(BRIDGE + 3.4, 8.5, z, 3.6, 0.4, 3.6, CANOPY);
    // The steps overlap, so that they read as one flight.
    for (let i = 0; i < 13; i++) b.box(BRIDGE - 2.1 - i * 0.8, 5.55 - i * 0.36, z, 0.86, 0.7, 2.4, STONE);
    b.box(BRIDGE - 2.2, 3.4, z, 0.4, 4.6, 0.4, STEEL, 0, true);
  }
  b.box(BRIDGE, 5.8, 0, 3.4, 0.4, 2 * PLATFORM + 3.6, STONE);
  b.box(BRIDGE, 7, 0, 3.2, 2, 2 * PLATFORM + 3.4, TOWER);
  for (const x of [-1.64, 1.64]) for (const z of spread(5.6, 5)) b.box(BRIDGE + x, 7.1, z, 0.1, 0.9, 1.5, WHITE, 0, true, true);
  b.roof(BRIDGE, 8.4, 0, 3.8, 0.7, 2 * PLATFORM + 4, CANOPY, { top: [0.8, 2 * PLATFORM + 4] });
}

/** A window with a frame, bars and a sill on a wall that looks to the side `way` along z. */
function pane(b, x, y, z, w, h, way) {
  b.box(x, y, z, w + 0.4, h + 0.36, 0.14, FRAME, 0, true);
  b.box(x, y, z + way * 0.06, w, h, 0.12, GLASS_DARK, 0, true, true);
  b.box(x, y, z + way * 0.12, 0.12, h, 0.1, FRAME, 0, true);
  b.box(x, y + h * 0.18, z + way * 0.12, w, 0.1, 0.1, FRAME, 0, true);
  b.box(x, y - h / 2 - 0.24, z + way * 0.14, w + 0.7, 0.16, 0.42, STONE, 0, true);
}

/** A round clock at ten past ten on a wall towards the south, `r` metres from its middle to the rim. */
function clock(b, y, z, r) {
  // Heights are drawn 1.65 times as large, so a round face is flatter in these metres.
  const flat = 1 / 1.65,
    SLICES = 21,
    disc = (size, deep, color, lit) => {
      // Slices from left to right, each as high as the disc is there.
      for (let i = 0; i < SLICES; i++) {
        const x = ((i + 0.5) / SLICES) * 2 - 1;
        b.box(x * size, y, z + deep, (2 * size) / SLICES + 0.01, 2 * size * flat * Math.sqrt(1 - x * x), 0.1, color, 0, true, lit);
      }
    };
  disc(r * 1.16, 0, RIDGE);
  disc(r, 0.06, FRAME, true);
  for (let i = 0; i < 4; i++) {
    const [s, c] = [Math.sin((i * Math.PI) / 2), Math.cos((i * Math.PI) / 2)];
    b.box(s * r * 0.8, y + c * r * 0.8 * flat, z + 0.14, 0.13, 0.13 * flat, 0.05, DARK, 0, true);
  }
  // A hand of small squares, as a box only turns around the vertical.
  for (const [turn, long] of [[-Math.PI / 3 + 0.09, 0.5], [Math.PI / 3, 0.72]])
    for (let k = 0; k <= 6; k++) b.box(Math.sin(turn) * long * r * (k / 6), y + Math.cos(turn) * long * r * (k / 6) * flat, z + 0.16, 0.17, 0.17 * flat, 0.05, DARK, 0, true);
}

function house(b, name) {
  const z = 19.5; // it stands behind the platform on the side of the town
  b.box(0, 0.3, z, 48, 0.6, 14, STONE);
  // Two low wings and a hall between them.
  for (const side of [-1, 1]) {
    b.box(side * 15, 2.6, z, 15, 4.2, 9.5, WHITE);
    b.roof(side * 15, 6.1, z, 16.4, 2.8, 11, ROOF, { top: [9, 0], tiled: true });
    b.box(side * 15, 7.55, z, 9.4, 0.3, 0.5, RIDGE);
    b.box(side * 15, 4.62, z, 16.5, 0.2, 11.1, FRAME, 0, true); // the gutter
    for (const x of spread(5, 3)) {
      for (const way of [-1, 1]) pane(b, side * 15 + x, 2.85, z + way * 4.8, 2, 1.7, way);
    }
    b.box(side * 15, 0.95, z, 15.1, 0.9, 9.6, CREAM, 0, true);
    // A flue of brick on each wing.
    b.box(side * 19, 7.2, z - 2.4, 1.1, 2.6, 1.1, RIDGE);
    b.box(side * 19, 8.6, z - 2.4, 1.4, 0.2, 1.4, STONE);
  }
  b.box(0, 4.6, z, 15, 8.2, 12, WHITE);
  b.box(0, 1.1, z, 15.12, 1.2, 12.12, CREAM, 0, true);
  b.roof(0, 11, z, 16.4, 4.6, 13.6, ROOF, { top: [0, 13.6], tiled: true });
  b.box(0, 13.35, z, 0.55, 0.3, 13.8, RIDGE);
  // The gable itself is plastered, a little within the edges of the roof.
  b.roof(0, 10.6, z + 6.82, 14.9, 3.94, 0.12, WHITE, { top: [0, 0.12], detail: true });
  // The gable is glazed and has the clock.
  b.box(0, 3, z + 6.05, 9.6, 4.2, 0.2, GLASS, 0, false, true);
  for (const x of [-3.2, 0, 3.2]) b.box(x, 3, z + 6.2, 0.22, 4.2, 0.14, STEEL, 0, true);
  clock(b, 10.3, z + 6.94, 1.25);
  for (const side of [-1, 1]) for (const way of [-1, 1]) pane(b, side * 6.1, 3.8, z + way * 6.02, 1.3, 2, way);
  b.sign(0, 7.35, z + 6.14, 7.6, 1.6, `${name}역`);
  // A porch over the doors.
  b.box(0, 5.5, z + 8.1, 12.4, 0.35, 4.4, NAVY);
  for (const x of [-5.6, 5.6]) b.box(x, 2.7, z + 9.9, 0.35, 5.4, 0.35, STEEL, 0, true);
}

/** A bench `long` metres long that looks along z. */
function bench(b, x, y, z, long) {
  b.box(x, y + 0.44, z, long, 0.1, 0.6, WOOD, 0, true);
  for (const side of [-1, 1]) {
    b.box(x + side * (long / 2 - 0.5), y + 0.2, z, 0.12, 0.4, 0.5, DARK, 0, true);
    b.box(x + side * (long / 2 - 0.06), y + 0.6, z, 0.08, 0.26, 0.56, DARK, 0, true);
  }
}

/** A post with a lantern under a small roof. */
function lamp(b, x, y, z) {
  b.cylinder(x, y + 0.25, z, 0.2, 0.28, 0.5, DARK, 8, true);
  b.cylinder(x, y + 1.9, z, 0.07, 0.1, 3.4, DARK, 6);
  b.box(x, y + 3.8, z, 0.44, 0.5, 0.44, 0xffe9bd, 0, false, true);
  b.roof(x, y + 4.17, z, 0.8, 0.24, 0.8, DARK, { top: [0.12, 0.12] });
}

/**
 * The top of the forecourt. With LIFT, by which the whole station stands above the ground, it is as low as the pavement of the
 * street where the ground is level, so that everybody can walk onto it. Steps lead up to the house.
 */
const COURT = 0.02,
  LIFT = 0.0012; // map units, 0.11 m

function forecourt(b) {
  const y = COURT,
    flat = (x, z, w, d, color, up = 0.02) => b.box(x, y + up / 2, z, w, up, d, color, 0, true);
  b.paving(0, y - 0.12, 40.7, 74, 0.24, 28.6); // from the foot of the house on
  // Bands of granite part the pavers.
  for (const x of [-36.6, -12.4, 12.4, 36.6]) flat(x, 40.7, 0.8, 28.6, BAND);
  for (const z of [31.4, 54.6]) flat(0, z, 74, 0.8, BAND, 0.024);
  for (let i = 1; i < 4; i++) b.box(0, (y + 0.6 - i * 0.145) / 2, 26.5 + (i * 0.4) / 2, 13 + i * 0.8, 0.6 - i * 0.145 - y, i * 0.4, STONE);
  // The yellow blocks that the blind follow, from the street around the basin to the doors.
  for (const [x, z, w, d] of [[6.6, 42.9, 0.6, 22.6], [5, 31.9, 3.8, 0.6], [3.4, 29.9, 0.6, 4.4]]) flat(x, z, w, d, YELLOW, 0.05);
  for (const x of [-24, 24]) {
    b.box(x, y + 0.3, 41, 15, 0.6, 7, STONE);
    b.box(x, y + 0.64, 41, 15.3, 0.1, 7.3, BAND, 0, true);
    b.box(x, y + 0.7, 41, 14, 0.1, 6, 0x6d8a4c);
    for (const dx of [-4.4, 0, 4.4]) b.tree(x + dx, y + 0.72, 41, 2.5);
    for (let i = 0; i < 12; i++) b.shrub(x - 6 + (i % 6) * 2.4, y + 0.72, 41 + (i < 6 ? -2.2 : 2.2), 0.6, 0.6);
    for (const dz of [-4.4, 4.4]) for (const dx of [-3.4, 3.4]) bench(b, x + dx, y, 41 + dz, 2.4);
    for (const z of [33.6, 52.4]) lamp(b, x * 0.6, y, z);
    lamp(b, x * 1.46, y, 41);
  }
  // A round basin with a stone in the shape of a sail.
  b.cylinder(0, y + 0.38, 42, 4.6, 4.9, 0.9, STONE, 24);
  b.cylinder(0, y + 0.86, 42, 4.1, 4.1, 0.1, 0x6fa7ad, 24, true);
  b.roof(0, y + 3.28, 42, 2.8, 5.2, 0.8, 0xb9b4a6, { top: [0.3, 0.3] });
  for (const [x, z, turn] of [[-11, 38, 1], [-9.6, 38.6, 4], [8.4, 35, 3], [13, 47, 0.4], [-14, 48, 2], [3, 34, 6]]) b.person(x, y, z, turn);
  // A long bed with trees right behind the platform, on both sides of the house.
  for (const side of [-1, 1]) {
    b.box(side * 47, 0.25, 11, 36, 0.5, 3.4, STONE);
    b.box(side * 47, 0.52, 11, 35.4, 0.1, 2.8, 0x6d8a4c);
    for (let i = 0; i < 5; i++) b.tree(side * (32.5 + i * 7.25), 0.5, 11.2, 2);
    for (let i = 0; i < 16; i++) if (i % 4 !== 1) b.shrub(side * (30.4 + i * 2.2), 0.55, 11.2, 0.8, 0.8);
  }
}

/** A bicycle on its stand, turned by `turn` from the line across the row, so that its side is seen. */
function bicycle(b, x, y, z, color, turn) {
  // Heights are drawn 1.65 times as large, so a round wheel is flatter in these metres.
  const [u, v] = [Math.sin(turn), Math.cos(turn)],
    at = (s, up) => [x + u * s, y + up, z + v * s],
    bar = (points, wide, tall, tone) => b.ridge(points.map((q) => at(...q)), wide, tall, tone, true),
    [hub, r] = [0.23, 0.34];
  for (const s of [-0.54, 0.54]) {
    const rim = Array.from({ length: 7 }, (_, i) => [s + r * Math.cos((i * Math.PI) / 3), hub - 0.03 + (r / 1.65) * Math.sin((i * Math.PI) / 3)]);
    bar(rim, 0.05, 0.05, DARK);
  }
  bar([[-0.54, hub], [-0.2, 0.5], [0.4, 0.5], [0.54, hub]], 0.08, 0.06, color);
  bar([[-0.2, 0.5], [0, hub], [0.4, 0.5]], 0.08, 0.06, color);
  // A box() goes on down to the ground, so what is up in the air is a bar as well.
  bar([[-0.4, 0.57], [-0.1, 0.57]], 0.18, 0.06, DARK);
  bar([[0.5, 0.5], [0.76, 0.5]], 0.32, 0.14, CREAM); // its basket
  const [hx, hy, hz] = at(0.42, 0.62);
  b.ridge([-0.27, 0.27].map((o) => [hx + v * o, hy, hz - u * o]), 0.07, 0.05, STEEL, true);
}

const BIKES = [0x4f86ad, 0xb5533f, 0x6f9a4a, 0xd9d6cb, 0xd19a3f];
/** Bicycles below a roof, a booth with coffee and tables beside it. `m` is the middle, in metres along the line. */
function shelterSide(b, m) {
  const y = COURT;
  for (const z of [30, 37.5]) {
    b.box(m, y + 0.03, z, 16.8, 0.06, 3.2, BAND, 0, true);
    for (const x of spread(8, 4)) b.box(m + x, 1.4, z - 1.3, 0.16, 2.8, 0.16, STEEL);
    b.box(m, 2.85, z - 0.1, 16.8, 0.14, 3, CANOPY);
    b.box(m, 2.72, z + 1.35, 16.8, 0.22, 0.12, WHITE, 0, true);
    // They stand at a slant, as wide as a hand is from the next.
    for (let i = 0; i < 14; i++) {
      const x = m - 7.4 + i * 1.14;
      if (i % 2 === 0) {
        for (const dz of [-0.75, -0.25]) b.box(x + 0.57, y + 0.25, z + dz, 0.05, 0.5, 0.05, STEEL, 0, true);
        b.ridge([[x + 0.57, y + 0.5, z - 0.78], [x + 0.57, y + 0.5, z - 0.22]], 0.05, 0.05, STEEL, true);
      }
      if ((i * 7 + z) % 11 < 7) bicycle(b, x, y, z, BIKES[(i * 3 + Math.floor(z)) % BIKES.length], 0.62);
    }
  }
  // The booth looks at the square.
  const side = m > 0 ? -1 : 1,
    z = 47.6,
    x = m - side * 3;
  b.box(x, 1.45, z, 4.4, 2.9, 3.6, 0xe5ddca);
  b.box(x, 0.45, z, 4.5, 0.9, 3.7, 0x5d7a72, 0, true);
  b.box(x, 3, z, 5.2, 0.24, 4.4, 0x5d7a72);
  b.box(x, 1.75, z + 1.82, 3.4, 1.2, 0.1, GLASS_DARK, 0, true, true);
  b.box(x, 1.08, z + 2, 3.8, 0.1, 0.5, WOOD, 0, true);
  b.sign(x, 2.6, z + 1.88, 2.4, 0.5, "커피");
  b.person(x - 1.1, y, z + 3.3, Math.PI);
  for (const [dx, dz] of [[6, -1.4], [8.6, 1.8], [11, -1]]) {
    const [u, v] = [x + side * dx, z + dz];
    b.cylinder(u, y + 0.36, v, 0.06, 0.2, 0.7, DARK, 6, true);
    b.cylinder(u, y + 0.72, v, 0.5, 0.5, 0.06, WHITE, 12, true);
    b.cylinder(u, y + 1.4, v, 0.04, 0.04, 1.4, STEEL, 5, true);
    b.cylinder(u, y + 2.2, v, 0.08, 1.35, 0.34, dx > 8 ? 0xc77f5a : 0xe9e1cd, 8);
    for (const [cx, cz] of [[0.9, 0.2], [-0.9, -0.2]]) b.box(u + cx, y + 0.24, v + cz, 0.42, 0.42, 0.42, WOOD, 0, true);
  }
}
/** Trees in round benches, where one waits in the shade, and a board with a map of the town. */
function groveSide(b, m) {
  const y = COURT;
  for (const [i, dx] of [-8.4, 0, 8.4].entries())
    for (const [k, z] of [29.6, 38.4, 47.2].entries()) {
      const x = m + dx;
      b.cylinder(x, y + 0.24, z, 1.75, 1.75, 0.44, STONE, 12);
      b.cylinder(x, y + 0.5, z, 1.95, 1.95, 0.09, WOOD, 12, true);
      b.cylinder(x, y + 0.56, z, 1.15, 1.15, 0.06, 0x6d8a4c, 12, true);
      b.tree(x, y + 0.5, z, 2.5 + 0.25 * ((i * 2 + k) % 3));
    }
  for (const [dx, z] of [[-4.2, 34], [4.2, 34], [-4.2, 42.8], [4.2, 42.8]]) lamp(b, m + dx, y, z);
  for (const [dx, z, turn] of [[-6, 32.6, 2], [2.3, 40.4, 0.6], [10.8, 45, 4]]) b.person(m + dx, y, z, turn);
  const side = m > 0 ? -1 : 1,
    x = m + side * 13;
  for (const dx of [-1.5, 1.5]) b.box(x + dx, 1.2, 50.6, 0.14, 2.4, 0.14, STEEL, 0, true);
  b.box(x, 1.55, 50.6, 3.2, 1.4, 0.16, NAVY, 0, true);
  b.sign(x, 2.05, 50.7, 2.8, 0.4, "관광안내도");
  b.box(x, 1.35, 50.7, 2.8, 0.85, 0.06, 0xdfe6d6, 0, true);
  b.box(x + 0.3, 1.3, 50.74, 1.7, 0.2, 0.02, 0x7fb0c0, 0, true);
}

/** A builder whose parts are all turned around the place of the model. */
function turnedBy(b, turn) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)],
    at = (x, z) => [x * c + z * s, z * c - x * s],
    put = (kind) => (x, y, z, ...rest) => {
      const [u, v] = at(x, z);
      return b[kind](u, y, v, ...rest);
    },
    // What comes after the place and the size of these is the colour or the text, and then the angle.
    angled = (kind, sizes) => (x, y, z, ...rest) => {
      const [u, v] = at(x, z);
      rest[sizes] = (rest[sizes] ?? 0) + turn;
      return b[kind](u, y, v, ...rest);
    };
  return {
    seated: angled("seated", 0), box: angled("box", 4), beam: angled("beam", 4), paving: angled("paving", 3), sign: angled("sign", 3), person: angled("person", 0), car: angled("car", 0), tree: put("tree"), shrub: put("shrub"),
    roof(x, y, z, width, height, depth, color, more = {}) {
      put("roof")(x, y, z, width, height, depth, color, { ...more, yaw: (more.yaw ?? 0) + turn });
    },
    cylinder(x, y, z, top, bottom, height, color, segments, detail, lit, tiled, own = 0) {
      put("cylinder")(x, y, z, top, bottom, height, color, segments, detail, lit, tiled, own + turn);
    },
    ridge(points, ...rest) {
      b.ridge(points.map(([x, y, z]) => { const [u, v] = at(x, z); return [u, y, v]; }), ...rest);
    },
  };
}

export const station = (told, [x, z], turn = 0) => {
  const name = told.replace(/(.)역$/, "$1"), // the house adds it by itself
    [c, s] = [Math.cos(turn), Math.sin(turn)],
    ground = [[-69, -11.5], [69, -11.5], [69, 56], [-69, 56]].map(([u, v]) => [(x + u * c + v * s) / 150, (z + v * c - u * s) / 150]),
    ends = (k) => [Math.min(...ground.map((q) => q[k])), Math.max(...ground.map((q) => q[k]))];
  return {
  key: "station",
  x: x / 150,
  z: z / 150,
  station: true,
  clearance: LIFT,
  box: [...ends(0), ...ends(1)],
  lot: ground,
  lamps: european ? oldLamps(PLATFORM + 1.9).map(([u, v]) => [u * c + v * s, v * c - u * s]) : [],
  draw(to) {
    const b = turn ? turnedBy(to, turn) : to;
    platform(b, 1, name);
    platform(b, -1, name);
    if (european) {
      footbridge(b, BRIDGE, PLATFORM + 0.4);
      oldHouse(b, name, clock);
      oldForecourt(b, COURT);
      goodsSide(b, -50, COURT);
      gardenSide(b, COURT);
      return;
    }
    bridge(b);
    house(b, name);
    forecourt(b);
    shelterSide(b, -50);
    groveSide(b, 53);
  },
  };
};
