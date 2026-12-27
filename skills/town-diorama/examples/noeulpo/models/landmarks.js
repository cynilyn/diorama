// The pieces of Noeulpo that no rule would build: the church above the old lanes, the pagoda of the
// temple, the pavilion on the hill, the slipway, the watch and the parasols on the beach. All of
// them are made up. draw(b) works in metres around x, z, +x east, +z south.

const BRICK = 0x9d5a48,
  STONE = 0xc9c4b5,
  GRANITE = 0xb9b6ab,
  SLATE = 0x5f6b75,
  TILES = 0x5a656f,
  RIDGE = 0x3f474e,
  POST = 0x8a4432,
  WHITE = 0xf0ece1,
  WOOD = 0x8c5a43,
  TIMBER = 0xb18f69,
  STEEL = 0x66757a,
  CONCRETE = 0xaeaca2,
  RIM = 0xc2c0b6,
  GRAVEL = 0x9d9891,
  GREEN = 0x4f7a68,
  DARK = 0x35454c;
const M = 1 / 150;
/** The rectangle of `wide` by `deep` metres around a place, as the box of a site. */
const around = (x, z, wide, deep) => [(x - wide / 2) * M, (x + wide / 2) * M, (z - deep / 2) * M, (z + deep / 2) * M];

const church = ([x, z]) => ({
  key: "church",
  x: x * M,
  z: z * M,
  box: around(x, z, 24, 34),
  draw(b) {
    b.box(0, 0.25, 1, 20, 0.5, 31, STONE);
    b.box(0, 4, -2, 11, 7.6, 20, BRICK);
    b.roof(0, 10.2, -2, 12.4, 4.8, 21, SLATE, { top: [0, 21], tiled: true });
    for (const side of [-1, 1])
      for (const dz of [-9, -5, -1, 3]) {
        b.box(side * 5.55, 4.4, dz, 0.16, 3.6, 1.3, DARK, 0, true, true);
        b.box(side * 5.8, 2.9, dz + 2, 0.6, 5.4, 0.7, STONE, 0, true);
      }
    // The tower stands before the gable.
    b.box(0, 7.4, 9.6, 5.6, 14.4, 5.6, BRICK);
    b.box(0, 14.9, 9.6, 6.2, 0.6, 6.2, STONE);
    b.box(0, 12.6, 9.6, 5.7, 2.4, 2, DARK, 0, true, true);
    b.box(0, 12.6, 9.6, 2, 2.4, 5.7, DARK, 0, true, true);
    b.roof(0, 19.7, 9.6, 5.4, 9, 5.4, SLATE, { top: [0.2, 0.2] });
    b.box(0, 25.3, 9.6, 0.22, 2.4, 0.22, WHITE, 0, true);
    b.box(0, 25.6, 9.6, 1.3, 0.22, 0.22, WHITE, 0, true);
    b.box(0, 2.3, 12.45, 2.4, 3.8, 0.16, WOOD, 0, true);
    b.cylinder(0, 8.2, 12.45, 0.9, 0.9, 0.2, DARK, 12, true, true);
    for (const [dx, dz] of [[-8, 13], [8, 13], [-8, -8], [8, -6]]) b.tree(dx, 0.5, dz, 2.2);
    for (const [dx, dz, turn] of [[-3, 14, 1], [2, 15, 4], [3.2, 14.6, 5]]) b.person(dx, 0.5, dz, turn);
  },
});

const pagoda = ([x, z]) => ({
  key: "pagoda",
  x: x * M,
  z: z * M,
  preserve: true,
  box: around(x, z, 5, 5),
  draw(b) {
    b.box(0, 0.4, 0, 3.6, 0.8, 3.6, GRANITE);
    let y = 0.8;
    for (const [w, h] of [[2, 1.5], [1.65, 1], [1.3, 0.8]]) {
      b.box(0, y + h / 2, 0, w, h, w, GRANITE);
      y += h;
      b.roof(0, y + 0.22, 0, w + 1.2, 0.44, w + 1.2, 0xa6a397, { top: [w * 0.8, w * 0.8] });
      y += 0.44;
    }
    b.cylinder(0, y + 0.6, 0, 0.08, 0.2, 1.2, STEEL, 6, true);
  },
});

