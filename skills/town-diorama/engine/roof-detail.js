import * as T from "three";
import { hongKong } from "./city-style.js";
import { dressRoof } from "./hong-kong/roofs.js";
import { chaletRoof, chaletTone } from "./european-chalets.js";
import { roofTone as southTone, southernRoof } from "./southern-roofs.js";
import { terraceRoof, terraceTone } from "./european-terraces.js";
import { slateTone, worksRoof } from "./european-works.js";
import { roofTone as clayTone, steepRoof } from "./european-roofs.js";
import { european, southern } from "./theme.js";
import { FINISH, HALL_SPAN } from "./roof-finish.js";

// Flat roofs of the ordinary buildings, seen from close by: a mitred parapet, a stair
// house, air conditioning, solar arrays and the vents of sheds. Everything joins the
// mesh that the chunk has anyway and stands inside the real footprint.

/** Most vertices that all roofs of a chunk may add together. */
export const ROOF_CAP = { desktop: 130000, compact: 36000 };
/** Share of the cap that parapets may take before the first machine is placed. */
const RIM_SHARE = 0.6;
const HOME = 1,
  OFFICE = 2,
  SHED = 3; // building types, 0 is an ordinary one
const SOLID = -1, // code of the `facade` attribute, see buildingMaterial()
  LIT = -3; // the same of a window that shines at night
const MOST_CORNERS = 96; // a parapet takes 12 vertices per corner
const GAP = 0.7; // metres between two things on a roof
const PLANT_AREA = 1400; // square metres of roof to one group of large machines
// Light that reaches the foot of what stands on a roof. The corners there are darker,
// which seats a machine without another vertex.
const CONTACT = { rim: 0.6, gear: 0.64 };
/** The same light on the roof itself, next to a parapet or a stair house, and how wide it is. */
const SHADE = { least: 0.42, wide: 1.5, lift: 0.03 };
const CORES = 24; // metres from one stair of an apartment block to the next, as for the shafts

const part = (n) => n - Math.floor(n);
const tone = (hex) => new T.Color(hex);
const C = {
  coping: tone("#e9e3d5"),
  metal: tone("#c6cbc8"),
  unit: tone("#eceeea"),
  dark: tone("#3c474c"),
  pad: tone("#8f9490"),
  door: tone("#48616c"),
  panel: tone("#416d90"),
  rack: tone("#a9b0ae"),
  light: tone("#dbe6e4"),
  duct: tone("#c3c8c6"),
  planter: tone("#8a7a68"),
  soil: tone("#55704a"),
  shrub: tone("#4f8239"),
  leaf: tone("#6f9c43"),
  glass: tone("#7fa3b0"),
  wood: tone("#a57c52"),
  pole: tone("#8b959a"),
  foam: tone("#eceae4"),
  tub: tone("#94573f"),
  sprout: tone("#8fb552"),
};
/** What people hang out to dry, and the walls and the roof of a room that stands on another roof. */
const linen = ["#f1ede2", "#7fa2c4", "#d99a86", "#e3c67a", "#9ab59b"].map(tone);
const attics = { walls: ["#e7dcc6", "#b3664c", "#d9dcd6", "#c9b08c"].map(tone), roofs: ["#5f8f7c", "#6b7378", "#8a5440"].map(tone) };
/** Clay, slate and coated steel of pitched roofs, then the sheets of sheds. */
const tiles = ["#4d555b", "#7d4537", "#5a6469", "#8a5440", "#3f5a63", "#66524a"].map(tone);
const sheets = ["#4f7f93", "#8a9a9e", "#5f8a72", "#a8adab"].map(tone);
const farms = ["#41698f", "#4b7599", "#a4553c", "#8a4535", "#4d555b", "#4f7566", "#596b78"].map(tone);
const EAVES = 0.45; // metres that a pitched roof reaches beyond its walls
const tanks = ["#d3c293", "#b4c4c9", "#7f9fae"].map(tone); // resin, steel and blue
function hash(x, z) {
  const n = Math.sin(x * 157.3 + z * 269.9) * 31415.9265;
  return n - Math.floor(n);
}

/** The height of the lift room on a roof `h` metres up, in units. `tall` is that of plantShape(). */
export const liftRise = (h, tall) => (0.035 + h * 0.00016) * tall;

// ------------------------------------------------------------------ Outlines
// Outlines are lists of [s, t] in metres.

function within(p, s, t) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > t !== p[j][1] > t &&
      s < ((p[j][0] - p[i][0]) * (t - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      inside = !inside;
  return inside;
}
const areaOf = (p) =>
  p.reduce((sum, [s, t], i) => {
    const [u, v] = p[(i + 1) % p.length];
    return sum + (s * v - u * t) / 2;
  }, 0);
const turn = ([ax, ay], [bx, by], [cx, cy]) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
// Strict, as walls in one line, like both ends of a U, do not cross.
const crosses = (a, b, c, d) =>
  turn(a, b, c) * turn(a, b, d) < -1e-9 && turn(c, d, a) * turn(c, d, b) < -1e-9;

/** Counter-clockwise, without repeated corners or those that a wall passes straight. */
function tidy(p) {
  const list = areaOf(p) < 0 ? [...p].reverse() : [...p];
  for (let i = 0; i < list.length && list.length > 3; ) {
    const a = list[(i + list.length - 1) % list.length],
      b = list[i],
      c = list[(i + 1) % list.length];
    const base = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const near = Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.02;
    const ahead = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0;
    if (near || (ahead && Math.abs(turn(a, b, c)) < 0.01 * base)) list.splice(i, 1);
    else i++;
  }
  return list;
}

/**
 * The outline moved `width` metres inwards with mitred corners, one point per corner of
 * a counter-clockwise `p`. Null where it would leave the plan or cross itself.
 */
export function inset(p, width) {
  const n = p.length;
  const edges = p.map(([s, t], i) => {
    const [u, v] = p[(i + 1) % n],
      l = Math.hypot(u - s, v - t);
    return [(u - s) / l, (v - t) / l];
  });
  if (!edges.flat().every(Number.isFinite)) return null;
  const inner = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = edges[(i + n - 1) % n],
      [c, d] = edges[i],
      k = 1 + a * c + b * d;
    if (k < 0.3) return null; // a spike sharper than about 45 degrees
    inner.push([p[i][0] - ((b + d) * width) / k, p[i][1] + ((a + c) * width) / k]);
  }
  if (!within(p, ...inner[0])) return null;
  for (let i = 0; i < n; i++) {
    const a = inner[i],
      b = inner[(i + 1) % n];
    if ((b[0] - a[0]) * edges[i][0] + (b[1] - a[1]) * edges[i][1] < 0.05) return null;
    for (let j = 0; j < n; j++) {
      if (crosses(a, b, p[j], p[(j + 1) % n])) return null;
      const apart = (j - i + n) % n;
      if (apart > 1 && apart < n - 1 && crosses(a, b, inner[j], inner[(j + 1) % n])) return null;
    }
  }
  return inner;
}

