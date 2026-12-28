// Two landmarks of an old European town that take a ground of their own: an abbey with its church, cloister and garden of
// herbs, and a fair on a meadow with a carousel, tents and long tables. Both are made up. european-landmarks.js hands them its
// colours and helpers, and draws them in metres, +x east, +z south, with their fronts to the south.
import { PETAL } from "./petals.js";
const HABIT = 0x4d3b30,
  SKIN = 0xe0b898,
  HEDGE = 0x55753f,
  GRASS = 0x7f9a55,
  GRAVEL = 0xcfc2a4,
  SOIL = 0x6b4f38,
  EARTH = 0xb7a27c,
  BULB = 0xffdf9c,
  RED = 0xb6402f,
  BLUE = 0x3f6c8c,
  GREEN = 0x5a7d4c,
  YELLOW = 0xdca640,
  HAY = 0xd6b75c;

/** An abbey: a church with two towers in the north, the cloister and its wings before it, and herbs in the east, all within a wall. */
export function makeAbbey({ STONE, PALE, SAND, PLASTER, SLATE, CLAY, WOOD, DARK, GOLD, WATER, southern, gabled, arched, lantern }) {
  const ROOF = southern ? CLAY : SLATE,
    [GX, GZ] = [-7, 0.5], // the middle of the cloister
    GARTH = 8,
    WALK = 12.5; // metres from there to the open side of its walk, and to the walls around
  function monk(b, x, z, turn) {
    b.cylinder(x, 0.72, z, 0.17, 0.4, 1.44, HABIT, 8, true);
    b.cylinder(x, 1.6, z, 0.17, 0.17, 0.34, SKIN, 8, true);
    b.cylinder(x - Math.sin(turn) * 0.06, 1.74, z - Math.cos(turn) * 0.06, 0.08, 0.23, 0.2, HABIT, 8, true);
  }
  /** A round window on a wall that looks along `yaw`, of three plates, each a little before the last. */
  function round(b, x, y, z, r, tone, yaw, lit = false) {
    [[0.98, 0.4], [0.75, 0.75], [0.4, 0.98]].forEach(([u, v], i) =>
      b.box(x + Math.sin(yaw) * i * 0.012, y, z + Math.cos(yaw) * i * 0.012, 2 * r * u, 2 * r * v, 0.1, tone, yaw, true, lit));
  }
  function tower(b, x, z) {
    b.box(x, 12.5, z, 6, 25, 6, PLASTER);
    b.box(x, 0.8, z, 6.5, 1.6, 6.5, SAND);
    for (const y of [8.6, 16.8, 24.9]) b.box(x, y, z, 6.5, 0.45, 6.5, STONE);
    for (const u of [-1, 1]) for (const v of [-1, 1]) b.box(x + u * 2.75, 12.5, z + v * 2.75, 0.8, 24.6, 0.8, STONE);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2,
        at = (y, wide, high) => arched(b, x + Math.sin(a) * 3.04, y, z + Math.cos(a) * 3.04, wide, high, a);
      at(20.6, 1.5, 4);
      at(12.6, 0.8, 2.6);
    }
    b.roof(x, 30.4, z, 6.6, 10.6, 6.6, ROOF, { top: [0, 0] });
    b.box(x, 36.6, z, 0.16, 2.2, 0.16, GOLD, 0, true);
    b.box(x, 36.9, z, 0.16, 0.16, 1.1, GOLD, 0, true);
  }
  function church(b) {
    const Z = -19;
    b.box(-4, 5.8, Z, 35, 11.6, 10.6, PLASTER);
    b.box(-4, 0.7, Z, 35.4, 1.4, 11, SAND);
    b.box(-4, 11.4, Z, 35.2, 0.5, 11, STONE);
    gabled(b, -4, 15, Z, 35.4, 6.8, 12, ROOF, PLASTER, { ends: [1] });
    // The transept crosses it, and the choir ends round.
    b.box(9, 5.8, Z, 9.4, 11.6, 18, PLASTER);
    b.box(9, 0.7, Z, 9.8, 1.4, 18.4, SAND);
    gabled(b, 9, 14.8, Z, 10.6, 6.4, 18.6, ROOF, PLASTER, { along: "z" });
    b.cylinder(14, 5.2, Z, 4.8, 4.8, 10.4, PLASTER, 16);
    b.cylinder(14, 0.7, Z, 5, 5, 1.4, SAND, 16);
    b.cylinder(14, 10.5, Z, 5.2, 5.2, 0.4, STONE, 16);
    b.cylinder(14, 13, Z, 0.1, 5.4, 4.8, ROOF, 8, false, false, true);
    for (const a of [0.6, Math.PI / 2, Math.PI - 0.6]) arched(b, 14 + Math.sin(a) * 4.82, 6, Z + Math.cos(a) * 4.82, 1.1, 3.8, a);
    for (const side of [-1, 1]) {
      const yaw = side > 0 ? 0 : Math.PI;
      for (let i = 0; i < 5; i++) {
        const x = -16.6 + i * 4.4;
        arched(b, x, 7.6, Z + side * 5.34, 1.4, 4, yaw);
        b.box(x + 2.2, 4.8, Z + side * 5.7, 0.8, 9.6, 1, STONE);
        b.roof(x + 2.2, 10, Z + side * 5.7, 0.8, 0.8, 1, STONE, { top: [0.8, 0] });
      }
      arched(b, 9, 7, Z + side * 9.04, 2.2, 5, yaw);
      round(b, 9, 13.6, Z + side * 9.35, 0.8, STONE, yaw);
    }
    // A slender turret over the crossing carries the small bell.
    b.cylinder(9, 19.4, Z, 1.3, 1.5, 3.4, PALE, 8);
    b.cylinder(9, 24, Z, 0.05, 1.8, 6, ROOF, 8);
    // The front in the west, between both towers: a door below a round window.
    for (const side of [-1, 1]) tower(b, -22.6, Z + side * 5.4);
    b.box(-22.6, 7.6, Z, 5, 15.2, 5, PLASTER);
    gabled(b, -22.6, 17, Z, 5, 3.6, 5, ROOF, PLASTER, { ends: [-1] });
    arched(b, -25.14, 2.3, Z, 2.2, 3.6, -Math.PI / 2);
    b.box(-25.26, 1.9, Z, 0.1, 3.4, 1.9, WOOD, 0, true);
    round(b, -25.1, 10, Z, 1.6, PALE, -Math.PI / 2);
    round(b, -25.18, 10, Z, 1.25, DARK, -Math.PI / 2, true);
    b.box(-26.2, 0.12, Z, 1.8, 0.24, 4.4, STONE);
  }
  /** The walk around the garth: columns on a low wall, and a roof that leans on the wings. */
  function cloister(b) {
    b.box(GX, 0, GZ, 2 * WALK, 0.14, 2 * WALK, GRAVEL);
    b.box(GX, 0.06, GZ, 2 * GARTH - 0.6, 0.14, 2 * GARTH - 0.6, GRASS);
    for (const yaw of [0, Math.PI / 2]) b.box(GX, 0.09, GZ, 2 * GARTH, 0.14, 1.5, GRAVEL, yaw);
    const n = 6;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2,
        [s, c] = [Math.sin(a), Math.cos(a)],
        at = (u, v) => [GX + u * c + v * s, GZ - u * s + v * c],
        put = (u, y, v, wide, high, deep, tone, detail) => { const [x, z] = at(u, v); b.box(x, y, z, wide, high, deep, tone, a, detail); };
      for (const side of [-1, 1]) put(side * (GARTH / 2 + 0.5), 0.45, GARTH, GARTH - 1, 0.7, 0.45, STONE);
      for (let i = 0; i <= n; i++) if (i !== n / 2) {
        const [x, z] = at(-GARTH + (2 * GARTH * i) / n, GARTH);
        b.cylinder(x, 1.85, z, 0.16, 0.18, 2.1, PALE, 8);
        b.box(x, 2.95, z, 0.6, 0.2, 0.6, STONE, a, true);
      }
      const [bx, bz] = at(0, GARTH);
      b.beam(bx, 3.3, bz, 2 * GARTH + 0.6, 0.5, 0.55, PLASTER, a);
      // The tiles rise from the garth to the wall behind, which hides the other half of this roof.
      const [rx, rz] = at(0, WALK);
      b.roof(rx, 4.55, rz, 2 * WALK, 2.1, 2 * (WALK - GARTH + 0.5), CLAY, { top: [2 * WALK, 0], tiled: true, yaw: a });
      for (const [u, v] of [[-4.6, 4.6], [4.6, 4.6]]) if (k % 2 === 0) { const [x, z] = at(u, v); b.shrub(x, 0.1, z, 0.9); }
      put(-4.6, 0.36, 1.3, 5.4, 0.5, 0.5, HEDGE);
      put(4.6, 0.36, 1.3, 5.4, 0.5, 0.5, HEDGE);
    }
    b.cylinder(GX, 0.45, GZ, 1.7, 1.8, 0.8, STONE, 8);
    b.cylinder(GX, 0.84, GZ, 1.45, 1.45, 0.08, WATER, 8);
    b.cylinder(GX, 1.4, GZ, 0.2, 0.3, 1.4, PALE, 8);
    b.cylinder(GX, 2.1, GZ, 0.75, 0.3, 0.26, PALE, 12);
    for (const [x, z, turn] of [[GX - 2.9, GZ + 0.2, 1.4], [GX - 4, GZ - 0.3, 1.7], [GX + 0.3, GZ + 5.4, 0.2]]) monk(b, x, z, turn);
  }
  /** One of the wings: two floors under tiles, with small windows on the sides that are told, 1 for south or east. */
  function wing(b, x, z, wide, deep, along, sides, skip = null) {
    b.box(x, 3.7, z, wide, 7.4, deep, PLASTER);
    b.box(x, 0.5, z, wide + 0.3, 1, deep + 0.3, SAND);
    gabled(b, x, 9.7, z, wide + (along === "x" ? 0.6 : 1.4), 4.7, deep + (along === "z" ? 0.6 : 1.4), CLAY, PLASTER, { along });
    const long = along === "x" ? wide : deep,
      half = (along === "x" ? deep : wide) / 2,
      n = Math.floor(long / 3.2);
    for (const side of sides) for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n - 0.5) * long,
        yaw = along === "x" ? (side > 0 ? 0 : Math.PI) : (side * Math.PI) / 2,
        [u, v] = along === "x" ? [x + t, z + side * (half + 0.04)] : [x + side * (half + 0.04), z + t];
      if (skip?.(t)) continue;
      arched(b, u, 2.5, v, 0.9, 1.7, yaw);
      b.box(u, 5.9, v, 1.2, 1.5, 0.1, PALE, yaw, true);
      b.box(u + Math.sin(yaw) * 0.06, 5.9, v + Math.cos(yaw) * 0.06, 0.85, 1.15, 0.1, DARK, yaw, true, (i * 5 + n) % 3 === 0);
    }
    // The southern end of one that runs along z looks at the gate.
    if (along === "z") {
      const end = z + deep / 2 + 0.04;
      for (const s of [-2, 2]) {
        arched(b, x + s, 2.5, end, 0.9, 1.7);
        b.box(x + s, 5.9, end, 1.2, 1.5, 0.1, PALE, 0, true);
        b.box(x + s, 5.9, end + 0.06, 0.85, 1.15, 0.1, DARK, 0, true, s > 0);
      }
      b.box(x, 8.9, end + 0.3, 0.8, 1.1, 0.12, DARK, 0, true);
    }
  }
  function herbs(b) {
    const [x0, x1, z0, z1] = [15.6, 30.4, -7, 26];
    b.box((x0 + x1) / 2, -0.02, (z0 + z1) / 2, x1 - x0, 0.14, z1 - z0, GRAVEL);
    const plants = [[0x6b8f4a, 0x8a6bb0], [0x8fa87a, null], [0x567f42, 0xe9e2c9], [0x7f9d5c, 0xd9b43f], [0x9db391, 0xb9698f], [0x64894a, null]];
    let n = 0;
    for (const z of [-3.6, 2.4, 14.6, 20.6]) for (const x of [18.6, 23, 27.4]) {
      const [leaf, flower] = plants[(n++ * 5) % plants.length];
      b.box(x, 0.18, z, 3.2, 0.34, 4.4, WOOD);
      b.box(x, 0.34, z, 2.9, 0.08, 4.1, SOIL, 0, true);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
        const [u, v] = [x - 0.95 + k * 0.95, z - 1.5 + i];
        b.box(u, 0.56, v, 0.62, 0.42, 0.66, leaf, (i + k) * 0.7, true);
        if (flower && (i + k) % 2 === 0) b.box(u, 0.82, v, 0.36, 0.16, 0.36, flower, i, true, PETAL);
      }
    }
    // A well below a roof where the ways of the garden meet, and beehives of straw along the wall.
    const [wx, wz] = [23, 8.5];
    b.cylinder(wx, 0.5, wz, 1.05, 1.1, 1, STONE, 12);
    b.cylinder(wx, 0.98, wz, 0.8, 0.8, 0.08, DARK, 12, true);
    for (const side of [-1, 1]) b.box(wx + side, 1.5, wz, 0.14, 2.2, 0.14, WOOD, 0, true);
    b.roof(wx, 3, wz, 2.8, 1, 2, CLAY, { top: [2.8, 0] });
    for (let i = 0; i < 4; i++) {
      b.box(29.4, 0.35, 5.4 + i * 1.7, 0.8, 0.5, 0.9, WOOD, 0, true);
      b.cylinder(29.4, 0.95, 5.4 + i * 1.7, 0.18, 0.4, 0.7, HAY, 10, true);
    }
    monk(b, 20.8, 5.6, 2.2);
    monk(b, 25.2, 11.6, 4.4);
    b.box(25.9, 0.5, 12, 0.7, 0.4, 0.5, WOOD, 0.4, true);
  }
  return {
    clearance: 0.0008,
    lamps: () => [[-3.6, 24.6], [15.2, 10]],
    draw(b) {
      church(b);
      cloister(b);
      wing(b, -23.6, 5, 8, 34, "z", [-1]);
      wing(b, 9.6, 5.5, 8, 33, "z", [1], (t) => Math.abs(t - 3) < 1.4);
      b.box(13.7, 1.3, 8.5, 0.16, 2.5, 1.5, WOOD, 0, true);
      // The wing in the south has the way in from the gate, below a gable of its own.
      wing(b, GX, 17.6, 25.4, 8.6, "x", [1], (t) => Math.abs(t) < 2.2);
      b.box(GX, 4.2, 21.9, 4.8, 8.4, 1, PALE);
      gabled(b, GX, 9.6, 21, 5.4, 2.8, 3.2, CLAY, PALE, { along: "z", ends: [1] });
      arched(b, GX, 2, 22.44, 2.2, 3, 0);
      b.box(GX, 1.7, 22.56, 1.9, 3, 0.1, WOOD, 0, true);
      arched(b, GX, 6.3, 22.44, 1, 1.6, 0);
      herbs(b);
      // The wall around it all, with the gate before that door.
      const [w, n, s] = [31.4, -29, 28.6],
        wall = (x, z, wide, deep) => {
          b.box(x, 1.3, z, wide, 2.6, deep, SAND);
          b.roof(x, 2.8, z, wide + 0.5, 0.5, deep + 0.5, CLAY, { top: wide > deep ? [wide + 0.5, 0] : [0, deep + 0.5] });
        };
      wall(0, n, 2 * w, 0.6);
      for (const side of [-1, 1]) wall(side * w, (n + s) / 2, 0.6, s - n);
      wall((-w + GX - 2.6) / 2, s, GX - 2.6 + w, 0.6);
      wall((w + GX + 2.6) / 2, s, w - GX - 2.6, 0.6);
      for (const side of [-1, 1]) {
        b.box(GX + side * 2.4, 1.9, s, 1, 3.8, 1, STONE);
        b.roof(GX + side * 2.4, 4.2, s, 1.3, 0.8, 1.3, CLAY, { top: [0, 0] });
      }
      b.box(GX, -0.02, 25.6, 3, 0.14, 6.6, GRAVEL);
      b.box(4, -0.02, 24.8, 20, 0.12, 1.6, GRAVEL);
      for (const x of [-27, -20, -13.4, 0.6, 7.4]) b.tree(x, 0, 25.6, 1.9 + (Math.abs(x) % 3) * 0.2);
      for (const [x, z] of [[27, -13], [21, -20], [27.6, -24]]) b.tree(x, 0, z, 2.4 + (Math.abs(z) % 5) * 0.15);
      // Stones of the brothers below the trees in the east.
      for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) b.box(22 + i * 1.9, 0.4, -15 - k * 2.4, 0.5, 0.8, 0.14, STONE, 0, true);
      monk(b, GX + 1.4, 25.4, 0.3);
      for (const [x, z, turn] of [[GX - 0.9, 27.2, 3.1], [GX, 27.5, 3.3]]) b.person(x, 0, z, turn);
      for (const q of [[-3.6, 24.6], [15.2, 10]]) lantern(b, ...q);
    },
  };
}

