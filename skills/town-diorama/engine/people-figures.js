import * as T from "three";
import * as western from "./european-clothes.js";
import { castOf, castSoftly, sheet, withSheet } from "./soft-shade.js";
import { european } from "./theme.js";

// How the people of the town look. One shape holds everything that anybody may wear: each corner
// knows what it is part of, and the shader folds away what somebody does not wear. So a crowd of
// coats, dresses and children with rucksacks is one draw call. There is a finer shape for close by and a plain
// one for afar and for phones, which are as large and wear the same colors.

const METRES = 150; // per unit
/**
 * Heights of the map are stretched by 1.65. A person drawn like that is a stick, and one who is as wide as
 * tall bumps into a friend 0.62 m away. So people are 1.42 times as large in height, and less in width.
 */
const LONG = 1.3,
  TALL = 1.42,
  WIDE = 1.18;
const SCALE = [LONG, TALL / 1.65, WIDE];

/** What somebody may wear, as bits. */
export const WEARS = {
  hem: 1, // a coat, a dress or a skirt down to the knees, in a European town to the calves
  whole: 2, // in the color of the top, so it is no skirt
  bare: 4, // legs below the knees
  short: 8, // sleeves
  open: 16, // over a light shirt
  cap: 32, bob: 64, long: 128, tail: 256,
  pack: 512, tote: 1024,
  parasol: 2048, // and an arm that holds it
  free: 4096, // the same arm if there is none
  light: 8192, // shoes
  sits: 16384, // on a bench
  hat: 32768, scarf: 65536, // in a European town
};
const W = WEARS;

const COLORS = {
  ivory: "#efece3", white: "#dbe1e6", sand: "#b89466", beige: "#a58f6d", olive: "#68744f", sage: "#8c9c7e",
  brick: "#b0574a", clay: "#b97e62", mustard: "#c79f4e", navy: "#2d3a4c", denim: "#4b637f", sky: "#8ea8bb",
  charcoal: "#3c4550", black: "#2b2a2e", grey: "#7b7f86", plum: "#75566f", rose: "#c49c96", brown: "#4a3328",
  wine: "#6f3038", teal: "#3f6d72", cream: "#eee2c8",
  raven: "#1f1b1c", dark: "#2f231e", chestnut: "#4a3226", silver: "#8d8985",
  ...(european ? western.colors : {}),
};
const NAMES = Object.keys(COLORS),
  TONES = NAMES.map((name) => new T.Color(COLORS[name]));

// What a corner is painted with. The first four are up to who wears it.
const [TOP, LOW, HAIR, EXTRA, SKIN, SHOE, PALE, SHADE] = [0, 1, 2, 3, 4, 5, 6, 7];
const FIXED = { [SKIN]: "#d6a585", [SHOE]: "#2a2624", [PALE]: "#e6e2d8", [SHADE]: "#3d3d3d" };
// As [paint, paint of those who wear …, this].
const SHIN = [LOW, SKIN, W.bare],
  SLEEVE = [TOP, SKIN, W.short],
  HEM = [LOW, TOP, W.whole], // also what is below it, where a knee pushes
  CROWN = [HAIR, EXTRA, W.cap | (european ? W.hat | W.scarf : 0)],
  SHOES = [SHOE, PALE, W.light];

// Where a part is moved to when the limb is in front, behind, and on its way to the front, as [x, y] in metres.
// Above the legs all goes down a little while these are apart.
const DIP = -0.025,
  STILL = [0, DIP, 0, DIP],
  LEG = {
    hip: [0, DIP, 0, DIP],
    knee: [0.155, 0.01, -0.075, 0, 0.13, 0.03],
    ankle: [0.27, 0, -0.25, 0.05, -0.08, 0.13],
    heel: [0.27, 0, -0.24, 0.08, -0.08, 0.15],
    toe: [0.27, 0.035, -0.27, 0, -0.08, 0.1],
    sole: [0.27, 0, -0.26, 0.03, -0.08, 0.1], // of who has no shoes
  },
  ARM = {
    shoulder: [0, DIP, 0, DIP],
    elbow: [0.1, 0.01, -0.14, 0.015],
    wrist: [0.23, 0.075, -0.2, 0.035],
  };