/** Whether the segment a-b touches the box { s0, s1, t0, t1 } grown by `margin`. */
function touches(a, b, box, margin) {
  let from = 0,
    to = 1;
  for (const [p, q, low, high] of [
    [a[0], b[0], box.s0 - margin, box.s1 + margin],
    [a[1], b[1], box.t0 - margin, box.t1 + margin],
  ]) {
    const d = q - p;
    if (Math.abs(d) < 1e-9) {
      if (p < low || p > high) return false;
      continue;
    }
    const u = (low - p) / d,
      v = (high - p) / d;
    from = Math.max(from, Math.min(u, v));
    to = Math.min(to, Math.max(u, v));
    if (from > to) return false;
  }
  return true;
}
const overlaps = (a, b, gap) =>
  a.s0 < b.s1 + gap && a.s1 > b.s0 - gap && a.t0 < b.t1 + gap && a.t1 > b.t0 - gap;

/**
 * The plan of a roof in metres around the mean of its corners, s along the longest
 * wall. These are the axes of the lift room that addBuilding() puts on tall roofs.
 */
function planOf({ p, h }, unit, plant) {
  let cx = 0,
    cz = 0,
    longest = 0,
    ux = 1,
    uz = 0,
    around = 0;
  p.forEach(([x, z], i) => {
    const [a, b] = p[(i + 1) % p.length],
      l = Math.hypot(a - x, b - z);
    cx += x / p.length;
    cz += z / p.length;
    around += l * unit;
    if (l > longest) {
      longest = l;
      ux = (a - x) / l;
      uz = (b - z) / l;
    }
  });
  const outline = tidy(
    p.map(([x, z]) => [
      ((x - cx) * ux + (z - cz) * uz) * unit,
      ((z - cz) * ux - (x - cx) * uz) * unit,
    ]),
  );
  const area = Math.abs(areaOf(outline)),
    depth = (2 * area) / around,
    taken = [];
  if (h >= 24) {
    const
      a = Math.min(0.09 * unit, depth * 0.45) * plant[0],
      b = Math.min(0.05 * unit, depth * 0.24) * plant[1];
    taken.push({ s0: -a, s1: a, t0: -b, t1: b });
  }
  // addBuilding() leaves the lift room out where its middle is no part of the roof.
  const room = h >= 24 && depth / unit >= 0.045 && within(outline, 0, 0);
  return { cx, cz, ux, uz, outline, area, taken, room };
}

// ------------------------------------------------------------------ Planning

/** The colour of a pitched roof over a building with this middle. */
export function roofTone(cx, cz, shed, works, brick) {
  if (brick) return terraceTone(hash(cz, cx + 7));
  if (works) return slateTone(hash(cz, cx + 7));
  if (southern) return southTone(hash(cz, cx + 7));
  if (european) return clayTone(hash(cz, cx + 7));
  const list = shed ? sheets : tiles;
  return list[Math.floor(hash(cz, cx + 7) * list.length)];
}

/** The same of a farmhouse or its shed, whose sheets are painted blue or red more often than not. */
export const farmTone = (cx, cz) => farms[Math.floor(hash(cz, cx + 7) * farms.length)];

/**
 * A pitched roof over a plan that is close to a rectangle, or null. Hipped below tiles, with
 * plain gables below the sheets of a shed.
 */
