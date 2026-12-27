import * as T from "three";
import { ribbonMesh, wireMaterial } from "./lane-poles.js";
import { castOf, castSoftly, sheet, withSheet } from "./soft-shade.js";
import { bringClose, crowdMesh } from "./street-people.js";
import { COUPLING, GAUGE, HALF, headsAt, MOTOR, PLATFORM, SHELTER, SIGN, TRAILER, TRAM, WIRE } from "./tram-line.js";
import { placeOn } from "./traffic-net.js";

// Draws the trams of tram-line.js: rails between the setts, stops with those who wait there, posts and
// wires, and the trams themselves. Two shapes for all of them, so it takes a few draw calls. The cars are
// made up, after what postcards in the public domain show: a small motor car with one behind it.

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES;
const PLAIN = -1,
  LIT = -3; // codes of buildingMaterial() in region.js
const FOOT = -0.5; // metres that a shelter reaches into its platform, as that may slope
const LIFT = { street: 0.0009, place: 0.0015, deck: 0.0021 }; // units above the ground, the paving of a square and a deck
const AHEAD = 14, // metres before a tram in which it stops for who walks there
  EASE = 1.4; // seconds in which it does
const tone = (hex) => new T.Color(hex);
const C = {
  rail: tone("#c3c2bb"), groove: tone("#4d4841"), slab: tone("#b9b09d"), kerb: tone("#dcd6c8"),
  iron: tone("#33403d"), glass: tone("#a8bfc0"), wood: tone("#7d5a40"), sign: tone("#f0c419"), mark: tone("#1e6b43"), paper: tone("#f3efe2"), lamp: tone("#ffe2a8"),
};
const PAINT = {
  low: tone("#e2a72c"), body: tone("#f3ead2"), line: tone("#2f5d46"), roof: tone("#8d9390"), top: tone("#a5aaa6"), dark: tone("#2b3133"),
  glass: tone("#43565c"), door: tone("#6b4a33"), white: tone("#f7f3e6"), red: tone("#c23a2a"), steel: tone("#8a8f8d"),
};
const WARM = [1, 0.78, 0.44],
  NONE = [0, 0, 0];

