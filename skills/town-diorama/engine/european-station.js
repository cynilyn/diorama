// The station of an old European town, in place of the house and the forecourt of small-station.js: a hall of brick with
// tall round-headed windows and a clock, iron canopies, a footbridge of iron, and cabs that wait on the setts. Made up.
// Metres as there: the railway runs from west to east, the house and the forecourt lie to the south of it.
import { cab, lantern, table } from "./european-landmarks.js";
import { southern } from "./theme.js";

// Coloured plaster under clay tiles in the south.
const BRICK = southern ? 0xd8a868 : 0xa75a42,
  DEEP = southern ? 0xc58f55 : 0x8d4836,
  ROOF = southern ? 0xb5694a : 0x4f565c,
  STONE = 0xcdbf9f,
  PLINTH = 0x9d9280,
  SLATE = 0x4f565c,
  IRON = 0x33443d,
  GLASS = 0x8fa9a6,
  DARK = 0x2c373e,
  WHITE = 0xf1ecdf,
  WOOD = 0x6f4b34,
  GRASS = 0x6d8a4c;
/** Where the lanterns of the forecourt and of the garden stand, in metres from the middle of the station. */
const COURTYARD = [-13, 13].flatMap((x) => [32.5, 42, 52].map((z) => [x, z])),
  GARDEN = 53,
  ARBOUR = [31, 47].map((z) => [GARDEN - 12, z]);
/** The same of the platforms: where no canopy is. */
export const PLATFORM_LAMPS = [-64, -48, 48, 64];
/** All of them, for the light below. */
export const oldLamps = (z) => [...COURTYARD, ...ARBOUR, ...[-z, z].flatMap((at) => PLATFORM_LAMPS.map((x) => [x, at]))];
const spread = (reach, count) => Array.from({ length: count }, (_, i) => -reach + (2 * reach * i) / (count - 1));

/** A canopy on iron posts with brackets, over a platform whose middle is at z. */
export function canopy(b, from, to, z) {
  const [m, l] = [(from + to) / 2, to - from];
  b.roof(m, 5.15, z, l, 0.8, 5.2, SLATE, { top: [l, 0.3] });
  for (const t of [-2.55, 2.55]) b.box(m, 4.62, z + t, l, 0.3, 0.08, WHITE, 0, true); // boards along the eaves
  for (const x of spread(l / 2 - 1.5, Math.round(l / 6))) {
    b.cylinder(m + x, 2.9, z, 0.11, 0.16, 3.6, IRON, 8);
    for (const way of [-1, 1]) b.ridge([[m + x, 3.7, z], [m + x, 4.55, z + way * 1.7]], 0.1, 0.12, IRON, true);
  }
}

/** The way over the tracks: steps of iron, and rails with crosses. */
export function footbridge(b, x, reach) {
  for (const side of [-1, 1]) {
    const z = side * reach;
    for (let i = 0; i < 13; i++) b.box(x - 2.1 - i * 0.8, 5.55 - i * 0.36, z, 0.86, 0.14, 2.2, IRON);
    for (const t of [-1.1, 1.1]) b.ridge([[x - 1.6, 6.7, z + t], [x - 11.9, 2.1, z + t]], 0.1, 0.12, IRON);
    for (const [u, t] of [[-1.5, -1], [-1.5, 1], [1.5, -1], [1.5, 1]]) b.box(x + u, 3.3, z + t, 0.22, 4.6, 0.22, IRON);
  }
  b.box(x, 5.7, 0, 3.2, 0.24, 2 * reach + 2.4, IRON);
  for (const u of [-1.55, 1.55]) {
    for (const y of [5.95, 6.95]) b.box(x + u, y, 0, 0.12, 0.12, 2 * reach + 2.4, IRON);
    const count = 8,
      step = (2 * reach + 2.4) / count;
    for (let i = 0; i < count; i++) {
      const z = -reach - 1.2 + i * step;
      for (const [y0, y1] of [[5.92, 6.88], [6.88, 5.92]]) b.ridge([[x + u, y0, z], [x + u, y1, z + step]], 0.07, 0.07, IRON, true);
    }
  }
}

/** A window or a door with a round head on a wall that looks to `way` along z. */
function arch(b, x, y, z, w, h, way, color = DARK) {
  b.box(x, y, z, w + 0.5, h, 0.14, STONE, 0, true);
  b.box(x, y, z + way * 0.06, w, h, 0.14, color, 0, true, color === DARK);
  [[0.9, 0.12], [0.7, 0.3], [0.4, 0.42]].forEach(([part, up]) => {
    b.box(x, y + h / 2 + up * w * 0.62, z, w * part + 0.5, 0.26, 0.14, STONE, 0, true);
    b.box(x, y + h / 2 + up * w * 0.62 - 0.12, z + way * 0.06, w * part, 0.26, 0.14, color, 0, true, color === DARK);
  });
  if (color !== DARK) return;
  b.box(x, y + 0.15, z + way * 0.13, 0.1, h + 0.3, 0.06, WHITE, 0, true);
  b.box(x, y + h * 0.25, z + way * 0.13, w, 0.1, 0.06, WHITE, 0, true);
  b.box(x, y - h / 2 - 0.1, z + way * 0.12, w + 0.6, 0.18, 0.34, STONE, 0, true);
}