function pitchedRoof({ outline, area, cx, cz }, { wall, timber, chalet, works, brick, farm }, shed, compact, h) {
  if (outline.length !== 4) return null;
  const [s0, t0] = [0, 1].map((k) => Math.min(...outline.map((q) => q[k]))),
    [s1, t1] = [0, 1].map((k) => Math.max(...outline.map((q) => q[k])));
  if (area < 0.9 * (s1 - s0) * (t1 - t0)) return null;
  if (works) return worksRoof({ s0, s1, t0, t1 }, { wall, compact, n: (k) => hash(cx + k * 1.7, cz - k * 2.3) });
  if (brick) return terraceRoof({ s0, s1, t0, t1 }, { wall, color: roofTone(cx, cz, false, false, true), compact });
  if (chalet) return chaletRoof({ s0, s1, t0, t1 }, { wall, color: chaletTone(hash(cz, cx + 7)), compact, h, n: (k) => hash(cx + k * 1.7, cz - k * 2.3) });
  if (southern) return southernRoof({ s0, s1, t0, t1 }, { wall, barn: shed, color: roofTone(cx, cz, shed), compact, n: (k) => hash(cx + k * 1.7, cz - k * 2.3) });
  if (european) return steepRoof({ s0, s1, t0, t1 }, { wall, timber, barn: shed, color: roofTone(cx, cz, shed), compact, h, n: (k) => hash(cx + k * 1.7, cz - k * 2.3) });
  // The ridge runs along the longer side, whichever wall gave the axes.
  const turned = t1 - t0 > s1 - s0,
    at = (a, b, y) => (turned ? [b, a, y] : [a, b, y]),
    [a0, a1, b0, b1] = turned ? [t0, t1, s0, s1] : [s0, s1, t0, t1],
    eaves = farm && !shed ? 0.7 : EAVES,
    [l, r, low, high] = [a0 - eaves, a1 + eaves, b0 - eaves, b1 + eaves],
    half = (high - low) / 2,
    mid = (low + high) / 2;
  if (half > 9 || r - l < 4) return null;
  // About half of the farmhouses have a plain gable below sheets, the others a hipped roof of tiles.
  const plain = shed || (farm && hash(cx + 3, cz) < 0.5),
    color = farm ? farmTone(cx, cz) : roofTone(cx, cz, shed),
    edge = color.clone().multiplyScalar(0.72),
    mark = plain ? FINISH.sheet : FINISH.tiles,
    foot = 0.18,
    rise = foot + Math.max(0.8, Math.min(2.4, half * (shed ? 0.24 : 0.4))),
    // A square plan keeps a short ridge.
    hip = plain ? 0 : Math.min(half, (r - l) * 0.42),
    slope = Math.hypot(half, rise - foot),
    faces = [];
  const face = (points, out, uv) =>
    faces.push({ points, out, color: uv ? color : edge, finish: uv && { mark, uv } });
  for (const [b, way] of [[low, -1], [high, 1]]) {
    face(
      [at(l, b, foot), at(r, b, foot), at(r - hip, mid, rise), at(l + hip, mid, rise)],
      at(0, way * 0.4, 1),
      [[0, slope], [r - l, slope], [r - l - hip, 0], [hip, 0]],
    );
    face([at(l, b, 0), at(r, b, 0), at(r, b, foot), at(l, b, foot)], at(0, way, 0));
  }
  // From the street one looks up at the eaves.
  face([at(l, low, 0), at(r, low, 0), at(r, high, 0), at(l, high, 0)], [0, 0, -1]);
  for (const [a, way] of [[l, -1], [r, 1]]) {
    if (hip) {
      face(
        [at(a, low, foot), at(a, high, foot), at(a - way * hip, mid, rise)],
        at(way * 0.4, 0, 1),
        [[0, slope], [2 * half, slope], [half, 0]],
      );
      face([at(a, low, 0), at(a, high, 0), at(a, high, foot), at(a, low, foot)], at(way, 0, 0));
    } else
      faces.push({
        points: [at(a, low, 0), at(a, high, 0), at(a, high, foot), at(a, mid, rise), at(a, low, foot)],
        out: at(way, 0, 0),
        color: wall,
      });
  }
  return faces;
}

/**
 * Pure. What stands on one roof, as flat faces { points: [s, t, height][], out, color }
 * in metres. `pitch`, `rim` and `gear` are kept apart for the budget and `taken` holds the
 * ground plan of everything on the roof. `look` comes from region-facades.js:
 * wall, plant and coping (`cap`) colours, `shape` of the lift room, whether a `rim` or `gear` is
 * wanted, `pitched` if a low house may have a pitched roof instead of both, and `shafts` if
 * stair shafts already rise above the long walls. `extras()` finds what only has its place where
 * the budget is not used up: a lid on the lift room and the `shade` on a roof with the color
 * `roof` and the finish `grid` of roofGrid(), then `fine` parts. `edge` is how far a parapet that is there already reaches in.
 */
