import * as T from "three";
import { castOf, castSoftly, sheet, withSheet } from "./soft-shade.js";
import { inside } from "./block-paving.js";
import { noise } from "./region-facades.js";
import { european } from "./theme.js";
import { reserved } from "./street-lamps.js";

// The cars of the regional close-up: those in the bays of car parks, those left along the
// lanes, and the ones that lane-life.js puts on the streets. Nobody counted them: where they
// stand is invented, but always the same. All are instances of one shape, which half of them
// wear with the roof drawn back over the boot.

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES,
  // Heights of the map are stretched by 1.65. A car would look like a van with all of it.
  TALL = (1.3 / 1.65) * VERTICAL;

/** Most parked cars of a chunk. */
export const PARKED_LIMIT = { desktop: 1400, compact: 450 };
/** Widths of a view in units up to which cars are drawn at all, and with wheels and lights. */
export const CARS_SEEN = { desktop: 14, compact: 5 };
export const CAR_DETAIL = { desktop: 2.6, compact: 1 };
/** Half sizes of a parked car in metres. */
export const CAR = { half: 2.3, wide: 0.92 };
/** Metres from the middle of the shape to the lamps at its nose, where it is shorter than the traffic takes it for. */
export const NOSE = european ? 1.9 : null;
const BORDER = 0.02, // units; every car belongs to one chunk as a whole
  MARKS = [4.5, 5.5], // metres between two painted marks with two stalls between them
  SLOT = 5.9, // metres from car to car along a lane
  RUN = 5; // slots that are full or empty together
/** Slope that a car park or a lane may have, in true heights. */
export const MOST_LEAN = 0.14;

const color = (hex) => new T.Color(hex);
const part = (n) => n - Math.floor(n);
const PAINTS = (european ? [
  ["#f1efe6", 20], ["#b9bfc0", 12], ["#6f777b", 11], ["#2a2f34", 11], ["#2f4f7a", 11], ["#9c3029", 11],
  ["#e6dcc2", 7], ["#3f6b5a", 8], ["#8fb0bd", 6], ["#c99a3a", 3],
] : [
  ["#f4f3ee", 30], ["#c3c8ca", 14], ["#7c8488", 12], ["#2c3136", 17], ["#33506f", 8], ["#a83c33", 5],
  ["#d8ccb4", 5], ["#4f7a86", 5], ["#5d6b55", 4],
]).flatMap(([hex, share]) => Array(share).fill(color(hex)));
/** A paint for a number from 0 to 1. White, silver and black are the most common. */
export const paintOf = (n) => PAINTS[Math.floor(part(n) * PAINTS.length)];

// The shader paints whatever is nearly white, see carMaterial(). All else keeps its color.
const PAINT = new T.Color(1, 1, 1),
  SILL = new T.Color(0.93, 0.93, 0.93),
  GLASS = [color("#1d2a33"), color("#5c7f92")], // below and above, as if it mirrored the sky
  TYRE = color("#1b1d1f"),
  RIM = color("#a9afb1"),
  SHADE = color("#3b4042"),
  LAMP = color("#f2ead0"),
  BRAKE = color("#b3231c"),
  PLATE = color("#e6e6dd");

// The measures of a car: a saloon, and in a European town an old one, whose bonnet lies between mudguards.
// `body` goes from tail to nose, each [x, sill, waist, top, half width], and `plain` is that for wider views. The
// fourth number of `rear` and `roof` is how far they reach back on the other kind of car.
const FORM = european ? {
  body: [[-1.92, 0.34, 0.6, 0.78, 0.5], [-1.55, 0.26, 0.82, 1, 0.64], [0.55, 0.26, 0.82, 1.02, 0.64], [1.78, 0.3, 0.8, 0.97, 0.46], [1.88, 0.34, 0.62, 0.88, 0.4]],
  plain: [[-1.95, 0.2, 0.7, 0.98, 0.78], [0.55, 0.2, 0.72, 1, 0.82], [1.95, 0.2, 0.62, 0.86, 0.7]],
  rear: [-1.5, 0.94, 0.58, 0.14], screen: [0.5, 1, 0.58], roof: { rear: [-1.08, 1.53, 0.49, 0.26], front: [0.16, 1.55, 0.5] },
  axle: 1.22, side: 0.85, cast: [1.9, 0.83, 1.75],
} : {
  body: [
    [-2.3, 0.34, 0.6, 0.8, 0.76], [-2.08, 0.22, 0.72, 0.97, 0.9], [0.95, 0.22, 0.72, 0.94, 0.92],
    [2.02, 0.22, 0.6, 0.78, 0.89], [2.3, 0.34, 0.5, 0.62, 0.72],
  ],
  plain: [[-2.3, 0.2, 0.7, 0.95, 0.88], [0.95, 0.2, 0.7, 0.93, 0.92], [2.3, 0.2, 0.5, 0.66, 0.84]],
  rear: [-1.72, 0.95, 0.8, 0.4], screen: [1.02, 0.92, 0.8], roof: { rear: [-1.05, 1.44, 0.64, 0.85], front: [0.12, 1.44, 0.64] },
  axle: 1.42, side: 0.92, cast: [2.2, 0.88, 1.7],
};

