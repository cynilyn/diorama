// A street market on the carriageway of a lane that runs north to south: two rows of stalls below
// striped sheets with an aisle between them, a gate at each end and lanterns over the aisle.
const M = 1 / 150;
const STEEL = 0x6d7a7c, WOOD = 0x9b7452, RED = 0xc8342a, GOLD = 0xf2c14e, BULB = 0xffe0a0, DARK = 0x2e3a3d;
const SHEETS = [[0xc93a31, 0xf4efe2], [0x2f6fa8, 0xf4efe2], [0x2e8468, 0xf4efe2], [0xd98c2f, 0xf6e3b4], [0xb8322c, 0xd8453a], [0x2b5f8c, 0x3c7fb4]];
const GOODS = [
  [0xd9462f, 0xe9a13a, 0x6fa23f, 0xf0cf55], // fruit
  [0xe7e1d2, 0x35516f, 0xc65b6b, 0x7fa9a0, 0xe4bd4d], // clothes
  [0xe88fa6, 0x5fa7cf, 0xf0d35c, 0x8e6bb0, 0xf5f2ea], // toys
  [0xb8542f, 0xd9a066, 0xefe2c4, 0x8b4a2f], // food
];
const GATE = 4.6; // metres from the middle of the lane to the posts of a gate, on the pavement
const part = (n) => n - Math.floor(n);

/** One stall, whose customers stand on the side of `way`, 1 for the east. */
function stall(b, way, n) {
  const own = part(n * 0.6180339), kind = Math.floor(own * GOODS.length), goods = GOODS[kind], [cloth, stripe] = SHEETS[Math.floor(part(own * 7.3) * SHEETS.length)],
    food = kind === 3, x = way * 0.1;
  for (const z of [-1.3, 1.3]) for (const u of [-0.8, 0.8]) b.box(u, 1.25, z, 0.07, 2.5, 0.07, STEEL, 0, true);
  // The sheet leans towards the aisle, in stripes.
  for (let k = 0; k < 7; k++) b.ridge([[-way * 1.05, 2.85, -1.29 + k * 0.43], [way * 1.35, 2.35, -1.29 + k * 0.43]], 0.435, 0.05, k % 2 ? stripe : cloth);
  b.beam(way * 1.36, 2.24, 0, 0.05, 0.24, 3.02, cloth);
  b.box(x, 0.45, 0, 1.45, 0.9, 2.5, food ? 0xb9bfbd : WOOD);
  if (food) {
    // A counter with pots that steam, and stools.
    for (const z of [-0.7, 0.1]) b.cylinder(x, 1.08, z, 0.26, 0.24, 0.34, 0x8f9896, 8, true);
    b.box(x, 1.02, 0.85, 0.9, 0.22, 0.5, goods[1], 0, true);
    for (const z of [-0.8, 0, 0.8]) b.cylinder(way * 1.15, 0.24, z, 0.17, 0.2, 0.48, RED, 8, true);
  } else for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
    // Rows of small goods, the back ones on a step.
    const pick = part(own * 13 + i * 0.37 + j * 0.71), high = 0.08 + 0.14 * pick, far = way > 0 ? 2 - j : j;
    b.box(x + (j - 1) * 0.46, 0.9 + high / 2 + far * 0.09, -1.02 + i * 0.41, 0.4, high + far * 0.18, 0.35, goods[Math.floor(i / 2 + j + own * 9) % goods.length], 0, true);
  }
  // What hangs at the back: shirts, bags and nets.
  if (kind === 1 || kind === 2) for (let i = 0; i < 5; i++) {
    const long = 0.5 + 0.35 * part(own * 5 + i * 0.43);
    b.box(-way * 0.84, 2.3 - long / 2, -1.05 + i * 0.52, 0.06, long, 0.42, goods[(i + 1) % goods.length], 0, true);
  }
  for (const z of [-0.75, 0.75]) {
    b.box(way * 0.75, 2.06, z, 0.04, 0.4, 0.04, DARK, 0, true);
    b.cylinder(way * 0.75, 1.82, z, 0.1, 0.13, 0.2, BULB, 8, true, true);
  }
  b.beam(way * 0.2, 2.28, 0, 0.1, 0.07, 2.2, BULB); // a tube that is off by day
  b.person(-way * 1.18, 0, own < 0.5 ? -0.4 : 0.5, way > 0 ? 0 : Math.PI, 1);
}

