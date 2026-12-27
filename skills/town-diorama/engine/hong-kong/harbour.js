// What crosses the harbour: the green ferries with a wheelhouse at both ends, their pier with its clock,
// and a junk with red sails. Metres around their middle. The water is at 0.
const M = 1 / 150;
const GREEN = 0x1f6b4f, DEEP = 0x174f3c, WHITE = 0xf3efe2, DECK = 0xc9b48c, GLASS = 0x37535c, WARM = 0xffe2a8, STEEL = 0x66757a, WOOD = 0x7b4a2e, SAIL = 0xb23a2b, TILE = 0x3d7a68;

/** A hull that is pointed at both ends, lengthwise along x. */
function hull(b, long, wide, low, high, color) {
  const mid = (low + high) / 2, tall = high - low, steps = [[1, 0.72], [0.84, 0.88], [0.68, 1]];
  for (const [l, w] of steps) b.beam(0, mid + (1 - l) * 0.01, 0, long * l, tall, wide * w, color);
}
/** `yaw` turns the drawing around its middle by quarters, as 0 or 1. */
const turned = (b, quarter) => quarter ? {
  ...b,
  beam: (x, y, z, w, h, d, ...more) => b.beam(z, y, -x, d, h, w, ...more),
  box: (x, y, z, w, h, d, ...more) => b.box(z, y, -x, d, h, w, ...more),
  cylinder: (x, y, z, ...more) => b.cylinder(z, y, -x, ...more),
  ridge: (points, ...more) => b.ridge(points.map(([x, y, z]) => [z, y, -x]), ...more),
  person: (x, y, z, turn, size) => b.person(z, y, -x, turn + Math.PI / 2, size),
  sign: (x, y, z, w, h, text, yaw = 0) => b.sign(z, y, -x, w, h, text, yaw + Math.PI / 2),
} : b;

/** A ferry of 34 m in the middle of [x, z] in metres. It lies from west to east, or from north to south with `quarter`. */
export function ferry(key, x, z, quarter = 0) {
  const [a, c] = quarter ? [6, 19] : [19, 6];
  return {
    key, x: x * M, z: z * M, clearance: 0,
    box: [(x - a) * M, (x + a) * M, (z - c) * M, (z + c) * M],
    draw(on) {
      const b = turned(on, quarter);
      hull(b, 34, 8.6, 0.05, 1.7, GREEN);
      hull(b, 34.6, 9, 1.7, 1.95, WHITE);
      // The open lower deck, the closed upper one, and people at the rail.
      b.beam(0, 2.05, 0, 27, 0.15, 8, DECK);
      b.beam(0, 3.1, 0, 21, 2, 5.6, GREEN);
      for (const s of [-1, 1]) {
        b.beam(0, 2.6, s * 4.1, 27, 0.9, 0.12, WHITE);
        for (let i = -6; i <= 6; i++) {
          b.beam(i * 2.1, 3.2, s * 4, 0.16, 2.3, 0.16, WHITE);
          if (i < 6) b.box(i * 2.1 + 1.05, 3.3, s * 2.83, 1.3, 0.9, 0.06, WARM, 0, true, true);
        }
      }
      b.beam(0, 4.4, 0, 28.4, 0.22, 8.8, WHITE);
      b.beam(0, 5.55, 0, 23, 2.1, 7.4, WHITE);
      b.beam(0, 4.8, 0, 23.3, 0.55, 7.7, GREEN);
      for (const s of [-1, 1]) for (let i = -7; i < 7; i++) b.box(i * 1.6 + 0.8, 5.75, s * 3.74, 1.2, 0.95, 0.07, i % 3 ? WARM : GLASS, 0, true, i % 3 !== 0);
      b.beam(0, 6.72, 0, 25.4, 0.24, 8.4, DECK);
      for (const s of [-1, 1]) {
        b.beam(s * 9.6, 7.8, 0, 2.6, 2, 3.4, WHITE);
        b.beam(s * 9.6, 8.1, 0, 2.7, 0.8, 3.5, GLASS);
        b.beam(s * 9.6, 8.9, 0, 3.2, 0.2, 4, GREEN);
        b.beam(s * 5.4, 9.4, 0, 0.14, 5, 0.14, STEEL);
        b.box(s * 5.4, 12, 0, 0.3, 0.3, 0.3, WARM, 0, true, true);
        for (const w of [-2.6, 2.6]) b.beam(s * 3.6, 7.3, w, 3, 0.7, 0.9, 0xe08a35);
        for (const w of [-3, -1, 1.4]) b.person(s * 12.6, 2.12, w * 0.8, s > 0 ? Math.PI / 2 : -Math.PI / 2, 1);
      }
      b.cylinder(0, 8.5, 0, 1.15, 1.3, 3.4, DEEP, 12);
      b.cylinder(0, 9.4, 0, 1.24, 1.26, 0.6, WHITE, 12);
      b.cylinder(0, 10.35, 0, 1.1, 1.15, 0.35, 0x23302f, 12);
      // Old tyres along the side keep it from the piles.
      for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) b.box(i * 3.4, 1.35, s * 4.42, 0.8, 0.8, 0.22, 0x2b2f30, 0, true);
    },
  };
}