// Where the middle of a ring is for who sits on a bench, as [x, y, how far it turns to the front in degrees, how flat
// it gets, how close to the middle]. All else only comes down. The seat is 0.523 m high for them, see bench() of
// neighborhood.js, as people are stretched less than things.
const DOWN = 0.27,
  SEAT = {
    hip: [-0.02, 0.615, 90], knee: [0.39, 0.6, 45], ankle: [0.32, 0.06, 0], sole: [0.34, 0, 0],
    elbow: [-0.03, 0.87, 30], wrist: [0.26, 0.715, 65, 1, 0.65], fingers: [0.35, 0.7, 75, 1, 0.65],
    // A long one hangs over the knees.
    hem: european ? [0.36, 0.3, 0, 0.7] : [0.36, 0.615, 90, 0.5], over: [0.37, 0.575, 45, 0.8], lap: [0.1, 0.63, 60, 0.65],
  };

/** Collects the parts of a figure, in metres of a real person who faces +x with the feet on y = 0. */
class Figure {
  position = [];
  normal = [];
  worn = []; // needs one of these, paint, other paint, for who wears this
  swing = []; // x and y in full stride, x and y in the opposite one
  lift = []; // x and y while the leg swings to the front, and when that is
  seat = []; // x, y and z to where it is for who sits, and by how much its normal turns
  index = [];

  /** `side` is 1 for limbs that are in front while `stride` is 1, -1 for the others. */
  corner([x, y, z], [nx, ny, nz], needs, paint, [fx, fy, bx, by, lx = 0, ly = 0], side = 1, [sx, sy, sz, turn] = [0, -DOWN, 0, 0]) {
    const [a, b, c] = [nx / SCALE[0], ny / SCALE[1], nz / SCALE[2]],
      l = Math.hypot(a, b, c),
      [tone, other, when] = [paint, 0, 0].flat();
    this.position.push(x * SCALE[0], y * SCALE[1], z * SCALE[2]);
    this.normal.push(a / l, b / l, c / l);
    this.worn.push(needs, tone, other, when);
    const [front, back] = [[fx, fy], [bx, by]].map(([u, v]) => [u * SCALE[0], v * SCALE[1]]);
    this.swing.push(...(side > 0 ? [...front, ...back] : [...back, ...front]));
    this.lift.push(lx * SCALE[0], ly * SCALE[1], -side);
    this.seat.push(sx * SCALE[0], sy * SCALE[1], sz * SCALE[2], turn);
    return this.position.length / 3 - 1;
  }
  /**
   * A round part through `rings` of [x, y, z, half length, half width, paint, move, seat], from below. One without a
   * size closes it. `move` is one of the lists above, or tells it for a direction from the middle, and then for the leg
   * on that side. `seat` is one of SEAT.
   */
  tube(sides, rings, { needs = 0, side = 1 } = {}) {
    const sit = (x, y, z, seat, forward) => {
      if (!seat) return undefined;
      const [u, v, degrees, flat = 1, close = 1] = seat,
        turn = (degrees * Math.PI) / 180;
      return [u + forward * flat * Math.cos(turn) - forward - x, v + forward * flat * Math.sin(turn) - y, z * (close - 1), turn];
    };
    const ring = ([x, y, z, long, wide, , move = STILL, seat], paint, slope) => {
      const first = this.position.length / 3;
      for (let i = 0; i < sides; i++) {
        const t = (2 * Math.PI * (i + 0.5)) / sides,
          [c, s] = [Math.cos(t), Math.sin(t)];
        this.corner([x + c * long, y, z + s * wide], [c / long, slope / Math.min(long, wide), s / wide], needs, paint, ...(typeof move === "function" ? [move(c), s < 0 ? -1 : 1] : [move, side]), sit(x, y, z, seat, c * long));
      }
      return first;
    };
    let below = null;
    rings.forEach((at, k) => {
      const [x, y, z, long, , paint, move = STILL, seat] = at,
        before = rings[k - 1] ?? at,
        after = rings[k + 1]?.[3] ? rings[k + 1] : at;
      // Another paint begins with a sharp line.
      if (k && String(before[5]) !== String(paint)) below = ring(before, paint, 0);
      if (!long) {
        const tip = this.corner([x, y, z], [0, 1, 0], needs, paint, move, side, sit(x, y, z, seat, 0));
        for (let i = 0; i < sides; i++) this.index.push(below + i, tip, below + ((i + 1) % sides));
        return;
      }
      const here = ring(at, paint, (0.6 * (before[4] - after[4])) / (after[1] - before[1] || 1));
      if (below !== null)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.index.push(below + i, here + i, below + j, here + i, here + j, below + j);
        }
      below = here;
    });
  }
  /** A box around [x, y, z] without a lower face. `move` tells what each end along x does. */
  box([x, y, z], [long, tall, wide], paint, [behind, ahead], { needs = 0, side = 1, seat } = {}) {
    const face = (normal, corners) => {
      const first = this.position.length / 3;
      for (const [i, j, k] of corners) this.corner([x + i * long, y + j * tall, z + k * wide], normal, needs, paint, i > 0 ? ahead : behind, side, seat);
      this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    face([0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]);
    for (const w of [1, -1]) {
      face([w, 0, 0], [[w, -1, w], [w, -1, -w], [w, 1, -w], [w, 1, w]]);
      face([0, 0, w], [[-w, -1, w], [w, -1, w], [w, 1, w], [-w, 1, w]]);
    }
  }
  /** The shape, with its shade on the ground last. See soft-shade.js. */
  shape() {
    const cast = [0.13 * LONG, 0.2 * WIDE, 1.73 * TALL];
    const at = sheet(cast).map((q) => this.corner(q.map((n, i) => n / SCALE[i]), [0, 1, 0], 0, SHADE, [0, 0, 0, 0], 1, [0, 0, 0, 0]));
    this.index.push(...[0, 1, 2, 0, 2, 3].map((i) => at[i]));
    const g = new T.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["worn", 4], ["swing", 4], ["lift", 3], ["seat", 4]])
      g.setAttribute(name, new T.Float32BufferAttribute(this[name], size));
    g.setAttribute("shadeOf", castOf(this.position.length / 3, cast));
    g.setIndex(this.index);
    return withSheet(g);
  }
}

