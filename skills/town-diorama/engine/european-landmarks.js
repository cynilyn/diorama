// The landmarks of an old European town: its square, town hall and church, a castle, a windmill and others. All of them
// are made up: photographs in the public domain told what such places have, and none of these is one of theirs. A plan
// names them in `landmarks`, see landmark-kinds.js. Each is drawn in metres around its place, +x east, +z south, and
// turned as a whole.
import { LANDMARKS, onMap, outlineOf } from "./landmark-kinds.js";
import { makeAbbey, makeFair, makeTulips } from "./european-grounds.js";
import { makeCargo } from "./european-cargo.js";
import { makeMarket } from "./european-market.js";
import { makeSouthern } from "./southern-landmarks.js";
import { southern } from "./theme.js";

const STONE = 0xc4b79f,
  PALE = 0xded3bd,
  SAND = 0xb59a78,
  PLASTER = 0xeee5d2,
  SLATE = 0x484f57,
  CLAY = 0xb45a34,
  OXBLOOD = 0x6a2f27,
  TIMBER = 0x4a3428,
  WOOD = 0x7d5a40,
  DARK = 0x2c373e,
  IRON = 0x33383a,
  GOLD = 0xd0a548,
  COPPER = 0x7fa898,
  WATER = 0x6f9fae,
  WHITE = 0xf1ecdf,
  LAMP = 0xffe2a8;
const M = 1 / 150;
/** The builder `b` of a model, see regional-models.js, on a ground that is turned with the landmark. Its middle is `from` metres along x. */
function turned(b, landmark, from = 0) {
  const yaw = ((landmark.turn ?? 0) * Math.PI) / 180,
    on = (x, y, z) => {
      const [u, v] = onMap(landmark, [x - from, z]);
      return [u, y, v];
    };
  return {
    box: (x, y, z, wide, high, deep, color, way = 0, ...more) => b.box(...on(x, y, z), wide, high, deep, color, way + yaw, ...more),
    beam: (x, y, z, wide, high, deep, color, way = 0) => b.beam(...on(x, y, z), wide, high, deep, color, way + yaw),
    paving: (x, y, z, wide, high, deep, way = 0) => b.paving(...on(x, y, z), wide, high, deep, way + yaw),
    roof: (x, y, z, wide, high, deep, color, { yaw: way = 0, ...more } = {}) => b.roof(...on(x, y, z), wide, high, deep, color, { ...more, yaw: way + yaw }),
    cylinder: (x, y, z, top, bottom, high, color, segments = 16, detail = false, lit = false, tiled = false, way = 0) =>
      b.cylinder(...on(x, y, z), top, bottom, high, color, segments, detail, lit, tiled, way + yaw),
    ridge: (points, ...more) => b.ridge(points.map((q) => on(...q)), ...more),
    tree: (x, y, z, ...more) => b.tree(...on(x, y, z), ...more),
    shrub: (x, y, z, ...more) => b.shrub(...on(x, y, z), ...more),
    person: (x, y, z, way = 0, ...more) => b.person(...on(x, y, z), way + yaw, ...more),
    seated: (x, y, z, way = 0, ...more) => b.seated(...on(x, y, z), way + yaw, ...more),
  };
}

/** A window with a round head on a wall that looks along `yaw` (0 south, a quarter turn east). */
function arched(b, x, y, z, wide, high, yaw = 0) {
  const [ox, oz] = [Math.sin(yaw), Math.cos(yaw)];
  b.box(x, y, z, wide + 0.4, high + 0.3, 0.12, PALE, yaw, true);
  b.box(x + ox * 0.08, y, z + oz * 0.08, wide, high, 0.12, DARK, yaw, true, true);
  // The head: three narrower steps come close to a round one.
  [[0.86, 0.22], [0.6, 0.42], [0.3, 0.56]].forEach(([part, up]) => {
    b.box(x + ox * 0.02, y + high / 2 + (up * wide) / 2, z + oz * 0.02, wide * part + 0.36, 0.2, 0.1, PALE, yaw, true);
    b.box(x + ox * 0.09, y + high / 2 + (up * wide) / 2 - 0.1, z + oz * 0.09, wide * part, 0.2, 0.1, DARK, yaw, true, true);
  });
}
const darker = (color, by) => [16, 8, 0].reduce((sum, bits) => sum + (Math.round(((color >> bits) & 255) * by) << bits), 0);
/**
 * A tiled roof over a rectangle, with its ridge along x or, `along` "z", along z. Its ends show the `wall` below their tiles,
 * and a row of round tiles lies on the ridge. `ends` are those that can be seen, -1 west or north and 1 east or south.
 */
function gabled(b, x, y, z, wide, high, deep, color, wall, { along = "x", ends = [-1, 1] } = {}) {
  const way = along === "x",
    [long, across] = way ? [wide, deep] : [deep, wide],
    on = (t) => (way ? [x + t, z] : [x, z + t]);
  b.roof(x, y, z, wide, high, deep, color, { top: way ? [wide, 0] : [0, deep], tiled: true });
  // It lies on the end of the roof. What is drawn further in would be hidden by that.
  const part = 1 - 1.1 / across;
  for (const end of ends) {
    const [gx, gz] = on(end * (long / 2 + 0.01));
    b.roof(gx, y - (high * (1 - part)) / 2, gz, way ? 0.12 : across * part, high * part, way ? across * part : 0.12, wall, { top: way ? [0.12, 0] : [0, 0.12] });
  }
  b.beam(x, y + high / 2, z, way ? long + 0.1 : 0.5, 0.22, way ? 0.5 : long + 0.1, darker(color, 0.72));
}
/** A lantern on an iron post. */
export function lantern(b, x, z) {
  b.cylinder(x, 0.25, z, 0.14, 0.22, 0.5, IRON, 8);
  b.cylinder(x, 1.9, z, 0.05, 0.07, 3, IRON, 8, true);
  b.box(x, 3.6, z, 0.34, 0.5, 0.34, LAMP, 0, false, true);
  b.roof(x, 4, z, 0.52, 0.34, 0.52, IRON, { top: [0, 0] });
}
/** A round table with chairs, and an umbrella over every other one. */
export function table(b, x, z, cloth, people, turn = 0) {
  b.cylinder(x, 0.72, z, 0.42, 0.42, 0.06, WHITE, 12, true);
  b.cylinder(x, 0.36, z, 0.04, 0.05, 0.7, IRON, 6, true);
  for (let k = 0; k < 3; k++) {
    const way = turn + (k * 2 * Math.PI) / 3,
      [cx, cz] = [x + Math.sin(way) * 0.85, z + Math.cos(way) * 0.85];
    b.box(cx, 0.42, cz, 0.42, 0.07, 0.42, WOOD, way, true);
    b.box(cx + Math.sin(way) * 0.2, 0.7, cz + Math.cos(way) * 0.2, 0.42, 0.5, 0.05, WOOD, way, true);
    if (k < people) b.seated(cx, 0, cz, way + Math.PI);
  }
  if (!cloth) return;
  b.cylinder(x, 1.4, z, 0.035, 0.035, 2.5, WHITE, 6, true);
  b.cylinder(x, 2.55, z, 0.05, 1.6, 0.5, cloth, 8);
}
/**
 * A market stall: a table with a cloth before it below a striped roof. `ware` are crates of what grows ("crates"),
 * flowers in buckets ("flowers") or loaves on boards and in baskets ("bread"), in the colours of `goods`.
 */
function stall(b, x, z, yaw, cloth, ware, goods) {
  const at = (s, y, t) => insert([x + s * Math.cos(yaw) + t * Math.sin(yaw), z - s * Math.sin(yaw) + t * Math.cos(yaw)], y),
    tone = (n) => goods[n % goods.length];
  for (const s of [-1.5, 1.5]) for (const t of [-0.9, 0.9]) b.box(...at(s, 1.15, t), 0.09, 2.3, 0.09, WOOD, yaw, true);
  b.box(...at(0, 0.44, 0.3), 2.8, 0.84, 0.84, 0x6b4c36, yaw);
  b.box(...at(0, 0.89, 0.32), 3, 0.06, 1, WOOD, yaw);
  // The cloth hangs down in folds.
  for (let i = 0; i < 7; i++) b.box(...at(-1.26 + i * 0.42, 0.54, 0.84 + (i % 2) * 0.03), 0.42, 0.62, 0.04, i % 2 ? cloth : WHITE, yaw, true);
  // The board at the back stands higher.
  b.box(...at(0, 1.02, 0.05), 2.9, 0.2, 0.4, 0x8a6748, yaw, true);
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 5; i++) {
      const [s, y, t] = [-1.16 + i * 0.58, row ? 1.12 : 0.92, row ? 0.06 : 0.58],
        c = tone(i * 3 + row * 2 + (i >> 1));
      if (ware === "crates") {
        b.box(...at(s, y + 0.09, t), 0.52, 0.18, 0.4, 0xb58a5a, yaw, true);
        for (const [u, v, up] of [[-0.15, -0.09, 0], [0.02, -0.1, 0.02], [0.16, -0.08, 0], [-0.14, 0.09, 0.01], [0.03, 0.08, 0.05], [0.17, 0.09, 0]]) b.cylinder(...at(s + u, y + 0.21 + up, t + v), 0.045, 0.085, 0.12, c, 6, true);
        if ((i + row) % 2) b.box(...at(s, y + 0.3, t + 0.2), 0.15, 0.11, 0.015, WHITE, yaw, true);
      } else if (ware === "bread") {
        if (row && i % 2) {
          b.cylinder(...at(s, y + 0.1, t), 0.26, 0.2, 0.2, 0xa9824f, 10, true);
          for (const u of [-0.1, 0.02, 0.12]) b.cylinder(...at(s + u, y + 0.24, t + u * 0.6), 0.05, 0.1, 0.12, c, 6, true);
        } else for (const v of [-0.12, 0.02, 0.16]) b.ridge([at(s - 0.22, y, t + v), at(s + 0.22, y, t + v)], 0.13, 0.13, c, true);
      } else bouquet(b, at, s, y, t, 0.75, tone, i + row);
    }
  if (ware === "flowers") for (let i = 0; i < 4; i++) bouquet(b, at, -1.2 + i * 0.8, 0, 1.12, 1.15, tone, i + 5);
  else {
    // Empty crates and a sack beside it.
    for (const [y, turn] of [[0.12, 0.1], [0.36, -0.12]]) b.box(...at(-1.95, y, 0.1), 0.52, 0.22, 0.4, 0xb58a5a, yaw + turn, true);
    b.cylinder(...at(1.9, 0.3, 0.2), 0.16, 0.24, 0.6, 0xc9b78f, 8, true);
  }
  // Strips of cloth from the ridge to both eaves, with an edge that hangs.
  for (let i = 0; i < 6; i++) {
    const c = i % 2 ? WHITE : cloth;
    b.roof(...at(-1.5 + i * 0.6, 2.6, 0), 0.6, 0.62, 2.7, c, { top: [0.6, 0], yaw });
    for (const t of [-1.34, 1.34]) b.box(...at(-1.5 + i * 0.6, 2.2, t), 0.6, i % 2 ? 0.18 : 0.24, 0.03, c, yaw, true);
  }
  b.person(...at(0.1, 0, -0.7), yaw);
}
/** Flowers in a bucket on y, `size` times as large as one on the ground. */
function bouquet(b, at, s, y, t, size, tone, n) {
  const put = (u, h, v, ...more) => b.cylinder(...at(s + u * size, y + h * size, t + v * size), ...more, true);
  put(0, 0.14, 0, 0.17 * size, 0.13 * size, 0.28 * size, 0x8f9896, 8);
  put(0, 0.38, 0, 0.24 * size, 0.12 * size, 0.22 * size, 0x5d8447, 7);
  [[0, 0.02], [0.17, 0.05], [-0.15, 0.08], [0.06, -0.16], [-0.09, -0.13], [0.1, 0.18]].forEach(([u, v], i) => put(u, 0.52 + (i ? 0 : 0.06), v, 0.03 * size, 0.09 * size, 0.1 * size, tone(n + (i % 3 ? 0 : 1)), 6));
}
const insert = ([x, z], y) => [x, y, z];