/**
 * A pavilion with `sides` corners, `size` metres from corner to corner: steps of granite, red posts with a railing,
 * and a roof of round tiles that gets steeper towards its top, with a ridge to every corner.
 * A `yard` is that many metres of swept ground around it on a wall of stone, which keeps the trees off. A railing
 * runs around it but for the side `way`, in radians from the south towards the east, where the path arrives. The pavilion
 * itself is open on that side too, and on the opposite one, or the next to that if its corners are odd.
 */
const pavilion = ([x, z], name, size, { sides = 8, yard = 0, way = 0 } = {}) => ({
  key: name,
  x: x * M,
  z: z * M,
  box: around(x, z, size + 6 + 2 * yard, size + 6 + 2 * yard),
  draw(b) {
    if (yard) {
      const edge = size / 2 + 2 + yard,
        open = (i) => Math.abs(((((i + 0.5) / 24) * 2 * Math.PI - way + 5 * Math.PI) % (2 * Math.PI)) - Math.PI) < 0.36,
        on = (i) => [Math.sin((i / 24) * 2 * Math.PI) * (edge - 0.2), Math.cos((i / 24) * 2 * Math.PI) * (edge - 0.2)];
      b.cylinder(0, 0.05, 0, edge, edge, 0.14, GRANITE, 24);
      b.cylinder(0, 0.14, 0, edge - 0.45, edge - 0.45, 0.06, 0xd8caa6, 24);
      for (let i = 0; i < 24; i++) {
        const [p, q] = [on(i), on(i + 1)];
        if (!open(i) || !open(i - 1)) b.box(p[0], 0.62, p[1], 0.14, 1, 0.14, WOOD, 0, true);
        if (open(i)) continue;
        for (const y of [0.62, 1.05]) b.box((p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]), 0.09, 0.09, WOOD, Math.atan2(p[1] - q[1], q[0] - p[0]), true);
      }
    }
    const r = size / 2,
      turn = way - Math.PI / sides, // of the first corner, so that the way in is in the middle between it and the next
      corner = (i, far) => [Math.sin(turn + (i / sides) * 2 * Math.PI) * far, Math.cos(turn + (i / sides) * 2 * Math.PI) * far],
      prism = (y, top, bottom, high, color, tiled = false) => b.cylinder(0, y, 0, top, bottom, high, color, sides, false, false, tiled, turn);
    /** A bar between two neighbouring posts, `y` metres up. */
    const between = (i, y, high, deep, color, detail) => {
      const [p, q] = [corner(i, r), corner(i + 1, r)];
      b.box((p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, Math.hypot(q[0] - p[0], q[1] - p[1]), high, deep, color, Math.atan2(p[1] - q[1], q[0] - p[0]), detail);
    };
    for (let i = 0; i < 3; i++) prism(0.12 + i * 0.22, r + 1.8 - i * 0.5, r + 1.8 - i * 0.5, 0.24, i % 2 ? 0xbdb8ab : GRANITE);
    prism(0.72, r + 0.25, r + 0.25, 0.1, WOOD);
    for (let i = 0; i < sides; i++) {
      const [u, v] = corner(i, r);
      b.cylinder(u, 2.4, v, 0.17, 0.19, 3.4, POST, 6);
      between(i, 3.95, 0.34, 0.24, GREEN);
      between(i, 3.62, 0.16, 0.14, POST, true);
      if (i % Math.floor(sides / 2) === 0 && i < sides - 1) continue; // the ways in
      between(i, 1.36, 0.1, 0.12, POST, true);
      between(i, 0.98, 0.07, 0.08, POST, true);
      for (const k of [0.25, 0.5, 0.75]) {
        const [p, q] = [corner(i, r), corner(i + 1, r)];
        b.box(p[0] + (q[0] - p[0]) * k, 1.06, p[1] + (q[1] - p[1]) * k, 0.07, 0.6, 0.07, POST, 0, true);
      }
    }
    b.box(0, 3.75, 0, 0.5, 0.34, 0.5, 0xf2dca6, 0, true, true); // a lantern on its cord
    b.box(0, 4.02, 0, 0.05, 0.22, 0.05, POST, 0, true);
    // The eaves, and three slopes above them.
    const eave = r + 1.35,
      peak = 4.3 + eave * 0.42,
      rings = [[eave, 4.3], [eave * 0.64, 4.3 + eave * 0.1], [eave * 0.32, 4.3 + eave * 0.23], [0.24, peak]];
    prism(4.2, eave, r + 0.1, 0.2, POST);
    rings.slice(1).forEach(([top, y], i) => {
      const [bottom, from] = rings[i];
      prism((from + y) / 2, top, bottom, y - from, TILES, "giwa");
    });
    // Each ridge ends in the air, a little higher than the eaves.
    for (let i = 0; i < sides; i++)
      b.ridge([[eave * 1.07, 4.5], [eave * 0.94, 4.36], ...rings.slice(1)].map(([far, y]) => [corner(i, far)[0], y, corner(i, far)[1]]), 0.24, 0.14, RIDGE);
    b.cylinder(0, peak + 0.1, 0, 0.34, 0.42, 0.4, RIDGE, 8);
    b.cylinder(0, peak + 0.5, 0, 0.05, 0.26, 0.5, GRANITE, 8);
    for (const [u, v, turn] of [[-0.8, 0.6, 1], [1, -0.7, 4]]) b.person(u, 0.77, v, turn);
  },
});

