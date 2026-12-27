import { hongKong } from "./city-style.js";
import { COSTS, drawOldVehicle } from "./european-vehicles.js";
import { european } from "./theme.js";
import * as T from "three";
import { noise } from "./region-facades.js";
import { planted, shopEntrances } from "#town/places.js";
import { alike, isMajor, isStreet, lanesEachWay, lanesOfOneWay } from "./road-flow.js";

// Cars, vans and small buses in the lanes of the regional close-up, some of them waiting
// at a red light. The map has no traffic: where they are is invented, but always the
// same. They stand still, so they cost nothing per frame: those of the main streets drive, see
// traffic.js. Vans and buses join the mesh of a chunk, and car-fleet.js draws the cars.

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES,
  SOLID = -1, // codes of the `facade` attribute, see buildingMaterial() in region.js
  LIT = -3,
  TAU = 2 * Math.PI;

/** Most triangles and vertices of a chunk. */
export const TRAFFIC_BUDGET = {
  desktop: { triangles: 8900, vertices: 17000 },
  compact: { triangles: 3700, vertices: 7000 },
};
/** The same for motorways and bridges, which take nothing from the streets of the town. */
export const FAST_BUDGET = {
  desktop: { triangles: 4600, vertices: 8800 },
  compact: { triangles: 1500, vertices: 2900 },
};
const QUEUES = 0.4; // part of the budget that waits at red lights, at most
const KINDS = new Set(["tertiary", "secondary", "primary", "trunk"]);
const STATION = 24, // metres along a road between two places to try
  SPACING = [150, 80, 45, 27], // metres between those under way, loosened while there is room
  FAST_SPACING = [120, 70, 42, 30], // the same on motorways and bridges
  LEVEL = 3.5, // metres from which a road runs above or below another one
  GAP = [1, 0.3], // metres kept free before and beside every vehicle
  BORDER = 0.02, // units; each vehicle belongs to one chunk as a whole
  ZEBRA = 6.4; // metres from the middle of a crossing to behind its stop line

// Half sizes in metres and what they cost. A little larger than life, as is the paint. Cars
// count as well, so that the budget keeps the streets as busy as they are.
export const VEHICLES = {
  car: { half: 2.45, wide: 1, triangles: 20, vertices: 40 },
  van: { half: 2.9, wide: 1.08, triangles: 76, vertices: 136 },
  bus: { half: 4.8, wide: 1.2, triangles: hongKong ? 196 : 160, vertices: hongKong ? 364 : 292 },
  minibus: { half: 3.5, wide: 1.08, triangles: hongKong ? 138 : 134, vertices: hongKong ? 252 : 244 }, // of the narrow streets
};
if (european) for (const type in COSTS) Object.assign(VEHICLES[type], COSTS[type]);
if (european) for (const budget of [...Object.values(TRAFFIC_BUDGET), ...Object.values(FAST_BUDGET)]) for (const what in budget) budget[what] *= 2.4; // for as many of them

const color = (hex) => new T.Color(hex);
const CREAM = color("#efe6cd"),
  GLASS = color("#2f4658"),
  PILLAR = color("#1c262d"), // between two panes, and the board above the driver
  UNDER = color("#22292d"), // the shade below the body, and the tyres
  HUB = color("#a9b2b8"),
  ROOF = color("#f3f1e9"),
  UNIT = color("#dcdeda"), // the machines on the roof of a bus
  FAN = color("#5d7a86"),
  LINE = color("#e4e8e4"),
  AMBER = color("#f2b23e"),
  LAMP = color("#f2ead0"),
  BRAKE = color("#b3231c");
export const PAINTS = european ? {
  car: ["#f1efe6", "#b9bfc0", "#e6dcc2", "#343b40", "#2f5a8c", "#a5352c", "#3f6b5a"].map(color), // taxis are the colour of cream
  van: ["#3f6b5a", "#8c3a2e", "#3d6187"].map(color),
  bus: ["#a5352c", "#2f5d4a", "#a5352c"].map(color),
  minibus: ["#a5352c", "#2f5d4a"].map(color),
} : {
  car: ["#f5f4ee", "#c5cbcc", "#f5f4ee", "#343b40", "#3f6c9e", "#b8443a", "#e3a02f"].map(color),
  van: ["#f7f6f0", "#f7f6f0", "#4f7fb0"].map(color),
  bus: (hongKong ? ["#d82631", "#edb449", "#b91e2f"] : ["#3f9a58", "#2f6fb5", "#3f9a58"]).map(color),
  minibus: (hongKong ? ["#1f8a55", "#1f8a55", "#c9362e"] : ["#e2a63a", "#5fa36a"]).map(color), // there of the roof alone
};