/**
 * A cab for hire with its horse, which looks along `yaw` (0 east, a quarter turn north) from the axles on. The hood behind
 * is up, the coachman waits on the box, and a horse that stands for long has a blanket. After photographs in the public
 * domain of cab ranks around 1900. Heights are drawn 1.65 times as large, so that they are 0.8 of real ones here.
 */
export function cab(b, x, z, yaw, coat, paint, blanket) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)],
    at = (along, y, across) => [x + along * c + across * s, y, z - along * s + across * c],
    block = (along, y, across, long, high, wide, tone) => b.box(...at(along, y, across), long, high, wide, tone, yaw, true),
    bar = (points, wide, high, tone) => b.ridge(points.map((q) => at(...q)), wide, high, tone, true),
    [black, leather] = [0x23272a, 0x4a2f22];
  // Wheels with spokes, the rear ones larger.
  for (const [hub, r] of [[-0.75, 0.58], [1.05, 0.44]]) {
    const v = r * 0.72, // half its height
      mid = 0.04 + 0.924 * (v - 0.03); // so that the lowest side of the eight lies on the paving
    for (const side of [-0.66, 0.66]) {
      const rim = Array.from({ length: 9 }, (_, k) => [hub + r * Math.cos(((k + 0.5) * Math.PI) / 4), mid - 0.03 + (v - 0.03) * Math.sin(((k + 0.5) * Math.PI) / 4), side]);
      for (let k = 0; k < 8; k++) {
        // What stands upright would have no width as a ridge.
        if (k === 3 || k === 7) block(rim[k][0], mid, side, 0.06, v * 0.8, 0.07, black);
        else bar([rim[k], rim[k + 1]], 0.07, 0.06, black);
      }
      block(hub, mid, side, 0.04, 2 * v - 0.08, 0.04, paint);
      block(hub, mid, side, 2 * r - 0.1, 0.035, 0.04, paint);
      block(hub, mid, side, 0.13, 0.1, 0.12, paint);
    }
    block(hub, mid, 0, 0.07, 0.06, 1.3, black);
  }
  block(1.05, 0.46, 0, 0.16, 0.28, 0.5, black); // on which the front wheels turn
  // The body hangs between them like a boat, with a bench behind and one for the coachman high in front.
  bar([[-1.25, 0.62, 0], [-0.6, 0.42, 0], [0.25, 0.42, 0], [0.8, 0.62, 0]], 0.96, 0.16, paint);
  for (const side of [-0.5, 0.5]) bar([[-1.25, 0.76, side], [-0.6, 0.6, side], [0.1, 0.56, side]], 0.05, 0.3, paint);
  block(-0.85, 0.72, 0, 0.55, 0.22, 0.94, leather);
  block(0.98, 0.79, 0, 0.42, 0.42, 0.86, paint);
  block(0.98, 1.03, 0, 0.44, 0.06, 0.9, leather);
  bar([[1.17, 0.55, 0], [1.62, 0.55, 0]], 0.84, 0.05, black);
  block(1.62, 0.7, 0, 0.04, 0.3, 0.84, black);
  // The hood: a back, two sides and a roof with a fold.
  block(-1.28, 1.18, 0, 0.09, 0.96, 1.06, black);
  bar([[-1.34, 1.64, 0], [-0.85, 1.74, 0], [-0.3, 1.6, 0]], 1.1, 0.06, black);
  for (const side of [-0.52, 0.52]) block(-1.05, 1.31, side, 0.5, 0.78, 0.05, black);
  for (const side of [-0.475, 0.475]) b.box(...at(0.8, 0.98, side), 0.13, 0.2, 0.11, LAMP, yaw, true, true);
  b.seated(...at(1.02, 0.6, 0), yaw + Math.PI / 2);
  // The horse between the shafts.
  for (const side of [-0.36, 0.36]) bar([[1.3, 0.5, side], [3.6, 0.82, side]], 0.05, 0.05, leather);
  for (const [u, side] of [[2.35, -0.17], [2.45, 0.17], [3.4, -0.16], [3.5, 0.16]]) {
    block(u, 0.36, side, 0.13, 0.72, 0.13, coat);
    block(u + 0.02, 0.05, side, 0.17, 0.1, 0.15, black);
  }
  block(2.92, 0.9, 0, 1.45, 0.44, 0.5, coat);
  block(2.92, 1.14, 0, 1.3, 0.08, 0.36, coat);
  block(2.66, 0.99, 0, 0.94, 0.42, 0.56, blanket);
  bar([[3.45, 0.92, 0], [3.95, 1.4, 0]], 0.24, 0.32, coat);
  bar([[3.4, 1.15, 0], [3.86, 1.6, 0]], 0.09, 0.09, black);
  bar([[3.86, 1.44, 0], [4.32, 1.22, 0]], 0.2, 0.2, coat);
  for (const side of [-0.07, 0.07]) block(3.92, 1.74, side, 0.06, 0.13, 0.05, coat);
  block(3.5, 1.04, 0, 0.1, 0.56, 0.58, leather);
  bar([[2.24, 1.06, 0], [2.02, 0.5, 0]], 0.12, 0.1, black);
}
/** Lanterns of a square of the usual size, 53 by 41 m. */
const ON_SQUARE = [[-20, -15.5], [20, -17.6], [-20, 15.5], [21, 18.4], [-7.6, -7.6], [7.6, 7.6]];
const TRACKS = 2.5; // metres from the middle of a tram line that nothing may stand in, and the empty crates beside a stall neither
/**
 * What stands on a square that is `wide` by `deep` metres, as { at, draw }. What lies towards its sides goes out with
 * them, and what finds no room between the fountain, the `tram` and the rest is left out.
 */
