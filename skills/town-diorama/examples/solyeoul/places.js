// What was modelled by hand for Solyeoul: a country station and the yard of the five-day market. All of
// it is made up. draw(b) works in metres around the place, +x east, +z south.
export * from "#engine/blank/places.js";

const M = 1 / 150;
const WHITE = 0xf1ede2, STONE = 0xcfcabb, ROOF = 0x55707a, STEEL = 0x66757a, DARK = 0x35454c, YELLOW = 0xe3bd52, WOOD = 0x9b7452, PAVING = 0xddd3bf, WALK = 0xc9b79a, SOIL = 0x6b5139, BULB = 0xffe3a8;
/** What lies on the tables of the market: fruit, greens, fish, grain and dried things, and clothes. */
const GOODS = [[0xc9473a, 0xe0a13a, 0x8fae4c, 0xe2cf6a], [0x5f8a45, 0x86a957, 0xd8d6bc, 0xc96a3a], [0xaebcc2, 0x8fa2ab, 0xc98f7d, 0xd9dcd8], [0xc9a06a, 0xa9794a, 0xd9c08e, 0x8a5a3c], [0x4f7391, 0xb5533f, 0xe6dfd0, 0x7d4a6a]];
const AWNINGS = [0xc8553d, 0x3f7f8c, 0xe0b84a, 0x5d8a4f, 0xd98a3a, 0x7a5c99];

// Lamps on the square and before the house.
const LAMPS = [-57, -37, -23, 23, 37, 57].map((x) => [x, Math.abs(x) < 30 ? 35 : 26.5]);
/** The square on both sides of the station: trees in raised beds to sit on, a wisteria arbour, a clock and a map of the town. */
function square(b) {
  for (const side of [-1, 1]) {
    // A fence along the platform.
    b.box(side * 37, 0.95, 10.6, 38, 0.12, 0.12, STEEL);
    for (let x = 18; x <= 56; x += 3.8) b.box(side * x, 0.5, 10.6, 0.14, 1, 0.14, STEEL, 0, true);
    b.box(side * 47, 0.08, 23.5, 42, 0.16, 3.4, WALK);
    for (const z of [16, 31])
      for (let x = 32; x <= 62; x += 10) {
        const at = side * x;
        b.box(at, 0.3, z, 4.6, 0.6, 4.6, STONE);
        b.box(at, 0.62, z, 3.6, 0.06, 3.6, SOIL, 0, true);
        const seat = z < 23 ? 1 : -1; // towards the way
        b.box(at, 0.55, z + seat * 2.75, 4.2, 0.14, 0.8, WOOD, 0, true);
        for (const dx of [-1.6, 1.6]) b.box(at + dx, 0.24, z + seat * 2.75, 0.2, 0.48, 0.6, STEEL, 0, true);
        b.tree(at, 0.62, z, 2.3 + 0.25 * ((x + z) % 3));
        for (const [dx, dz] of [[-1.35, -1.35], [1.35, -1.35], [-1.35, 1.35], [1.35, 1.35]]) b.shrub(at + dx, 0.62, z + dz, 0.5, 0.8);
      }
  }
  for (const [x, z] of LAMPS) {
    b.box(x, 2.1, z, 0.18, 4.2, 0.18, DARK);
    b.box(x, 4.4, z, 0.6, 0.5, 0.6, WHITE, 0, false, true);
    b.box(x, 4.7, z, 0.8, 0.1, 0.8, DARK);
  }
  // The arbour stands over the way, green on top.
  for (const x of [-52, -47, -42]) for (const z of [21.4, 25.6]) b.box(x, 1.5, z, 0.3, 3, 0.3, STONE);
  for (const z of [21.4, 25.6]) b.beam(-47, 3.05, z, 11.6, 0.24, 0.24, WOOD);
  for (let x = -52.4; x <= -41.4; x += 1.2) b.beam(x, 3.28, 23.5, 0.16, 0.2, 5.6, WOOD);
  for (let x = -51.6; x <= -42; x += 1.6) for (const z of [21.8, 23.6, 25.4]) b.shrub(x + (z % 1), 3.3, z, 1.05, 0.5);
  for (const z of [22, 25]) b.box(-47, 0.55, z, 9, 0.14, 0.7, WOOD, 0, true);
  // The clock, with a face on all four sides, and the map.
  b.box(-28, 0.25, 26, 1.6, 0.5, 1.6, STONE);
  b.box(-28, 2.6, 26, 0.5, 4.6, 0.5, DARK);
  b.box(-28, 5.4, 26, 1.5, 1.5, 1.5, WHITE);
  b.roof(-28, 6.4, 26, 1.9, 0.5, 1.9, ROOF, { top: [0, 0] });
  for (const [dx, dz, wide, deep] of [[0, 0.78, 1, 0], [0, -0.78, 1, 0], [0.78, 0, 0, 1], [-0.78, 0, 0, 1]]) {
    const hand = (up, along, w, h) => b.box(-28 + dx + wide * along, 5.4 + up, 26 + dz + deep * along, wide ? w : 0.06, h, deep ? w : 0.06, DARK, 0, true);
    hand(0.22, 0, 0.1, 0.5);
    hand(0, 0.16, 0.36, 0.1);
  }
  for (const x of [26.4, 29.6]) b.box(x, 1.3, 26, 0.18, 2.6, 0.18, WOOD, 0, true);
  b.beam(28, 1.75, 26, 3.4, 1.5, 0.14, WHITE);
  b.box(28, 1.75, 26.1, 2.9, 1.1, 0.04, 0xa9c29a, 0, true);
  b.box(28.3, 1.6, 26.13, 0.35, 1.05, 0.04, 0x6fa8bd, 0.5, true);
  b.roof(28, 2.85, 26, 4, 0.5, 1.2, ROOF, { top: [4, 0] });
  for (const [x, z, turn] of [[28.6, 28, 3], [-30, 24, 1], [-38, 23, 5], [44, 24, 2], [45, 24.4, 2.2], [55, 23, 4.6]]) b.person(x, 0.16, z, turn);
}