/** A fair on a meadow: a carousel, a swing for children, tents with stripes, stalls, and long tables below strings of lamps. */
export function makeFair({ WHITE, WOOD, IRON, GOLD, TIMBER, stall, lantern }) {
  const CLOTH = [RED, BLUE, GREEN, YELLOW];
  /** A cone or a valance in stripes: pieces of eight sides cannot change their colour, so every other stripe is a flat band on it. */
  function striped(b, x, y, z, top, bottom, high, tone, stripes) {
    b.cylinder(x, y, z, top, bottom, high, WHITE, stripes * 2);
    for (let i = 0; i < stripes; i++) {
      const a = (i * 2 * Math.PI) / stripes,
        [s, c] = [Math.sin(a), Math.cos(a)],
        // Narrower bands on the upper half, as the stripes run together there.
        at = (t) => [x + s * (bottom + (top - bottom) * t) * 1.012, y - high / 2 + high * t, z + c * (bottom + (top - bottom) * t) * 1.012],
        wide = (t) => ((bottom + (top - bottom) * t) * Math.PI) / stripes;
      for (let k = 0; k < 3; k++) b.ridge([at(k / 3), at((k + 1) / 3)], wide((k + 0.5) / 3), 0.08, tone);
    }
  }
  function flag(b, x, y, z, tone) {
    b.cylinder(x, y + 0.7, z, 0.04, 0.05, 1.4, GOLD, 6, true);
    b.box(x + 0.5, y + 1.15, z, 0.95, 0.42, 0.04, tone, 0, true);
  }
  function horse(b, cx, cz, r, a, high, coat, cloth) {
    const [x, z] = [cx + Math.sin(a) * r, cz + Math.cos(a) * r],
      yaw = a + Math.PI / 2, // it runs along the ring
      [fx, fz] = [Math.sin(yaw), Math.cos(yaw)],
      part = (on, y, wide, tall, long, tone, detail = false) => b.box(x + fx * on, y, z + fz * on, wide, tall, long, tone, yaw, detail);
    b.cylinder(x, 2.45, z, 0.05, 0.05, 3.7, GOLD, 6, true);
    part(0, high, 0.42, 0.5, 1.2, coat);
    part(0.58, high + 0.42, 0.28, 0.66, 0.32, coat);
    part(0.8, high + 0.72, 0.24, 0.28, 0.52, coat, true);
    part(0, high + 0.27, 0.48, 0.12, 0.46, cloth, true);
    part(-0.7, high + 0.02, 0.12, 0.6, 0.14, TIMBER, true);
    for (const on of [-0.42, 0.42]) part(on, high - 0.48, 0.32, 0.5, 0.14, coat, true);
  }
  function carousel(b, x, z) {
    b.cylinder(x, 0.22, z, 6.1, 6.3, 0.44, RED, 24);
    b.cylinder(x, 0.47, z, 5.95, 5.95, 0.06, WOOD, 24);
    b.cylinder(x, 2.6, z, 1.3, 1.3, 4.2, WHITE, 8);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4;
      b.box(x + Math.sin(a) * 1.24, 2.5, z + Math.cos(a) * 1.24, 0.7, 2.4, 0.08, i % 2 ? GOLD : BLUE, a, true);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      horse(b, x, z, 4.7, a, 1.5 + (i % 2) * 0.35, [0xf0e8d8, 0x8b5d3f, 0x55504e][i % 3], CLOTH[i % 4]);
      if (i % 2) horse(b, x, z, 2.9, a + 0.3, 1.7 - (i % 3) * 0.12, [0x8b5d3f, 0xf0e8d8][i % 2], CLOTH[(i + 2) % 4]);
    }
    b.cylinder(x, 4.55, z, 6.5, 6.5, 0.6, RED, 24);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        [s, c] = [Math.sin(a), Math.cos(a)];
      b.box(x + s * 6.52, 4.55, z + c * 6.52, 1.1, 0.42, 0.08, i % 2 ? WHITE : GOLD, a, true);
      b.box(x + s * 6.55, 4.14, z + c * 6.55, 0.2, 0.2, 0.2, BULB, a, false, true);
    }
    striped(b, x, 6, z, 0.4, 6.6, 2.3, RED, 10);
    b.cylinder(x, 7.4, z, 0.35, 0.5, 0.6, GOLD, 8);
    flag(b, x, 7.6, z, BLUE);
  }
  function tent(b, x, z, r, tone) {
    b.cylinder(x, 1.2, z, r * 0.96, r, 2.4, WHITE, 16);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      b.box(x + Math.sin(a) * r * 0.97, 1.2, z + Math.cos(a) * r * 0.97, r * 0.4, 2.36, 0.12, i === 0 ? TIMBER : tone, a, true);
    }
    striped(b, x, 3.4, z, 0.12, r * 1.12, 2, tone, 8);
    flag(b, x, 4.3, z, tone);
  }
  /** A table of a dozen seats, with benches, people and mugs. */
  function longTable(b, x, z, n) {
    b.box(x, 0.76, z, 5.4, 0.08, 0.8, WOOD, 0, true);
    for (const side of [-1, 1]) {
      b.box(x, 0.44, z + side * 0.78, 5.4, 0.07, 0.32, WOOD, 0, true);
      for (const s of [-2.2, 2.2]) b.box(x + s, 0.22, z + side * 0.78, 0.1, 0.42, 0.28, TIMBER, 0, true);
      for (let i = 0; i < 5; i++) if ((i * 3 + n + side) % 4 !== 0) b.seated(x - 2.1 + i * 1.05, 0, z + side * 0.78, side > 0 ? Math.PI : 0);
    }
    for (const s of [-2, 2]) b.box(x + s, 0.36, z, 0.1, 0.74, 0.6, TIMBER, 0, true);
    for (let i = 0; i < 6; i++) b.cylinder(x - 2.2 + i * 0.86, 0.9, z + (i % 2 ? 0.2 : -0.2), 0.09, 0.08, 0.22, i % 3 ? YELLOW : 0xc58a4a, 8, true);
  }
  /** Lamps on a cord that hangs between two posts, with little flags. */
  function garland(b, [x0, z0], [x1, z1]) {
    const long = Math.hypot(x1 - x0, z1 - z0),
      n = Math.round(long / 0.9),
      yaw = Math.atan2(-(z1 - z0), x1 - x0),
      at = (t) => [x0 + (x1 - x0) * t, 4.5 - 2.8 * t * (1 - t), z0 + (z1 - z0) * t];
    b.ridge(Array.from({ length: 7 }, (_, i) => at(i / 6)), 0.04, 0.04, IRON, true);
    for (let i = 1; i < n; i++) {
      const [x, y, z] = at(i / n);
      if (i % 3 === 0) b.box(x, y - 0.14, z, 0.18, 0.22, 0.18, BULB, 0, false, true);
      else b.box(x, y - 0.2, z, 0.32, 0.36, 0.03, CLOTH[i % 4], yaw, true);
    }
  }
  const LANTERNS = [[-6.2, 1.4], [-17.4, 13.8], [22.6, -7.4], [6.8, -8.6], [12.4, 18.8]];
  const POSTS = [[1, 1.6], [12.4, 1.6], [23.8, 1.6], [1, 17.6], [12.4, 17.6], [23.8, 17.6]];
  return {
    clearance: 0.0008,
    lamps: () => LANTERNS,
    draw(b) {
      // Trodden ground, wider where people stand.
      b.cylinder(-14, -0.03, -6, 8.6, 8.6, 0.12, EARTH, 24);
      b.cylinder(-6.4, -0.035, 12.4, 4.4, 4.4, 0.12, EARTH, 16);
      b.box(12.4, -0.03, 9.6, 25, 0.12, 18, EARTH);
      b.box(2, -0.04, -4.4, 40, 0.12, 4, EARTH, -0.04);
      b.box(-6, -0.04, 13.6, 2.6, 0.12, 14.6, EARTH, 0.1);
      carousel(b, -14, -6);
      for (const q of LANTERNS) lantern(b, ...q);
      for (const [x, z, r, tone] of [[2.6, -14, 3.6, BLUE], [11.6, -14.4, 3.2, RED], [19.8, -13.6, 3.6, GREEN]]) tent(b, x, z, r, tone);
      // Two rows of tables, and the barrels at the end of them.
      for (let i = 0; i < 3; i++) for (const x of [6.4, 17.6]) longTable(b, x, 5 + i * 4.4, i * 2 + (x > 10 ? 1 : 0));
      for (const [x, z] of [[12, 4], [12, 5.2], [12, 14.2]]) {
        b.cylinder(x, 0.55, z, 0.4, 0.4, 1.1, WOOD, 10);
        for (const y of [0.3, 0.8]) b.cylinder(x, y, z, 0.43, 0.43, 0.08, IRON, 10, true);
      }
      for (const [x, z] of POSTS) {
        b.box(x, 2.3, z, 0.16, 4.6, 0.16, TIMBER);
        b.box(x, 4.7, z, 0.3, 0.3, 0.3, BULB, 0, false, true);
      }
      for (const [p, q] of [[0, 1], [1, 2], [3, 4], [4, 5], [0, 4], [1, 5]]) garland(b, POSTS[p], POSTS[q]);
      stall(b, -3.6, 9.4, -Math.PI / 2, RED, "bread", [0xc58a4a, 0xa86a34, 0xe0bd7a]);
      stall(b, -3.6, 15.4, -Math.PI / 2, GREEN, "crates", [0xc9372a, 0xe07a1f, 0x9bb04a]);
      stall(b, -12, 16.6, Math.PI, YELLOW, "crates", [0xe07a1f, 0xd9a02a, 0xc9473a]);
      // A swing of boats, bales of hay and a cart with pumpkins.
      const [sx, sz] = [-20.4, 9.4];
      for (const side of [-1, 1]) for (const lean of [-1, 1]) b.ridge([[sx + side * 2.6, 0, sz + lean * 1.3], [sx + side * 2.6, 3.9, sz]], 0.16, 0.16, TIMBER);
      b.beam(sx, 3.95, sz, 5.6, 0.2, 0.2, TIMBER);
      [-1.2, 1.2].forEach((s, i) => {
        const out = i ? 0.8 : -0.5;
        for (const u of [-0.4, 0.4]) b.ridge([[sx + s + u, 0.95 + Math.abs(out) * 0.2, sz + out], [sx + s + u, 3.9, sz]], 0.05, 0.05, IRON, true);
        b.beam(sx + s, 0.72 + Math.abs(out) * 0.2, sz + out, 0.86, 0.36, 1.5, i ? BLUE : RED);
        for (const end of [-1, 1]) b.beam(sx + s, 0.92 + Math.abs(out) * 0.2, sz + out + end * 0.95, 0.6, 0.4, 0.5, i ? BLUE : RED);
        b.seated(sx + s, 0.5 + Math.abs(out) * 0.2, sz + out, 0);
      });
      for (const [x, z, turn] of [[-24.6, 0.4, 0.3], [-24.2, 1.8, 0.2], [-23.8, -11.6, 1.2], [25.4, -5.6, 1.5], [25.6, -3.8, 1.4]]) b.box(x, 0.42, z, 1.7, 0.84, 0.9, HAY, turn);
      b.box(-22, 0.85, 17, 2.6, 0.5, 1.3, WOOD, 0.2);
      for (const side of [-1, 1]) b.box(-22 + side * 0.15, 0.45, 17 + side * 0.76, 0.9, 0.9, 0.12, TIMBER, 0.2, true);
      for (let i = 0; i < 8; i++) b.cylinder(-22.9 + (i % 4) * 0.6, 1.26, 16.75 + (i >> 2) * 0.5, 0.18, 0.27, 0.36, 0xe07a1f, 8, true);
      for (const [x, z, turn] of [[-6.6, -4, 4.6], [-6, -5.2, 4.9], [-8.4, 3.2, 3.6], [-15, 3.4, 3.1], [-14.2, 3.7, 3.2], [-20.6, 4.6, 0.3], [-19.6, 13.4, 3.2], [-6.4, 9, 1.5], [-6.7, 14.8, 1.6], [-6.4, 16, 1.4], [-11.4, 13.6, 0.2], [2.4, -8.6, 3.1], [11.2, -9.6, 3.2], [12.2, -9.2, 3.4], [19, -8.4, 2.9], [7, -4.6, 1.5], [15, -3.6, 4.6], [22, -4.4, 1.7], [12.2, 9.6, 0.4], [12.6, 11.6, 2.8]]) b.person(x, 0, z, turn);
      for (const [x, z, r] of [[-25, -16.6, 2.8], [25.2, -17, 2.6], [-25.4, 18.4, 2.4], [26.2, 14, 1.6], [-3.6, -18.6, 2.3]]) b.tree(x, 0, z, r);
    },
  };
}