/** Whether traffic from `ax, az`, seen from the junction, has a green light. */
export const greenLight = ({ ax, az }) => Math.abs(ax) > Math.abs(az);

const drivable = (road) => KINDS.has(road.kind) && isMajor(road) && !road.bridge;
/** Motorways, and streets where they lead over something. Not on the way into a tunnel. */
export const fast = (road) =>
  isMajor(road) && !road.sunk && (road.kind === "motorway" || (road.bridge && KINDS.has(road.kind)));

/** Middles of the lanes that lead `dir` along a segment, in metres to its right. */
export function lanesOf(index, seg, x, z, dir) {
  const { a, b, w } = seg,
    twin = index.twin(seg, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  // The lanes are those that road-paint.js marks, which also asks at
  // the middle of a segment whether the road is divided.
  if (!twin) {
    const each = lanesEachWay(seg);
    const side = hongKong ? -dir : dir;
    return Array.from({ length: each }, (_, i) => (side * w * (each - i - 0.5)) / 2 / each);
  }
  if (twin.travel !== dir) return [];
  const here = index.twin(seg, x, z),
    { gap } = here?.travel === dir ? here : twin;
  const count = lanesOfOneWay(seg),
    outer = w / 2 - 0.55,
    inner = Math.min(w / 2, gap / 2) - 0.45;
  return Array.from({ length: count }, (_, i) => dir * (outer - ((outer + inner) * (i + 0.5)) / count));
}

/** Whether two boxes overlap, as seen from above. */
export function meet(a, b) {
  const dx = (b.x - a.x) * METRES,
    dz = (b.z - a.z) * METRES;
  return [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]].every(([x, z]) => {
    const reach = ({ ux, uz, half, wide }) =>
      half * Math.abs(ux * x + uz * z) + wide * Math.abs(ux * z - uz * x);
    return Math.abs(dx * x + dz * z) < reach(a) + reach(b);
  });
}

const cornersOf = ({ x, z, ux, uz, half, wide }) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, q]) => [
    x + (ux * s * half - uz * q * wide) / METRES,
    z + (uz * s * half + ux * q * wide) / METRES,
  ]);

/**
 * The vehicles of a chunk as { x, z, ux, uz, half, wide, type, queued, seg }, where ux, uz
 * is the way they drive. `index` is that of regional-streets.js, `size` the chunk's in
 * units, and `fixtures` holds its placed `stops` and `lights` and the `crossings` around
 * it. `room` is how many vertices they may take at most, and `moving` the roads whose vehicles
 * drive, see traffic.js.
 */