export function furnish({ wide, deep, tram = [], look }) {
  const [a, c] = [wide / 2, deep / 2],
    out = (n, half, usual) => (Math.abs(n) > 10 ? n + Math.sign(n) * (half - usual) : n),
    place = ([x, z]) => [out(x, a, 26.5), out(z, c, 20.5)],
    taken = [[0, 0, 4.9]],
    list = [];
  /** `feet` are circles [x, z, radius] around the place that it takes. */
  const putAt = (kind, at, feet, draw, long = 0) => {
    if (kind === "fir" && list.some((thing) => thing.kind === kind)) return;
    // No cord hangs over the wire of a tram.
    if (long && tram.some(([u, v]) => Math.abs(u - at[0]) < long / 2 + TRACKS && Math.abs(v - at[1]) < TRACKS)) return;
    const round = feet.map(([x, z, r]) => [at[0] + x, at[1] + z, r]);
    if (round.some(([x, z, r]) => Math.abs(x) + r > a || Math.abs(z) + r > c || tram.some(([u, v]) => Math.hypot(u - x, v - z) < TRACKS + r + (kind === "stall" ? 0.6 : 0)) || taken.some(([u, v, s]) => Math.hypot(u - x, v - z) < r + s))) return;
    taken.push(...round);
    list.push({ kind, at, draw: (b) => draw(b, ...at) });
  };
  const put = (kind, q, ...more) => putAt(kind, place(q), ...more);
  const fruit = [0xc9473a, 0xe0a13a, 0x8fae4c, 0xd8773a],
    green = [0x5f8a45, 0x86a957, 0xd8d6bc],
    bloom = [0xd97f97, 0xe6c65f, 0xa58bc0, 0xcf5b4f],
    loaf = [0xc99a5c, 0xb07c42, 0xe0bd84],
    stalls = [[-20.5, -9.5, 0.3, 0xb0402f, "crates", fruit], [-14, -11.4, 0.12, 0x3f6b4a, "crates", green], [-20.8, -2.2, 1.4, 0x34597a, "flowers", bloom], [-20.6, 4.2, 1.6, 0xc08a34, "bread", loaf], [-14.6, 18.7, 3.2, 0xb0402f, "crates", green], [-8, 18.8, 3.1, 0x3f6b4a, "crates", fruit]];
  for (const q of ON_SQUARE) put("lantern", q, [[0, 0, 0.35]], lantern);
  if (look) for (const thing of market(look, a, c)) putAt(...thing);
  else for (const [x, z, ...ware] of stalls) put("stall", [x, z], [[0, 0, 1.6]], (b, u, v) => stall(b, u, v, ...ware));
  // Cabs wait in the north, behind a trough for their horses.
  if (!look) put("trough", [-12.4, -17.4], [[0, 0, 1.1]], (b, x, z) => {
    b.box(x, 0.25, z, 0.8, 0.5, 2.2, STONE);
    for (const side of [-1, 1]) {
      b.box(x + side * 0.34, 0.56, z, 0.12, 0.12, 2.2, STONE, 0, true);
      b.box(x, 0.56, z + side * 1.04, 0.56, 0.12, 0.12, STONE, 0, true);
    }
    b.box(x, 0.53, z, 0.56, 0.06, 1.96, WATER, 0, true);
  });
  if (deep >= 34 && !look) for (const [x, ...tones] of [[-5.4, 0x5a3a26, 0x5b2a26, 0x7a8a5c], [2.4, 0x2f2a28, 0x23382f, 0xa8553d], [10.2, 0x8a6a4c, 0x26364a, 0xb9a680]])
    put("cab", [x, -17.4], [[0.4, 0, 1], [-1.4, 0, 0.8], [-3.8, 0, 0.7]], (b, u, v) => cab(b, u, v, Math.PI, ...tones));
  // The tables of two cafés below limes.
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) put("table", [14.5 + i * 3.1, -14 + j * 3.3], [[0, 0, 1.2]], (b, x, z) => table(b, x, z, (i + j) % 2 || look === "christmas" ? null : 0xefe6d0, (i * 2 + j) % 4, i + j * 0.7));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) put("table", [16.4 + i * 3.2, 13.9 + j * 3.2], [[0, 0, 1.2]], (b, x, z) => table(b, x, z, (i + j) % 2 || look === "christmas" ? null : 0x9a3f33, (i + 2 * j) % 3, i * 0.9));
  const lime = (q) => put("tree", q, [[0, 0, 0.5]], (b, x, z) => {
    b.box(x, 0.06, z, 1.9, 0.12, 1.9, 0x7a6a55);
    b.tree(x, 0.1, z, 2.1);
  });
  for (const q of [[12, -4], [18, -3.4], [24, -4], [3, 18.6], [12.6, 17.6], [24.4, 12.4], [-24, 16.4], [-24, -14.5]]) lime(q);
  for (const x of [15, 21]) put("bench", [x, 1.4], [[-0.6, 0, 0.4], [0.6, 0, 0.4]], (b, u, v) => {
    b.box(u, 0.45, v, 2, 0.1, 0.5, WOOD, 0, true);
    for (const s of [-0.8, 0.8]) b.box(u + s, 0.2, v, 0.1, 0.42, 0.44, IRON, 0, true);
  });
  for (const [x, z, turn] of [[-17, -6, 3.6], [-15, -8, 0.4], [-17, 1, 4.6], [-16.4, 5, 4.4], [-10, 5.4, 0.2], [-12, -7.6, 3], [-9, 1, 1.4], [-8.2, 1.6, 4], [5.4, -5, 2.2], [6.2, -4.2, 5.2], [4.4, 5.6, 0.6], [-4.6, -7.4, 1.8], [-9.2, -16.1, 3.4], [3.2, -15.6, 3.3], [4, -15.5, 3]])
    put("person", [x, z], [[0, 0, 0.2]], (b, u, v) => b.person(u, 0, v, turn));
  // A larger one has more of all, in rows between the middle and its sides.
  const spare = (kind, x, z, ...more) => putAt(kind, [x, z], ...more),
    rows = (half, usual, step) => Array(Math.max(0, Math.floor((2 * half - 16) / step)) + 1).fill(0).map((_, i, all) => (i - (all.length - 1) / 2) * step).filter(() => half > usual + 4);
  for (const x of rows(a, 26.5, 9)) for (const z of [-c + 3.4, c - 3.4]) spare("tree", x, z, [[0, 0, 0.5]], (b, u, v) => (b.box(u, 0.06, v, 1.9, 0.12, 1.9, 0x7a6a55), b.tree(u, 0.1, v, 2.1)));
  for (const z of rows(c, 20.5, 9)) for (const x of [-a + 3.4, a - 3.4]) spare("tree", x, z, [[0, 0, 0.5]], (b, u, v) => (b.box(u, 0.06, v, 1.9, 0.12, 1.9, 0x7a6a55), b.tree(u, 0.1, v, 2.1)));
  for (const x of rows(a, 26.5, 17)) for (const z of [-c * 0.5, c * 0.5]) spare("lantern", x, z, [[0, 0, 0.35]], lantern);
  rows(a, 26.5, 7.5).forEach((x, i) => [-1, 1].forEach((side, k) => {
    const [, , , cloth, ware, goods] = stalls[(i * 2 + k) % stalls.length];
    if (Math.abs(x) > 8 && !look) spare("stall", x, side * (c * 0.5 + 3.4), [[0, 0, 1.9]], (b, u, v) => stall(b, u, v, side < 0 ? Math.PI : 0, cloth, ware, goods));
    spare("person", x + 2.4, side * (c * 0.5 - 0.6), [[0, 0, 0.2]], (b, u, v) => b.person(u, 0, v, i + k * 2.2));
  }));
  return list;
}

const square = {
  clearance: 0.0008,
  lamps: (o) => furnish(o).filter(({ kind }) => ["lantern", "lamps", "fir"].includes(kind)).map(({ at }) => at),
  draw(b, { wide, deep, tram, look }) {
    b.paving(0, -0.16, 0, wide + 0.4, 0.34, deep + 0.4);
    // Bands of darker setts lead to the fountain.
    const [u, v] = [wide / 2 - 6.5, deep / 2 - 7.5];
    for (const [w, d, dx, dz] of [[wide, 0.7, 0, 0], [0.7, deep, 0, 0], [2 * u, 0.5, 0, -v], [2 * u, 0.5, 0, v], [0.5, 2 * v, -u, 0], [0.5, 2 * v, u, 0]]) if (w > 0 && d > 0) b.box(dx, -0.13, dz, w, 0.32, d, 0x8d8272);
    b.cylinder(0, -0.1, 0, 6.6, 6.6, 0.3, 0x9a8e7c, 32);
    // The fountain: steps, a basin with eight sides, and a column with a figure of a woman with a jar.
    b.cylinder(0, 0.14, 0, 4.4, 4.6, 0.28, STONE, 8);
    b.cylinder(0, 0.62, 0, 3.6, 3.5, 0.9, PALE, 8);
    b.cylinder(0, 1.02, 0, 3.2, 3.2, 0.14, WATER, 8);
    b.cylinder(0, 1.12, 0, 3.75, 3.75, 0.1, STONE, 8, true);
    b.cylinder(0, 1.05, 0, 3.15, 3.15, 0.24, WATER, 8);
    b.cylinder(0, 2.1, 0, 0.42, 0.62, 2.2, STONE, 8);
    b.cylinder(0, 3.0, 0, 1.25, 0.4, 0.4, PALE, 16);
    b.cylinder(0, 3.9, 0, 0.24, 0.32, 1.6, STONE, 8);
    b.cylinder(0, 5.3, 0, 0.2, 0.44, 1.3, COPPER, 10);
    b.cylinder(0, 6.1, 0, 0.17, 0.17, 0.36, COPPER, 10);
    b.box(0.38, 5.7, 0.1, 0.3, 0.42, 0.3, COPPER, 0.4, true);
    for (let k = 0; k < 4; k++) b.box(Math.sin((k * Math.PI) / 2) * 1, 2.3, Math.cos((k * Math.PI) / 2) * 1, 0.07, 1.2, 0.07, 0xcfe3e6, 0, true);
    for (const { draw } of furnish({ wide, deep, tram, look })) draw(b);
  },
};

/** The gable of a timbered front that looks south, `half` metres to both sides and `rise` up from y. */
function timbered(b, z, half, y0, y1, step, tone) {
  for (let s = -half; s <= half + 0.01; s += step) b.box(s, (y0 + y1) / 2, z, 0.24, y1 - y0, 0.12, tone, 0, true);
  for (const y of [y0, (y0 + y1) / 2 - 0.5, y1]) b.box(0, y, z, 2 * half + 0.24, 0.24, 0.13, tone, 0, true);
}

/** The town hall of the south: ochre plaster over an arcade of white stone, a balcony for speeches, and a slender tower with bells. */
function southHall(b) {
  const [OCHRE, TILE, SHUTTER] = [0xdf9f5c, 0xc27449, 0x3f6650];
  b.box(0, 0.1, 0.4, 19, 0.4, 15.4, PALE);
  b.box(0, 2.6, -2, 17.6, 5.2, 9.6, PALE);
  for (let i = 0; i < 6; i++) {
    const s = -8.2 + i * 3.28;
    b.box(s, 2.7, 5.6, 0.9, 5, 0.9, WHITE);
    if (i > 4) continue;
    b.beam(s + 1.64, 4.75, 5.6, 2.6, 0.9, 0.9, WHITE);
    for (const way of [-1, 1]) b.beam(s + 1.64 + way * 1, 4.1, 5.6, 0.45, 0.5, 0.86, WHITE);
    b.box(s + 1.64, 2, 2.9, 1.5, 3, 0.14, i === 2 ? WOOD : DARK, 0, true, i !== 2);
  }
  b.beam(0, 8, 0.2, 18, 5.6, 12.2, OCHRE);
  for (const [y, high] of [[5.3, 0.34], [8.1, 0.2], [10.75, 0.4]]) b.beam(0, y, 0.2, 18.4, high, 12.6, WHITE);
  for (const s of [-8.8, 8.8]) for (const z of [-5.8, 6.2]) b.box(s, 8, z, 0.6, 5.2, 0.6, WHITE, 0, true);
  const pane = (x, y, z, yaw, lit) => {
    const [ox, oz] = [Math.sin(yaw), Math.cos(yaw)];
    b.box(x, y, z, 1.4, 1.8, 0.1, WHITE, yaw, true);
    b.box(x + ox * 0.06, y, z + oz * 0.06, 1, 1.6, 0.1, DARK, yaw, true, lit);
    for (const way of [-0.92, 0.92]) b.box(x + oz * way + ox * 0.06, y, z - ox * way + oz * 0.06, 0.6, 1.7, 0.1, SHUTTER, yaw, true);
  };
  for (let i = 0; i < 5; i++) for (const y of [6.8, 9.4]) {
    pane(-7.2 + i * 3.6, y, 6.36, 0, i % 2 === 0);
    pane(-7.2 + i * 3.6, y, -5.96, Math.PI, i % 2 > 0);
  }
  for (const side of [-1, 1]) for (const t of [-3.8, 0.2, 4.2]) for (const y of [6.8, 9.4]) pane(side * 9.06, y, t, (side * Math.PI) / 2, t > 0);
  for (const side of [-1, 1]) for (const t of [-5, -2, 1]) {
    b.box(side * 8.84, 2.1, t, 0.1, 2.9, 1.5, WHITE, 0, true);
    b.box(side * 8.9, 2, t, 0.1, 2.6, 1.1, t === -2 ? WOOD : DARK, 0, true, t === 1);
  }
  b.box(0, 5.7, 7, 5.4, 0.22, 1.4, WHITE);
  b.box(0, 6.45, 7.62, 5.4, 0.1, 0.08, IRON, 0, true);
  for (let s = -2.6; s <= 2.61; s += 0.4) b.box(s, 6.1, 7.62, 0.06, 0.7, 0.06, IRON, 0, true);
  for (const side of [-1, 1]) b.box(side * 2.66, 6.45, 7, 0.08, 0.1, 1.3, IRON, 0, true);
  b.roof(0, 12.1, 0.2, 19.6, 2.3, 13.8, TILE, { top: [8, 0], tiled: true });
  // The tower rises behind the middle of the front.
  b.box(0, 13, 1.6, 3.6, 7, 3.6, OCHRE);
  for (const y of [13.4, 16.5]) b.beam(0, y, 1.6, 4, 0.3, 4, WHITE);
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const [ox, oz] = [Math.sin(yaw), Math.cos(yaw)];
    b.box(ox * 1.84, 15, 1.6 + oz * 1.84, 2.1, 2.1 / 1.65, 0.1, WHITE, yaw, true);
    b.box(ox * 1.9, 15, 1.6 + oz * 1.9, 1.7, 1.7 / 1.65, 0.1, 0x26364a, yaw, true);
    b.box(ox * 1.97, 15.2, 1.6 + oz * 1.97, 0.12, 0.45, 0.05, GOLD, yaw, true, true);
    for (const [s, t] of [[1.35, 1.35]]) b.box(ox * s + oz * t, 17.7, 1.6 + oz * s - ox * t, 0.6, 2.2, 0.6, OCHRE, 0);
  }
  b.box(0, 17.4, 1.6, 0.9, 0.9, 0.9, GOLD, 0, true);
  b.beam(0, 18.95, 1.6, 3.8, 0.35, 3.8, WHITE);
  b.roof(0, 19.9, 1.6, 4.2, 1.6, 4.2, TILE, { top: [0, 0], tiled: true });
  b.cylinder(0, 21.3, 1.6, 0.05, 0.05, 1.4, IRON, 6, true);
  for (const [dx, dz, turn] of [[-3, 6.9, 1], [4.6, 4.2, 5]]) b.person(dx, 0.3, dz, turn);
}

