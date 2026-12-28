// The landmarks of a warm coast, where those of european-landmarks.js would look as if they came from over the Alps: a church
// with a dome of glazed tiles and a bell tower beside it, a chapel with its bell in the gable, and a windmill with
// sails of cloth. They take the ground and the gates of the others, so that a plan needs no other place for them.
const GLAZE = 0x6f9d8c, // tiles of domes, green like old copper but duller
  CREAM = 0xf3e6c8,
  TRIM = 0xfbf6e9,
  PAVE = 0xcdbfa4,
  BRONZE = 0x7a6238;
const QUARTER = Math.PI / 2;

/** A dome of `r` metres on a drum, with a lantern. Heights are drawn 1.65 times as large, so that it is round in the picture. */
function dome(b, x, y, z, r, { WALL, DARK, GOLD, high = 1.6 }) {
  b.cylinder(x, y + high / 2, z, r, r, high, WALL, 8);
  b.cylinder(x, y + high, z, r + 0.35, r + 0.35, 0.3, TRIM, 8);
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) * Math.PI) / 4;
    b.box(x + Math.sin(a) * r * 0.93, y + high * 0.5, z + Math.cos(a) * r * 0.93, r * 0.26, high * 0.62, 0.14, DARK, a, true, k % 2 === 0);
  }
  const rise = (r / 1.65) * 1.15;
  let from = 0;
  for (const to of [0.3, 0.56, 0.78, 0.93]) {
    const [low, up] = [from, to].map((t) => Math.sqrt(1 - t * t) * r);
    b.cylinder(x, y + high + 0.1 + ((from + to) / 2) * rise, z, up, low, (to - from) * rise, GLAZE, 16);
    from = to;
  }
  const top = y + high + 0.1 + 0.93 * rise;
  b.cylinder(x, top + 0.7, z, r * 0.2, r * 0.2, 1.4, TRIM, 8);
  b.cylinder(x, top + 1.8, z, 0.05, r * 0.27, 0.8, GLAZE, 8);
  cross(b, x, top + 2.2, z, GOLD);
}
/** A round window in a wall that looks west, of strips that lie on each other. */
function round(b, x, y, z, r, thick, color, lit = false) {
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1;
    b.box(x, y + (t * r) / 1.65, z, thick, ((2 * r) / n / 1.65) * 1.02, 2 * r * Math.sqrt(1 - t * t), color, 0, true, lit);
  }
}
function cross(b, x, y, z, color) {
  b.box(x, y + 0.7, z, 0.12, 1.4, 0.12, color, 0, true);
  b.box(x, y + 0.95, z, 0.12, 0.12, 0.8, color, 0, true);
}