export function placeTraffic(index, chunk, [wide, deep], { stops, lights, crossings, moving }, compact = false, room = Infinity) {
  const budget = TRAFFIC_BUDGET[compact ? "compact" : "desktop"];
  let most = { triangles: budget.triangles, vertices: Math.min(budget.vertices, room) },
    spent = { triangles: 0, vertices: 0 };
  const fits = ({ triangles, vertices }, share = 1) =>
    spent.triangles + triangles <= most.triangles * share &&
    spent.vertices + vertices <= most.vertices * share;
  const placed = [];
  if (!fits(VEHICLES.van)) return placed;
  const inside = ([x, z]) =>
    x > chunk.x + BORDER && x < chunk.x + wide - BORDER &&
    z > chunk.z + BORDER && z < chunk.z + deep - BORDER;

  /** The point s metres from the start of a road and t to its right, or null. */
  function point(line, s, t) {
    const seg = line.find((o) => s >= o.from && s <= o.from + o.l * METRES);
    if (!seg) return null;
    const d = s - seg.from;
    return {
      seg,
      x: seg.a[0] + (seg.ux * d - seg.uz * t) / METRES,
      z: seg.a[1] + (seg.uz * d + seg.ux * t) / METRES,
    };
  }
  /** A vehicle in a lane, counted from the kerb, or null where it would not stand well. */
  function vehicle(line, s, dir, lane, type) {
    const { half, wide: w } = VEHICLES[type],
      middle = point(line, s, 0);
    if (!middle || !inside([middle.x, middle.z])) return null;
    const t = lanesOf(index, middle.seg, middle.x, middle.z, dir)[lane];
    if (t === undefined) return null;
    const front = point(line, s + dir * half, t),
      rear = point(line, s - dir * half, t);
    if (!front || !rear) return null;
    // Where a divided road begins or ends, lanes do not go on in line.
    for (const { seg, x, z } of [front, rear])
      if (seg !== middle.seg && !(Math.abs(lanesOf(index, seg, x, z, dir)[lane] - t) < 0.6)) return null;
    const dx = front.x - rear.x,
      dz = front.z - rear.z,
      l = Math.hypot(dx, dz);
    const o = {
      x: (front.x + rear.x) / 2, z: (front.z + rear.z) / 2, ux: dx / l, uz: dz / l,
      half, wide: w, type, queued: false, seg: middle.seg,
    };
    // Not in a sharp bend, where it would leave its lane.
    if ([front, rear].some(({ seg }) => dir * (seg.ux * o.ux + seg.uz * o.uz) < 0.985)) return null;
    return free(o, line, Math.abs(t)) ? o : null;
  }
  function free(o, line, t) {
    const { x, z, ux, uz, half, wide: w, seg } = o,
      corners = cornersOf(o);
    const roomy = { ...o, half: half + GAP[0], wide: w + GAP[1] };
    if (placed.some((other) => meet(roomy, other))) return false;
    const along = (u, v) => Math.abs((u - x) * ux + (v - z) * uz) * METRES,
      across = (u, v) => Math.abs((v - z) * ux - (u - x) * uz) * METRES;
    if (crossings.some(([u, v]) => along(u, v) < half + ZEBRA && across(u, v) < seg.w + 2)) return false;
    for (const light of lights) {
      if (along(light.x, light.z) < half + 0.6 && across(light.x, light.z) < w + 0.6) return false;
      // Stop lines stay in view.
      if (along(...light.lane) < half + 0.9 && across(...light.lane) < seg.w / 2) return false;
    }
    for (const stop of stops) {
      const { along: a, across: b } = stop.size;
      if (meet(o, { x: stop.x, z: stop.z, ux: stop.ex, uz: stop.ez, half: a + 2.5, wide: b + 0.2 })) return false;
    }
    for (const { ends: [p, q] } of shopEntrances)
      if (Math.hypot((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - z) * METRES < half + 14) return false;
    if (planted.some(([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) return false;

    const quick = fast(seg.road),
      level = quick ? index.surface(seg, x, z) : 0;
    for (const { seg: other, foot } of index.near(x, z, half + 15)) {
      const d = foot.d * METRES,
        aligned = Math.abs(ux * other.ux + uz * other.uz);
      if (quick && other.line === line) continue;
      const above = quick ? (index.surface(other, foot.x, foot.z) - level) / VERTICAL : 0;
      if (above < -LEVEL) continue; // far below a bridge
      if (quick ? above > LEVEL : other.deck || other.road.bridge) {
        if (d < other.w / 2 + half + 3) return false; // under a bridge, or before its end
      } else if (other.kind === "rail") {
        if (d < Math.max(4.5, other.w / 2) + half + 2) return false;
      } else if (other.line === line) continue;
      else if (aligned < 0.9) {
        // Junctions and the mouths of driveways.
        if (d < other.w / 2 + half + (isStreet(other) ? 3 : 0.5)) return false;
      } else if (
        d < other.w / 2 + w + 0.3 &&
        !alike(other, seg) && // the other half of the street
        Math.abs(d - t) > 0.6 // the same street under another number
      )
        return false;
    }
    return (
      corners.every(
        (p) =>
          inside(p) &&
          index.near(...p, seg.w / 2).some(({ seg: s, foot }) => s.line === line && foot.d * METRES < seg.w / 2 - 0.05),
      ) && (Boolean(quick && seg.deck) || [[x, z], ...corners].every((p) => !index.built(...p, 0.5)))
    );
  }
  function take(o, queued) {
    placed.push(Object.assign(o, { queued }));
    spent.triangles += VEHICLES[o.type].triangles;
    spent.vertices += VEHICLES[o.type].vertices;
  }
  /** Buses and vans keep to the lane at the kerb. */
  const typeAt = (n, lane) => (lane ? "car" : n < 0.12 ? "bus" : n < (european ? 0.45 : 0.3) ? "van" : "car");

  // The widest streets first, and one lane of every street before any gets its second.
  const red = lights
    .filter((light) => !greenLight(light) && drivable(light.seg.road) && !moving?.has(light.seg.road))
    .sort((p, q) => q.w - p.w || noise(p.x, p.z) - noise(q.x, q.z));
  for (const lane of [0, 1])
    for (const light of red) {
      const { seg, ax, az, lane: [x, z] } = light,
        dir = ax * seg.ux + az * seg.uz > 0 ? -1 : 1,
        line = seg.from + ((x - seg.a[0]) * seg.ux + (z - seg.a[1]) * seg.uz) * METRES;
      let from = 1; // metres from the stop line to the next bumper
      for (let k = 0; k < (compact ? 2 : 3); k++) {
        const type = typeAt(noise(light.x + k, light.z + lane), lane),
          { half } = VEHICLES[type];
        if (!fits(VEHICLES[type], QUEUES)) break;
        // The first may have to stay behind a crossing; the others close up.
        const last = from + (k ? 2 : 24);
        let found = null;
        for (; !found && from <= last; from++) found = vehicle(seg.line, line - dir * (from + half), dir, lane, type);
        if (!found) break;
        take(found, true);
        from += 2 * half + 0.4 + noise(light.z + k, light.x);
      }
    }

  /** Places along the roads that `may` have vehicles, in an order that has nothing to do with the map. */
  function stationsOn(may) {
    const stations = [];
    for (const road of chunk.roads ?? []) {
      const line = may(road) && !moving?.has(road) ? index.segments(road) : [];
      if (!line.length) continue;
      const length = line.at(-1).from + line.at(-1).l * METRES;
      for (let s = Math.min(STATION, length) / 2; s < length; s += STATION) {
        const at = point(line, s, 0);
        if (at && inside([at.x, at.z])) stations.push({ line, s, x: at.x, z: at.z, rank: noise(at.x, at.z) - road.w * 0.02 });
      }
    }
    return stations.sort((p, q) => p.rank - q.rank || p.x - q.x || p.z - q.z);
  }
  /** Those under way. `laneOf(m, seg, dir)` chooses a lane, counted from the kerb. */
  function drive(stations, spacings, laneOf) {
    const from = placed.length;
    for (const spacing of spacings)
      for (const { line, s, x, z } of stations) {
        if (!fits(VEHICLES.van)) return;
        if (placed.some((o, i) => (i >= from || spacings === SPACING) && Math.hypot(o.x - x, o.z - z) * METRES < spacing)) continue;
        const n = noise(z, x),
          first = n < 0.5 ? 1 : -1;
        // Usually one each way, a little apart.
        for (const [i, dir] of [first, -first].entries()) {
          const m = noise(x + i, z),
            lane = laneOf(m, line, dir),
            type = typeAt(m, lane);
          if (!fits(VEHICLES[type])) continue;
          const found = vehicle(line, s + (i ? 9 : -9) * (0.4 + n), dir, lane, type);
          if (found) take(found, false);
        }
      }
  }
  drive(stationsOn(drivable), SPACING, (m) => (m * 7 % 1 < 0.35 ? 1 : 0));
  most = FAST_BUDGET[compact ? "compact" : "desktop"];
  most = { ...most, vertices: Math.min(most.vertices, room - spent.vertices) };
  spent = { triangles: 0, vertices: 0 };
  drive(stationsOn(fast), FAST_SPACING, (m, line, dir) => {
    const { x, z } = point(line, 0, 0);
    return Math.floor(((m * 7) % 1) * Math.max(1, lanesOf(index, line[0], x, z, dir).length));
  });
  return placed;
}

/** What car-fleet.js needs to draw the car `o` on the slope of the road below it. */
export function carOf(surface, o) {
  const { x, z, ux, uz, half, wide, seg } = o,
    paints = PAINTS.car,
    n = noise(z, x),
    [a, b, c, d] = cornersOf(o).map((p) => surface(seg, ...p));
  return {
    x, z, y: (a + b + c + d) / 4, ux, uz,
    rise: ((b + c - a - d) / 2) * (METRES / (2 * half)),
    lean: ((c + d - a - b) / 2) * (METRES / (2 * wide)),
    size: 1.06, look: n, paint: paints[Math.floor(n * paints.length)],
  };
}

/** Draw a van or a bus into a `batch` of region.js, on the slope of the road below it. */
export function drawVehicle(batch, surface, o) {
  const { x, z, ux, uz, half, wide, type, seg } = o;
  const ground = cornersOf(o).map((p) => surface(seg, ...p));
  /** s metres ahead of the middle, q to the right and h above the road. */
  const at = (s, q, h) => {
    const u = (s / half + 1) / 2,
      v = (q / wide + 1) / 2;
    const level =
      (ground[0] * (1 - u) + ground[1] * u) * (1 - v) + (ground[3] * (1 - u) + ground[2] * u) * v;
    return [x + (ux * s - uz * q) / METRES, level + h * VERTICAL, z + (uz * s + ux * q) / METRES];
  };
  function quad(corners, [nx, ny, nz], low, high = low) {
    const [first] = corners.map((p, i) =>
      batch.push(...at(...p), nx, ny, nz, i < 2 ? low : high, 0, 0, SOLID),
    );
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const right = [-uz, 0, ux],
    left = [uz, 0, -ux],
    ahead = [ux, 0, uz],
    behind = [-ux, 0, -uz];
  /** A flat shape of any number of corners, in the order that faces along the normal. */
  function plate(corners, [nx, ny, nz], tone, kind) {
    const [first] = corners.map((p) => batch.push(...at(...p), nx, ny, nz, tone, 0, 0, kind));
    for (let i = 2; i < corners.length; i++) batch.index.push(first, first + i - 1, first + i);
  }
  /** Four walls from s0 to s1, whose top is shorter by `rear` and `front` and narrower by `lean`. */
  function walls(s0, s1, w, h0, h1, low, high = low, rear = 0, front = 0, lean = 0) {
    const r = s0 + rear,
      f = s1 - front,
      v = w - lean;
    quad([[s0, w, h0], [s1, w, h0], [f, v, h1], [r, v, h1]], right, low, high);
    quad([[s1, -w, h0], [s0, -w, h0], [r, -v, h1], [f, -v, h1]], left, low, high);
    quad([[s1, w, h0], [s1, -w, h0], [f, -v, h1], [f, v, h1]], ahead, low, high);
    quad([[s0, -w, h0], [s0, w, h0], [r, v, h1], [r, -v, h1]], behind, low, high);
  }
  const deck = (s0, s1, w, h, tone) => quad([[s0, w, h], [s1, w, h], [s1, -w, h], [s0, -w, h]], [0, 1, 0], tone);
  const front = (s, q0, q1, h0, h1, tone, kind) => plate([[s, q1, h0], [s, q0, h0], [s, q0, h1], [s, q1, h1]], ahead, tone, kind);
  const back = (s, q0, q1, h0, h1, tone) => quad([[s, q0, h0], [s, q1, h0], [s, q1, h1], [s, q0, h1]], behind, tone);
  /** The same on both sides, from s0 to s1, where the wall is w wide below and v wide above. */
  function sides(s0, s1, w, h0, h1, tone, v = w, run = 0) {
    quad([[s0, w, h0], [s1, w, h0], [s1 - run, v, h1], [s0, v, h1]], right, tone);
    quad([[s1, -w, h0], [s0, -w, h0], [s0, -v, h1], [s1 - run, -v, h1]], left, tone);
  }
  const round = (n, r) => Array.from({ length: n }, (_, i) => [(i + 0.5) * TAU / n, r]).map(([a, r]) => [r * Math.cos(a), r * Math.sin(a)]);
  /** Tyres that stand on the road with a hub, on both sides. */
  function axle(s) {
    const tyre = 0.5 / Math.cos(Math.PI / 8);
    for (const [corners, tone, out] of [[round(8, tyre), UNDER, 0.03], [round(4, 0.27), HUB, 0.05]]) {
      const at = (side) => corners.map(([u, h]) => [s + u, side * (wide + out), 0.5 + h]);
      plate(at(1), right, tone, SOLID);
      plate(at(-1).reverse(), left, tone, SOLID);
    }
  }
  const paints = PAINTS[type],
    livery = o.paint ?? paints[Math.floor(noise(z, x) * paints.length)],
    paint = hongKong && type === "minibus" ? CREAM : livery,
    dim = paint.clone().multiplyScalar(0.72);
  if (european) {
    const turn = (s, q, h) => [ux * s - uz * q, h, uz * s + ux * q];
    return drawOldVehicle({ plate, axle, round, turn, plain: SOLID, lit: LIT }, { type, half, wide, paint });
  }
  const small = type === "minibus",
    double = hongKong && type === "bus",
    tall = double ? 4.32 : type === "bus" ? 2.86 : small ? 2.6 : 2.15,
    sill = type === "van" ? 1.15 : 1.28;
  walls(-half + 0.1, half - 0.1, wide - 0.14, 0.12, 0.34, UNDER);
  walls(-half, half, wide, 0.3, sill, dim, paint);
  for (const q of [wide - 0.1, 0.44 - wide]) front(half + 0.02, q - 0.34, q, 0.66, 0.92, LAMP, SOLID);
  for (const q of [-wide + 0.08, wide - 0.38]) back(-half - 0.02, q, q + 0.3, 0.7, 1.08, BRAKE);
  if (type === "van") {
    // A one-box van: a sloping windscreen, and panes that lie in walls that lean a little.
    const lean = 0.14,
      slope = 0.95,
      w = (h) => wide + 0.02 - (lean * (h - sill)) / (tall - sill);
    axle(half - 1);
    axle(1 - half);
    walls(-half, half, wide, sill, tall, paint, paint, 0.12, slope, lean);
    deck(-half + 0.12, half - slope, wide - lean, tall, paint);
    const [low, high] = [sill + 0.06, tall - 0.2],
      run = (h) => half + 0.02 - (slope * (h - sill)) / (tall - sill);
    quad([[run(low), w(low) - 0.12, low], [run(low), 0.12 - w(low), low], [run(high), 0.12 - w(high), high], [run(high), w(high) - 0.12, high]], ahead, GLASS);
    sides(half - 1.75, half - 0.35, w(low), low, high, GLASS, w(high), 0.6);
    sides(0.5 - half, half - 1.95, w(low), low, high, GLASS, w(high));
    return;
  }
  axle(half - (small ? 1.5 : 2.1));
  axle((small ? 1.6 : 2.3) - half);
  const head = double ? 2.24 : tall - 0.4,
    edge = 0.14; // of the roof, which is rounded there
  walls(-half, half, wide, sill, head, GLASS);
  if (double) {
    walls(-half, half, wide, head, 2.88, paint);
    walls(-half, half, wide, 2.88, 4.04, GLASS);
  }
  walls(-half, half, wide, double ? 4.04 : head, tall - edge, paint);
  const lid = paint === CREAM ? livery : ROOF;
  if (paint === CREAM) sides(-half, half, wide + 0.02, head + 0.08, tall - edge, livery);
  walls(-half, half, wide, tall - edge, tall, lid === ROOF ? paint : lid, lid, edge, edge, edge);
  deck(edge - half, half - edge, wide - edge, tall, lid);
  for (let i = 0; i < (small ? 3 : 5); i++) {
    const s = -half + 1.5 + i * 1.55;
    sides(s, s + 0.1, wide + 0.02, sill, head, PILLAR);
    if (double) sides(s, s + 0.1, wide + 0.02, 2.88, 4.04, PILLAR);
  }
  sides(-half, half, wide + 0.02, sill - 0.09, sill - 0.01, LINE);
  // The doors towards the pavement.
  const curb = (hongKong ? -1 : 1) * (wide + 0.04);
  for (const s of small ? [half - 1.35] : [half - 1.35, -0.35]) {
    const door = [[s, curb, 0.42], [s + 1, curb, 0.42], [s + 1, curb, head - 0.1], [s, curb, head - 0.1]];
    quad(hongKong ? door.reverse() : door, hongKong ? left : right, PILLAR);
  }
  front(half + 0.02, 0.1 - wide, wide - 0.1, head - 0.32, head, PILLAR, SOLID);
  for (const q of [-0.5, -0.1, 0.18]) front(half + 0.04, q, q + (q < -0.2 ? 0.34 : 0.2), head - 0.25, head - 0.07, AMBER, LIT);
  front(half + 0.04, -0.26, 0.26, 0.5, 0.66, AMBER, SOLID);
  back(-half - 0.02, 0.35 - wide, wide - 0.35, 0.48, 0.66, PILLAR);
  // Air conditioning with its fans, and a hatch.
  for (const [s0, s1] of [[-half * 0.66, half * 0.16], [half * 0.4, half * 0.62]].slice(0, small ? 1 : 2)) {
    walls(s0, s1, 0.66, tall, tall + 0.2, UNIT, ROOF, 0.05, 0.05, 0.05);
    deck(s0 + 0.05, s1 - 0.05, 0.61, tall + 0.2, ROOF);
  }
  for (const s of [-half * 0.5, -half * 0.27, -half * 0.04].slice(0, small ? 2 : 3))
    plate(round(8, 0.36).map(([u, q]) => [s + u, q, tall + 0.22]).reverse(), [0, 1, 0], FAN, SOLID);
}
