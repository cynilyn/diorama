import * as T from "three";
import { planted } from "#town/places.js";
import { sites } from "./town-sites.js";
import { hasLamps, LAMP_STEP as STEP, LANTERN_OUT } from "./lamp-rhythm.js";
import { isStreet } from "./road-flow.js";
import { european } from "./theme.js";

// LED street lamps along the main roads of the regional close-up. They join the mesh
// of a chunk and glow through the codes of its shader, so they add no light, draw
// call or texture and nothing per frame. The map has no lamps; the rhythm is invented. A European
// town has lanterns on iron posts instead.

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES;
const LIT = -3; // code of the `facade` attribute, see buildingMaterial() in region.js

/** Vertices of one lamp, and the most lamps of a chunk. */
export const LAMP_COST = european ? { desktop: 100, compact: 40 } : { desktop: 88, compact: 48 };
export const LAMP_LIMIT = { desktop: 110, compact: 36 };
const KINDS = new Set(["tertiary", "secondary", "primary", "trunk", ...(european ? ["minor"] : [])]);
const VERGES = european ? [LANTERN_OUT] : [0.8, 1.2], // metres from the carriageway to the post, in line with the trees
  SHIFTS = [0, 4, -4, 8, -8]; // metres along the road, to step aside
const MOUTH = 5.5; // metres from another street to the first lantern of a lane, and from a wider one to that of any street, behind those who walk across its mouth
// Units; the crowns of the next chunk reach 0.05 over the border. A European town has few trees along its streets, and
// there a whole pavement beside a border would stay dark.
const BORDER = european ? 0.012 : 0.055;
// Units that a road may run beyond a chunk whose ground its lanterns stand on.
const BESIDE = european ? 0.045 : 0;
const ROOM = european ? 1.5 : 2.5; // metres around a post without a model or a tram that passes
const LIVED = 32, // metres from a lantern of a European town to a house, as nobody lit a road between fields
  VISITED = 10; // and to a square or another landmark
const FOREIGN = 30; // metres around a stop or signal node that another chunk places

// Subway entrances only take the ground they stand on, and a lot has its own outline.
const grounds = [
  ...planted,
  ...sites.filter((site) => !site.preserve && !site.lot).map(({ box }) => box),
];
const lots = sites.filter((site) => site.lot).map(({ lot }) => lot);
const inLot = (lot, x, z) => {
  const sides = lot.map(([ax, az], i) => {
    const [bx, bz] = lot[(i + 1) % lot.length];
    return (bx - ax) * (z - az) - (bz - az) * (x - ax);
  });
  return sides.every((d) => d >= 0) || sides.every((d) => d <= 0);
};
/** Whether a landmark, a shop or a station entrance has the ground at a point. */
export const reserved = (x, z) =>
  grounds.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1) ||
  lots.some((lot) => inLot(lot, x, z));

const color = (hex) => new T.Color(hex);
const METAL = color("#69757a"),
  HOOD = color("#3f4c52"),
  IRON = color("#2b3134"),
  GLOW = color("#fff0cf");

/** Metres from..to of a segment that lie in a rectangle, or null. */
function clip({ a, l, ux, uz }, x0, x1, z0, z1) {
  let from = 0,
    to = l;
  for (const [p, u, low, high] of [[a[0], ux, x0, x1], [a[1], uz, z0, z1]]) {
    if (Math.abs(u) < 1e-9) {
      if (p < low || p > high) return null;
      continue;
    }
    const s = (low - p) / u,
      t = (high - p) / u;
    from = Math.max(from, Math.min(s, t));
    to = Math.min(to, Math.max(s, t));
  }
  return from < to ? [from * METRES, to * METRES] : null;
}
function distance(x, z, [ax, az], [bx, bz]) {
  const dx = bx - ax,
    dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz) * METRES;
}

/**
 * Where the lamps of a chunk stand, always the same. `fx, fz` points at the road.
 * `index` is that of regional-streets.js and `size` the chunk's in units. `fixtures`
 * holds the placed `stops` and `lights` of the chunk, and every node of the map as
 * `nodes` { stops, crossings, signals }. `drives(x, z, metres)` tells where cars cross the pavement.
 */