export function planRoof(building, look, { unit = 150, vertical = 0.011, compact = false } = {}) {
  const plan = planOf(building, unit, look.shape),
    { outline, area, taken, cx, cz, ux, uz } = plan,
    { type, h, style = 0 } = building;
  const pitch = [],
    rim = [],
    gear = [],
    shrubs = []; // each [s, t, height, radius, color] in metres
  const result = { ...plan, pitch, rim, gear, shrubs, extras: () => ({ shade: [], fine: [] }) };
  if (area < (look.farm ? 8 : 30)) return result; // the shed of a farm is small, and has a ridge all the same
  const pitched = look.pitched && pitchedRoof(plan, look, type === SHED, compact, h);
  if (pitched) {
    pitch.push(...pitched);
    taken.push({ s0: -Infinity, s1: Infinity, t0: -Infinity, t1: Infinity });
    return result;
  }

  if (look.rim && outline.length <= MOST_CORNERS) {
    const tall = area < 70 ? 0.6 : [1, 1.1, 1.2, 0.7][type],
      inner = inset(outline, 0.35) ?? inset(outline, 0.18);
    if (inner)
      outline.forEach((a, i) => {
        const k = (i + 1) % outline.length,
          b = outline[k],
          c = inner[i],
          d = inner[k],
          out = [b[1] - a[1], a[0] - b[0], 0];
        rim.push(
          { points: [[...a, 0], [...b, 0], [...b, tall], [...a, tall]], out, color: look.wall },
          { points: [[...a, tall], [...b, tall], [...d, tall], [...c, tall]], out: [0, 0, 1], color: look.cap ?? C.coping },
          { points: [[...c, 0], [...d, 0], [...d, tall], [...c, tall]], out: out.map((v) => -v), color: look.wall, contact: CONTACT.rim },
        );
      });
  }
  if (!look.gear) return result;

  let hung = false; // whether there is washing already
  const seats = []; // the ground plans of what stands high on the roof
  if (!compact) result.extras = extras;
  const chance = hash(cx, cz),
    extra = hash(cz + 2, cx),
    amount = hash(cx + 5, cz);
  // Shaft heads reach 3.2 m in from the long walls of an apartment block.
  const margin = look.shafts ? 3.6 : 0.9;
  const low = [0, 1].map((k) => Math.min(...outline.map((q) => q[k]))),
    high = [0, 1].map((k) => Math.max(...outline.map((q) => q[k])));

  /** The free spot of 2a x 2b metres closest to a share (f, g) of the plan, or null. A `probe` leaves it free. */
  function place(a, b, f, g, probe = false) {
    const from = [low[0] + margin + a, low[1] + margin + b],
      room = [high[0] - margin - a - from[0], high[1] - margin - b - from[1]];
    if (room[0] < 0 || room[1] < 0) return null;
    const spots = [];
    for (let i = 0; i <= 6; i++)
      for (let j = 0; j <= 4; j++)
        spots.push([i / 6, j / 4, Math.abs(i / 6 - f) + Math.abs(j / 4 - g)]);
    spots.sort((m, n) => m[2] - n[2]);
    for (const [i, j] of spots) {
      const s = from[0] + i * room[0],
        t = from[1] + j * room[1],
        box = { s0: s - a, s1: s + a, t0: t - b, t1: t + b };
      if (taken.some((o) => overlaps(box, o, GAP)) || !within(outline, s, t)) continue;
      if (outline.some((q, n) => touches(q, outline[(n + 1) % outline.length], box, margin)))
        continue;
      if (!probe) taken.push(box);
      return { s, t };
    }
    return null;
  }
  /** Ventilators along the ridges of a hall, see HALL_SPAN of roof-finish.js, all of one kind. */
  function ridges(most) {
    // The grid starts at the longest wall, which the roof of the shader starts from as well.
    let wall = outline[0][1], longest = 0;
    outline.forEach(([s, t], i) => {
      const [u, v] = outline[(i + 1) % outline.length], l = Math.abs(u - s);
      if (Math.abs(v - t) < 0.05 * l && l > longest) [longest, wall] = [l, (t + v) / 2];
    });
    const way = within(outline, (low[0] + high[0]) / 2, wall + 2) ? 1 : -1,
      spots = [];
    for (let t = HALL_SPAN / 2; t < high[1] - low[1]; t += HALL_SPAN)
      for (let s = low[0] + 9; s < high[0] - 6; s += 18) spots.push([s, wall + way * t]);
    const step = Math.max(1, spots.length / most),
      round = chance < 0.5;
    for (let n = 0; n < spots.length; n += step) {
      const [s, t] = spots[Math.floor(n)],
        [a, b] = round ? [1.1, 1.1] : [3.2, 0.9],
        spot = { s0: s - a, s1: s + a, t0: t - b, t1: t + b };
      if (taken.some((o) => overlaps(spot, o, GAP)) || !within(outline, s, t)) continue;
      if (outline.some((q, i) => touches(q, outline[(i + 1) % outline.length], spot, margin))) continue;
      taken.push(spot);
      box(s - a, s + a, t - b, t + b, 0, round ? 1.5 : 1.1, C.metal, round ? C.duct : C.coping, round ? fanOn(a, b) : undefined);
    }
  }
  const face = (points, out, color, finish) =>
    gear.push({ points, out, color, contact: CONTACT.gear, finish });
  /** An upright rectangle that looks along t, to the side of `way`. */
  const front = (s0, s1, t, h0, h1, way, color, code) =>
    gear.push({ points: [[s0, t, h0], [s1, t, h0], [s1, t, h1], [s0, t, h1]], out: [0, way, 0], color, contact: CONTACT.gear, code });
  function box(s0, s1, t0, t1, h0, h1, wall, roof, finish) {
    front(s0, s1, t0, h0, h1, -1, wall);
    front(s0, s1, t1, h0, h1, 1, wall);
    for (const [s, way] of [[s0, -1], [s1, 1]])
      face([[s, t0, h0], [s, t1, h0], [s, t1, h1], [s, t0, h1]], [way, 0, 0], wall);
    face([[s0, t0, h1], [s1, t0, h1], [s1, t1, h1], [s0, t1, h1]], [0, 0, 1], roof, finish);
  }
  /** The u and v of a fan on a lid of 2a x 2b metres. */
  function fanOn(a, b) {
    const r = 0.78 * Math.min(a, b),
      [u, v] = [a / r, b / r];
    return { mark: FINISH.fan, uv: [[-u, -v], [u, -v], [u, v], [-u, v]] };
  }

  const f = chance < 0.5 ? 0 : 1,
    g = (chance * 2) % 1 < 0.5 ? 0 : 1;
  /** The head of the stairs near a corner: a slab roof, a steel door and a louvre. */
  function stairs() {
    const wide = area > 260 && place(3.1, 2.3, f, g, true),
      a = wide ? 2.9 : 1.75,
      b = wide ? 2.1 : 1.35,
      spot = place(a + 0.2, b + 0.2, f, g);
    if (!spot) return;
    const { s, t } = spot,
      tall = 2.4 + 0.4 * amount;
    box(s - a, s + a, t - b, t + b, 0, tall, look.plant, C.coping);
    if (compact) return;
    seats.push([s - a, s + a, t - b, t + b]);
    box(s - a - 0.2, s + a + 0.2, t - b - 0.2, t + b + 0.2, tall, tall + 0.2, C.coping, C.coping);
    // The door opens towards the larger part of the roof.
    const way = t > (low[1] + high[1]) / 2 ? -1 : 1,
      at = t + way * b;
    front(s - 1.3, s - 0.4, at + way * 0.06, 0.12, 2.1, way, C.door);
    front(s + 0.2, s + 1.4, at + way * 0.06, 1.1, 1.9, way, C.dark);
    for (const y of [1.3, 1.6]) front(s + 0.2, s + 1.4, at + way * 0.12, y, y + 0.1, way, C.metal);
  }
  /**
   * A room that somebody has built on the roof and lives in, with a wooden platform to sit on and the washing
   * on a line before it. Returns whether there is room for one.
   */
  function attic() {
    const own = hash(cx * 3, cz * 7),
      spot = place(3.2, 2.2, f, g);
    if (!spot) return false;
    const [a, b, tall] = [2.9, 1.9, 2.45],
      { s, t } = spot,
      way = t > (low[1] + high[1]) / 2 ? -1 : 1, // towards the larger part of the roof
      at = t + way * b,
      wall = attics.walls[Math.floor(own * 4)],
      roof = attics.roofs[Math.floor(part(own * 9) * 3)];
    seats.push([s - a, s + a, t - b, t + b]);
    box(s - a, s + a, t - b, t + b, 0, tall, wall, roof);
    box(s - a - 0.3, s + a + 0.3, t - b - 0.3, t + b + 0.3, tall, tall + 0.18, C.coping, roof);
    front(s - 2.3, s - 1.4, at + way * 0.06, 0.12, 2.05, way, C.door);
    for (const [from, to] of [[-0.8, 0.6], [1, 2.3]]) {
      front(s + from - 0.08, s + to + 0.08, at + way * 0.04, 0.82, 1.98, way, C.coping);
      front(s + from, s + to, at + way * 0.08, 0.9, 1.9, way, C.glass, LIT);
    }
    front(s - 0.7, s + 0.7, t - way * (b + 0.06), 1.1, 1.9, -way, C.glass, LIT);
    hung = washing(1 - f, 1 - g);
    const seat = place(1.1, 0.8, 0.5, 0.5);
    if (seat) box(seat.s - 1, seat.s + 1, seat.t - 0.7, seat.t + 0.7, 0, 0.42, C.dark, C.wood);
    return true;
  }
  /** Washing on a line between two poles, as long as there is room for. Returns whether there is any. */
  function washing(...to) {
    const own = hash(cz * 7, cx * 5);
    for (const pieces of [4, 3, 2]) {
      const half = pieces * 0.41 + 0.16,
        line = place(half, 0.3, ...to);
      if (!line) continue;
      const { s, t } = line;
      for (const end of [-half, half]) box(s + end - 0.04, s + end + 0.04, t - 0.04, t + 0.04, 0, 1.75, C.pole, C.pole);
      for (const side of [-1, 1]) {
        front(s - half, s + half, t + side * 0.01, 1.66, 1.7, side, C.pole);
        for (let i = 0; i < pieces; i++) {
          const from = s - half + 0.23 + i * 0.82;
          front(from, from + 0.68, t + side * 0.02, i % 2 ? 0.95 : 0.6, 1.66, side, linen[Math.floor(part(own * 31 + i * 0.37) * linen.length)]);
        }
      }
      return true;
    }
    return false;
  }
  /** Up to `count` equal boxes in a row, with a fan on top or not. */
  function row(count, a, b, tall, color, { fan = false, at = [1 - f, 0.5] } = {}) {
    const step = 2 * a + 0.5;
    for (let n = compact ? Math.min(2, count) : count; n > 0; n--) {
      const spot = place((n * step - 0.5) / 2, b, ...at);
      if (!spot) continue;
      for (let i = 0; i < n; i++) {
        const s = spot.s + (i - (n - 1) / 2) * step,
          { t } = spot;
        // A concrete pad, a little larger than the machine.
        if (!compact) {
          const c = a + 0.2,
            d = b + 0.2;
          face([[s - c, t - d, 0.06], [s + c, t - d, 0.06], [s + c, t + d, 0.06], [s - c, t + d, 0.06]], [0, 0, 1], C.pad);
        }
        box(s - a, s + a, t - b, t + b, 0, tall, color, color, fan ? fanOn(a, b) : undefined);
      }
      return;
    }
  }
  /** A round water tank. Like the ducts it is left out on phones. */
  function tank() {
    if (compact) return;
    const r = 1.05,
      tall = 1.9,
      spot = place(r, r, 1 - f, g);
    if (!spot) return;
    const color = tanks[Math.floor(amount * tanks.length)],
      ring = Array.from({ length: 8 }, (_, k) => {
        const angle = ((k + 0.5) * Math.PI) / 4;
        return [spot.s + r * Math.cos(angle), spot.t + r * Math.sin(angle)];
      });
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % 8];
      face([[...a, 0], [...b, 0], [...b, tall], [...a, tall]], [b[1] - a[1], a[0] - b[0], 0], color);
    });
    face(ring.map((q) => [...q, tall]), [0, 0, 1], color);
  }
  /** A ventilation duct, as long as the roof allows. */
  function duct() {
    if (compact) return;
    for (const a of [6, 4, 2.5]) {
      const spot = place(a, 0.4, 0.5, 1 - g);
      if (!spot) continue;
      const { s, t } = spot;
      box(s - a, s + a, t - 0.4, t + 0.4, 0, 0.8, C.duct, C.metal);
      return;
    }
  }
  /**
   * Tilted panels in rows across the building axis that is closest to north-south, so
   * they look south. The array shrinks until it fits. Returns whether there is one.
   */
  function solar(rows, cells, cell) {
    const RUN = 1.9,
      PITCH = 3,
      least = Math.ceil(2.2 / cell);
    const turned = Math.abs(uz) > Math.abs(ux), // rows run along t
      south = (turned ? uz : ux) < 0 ? -1 : 1;
    const point = (a, b, y) => (turned ? [b, a, y] : [a, b, y]);
    while (cells >= least) {
      const a = (cells * cell) / 2,
        b = ((rows - 1) * PITCH + RUN) / 2,
        spot = turned ? place(b, a, 1 - f, 0.5) : place(a, b, 1 - f, 0.5);
      if (!spot) {
        if (rows > 1 && (rows * PITCH > cells * cell || cells <= least)) rows--;
        else cells--;
        continue;
      }
      const [mid, across] = turned ? [spot.t, spot.s] : [spot.s, spot.t];
      for (let i = 0; i < rows; i++) {
        const centre = across + (i - (rows - 1) / 2) * PITCH,
          foot = centre + (south * RUN) / 2,
          back = centre - (south * RUN) / 2,
          [y0, y1] = [0.3, 0.95];
        const [from, to] = [mid - a + 0.05, mid + a - 0.05];
        // One face for the whole row. The shader divides it into its panels.
        face(
          [point(from, foot, y0), point(to, foot, y0), point(to, back, y1), point(from, back, y1)],
          [0, 0, 1],
          C.panel,
          { mark: FINISH.solar, uv: [[0, 0], [cells, 0], [cells, 1], [0, 1]] },
        );
        face(
          [point(from, back, 0), point(to, back, 0), point(to, back, y1), point(from, back, y1)],
          point(0, -south, 0),
          C.rack,
        );
        for (const [end, way] of [[from, -1], [to, 1]])
          face(
            [point(end, foot, y0), point(end, back, 0), point(end, back, y1)],
            point(way, 0, 0),
            C.rack,
          );
      }
      return true;
    }
    return false;
  }
  /** A long box of shrubs, or a small garden with a kerb where `deep` allows it. */
  function planting(half, deep) {
    if (compact) return;
    const spot = place(half, deep, f, 1 - g);
    if (!spot) return;
    const { s, t } = spot;
    box(s - half, s + half, t - deep, t + deep, 0, 0.5, deep > 1 ? C.coping : C.planter, C.soil);
    const rows = deep > 1 ? 2 : 1,
      count = Math.max(3, Math.round(half * (rows > 1 ? 1.2 : 1.6)));
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < count; i++) {
        const x = s + ((i + 0.5) / count - 0.5) * 2 * (half - 0.15),
          y = t + (rows > 1 ? (j - 0.5) * deep : 0),
          own = hash(x + cx, y + cz);
        shrubs.push([x, y, 0.42, (rows > 1 ? 0.62 : 0.46) * (0.85 + 0.35 * own), part(own * 7) < 0.35 ? C.leaf : C.shrub]);
      }
  }
  /** Vegetables of those who live below, in white boxes and brown tubs, in one or two rows. */
  function boxes(most) {
    if (compact) return;
    for (const count of [most, most - 2]) {
      const half = count * 0.42;
      const spot = count > 1 && place(half, 0.75, 1 - f, 1 - g);
      if (!spot) continue;
      for (let i = 0; i < count; i++)
        for (const row of [-0.4, 0.4]) {
          const s = spot.s + (i - (count - 1) / 2) * 0.84,
            t = spot.t + row,
            own = hash(s + cx * 3, t + cz * 5);
          if (own < 0.14) continue;
          box(s - 0.34, s + 0.34, t - 0.24, t + 0.24, 0, 0.32, own < 0.6 ? C.foam : C.tub, C.soil);
          shrubs.push([s, t, 0.28, 0.24 + 0.14 * part(own * 9), part(own * 5) < 0.5 ? C.leaf : C.sprout]);
        }
      return;
    }
  }
  const fits = ({ s0, s1, t0, t1 }) => [[s0, t0], [s1, t0], [s1, t1], [s0, t1]].every((q) => within(outline, ...q));
  /** Door and louvre of the lift room that addBuilding() puts on tall roofs. */
  function liftRoom() {
    if (compact || !plan.room) return;
    const { s1, t0, t1 } = taken[0];
    if (s1 < 1.6 || !fits(taken[0])) return;
    seats.push([-s1, s1, t0, t1]);
    front(-0.5, 0.45, t1 + 0.06, 0.1, 2.1, 1, C.door);
    front(s1 * 0.5, s1 * 0.5 + 0.9, t1 + 0.06, 1.5, 2.1, 1, C.dark);
    front(-s1 * 0.6, -s1 * 0.6 + 0.9, t0 - 0.06, 1.5, 2.1, -1, C.dark);
  }
  /** See planRoof(). Asked for once, after all else has found its place. */
  function extras() {
    const shade = [],
      fine = [];
    if (plan.room && seats.length) {
      // The lid of the lift room and the slats of its louvres.
      const { s1, t0, t1 } = taken[0],
        top = liftRise(h, look.shape[2]) / vertical;
      into(shade, () => { // the first to be drawn, as it shows from the furthest
        box(-s1 - 0.22, s1 + 0.22, t0 - 0.22, t1 + 0.22, top, top + 0.28, C.coping, C.coping);
        for (const [s, t, way] of [[s1 * 0.5, t1 + 0.12, 1], [-s1 * 0.6, t0 - 0.12, -1]])
          for (const y of [1.62, 1.86]) front(s - 0.08, s + 0.98, t, y, y + 0.09, way, C.metal);
      });
    }
    if (type === HOME && h >= 24) into(fine, () => {
      cores.forEach(core);
      vents();
    });
    if (look.roof) {
      const inner = look.rim ? inset(outline, 0.35) : look.edge ? inset(outline, look.edge) : null,
        outer = inner && inset(inner, SHADE.wide);
      if (outer) ring(shade, inner, outer);
      // The shade of a further stair house comes and goes with it.
      const places = [...seats.map((o) => [shade, ...o]), ...cores.map((o) => [fine, o.s0, o.s1, o.t0, o.t1])];
      for (const [list, s0, s1, t0, t1] of outer ? places : []) {
        // As wide to each side as there is room before the shade of the parapet.
        const [front, right, back, left] = [
          (w) => [[s0, t0 - w], [s1, t0 - w]], (w) => [[s1 + w, t0], [s1 + w, t1]],
          (w) => [[s0, t1 + w], [s1, t1 + w]], (w) => [[s0 - w, t0], [s0 - w, t1]],
        ].map((side) => [1, 0.6, 0.3].map((k) => k * SHADE.wide).find((w) => side(w).every((q) => within(outer, ...q))) ?? 0);
        ring(list, [[s0, t0], [s1, t0], [s1, t1], [s0, t1]],
          [[s0 - left, t0 - front], [s1 + right, t0 - front], [s1 + right, t1 + back], [s0 - left, t1 + back]],
          [front, right, back, left]);
      }
    }
    return { shade, fine };
  }
  /** Collect the faces that `build` makes in `list` instead of `gear`. */
  function into(list, build) {
    const from = gear.length;
    build();
    list.push(...gear.splice(from));
  }
  /** A band of the roof between two outlines, dark at the first and as the roof at the second. `wide` are its widths. */
  function ring(list, dark, light, wide) {
    const tones = [SHADE.least, SHADE.least, 1, 1].map((k) => look.roof.clone().multiplyScalar(k)),
      { grid } = look;
    dark.forEach((a, i) => {
      if (wide?.[i] === 0) return;
      const k = (i + 1) % dark.length,
        points = [a, dark[k], light[k], light[i]].map((q) => [...q, SHADE.lift]);
      const finish = grid && {
        mark: grid.span[3],
        uv: points.map(([s, t]) => grid.at({ x: cx + (s * ux - t * uz) / unit, y: cz + (s * uz + t * ux) / unit })),
      };
      list.push({ points, out: [0, 0, 1], tones, finish });
    });
  }
  /** The places of further stair houses of a long block, one to each side of its lift room. */
  function findCores() {
    const long = high[0] - low[0];
    if (compact || type !== HOME || h < 24 || look.shafts || long < 2.2 * CORES) return [];
    return [-1, 1].flatMap((way) => {
      const s = (low[0] + high[0]) / 2 + (way * long) / 3,
        spot = { s0: s - 2.3, s1: s + 2.3, t0: -1.8, t1: 1.8 };
      if (taken.some((o) => overlaps(spot, o, GAP)) || !fits(spot)) return [];
      if (outline.some((q, n) => touches(q, outline[(n + 1) % outline.length], spot, 0.9))) return [];
      taken.push(spot); // before any machine
      return [spot];
    });
  }
  function core({ s0, s1, t0, t1 }) {
    const tall = 2.7,
      s = (s0 + s1) / 2;
    box(s0, s1, t0, t1, 0, tall, look.plant, C.coping);
    box(s0 - 0.2, s1 + 0.2, t0 - 0.2, t1 + 0.2, tall, tall + 0.24, C.coping, C.coping);
    front(s - 0.45, s + 0.45, t1 + 0.06, 0.1, 2.05, 1, C.door);
  }
  /** The heads of the kitchen and bathroom shafts, by turns along both long walls. */
  function vents() {
    const long = high[0] - low[0],
      count = Math.min(6, Math.floor(long / 7));
    for (let i = 0; i < count; i++) {
      const s = low[0] + ((i + 0.5) / count) * long,
        t = i % 2 ? low[1] + margin + 0.9 : high[1] - margin - 0.9,
        spot = { s0: s - 0.45, s1: s + 0.45, t0: t - 0.3, t1: t + 0.3 };
      if (taken.some((o) => overlaps(spot, o, 0.3)) || !fits(spot)) continue;
      if (outline.some((q, n) => touches(q, outline[(n + 1) % outline.length], spot, 0.5))) continue;
      taken.push(spot);
      box(spot.s0, spot.s1, spot.t0, spot.t1, 0, 0.85, C.duct, C.dark);
    }
  }
  /** Long, low skylights along a shed. */
  function skylights(count) {
    const half = Math.min(12, (high[0] - low[0]) * 0.28);
    for (let i = 0; i < count; i++) {
      const g = count === 1 ? 0.5 : i / (count - 1);
      for (const a of [half, half / 2]) {
        const spot = place(a, 0.9, 0.5, g);
        if (!spot) continue;
        box(spot.s - a, spot.s + a, spot.t - 0.9, spot.t + 0.9, 0, 0.7, C.metal, C.light);
        break;
      }
    }
  }

  /** Groups of large machines all over a roof of more than PLANT_AREA square metres. */
  function plants(most) {
    for (let n = 0; n < Math.min(compact ? 1 : most, Math.floor(area / PLANT_AREA)); n++)
      row(4, 1.5, 1.1, 1.7, C.unit, { fan: true, at: [part(chance * 5 + n * 0.62), part(extra * 7 + n * 0.38)] });
  }

  liftRoom();
  const cores = findCores();
  if (hongKong && (type === OFFICE || type === 0) && area < PLANT_AREA) {
    dressRoof({ area, h, lid: plan.room ? liftRise(h, look.shape[2]) / vertical : undefined, chance, seats, compact, place, box, front, face, stairs, row, washing, planting });
  } else if (type === HOME) {
    // The blocks of an estate share what they have, as they share their style.
    if (!look.shafts && h < 24 && area >= 70) stairs();
    if (((style >> 6) & 3) === 0) solar(1, 6, 1.6);
    else row(2 + ((style >> 8) & 1), 0.7, 0.7, 1.1, C.unit, { fan: true });
  } else if (type === OFFICE) {
    if (h < 24 && area >= 70) stairs();
    plants(4);
    row(2 + Math.floor(amount * 3), 1.1, 1.1, 1.5, C.unit, { fan: true });
    if (area > 400 && extra < 0.45) solar(2, 5, 1.6);
    else if (extra > 0.88) planting(3.2, 1.3);
    else duct();
    // Those who work there have a green corner to go to, on every other roof.
    if (extra <= 0.88 && amount < 0.55) planting(area > 260 ? 3 : 2, 0.45);
  } else if (type === SHED) {
    const wide = area >= 250;
    if (wide && !(extra < 0.4 && solar(compact ? 2 : 4, 8, 3.2))) skylights(area > 900 ? 3 : 2);
    row(wide ? 3 : 2, 0.9, 0.9, 1.2, C.unit, { fan: true, at: [f, 1 - g] });
    if (wide) duct();
    if (area > 1500 && h < 60) ridges(compact ? 4 : Math.min(28, Math.floor(area / 420)));
  } else if (area >= 70 && (chance > 0.12 || area > 600)) {
    // Some houses stay bare behind their parapet, but no large shop or public building.
    // Such a room stands on a low old building, on one in three of them.
    if (h >= 6 && !(!compact && h < 20 && area < 420 && hash(cz * 5, cx * 3) < 0.34 && attic())) stairs();
    if (area > PLANT_AREA) {
      skylights(area > 2 * PLANT_AREA ? 2 : 1);
      plants(4);
      duct();
    }
    if (extra < 0.3) solar(area > 400 ? 3 : 1, area > 400 ? 7 : 3, 1.6);
    if (extra > 0.12) row(1 + Math.floor(amount * (area > 300 ? 4 : 2.6)), area > 500 ? 1 : 0.8, area > 500 ? 1 : 0.8, 1.2, C.unit, { fan: true });
    if (extra >= 0.42 && extra < 0.7) planting(area > 260 ? 3 : 1.7, area > 260 && amount < 0.4 ? 1.3 : 0.4);
    else if (extra >= 0.7) tank();
    if (!compact && !building.shop && h < 20 && area < 420 && !hung && hash(cx * 7, cz * 3) < 0.45) washing(0.5, 1 - g);
  }
  // On low old houses somebody grows vegetables, on the smallest and plainest roofs as well.
  if (![HOME, OFFICE, SHED].includes(type) && h < 20 && area < 420 && !shrubs.length && hash(cz * 3, cx * 11) < 0.5) boxes(area > 130 ? 5 : area > 70 ? 4 : 3);
  return result;
}