export function makeSouthern({ STONE, SAND, WHITE, CLAY, WOOD, TIMBER, DARK, IRON, GOLD, gabled, arched, lantern }) {
  /** Its front looks west. The nave stands higher than its two aisles, and the tower stands at the southern one. */
  const church = {
    clearance: 0.0008,
    lamps: () => [[-21.8, 3]],
    draw(b) {
      const front = -12.6;
      b.box(1.5, 0.2, 0, 30, 0.6, 15, STONE);
      b.box(1, 5, 0, 26.4, 10, 8, CREAM);
      gabled(b, 1, 11.1, 0, 27, 2.4, 9, CLAY, CREAM, { ends: [1] });
      for (const side of [-1, 1]) {
        b.box(0.4, 2.9, side * 5.3, 25, 5.8, 2.8, CREAM);
        // The half of it that leans on the nave is hidden in there.
        b.roof(0.4, 6.7, side * 4, 25.4, 1.9, 6, CLAY, { top: [25.4, 0], tiled: true });
        for (let i = 0; i < 5; i++) {
          const behind = side > 0 && !i; // the tower
          if (!behind) arched(b, -8.6 + i * 4.4, 3.2, side * 6.74, 0.9, 1.7, side > 0 ? 0 : Math.PI);
          b.box(-8.6 + i * 4.4, 8.9, side * 4.05, 1.1, 0.9, 0.12, DARK, 0, true, i % 2 === 0);
          b.beam(-10.7 + i * 4.4, 2.9, side * 6.76, 0.5, 5.6, 0.2, TRIM);
        }
        b.beam(0.4, 5.75, side * 6.8, 25.2, 0.24, 0.3, TRIM);
      }
      b.cylinder(14.2, 3.6, 0, 3.4, 3.4, 7.2, CREAM, 16);
      b.cylinder(14.2, 8, 0, 0.1, 3.8, 1.6, CLAY, 16, false, false, true);
      dome(b, 8.6, 9.8, 0, 4.2, { WALL: CREAM, DARK, GOLD, high: 4 });
      // The front is a wall before all of it: four flat columns, a ledge, a gable with a round window, and shoulders above the aisles.
      b.box(front, 5.4, 0, 1, 10.8, 8.8, CREAM);
      for (const side of [-1, 1]) {
        b.box(front, 3.1, side * 5.7, 1, 6.2, 2.8, CREAM);
        b.roof(front, 7.5, side * 4.2, 1, 2.6, 5.6, CREAM, { top: [1, 0.6] });
        b.box(front - 0.06, 6.7, side * 6.9, 1.1, 1, 0.7, TRIM);
        for (const z of [1.9, 4.1, 6.8]) b.beam(front - 0.56, 3.1, side * z, 0.16, 6, 0.6, TRIM);
        for (const z of [1.9, 4.1]) b.beam(front - 0.56, 8.4, side * z, 0.16, 4, 0.6, TRIM);
        // A saint in a niche above each of the small doors.
        b.box(front - 0.54, 1.5, side * 5.4, 0.14, 2.6, 1.3, WOOD, 0, true);
        b.box(front - 0.52, 4.4, side * 5.4, 0.12, 1.7, 0.9, SAND, 0, true);
        b.cylinder(front - 0.62, 4.3, side * 5.4, 0.12, 0.24, 1.3, TRIM, 6, true);
      }
      b.beam(front - 0.1, 6.3, 0, 1.3, 0.36, 14.4, TRIM);
      b.beam(front - 0.1, 10.7, 0, 1.3, 0.4, 9.4, TRIM);
      b.roof(front, 12.1, 0, 1.1, 2.4, 9.2, TRIM, { top: [1.1, 0] });
      b.roof(front - 0.06, 11.95, 0, 1.12, 1.7, 7, CREAM, { top: [1.12, 0] });
      cross(b, front, 13.2, 0, GOLD);
      round(b, front - 0.5, 8.5, 0, 1.35, 0.1, TRIM);
      round(b, front - 0.56, 8.5, 0, 0.98, 0.12, 0x36506a, true);
      b.box(front - 0.52, 2.2, 0, 0.2, 4, 3, TRIM, 0, true);
      b.box(front - 0.6, 1.9, 0, 0.16, 3.3, 2.1, WOOD, 0, true);
      b.roof(front - 0.62, 4.75, 0, 0.5, 1.1, 3.6, TRIM, { top: [0.5, 0] });
      for (let i = 0; i < 3; i++) b.box(front - 1 - i * 0.45, 0.3 - i * 0.1, 0, 1.4, 0.24, 9 - i * -0.8, STONE);
      // The bell tower: plain below, an open arch on each side higher up, and an eight-sided storey below its small dome.
      const [tx, tz] = [-7.6, 9];
      b.box(tx, 12.5, tz, 4.4, 25, 4.4, CREAM);
      b.box(tx, 0.8, tz, 4.8, 1.6, 4.8, SAND);
      for (const y of [6.4, 13, 19, 25.1]) b.box(tx, y, tz, 4.9, 0.34, 4.9, TRIM);
      for (const u of [-2, 2]) for (const v of [-2, 2]) b.box(tx + u, 12.5, tz + v, 0.6, 25, 0.6, TRIM, 0, true);
      for (let k = 0; k < 4; k++) {
        const a = k * QUARTER,
          [ox, oz] = [Math.sin(a), Math.cos(a)];
        arched(b, tx + ox * 2.24, 21.9, tz + oz * 2.24, 1.6, 3.2, a);
        b.cylinder(tx + ox * 2.42, 21.8, tz + oz * 2.42, 0.2, 0.42, 0.6, BRONZE, 8, true);
        b.box(tx + ox * 2.24, 16, tz + oz * 2.24, 1.7, 1.7 / 1.65, 0.12, TRIM, a, true);
        b.box(tx + ox * 2.32, 16.1, tz + oz * 2.32, 0.1, 0.44, 0.1, DARK, a, true);
        b.box(tx + ox * 2.32 + oz * 0.2, 16, tz + oz * 2.32 - ox * 0.2, 0.44, 0.07, 0.1, DARK, a, true);
        if (k !== 2) for (const y of [4, 9.6]) b.box(tx + ox * 2.24, y, tz + oz * 2.24, 0.4, 1.4, 0.12, DARK, a, true);
      }
      dome(b, tx, 25.2, tz, 1.75, { WALL: CREAM, DARK, GOLD, high: 2.4 });
      // The square before the church, with a low wall that people sit on, and oleanders in the grass beside it.
      b.box(-19.6, -0.05, 0, 12, 0.12, 21.6, PAVE);
      b.box(-26, -0.05, 0, 2, 0.1, 4, PAVE);
      for (const x of [-22.6, -18.8, -15]) b.box(x, 0.02, 0, 0.5, 0.1, 21.4, 0xb3a487);
      for (const side of [-1, 1]) {
        b.box(-25.3, 0.25, side * 6.6, 0.5, 0.9, 8.6, SAND);
        b.beam(-25.3, 0.76, side * 6.6, 0.7, 0.14, 8.8, TRIM);
        b.box(-25.3, 0.7, side * 2.2, 0.8, 1.7, 0.8, SAND);
        b.cylinder(-25.3, 1.85, side * 2.2, 0.42, 0.26, 0.6, CLAY, 10, true);
        b.shrub(-25.3, 2, side * 2.2, 0.4, 0.5);
        b.box(side > 0 ? 8.4 : 5, -0.05, side * 8.4, side > 0 ? 27 : 34, 0.1, 1.4, PAVE);
      }
      b.tree(-20.6, 0, 8.2, 2.3);
      b.tree(-20.6, 0, -8.2, 2.3);
      for (const x of [-1, 4.4, 9.8, 15.2, 20.4]) {
        for (const side of [-1, 1]) b.shrub(x, 0, side * 10.4, 0.9, 1.1);
        for (const [u, y, v] of [[-0.5, 0.75, 0.55], [0.35, 0.95, 0.4], [0.7, 0.6, -0.3], [-0.2, 1.1, -0.2]]) b.beam(x + u, y, 10.4 + v, 0.34, 0.2, 0.34, 0xdc7f9c, u);
      }
      b.tree(21.6, 0, 4, 2.2);
      b.seated(-25, 0.35, 5, QUARTER);
      b.seated(-25, 0.35, 5.9, QUARTER);
      b.seated(-25, 0.35, -7, QUARTER);
      for (const [x, z, turn] of [[-20.2, 0.5, 1.4], [-19.4, -0.4, 4.6], [-17.4, 5.2, 0.4], [-17.9, 4.4, 2.4], [3, 8.4, 1.5]]) b.person(x, 0, z, turn);
      lantern(b, -21.8, 3);
    },
  };

  /** White walls, a tiled roof, and a bell in an arch above the front. */
  const chapel = {
    clearance: 0.0008,
    lamps: () => [[2.6, 7]],
    draw(b) {
      b.box(0, 0.15, -1.4, 6.8, 0.5, 9.8, STONE);
      b.box(0, 2.3, -1.4, 6, 4.4, 9, WHITE);
      gabled(b, 0, 5.2, -1.6, 6.8, 1.7, 9, CLAY, WHITE, { along: "z", ends: [-1] });
      b.cylinder(0, 2, -6, 2.1, 2.1, 4, WHITE, 16);
      b.cylinder(0, 4.5, -6, 0.1, 2.4, 1.1, CLAY, 16, false, false, true);
      for (const side of [-1, 1]) for (const z of [-3.6, 0.6]) arched(b, side * 3.04, 2.6, z, 0.7, 1.2, side * QUARTER);
      // The front rises above the roof and carries the bell between two piers.
      b.box(0, 2.5, 3.1, 6.6, 4.8, 0.7, WHITE);
      b.roof(0, 5.8, 3.1, 6.6, 1.8, 0.7, WHITE, { top: [2.6, 0.7] });
      for (const side of [-1, 1]) b.box(side * 0.95, 7.7, 3.1, 0.6, 2.2, 0.7, WHITE);
      b.box(0, 8.8, 3.1, 2.8, 0.3, 0.9, CREAM);
      b.roof(0, 9.4, 3.1, 2.6, 0.9, 0.8, CLAY, { top: [0, 0.8] });
      b.beam(0, 8.5, 3.1, 1.4, 0.12, 0.12, TIMBER);
      b.cylinder(0, 7.9, 3.1, 0.2, 0.46, 0.8, BRONZE, 10, true);
      cross(b, 0, 9.8, 3.1, IRON);
      b.box(0, 1.5, 3.5, 2, 2.9, 0.12, 0xd9b98a, 0, true);
      b.box(0, 1.4, 3.58, 1.4, 2.4, 0.12, 0x4c7391, 0, true);
      b.box(0, 4.3, 3.5, 1, 1 / 1.65, 0.1, DARK, 0, true, true);
      b.box(0, -0.05, 5.8, 4.6, 0.1, 5, PAVE);
      for (const side of [-1, 1]) {
        b.cylinder(side * 1.9, 0.4, 4.5, 0.4, 0.28, 0.8, CLAY, 10, true);
        b.shrub(side * 1.9, 0.7, 4.5, 0.42, 0.6);
      }
      b.tree(-4.3, 0, 5.2, 2.1);
      b.box(-4.4, 0.25, 7.2, 2.2, 0.5, 0.6, WHITE);
      b.seated(-4.8, 0.05, 7.2, 0);
      b.person(0.5, 0, 5.4, 2.8);
      lantern(b, 2.6, 7);
    },
  };

  /** A round white tower below a cone of straw, with a jib of cloth on each of its eight spars. They look south. */
  const windmill = {
    lamps: () => [[0, 7]],
    draw(b) {
      b.cylinder(0, 0.5, 0, 4.5, 4.7, 1, SAND, 16);
      b.cylinder(0, 4.4, 0, 3.5, 3.9, 7.8, WHITE, 16);
      b.cylinder(0, 8.4, 0, 3.75, 3.6, 0.3, TIMBER, 16);
      b.cylinder(0, 10, 0, 0.2, 4, 3, 0xb59b6a, 16);
      for (const [y, a] of [[5.6, 1.1], [3.4, 2.4], [6, 3.9], [4.4, 5.3]]) b.box(Math.sin(a) * 3.6, y, Math.cos(a) * 3.6, 0.7, 0.8, 0.5, DARK, a, true, true);
      b.box(0.9, 1.6, 4, 1.4, 2.4, 0.5, 0x4c7391, 0.2, true);
      const hub = [0, 8.6, 5.2],
        on = (r, a, out = 0) => [hub[0] + Math.sin(a) * r, hub[1] + (Math.cos(a) * r) / 1.65, hub[2] + out];
      b.beam(0, 8.6, 4.2, 0.34, 0.24, 3, TIMBER);
      for (let k = 0; k < 8; k++) {
        const a = 0.2 + (k * Math.PI) / 4;
        b.ridge([on(0.2, a), on(6.6, a)], 0.16, 0.12, TIMBER);
        // Ropes tie the ends to each other. The cloth is widest at the end, and some of it is rolled up.
        b.ridge([on(6.4, a), on(6.4, a + Math.PI / 4)], 0.05, 0.04, WOOD, true);
        if (k % 4 === 3) b.ridge([on(1.4, a, 0.1), on(6, a, 0.1)], 0.34, 0.26, TRIM);
        else for (let i = 0; i < 9; i++) {
          // A bar is as thick as told straight up and down alone, so one that stands nearly upright has to be thicker.
          const way = a + i * 0.064;
          b.ridge([on(1.5, a, 0.05), on(6.3 - i * 0.07, way, 0.05 + i * 0.03)], 0.44, Math.min(1.1, 0.27 / Math.max(0.05, Math.abs(Math.sin(way)))), TRIM);
        }
      }
      b.box(0, -0.05, 5.9, 2.4, 0.1, 3.4, PAVE);
      for (const [x, z, turn] of [[1.8, 7, 0.4], [-6.2, 4, 5]]) b.person(x, 0, z, turn);
      for (const [x, z] of [[4.6, 4], [5.3, 3.4], [4.9, 4.7]]) b.box(x, 0.4, z, 0.7, 0.7, 0.5, 0xd9cba6, x, true);
      lantern(b, 0, 7);
    },
  };
  return { church, chapel, windmill };
}