const HEMLINE = european ? 0.33 : 0.46; // metres above the ground
/** The left and the right half of a hem go to the front and the back with their knee. */
const flare = (far) => (c) => [Math.max(0, far * c), DIP, Math.min(0, far * c), DIP, Math.max(0, far * c), 0];

/**
 * Somebody seen from afar: legs, arms, a body, a head with hair, and the outline of what they wear. Phones
 * get no arms and no bags.
 */
export function personShape(compact = false) {
  const f = new Figure();
  for (const side of [-1, 1]) {
    f.tube(3, [[0.03, 0, side * 0.08, 0.075, 0.05, SHIN, LEG.sole, SEAT.sole], [0, 0.88, side * 0.08, 0.09, 0.09, SHIN, LEG.hip, [0.39, 0.64, 0]]], { side });
    if (!compact)
      f.tube(3, [[0.03, 0.83, side * 0.2, 0.035, 0.035, SLEEVE, ARM.wrist, SEAT.wrist], [0, 1.43, side * 0.175, 0.06, 0.06, TOP, ARM.shoulder]], { side: -side });
  }
  // Who sits has a lap like that, which ends in an edge over the knees.
  f.tube(4, [[0, HEMLINE + 0.02, 0, 0.23, 0.25, HEM, flare(european ? 0.18 : 0.13), [0.47, 0.64, 90, 0.1]], [0, 0.95, 0, 0.17, 0.225, HEM, STILL, [0, 0.66, 45, 0.8]]], { needs: W.hem | W.sits });
  f.tube(4, [[0, 0.84, 0, 0.14, 0.2, TOP], [0, 1.4, 0, 0.14, 0.23, TOP], [0, 1.48, 0, 0, 0, TOP]]);
  f.tube(4, [[0, 1.45, 0, 0.055, 0.055, SKIN], [0.01, 1.6, 0, 0.115, 0.095, SKIN], [-0.01, 1.69, 0, 0.125, 0.11, CROWN], [-0.01, 1.76, 0, 0, 0, CROWN]]);
  if (european) f.tube(5, [[0, 1.7, 0, 0.21, 0.19, EXTRA], [0, 1.74, 0, 0.12, 0.11, EXTRA], [0, 1.85, 0, 0, 0, EXTRA]], { needs: W.hat });
  if (!compact) {
    f.tube(3, [[-0.07, 1.37, 0, 0.07, 0.11, HAIR], [-0.05, 1.68, 0, 0.09, 0.12, HAIR]], { needs: W.bob | W.long });
    f.tube(4, [[-0.18, 0.98, 0, 0.1, 0.16, EXTRA], [-0.18, 1.3, 0, 0.11, 0.17, EXTRA], [-0.15, 1.42, 0, 0, 0, EXTRA]], { needs: W.pack });
    f.tube(6, [[0.08, 1.93, 0.12, 0.46, 0.46, EXTRA], [0.08, 2.1, 0.12, 0, 0, EXTRA]], { needs: W.parasol });
  }
  return f.shape();
}