const station = {
  key: "solyeoul-station", x: 0, z: -100 * M, station: true,
  box: [-70 * M, 70 * M, -112 * M, -62 * M],
  lamps: LAMPS,
  draw(b) {
    // Two platforms beside the tracks, with a canopy each.
    for (const side of [-1, 1]) {
      const z = side * 6.5;
      b.box(0, 0.55, z, 110, 1.1, 5, STONE);
      b.box(0, 1.14, z - side * 1.8, 109, 0.08, 0.35, YELLOW, 0, true);
      b.roof(0, 4.6, z, 40, 0.7, 5, ROOF, { top: [40, 1] });
      for (let x = -18; x <= 18; x += 6) b.box(x, 2.7, z, 0.3, 3.2, 0.3, STEEL, 0, true);
      b.sign(-34, 3, z, 3.6, 0.9, "솔여울", side > 0 ? Math.PI : 0);
    }
    // The house on the side of the town: a low hall with a gable.
    const z = 18;
    b.box(0, 0.3, z, 34, 0.6, 13, STONE);
    b.box(0, 2.8, z, 26, 4.4, 9, WHITE);
    b.roof(0, 6.6, z, 28, 3.2, 11, ROOF, { top: [28, 0] });
    b.box(0, 4.4, z + 2, 9, 7.6, 10, WHITE);
    b.roof(0, 9.8, z + 2, 10.4, 3.2, 11.4, ROOF, { top: [0, 11.4] });
    for (const x of [-9, -5.5, 5.5, 9]) b.box(x, 2.9, z + 4.6, 2.2, 2, 0.16, DARK, 0, true, true);
    b.box(0, 2.2, z + 7.05, 4.4, 3.2, 0.2, DARK, 0, false, true);
    b.sign(0, 6.6, z + 7.1, 6.5, 1.4, "솔여울역");
    // The forecourt.
    b.box(0, 0.1, 32, 50, 0.2, 14, PAVING);
    for (const x of [-20, -13, 13, 20]) b.tree(x, 0.2, 31, 2.4);
    for (const [x, zz, turn] of [[-4, 30, 1], [3, 33, 4], [6, 29, 2]]) b.person(x, 0.2, zz, turn);
    for (const x of [-10, 10]) b.box(x, 0.6, 28, 4, 0.3, 0.7, WOOD, 0, true);
    square(b);
  },
};