/** A boat on the cradle of a slipway, which leads down into the water from the edge at x, z. */
const slipway = ([x, z]) => ({
  key: "slipway",
  x: x * M,
  z: z * M,
  box: around(x, z, 13, 36),
  draw(b) {
    // The seaward half of a wide gable is the ramp, the other half lies in the ground.
    b.box(0, 0.05, -8.5, 9, 0.3, 17, 0xb4b2a7);
    b.roof(0, -1.2, 0, 9, 2.8, 32, 0xaaa89d, { top: [9, 0] });
    for (const u of [-1.6, 1.6]) {
      b.box(u, 0.28, -8.5, 0.25, 0.16, 17, STEEL, 0, true);
      b.roof(u, -1.04, 0, 0.25, 2.8, 32, STEEL, { top: [0.25, 0] });
    }
    for (const v of [-13, -9, -4]) b.box(0, 0.7, v, 4.2, 0.7, 0.6, WOOD);
    // The hull is wider above than at its keel.
    b.roof(0, 2, -9, 1.6, 1.9, 11, 0x9c4a3b, { top: [3.8, 12] });
    b.box(0, 3.25, -9, 3.8, 0.6, 12, WHITE);
    b.roof(0, 3, -1.9, 3.4, 1.1, 2.4, WHITE, { top: [0.5, 2.4] });
    b.box(0, 4.6, -12, 2.4, 2.2, 3.4, WHITE);
    b.box(0, 4.9, -12, 2.5, 0.7, 3.5, DARK, 0, true, true);
    b.box(0, 5.9, -6.6, 0.16, 5, 0.16, STEEL, 0, true);
    for (const [u, v, turn] of [[3.6, -6, 4.4], [-3.4, -11, 1.4]]) b.person(u, 0.2, v, turn);
  },
});

/**
 * The mouth of a culvert: a wall across the whole bed of a stream, level with the street above it, with
 * openings down at the water. The stream comes from the north (`side` -1) or leaves to the south (1).
 * In metres: `wide` is the water, `high` the depth of the bed, `cut` half of its width between the tops of
 * the banks, `out` how far the wall stands before x, z and `back` how far the ground behind it is made
 * up, with `seats` for those who look at the water. `hole` is the width of both openings together: they reach
 * into the foot of the banks, which wings of concrete hold back beside them.
 */