export function oldHouse(b, name, clock) {
  const z = 19.5;
  b.box(0, 0.3, z, 48, 0.6, 14, PLINTH);
  for (const side of [-1, 1]) {
    const x = side * 15.5;
    b.box(x, 3.1, z, 16, 5.2, 9.5, BRICK);
    b.box(x, 1, z, 16.2, 0.8, 9.7, PLINTH, 0, true);
    b.box(x, 5.55, z, 16.4, 0.4, 9.9, STONE, 0, true);
    b.roof(x, 7.1, z, 17, 2.8, 10.8, ROOF, { top: [10, 0], tiled: true });
    for (const u of [-5.4, -1.8, 1.8, 5.4]) for (const way of [-1, 1]) arch(b, x + u, 2.8, z + way * 4.78, 1.4, 1.9, way);
    for (const u of [-7.8, 7.8]) for (const way of [-1, 1]) b.box(x + u, 3, z + way * 4.72, 0.7, 4.8, 0.3, STONE, 0, true);
    b.box(side * 20, 8.4, z - 2, 1.1, 2.4, 1.1, DEEP);
    b.box(side * 20, 9.7, z - 2, 1.4, 0.24, 1.4, STONE);
  }
  // The hall is higher, and turns its gable to the town and to the trains.
  b.box(0, 4.7, z, 15, 8.4, 12, BRICK);
  b.box(0, 1, z, 15.2, 0.8, 12.2, PLINTH, 0, true);
  b.box(0, 8.75, z, 15.4, 0.4, 12.4, STONE, 0, true);
  b.roof(0, 11.2, z, 16, 4.6, 13.2, ROOF, { top: [0, 13.2], tiled: true });
  for (const way of [-1, 1]) {
    b.roof(0, 10.95, z + way * 6.63, 15, 4.1, 0.12, BRICK, { top: [0, 0.12], detail: true });
    for (const x of [-7.3, 7.3]) b.box(x, 4.7, z + way * 5.95, 0.8, 8, 0.4, STONE, 0, true);
    for (const x of [-4, 0, 4]) {
      arch(b, x, 2.35, z + way * 6.04, 2, 2.9, way, WOOD);
      b.box(x, 2.9, z + way * 6.18, 1.4, 1.3, 0.06, DARK, 0, true, true);
      arch(b, x, 6.75, z + way * 6.04, 1.7, 1.3, way);
    }
  }
  clock(b, 11, z + 6.76, 1.2);
  b.box(0, 5.35, z + 6.1, 9.4, 1, 0.16, IRON, 0, true);
  b.sign(0, 5.35, z + 6.22, 8.4, 0.8, name);
  // A turret with a bell on the ridge.
  b.box(0, 13.9, z, 1.5, 1.7, 1.5, WHITE);
  for (const yaw of [0, Math.PI / 2]) b.box(0, 14, z, 0.8, 0.9, 1.56, DARK, yaw, true);
  b.roof(0, 15.7, z, 2, 1.9, 2, SLATE, { top: [0, 0] });
}