// The yard of the five-day market: rows of stalls under awnings and parasols, south of the hall.
const BULBS = [-4.2, 2.8, 9.8]; // where people walk before the tables
const fiveDay = {
  key: "five-day-market", x: -50 * M, z: 76 * M,
  box: [-86 * M, -14 * M, 64 * M, 88 * M],
  lamps: BULBS.flatMap((z) => [-27, -16, -5, 5, 16, 27].map((x) => [x, z])),
  draw(b) {
    b.box(0, 0.06, 0, 70, 0.12, 22, PAVING);
    // Strings of bulbs before each row, from post to post, a little lower in the middle of every span.
    for (const z of BULBS) {
      for (const x of [-33.5, -11.2, 11.2, 33.5]) b.box(x, 2, z, 0.12, 4, 0.12, STEEL, 0, true);
      for (let i = 0; i <= 88; i++) {
        const x = -33 + i * 0.75,
          k = (((x + 33.5) / 22.34) % 1) * 2 - 1, // from -1 at one post to 1 at the next
          y = 3.95 - 0.6 * (1 - k * k);
        b.box(x, y, z, 0.8, 0.09, 0.04, DARK, 0, true);
        if (i % 2 === 0) b.box(x, y - 0.16, z, 0.2, 0.24, 0.2, BULB, 0, false, true);
      }
    }
    let n = 0;
    for (const z of [-7, 0, 7])
      for (let x = -30; x <= 30; x += 6) {
        if (Math.abs(x) < 2) continue; // the way through the middle
        const colour = AWNINGS[n++ % AWNINGS.length];
        b.box(x, 0.5, z, 3.4, 0.8, 1.6, WOOD, 0, true); // the table
        // Heaps on the table, and boxes on the ground before it, where the awning does not hide them.
        const wares = GOODS[(n * 3 + (z + 7) / 7) % GOODS.length];
        for (let i = 0; i < 5; i++) {
          const heap = 0.12 + 0.1 * ((i * 7 + n) % 3);
          b.box(x - 1.32 + i * 0.66, 0.9 + heap / 2, z + 0.3, 0.56, heap, 0.9, wares[(i + n) % 4], 0, true);
          if ((i + n) % 5 === 0) continue;
          b.box(x - 1.32 + i * 0.66, 0.3, z + 1.2, 0.56, 0.36, 0.5, WOOD, 0, true);
          b.box(x - 1.32 + i * 0.66, 0.51, z + 1.2, 0.48, 0.08, 0.42, wares[(i * 2 + n) % 4], 0, true);
        }
        for (const dx of [-1.9, 1.9]) b.box(x + dx, 1.3, z, 0.1, 2.6, 0.1, STEEL, 0, true);
        if (n % 3) b.roof(x, 2.9, z, 4.6, 0.7, 3.2, colour, { top: [4.6, 0.4] });
        else b.roof(x, 3, z, 4.2, 1, 4.2, colour, { top: [0, 0] });
        if (n % 2) b.person(x + 0.6, 0.12, z + 2.1, n);
        if (n % 4 === 0) b.person(x - 1, 0.12, z - 1.7, n + 2);
      }
  },
};

export const sites = [station, fiveDay];
