// What stands about where goods are loaded: beside a railway coal, timber, sacks and crates, and on a quay nets that dry,
// barrels, baskets and a boat that is being mended. european-landmarks.js hands the colours, and draws it in metres, +x
// east, +z south, with its open side to the south. The maker puts it on bare pavement, see maker/cargo.mjs.
const COAL = 0x2b2a2c,
  BOARD = [0xb39c7c, 0xa38c6d, 0xbda98a],
  CRATE = [0x94795a, 0x856b4f, 0xa08767],
  SACK = 0xc9b48a,
  NET = [0x71857c, 0x647870, 0x9a7657, 0x8b6a4d],
  ROPE = 0xb79d6c,
  HULL = [0x35597a, 0x7a3a30, 0x3f6b52],
  FISH = 0xa9b6bd;

export function makeCargo({ WHITE, WOOD, TIMBER, IRON }) {
  /** Crates on each other, the upper ones a little askew. */
  function crates(b, x, z, n, luck) {
    [[0, 0, 0], [1.25, 0.1, 0], [0.1, 1.2, 0], [0.5, 0.35, 1], [1.3, 1.3, 0], [0.2, 0.9, 1]].slice(0, n).forEach(([u, v, up], i) => {
      const size = 1.1 - 0.12 * ((i + luck) % 3),
        yaw = (((i * 5 + luck) % 7) - 3) * 0.06;
      b.box(x + u, up * 1.05 + size / 2, z + v, size, size, size, CRATE[(i + luck) % 3], yaw);
      b.beam(x + u, up * 1.05 + size - 0.08, z + v, size + 0.06, 0.1, size + 0.06, TIMBER, yaw);
    });
  }
  function barrels(b, x, z, n) {
    for (let i = 0; i < n; i++) {
      const [u, v] = [(i % 3) * 0.82, Math.floor(i / 3) * 0.8 + (i % 2) * 0.12];
      b.cylinder(x + u, 0.5, z + v, 0.34, 0.36, 1, WOOD, 10);
      b.cylinder(x + u, 0.74, z + v, 0.375, 0.375, 0.07, IRON, 10, true);
      b.cylinder(x + u, 1.01, z + v, 0.3, 0.3, 0.04, TIMBER, 10, true);
    }
  }
  /** Boards in layers with laths between them, `long` metres along x. */
  function boards(b, x, z, long, layers) {
    for (let i = 0; i < layers; i++) {
      b.beam(x, 0.3 + i * 0.36, z, long - ((i * 3) % 4) * 0.12, 0.26, 1.7, BOARD[i % 3]);
      // Those at the bottom are boxes, which go down to the ground of a slope.
      for (const u of [-0.35, 0, 0.35]) b[i ? "beam" : "box"](x + u * long, 0.13 + i * 0.36, z, 0.12, 0.1, 1.76, TIMBER);
    }
  }
  /** A cart with two wheels that rests on its shafts. */
  function cart(b, x, z, load) {
    b.beam(x, 0.78, z, 2.1, 0.14, 1.15, WOOD);
    for (const side of [-1, 1]) {
      b.beam(x, 1, z + side * 0.55, 2.1, 0.34, 0.07, WOOD);
      b.beam(x + 1.75, 0.55, z + side * 0.42, 1.6, 0.08, 0.08, TIMBER);
      // A wheel of three bars, as no cylinder lies on its side.
      b.box(x - 0.2, 0.52, z + side * 0.68, 0.42, 1.02, 0.08, TIMBER);
      b.beam(x - 0.2, 0.52, z + side * 0.68, 1.02, 0.42, 0.08, TIMBER);
      b.beam(x - 0.2, 0.52, z + side * 0.68, 0.78, 0.78, 0.08, TIMBER);
    }
    for (let i = 0; i < 3; i++) b.beam(x - 0.65 + i * 0.6, 1.08, z, 0.55, 0.42, 0.85, load);
  }
  // Three heaps each, with the middle of each along x, as each stands on the ground where it is.
  const looks = {
    goods: [
      [-6, (b) => {
        // Coal between walls of sleepers.
        const [cx, cz] = [-6, -1];
        b.box(cx, 0.6, cz - 2.6, 5, 1.2, 0.24, TIMBER);
        for (const side of [-1, 1]) b.box(cx + side * 2.4, 0.6, cz - 0.7, 0.24, 1.2, 3.8, TIMBER);
        b.cylinder(cx - 0.4, 0.65, cz - 0.7, 0.25, 1.85, 1.3, COAL, 9);
        b.cylinder(cx + 0.95, 0.42, cz + 0.2, 0.2, 1.25, 0.84, COAL, 8);
        b.person(cx + 0.6, 0, cz + 2.3, 2.9);
      }],
      [0, (b, luck) => {
        boards(b, 0.2, -2.4, 5.4, 4 + (luck % 2));
        boards(b, 0.5, 0.2, 4.6, 2 + (luck % 3));
        cart(b, -0.6, 3, SACK);
        b.person(2.6, 0, 2.8, 1.4);
      }],
      [6, (b, luck) => {
        crates(b, 5, -2.8, 5 + (luck % 2), luck);
        // Sacks on a low platform of boards.
        b.box(6.6, 0.28, 1.2, 3, 0.2, 2, WOOD);
        for (let i = 0; i < 7; i++) b.beam(5.6 + (i % 4) * 0.68, i < 4 ? 0.62 : 1.02, 1 + (i % 2) * 0.35, 0.6, 0.42, 0.95, SACK, ((i % 3) - 1) * 0.12);
        if (luck % 2) barrels(b, 4, 2.6, 4);
      }],
    ],
    harbour: [
      [-6, (b, luck) => {
        // Nets that hang over a rail to dry.
        for (const u of [-8, -5.6, -3.2]) b.cylinder(u, 1.1, -2.6, 0.06, 0.08, 2.2, WOOD, 6);
        b.beam(-5.6, 2.15, -2.6, 5.1, 0.1, 0.1, WOOD);
        // In folds of their own length, as one piece would look like a board.
        for (let i = 0; i < 13; i++) {
          const low = 0.55 + 0.5 * Math.abs(Math.sin(i * 1.3 + luck));
          if (i !== 6) for (const side of [-1, 1]) b.beam(-7.9 + i * 0.38, (2.15 + low) / 2, -2.6 + side * (0.1 + 0.05 * (i % 3)), 0.3, 2.15 - low, 0.09, i < 6 || luck % 2 ? NET[i % 2] : NET[2 + (i % 2)], (i % 3) * 0.12);
        }
        b.cylinder(-3.6, 0.16, -1.2, 0.35, 0.95, 0.32, NET[1], 9);
        barrels(b, -7.6, 1.2, 4 + (luck % 3));
      }],
      [0, (b, luck) => {
        // A boat with its keel up, on two trestles.
        const hull = HULL[luck % 3];
        for (const u of [-0.9, 2.1]) b.box(u, 0.3, -1.9, 0.16, 0.6, 1.5, TIMBER);
        // Of beams, as whatever else begins so low goes down to the ground.
        [[4.7, 1.7, 0.7], [4.4, 1.42, 0.86], [3.9, 1.05, 1.02], [3.2, 0.6, 1.16]].forEach(([long, wide, up]) => b.beam(0.6, up, -1.9, long, 0.18, wide, hull));
        b.beam(0.6, 0.58, -1.9, 4.8, 0.08, 1.8, WHITE);
        b.beam(0.6, 1.29, -1.9, 3, 0.1, 0.12, TIMBER);
        b.person(0.4, 0, -0.3, Math.PI);
        cart(b, -1.8, 2.6, CRATE[luck % 3]);
        b.cylinder(1.6, 0.12, 2.9, 0.5, 0.55, 0.24, ROPE, 10);
      }],
      [6, (b, luck) => {
        crates(b, 5, -2.8, 4 + (luck % 3), luck);
        // Baskets of the catch, and what somebody sorts there.
        for (let i = 0; i < 5; i++) {
          const [u, v] = [4.4 + (i % 3) * 0.95, 1.4 + Math.floor(i / 3) * 0.95];
          b.cylinder(u, 0.24, v, 0.42, 0.34, 0.48, ROPE, 9);
          b.cylinder(u, 0.5, v, 0.36, 0.36, 0.05, i % 2 ? FISH : 0x8fa0a8, 9, true);
        }
        b.person(3.4, 0, 2, 1.5);
      }],
    ],
  };
  return {
    clearance: 0.0008,
    /** What stands on its own piece of ground, as [metres along x, draw(b)]. */
    heaps: ({ look, x, z }) => looks[look].map(([at, draw]) => [at, (b) => draw(b, Math.abs(Math.round(x) * 7 + Math.round(z) * 13) % 6)]),
  };
}