export function placeLamps(index, chunk, [wide, deep], { stops, lights, nodes, drives = () => false }, compact = false) {
  const device = compact ? "compact" : "desktop",
    base = STEP[device],
    most = LAMP_LIMIT[device];
  const x0 = chunk.x + BORDER,
    x1 = chunk.x + wide - BORDER,
    z0 = chunk.z + BORDER,
    z1 = chunk.z + deep - BORDER;
  const roads = chunk.roads ?? [];
  const pieces = [];
  let total = 0;
  for (const road of roads) {
    // A ramp is 7 m wide, whatever its kind.
    if (road.bridge || !hasLamps(road) || road.flow?.bus || !KINDS.has(road.kind)) continue;
    const line = index.segments(road);
    for (const seg of line) {
      const span = clip(seg, x0 - BESIDE, x1 + BESIDE, z0 - BESIDE, z1 + BESIDE);
      if (!span) continue;
      total += span[1] - span[0];
      pieces.push({ seg, line, span });
    }
  }
  if (!pieces.length) return [];
  // The wider road comes first where two compete. A dense chunk gets longer gaps
  // everywhere, not a part without lamps.
  pieces.sort((p, q) => q.seg.w - p.seg.w);
  const step = Math.max(base, total / most),
    apart = base * 0.55;

  const near = ([x, z], margin) =>
    x > chunk.x - margin && x < chunk.x + wide + margin &&
    z > chunk.z - margin && z < chunk.z + deep + margin;
  const crossings = nodes.crossings.filter((node) => near(node, 0.2));
  const foreign = [...nodes.stops, ...nodes.signals].filter((node) => near(node, 0.2) && !near(node, 0));
  const ways = roads.filter(({ kind }) => kind === "path" || kind === "runway");
  const lamps = [];
  const metres = (x, z, u, v) => Math.hypot(u - x, v - z) * METRES;

  /** Whether a road, rail or bridge leaves no room for a post at x, z. */
  function onRoad(seg, x, z) {
    return index.near(x, z, index.across).some(({ seg: o, foot }) => {
      const d = foot.d * METRES;
      if (o.deck) return d < o.w / 2 + 3;
      if (o.kind === "rail") return d < Math.max(4.5, o.w / 2) + 2;
      const across = isStreet(o) && Math.abs(seg.ux * o.ux + seg.uz * o.uz) < 0.8;
      return d < o.w / 2 + (across ? (european && (o.kind !== "minor" || seg.kind === "minor") ? MOUTH : 3) : VERGES[0] - 0.1);
    });
  }
  function onPath(x, z) {
    return ways.some(({ p, w, kind, box }) => {
      if (box && (x < box[0] || x > box[1] || z < box[2] || z > box[3])) return false;
      const room = kind === "path" ? 1.5 : w / 2 + 2;
      for (let i = 1; i < p.length; i++) if (distance(x, z, p[i - 1], p[i]) < room) return true;
      return false;
    });
  }
  function inTheWay({ seg, x, z, fx, fz, head }) {
    if (lamps.some((o) => metres(x, z, o.x, o.z) < apart)) return true;
    for (const [u, v] of crossings) {
      const dx = (u - x) * METRES,
        dz = (v - z) * METRES;
      if (
        Math.hypot(dx, dz) < 5 ||
        (Math.abs(dx * seg.ux + dz * seg.uz) < 5 && Math.abs(dz * seg.ux - dx * seg.uz) < seg.w + 5)
      )
        return true;
    }
    if (foreign.some(([u, v]) => metres(x, z, u, v) < FOREIGN)) return true;
    if (lights.some((o) => metres(x, z, o.x, o.z) < 4)) return true;
    for (const o of stops) {
      const dx = (x - o.x) * METRES,
        dz = (z - o.z) * METRES;
      if (
        Math.abs(dx * o.ex + dz * o.ez) < o.size.along + 2.5 &&
        Math.abs(dx * o.fx + dz * o.fz) < o.size.across + 1
      )
        return true;
    }
    if (european && !index.settled(x, z, LIVED) && !index.occupied(x, z, VISITED)) return true;
    if (reserved(x, z) || reserved(...head) || onRoad(seg, x, z)) return true;
    // Room for the base, and none of the wall behind it.
    const reach = 1 / METRES;
    return (
      index.occupied(x, z, ROOM) || drives(x, z, 0.5) ||
      index.built(x, z) ||
      index.built(...head) ||
      [[-fx, -fz], [fz, -fx], [-fz, fx]].some(([u, v]) => index.built(x + u * reach, z + v * reach)) ||
      onPath(x, z)
    );
  }
  /** A lamp `at` metres along a road, on the side of `turn` unless that is a median. */
  const beyond = (x, z, margin) => x < x0 - margin || x > x1 + margin || z < z0 - margin || z > z1 + margin;
  function lampAt(line, at, turn, verge, margin = 0) {
    const seg = line.find((o) => at < o.from + o.l * METRES);
    if (!seg || at < 0) return null;
    const t = (at - seg.from) / METRES,
      cx = seg.a[0] + seg.ux * t,
      cz = seg.a[1] + seg.uz * t;
    const side = index.twin(seg, cx, cz)?.travel ?? turn,
      out = (side * (seg.w / 2 + verge)) / METRES;
    const x = cx - seg.uz * out,
      z = cz + seg.ux * out;
    if (beyond(x, z, margin)) return null;
    const fx = side * seg.uz,
      fz = -side * seg.ux;
    const reach = european ? 0 : seg.w >= 12 ? 2.4 : 2;
    return {
      seg, x, z, fx, fz, reach,
      tall: european ? 4 : seg.w >= 12 ? 9.5 : 8,
      head: [x + (fx * reach) / METRES, z + (fz * reach) / METRES],
    };
  }

  for (const { seg, line, span } of pieces) {
    const last = line.at(-1),
      length = last.from + last.l * METRES;
    if (length < 12) continue;
    // Counted from the start of the road, so that the rhythm survives its bends.
    const first = Math.min(step, length) / 2,
      from = seg.from + span[0],
      to = seg.from + span[1];
    for (let k = Math.max(0, Math.ceil((from - first) / step)); first + k * step < to; k++) {
      if (lamps.length >= most) return lamps;
      // A road beside a chunk is looked at from both, and each lantern belongs to the one that it would stand in unmoved.
      if (european && !lampAt(line, first + k * step, k % 2 ? -1 : 1, VERGES[0], BORDER)) continue;
      place: for (const shift of SHIFTS)
        for (const verge of VERGES) {
          const lamp = lampAt(line, first + k * step + shift, k % 2 ? -1 : 1, verge);
          if (!lamp || inTheWay(lamp)) continue;
          lamps.push(lamp);
          break place;
        }
    }
  }
  return lamps;
}