/** Collects faces { corners, normal, colour, glow } in metres, x along the car and y up. */
function sculptor() {
  const position = [],
    normal = [],
    color = [],
    glow = [],
    index = [];
  const face = (points, n, c, light = NONE) => {
    const first = position.length / 3;
    for (const q of points) {
      position.push(...q);
      normal.push(...n);
      color.push(c.r, c.g, c.b);
      glow.push(...light);
    }
    for (let i = 2; i < points.length; i++) index.push(first, first + i - 1, first + i);
  };
  /** Walls around an outline [[x, z] …], which leads from +x to +z, and a lid. `narrow` tells how much smaller the outline is above. */
  const wall = (outline, y0, y1, c, { lid = c, narrow = 0, light } = {}) => {
    const upper = outline.map(([x, z]) => [x - Math.sign(x) * narrow, z - Math.sign(z) * Math.min(narrow, Math.abs(z))]);
    outline.forEach(([x, z], i) => {
      const j = (i + 1) % outline.length,
        [u, v] = outline[j],
        l = Math.hypot(u - x, v - z);
      if (l > 1e-6) face([[u, y0, v], [x, y0, z], [upper[i][0], y1, upper[i][1]], [upper[j][0], y1, upper[j][1]]], [(v - z) / l, narrow / (y1 - y0) / 2, -(u - x) / l], c, light);
    });
    if (lid) face(upper.map(([x, z]) => [x, y1, z]).reverse(), [0, 1, 0], lid);
  };
  const box = (x, z, half, wide, y0, y1, c, more) => wall([[x - half, z - wide], [x - half, z + wide], [x + half, z + wide], [x + half, z - wide]].reverse(), y0, y1, c, more);
  return { position, normal, color, glow, index, face, wall, box };
}
/** One car of a tram as a shape in metres that faces +x. The one in front has the motor, the bow on its roof and the lamp. */
export function tramShape(motor) {
  const s = sculptor(),
    half = (motor ? MOTOR : TRAILER) / 2,
    NOSE = 1, // metres over which the ends draw in
    SIDE = 0.62; // half of what is left of its width there
  /** The outline of the car, drawn in by `by` metres. */
  const plan = (by = 0) => [[half - by, -SIDE + by * 0.4], [half - NOSE, -HALF + by], [-half + NOSE, -HALF + by], [-half + by, -SIDE + by * 0.4], [-half + by, SIDE - by * 0.4], [-half + NOSE, HALF - by], [half - NOSE, HALF - by], [half - by, SIDE - by * 0.4]].reverse();
  // Wheels between the rails, and the frame that carries them.
  for (const x of [-half * 0.42, half * 0.42]) for (const side of [-1, 1]) s.box(x, side * 0.72, 0.42, 0.07, 0.02, 0.72, PAINT.dark);
  s.box(0, 0, half * 0.62, 0.85, 0.22, 0.5, PAINT.dark);
  s.wall(plan(0.03), 0.42, 0.62, PAINT.dark, { lid: null });
  s.wall(plan(), 0.6, 1.3, PAINT.low, { lid: null });
  s.wall(plan(-0.015), 1.25, 1.33, PAINT.line, { lid: PAINT.line });
  s.wall(plan(), 1.33, 2.72, PAINT.body, { lid: null });
  s.wall(plan(-0.02), 2.64, 2.78, PAINT.low, { lid: PAINT.low });
  s.wall(plan(-0.06), 2.78, 2.98, PAINT.roof, { narrow: 0.32 });
  s.box(0, 0, half - 1.7, 0.52, 2.96, 3.24, PAINT.body, { lid: PAINT.top });
  // The small panes of the raised roof, and the windows below, which shine by night.
  const pane = (x0, x1, y0, y1, z, c, light) => {
    for (const side of [-1, 1]) {
      const q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x, y, side * z]);
      s.face(side > 0 ? q : q.reverse(), [0, 0, side], c, light);
    }
  };
  const long = 2 * (half - NOSE) - 1.7, // between the doors
    count = Math.round(long / 1.15),
    step = long / count;
  for (let i = 0; i < count; i++) {
    const x = -long / 2 + i * step;
    pane(x + 0.13, x + step - 0.13, 1.47, 2.46, HALF + 0.015, PAINT.glass, WARM);
    pane(x + 0.12, x + step - 0.12, 3.02, 3.18, 0.535, PAINT.glass, WARM.map((n) => n * 0.5));
  }
  for (const x of [-half + NOSE + 0.42, half - NOSE - 0.42]) {
    pane(x - 0.36, x + 0.36, 0.5, 2.56, HALF + 0.02, PAINT.door);
    pane(x - 0.26, x + 0.26, 1.45, 2.45, HALF + 0.03, PAINT.glass, WARM);
    pane(x - 0.4, x + 0.4, 0.34, 0.42, HALF + 0.06, PAINT.steel);
  }
  // Panes on both ends: one in the middle and one on each slanted side.
  for (const way of [-1, 1]) {
    const front = (z0, z1, y0, y1, c, light, out = 0.015) => {
      const q = [[way * (half + out), y0, z0], [way * (half + out), y0, z1], [way * (half + out), y1, z1], [way * (half + out), y1, z0]];
      s.face(way > 0 ? q.reverse() : q, [way, 0, 0], c, light);
    };
    front(-0.5, 0.5, 1.5, 2.45, PAINT.glass, WARM.map((n) => n * 0.6));
    const slant = [NOSE, HALF - SIDE],
      l = Math.hypot(...slant);
    for (const side of [-1, 1]) {
      const at = (k, y) => [way * (half - NOSE * k + (slant[1] / l) * 0.015), y, side * (SIDE + (HALF - SIDE) * k + (slant[0] / l) * 0.015)],
        q = [at(0.14, 1.5), at(0.86, 1.5), at(0.86, 2.45), at(0.14, 2.45)];
      s.face(way * side > 0 ? q.reverse() : q, [(way * slant[1]) / l, 0, (side * slant[0]) / l], PAINT.glass, WARM.map((n) => n * 0.6));
    }
    const ahead = motor && way > 0,
      behind = !motor && way < 0;
    if (ahead) {
      front(-0.17, 0.17, 0.86, 1.16, PAINT.white, [1.6, 1.4, 1], 0.05);
      front(-0.34, 0.34, 2.8, 3.1, PAINT.white, [0.9, 0.8, 0.55], -0.1); // where it goes
      front(-0.05, 0.05, 2.86, 3.04, PAINT.dark, NONE, -0.08);
    }
    if (behind) for (const z of [-0.42, 0.42]) front(z - 0.08, z + 0.08, 0.9, 1.06, PAINT.red, [1.3, 0.12, 0.06], 0.03);
    s.box(way * (half + 0.1), 0, 0.12, 0.5, 0.42, 0.62, PAINT.steel);
  }
  if (motor) {
    s.box(-half - COUPLING / 2, 0, COUPLING / 2 + 0.1, 0.05, 0.44, 0.54, PAINT.dark);
    // The bow leans back and slides along the wire.
    const bar = (x0, y0, z0, x1, y1, z1, wide) => {
      for (const [a, b, n] of [[[wide, 0], [-wide, 0], [0, 0, -1]], [[0, wide], [0, -wide], [0.85, 0.53, 0]]])
        for (const back of [false, true]) {
          const q = [[x0 + a[0], y0, z0 + a[1]], [x0 + b[0], y0, z0 + b[1]], [x1 + b[0], y1, z1 + b[1]], [x1 + a[0], y1, z1 + a[1]]];
          s.face(back ? q.reverse() : q, back ? n.map((v) => -v) : n, PAINT.dark);
        }
    };
    s.box(-0.2, 0, 0.55, 0.4, 3.22, 3.34, PAINT.dark);
    for (const side of [-1, 1]) bar(0.1, 3.3, side * 0.42, -1.25, WIRE.high - 0.04, side * 0.62, 0.035);
    s.box(-1.25, 0, 0.05, 0.8, WIRE.high - 0.08, WIRE.high - 0.01, PAINT.steel);
  }
  const cast = [half, HALF, 3.1 * 1.65];
  for (const q of sheet(cast)) {
    s.position.push(...q);
    s.normal.push(0, 1, 0);
    s.color.push(0.2, 0.2, 0.2);
    s.glow.push(0, 0, 0);
  }
  const n = s.position.length / 3 - 4,
    g = new T.BufferGeometry();
  s.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  for (const name of ["position", "normal", "color", "glow"]) g.setAttribute(name, new T.Float32BufferAttribute(s[name], 3));
  g.setAttribute("shadeOf", castOf(n + 4, cast));
  g.setIndex(s.index);
  return withSheet(g);
}