/**
 * A car in metres that faces +x, with its wheels on y = 0. `small` is the plain one for wider
 * views. The attribute `back` tells how far the roof reaches back on a hatchback.
 */
export function carShape(small = false, taxi = false) {
  const position = [],
    normal = [],
    shade = [],
    back = [],
    index = [];
  const [u, v, w] = [0, 1, 2].map(() => new T.Vector3());
  /** A flat face through corners [x, y, z, back?], anticlockwise as seen from outside. */
  function face(corners, tones, lift = 0) {
    const [a, b, c] = corners;
    u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    v.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    w.crossVectors(u, v).normalize();
    const first = position.length / 3;
    corners.forEach(([x, y, z, far = 0], i) => {
      const { r, g, b } = tones[i] ?? tones[0];
      position.push(x + w.x * lift, y + w.y * lift, z + w.z * lift);
      normal.push(w.x, w.y, w.z);
      shade.push(r, g, b);
      back.push(far);
    });
    for (let i = 2; i < corners.length; i++) index.push(first, first + i - 1, first + i);
  }
  /** The same on both sides of the car. */
  function pair(corners, tones, lift) {
    face(corners, tones, lift);
    const turned = corners.map(([x, y, z, far]) => [x, y, -z, far]).reverse();
    face(turned, tones.length > 1 ? [...tones].reverse() : tones, lift);
  }

  const { rear, screen, roof, axle, side: flank, cast } = FORM,
    body = small ? FORM.plain : FORM.body;
  for (let i = 1; i < body.length; i++) {
    const [[x0, s0, m0, t0, w0], [x1, s1, m1, t1, w1]] = [body[i - 1], body[i]],
      in0 = w0 - 0.09,
      in1 = w1 - 0.09;
    if (small) pair([[x0, s0, w0], [x1, s1, w1], [x1, t1, in1], [x0, t0, in0]], [SILL, SILL, PAINT, PAINT]);
    else {
      pair([[x0, s0, w0 - 0.03], [x1, s1, w1 - 0.03], [x1, m1, w1], [x0, m0, w0]], [SILL, SILL, PAINT, PAINT]);
      pair([[x0, m0, w0], [x1, m1, w1], [x1, t1, in1], [x0, t0, in0]], [PAINT]);
    }
    face([[x0, t0, in0], [x1, t1, in1], [x1, t1, -in1], [x0, t0, -in0]], [PAINT]);
  }
  const [tail, nose] = [body[0], body.at(-1)];
  const end = ([x, s, , t, w], way) =>
    face([[x, s, way * w], [x, s, -way * w], [x, t, way * (0.09 - w)], [x, t, way * (w - 0.09)]], [SILL, SILL, PAINT, PAINT]);
  end(nose, 1);
  end(tail, -1);

  // The cabin. Its rear end moves on hatchbacks: `back` in metres.
  const at = ([x, y, z, far = 0], way = 1) => [x, y, z * way, far];
  const mix = (p, q, k) => [0, 1, 2, 3].map((i) => (p[i] ?? 0) + ((q[i] ?? 0) - (p[i] ?? 0)) * k);
  /** A part of a face that goes from `low` to `high`, both from its left to its right end. */
  const pane = ([a, b], [d, c], [x0, x1], [y0, y1]) => {
    const [low, high] = [[mix(a, b, x0), mix(a, b, x1)], [mix(d, c, x0), mix(d, c, x1)]];
    return [mix(low[0], high[0], y0), mix(low[1], high[1], y0), mix(low[1], high[1], y1), mix(low[0], high[0], y1)];
  };
  const glass = [GLASS[0], GLASS[0], GLASS[1], GLASS[1]],
    side = [[at(rear), at(screen)], [at(roof.rear), at(roof.front)]],
    front = [[at(screen), at(screen, -1)], [at(roof.front), at(roof.front, -1)]],
    behind = [[at(rear, -1), at(rear)], [at(roof.rear, -1), at(roof.rear)]];
  const all = [[0, 1], [0, 1]];
  pair(pane(...side, ...all), small ? glass : [PAINT]);
  for (const wall of [front, behind]) face(pane(...wall, ...all), small ? glass : [PAINT]);
  face([at(roof.rear), at(roof.front), at(roof.front, -1), at(roof.rear, -1)], [taxi ? color("#d4dadd") : PAINT]);
  if (taxi) {
    // White illuminated hire sign with an amber cap on a silver roof.
    const base = [[-0.6, 1.44, 0.36], [-0.24, 1.44, 0.36], [-0.24, 1.44, -0.36], [-0.6, 1.44, -0.36]];
    const top = base.map(([x, , z]) => [x, 1.65, z * 0.8]);
    base.forEach((p, i) => {
      const j = (i + 1) % 4;
      face([p, base[j], top[j], top[i]], [LAMP]);
    });
    face(top, [color("#ffbd39")]);
  }
  if (!small) {
    const LIFT = 0.02;
    pair(pane(...side, [0.09, 0.47], [0.1, 0.88]), glass, LIFT);
    pair(pane(...side, [0.51, 0.93], [0.1, 0.88]), glass, LIFT);
    face(pane(...front, [0.06, 0.94], [0.05, 0.93]), glass, LIFT);
    face(pane(...behind, [0.08, 0.92], [0.12, 0.9]), glass, LIFT);
    for (const x of [-axle, axle]) {
      if (european) {
        // A mudguard over the wheel, from its foot at the back over the top to the one at the front.
        const bow = [[-0.6, 0.3], [-0.5, 0.58], [-0.24, 0.8], [0.1, 0.83], [0.4, 0.68], [0.58, 0.36]].map(([u, y]) => [x + (x > 0 ? u : u * 0.96), y]),
          out = flank - 0.02;
        pair([...bow.map(([u, y]) => [u, y, out])].reverse(), [SILL]);
        for (let i = 1; i < bow.length; i++) pair([[...bow[i - 1], out], [...bow[i], out], [...bow[i], 0.4], [...bow[i - 1], 0.4]], [PAINT]);
      }
      const wheel = (r, sides, turn = 0) =>
        Array.from({ length: sides }, (_, i) => {
          const a = ((i + turn) / sides) * 2 * Math.PI;
          return [x + r * Math.cos(a), 0.34 + r * Math.sin(a), flank];
        });
      pair(wheel(0.34, 8, 0.5), [TYRE], LIFT);
      pair(wheel(0.18, 5), [RIM], 2 * LIFT);
    }
    if (european) {
      // Boards to step on between the mudguards, and the radiator.
      pair([[-0.68, 0.3, 0.8], [0.7, 0.3, 0.8], [0.7, 0.36, 0.8], [-0.68, 0.36, 0.8]], [TYRE]);
      pair([[-0.68, 0.36, 0.8], [0.7, 0.36, 0.8], [0.7, 0.36, 0.6], [-0.68, 0.36, 0.6]], [TYRE]);
      face([[nose[0], 0.46, 0.27], [nose[0], 0.46, -0.27], [nose[0], 0.84, -0.27], [nose[0], 0.84, 0.27]], [RIM], LIFT);
      face([[nose[0], 0.49, 0.22], [nose[0], 0.49, -0.22], [nose[0], 0.8, -0.22], [nose[0], 0.8, 0.22]], [TYRE], 2 * LIFT);
    }
    for (const way of [-1, 1]) {
      const [x, , , t] = way > 0 ? nose : tail,
        lamp = (z0, z1, y0, y1, tone) =>
          face([[x, y0, way * z1], [x, y0, way * z0], [x, y1, way * z0], [x, y1, way * z1]], [tone], LIFT);
      if (european && way > 0)
        for (const z of [0.58, -0.58]) {
          // In a case that ends in the mudguard.
          const rim = Array.from({ length: 6 }, (_, i) => [x - 0.1, 0.8 + 0.13 * Math.sin((i * Math.PI) / 3), z - 0.13 * Math.cos((i * Math.PI) / 3)]);
          face(rim, [LAMP]);
          rim.forEach((q, i) => face([rim[(i + 1) % 6], q, [1.4, 0.72, z]], [RIM]));
        }
      else for (const [z0, z1] of european ? [[0.3, 0.44], [-0.44, -0.3]] : [[0.34, 0.62], [-0.62, -0.34]]) lamp(z0, z1, t - 0.17, t - 0.03, way > 0 ? LAMP : BRAKE);
      lamp(-0.24, 0.24, ...(european ? [0.35, 0.45] : [0.38, 0.49]), PLATE);
    }
  }
  // Its shade on the ground comes last.
  face(sheet(cast), [SHADE]);
  const g = new T.BufferGeometry();
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["color", shade, 3], ["back", back, 1]])
    g.setAttribute(name, new T.Float32BufferAttribute(list, size));
  g.setAttribute("shadeOf", castOf(position.length / 3, cast));
  g.setIndex(index);
  return withSheet(g);
}