/** Somebody seen from close by, with knees, elbows, shoes, a cut of hair and bags. */
export function finePersonShape() {
  const f = new Figure();
  for (const side of [-1, 1]) {
    const z = side * 0.082;
    f.tube(5, [
      [0, 0.06, z, 0.045, 0.043, SHIN, LEG.ankle, SEAT.ankle], [0.015, 0.47, z, 0.06, 0.057, SHIN, LEG.knee, SEAT.knee],
      [0, 0.87, z * 0.95, 0.088, 0.08, HEM, LEG.hip, SEAT.hip],
    ], { side });
    f.box([0.032, 0.032, z], [0.098, 0.032, 0.037], SHOES, [LEG.heel, LEG.toe], { side, seat: [SEAT.ankle[0], 0, 0, 0] });
    // Arms swing against the legs, and one may hold a parasol instead.
    f.tube(4, [
      [0.045, 0.81, side * 0.2, 0.024, 0.017, SKIN, ARM.wrist, SEAT.fingers], [0.03, 0.9, side * 0.2, 0.034, 0.026, SKIN, ARM.wrist, SEAT.wrist],
      [0.028, 0.92, side * 0.2, 0.031, 0.029, SLEEVE, ARM.wrist, SEAT.wrist], [-0.02, 1.14, side * 0.212, 0.039, 0.036, SLEEVE, ARM.elbow, SEAT.elbow],
      [0, 1.36, side * 0.184, 0.048, 0.043, TOP, ARM.shoulder], [0, 1.425, side * 0.14, 0, 0, TOP, ARM.shoulder],
    ], { side: -side, needs: side > 0 ? W.free : 0 });
  }
  const held = { needs: W.parasol };
  f.tube(4, [[0.01, 1.12, 0.215, 0.042, 0.038, TOP], [0, 1.36, 0.184, 0.048, 0.043, TOP], [0, 1.425, 0.14, 0, 0, TOP]], held);
  f.tube(4, [[0.02, 1.1, 0.21, 0.04, 0.036, SLEEVE], [0.17, 1.2, 0.165, 0.032, 0.03, SLEEVE], [0.215, 1.25, 0.15, 0.035, 0.03, SKIN], [0.215, 1.29, 0.15, 0, 0, SKIN]], held);
  f.tube(3, [[0.23, 1.14, 0.155, 0.009, 0.009, SHOE], [0.08, 2.06, 0.12, 0.009, 0.009, SHOE]], held);
  const canopy = [[0.08, 1.93, 0.12, 0.46, 0.46, EXTRA], [0.08, 2.03, 0.12, 0.26, 0.26, EXTRA], [0.08, 2.1, 0.12, 0, 0, EXTRA]];
  f.tube(8, canopy, held);
  // Its lower side, which a walker sees.
  const from = f.position.length / 3;
  for (let i = 0; i < 8; i++) {
    const t = (2 * Math.PI * (i + 0.5)) / 8;
    f.corner([0.08 + 0.46 * Math.cos(t), 1.93, 0.12 + 0.46 * Math.sin(t)], [0, -1, 0], W.parasol, EXTRA, STILL);
  }
  const top = f.corner([0.08, 2.06, 0.12], [0, -1, 0], W.parasol, EXTRA, STILL);
  for (let i = 0; i < 8; i++) f.index.push(from + i, from + ((i + 1) % 8), top);

  f.tube(7, [[0, 0.8, 0, 0.115, 0.15, HEM], [0, 0.93, 0, 0.115, 0.155, HEM]]);
  f.tube(7, [[0, HEMLINE, 0, european ? 0.19 : 0.165, european ? 0.2 : 0.175, HEM, flare(european ? 0.18 : 0.13), SEAT.hem], ...(european ? [[0, 0.5, 0, 0.175, 0.193, HEM, flare(0.133), SEAT.over]] : []), [0, 0.8, 0, 0.148, 0.182, HEM, flare(0.05), SEAT.lap], [0, 1.04, 0, 0.114, 0.156, HEM]], { needs: W.hem });
  f.tube(7, [
    [0, 0.88, 0, 0.122, 0.162, TOP], [0, 1.08, 0, 0.106, 0.146, TOP], [0.006, 1.28, 0, 0.122, 0.175, TOP],
    [0, 1.4, 0, 0.098, 0.185, TOP], [0, 1.465, 0, 0.055, 0.075, TOP],
  ]);
  const chest = [[0.099, 1.1, 0.03], [0.116, 1.28, 0.034], [0.095, 1.4, 0.05], [0.064, 1.45, 0.05]].map(([x, y, z]) =>
    [z, -z].map((w) => f.corner([x + 0.006, y, w], [1, 0.2, 0], W.open, PALE, STILL)));
  for (let i = 1; i < chest.length; i++) f.index.push(chest[i - 1][0], chest[i - 1][1], chest[i][1], chest[i - 1][0], chest[i][1], chest[i][0]);

  f.tube(5, [[0.005, 1.44, 0, 0.045, 0.043, SKIN], [0.012, 1.54, 0, 0.045, 0.043, SKIN]]);
  f.tube(7, [[0.03, 1.5, 0, 0.05, 0.042, SKIN], [0.02, 1.55, 0, 0.082, 0.064, SKIN], [0.012, 1.64, 0, 0.092, 0.073, SKIN], [0, 1.7, 0, 0.08, 0.066, SKIN]]);
  // Hair lies around the back and over the top.
  f.tube(7, [
    [-0.028, 1.57, 0, 0.074, 0.072, HAIR], [-0.026, 1.64, 0, 0.088, 0.083, HAIR],
    [-0.012, 1.69, 0, 0.098, 0.085, CROWN], [-0.008, 1.735, 0, 0.073, 0.064, CROWN], [-0.008, 1.757, 0, 0, 0, CROWN],
  ]);
  f.tube(6, [[-0.045, 1.49, 0, 0.062, 0.084, HAIR], [-0.034, 1.65, 0, 0.084, 0.09, HAIR]], { needs: W.bob | W.long });
  f.tube(6, [[-0.095, 1.29, 0, 0.026, 0.07, HAIR], [-0.055, 1.5, 0, 0.062, 0.088, HAIR]], { needs: W.long });
  f.tube(4, [[-0.135, 1.4, 0, 0.014, 0.016, HAIR], [-0.135, 1.58, 0, 0.034, 0.034, HAIR], [-0.1, 1.68, 0, 0, 0, HAIR]], { needs: W.tail });
  f.box([0.11, 1.68, 0], [0.055, 0.008, 0.058], EXTRA, [STILL, STILL], { needs: W.cap });
  if (european) {
    // A hat with a brim, the wide crown of a flat cap, and a scarf over the hair and the neck.
    f.tube(9, [[0.005, 1.675, 0, 0.168, 0.15, EXTRA], [0.005, 1.69, 0, 0.168, 0.15, EXTRA], [0, 1.695, 0, 0.106, 0.094, EXTRA], [0, 1.795, 0, 0.088, 0.07, EXTRA], [0, 1.785, 0, 0, 0, EXTRA]], { needs: W.hat });
    f.tube(7, [[0, 1.685, 0, 0.112, 0.098, EXTRA], [0.02, 1.725, 0, 0.13, 0.112, EXTRA], [-0.01, 1.77, 0, 0, 0, EXTRA]], { needs: W.cap });
    f.tube(7, [[-0.05, 1.44, 0, 0.076, 0.094, EXTRA], [-0.035, 1.58, 0, 0.108, 0.106, EXTRA], [-0.018, 1.69, 0, 0.116, 0.108, EXTRA], [-0.012, 1.772, 0, 0, 0, EXTRA]], { needs: W.scarf });
  }

  f.tube(6, [[-0.165, 0.97, 0, 0.075, 0.12, EXTRA], [-0.175, 1.24, 0, 0.085, 0.13, EXTRA], [-0.15, 1.4, 0, 0.05, 0.1, EXTRA], [-0.14, 1.43, 0, 0, 0, EXTRA]], { needs: W.pack });
  // It hangs from the hand, so that it is no wider than who carries it.
  const swung = { needs: W.tote, side: 1 };
  f.box([0.04, 0.62, -0.205], [0.13, 0.11, 0.03], EXTRA, [ARM.wrist, ARM.wrist], swung);
  f.tube(3, [[0.04, 0.72, -0.205, 0.05, 0.008, EXTRA, ARM.wrist], [0.045, 0.84, -0.202, 0.012, 0.008, EXTRA, ARM.wrist]], swung);
  return f.shape();
}