/** The beams of its front by its look. */
const BEAMS = { red: OXBLOOD, green: 0x3c5142, brown: 0x5b4230 };
const townHall = {
  draw(b, { look }) {
    if (look === "plaster") return southHall(b);
    const FRAME = BEAMS[look] ?? OXBLOOD;
    // An arcade of stone, open to the square, and two floors of timber over it.
    b.box(0, 0.1, 0.4, 19, 0.4, 15.4, STONE);
    b.box(0, 2.3, -2, 17.6, 4.6, 9.6, SAND);
    for (let i = 0; i < 6; i++) {
      const s = -8.2 + i * 3.28;
      b.box(s, 2, 5.6, 1, 3.6, 1, STONE);
      if (i < 5) {
        b.beam(s + 1.64, 4.2, 5.6, 2.6, 0.9, 0.9, STONE);
        for (const way of [-1, 1]) b.beam(s + 1.64 + way * 0.95, 3.55, 5.6, 0.45, 0.5, 0.86, STONE);
        b.box(s + 1.64, 2, 2.9, 1.4, 2.9, 0.14, i === 2 ? WOOD : DARK, 0, true, i !== 2);
      }
    }
    // Windows with frames of stone in its sides and its back, as people walk past them.
    for (const [x, z, yaw] of [...[-5, -2, 1].flatMap((t) => [[8.8, t, Math.PI / 2], [-8.8, t, -Math.PI / 2]]), ...[-6.4, -3.2, 0, 3.2, 6.4].map((s) => [s, -6.8, Math.PI])]) {
      const door = z === -2 || (x === 0 && z < -6),
        out = (by, y, w, h, tone, lit = false) => b.box(x + Math.sin(yaw) * by, y, z + Math.cos(yaw) * by, w, h, 0.1, tone, yaw, true, lit);
      out(door ? 0.17 : 0.04, door ? 1.75 : 2.2, 1.9, door ? 2.9 : 2, STONE);
      out(door ? 0.23 : 0.1, door ? 1.65 : 2.2, 1.4, door ? 2.7 : 1.6, door ? WOOD : DARK, !door && x + z > 0);
      if (!door) {
        out(0.15, 2.2, 0.09, 1.6, WHITE);
        out(0.15, 2.45, 1.4, 0.09, WHITE);
      }
    }
    for (const x of [-8.6, 8.6]) for (const z of [-6.6, 2.6]) b.box(x, 2.3, z, 0.7, 4.6, 0.7, STONE, 0, true);
    b.box(0, 0.75, -2, 17.9, 0.9, 9.9, STONE, 0, true);
    b.beam(0, 7.4, 0.2, 18.4, 5.6, 12.4, PLASTER);
    b.beam(0, 4.75, 0.2, 18.8, 0.34, 12.8, FRAME);
    timbered(b, 6.46, 9.05, 4.9, 10.1, 1.81, FRAME);
    timbered(b, -6.06, 9.05, 4.9, 10.1, 1.81, FRAME);
    for (const side of [-1, 1]) {
      for (let t = -6; t <= 6.4; t += 1.55) b.box(side * 9.24, 7.5, 0.2 + t, 0.12, 5.2, 0.22, FRAME, 0, true);
      for (const y of [4.95, 7.4, 10.1]) b.box(side * 9.24, y, 0.2, 0.13, 0.24, 12.6, FRAME, 0, true);
      for (const y of [6.3, 8.9]) for (const t of [-3.7, 0.95, 4]) b.box(side * 9.3, y, 0.2 + t, 0.12, 1.3, 1, DARK, 0, true, true);
    }
    for (let i = 0; i < 5; i++)
      for (const y of [6.15, 8.75]) {
        const s = -7.24 + i * 3.62;
        b.box(s, y, -6.14, 1.5, 1.5, 0.1, WHITE, 0, true);
        for (const way of [-0.36, 0.36]) b.box(s + way, y, -6.2, 0.6, 1.3, 0.1, DARK, 0, true, i % 2 > 0);
        b.box(s, y, 6.54, 1.5, 1.5, 0.1, WHITE, 0, true);
        for (const way of [-0.36, 0.36]) b.box(s + way, y, 6.6, 0.6, 1.3, 0.1, DARK, 0, true, i % 2 === 0);
        b.box(s, y - 0.86, 6.8, 1.6, 0.24, 0.4, TIMBER, 0, true);
        b.box(s, y - 0.64, 6.82, 1.5, 0.26, 0.4, i % 2 ? 0xb8433a : 0xcf6a78, 0, true);
      }
    // The roof with a gable in its middle that holds the clock, and a turret on the ridge.
    gabled(b, 0, 13.4, 0.2, 19.4, 6.2, 13.8, CLAY, PLASTER);
    for (const side of [-1, 1]) {
      const x = side * 9.79;
      for (const [y, deep] of [[10.5, 12], [12.7, 7]]) b.box(x, y, 0.2, 0.1, 0.24, deep, FRAME, 0, true);
      for (const t of [-3.6, -1.2, 1.2, 3.6]) b.box(x, 11.6, 0.2 + t, 0.1, 2.1, 0.22, FRAME, 0, true);
      b.box(x, 14.1, 0.2, 0.1, 2.7, 0.22, FRAME, 0, true);
      for (const t of [-2.4, 0, 2.4]) b.box(x, 11.6, 0.2 + t, 0.12, 1.2, 0.9, DARK, 0, true, t !== 0);
    }
    b.beam(0, 11.2, 5.4, 6, 2.2, 3.6, PLASTER);
    b.roof(0, 14, 4, 7, 3.7, 6.2, CLAY, { top: [0, 6.2], tiled: true });
    b.roof(0, 13.8, 7.12, 5.9, 3.1, 0.2, PLASTER, { top: [0, 0.2] });
    for (const y of [10.2, 12.3]) b.box(0, y, 7.26, 6, 0.24, 0.12, FRAME, 0, true);
    for (const s of [-2.9, -1.5, 1.5, 2.9]) b.box(s, 11.2, 7.25, 0.2, 2.2, 0.1, FRAME, 0, true);
    b.box(0, 14.3, 7.25, 0.2, 1.6, 0.1, FRAME, 0, true);
    b.box(0, 12.5, 7.3, 2.5, 2.5 / 1.65, 0.16, WHITE);
    b.box(0, 12.5, 7.4, 2.1, 2.1 / 1.65, 0.1, 0x26364a, 0, true);
    b.box(0, 12.75, 7.47, 0.14, 0.5, 0.05, GOLD, 0, true, true);
    b.box(0.32, 12.5, 7.47, 0.7, 0.1, 0.05, GOLD, 0, true, true);
    b.box(0, 17.2, 0.2, 1.9, 2.4, 1.9, PLASTER);
    for (const yaw of [0, Math.PI / 2]) b.box(0, 17.6, 0.2, 0.9, 1.1, 1.96, DARK, yaw, true);
    b.cylinder(0, 19.6, 0.2, 0.1, 1.6, 2.6, COPPER, 8);
    b.cylinder(0, 21.4, 0.2, 0.05, 0.05, 1.4, IRON, 6, true);
    b.box(0.35, 21.7, 0.2, 0.8, 0.36, 0.05, GOLD, 0, true);
    for (const [dx, dz, turn] of [[-3, 6.9, 1], [4.6, 4.2, 5]]) b.person(dx, 0.3, dz, turn);
  },
};

