// What stands on the square on the day of a market: rows of stalls with lanes between them, pumpkins and straw in autumn,
// and huts, a fir and strings of lamps before Christmas. See furnish() in european-landmarks.js, which leaves out what has no room.
const [RED, GREEN, BLUE, YELLOW, NATURAL] = [0xb0402f, 0x3f6b4a, 0x34597a, 0xc08a34, 0xa5846a],
  STRAW = 0xd9b85e,
  FIR = 0x2f5a3c,
  BULB = 0xffe2a8;
const PUMPKIN = [0xd9731f, 0xe89a2c, 0xc85a1c],
  WARES = {
    market: [["crates", [0xc9473a, 0xe0a13a, 0x8fae4c, 0xd8773a]], ["bread", [0xc99a5c, 0xb07c42, 0xe0bd84]], ["flowers", [0xd97f97, 0xe6c65f, 0xa58bc0, 0xcf5b4f]], ["crates", [0x5f8a45, 0x86a957, 0xd8d6bc]], ["bread", [0xe8c55a, 0xf0dc92, 0xc98f3a]]],
    harvest: [["crates", PUMPKIN], ["crates", [0xb33a2e, 0xd9a32c, 0x8fa33a]], ["bread", [0xb57a3c, 0x9a5f2e, 0xc99255]], ["flowers", [0xc0487a, 0xe0b030, 0x7a4f9a, 0xd45a32]], ["crates", [0x5b3a63, 0x86a957, 0x6d2f45]]],
  },
  CLOTH = { market: [RED, GREEN, BLUE, YELLOW], harvest: [YELLOW, 0x8c3b2a, 0x5f6b3a, 0xc8702e] };
/** Metres between the stalls of a row, from the middle to the nearest rows, between rows, and that a stall takes to each side. */
const ROW = { step: 4.9, first: 7.6, next: 6.6, foot: 1.7 },
  CAFE = 14.5; // metres from the eastern side that are left to the tables of a café, on a square with room for both