/** `night` is a uniform, 1 while the lamps are on, and `bounds` those of the town, at whose edge a tram is cut like the ground. */
function tramMaterial(night, [x0, x1, z0, z1]) {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.userData.foliage = true; // the climate leaves its colors alone
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lampsOn = night;
    shader.uniforms.townEdge = { value: new T.Vector4(x0, z0, x1, z1) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 glow;varying vec3 vGlow;uniform vec4 townEdge;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow=glow;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        #ifdef USE_INSTANCING
        vec4 inTown=modelMatrix*instanceMatrix*vec4(transformed,1.);
        inTown.xz=clamp(inTown.xz,townEdge.xy,townEdge.zw);
        mvPosition=viewMatrix*inTown;
        gl_Position=projectionMatrix*mvPosition;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGlow;uniform float lampsOn;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vGlow*lampsOn;");
  };
  material.customProgramCacheKey = () => "tram";
  return castSoftly(material);
}

/** Who waits on the platforms, for crowdMesh(). They look at the tracks or along them. */
export function waitingAt(lines, level, part) {
  const people = [];
  for (const { platforms } of lines)
    for (const { side, open, wide, middle: { x, z, ux, uz } } of platforms) {
      const count = 3 + Math.floor(3 * part(x + side, z));
      for (let k = 0; k < count; k++) {
        const [m, n] = [part(x + k, z - side), part(z + k, x + side)],
          s = -7 + (14 * (k + 0.2 + 0.6 * m)) / count,
          t = side * (PLATFORM.from + 0.55 + (wide - 1) * n);
        if (open && Math.abs(s - SHELTER.at) < SHELTER.half + 0.4 && Math.abs(t) > PLATFORM.from + wide - SHELTER.deep - 0.5) continue; // nobody in its walls
        const turn = Math.atan2(uz, ux) - side * (Math.PI / 2) + (m - 0.5) * 1.6, // toward the rails
          [px, pz] = [x + ux * s - uz * t, z + uz * s + ux * t];
        people.push({ x: px / METRES, z: pz / METRES, y: level(px, pz) + (PLATFORM.high + 0.01) * VERTICAL, ux: Math.cos(turn), uz: Math.sin(turn), look: part(m, n), sunny: true });
      }
    }
  return people;
}