const church = {
  clearance: 0.0008, // the churchyard lies on the lawn
  lamps: () => [[-21.8, 3]],
  draw(b, landmark) {
    const { look } = landmark;
    if (look === "campanile") return south.church.draw(b, landmark);
    // One of plaster below slate, one with an onion of copper on its tower, and an old one of bare stone below clay.
    const [WALL, FOOT, TILES, HAT] = { onion: [0xf0dfb4, STONE, CLAY, COPPER], stone: [0xc2b093, 0xa08d72, CLAY, CLAY] }[look] ?? [PLASTER, SAND, SLATE, SLATE];
    // The nave lies from west to east with a round choir at its end. The tower stands at the west.
    b.box(4, 0.2, 0, 32, 0.6, 14, STONE);
    b.box(4, 4.4, 0, 27, 8.6, 12, WALL);
    b.box(4, 0.8, 0, 27.4, 1.4, 12.4, FOOT);
    gabled(b, 4.4, 12.4, 0, 28.6, 7.6, 13.4, TILES, WALL, { ends: [1] });
    b.cylinder(17.5, 3.7, 0, 4.4, 4.4, 7.4, WALL, 8);
    b.cylinder(17.5, 0.8, 0, 4.6, 4.7, 1.4, FOOT, 8);
    b.cylinder(17.5, 9.5, 0, 0.1, 5, 4.4, TILES, 8, false, false, true);
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const s = -6 + i * 5;
        arched(b, s, 4.5, side * 6.04, 1.3, 3.6, side > 0 ? 0 : Math.PI);
        if (i < 4) {
          b.box(s + 2.5, 3.2, side * 6.5, 0.9, 6.2, 1.1, FOOT);
          b.roof(s + 2.5, 6.7, side * 6.5, 0.9, 0.9, 1.1, TILES, { top: [0.9, 0] });
        }
      }
    // The tower: three stages with ledges, a clock on each side, and a tall spire of slate with small ones around it.
    b.box(-13, 9.6, 0, 7.4, 19.2, 7.4, WALL);
    b.box(-13, 1, 0, 7.9, 1.8, 7.9, FOOT);
    for (const y of [7, 13.4, 19.3]) b.box(-13, y, 0, 7.9, 0.36, 7.9, STONE);
    for (const dx of [-3.6, 3.6]) for (const dz of [-3.6, 3.6]) b.box(-13 + dx, 9.6, dz, 0.7, 19, 0.7, FOOT, 0, true);
    for (let k = 0; k < 4; k++) {
      const yaw = (k * Math.PI) / 2,
        [ox, oz] = [Math.sin(yaw), Math.cos(yaw)];
      for (const s of [-1, 1]) arched(b, -13 + ox * 3.74 + s * oz, 16.2, oz * 3.74 - s * ox, 0.9, 2.2, yaw);
      b.box(-13 + ox * 3.76, 11, oz * 3.76, 2.2, 2.2 / 1.65, 0.14, 0x26364a, yaw, true);
      b.box(-13 + ox * 3.84, 11.24, oz * 3.84, 0.12, 0.6, 0.08, GOLD, yaw, true, true);
      b.box(-13 + ox * 3.84 + oz * 0.32, 11, oz * 3.84 - ox * 0.32, 0.7, 0.08, 0.08, GOLD, yaw, true, true);
      if (k !== 3) b.box(-13 + ox * 3.74, 4.6, oz * 3.74, 0.5, 1.8, 0.12, DARK, yaw, true);
      const [cx, cz] = [ox + oz, oz - ox];
      if (!["onion", "stone"].includes(look)) b.roof(-13 + cx * 3.2, 21, cz * 3.2, 1.3, 3.2, 1.3, HAT, { top: [0, 0] });
    }
    if (look === "onion") {
      b.cylinder(-13, 20.3, 0, 3.2, 4.9, 1.8, HAT, 8);
      for (const [y, top, bottom, high] of [[22, 3.9, 3.1, 1.6], [23.7, 3.1, 3.9, 1.8], [25.3, 1.4, 3.1, 1.4], [26.7, 0.9, 1.4, 1.4]]) b.cylinder(-13, y, 0, top, bottom, high, HAT, 8);
      b.cylinder(-13, 28.6, 0, 1.1, 0.9, 2.4, WALL, 8);
      b.cylinder(-13, 31.2, 0, 0.1, 1.6, 2.8, HAT, 8);
    } else if (look === "stone") b.cylinder(-13, 23.2, 0, 0.1, 5.5, 7.6, HAT, 4, false, false, false, Math.PI / 4);
    else {
      b.cylinder(-13, 20.4, 0, 3.4, 4.7, 2, HAT, 8);
      b.cylinder(-13, 28.6, 0, 0.12, 3.4, 14.6, HAT, 8);
    }
    const top = { onion: 32.8, stone: 27.2 }[look] ?? 36.2;
    b.cylinder(-13, top, 0, 0.32, 0.32, 0.4, GOLD, 10, true);
    b.box(-13, top + 1.1, 0, 0.12, 2, 0.12, GOLD, 0, true);
    b.box(-13, top + 1.4, 0, 0.12, 0.12, 0.9, GOLD, 0, true);
    // The door looks west to the lane.
    b.box(-16.8, 1.9, 0, 0.3, 3.6, 2.8, STONE, 0, true);
    b.box(-16.98, 1.7, 0, 0.12, 3, 2, WOOD, 0, true);
    b.box(-17.6, 0.16, 0, 1.6, 0.3, 3.6, STONE);
    // The churchyard: a wall with a gate to the lane, a way of flagstones to the door and along both sides, old
    // stones in the grass, and benches below the trees.
    const [w, d] = [23.6, 11.3];
    const wall = (x0, z0, x1, z1) => {
      const [long, yaw] = [Math.hypot(x1 - x0, z1 - z0), Math.atan2(-(z1 - z0), x1 - x0)];
      b.box((x0 + x1) / 2, 0.35, (z0 + z1) / 2, long, 1.1, 0.4, FOOT, yaw);
      b.beam((x0 + x1) / 2, 0.96, (z0 + z1) / 2, long + 0.1, 0.12, 0.56, STONE, yaw);
    };
    for (const side of [-1, 1]) {
      wall(-w, side * 1.7, -w, side * d);
      wall(-w, side * d, w, side * d);
      b.box(-w, 0.9, side * 1.7, 0.7, 2.2, 0.7, FOOT);
      b.roof(-w, 2.2, side * 1.7, 0.9, 0.4, 0.9, STONE, { top: [0, 0] });
      // The wings of the gate stand open.
      for (let i = 0; i < 6; i++) b.box(-w + 0.3 + i * 0.22, 0.75, side * 1.42, 0.05, 1.25, 0.05, IRON, 0, true);
      for (const y of [0.35, 1.15]) b.beam(-w + 0.85, y, side * 1.42, 1.3, 0.06, 0.06, IRON);
    }
    wall(w, -d, w, d);
    // People stand on the flagstones at 0.
    b.box(-20.9, -0.04, 0, 5, 0.1, 2.2, 0xa89d8a);
    b.box(-25.6, -0.05, 0, 5, 0.1, 2.6, 0xa89d8a);
    for (const side of [-1, 1]) {
      b.box(-19.4, -0.05, side * 5, 1.6, 0.1, 8.6, 0xa89d8a);
      b.box(-0.4, -0.05, side * 8.6, 39.6, 0.1, 1.4, 0xa89d8a);
    }
    for (let i = 0; i < 13; i++)
      for (const side of [-1, 1]) {
        if ((i * 7 + side) % 5 === 0) continue;
        const [dx, tone] = [-15 + i * 2.7, [0x8f9189, 0xa59f90, 0x7d837c][(i + side + 1) % 3]],
          high = 0.8 + ((i * 5) % 4) * 0.14;
        b.box(dx, high / 2, side * 10.4, 0.62, high, 0.16, tone, 0.06 * ((i % 3) - 1), true);
        if (i % 3) b.box(dx, high + 0.07, side * 10.4, 0.4, 0.16, 0.16, tone, 0.06 * ((i % 3) - 1), true);
        else for (const [y, wide, tall] of [[high + 0.25, 0.12, 0.5], [high + 0.3, 0.44, 0.12]]) b.box(dx, y, side * 10.4, wide, tall, 0.12, tone, 0, true);
        if (i % 2) b.box(dx, 0.14, side * 9.95, 0.5, 0.22, 0.3, [0xd97f97, 0xe6c65f, 0xf1ecdf][i % 3], 0, true);
      }
    for (const [dx, dz, r] of [[-21, 8.6, 2.4], [22, 6.2, 2.4], [22, -6.2, 2.2], [-21, -8.7, 2.2]]) b.tree(dx, 0, dz, r);
    for (const [dx, dz] of [[-17.6, 5.6], [-17.6, -5.6]]) {
      b.beam(dx, 0.45, dz, 0.5, 0.1, 1.9, WOOD);
      b.beam(dx + 0.26, 0.8, dz, 0.07, 0.44, 1.9, WOOD);
      for (const v of [-0.7, 0.7]) b.box(dx, 0.2, dz + v, 0.44, 0.42, 0.1, IRON, 0, true);
    }
    b.seated(-17.6, 0, 6, -Math.PI / 2);
    b.seated(-17.6, 0, 5.2, -Math.PI / 2);
    for (const [dx, dz, turn] of [[-20.2, 0.5, 1.4], [-21, -0.5, 0.6], [3, 8.7, 1.5], [9.4, 8.9, 0]]) b.person(dx, 0, dz, turn);
    lantern(b, -21.8, 3);
  },
};

/** The teeth of a wall around the flat top of a round tower. */
function merlons(b, x, y, z, r, count, color) {
  for (let k = 0; k < count; k++) {
    const a = (k * 2 * Math.PI) / count;
    b.box(x + Math.sin(a) * r, y + 0.5, z + Math.cos(a) * r, (r * Math.PI) / count, 1.1, 0.6, color, a);
  }
}