const BLOOMS = [0xc93a34, 0xedb62f, 0xe07aa4, 0x7f4fa6, 0xf0ebdc, 0xe0702b];
/** Beds of tulips in stripes, with a cart, crates and people who cut them. */
export function makeTulips({ WOOD, TIMBER }) {
  const [WIDE, DEEP] = [44, 28];
  return {
    clearance: 0.0008,
    draw(b) {
      b.box(0, 0, 0, WIDE + 1.6, 0.14, DEEP + 1.6, SOIL);
      // Two halves with a way between them, and every colour four lines wide.
      for (const side of [-1, 1]) {
        const [x, long] = [side * (WIDE / 4 + 0.7), WIDE / 2 - 1.4],
          n = Math.floor(long / 1.05);
        for (let i = 0; i < 22; i++) {
          const z = -DEEP / 2 + 0.8 + (i * (DEEP - 1.6)) / 21,
            tone = BLOOMS[((i >> 2) + (side > 0 ? 3 : 0)) % BLOOMS.length];
          b.box(x, 0.22, z, long, 0.3, 0.7, i % 2 ? 0x5f8f46 : 0x6a9a4e);
          for (let k = 0; k < n; k++) b.box(x - long / 2 + (k + 0.5) * (long / n), 0.5 + ((i * 7 + k * 5) % 3) * 0.05, z + (((i + k * 3) % 3) - 1) * 0.06, 0.8, 0.28, 0.5, tone, 0, true, PETAL);
        }
      }
      b.box(0, 0.62, -5, 1.5, 0.5, 2.6, WOOD);
      for (const side of [-1, 1]) for (const z of [-5.8, -4.2]) b.box(side * 0.82, 0.42, z, 0.12, 0.8, 0.8, TIMBER, 0, true);
      for (let i = 0; i < 6; i++) b.box(-0.35 + (i % 2) * 0.7, 0.98, -5.8 + (i >> 1) * 0.8, 0.6, 0.24, 0.7, BLOOMS[i], 0, true, PETAL);
      for (const [z, i] of [[3, 0], [3.9, 3], [9.4, 4]]) {
        b.box(0.5, 0.25, z, 0.8, 0.36, 0.6, WOOD, 0, true);
        b.box(0.5, 0.48, z, 0.66, 0.16, 0.48, BLOOMS[i], 0, true, PETAL);
      }
      for (const [x, z, turn] of [[-0.4, 3.4, 1.5], [0, -8.4, 0.2], [-0.3, 9.6, 1.7], [0.2, 13.8, 3]]) b.person(x, 0, z, turn);
    },
  };
}