// ------------------------------------------------------------------ Building

const NONE = [0, 0];
const costOf = (faces) => faces.reduce((sum, { points }) => sum + points.length, 0);

// Tens of thousands of corners while a chunk opens, so there is no object for each of them.
const spots = [[], [], []];
function draw(batch, { cx, cz, ux, uz }, faces, top, { unit, vertical }) {
  const [px, py, pz] = spots;
  for (const { points, out, color, tones, contact = 1, finish, code = SOLID } of faces) {
    const span = finish ? [0, 0, 0, finish.mark] : undefined,
      foot = contact < 1 ? color.clone().multiplyScalar(contact) : color,
      count = points.length;
    for (let i = 0; i < count; i++) {
      const [s, t, y] = points[i];
      px[i] = cx + (s * ux - t * uz) / unit;
      py[i] = top + y * vertical;
      pz[i] = cz + (s * uz + t * ux) / unit;
    }
    const [ax, ay, az] = [px[1] - px[0], py[1] - py[0], pz[1] - pz[0]],
      [bx, by, bz] = [px[2] - px[0], py[2] - py[0], pz[2] - pz[0]];
    let nx = ay * bz - az * by,
      ny = az * bx - ax * bz,
      nz = ax * by - ay * bx;
    const facing = nx * (out[0] * ux - out[1] * uz) + ny * out[2] + nz * (out[0] * uz + out[1] * ux),
      size = (Math.hypot(nx, ny, nz) || 1) * (facing < 0 ? -1 : 1);
    nx /= size;
    ny /= size;
    nz /= size;
    let first = 0;
    for (let n = 0; n < count; n++) {
      const i = facing < 0 ? count - 1 - n : n,
        [u, v] = finish?.uv[i] ?? NONE,
        tone = tones?.[i] ?? (points[i][2] < 0.01 ? foot : color),
        index = batch.push(px[i], py[i], pz[i], nx, ny, nz, tone, u, v, code, span);
      if (!n) first = index;
    }
    for (let i = 2; i < count; i++) batch.index.push(first, first + i - 1, first + i);
  }
}