export function makeMarket({ WHITE, WOOD, TIMBER, IRON, GOLD, stall }) {
  function pumpkin(b, x, y, z, r, tone) {
    b.cylinder(x, y + r * 0.56, z, r * 0.6, r, r * 0.36, tone, 10);
    b.cylinder(x, y + r * 0.2, z, r, r * 0.7, r * 0.38, tone, 10);
    b.cylinder(x, y + r * 0.8, z, 0.05, 0.08, 0.16, 0x5f6b2c, 6, true);
  }
  /** Pumpkins before a pile of straw. `side` is 1 where they lie in the south of it, or -1. */
  function heap(b, x, z, side) {
    for (const [u, y, v, yaw] of [[-0.6, 0.4, -0.5, 0.1], [0.7, 0.4, -0.6, -0.15], [0, 1.15, -0.55, 0.05]]) b.box(x + u, y, z + side * v, 1.2, 0.72, 0.8, STRAW, yaw);
    for (let i = 0; i < 9; i++) {
      const a = -1.3 + i * 0.33;
      pumpkin(b, x + Math.sin(a) * (1.5 + (i % 2) * 0.4), 0, z + side * Math.cos(a) * (0.9 + (i % 2) * 0.4), 0.3 + ((i * 5) % 4) * 0.07, PUMPKIN[i % 3]);
    }
    pumpkin(b, x, 1.5, z - side * 0.5, 0.42, PUMPKIN[0]);
  }
  /** Barrels of cider, two of them as tables. */
  function cider(b, x, z, side) {
    for (const [u, v] of [[-0.9, 0], [0.9, side * 0.2], [0, -side]]) {
      b.cylinder(x + u, 0.5, z + v, 0.4, 0.4, 1, NATURAL, 12);
      for (const y of [0.24, 0.76]) b.cylinder(x + u, y, z + v, 0.43, 0.43, 0.07, IRON, 12, true);
    }
    for (const u of [-1, -0.8, 0.85]) b.cylinder(x + u, 1.1, z + 0.1, 0.07, 0.06, 0.2, 0xd9a13c, 6, true);
    b.person(x - 1.5, 0, z + 0.2, 1.4);
    b.person(x + 0.1, 0, z + side * 0.7, side * 2.2);
  }
  /** A hut of boards whose front stands open, with lamps along its eaves. `yaw` is where it looks. */
  function hut(b, x, z, yaw, n) {
    const at = (s, y, t) => [x + s * Math.cos(yaw) + t * Math.sin(yaw), y, z - s * Math.sin(yaw) + t * Math.cos(yaw)],
      wall = [0x8a5f3f, 0x7a5236, 0x946a48][n % 3],
      tones = [[0xb0402f, 0xe6c65f, 0x3f6b4a], [0xb07c42, 0xd9a86c, 0xf1ecdf], [0x34597a, 0xd97f97, 0xe6c65f]][n % 3];
    b.box(...at(0, 1.1, -0.95), 3, 2.2, 0.14, wall, yaw);
    for (const s of [-1.45, 1.45]) b.box(...at(s, 1.1, -0.1), 0.14, 2.2, 1.7, wall, yaw);
    b.box(...at(0, 0.45, 0.72), 3, 0.9, 0.3, wall, yaw);
    b.beam(...at(0, 0.95, 0.7), 3.1, 0.08, 0.6, WOOD, yaw);
    // It glows inside.
    b.box(...at(0, 1.5, -0.86), 2.7, 1, 0.05, 0xd9a86c, yaw, true, true);
    for (let i = 0; i < 6; i++) b.beam(...at(-1.15 + i * 0.46, 1.08, 0.72), 0.32, 0.2, 0.34, tones[i % 3], yaw);
    b.roof(...at(0, 2.7, 0), 3.5, 0.95, 2.7, 0x6b4431, { top: [3.5, 0], yaw });
    // Snow lies on it, and on its ridge.
    for (const s of [-1.76, 1.76]) b.beam(...at(s, 2.3, 0), 0.08, 0.14, 2.7, WHITE, yaw);
    b.roof(...at(0, 2.98, 0), 3.3, 0.5, 1.45, WHITE, { top: [3.3, 0], yaw });
    b.beam(...at(0, 2.3, 1.37), 3.5, 0.16, 0.08, FIR, yaw);
    for (let i = 0; i < 7; i++) b.box(...at(-1.5 + i * 0.5, 2.18, 1.42), 0.13, 0.1, 0.13, BULB, yaw, true, true);
    b.person(...at(0.3, 0, -0.3), yaw);
    if (n % 3 !== 2) b.person(...at(-0.4 + (n % 2) * 0.9, 0, 1.9), yaw + Math.PI);
  }
  /** A fir with lamps and a star, in a tub of boards, `k` times as large as one for a small square. */
  function fir(b, x, z, k = 1) {
    const tiers = k > 1 ? 8 : 6,
      up = 1.12 * (k > 1 ? 1.25 : 1),
      wide = 2.5 * k;
    b.cylinder(x, 0.45, z, 0.95 * k, 0.8 * k, 0.9, TIMBER, 8);
    b.cylinder(x, 1.2, z, 0.2 * k, 0.24 * k, 1.2, 0x5d4635, 8);
    for (let i = 0; i < tiers; i++) {
      const y = 2 + i * up,
        r = wide * (1 - (i * 0.92) / tiers),
        n = Math.max(4, Math.round(r * 3.6));
      b.cylinder(x, y, z, r * 0.3, r, up * 1.35, i % 2 ? 0x356644 : FIR, 12);
      for (let m = 0; m < n; m++) {
        const a = (m * 2 * Math.PI) / n + i * 0.5;
        b.box(x + Math.sin(a) * r * 0.93, y - up * 0.56, z + Math.cos(a) * r * 0.93, 0.2, 0.14, 0.2, m % 3 ? BULB : 0xc23b30, a, true, m % 3 !== 0);
      }
    }
    const top = 2 + (tiers - 1) * up + up * 0.675 + 0.3;
    b.box(x, top, z, 0.7 * k, 0.42 * k, 0.12, GOLD, 0.6, true, true);
    b.box(x, top, z, 0.24 * k, 0.9 * k, 0.12, GOLD, 0.6, true, true);
  }
  /** Lamps on a cord from post to post, `long` metres along x. */
  function string(b, x, z, long) {
    const hang = (t) => 4.1 - 0.75 * (1 - (2 * t - 1) ** 2),
      n = Math.max(3, Math.round(long / 1.1));
    for (const side of [-0.5, 0.5]) b.cylinder(x + side * long, 2.1, z, 0.06, 0.09, 4.2, TIMBER, 6);
    b.ridge(Array.from({ length: n + 1 }, (_, i) => [x + (i / n - 0.5) * long, hang(i / n), z]), 0.05, 0.04, IRON, true);
    for (let i = 1; i < n; i++) b.box(x + (i / n - 0.5) * long, hang(i / n) - 0.1, z, 0.17, 0.13, 0.17, BULB, 0, true, true);
  }

  /** The things of a market on a square `a` and `c` metres to each side of its middle, as [kind, [x, z], feet, draw]. */
  return function market(look, a, c) {
    const list = [],
      winter = look === "christmas",
      rows = [],
      east = a - (a > 20 ? CAFE : 3);
    // Where the fountain, or a tram, leaves room for it. The first place that is free is taken.
    if (winter && a > 21) list.push(["fir", [-a * 0.5, 0], [[0, 0, 4.1]], (b, u, v) => fir(b, u, v, 1.6)]);
    if (winter) for (const at of [[-a * 0.5, 0], [-a + 3, 0], [a - 3, 0], [-a + 3, c - 3], [a - 3, 3 - c], [0, 3 - c]]) list.push(["fir", at, [[0, 0, 2.6]], (b, u, v) => fir(b, u, v)]);
    for (let z = ROW.first; z < c - 2.2; z += ROW.next) rows.push(z);
    let n = 0;
    for (const side of [-1, 1]) rows.forEach((far, i) => {
      // Two rows look at each other over a lane, and the last one of an odd number looks at the fountain.
      const paired = i % 2 === 1 || rows.length > i + 1,
        yaw = (side > 0) === (paired && i % 2 === 0) ? 0 : Math.PI;
      // After three of them a way leads through to the next lane, and none stands quite in line.
      for (let x = -a + 3.4 + (i % 2) * 0.9, m = 0; x < east; x += ROW.step + (++m % 3 ? 0 : 2.6)) {
        const k = n++,
          z = side * far + (((k * 5) % 7) - 3) * 0.09;
        if (winter) list.push(["stall", [x, z], [[0, 0, ROW.foot]], (b, u, v) => hut(b, u, v, yaw, k)]);
        else if (look === "harvest" && k % 7 === 3) list.push(["heap", [x, z], [[0, 0, ROW.foot]], (b, u, v) => heap(b, u, v, Math.cos(yaw))]);
        else if (look === "harvest" && k % 7 === 6) list.push(["cider", [x, z], [[0, 0, ROW.foot]], (b, u, v) => cider(b, u, v, Math.cos(yaw))]);
        else {
          const [ware, goods] = WARES[look][k % WARES[look].length];
          list.push(["stall", [x, z], [[0, 0, ROW.foot]], (b, u, v) => stall(b, u, v, yaw, CLOTH[look][(k * 3 + i) % 4], ware, goods)]);
        }
        // Those who look and buy walk in the lane.
        for (const [u, v, turn] of [[[0.9, 2.5, 0.2], [1.5, 2.8, -0.4]], [[-0.6, 2.4, 0]], [[0.2, 3.1, 1.6], [2.3, 2.9, 1.4]], [[-1, 2.6, 0.3], [-0.4, 2.5, -0.2], [2.4, 3.2, -1.5]]][(k * 3 + i) % 4])
          list.push(["person", [x + u, z + Math.cos(yaw) * v], [[0, 0, 0.2]], (b, p, q) => b.person(p, 0, q, yaw + Math.PI + turn)]);
      }
      if (winter && i % 2 === 0) {
        const long = Math.min(16, a - 4),
          at = side * far + side * (ROW.next / 2);
        if (Math.abs(at) < c - 1) list.push(["lamps", [-a / 2, at], [[-long / 2, 0, 0.15], [long / 2, 0, 0.15]], (b, u, v) => string(b, u, v, long), long]);
      }
    });
    return list;
  };
}