const ruin = {
  clearance: 0.0008,
  lamps: () => [[3.4, 9.4]],
  draw(b) {
    // What a castle has left: a round tower with a wooden gallery, which the town keeps in repair. In the south it is one of
    // those from which they looked out for pirates, with a flat top.
    b.cylinder(0, 6.5, 0, 3.3, 3.8, 13, SAND, 20);
    b.cylinder(0, 0.6, 0, 4, 4.3, 1.4, STONE, 20);
    b.cylinder(0, 13.3, 0, 4.2, 3.5, 0.8, STONE, 20);
    if (southern) merlons(b, 0, 13.7, 0, 3.9, 12, SAND);
    else {
      b.cylinder(0, 14.8, 0, 4, 4, 2.3, TIMBER, 16);
      for (let k = 0; k < 8; k++) b.box(Math.sin((k * Math.PI) / 4) * 3.98, 15, Math.cos((k * Math.PI) / 4) * 3.98, 0.9, 0.9, 0.16, DARK, (k * Math.PI) / 4, true, k % 2 === 0);
      b.cylinder(0, 18.4, 0, 0.1, 4.8, 5.2, CLAY, 8, false, false, true);
    }
    const mast = southern ? 15.4 : 21.8;
    b.box(0, mast, 0, 0.06, southern ? 4 : 2.2, 0.06, IRON, 0, true);
    b.box(0.6, mast + (southern ? 1.7 : 0.7), 0, 1.2, 0.5, 0.05, 0xb8392f, 0, true);
    for (const [y, k] of [[4, 0.2], [7.4, 1.9], [9.6, 5.6], [5.8, 3.8]]) b.box(Math.sin(k) * 3.6, y, Math.cos(k) * 3.6, 0.5, 1.3, 0.3, DARK, k, true);
    b.box(0, 1.6, 3.9, 1.4, 2.6, 0.5, WOOD, 0, true);
    // Its ring wall, broken off at another height every few metres, with a gap to the way and one where it fell down the hill.
    const rim = [[3.2, 11], [13.5, 8], [15, -3], [11.5, -11], [0, -12.6], [-11.5, -10.5], [-15, -1], [-12.5, 8.4], [-3.2, 11]],
      tops = [3.4, 2.3, 3, 1.5, 0.8, 2.6, 4.2, 3.6, 1.9, 1.1, 2.8, 3.8, 2.2];
    let n = 0;
    rim.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = rim[i],
        [dx, dz] = [x1 - x0, z1 - z0],
        long = Math.hypot(dx, dz),
        count = Math.round(long / 2.3);
      for (let k = 0; k < count; k++) {
        if (i === 4 && k > 1 && k < 4) continue;
        const t = (k + 0.5) / count,
          high = tops[n++ % tops.length];
        b.box(x0 + dx * t, high / 2 - 0.2, z0 + dz * t, long / count + 0.1, high, 1.1, n % 3 ? SAND : 0xb9a680, Math.atan2(-dz, dx));
      }
    });
    // The gate has lost its arch, and stones lie where they fell.
    for (const s of [-3.4, 3.4]) b.box(s, 1.9, 11, 1.7, s < 0 ? 4.6 : 3.4, 1.7, STONE);
    for (const [u, v, size, turn] of [[-5.6, 13, 0.8, 0.4], [-6.8, 12.4, 0.5, 1.1], [8, 12, 0.7, 0.8], [16.6, 2, 0.8, 0.2], [16.2, 4.2, 0.6, 1.3], [-7, -3, 0.6, 0.5]]) b.box(u, size * 0.3, v, size * 1.3, size * 0.8, size, 0xb9a680, turn);
    // One gable of the great hall still stands, with nothing behind its windows.
    const [gx, gz] = [9.6, -3.4];
    for (const t of [-4, -1.35, 1.35, 4]) b.box(gx, 3.6, gz + t, 0.9, 7.6, 1.3, SAND);
    for (const [y, high] of [[0.7, 2.6], [4.1, 1], [7, 0.9]]) b.beam(gx, y, gz, 0.86, high, 9.2, SAND);
    b.roof(gx, 9.8, gz, 0.9, 4.8, 9.3, SAND, { top: [0.9, 1.5] });
    b.box(gx + 0.5, 9.4, gz, 0.1, 1.5, 0.8, DARK, 0, true);
    b.box(gx - 0.5, 9.4, gz, 0.1, 1.5, 0.8, DARK, 0, true);
    // Whoever came up looks over the vines and the roofs.
    for (const s of [-8.4, 9]) {
      b.beam(s, 0.45, 13.4, 1.9, 0.1, 0.5, WOOD);
      b.beam(s, 0.8, 13.14, 1.9, 0.44, 0.07, WOOD);
      for (const v of [-0.7, 0.7]) b.box(s + v, 0.05, 13.4, 0.1, 0.72, 0.44, IRON, 0, true);
    }
    b.seated(-8.8, 0, 13.4, 0);
    b.seated(-8, 0, 13.4, 0);
    b.seated(9.3, 0, 13.4, 0);
    lantern(b, 3.4, 9.4);
    b.box(-0.2, -0.05, 9.5, 2.4, 0.1, 10.9, 0xa89d8a);
    b.tree(-9.5, 0, 3.5, 2.6);
    b.shrub(11.6, 0, 3.4, 1, 1.2);
    b.shrub(-4, 0, -9.6, 1.2, 1.3);
    for (const [dx, dz, turn] of [[0.6, 7.2, 0.4], [1.4, 7, 5.6], [-1.2, 13.2, 0.1], [6.2, 2.2, 1.9]]) b.person(dx, 0, dz, turn);
  },
};

const leaves = [0x5c7d38, 0x6a8a3e, 0x527234, 0x748f42, 0x7d9440];
/**
 * Vines along a slope, line above line at one height, with walls of dry stone between their terraces. The maker found
 * the `rows`, in metres of the map, and the place of the `hut` of the vintners. Each part stands on the ground below it.
 */
const vineyard = {
  clearance: 0.0002,
  preserve: true, // no more is cleared than the meadow of the plan
  draw(b, { rows, hut }) {
    const at = (x, z) => b.at(x * M, z * M);
    rows.forEach((row, k) => row.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = row[i],
        long = Math.hypot(x1 - x0, z1 - z0),
        yaw = Math.atan2(-(z1 - z0), x1 - x0),
        here = at((x0 + x1) / 2, (z0 + z1) / 2),
        luck = (n) => ((i * 7 + k * 13 + n * 5) % 11) / 11;
      if (k % 4 === 3) here.box(0, 0.35, 0, long + 0.15, 0.9, 0.5, luck(1) < 0.5 ? 0xb3a588 : 0xa89b80, yaw);
      else {
        here.beam(0, 0.75, 0, long - 0.3, 1 + 0.2 * luck(2), 0.75, leaves[Math.floor(luck(3) * leaves.length)], yaw);
        here.box(0, 0.35, 0, 0.09, 2.6, 0.09, TIMBER, yaw, true); // it reaches the ground on the lower side
      }
      // Somebody looks after the grapes between two lines.
      if (i % 9 === 4 && k % 5 === 1) at((x0 + x1) / 2 + 1.35 * Math.sin(yaw), (z0 + z1) / 2 + 1.35 * Math.cos(yaw)).person(0, 0, 0, yaw + Math.PI);
    }));
    if (!hut) return;
    const home = at(...hut);
    home.box(0, 1.3, 0, 3.4, 2.8, 3, PLASTER);
    home.roof(0, 3.5, 0, 4.2, 1.8, 3.8, CLAY, { top: [0, 0], tiled: true });
    home.box(0, 1.05, 1.52, 0.9, 1.9, 0.08, WOOD, 0, true);
    at(hut[0] + 2.8, hut[1] + 1.5).person(0, 0, 0, 0.6);
  },
};

const windmill = {
  lamps: () => [[0, 7]],
  draw(b) {
    // A tower mill of white plaster on a foot of stone, with a gallery and a cap of shingles. Its sails face south.
    b.cylinder(0, 0.8, 0, 4.4, 4.7, 1.6, SAND, 16);
    b.cylinder(0, 6.3, 0, 3, 4.2, 9.6, WHITE, 16);
    b.cylinder(0, 4.3, 0, 5.6, 5.6, 0.24, WOOD, 16);
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8,
        [s, c] = [Math.sin(a), Math.cos(a)];
      b.box(s * 5.45, 4.85, c * 5.45, 0.09, 1, 0.09, WOOD, a, true);
      b.box(s * 5.4, 5.35, c * 5.4, 2.16, 0.09, 0.08, WOOD, a, true);
      if (k % 2) b.beam(s * 4.9, 3.7, c * 4.9, 0.14, 1.1, 0.14, WOOD, a);
    }
    b.cylinder(0, 11.3, 0, 3.3, 3.2, 0.5, TIMBER, 16);
    b.cylinder(0, 12.9, 0, 1.1, 3.3, 2.7, SLATE, 16);
    b.cylinder(0, 14.4, 0, 0.2, 1.1, 0.5, SLATE, 16);
    for (const [y, a] of [[7.4, 0.3], [9.4, 2], [7, 3.6], [9, 5.2]]) b.box(Math.sin(a) * (4.6 - y * 0.12), y, Math.cos(a) * (4.6 - y * 0.12), 0.8, 1, 0.5, DARK, a, true, true);
    b.box(0, 1.5, 4.5, 1.6, 2.6, 0.6, WOOD, 0, true);
    const yaw = 0.25,
      [ox, oz] = [Math.sin(yaw), Math.cos(yaw)],
      hub = [ox * 4.7, 12.2, oz * 4.7];
    b.beam(ox * 3.4, 12.2, oz * 3.4, 0.5, 0.36, 3.2, TIMBER, yaw);
    // Each sail is a spar with a lattice at one side. Heights are drawn larger than life, so that they lean by that.
    for (let k = 0; k < 4; k++) {
      const a = 0.42 + (k * Math.PI) / 2,
        on = (r, t) => {
          const across = Math.sin(a) * r + Math.cos(a) * t,
            up = Math.cos(a) * r - Math.sin(a) * t;
          return [hub[0] + across * oz, hub[1] + up / 1.65, hub[2] - across * ox];
        };
      b.ridge([on(0.2, 0), on(9.6, 0)], 0.26, 0.2, TIMBER);
      // Cloth is spread over the outer half of two of them.
      if (k % 2) for (let t = 0.3; t < 1.6; t += 0.3) b.ridge([on(4.6, t), on(9.3, t)], 0.06, 0.31, WHITE);
      for (const t of [0.8, 1.6]) b.ridge([on(2, t), on(9.4, t)], 0.1, 0.09, WOOD, true);
      for (let r = 2; r < 9.6; r += 0.92) b.ridge([on(r, -0.1), on(r, 1.7)], 0.09, 0.08, WOOD, true);
    }
    for (const [dx, dz, turn] of [[1.8, 6.6, 0.4], [-6.4, 4, 5]]) b.person(dx, 0, dz, turn);
    for (const [dx, dz] of [[3.4, 5.8], [4.2, 5.4], [3.7, 6.4]]) b.box(dx, 0.4, dz, 0.7, 0.7, 0.5, 0xd9cba6, dx, true);
    lantern(b, 0, 7);
  },
};

const crane = {
  draw(b) {
    // An old crane of the harbour: a round house of boards that turned on a wall of stone, with a long arm over the water in the west.
    b.cylinder(0, 1.5, 0, 2.7, 2.9, 3.6, SAND, 16);
    b.cylinder(0, 3.4, 0, 3.1, 3.1, 0.3, STONE, 16);
    b.cylinder(0, 5.4, 0, 2.8, 2.8, 3.8, TIMBER, 12);
    for (let k = 0; k < 12; k++) b.box(Math.sin((k * Math.PI) / 6) * 2.78, 5.4, Math.cos((k * Math.PI) / 6) * 2.78, 0.12, 3.8, 0.12, WOOD, (k * Math.PI) / 6, true);
    b.cylinder(0, 8.9, 0, 0.12, 3.5, 3.3, CLAY, 8, false, false, true);
    b.ridge([[2, 6.6, 0], [-3.2, 9.2, 0], [-7.4, 11, 0]], 0.62, 0.5, TIMBER);
    b.ridge([[-1.6, 5.2, 0], [-5.4, 10, 0]], 0.36, 0.3, WOOD);
    b.box(-7.2, 10.6, 0, 0.5, 0.5, 0.7, IRON, 0, true);
    b.beam(-7.2, 7.6, 0, 0.06, 5.8, 0.06, IRON);
    b.beam(-7.2, 4.4, 0, 1, 0.8, 1, WOOD);
    b.box(0, 2.6, 2.86, 1.3, 2.3, 0.3, WOOD, 0, true);
    for (const [dx, dz, turn] of [[2.7, 3.6, 2], [-1.4, 3.7, 0.3]]) b.person(dx, 1.4, dz, turn);
  },
};