/** Paint takes the color of an instance, and some cars are hatchbacks. */
export function carMaterial() {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.userData.foliage = true; // the climate leaves its colors alone
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float back;")
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          if(color.g<.9)vColor.rgb=color.rgb;
        #endif`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          if(fract(instanceMatrix[3].x*613.7+instanceMatrix[3].z*271.9)<.5){
            transformed.x-=back;
            if(position.y>1.2)transformed.y+=.1;
          }
        #endif`,
      );
  };
  return castSoftly(material);
}

/**
 * The bays of the car parks of `lots` around `rect` [x, z, width, depth] as { marks, drives }.
 * The marks are lines two stalls apart.
 */
export const carParks = (lots, [x, z, w, d]) =>
  (lots ?? [])
    .filter(({ pad, box: b }) => pad && b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z)
    .map(({ pad, paving }) => ({ marks: pad.bays, drives: paving?.drives ?? [] }));

/**
 * The parked cars of a chunk as { x, z, y, ux, uz, rise, lean, size, look }: where they stand
 * and face, how the ground slopes ahead and to their right, and a number for their looks.
 * `parks` are those of carParks() and `index` is that of regional-streets.js.
 * `blocked(x, z, metres)` tells what is in the way besides roads and buildings.
 */
export function placeParked(index, chunk, [wide, deep], { parks, crossings = [], ground, blocked }, compact = false) {
  const spots = [];
  const within = (x, z) =>
    x > chunk.x + BORDER && x < chunk.x + wide - BORDER && z > chunk.z + BORDER && z < chunk.z + deep - BORDER;
  for (const { marks, drives } of parks) {
    if (!marks.length) continue;
    const full = 0.38 + 0.45 * noise(...marks[0][0]);
    for (let i = 1; i < marks.length; i++) {
      const [[a, b], [c, d]] = [marks[i - 1], marks[i]],
        gap = Math.hypot(c[0] - a[0], c[1] - a[1]) * METRES;
      if (gap < MARKS[0] || gap > MARKS[1]) continue;
      for (const k of [0.25, 0.75]) {
        const [p, q] = [a, b].map((from, e) => from.map((n, j) => n + ([c, d][e][j] - n) * k)),
          [x, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
          n = noise(x * 3, z * 3);
        if (n >= full || !within(x, z) || drives.some((ring) => inside([ring], [x, z]))) continue;
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]),
          way = part(n * 37) < 0.65 ? 1 : -1; // most drivers back in
        spots.push({ x, z, ux: (way * (q[0] - p[0])) / l, uz: (way * (q[1] - p[1])) / l, rank: n / full, park: true });
      }
    }
  }
  // Along the lanes, on one side of each and never near a corner.
  for (const road of chunk.roads ?? []) {
    if (road.kind !== "minor" || road.bridge || road.w < 5.5) continue;
    const side = noise(...road.p[0]) < 0.5 ? -1 : 1;
    for (const seg of index.segments(road)) {
      if (seg.deck) continue;
      const l = seg.l * METRES,
        out = side * (seg.w / 2 - 1.05);
      for (let s = SLOT - (seg.from % SLOT); s < l - CAR.half; s += SLOT) {
        if (s < CAR.half) continue;
        const slot = Math.round((seg.from + s) / SLOT),
          run = noise(road.p[0][0] + Math.floor(slot / RUN), road.p[0][1]);
        const x = seg.a[0] + (seg.ux * s - seg.uz * out) / METRES,
          z = seg.a[1] + (seg.uz * s + seg.ux * out) / METRES,
          n = noise(x * 3, z * 3);
        if (run > 0.4 || n > 0.7 || !within(x, z)) continue;
        // On the right they face the way that traffic goes, as nearly all do on the left.
        const way = part(n * 37) < 0.85 ? side : -side;
        spots.push({ x, z, ux: seg.ux * way, uz: seg.uz * way, rank: n / 0.7, line: seg.line });
      }
    }
  }
  spots.sort((p, q) => p.rank - q.rank || p.x - q.x || p.z - q.z);

  const most = PARKED_LIMIT[compact ? "compact" : "desktop"],
    cars = [],
    cover = carCover();
  for (const { x, z, ux, uz, rank, line } of spots) {
    if (cars.length >= most) break;
    const along = (s, q = 0) => [x + (ux * s - uz * q) / METRES, z + (uz * s + ux * q) / METRES];
    const middles = [0, 1.55, -1.55].map((s) => along(s));
    if (middles.some((p) => reserved(...p) || blocked(...p, 0.9) || cover.near(...p, 0.95))) continue;
    if ([[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([s, q]) => index.built(...along(s * 2.4, q), 0.3))) continue;
    if (line && crossings.some(([u, v]) => Math.hypot(u - x, v - z) * METRES < 14)) continue;
    const onRoad = index.near(x, z, 16).some(({ seg, foot }) => {
      if (seg.line === line) return false;
      const d = foot.d * METRES;
      if (seg.deck) return d < seg.w / 2 + 4;
      if (seg.kind === "rail") return d < Math.max(4.5, seg.w / 2) + 3;
      return d < seg.w / 2 + (line ? 6 : 2.6);
    });
    if (onRoad) continue;
    const slope = (p, q, metres) => (ground(...p) - ground(...q)) / (metres / METRES);
    const rise = slope(along(1.4), along(-1.4), 2.8),
      lean = slope(along(0, 0.8), along(0, -0.8), 1.6);
    if (Math.hypot(rise, lean) > MOST_LEAN * 1.65) continue;
    const car = { x, z, y: ground(x, z), ux, uz, rise, lean, size: 1, look: part(rank * 91) };
    cars.push(car);
    cover.add(car);
  }
  return cars;
}