/**
 * `plan` is that of planTram(), `level(x, z)` the height of the rails' street at a place in metres, `lift(x, z)` which
 * of LIFT holds there, and `newBatch` makes an empty batch of region.js for its `material`.
 */
export function createTrams(plan, { level, lift, bounds, newBatch, material, darkness, person, finePerson = null, clothes, part, seen, compact }) {
  const group = new T.Group(),
    batch = newBatch(),
    over = (x, z, metres = 0) => level(x, z) + LIFT[lift(x, z)] + metres * VERTICAL;
  group.name = "trams";
  group.userData.plan = plan;
  const quad = (points, n, c, code = PLAIN) => {
    const k = points.map(([x, y, z]) => batch.push(x / METRES, y, z / METRES, ...n, c, 0, 0, code))[0];
    batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  /** An upright box around x, z in metres, `half` along ux, uz and `wide` across, from y0 to y1 metres above `base` in units. */
  const block = (x, z, ux, uz, half, wide, base, y0, y1, c, code = PLAIN) => {
    const at = (s, t, y) => [x + ux * s - uz * t, base + y * VERTICAL, z + uz * s + ux * t],
      ring = [[-half, -wide], [half, -wide], [half, wide], [-half, wide]];
    ring.forEach(([s, t], i) => {
      const [u, v] = ring[(i + 1) % 4],
        l = Math.hypot(u - s, v - t),
        [ns, nt] = [(v - t) / l, -(u - s) / l];
      quad([at(s, t, y0), at(s, t, y1), at(u, v, y1), at(u, v, y0)], [ux * ns - uz * nt, 0, uz * ns + ux * nt], c, code);
    });
    quad([at(-half, -wide, y1), at(-half, wide, y1), at(half, wide, y1), at(half, -wide, y1)], [0, 1, 0], c);
    if (y0 > 1) quad([at(-half, -wide, y0), at(half, -wide, y0), at(half, wide, y0), at(-half, wide, y0)], [0, -1, 0], c);
  };
  /** A round plate that looks along ux, uz and back, around the height y in units. It is round as it is drawn. */
  const disc = (x, z, ux, uz, y, r, thick, c) => {
    const rim = (k) => [Math.cos((k * Math.PI) / 10) * r, Math.sin((k * Math.PI) / 10) * r];
    for (const way of [-1, 1])
      for (let k = 0; k < 20; k += 2) {
        const at = ([t, h]) => [x + ux * way * thick - uz * t, y + h / METRES, z + uz * way * thick + ux * t],
          q = [[0, 0], rim(k), rim(k + 1), rim(k + 2)].map(at);
        quad(way > 0 ? q.reverse() : q, [ux * way, 0, uz * way], c);
      }
  };
  /** A flat ribbon along points [x, z] with their direction, from `t0` to `t1` metres to the right. */
  const lay = (pts, t0, t1, c, up = 0, put = quad) => {
    const rim = pts.map(([x, z], i) => {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [t0, t1].map((t) => [x - ((b[1] - a[1]) / l) * t, z + ((b[0] - a[0]) / l) * t]);
    });
    for (let i = 1; i < rim.length; i++) {
      const [[a, b], [c1, d]] = [rim[i - 1], rim[i]];
      put([a, c1, d, b].map(([x, z]) => [x, over(x, z, up), z]).reverse(), [0, 1, 0], c);
    }
  };
  // The setts between the rails are darker. They are a shade over the street, so that the light of its lamps, and
  // of those of a bridge, falls on them as well.
  const shade = [];
  for (const { tracks } of plan.lines)
    for (const { pts } of tracks) {
      // Beside each rail the groove for the rims of the wheels.
      for (const side of [-1, 1]) {
        const r = (side * GAUGE) / 2;
        lay(pts, r - 0.06, r + 0.06, C.rail, 0.012);
        lay(pts, ...[r - side * 0.06, r - side * 0.15].sort((a, b) => a - b), C.groove, 0.006);
      }
      if (!compact) lay(pts, -0.55, 0.55, null, 0, (points) => shade.push(...points.map(([x, y, z]) => [x / METRES, y, z / METRES])));
    }
  const wires = [];
  for (const { platforms, tracks, spans } of plan.lines) {
    for (const { side, open, wide, inner, outer, middle } of platforms) {
      const { x, z, ux, uz } = middle,
        at = (s, t) => [x + ux * s - uz * side * t, z + uz * s + ux * side * t],
        // It is as steep as its street, so that nobody has to climb it and who waits stands on it.
        topAt = ([px, pz]) => over(px, pz, PLATFORM.high),
        n = inner.length - 1;
      const mid = inner.map((q, i) => q.map((v, k) => v + (outer[i][k] - v) * (0.3 / wide)));
      const flat = (a, b, c) => quad((side > 0 ? [a[0], b[0], b[1], a[1]] : [a[1], b[1], b[0], a[0]]).map((q) => [q[0], topAt(q), q[1]]).reverse(), [0, 1, 0], c),
        face = (a, b, c) => {
          const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
          quad([[a[0], over(...a) - 0.001, a[1]], [a[0], topAt(a), a[1]], [b[0], topAt(b), b[1]], [b[0], over(...b) - 0.001, b[1]]], [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], c);
        };
      for (let i = 1; i <= n; i++) {
        flat([inner[i - 1], mid[i - 1]], [inner[i], mid[i]], C.kerb);
        flat([mid[i - 1], outer[i - 1]], [mid[i], outer[i]], C.slab);
        const [a, b] = side > 0 ? [i - 1, i] : [i, i - 1];
        face(inner[a], inner[b], C.kerb);
        if (open) face(outer[b], outer[a], C.kerb);
      }
      for (const [i, way] of [[0, 1], [n, -1]]) {
        const ends = [inner[i], outer[i]];
        if (way * side > 0) ends.reverse();
        face(...ends, C.kerb);
      }
      // A round yellow sign with a green H, as in German towns, over a board with the hours.
      const [sx, sz] = at(SIGN, wide + PLATFORM.from - 0.3);
      let top = topAt([sx, sz]);
      block(sx, sz, ux, uz, 0.04, 0.04, top, 0, 2.9, C.iron);
      block(sx, sz, ux, uz, 0.025, 0.24, top, 1.15, 1.75, C.paper);
      disc(sx, sz, ux, uz, top + 2.75 * VERTICAL, 0.34, 0.03, C.sign);
      for (const t of [-0.12, 0.12]) block(sx - uz * t, sz + ux * t, ux, uz, 0.036, 0.035, top, 2.75 - 0.18 / 1.65, 2.75 + 0.18 / 1.65, C.mark);
      block(sx, sz, ux, uz, 0.036, 0.12, top, 2.75 - 0.035 / 1.65, 2.75 + 0.035 / 1.65, C.mark);
      if (!open) {
        // A lantern like those of the streets, as these find no room at a platform.
        const [lx, lz] = at(-SIGN, wide + PLATFORM.from - 0.3);
        top = topAt([lx, lz]);
        block(lx, lz, ux, uz, 0.11, 0.11, top, 0, 0.5, C.iron);
        block(lx, lz, ux, uz, 0.045, 0.045, top, 0.5, 3.1, C.iron);
        block(lx, lz, ux, uz, 0.15, 0.15, top, 3.1, 3.55, C.lamp, LIT);
        block(lx, lz, ux, uz, 0.21, 0.21, top, 3.55, 3.64, C.iron);
        block(lx, lz, ux, uz, 0.1, 0.1, top, 3.64, 3.76, C.iron);
      }
      if (!open) continue;
      // Where there is room, a small shelter of iron and glass with a bench.
      const back = PLATFORM.from + wide - 0.12,
        fore = back - SHELTER.deep;
      top = Math.max(...[-1, 1].flatMap((k) => [back, fore].map((t) => topAt(at(SHELTER.at + k * SHELTER.half, t)))));
      for (const s of [-1, 0, 1]) block(...at(SHELTER.at + s * SHELTER.half, back), ux, uz, 0.04, 0.04, top, FOOT, SHELTER.high, C.iron);
      for (const s of [-1, 1]) {
        block(...at(SHELTER.at + s * SHELTER.half, fore), ux, uz, 0.04, 0.04, top, FOOT, SHELTER.high, C.iron);
        block(...at(SHELTER.at + (s * SHELTER.half) / 2, back), ux, uz, SHELTER.half / 2 - 0.08, 0.015, top, 0.35, 2.1, C.glass);
      }
      const [rx, rz] = at(SHELTER.at, (back + fore) / 2);
      block(rx, rz, ux, uz, SHELTER.half + 0.25, SHELTER.deep / 2 + 0.2, top, SHELTER.high, SHELTER.high + 0.12, C.mark);
      block(rx, rz, ux, uz, SHELTER.half + 0.05, SHELTER.deep / 2, top, SHELTER.high + 0.12, SHELTER.high + 0.2, C.iron);
      block(rx, rz, ux, uz, SHELTER.half - 0.4, 0.07, top, SHELTER.high - 0.08, SHELTER.high - 0.01, C.lamp, LIT);
      const [bx, bz] = at(SHELTER.at, back - 0.32);
      block(bx, bz, ux, uz, 1.2, 0.2, top, 0.4, 0.47, C.wood);
      for (const s of [-0.95, 0.95]) block(bx + ux * s, bz + uz * s, ux, uz, 0.04, 0.16, top, FOOT, 0.4, C.iron);
    }
    // Along each track, and across from post to post or from house to house.
    for (const { pts } of tracks) {
      const line = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);
      wires.push({ wide: 0.03, pts: line.map(([x, z, y]) => [x / METRES, y + WIRE.high * VERTICAL, z / METRES]) });
    }
    for (const { x, z, ux, uz, ends } of spans) {
      const rail = level(x, z),
        hold = ends.map((o) => [o.x, o.post ? level(o.x, o.z) + (o.high - 0.12) * VERTICAL : rail + o.high * VERTICAL, o.z]);
      const mid = [-1, 1].map((side) => [x - uz * side * 1.45, rail + (WIRE.high + 0.16) * VERTICAL, z + ux * side * 1.45]);
      wires.push({ wide: 0.025, pts: [hold[0], mid[0], mid[1], hold[1]].map(([a, y, b]) => [a / METRES, y, b / METRES]) });
      for (const [a, y, b] of mid) block(a, b, ux, uz, 0.12, 0.04, y, -0.17, 0.02, C.iron);
      for (const [i, o] of ends.entries()) {
        const base = level(o.x, o.z);
        if (!o.post) {
          block(o.x, o.z, ux, uz, 0.13, 0.13, hold[i][1], -0.13, 0.13, C.iron); // a rosette on the wall
          continue;
        }
        block(o.x, o.z, ux, uz, 0.17, 0.17, base, -0.1, 0.75, C.iron);
        block(o.x, o.z, ux, uz, 0.075, 0.075, base, 0.75, o.high, C.iron);
        block(o.x, o.z, ux, uz, 0.12, 0.12, base, o.high, o.high + 0.12, C.iron);
        block(o.x, o.z, ux, uz, 0.11, 0.11, base, 3.1, 3.2, C.iron);
      }
    }
  }
  const still = batch.mesh(material);
  if (still) {
    still.castShadow = false;
    still.receiveShadow = true;
    group.add(still);
  }
  if (shade.length) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(shade.flat(), 3));
    geometry.setIndex(Array.from({ length: shade.length / 4 }, (_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)).flat());
    const setts = new T.Mesh(geometry, new T.MeshBasicMaterial({ color: "#1d1a16", transparent: true, opacity: 0.17, depthWrite: false }));
    setts.name = "setts";
    group.add(setts);
  }
  const lines = ribbonMesh(wires, wireMaterial(darkness), METRES);
  if (lines) group.add(lines);
  const waiting = crowdMesh(waitingAt(plan.lines, (x, z) => over(x, z), part), person, clothes, finePerson);
  if (waiting) group.add(waiting);

  const tracks = plan.lines.flatMap((o) => o.tracks),
    count = tracks.reduce((sum, { trams }) => sum + trams, 0),
    body = tramMaterial(darkness, bounds),
    cars = [true, false].map((motor) => {
      const mesh = new T.InstancedMesh(tramShape(motor), body, Math.max(1, count));
      mesh.count = count;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      return { mesh, long: motor ? MOTOR : TRAILER, back: motor ? MOTOR / 2 : MOTOR + COUPLING + TRAILER / 2 };
    });
  const clocks = tracks.map(() => ({ time: 0, pace: 1 })),
    m = new T.Matrix4(),
    [a, b] = [[], []];
  /** Whether `guest`, [x, z] in metres, stands in the way of a track's trams. */
  const held = (track, time, [x, z]) => headsAt(track, time).some((head) => {
    if (head === null) return false;
    for (let s = head + AHEAD; s > head - TRAM; s -= 1.5) {
      placeOn(track, s, a);
      if (Math.hypot(a[0] - x, a[1] - z) < HALF + 0.7) return true;
    }
    return false;
  });
  function place({ mesh, long, back }, i, track, head) {
    const s = head === null ? null : head - back;
    if (s === null || s < -long / 2 - 0.5 || s > track.length + long / 2 + 0.5) {
      m.makeScale(1e-4, 1e-4, 1e-4);
    } else {
      // It rests on its two axles, so it cuts the corners of a bend.
      placeOn(track, s + long * 0.21, a);
      placeOn(track, s - long * 0.21, b);
      const l = Math.hypot(a[0] - b[0], a[1] - b[1]),
        [ux, uz] = [(a[0] - b[0]) / l, (a[1] - b[1]) / l],
        [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        k = 1 / METRES;
      m.set(
        ux * k, 0, -uz * k, x * k,
        (a[2] - b[2]) / l, VERTICAL, 0, (a[2] + b[2]) / 2 + LIFT[lift(x, z)],
        uz * k, 0, ux * k, z * k,
        0, 0, 0, 1,
      );
    }
    mesh.setMatrixAt(i, m);
  }
  let last = null;
  return {
    group, plan,
    /** The metres along its track of the head of each tram, null for one out of town, as [track, head]. */
    heads: () => tracks.flatMap((track, k) => headsAt(track, clocks[k].time).map((head) => [track, head])),
    /** Brings the trams to the second `elapsed`. The view is `width` units wide, and `guest` is who walks there, in units. */
    update(elapsed, width, guest = null) {
      if (lines) lines.visible = width < seen.wires;
      if (waiting) {
        waiting.visible = width < seen.people;
        bringClose(waiting, width < seen.fine);
      }
      if (elapsed === last) return;
      const dt = last === null ? elapsed : elapsed - last,
        who = guest && [guest.x * METRES, guest.z * METRES];
      last = elapsed;
      let i = 0;
      tracks.forEach((track, k) => {
        const clock = clocks[k];
        clock.pace = who && held(track, clock.time, who) ? Math.max(0, clock.pace - Math.max(0, dt) / EASE) : Math.min(1, clock.pace + Math.max(0, dt) / EASE);
        clock.time += dt * clock.pace;
        for (const head of headsAt(track, clock.time)) {
          for (const car of cars) place(car, i, track, head);
          i++;
        }
      });
      for (const { mesh } of cars) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