/** The setts before the house, a fountain in a bed, cabs and those who wait. `y` is their level. */
export function oldForecourt(b, y) {
  b.paving(0, y - 0.12, 40.7, 74, 0.24, 28.6);
  for (let i = 1; i < 4; i++) b.box(0, (y + 0.6 - i * 0.145) / 2, 26.5 + (i * 0.4) / 2, 13 + i * 0.8, 0.6 - i * 0.145 - y, i * 0.4, STONE);
  // A round bed with a fountain, around which the cabs turn.
  b.cylinder(0, y + 0.14, 42, 7, 7, 0.28, PLINTH, 28);
  b.cylinder(0, y + 0.22, 42, 6.6, 6.6, 0.2, GRASS, 28, true);
  b.cylinder(0, y + 0.45, 42, 2.8, 3, 0.7, STONE, 12);
  b.cylinder(0, y + 0.82, 42, 2.5, 2.5, 0.08, 0x6f9fae, 12, true);
  b.cylinder(0, y + 1.5, 42, 0.25, 0.4, 2, STONE, 8);
  b.cylinder(0, y + 2.5, 42, 1, 0.3, 0.3, STONE, 12);
  b.cylinder(0, y + 3, 42, 0.1, 0.24, 0.8, STONE, 8, true);
  for (let i = 0; i < 12; i++) b.shrub(4.9 * Math.sin((i * Math.PI) / 6), y + 0.3, 42 + 4.9 * Math.cos((i * Math.PI) / 6), 0.5, 0.45);
  for (const [x, z] of COURTYARD) lantern(b, x, z);
  cab(b, -19, 35, 0, 0x4a3022, 0x2f4a3b, 0x7a3a2c);
  cab(b, -12, 35, 0, 0x2f2620, 0x6a2f27, 0x36506a);
  cab(b, 14, 35, 0, 0x6b4630, 0x2c3e55, 0x5e6a3a);
  for (const side of [-1, 1]) {
    for (const x of [24, 32]) for (const z of [41, 50]) {
      b.box(side * x, y + 0.02, z, 1.9, 0.05, 1.9, 0x6a5238, 0, true);
      b.tree(side * x, y, z, 2.7);
    }
    for (const x of [19.5, 28]) for (const [s, h, d] of [[0, 0.44, 0.5], [0.24, 0.78, 0.08]]) b.box(side * x, y + h, 45.4 + s, 2.2, 0.09, d, WOOD, 0, true);
    for (const x of [18.7, 20.3, 27.2, 28.8]) b.box(side * x, y + 0.22, 45.4, 0.1, 0.44, 0.5, IRON, 0, true);
    // Beds behind the platform, on both sides of the house.
    b.box(side * 47, 0.25, 11, 36, 0.5, 3.4, STONE);
    b.box(side * 47, 0.52, 11, 35.4, 0.1, 2.8, GRASS);
    for (let i = 0; i < 5; i++) b.tree(side * (32.5 + i * 7.25), 0.5, 11.2, 2);
    for (let i = 0; i < 16; i++) if (i % 4 !== 1) b.shrub(side * (30.4 + i * 2.2), 0.55, 11.2, 0.8, 0.8);
  }
  for (const [x, z, turn] of [[-3, 31, 0], [2.4, 30.6, 3.4], [-9.4, 37.6, 2.4], [9.4, 46, 1], [-10, 49, 5], [17, 39, 3.2]]) b.person(x, y, z, turn);
}

/** Goods that wait for a train at one side: a shed of brick with a wide door, chests and barrels. */
export function goodsSide(b, m, y) {
  b.box(m, 2.4, 33, 16, 4.8, 8, BRICK);
  b.box(m, 0.4, 33, 16.3, 0.8, 8.3, PLINTH, 0, true);
  b.roof(m, 6, 33, 17.4, 2.5, 9.6, ROOF, { top: [17.4, 0], tiled: true });
  for (const side of [-1, 1]) b.roof(m + side * 8.02, 5.85, 33, 0.12, 2.1, 8, BRICK, { top: [0.12, 0], detail: true });
  for (const x of [-4.2, 4.2]) b.box(m + x, 2, 37.05, 3.2, 3.4, 0.16, WOOD, 0, true);
  for (const x of [-7.2, 0, 7.2]) b.box(m + x, 2.5, 37.04, 0.6, 4.4, 0.2, STONE, 0, true);
  for (const [x, z, w, h] of [[-3, 39.6, 1.2, 0.8], [-1.6, 39.9, 0.9, 0.6], [-2.8, 39.6, 0.8, 1.3], [5, 40, 1.4, 0.7]]) b.box(m + x, y + h / 2, z, w, h, 0.9, 0x8a6748, 0.2 * x);
  for (const [x, z] of [[1.4, 39.8], [2.2, 39.6], [1.9, 40.4]]) b.cylinder(m + x, y + 0.45, z, 0.32, 0.32, 0.9, 0x7a5236, 10);
  b.person(m + 3.4, y, 40.6, 2.6);
  for (const x of [-9, 9]) b.tree(m + x, y, 48, 2.8);
}

/** Tables under chestnuts at the other side. */
export function gardenSide(b, y) {
  const m = GARDEN;
  b.paving(m, y - 0.12, 39, 26, 0.24, 24);
  for (const [i, dx] of [-8.4, 0, 8.4].entries()) for (const [k, z] of [30, 39, 48].entries()) {
    b.box(m + dx, y + 0.02, z, 1.9, 0.05, 1.9, 0x6a5238, 0, true);
    b.tree(m + dx, y, z, 2.6 + 0.25 * ((i * 2 + k) % 3));
  }
  for (const [i, [dx, z]] of [[-4.2, 34.5], [4.2, 34.5], [-4.2, 43.5], [4.2, 43.5]].entries()) table(b, m + dx, z, i % 2 ? 0xa8433a : 0xe3dcc8, 1 + (i % 3), i);
  for (const [x, z] of ARBOUR) lantern(b, x, z);
}