/** The ferry pier on piles, 18 m wide and 15 m deep. It stands before the quay with its door to the north, at [x, z] in metres. */
export function ferryPier(key, x, z, name) {
  return {
    key, x: x * M, z: z * M, clearance: 0,
    box: [(x - 10) * M, (x + 10) * M, (z - 9) * M, (z + 9) * M],
    lamps: [[-7, -8], [7, -8], [0, 8]],
    draw(b) {
      for (const u of [-8, -2.7, 2.7, 8]) for (const v of [-6, 0, 6]) b.box(u, 0.6, v, 0.7, 1.4, 0.7, 0x8d8778);
      b.beam(0, 1.85, 0, 19, 0.7, 17, 0xc8c1b1);
      // An arcade below and the waiting room above it, white with green frames.
      b.beam(0, 3.8, 0, 13.6, 3.2, 10.6, WHITE);
      for (const v of [-6.4, 6.4]) for (let u = -8; u <= 8; u += 3.2) b.beam(u, 3.8, v, 0.5, 3.2, 0.5, WHITE);
      for (const v of [-5.36, 5.36]) for (let u = -4.8; u <= 4.8; u += 3.2) b.box(u, 3.55, v, 2.3, 2.4, 0.1, u ? GLASS : WARM, 0, true, true);
      b.beam(0, 5.6, 0, 18.4, 0.45, 14.6, GREEN);
      b.beam(0, 7.4, 0, 16.6, 3.2, 12.6, WHITE);
      for (const v of [-1, 1]) for (let u = -7; u <= 7; u += 2) b.box(u, 7.5, v * 6.33, 1.4, 1.9, 0.1, WARM, 0, true, true);
      for (const u of [-1, 1]) for (let v = -5; v <= 5; v += 2) b.box(u * 8.33, 7.5, v, 0.1, 1.9, 1.4, GLASS, 0, true);
      b.beam(0, 9.15, 0, 18, 0.35, 14, GREEN);
      b.roof(0, 10.3, 0, 17.6, 2, 13.6, TILE, { top: [9, 0.4], tiled: true });
      // The clock looks towards the town and over the water.
      b.beam(0, 11.7, -3.4, 3.4, 6.2, 3.4, WHITE);
      b.beam(0, 14.9, -3.4, 3.9, 0.35, 3.9, GREEN);
      b.roof(0, 16.1, -3.4, 3.7, 2.1, 3.7, TILE, { top: [0, 0] });
      for (const s of [-1, 1]) {
        b.box(0, 13.4, -3.4 + s * 1.74, 2, 1.25, 0.08, WARM, 0, false, true);
        b.box(0, 13.6, -3.4 + s * 1.8, 0.14, 0.5, 0.05, 0x23302f, 0, true);
        b.box(0.28, 13.4, -3.4 + s * 1.8, 0.6, 0.09, 0.05, 0x23302f, 0, true);
      }
      b.sign(0, 6.05, -7.35, 7.6, 0.95, name, Math.PI);
      b.sign(0, 6.05, 7.35, 7.6, 0.95, name);
      for (const [u, v, turn] of [[-6, -7.6, 1], [-1.4, -7.4, 3], [1.2, -7.9, 0], [6.4, -7.5, 2], [-3, 7.6, 0], [2.6, 7.4, 1], [7.4, 6.8, 4]]) b.person(u, 2.2, v, turn, 1);
      // Two gangways to the quay.
      for (const u of [-5.4, 5.4]) {
        b.beam(u, 2.05, -11, 2.6, 0.24, 6, DECK);
        for (const s of [-1.25, 1.25]) b.beam(u + s, 2.9, -11, 0.08, 0.08, 6, STEEL);
      }
    },
  };
}

/** A junk under sail, 20 m long, at [x, z] in metres. */
export function junk(key, x, z) {
  return {
    key, x: x * M, z: z * M, clearance: 0,
    box: [(x - 12) * M, (x + 12) * M, (z - 5) * M, (z + 5) * M],
    draw(b) {
      hull(b, 18, 5, 0.05, 1.8, WOOD);
      b.beam(-6.6, 2.5, 0, 4.4, 1.8, 4, WOOD);
      b.beam(-6.6, 3.5, 0, 4.8, 0.2, 4.4, 0xb08a55);
      b.beam(7.4, 2, 0, 2.4, 0.9, 2.6, WOOD);
      for (const s of [-1, 1]) for (const u of [-7.6, -5.8]) b.box(u, 2.7, s * 2.03, 0.9, 0.6, 0.06, WARM, 0, true, true);
      // Battens spread each sail like a fan: a strip between two of them is wider higher up.
      for (const [mast, tall, wide] of [[0.4, 13, 7], [6.4, 9, 4.6], [-6.6, 7, 3.4]]) {
        b.cylinder(mast, 1.6 + tall / 2, 0, 0.1, 0.16, tall, 0x5a3a24, 8);
        const low = mast < -5 ? 4 : 2.6, n = 6, step = (tall - low + 0.6) / n;
        for (let i = 0; i < n; i++) {
          const w = wide * (0.74 + 0.26 * Math.sin((i / (n - 1)) * 2.6)), y = low + (i + 0.5) * step;
          b.beam(mast - w * 0.18 - i * 0.12, y, 0.14, w, step - 0.1, 0.1, i % 2 ? SAIL : 0xc4493a);
          b.beam(mast - w * 0.18 - i * 0.12, y - step / 2, 0.16, w + 0.3, 0.1, 0.16, 0x5a3a24);
        }
      }
      b.person(-3.4, 1.8, 0.8, 1, 1);
      b.person(3.6, 1.8, -0.9, 4, 1);
    },
  };
}