/**
 * Paints everybody with what they wear and folds away the rest. Nobody stands in the face of a walker. The
 * attribute `stride` holds how far the legs and arms are apart, from -1 to 1, and how fast that grows
 * smaller. `night` is a uniform: while it is 1 nobody holds a parasol.
 */
export function peopleMaterial(night = { value: 0 }) {
  const material = new T.MeshLambertMaterial();
  // The climate would turn green coats yellow in autumn, like lawns.
  material.userData.foliage = true;
  const list = (colors) => colors.map(({ r, g, b }) => `vec3(${[r, g, b].map((n) => n.toFixed(4))})`).join();
  const fixed = [SKIN, SHOE, PALE, SHADE].map((paint) => new T.Color(FIXED[paint]));
  material.onBeforeCompile = (shader) => {
    shader.uniforms.parasolsShut = night;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 worn,swing,wears,seat;attribute vec3 lift;attribute vec2 stride;uniform float parasolsShut;
        const vec3 TONES[${TONES.length}]=vec3[${TONES.length}](${list(TONES)});
        const vec3 FIXED[${fixed.length}]=vec3[${fixed.length}](${list(fixed)});
        int wearing(){
          int w=int(wears.x);
          return parasolsShut>.5&&(w&${W.parasol})!=0?w^${W.parasol | W.free}:w;
        }`)
      .replace("#include <color_vertex>", `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          int paint=int((wearing()&int(worn.w))!=0?worn.z:worn.y);
          vColor.rgb=paint==0?instanceColor.rgb:paint<4?TONES[int(wears[paint])]:FIXED[paint-4];
        #endif`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        bool sits=(wearing()&${W.sits})!=0;
        if(sits)objectNormal.xy=mat2(cos(seat.w),sin(seat.w),-sin(seat.w),cos(seat.w))*objectNormal.xy;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        if(sits)transformed+=seat.xyz;
        transformed.xy+=stride.x>0.?stride.x*swing.xy:-stride.x*swing.zw;
        transformed.xy+=max(0.,stride.y*lift.z)*lift.xy;
        if(worn.x>0.&&(wearing()&int(worn.x))==0)transformed*=0.;
        #ifdef USE_INSTANCING
          if(distance((modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xz,cameraPosition.xz)<${(1.4 / METRES).toFixed(5)})transformed*=0.;
        #endif`);
  };
  return castSoftly(material);
}

const part = (n) => n - Math.floor(n);
const words = (text) => text.split(" ");
const wardrobe = (rows) => rows.map(([share, wears, tops, lows]) => ({ share, wears, tops: words(tops), lows: words(lows) }));
// [share, what it is, tops, lower halves]. No season decides, as in a town in spring or in autumn.
const OLD = western.wardrobeOf(W);
const ADULTS = european ? OLD.adults : wardrobe([
  [20, W.hem | W.whole | W.open, "sand charcoal navy grey wine beige", "black navy charcoal denim"],
  [24, 0, "ivory white sky rose grey teal ivory", "navy beige black denim charcoal"],
  [16, W.open, "denim charcoal olive clay navy sand", "beige black navy grey"],
  [15, W.short | W.light, "olive brick ivory mustard teal navy", "denim beige black navy"],
  [10, W.hem | W.whole | W.bare | W.short, "brick navy mustard sage plum teal", "black"],
  [15, W.hem | W.bare, "ivory white sky rose grey", "navy charcoal wine beige olive"],
]);
const CHILDREN = european ? OLD.children : wardrobe([
  [55, W.short | W.light, "mustard brick sky sage ivory", "denim navy beige"],
  [25, W.short | W.light | W.bare, "ivory teal mustard brick", "navy beige denim"],
  [20, W.light, "rose sky ivory olive", "denim navy grey"],
]);
const HAIRS = words("raven dark raven dark chestnut raven dark silver"),
  BAGS = words("brown black navy mustard wine grey beige"),
  PARASOLS = words("cream sky sage rose cream"),
  CUTS = [W.bob, W.long, W.tail, W.long];

export const isChild = ({ look, sits }) => !sits && part(look * 59) < 0.06;
/** How tall somebody is beside others. A bench fits those of one size. */
export function heightOf(person) {
  const { look, sits, size = 1 } = person,
    own = part(look * 53);
  if (sits) return size;
  return size * (isChild(person) ? 0.62 + 0.14 * own : 0.88 + 0.12 * own);
}

function choose(person, turn) {
  const { look, sunny, sits } = person,
    pick = (n) => part(look * n + turn * 0.381),
    from = (list, n) => list[Math.floor(pick(n) * list.length)];
  const child = isChild(person),
    kinds = child ? CHILDREN : ADULTS;
  let left = pick(173.3) * 100;
  const kind = kinds.find(({ share }) => (left -= share) < 0) ?? kinds.at(-1);
  if (european) {
    const shade = Boolean(sunny) && kind.who === "woman" && heightOf(person) > 0.93 && pick(727.1) < 0.08;
    return { kind, top: from(kind.tops, 233.9), low: from(kind.lows, 307.1), ...western.finish(W, kind, { child, sits, shade }, pick, from) };
  }
  const legs = Boolean(kind.wears & W.bare) && Boolean(kind.wears & W.hem),
    bag = sits ? 0.5 : pick(631.7); // who sits has none
  let wears = kind.wears | W.free | (sits ? W.sits : 0),
    extra = from(BAGS, 557.9);
  const cut = pick(443.1) < (legs ? 1 : 0.4) ? from(CUTS, 389.7) : 0;
  wears |= cut;
  // Tall enough that nobody who comes by bumps the head.
  if (sunny && legs && heightOf(person) > 0.93 && pick(727.1) < 0.2) {
    wears ^= W.free | W.parasol;
    extra = from(PARASOLS, 811.3);
  } else if (child ? bag < 0.6 : !legs && bag < 0.24) wears |= W.pack;
  else if (!child && bag > 0.72) wears |= W.tote;
  else if (kind.wears & W.light && !cut && pick(877.7) < 0.45) wears |= W.cap;
  const [top, low, hair] = [from(kind.tops, 233.9), from(kind.lows, 307.1), child ? "dark" : from(HAIRS, 499.3)];
  return { kind, wears, top, low, hair, extra };
}
/**
 * What each of `people` { look, sunny?, sits? } wears, always the same. Who follows in the list is mostly close by, so
 * nobody looks like the two before. Only who is `sunny` may have a parasol.
 */
export function dress(people) {
  const out = [];
  for (const person of people) {
    let own;
    for (let turn = 0; turn < 8; turn++) {
      own = choose(person, turn);
      if (!out.slice(-2).some(({ kind, top }) => top === own.top || (kind === own.kind && turn < 4))) break;
    }
    out.push(own);
  }
  return out;
}
/** The same for the shader: the four numbers of `wears` and the color of the top. */
export const wearsOf = ({ wears, low, hair, extra }) => [wears, ...[low, hair, extra].map((name) => NAMES.indexOf(name))];
export const topOf = ({ top }) => TONES[NAMES.indexOf(top)];