const culvert = ([x, z], name, side, { wide, high, cut, out, back, turn, seats = false, hole = wide + 0.6 }) => ({
  key: name,
  x: x * M,
  z: z * M,
  preserve: true,
  clearance: 0.0004,
  dug: high, // metres below the street that its parts may lie
  box: around(x, z, 2 * cut + 2, 2 * (out + back)),
  draw(b) {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    /** `u` along the wall, `v` before it, and from `low` to `top` above the street. */
    const put = (u, v, long, deep, low, top, color, detail = false, kind = "box") => {
      const t = (out + v) * side;
      b[kind](u * c + t * s, (low + top) / 2, t * c - u * s, long, top - low, deep, color, turn, detail);
    };
    const foot = -high - 0.5,
      head = seats ? -high * 0.3 : -0.08, // of the openings
      top = seats ? 0.1 : 0.5, // of the wall over them, which is a parapet where nobody walks
      two = hole > 5,
      rest = cut + 0.6 - hole / 2;
    for (const w of [-1, 1]) put(w * (hole / 2 + rest / 2), -0.45, rest, 1.7, foot, top, CONCRETE);
    if (two) put(0, -0.4, 0.55, 1.8, foot, 0.05, CONCRETE);
    put(0, -0.45, hole, 1.7, head, top, CONCRETE, false, "beam");
    put(0, -1.15, hole + 0.4, 0.3, foot, 0.05, 0x1d272b); // it is dark in there
    // A rim around every opening, and the wings, which go down with the banks.
    put(0, 0.45, hole + 0.7, 0.14, head, head + 0.3, RIM, true, "beam");
    for (const w of [-1, 1]) {
      put(w * (hole / 2 + 0.17), 0.45, 0.34, 0.14, foot, head, RIM, true);
      for (const k of [0, 1, 2, 3]) {
        const u = w * (hole / 2 + 0.55 + k * 0.62), v = 0.95 + k * 1.05, t = (out + v) * side, up = head + 0.12 - k * high * 0.17;
        b.box(u * c + t * s, (foot + up) / 2, t * c - u * s, 0.4, up - foot, 1.42, CONCRETE, turn + w * side * 0.53);
      }
    }
    // Where people sit, the footway of the street goes on up to the wall.
    if (seats) {
      const t = (out - back / 2 - 0.7) * side;
      b.paving(t * s, -0.2, t * c, 2 * cut + 1.2, 0.62, back - 1.1, turn);
    } else put(0, -back / 2 - 0.7, 2 * cut + 1.2, back - 1.1, -1.4, 0.06, GRAVEL); // like the shoulder of the tracks behind it
    // Low walls hold the ground beside the banks, which begin right at the big one.
    for (const w of [-1, 1]) put(w * (cut + 0.45), 1.9, 0.55, 3.4, -0.6, 0.32, STONE);
    if (seats) {
      for (const w of [-1, 1]) {
        put(w * 2.6, -1.9, 2, 0.55, 0.1, 0.55, WOOD, true);
        put(w * (cut - 2.4), -2, 4.2, 1.3, 0.1, 0.6, GRANITE, true);
        for (const k of [-1.4, -0.5, 0.5, 1.4]) {
          const [u, v] = [w * (cut - 2.4) + k, (out - 2) * side];
          b.shrub(u * c + v * s, 0.58, v * c - u * s, 0.55, 0.9);
        }
      }
    }
    put(0, -0.4, 2 * cut + 1.6, 1.85, top, top + 0.22, STONE, false, "beam");
    const n = Math.round(cut);
    for (let i = 0; i <= n; i++) put((i / n - 0.5) * 2 * cut, 0, 0.1, 0.1, top + 0.22, top + 1.3, STEEL, true);
    for (const y of [top + 0.7, top + 1.24]) put(0, 0, 2 * cut + 0.1, 0.08, y, y + 0.08, STEEL, true);
  },
});

const cloths = [0xb8584a, 0x3f7580, 0xd2a24c, 0xe6e0d0, 0x5d7f62];
/** Parasols in loose rows along the beach, and the watch between them. */
const beach = ([x, z], places) => ({
  key: "beach",
  x: x * M,
  z: z * M,
  preserve: true,
  box: around(x, z, 124, 16),
  draw(b) {
    for (const [i, [u, v]] of places.entries()) {
      const f = b.at((x + u) * M, (z + v) * M);
      f.cylinder(0, 1.15, 0, 0.07, 0.07, 2.3, WHITE, 5, true);
      f.cylinder(0, 2.4, 0, 0.1, 1.7, 0.7, cloths[(i * 3) % cloths.length], 8);
      f.box(1.5, 0.3, 0.2, 0.7, 0.28, 1.9, i % 2 ? 0xdcd4c2 : 0x8fb0b4, 0.2, true);
      if (i % 3) f.person(-1.3, 0, 0.8, i);
    }
    const f = b.at(x * M, (z - 2) * M);
    for (const [u, v] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) f.box(u, 1.4, v, 0.24, 2.8, 0.24, TIMBER);
    f.box(0, 2.9, 0, 3.2, 0.25, 3.2, TIMBER);
    f.box(0, 4, -0.4, 2.3, 2, 1.9, WHITE);
    f.roof(0, 5.4, -0.2, 3.4, 0.9, 3.2, 0xb8584a, { top: [0.3, 0.3] });
  },
});

export { beach, church, culvert, pagoda, pavilion, slipway };