/** A small church beside a lane: white walls, a turret with a bell, and a bench below a lime. */
const chapel = {
  clearance: 0.0008,
  lamps: () => [[2.6, 7]],
  draw(b) {
    b.box(0, 0.15, -1.4, 6.8, 0.5, 9.8, STONE);
    b.box(0, 2.6, -1.4, 6, 5, 9, WHITE);
    b.box(0, 0.7, -1.4, 6.3, 1.1, 9.3, SAND);
    gabled(b, 0, 6.9, -1.4, 7, 3.8, 9.8, CLAY, WHITE, { along: "z" });
    b.cylinder(0, 3, -6, 2.3, 2.3, 5.8, WHITE, 8);
    b.cylinder(0, 7, -6, 0.1, 2.7, 2.4, CLAY, 8, false, false, true);
    for (const side of [-1, 1]) for (const z of [-4, -1, 1.6]) arched(b, side * 3.04, 2.9, z, 0.8, 1.6, (side * Math.PI) / 2);
    b.box(0, 1.5, 3.14, 1.9, 2.9, 0.12, STONE, 0, true);
    b.box(0, 1.4, 3.22, 1.4, 2.5, 0.12, WOOD, 0, true);
    b.box(0, 6, 3.6, 0.8, 0.9, 0.1, DARK, 0, true, true);
    // The turret rides on the ridge above the door.
    b.box(0, 9.2, 1.6, 1.5, 2.6, 1.5, WHITE);
    for (const yaw of [0, Math.PI / 2]) b.box(0, 9.6, 1.6, 0.6, 1, 1.56, DARK, yaw, true);
    b.cylinder(0, 11, 1.6, 1, 1.25, 0.9, COPPER, 8);
    b.cylinder(0, 12.2, 1.6, 0.08, 1, 1.6, COPPER, 8);
    b.box(0, 13.5, 1.6, 0.1, 1.2, 0.1, GOLD, 0, true);
    b.box(0, 13.6, 1.6, 0.6, 0.1, 0.1, GOLD, 0, true);
    b.box(0, -0.05, 5.8, 1.8, 0.1, 5, 0xa89d8a);
    b.tree(-4.6, 0, 5.2, 2.3);
    b.beam(-4.4, 0.45, 6.9, 1.9, 0.1, 0.5, WOOD);
    for (const s of [-0.7, 0.7]) b.box(-4.4 + s, 0.2, 6.9, 0.1, 0.42, 0.44, IRON, 0, true);
    b.seated(-4.8, 0, 6.9, 0);
    b.person(0.5, 0, 5.4, 2.8);
    lantern(b, 2.6, 7);
  },
};

/** A farm between its fields: the house with its gable to the lane, a barn across the yard, a wagon and a dung heap. */
const farmstead = {
  clearance: 0.0008,
  lamps: () => [[-3.4, 5.5]],
  draw(b) {
    const POST = southern ? PLASTER : TIMBER, // no frame shows in the walls of the south
      BOARDS = 0x8a6a4c,
      EARTH = 0xb39f7c,
      THATCH = 0x9c5a38;
    b.box(2.6, -0.02, 4.4, 19, 0.12, 19.6, EARTH);
    // The house, half of stone and half of timber, under a large roof.
    const [hx, hz] = [-10.4, -0.6];
    b.box(hx, 1.7, hz, 8.8, 3.4, 15, PLASTER);
    b.box(hx, 0.4, hz, 9.1, 0.8, 15.3, SAND);
    b.beam(hx, 4.5, hz, 9.1, 2.4, 15.2, PLASTER);
    gabled(b, hx, 8.5, hz, 10.4, 5.8, 16.2, CLAY, PLASTER, { along: "z" });
    for (const side of [-1, 1]) {
      for (const [y, wide] of [[3.4, 9.1], [5.6, 9.1], [7.7, 5.2]]) b.box(hx, y, hz + side * (y > 6 ? 8.14 : 7.66), wide, 0.22, 0.12, POST, 0, true);
      for (const s of [-4.4, -2.2, 0, 2.2, 4.4]) b.box(hx + s, 4.5, hz + side * 7.66, 0.22, 2.2, 0.12, POST, 0, true);
      for (const s of [-1.2, 1.2]) b.box(hx + s, 6.7, hz + side * 8.14, 0.2, 1.9, 0.12, POST, 0, true);
      b.box(hx, 6.6, hz + side * 8.16, 0.9, 1.1, 0.12, DARK, 0, true, side > 0);
    }
    for (const s of [-2.6, 1.6]) b.box(hx + s, 2, hz - 7.56, 1, 1.2, 0.12, DARK, 0, true, s > 0);
    for (const side of [-1, 1]) {
      for (let t = -7.4; t <= 7.5; t += 2.1) b.box(hx + side * 4.58, 4.5, hz + t, 0.12, 2.3, 0.22, POST, 0, true);
      for (const y of [3.4, 5.6]) b.box(hx + side * 4.58, y, hz, 0.12, 0.22, 15.2, POST, 0, true);
      for (const t of [-5.3, -1.1, 3.1]) for (const y of [2, 4.5]) if (!(side > 0 && t === -1.1 && y === 2)) b.box(hx + side * 4.6, y, hz + t, 0.14, 1.2, 1, DARK, 0, true, y > 3);
    }
    for (const s of [-2.6, 2.6]) b.box(hx + s, 1.9, hz + 7.56, 1.1, 1.3, 0.12, DARK, 0, true, s > 0);
    for (const s of [-1.1, 1.1]) b.box(hx + s, 4.5, hz + 7.74, 0.9, 1.1, 0.12, DARK, 0, true, true);
    b.box(hx + 4.5, 1.4, hz - 1.1, 0.2, 2.5, 1.4, WOOD, 0, true);
    b.box(hx + 5.2, 0.15, hz - 1.1, 1.3, 0.3, 2, STONE, 0, true);
    b.box(hx + 1.4, 11.2, hz - 3, 1, 2.6, 1, CLAY);
    // The barn across the yard, of boards on a foot of stone, with a gate as high as a loaded wagon.
    const [bx, bz] = [6.2, -9.6];
    b.box(bx, 2.9, bz, 19.6, 5.8, 9.4, BOARDS);
    b.box(bx, 0.5, bz, 19.9, 1, 9.7, SAND);
    gabled(b, bx, 8.8, bz, 21, 6, 11, THATCH, BOARDS);
    for (let s = -9.4; s <= 9.5; s += 1.88) for (const side of [-1, 1]) b.box(bx + s, 3.4, bz + side * 4.74, 0.18, 4.8, 0.1, TIMBER, 0, true);
    for (const side of [-1, 1]) {
      for (let t = -4; t <= 4.1; t += 2) b.box(bx + side * 9.86, 3.4, bz + t, 0.1, 4.8, 0.18, TIMBER, 0, true);
      b.box(bx + side * 9.86, 5.7, bz, 0.12, 0.26, 9.5, TIMBER, 0, true);
      b.box(bx, 5.7, bz + side * 4.76, 19.6, 0.26, 0.12, TIMBER, 0, true);
      // Boards and the hatch of the hay loft, on the gable.
      for (let t = -4; t <= 4.1; t += 1) b.box(bx + side * 10.58, 5.9 + (4.6 - Math.abs(t)) * 0.49, bz + t, 0.08, (4.6 - Math.abs(t)) * 0.98, 0.14, TIMBER, 0, true);
      b.box(bx + side * 10.64, 7.3, bz, 0.1, 1.5, 1.4, DARK, 0, true);
    }
    for (const s of [-6.6, 0.9, 6.8]) b.box(bx + s, 2.6, bz - 4.8, 1.2, 1, 0.12, DARK, 0, true);
    b.box(bx + 0.9, 2.3, bz + 4.8, 4.2, 4.4, 0.14, DARK, 0, true);
    for (const side of [-1, 1]) b.box(bx + 0.9 + side * 3, 2.3, bz + 5.1, 2.1, 4.3, 0.16, WOOD, side * 0.5, true);
    for (const s of [-6.6, 6.8]) b.box(bx + s, 1.5, bz + 4.8, 1.3, 2.4, 0.12, TIMBER, 0, true);
    for (const s of [-3.4, 5.2]) b.box(bx + s, 4.6, bz + 4.8, 0.9, 0.9, 0.12, DARK, 0, true);
    // Sties along the eastern side, lower than the rest.
    b.box(14.4, 1.3, 2.4, 4.4, 2.6, 9.6, PLASTER);
    gabled(b, 14.4, 3.7, 2.4, 5.4, 2.2, 10.6, CLAY, PLASTER, { along: "z" });
    for (const z of [-0.6, 2.4, 5.4]) b.box(12.16, 1, z, 0.12, 1.7, 1.1, TIMBER, 0, true);
    // A dung heap, a trough and a hay wagon in the yard.
    b.roof(8.6, 0.6, 6.4, 4.2, 1.2, 3.2, 0x6a5238, { top: [2.6, 1.8] });
    b.box(-2.2, 0.4, -0.4, 0.9, 0.8, 2.8, STONE);
    b.box(-2.2, 0.78, -0.4, 0.6, 0.1, 2.4, WATER, 0, true);
    b.box(2.6, 1.1, 3.4, 4.6, 0.24, 1.9, WOOD, 0.3);
    b.roof(2.6, 1.95, 3.4, 4.8, 1.5, 2.1, 0xcdb260, { top: [3.8, 1.2], yaw: 0.3 });
    for (const s of [-1.5, 1.5]) for (const t of [-1, 1]) b.box(2.6 + s * 0.955 + t * 0.296, 0.55, 3.4 - s * 0.296 + t * 0.955, 1.1, 0.75, 0.12, TIMBER, 0.3, true);
    // Hens, the farmer and a fence at the lane.
    for (const [x, z] of [[5.2, 8.6], [5.9, 9.3], [4.4, 9.6], [6.8, 8.4], [-0.6, 6.8]]) b.box(x, 0.24, z, 0.42, 0.36, 0.24, x % 1 > 0.5 ? 0xe9e0cc : 0xa5603a, x * 3, true);
    for (const [x, z, turn] of [[0.4, 1.4, 2], [9.4, -3.2, 0.3]]) b.person(x, 0, z, turn);
    for (const [from, to] of [[-16.6, -6.4], [9.6, 16.8]]) {
      for (let x = from; x <= to + 0.01; x += (to - from) / 5) b.box(x, 0.5, 14, 0.14, 1, 0.14, WOOD, 0, true);
      for (const y of [0.45, 0.85]) b.box((from + to) / 2, y, 14, to - from, 0.1, 0.08, WOOD, 0, true);
    }
    b.tree(-3.6, 0, 9.6, 3.4);
    b.tree(-15.6, 0, 11, 2);
    b.shrub(-11.4, 0, 10.6, 0.9);
    b.shrub(-8.8, 0, 11.4, 0.8);
    lantern(b, -3.4, 5.5);
  },
};