function gate(b, name, turn) {
  for (const x of [-GATE, GATE]) {
    b.box(x, 0.3, 0, 0.8, 0.6, 0.8, 0xb9b3a4);
    b.box(x, 3.3, 0, 0.42, 6, 0.42, RED);
    b.box(x, 5.2, 0, 0.62, 0.25, 0.62, GOLD);
  }
  b.beam(0, 5.5, 0, 2 * GATE + 1.6, 0.4, 0.5, RED);
  b.beam(0, 6.55, 0, 2 * GATE - 0.4, 1.5, 0.3, 0x1c5d52);
  b.roof(0, 7.85, 0, 2 * GATE + 2.4, 0.95, 2.1, 0x2f7a63, { top: [2 * GATE + 0.6, 0.15], tiled: true });
  b.beam(0, 7.36, 0, 2 * GATE + 2.2, 0.12, 1.9, GOLD);
  for (const [z, yaw] of [[0.17, 0], [-0.17, Math.PI]]) b.sign(0, 6.55, z, 5.6, 1.2, name, yaw);
  for (const x of [-3.6, -1.2, 1.2, 3.6]) lantern(b, x, 4.75, turn * 0.02);
}
function lantern(b, x, y, z) {
  b.cylinder(x, y + 0.33, z, 0.05, 0.28, 0.14, GOLD, 8, true);
  b.cylinder(x, y + 0.1, z, 0.28, 0.36, 0.34, 0xe8402f, 8, true, true);
  b.cylinder(x, y - 0.2, z, 0.36, 0.24, 0.28, 0xe8402f, 8, true, true);
}

/**
 * A market `name` on a lane that runs from [x, z0] to [x, z1] in metres and is 6 m wide between its kerbs, as `minor` ones are.
 * The houses beside it stay. Leave out the crossings of the lane, and 6 m before each.
 */
export function nightMarket(key, x, z0, z1, name) {
  const mid = (z0 + z1) / 2,
    count = Math.floor((z1 - z0 - 5) / 3.3),
    rows = Array.from({ length: count }, (_, i) => mid + (i - (count - 1) / 2) * 3.3);
  return {
    key, x: x * M, z: mid * M, preserve: true, clearance: 0.0006,
    box: [(x - 5.4) * M, (x + 5.4) * M, z0 * M, z1 * M],
    lamps: rows.filter((_, i) => i % 3 === 1).map((z) => [0, z - mid]),
    draw(b) {
      gate(b.at(x * M, (z0 + 1) * M), name, 1);
      gate(b.at(x * M, (z1 - 1) * M), name, -1);
      rows.forEach((z, i) => {
        for (const side of [-1, 1]) {
          // Here and there one stays away, and people get through to the shops.
          if (part((i + 1) * 0.6180339 + side * 0.23) > 0.9) continue;
          stall(b.at((x + side * 2.05) * M, z * M), -side, i * 2 + (side > 0 ? 1 : 0) + Math.abs(x));
        }
        const aisle = b.at(x * M, z * M);
        if (i % 3 !== 1) aisle.person(i % 2 ? 0.42 : -0.4, 0, (i % 4) * 0.5 - 0.7, i % 2 ? 0 : Math.PI, 0.96 + 0.02 * (i % 4));
        if (i % 2) return;
        aisle.beam(0, 5.35, 0, 9.6, 0.04, 0.04, DARK);
        for (const u of [-3, -1, 1, 3]) lantern(aisle, u, 4.85, 0);
        for (const u of [-4.75, 4.75]) aisle.box(u, 2.7, 0, 0.12, 5.4, 0.12, STEEL);
      });
    },
  };
}