/** Things that stand around, sorted into cells of `metres`, for what is close to a point. */
export function spotGrid(metres) {
  const size = metres / METRES,
    cells = new Map(),
    none = [];
  return {
    add(item) {
      const i = Math.floor(item.x / size),
        j = Math.floor(item.z / size);
      for (const u of [i - 1, i, i + 1])
        for (const v of [j - 1, j, j + 1]) {
          const key = u * 65536 + v;
          if (cells.has(key)) cells.get(key).push(item);
          else cells.set(key, [item]);
        }
    },
    /** All within `metres` of a point, and some more. */
    around: (x, z) => cells.get(Math.floor(x / size) * 65536 + Math.floor(z / size)) ?? none,
  };
}

/** Tells whether a place is taken by a car. */
export function carCover(cars = []) {
  const grid = spotGrid(6);
  cars.forEach(grid.add);
  return {
    add: grid.add,
    /** Whether a car stands within `metres` of a point, which may be up to 3. */
    near: (x, z, metres = 0) =>
      grid.around(x, z).some((car) => {
        const dx = (x - car.x) * METRES,
          dz = (z - car.z) * METRES;
        return (
          Math.abs(dx * car.ux + dz * car.uz) < CAR.half * car.size + metres &&
          Math.abs(dz * car.ux - dx * car.uz) < CAR.wide * car.size + metres
        );
      }),
  };
}

/** One mesh for `cars`, each with an optional `paint` of its own, or null if there are none. */
export function fleetMesh(cars, shape, material) {
  if (!cars.length) return null;
  const mesh = new T.InstancedMesh(shape, material, cars.length),
    m = new T.Matrix4();
  cars.forEach(({ x, z, y, ux, uz, rise, lean, size, look, paint }, i) => {
    const k = size / METRES;
    // The body leans with the ground, but its pillars stay upright as those of houses do.
    m.set(
      ux * k, 0, -uz * k, x,
      rise * k, size * TALL, lean * k, y,
      uz * k, 0, ux * k, z,
      0, 0, 0, 1,
    );
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, paint ?? paintOf(look));
  });
  mesh.receiveShadow = true; // and it casts its own, see soft-shade.js
  mesh.computeBoundingSphere();
  return mesh;
}