/**
 * Dress the roofs of a chunk, the largest first and never beyond ROOF_CAP. `describe`
 * gives the `look` of planRoof() and the `top` of a building in units, or null to leave
 * it as it is. The shrubs of roof gardens join the list `shrubs`, for thicket() of
 * mini-bush.js. Returns the number of vertices added.
 */
export function addRoofDetails(batch, buildings, describe, { unit, vertical, compact, shrubs = [] }) {
  const cap = ROOF_CAP[compact ? "compact" : "desktop"],
    size = ({ p }) => Math.abs(areaOf(p));
  let used = 0;
  const roofsOf = (list) =>
    list.map((building) => ({ building, area: size(building) })).sort((a, b) => b.area - a.area);
  /** Add one kind of part to every one of `roofs` that still fits below `limit`. */
  function pass(roofs, part, limit) {
    for (const roof of roofs) {
      if (limit - used < 20) return;
      if (roof.look === undefined) roof.look = describe(roof.building);
      if (!roof.look) continue;
      roof.plan ??= planRoof(roof.building, roof.look, { unit, vertical, compact });
      if ((part === "shade" || part === "fine") && !roof.plan[part]) Object.assign(roof.plan, roof.plan.extras());
      const faces = roof.plan[part],
        cost = costOf(faces);
      if (!cost || used + cost > limit) continue;
      draw(batch, roof.plan, faces, roof.look.top, { unit, vertical });
      roof.plan[part] = []; // drawn
      used += cost;
      if (part !== "gear") continue;
      const { cx, cz, ux, uz } = roof.plan;
      for (const [s, t, y, r, color] of roof.plan.shrubs) {
        const own = hash(cx + s, cz + t);
        shrubs.push([cx + (s * ux - t * uz) / unit, roof.look.top + y * vertical, cz + (s * uz + t * ux) / unit, r / unit, color, own * 2 * Math.PI, 0.85 + 0.3 * own]);
      }
    }
  }
  const roofs = roofsOf(buildings);
  pass(roofs, "pitch", used + (cap - used) * RIM_SHARE);
  pass(roofs, "rim", used + (cap - used) * RIM_SHARE);
  pass(roofs, "gear", cap);
  pass(roofs, "rim", cap); // what the machines left over
  if (!compact) {
    pass(roofs, "shade", cap);
    pass(roofs, "fine", cap);
  }
  return used;
}