/** The wall of a castle from one tower to the next with a walk behind its teeth. */
function rampart(b, [x0, z0], [x1, z1], high, tone) {
  const long = Math.hypot(x1 - x0, z1 - z0),
    yaw = Math.atan2(-(z1 - z0), x1 - x0),
    [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2],
    n = Math.floor(long / 2.2);
  b.box(x, high / 2, z, long, high, 1.7, tone, yaw);
  b.box(x, 0.5, z, long, 1, 2.1, 0xa08d72, yaw);
  b.box(x, high - 0.5, z, long, 0.3, 2.1, STONE, yaw, true);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    b.box(x0 + (x1 - x0) * t, high + 0.45, z0 + (z1 - z0) * t, 1.2, 0.9, 1.7, tone, yaw);
  }
}
/** A castle that still is lived in: walls with a round tower at each corner, a gate, the great tower, and the hall. */
const castle = {
  clearance: 0.0008,
  lamps: () => [[-3.8, 9], [5, -4]],
  draw(b) {
    const ROCK = 0xbcaa8b,
      [w, n, s] = [19, -17, 15];
    b.paving(0, -0.16, (n + s) / 2, 2 * w, 0.34, s - n);
    const corners = [[-w, n, 13], [w, n, 11], [w, s, 11], [-w, s, 12]];
    rampart(b, [-w, n], [w, n], 7, ROCK);
    for (const side of [-1, 1]) {
      rampart(b, [side * w, n], [side * w, s], 7, ROCK);
      rampart(b, [side * w, s], [side * 4.4, s], 7, ROCK);
    }
    corners.forEach(([x, z, high], k) => {
      b.cylinder(x, high / 2, z, 3.1, 3.5, high, ROCK, 18);
      b.cylinder(x, high + 0.5, z, 3.6, 3.1, 1.2, STONE, 18);
      if (southern) merlons(b, x, high + 1.1, z, 3.3, 10, ROCK);
      else {
        b.cylinder(x, high + 3.8, z, 0.1, 4, 5.6, SLATE, 8, false, false, true);
        b.cylinder(x, high + 6.9, z, 0.05, 0.05, 1, GOLD, 6, true);
      }
      for (let i = 0; i < 3; i++) {
        const a = Math.atan2(x, z) + (i - 1) * 0.9;
        b.box(x + Math.sin(a) * 3.2, high - 3.2 - i * 1.4, z + Math.cos(a) * 3.2, 0.5, 1.3, 0.5, DARK, a, true, (i + k) % 2 === 0);
      }
    });
    // The gate between two halves of a tower, with its grating drawn up.
    for (const side of [-1, 1]) {
      b.cylinder(side * 4, 5, s + 0.6, 2.3, 2.6, 10, ROCK, 16);
      b.cylinder(side * 4, 10.3, s + 0.6, 2.8, 2.3, 0.9, STONE, 16);
      if (southern) merlons(b, side * 4, 10.7, s + 0.6, 2.5, 8, ROCK);
      else b.cylinder(side * 4, 12.8, s + 0.6, 0.1, 3, 4.2, SLATE, 8, false, false, true);
      b.box(side * 4.2, 6.4, s + 2.96, 0.4, 1.4, 0.3, DARK, 0, true, true);
    }
    b.beam(0, 7, s, 4.4, 4.4, 4.2, ROCK);
    b.roof(0, southern ? 9.9 : 10.4, s, 4.6, southern ? 1.4 : 2.4, 4.8, southern ? CLAY : SLATE, { top: [4.6, 0], tiled: true });
    b.box(0, 7.6, s + 2.14, 1.5, 1.6, 0.12, 0x8f2f2a, 0, true);
    b.box(0, 7.6, s + 2.2, 0.5, 1.1, 0.08, GOLD, 0, true);
    for (let i = -2; i <= 2; i++) b.beam(i * 0.62, 4.4, s + 1, 0.1, 1.2, 0.1, IRON);
    b.box(0, -0.05, s + 4.3, 3.2, 0.12, 5, 0xa89d8a);
    // The great tower in the northwest.
    const [tx, tz] = [-10.4, -8.6];
    b.box(tx, 12, tz, 7.6, 24, 7.6, SAND);
    b.box(tx, 1, tz, 8.2, 2, 8.2, 0xa08d72);
    b.box(tx, 24.6, tz, 8.9, 1.4, 8.9, STONE);
    for (const side of [-1, 1]) for (const u of [-3.6, -1.2, 1.2, 3.6]) {
      b.box(tx + u, 25.8, tz + side * 4.1, 1.3, 1.1, 0.7, SAND);
      b.box(tx + side * 4.1, 25.8, tz + u, 0.7, 1.1, 1.3, SAND);
    }
    if (!southern) b.roof(tx, 28, tz, 6.4, 5.4, 6.4, SLATE, { top: [0, 0], tiled: true });
    const mast = southern ? 27.6 : 32;
    b.cylinder(tx, mast, tz, 0.06, 0.06, southern ? 5 : 3, IRON, 6, true);
    b.box(tx + 0.9, mast + (southern ? 1.9 : 0.8), tz, 1.7, 0.7, 0.06, 0xb8392f, 0, true);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      for (const y of [8, 14, 20]) b.box(tx + Math.sin(a) * 3.82, y, tz + Math.cos(a) * 3.82, y === 20 ? 1.2 : 0.6, 1.6, 0.14, DARK, a, true, y === 20);
    }
    // The hall along the northern wall, with tall windows and a stepped gable at its end.
    const [hx, hz, hw, hd] = [5.6, -11, 19, 8.4];
    b.box(hx, 4.6, hz, hw, 9.2, hd, PLASTER);
    b.box(hx, 0.8, hz, hw + 0.5, 1.6, hd + 0.5, SAND);
    if (southern) gabled(b, hx, 10.4, hz, hw + 0.8, 2.6, hd + 1, CLAY, PLASTER);
    else b.roof(hx, 12.1, hz, hw + 0.2, 6, hd + 1, CLAY, { top: [hw + 0.2, 0], tiled: true });
    if (!southern) for (const side of [-1, 1]) [[8.8, 1.2], [6.6, 1.2], [4.4, 1.2], [2.2, 1.6]].forEach(([deep, high], i) => b.beam(hx + (side * hw) / 2, 9.8 + i * 1.3, hz, 0.5, high, deep, PLASTER));
    for (let i = 0; i < 5; i++) {
      const x = hx - 7.4 + i * 3.7;
      arched(b, x, 6.6, hz + hd / 2 + 0.04, 1.2, 2.3);
      if (i === 1) b.box(x, 1.9, hz + hd / 2 + 0.06, 1.5, 2.8, 0.16, WOOD, 0, true);
      else b.box(x, 2.6, hz + hd / 2 + 0.05, 0.9, 1.3, 0.12, DARK, 0, true, i % 2 === 0);
    }
    // Stables and a shed lean on the eastern wall, and a well stands in the court.
    b.box(15.4, 1.8, 3.4, 5, 3.6, 10, 0xa57f58);
    gabled(b, 15.4, 4.7, 3.4, 5.6, 2.2, 10.6, CLAY, 0xa57f58, { along: "z" });
    for (const z of [0.4, 3.4, 6.4]) b.box(12.84, 1.4, z, 1.7, 2.4, 0.12, TIMBER, Math.PI / 2, true);
    b.cylinder(0, 0.5, 0, 1.3, 1.3, 1, STONE, 12);
    b.cylinder(0, 0.96, 0, 1, 1, 0.12, DARK, 12, true);
    for (const side of [-1, 1]) b.box(side * 1.2, 1.5, 0, 0.16, 2.2, 0.16, TIMBER, 0, true);
    b.roof(0, 3.1, 0, 3.2, 1.1, 2.2, CLAY, { top: [3.2, 0] });
    b.box(-9.4, -0.02, 7, 7, 0.12, 6.4, 0x7f9a55);
    b.tree(-9.4, 0.04, 7, 2.9);
    b.beam(-9.4, 0.45, 10.8, 1.9, 0.1, 0.5, WOOD);
    for (const v of [-0.7, 0.7]) b.box(-9.4 + v, 0.2, 10.8, 0.1, 0.42, 0.44, IRON, 0, true);
    b.seated(-9.8, 0, 10.8, 0);
    for (const [x, z, turn] of [[1.6, 1.8, 3.6], [2.4, 1.2, 5], [-3, 7.4, 0.4], [6, -5, 0.2], [8.8, 5, 1.6], [-0.8, 18.4, 3], [0.4, 18.9, 0.2]]) b.person(x, 0, z, turn);
    for (const q of [[-3.8, 9], [5, -4]]) lantern(b, ...q);
  },
};

const abbey = makeAbbey({ STONE, PALE, SAND, PLASTER, SLATE, CLAY, WOOD, DARK, GOLD, WATER, southern, gabled, arched, lantern }),
  fair = makeFair({ WHITE, WOOD, IRON, GOLD, TIMBER, stall, lantern }),
  tulips = makeTulips({ WOOD, TIMBER });
const cargo = makeCargo({ WHITE, WOOD, TIMBER, IRON });
const market = makeMarket({ WHITE, WOOD, TIMBER, IRON, GOLD, stall });
const south = makeSouthern({ STONE, SAND, WHITE, CLAY, WOOD, TIMBER, DARK, IRON, GOLD, gabled, arched, lantern }),
  models = { square, townhall: townHall, church, chapel, castle, abbey, fair, tulips, ruin, windmill, farmstead, cargo, crane, vineyard, ...(southern && { chapel: south.chapel, windmill: south.windmill }) };
/** The landmarks of a plan, as the maker placed them, in the way of the `sites` of places.js, see regional-models.js. */
export const landmarkSites = (list) => list.flatMap((given, i) => {
  const { wide, deep } = LANDMARKS[given.kind],
    landmark = { wide, deep, ...given },
    { kind, x, z, turn = 0, rows } = landmark,
    { lamps, draw, heaps, ...more } = models[kind],
    ring = rows ? rows.flat() : outlineOf(landmark),
    units = (n) => n * M,
    site = {
      key: `${kind}-${i + 1}`,
      x: x * M,
      z: z * M,
      ...more,
      box: [0, 1].flatMap((k) => [Math.min(...ring.map((q) => q[k])), Math.max(...ring.map((q) => q[k]))]).map(units),
      // The box of one that stands askew would take the houses beside it as well.
      ...(!rows && turn % 90 ? { lot: ring.map((q) => q.map(units)) } : {}),
      lamps: (lamps?.(landmark) ?? []).map((q) => onMap(landmark, q)),
      draw: (b) => draw(rows ? b : turned(b, landmark), landmark),
    };
  if (!heaps) return [site];
  return heaps(landmark).map(([at, put], k) => {
    const [u, v] = onMap(landmark, [at, 0]);
    return { ...site, key: `${site.key}-${k + 1}`, x: (x + u) * M, z: (z + v) * M, draw: (b) => put(turned(b, landmark, at)) };
  });
});