/**
 * Draw a lamp with the `block`, `sheet` and `plate` of regional-streets.js: base, post,
 * short arm and a flat head that glows below and at its tip. Phones get no base, and
 * the arm and the head in one piece. Every part starts inside the one that carries it.
 * The rim of the head is a softly lit diffuser, so that a lamp seen from above is on.
 */
export function drawLamp({ block, sheet, plate }, ground, { x, z, fx, fz, tall, reach }, compact = false) {
  if (european) return drawLantern(block, ground, { x, z, fx, fz, tall }, compact);
  const floor = ground(x, z);
  const up = (metres) => floor + metres * VERTICAL;
  const at = (q) => [x + (fx * q) / METRES, z + (fz * q) / METRES];
  const half = 0.45, // of the head
    foot = floor - 0.015,
    DIM = -4; // a facade code like LIT, about half as bright and dark by day
  if (!compact) block(x, z, fx, fz, 0.2, 0.2, foot, up(0.45), HOOD);
  block(x, z, fx, fz, 0.09, 0.09, foot, up(tall), METAL);
  if (compact)
    block(...at((reach + half) / 2), fx, fz, (reach + half) / 2, 0.16, up(tall - 0.24), up(tall - 0.06), HOOD);
  else {
    block(...at((reach - half) / 2 + 0.05), fx, fz, (reach - half) / 2 + 0.05, 0.06, up(tall - 0.18), up(tall - 0.08), METAL);
    block(...at(reach), fx, fz, half, 0.17, up(tall - 0.24), up(tall - 0.04), GLOW, HOOD, DIM);
  }
  const [hx, hz] = at(reach);
  plate(hx, up(tall - 0.24), hz, fx, fz, half, compact ? 0.16 : 0.17, GLOW, -1, LIT);
  // The tip shines toward the road. Phones have no rim and get a taller one.
  sheet(...at(reach + half + 0.04), fx, fz, 0.16, up(tall - (compact ? 0.32 : 0.24)), up(tall - 0.06), GLOW, LIT);
}

/** A lantern on an iron post: a foot, the post, panes that glow to all sides, and a roof with a knob. */
function drawLantern(block, ground, { x, z, fx, fz, tall }, compact) {
  const floor = ground(x, z),
    up = (metres) => floor + metres * VERTICAL,
    part = (half, from, to, wall, roof = wall, kind) => block(x, z, fx, fz, half, half, from ? up(from) : floor - 0.015, up(to), wall, roof, kind);
  if (!compact) part(0.17, 0, 0.55, IRON);
  part(0.06, 0, tall - 0.6, IRON);
  part(0.19, tall - 0.62, tall - 0.12, GLOW, IRON, LIT);
  if (compact) return;
  part(0.27, tall - 0.14, tall - 0.03, IRON);
  part(0.12, tall - 0.04, tall + 0.14, IRON);
}

/** Whether a point lies within `margin` units of a post, its arm or its head. */
export const lampCovers = ({ x, z, head }, px, pz, margin = 0) =>
  distance(px, pz, [x, z], head) < 0.5 + margin * METRES;
