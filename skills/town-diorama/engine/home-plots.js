// The plots of low houses in old quarters: a yard of concrete behind a wall, with a gate to the
// lane. The plan has none of it: a wall stands halfway between two houses, or at the edge of the
// lane, and a house on its own has a yard only. How high it is, what it is made of, where its gate
// is and what grows behind it follow from the place. Lengths are in metres, points in map units.

import { Color } from "three";
import { footprint } from "./building-types.js";
import { beyond, indexBoxes } from "./box-index.js";
import { corners } from "./fuel-stations.js";
import { pavementOf } from "./road-metres.js";
import { european } from "./theme.js"; // whose gardens lie open

/** What counts as a house with a plot of its own: up to three storeys, of `least` to `most` m². */
const HOME = { least: 24, most: 260, high: 16 };
const WALLED = 9; // metres; higher ones are let by the floor, and guests park before them
const LANE = 9; // from a wall of the house to a lane that its yard reaches
const YARD = 4.6; // depth of a yard where nothing else ends it
const LEVEL = new Set(["path", "service", "rail", "motorway", "runway"]);
const QUARTER = { cell: 30, homes: 5 }; // houses in 3 x 3 cells of so many metres that make a quarter
const THIN = 0.7; // no wall in a gap that is narrower
const RIM = 0.4; // metres from the edge of the map to a yard
const OPEN = 0.12; // share of the plots that lost their walls to a car
const GATE = 2.4;
const TOUCH = 0.7, // metres between two parts of a wall that count as one
  ENCLOSES = 9, // metres of wall around a corner or beside a gate, below which it is a remnant
  SHUT = 0.97, // share of the way around a yard that something has to close, or it has no wall at all
  CLOSE = 0.9, // metres from there to a wall or a house that closes it
  LEAD = 4.5; // metres that a wall is led on to the house at which it ends
const FLOOR = 5; // metres that the paving of a yard goes on to the street beyond its outline
const PIECE = 11; // longest piece of a wall, for slopes
/** Metres around a wall that are asked to be free for it. */
export const WALL = 0.3;
const WORKS = new Set(["industrial", "military", "school", "hospital"]); // small buildings there are no houses
const KEPT = new Set(["park", "pitch", "playground", "water", "wood", "golf", "cemetery", "school"]);

export const plotTones = {
  // Without warmth, as the ground shader lays flagstones on warm grey.
  yard: ["#b4b4b2", "#a7a8a7", "#bdbdbb", "#9fa2a1", "#adaeb0"],
  bed: "#56743b",
};
const paint = (list) => list.map((hex) => new Color(hex));
const walls = paint(["#cdc6b8", "#a0644e", "#b3b0a8", "#d6d0c4", "#93604c", "#bcb6a6"]),
  copings = paint(["#8f8b83", "#6f5a50", "#7d8184"]),
  gates = paint(["#3f5f58", "#4a6278", "#7a4a3c", "#5a5f61", "#8a7a5c"]);

const part = (n) => n - Math.floor(n);
const hash = (x, z, salt) => part(Math.sin(x * 157.31 + z * 269.77 + salt * 41.13) * 43758.5453);
const inside = (p, x, z) => {
  let within = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) within = !within;
  return within;
};
/** The same function, which makes what belongs to a thing only once. */
const remembered = (make) => {
  const made = new WeakMap();
  return (o) => {
    if (!made.has(o)) made.set(o, make(o));
    return made.get(o);
  };
};
const later = (make) => {
  let made;
  return () => (made ??= make());
};
const boxOf = (p, r = 0) => {
  const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return [Math.min(...xs) - r, Math.max(...xs) + r, Math.min(...zs) - r, Math.max(...zs) + r];
};
/** How far a point is from a line. */
const off = (x, z, [ax, az], [bx, bz]) => {
  const dx = bx - ax,
    dz = bz - az,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
const offOutline = (p, x, z) => {
  if (inside(p, x, z)) return 0;
  let least = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) least = Math.min(least, off(x, z, p[j], p[i]));
  return least;
};

const plans = new WeakMap();
/** The plots of a map, made once: `near(box)` lists those that may meet a box. */
export function homePlots(map, unit) {
  if (!plans.has(map)) plans.set(map, plan(map, unit));
  return plans.get(map);
}

function plan(map, unit) {
  const { buildings = [], roads = [], streams = [], areas = [] } = map;
  const solids = buildings.map((b, n) => ({ b, n, box: boxOf(b.p) }));
  // Only for those who come close enough to see a yard.
  const ways = () => [...roads, ...streams.map((o) => ({ ...o, kind: "stream" }))].flatMap(({ p, w, kind, bridge, sunk }) => {
    if (bridge || sunk) return [];
    const r = (kind === "path" ? 1 : w / 2 + (kind === "rail" ? 3 : kind === "stream" ? 1 : LEVEL.has(kind) ? 0 : pavementOf({ kind }))) / unit;
    return p.slice(1).map((b, i) => ({ a: p[i], b, r, lane: kind !== "rail" && kind !== "stream", box: boxOf([p[i], b], r) }));
  });
  // `parks` and petrol stations are only known once the map is complete.
  const green = () => [...areas.filter(({ kind }) => KEPT.has(kind)), ...(map.parks ?? []).map(({ box, ground }) => ({ box, rings: ground })),
    ...(map.fuel ?? []).map(({ box, apron }) => ({ box, rings: [corners(apron)] }))];
  const works = indexBoxes(areas.filter(({ kind }) => WORKS.has(kind))),
    heart = ([x0, x1, z0, z1]) => [(x0 + x1) / 2, (z0 + z1) / 2];
  const offices = new Set((map.fuel ?? []).map(({ office }) => office)); // of petrol stations
  const homes = solids.filter(({ b, box }) => {
    if (european || b.type !== 0 || b.known || b.h >= HOME.high || offices.has(b.p)) return false;
    const area = footprint(b.p, unit),
      [x, z] = heart(box);
    return area >= HOME.least && area <= HOME.most &&
      !works([x, x, z, z]).some(({ rings }) => rings.reduce((odd, ring) => odd !== inside(ring, x, z), false));
  });
  const isHome = new Set(homes.map(({ b }) => b)),
    near = later(() => ({ solids: indexBoxes(solids, 0.3), ways: indexBoxes(ways(), 0.3), kept: indexBoxes(green()) })),
    reach = (LANE + 1) / unit,
    done = new Map();

  /** Where a straight line from (x, z) meets the next house or lane, in metres up to LANE. */
  function room(x, z, nx, nz, own, list, lanes) {
    const hit = { far: LANE + 1, home: null, lane: false, end: false };
    for (const o of list) {
      if (o.b === own) continue;
      const { p } = o.b;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [ax, az] = p[j],
          [ex, ez] = [p[i][0] - ax, p[i][1] - az],
          d = nx * ez - nz * ex;
        if (Math.abs(d) < 1e-12) continue;
        const t = ((ax - x) * ez - (az - z) * ex) / d,
          u = ((ax - x) * nz - (az - z) * nx) / d;
        if (t > 0 && u >= 0 && u <= 1 && t * unit < hit.far) Object.assign(hit, { far: t * unit, home: o, lane: false, end: true });
      }
    }
    for (const { a, b, r, lane } of lanes) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!l) continue;
      const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        across = (z - a[1]) * ux - (x - a[0]) * uz,
        along = (x - a[0]) * ux + (z - a[1]) * uz,
        speed = nz * ux - nx * uz;
      const t = Math.abs(across) <= r ? 0 : speed ? (Math.sign(across) * r - across) / speed : -1,
        s = along + t * (nx * ux + nz * uz);
      if (t >= 0 && s >= -r && s <= l + r && t * unit < hit.far) Object.assign(hit, { far: t * unit, home: null, lane, end: true });
    }
    return hit;
  }

  /** Out in the fields a house has a yard, but hardly ever a wall around it. */
  const isWalled = ({ h, p }) => h < WALLED && quarter(...heart(boxOf(p))) >= 1 && hash(...p[0], 5) > OPEN;
  const onMap = ([x, z]) => !map.bounds || (x > map.bounds[0] + RIM / unit && x < map.bounds[1] - RIM / unit && z > map.bounds[2] + RIM / unit && z < map.bounds[3] - RIM / unit);
  function plotOf(home) {
    const { b, n } = home,
      { p } = b;
    // The rectangle of the house along its longest wall.
    let axis = [1, 0],
      most = 0;
    p.forEach(([x, z], i) => {
      const [u, v] = p[(i + 1) % p.length],
        l = Math.hypot(u - x, v - z);
      if (l > most) [most, axis] = [l, [(u - x) / l, (v - z) / l]];
    });
    const [ux, uz] = axis,
      local = p.map(([x, z]) => [x * ux + z * uz, z * ux - x * uz]),
      [s0, s1, t0, t1] = [0, 1].flatMap((k) => [Math.min(...local.map((q) => q[k])), Math.max(...local.map((q) => q[k]))]),
      to = (s, t) => [s * ux - t * uz, s * uz + t * ux],
      box = boxOf(p, reach),
      close = ({ box: o }) => o[0] < box[1] && o[1] > box[0] && o[2] < box[3] && o[3] > box[2],
      list = near().solids(box).filter(close),
      lanes = near().ways(box).filter(close),
      greens = near().kept(box).filter(close),
      pick = (salt) => hash(p[0][0], p[0][1], salt);
    // Out of each side: along s and t, and back.
    const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([i, k]) => {
      const [nx, nz] = to(i, k);
      let hit = { far: LANE + 1, home: null, lane: false, end: false };
      for (const f of [0.15, 0.5, 0.85]) {
        const [x, z] = i ? to(i > 0 ? s1 : s0, t0 + (t1 - t0) * f) : to(s0 + (s1 - s0) * f, k > 0 ? t1 : t0),
          own = room(x, z, nx, nz, b, list, lanes);
        if (own.far < hit.far) hit = own;
      }
      let deep = hit.home ? hit.far / 2 : hit.end ? hit.far - 0.3 : YARD * (0.7 + 0.5 * pick(i + 2 * k));
      if (!hit.lane) deep = Math.min(deep, YARD * 1.3);
      // Parks and water keep what is theirs.
      for (const f of [0, 0.5, 1]) {
        const q = i ? to((i > 0 ? s1 : s0) + (i * deep) / unit, t0 + (t1 - t0) * f) : to(s0 + (s1 - s0) * f, (k > 0 ? t1 : t0) + (k * deep) / unit);
        if (greens.some(({ rings }) => rings.some((ring) => inside(ring, ...q)))) deep = 0.3;
      }
      return { ...hit, deep: Math.max(0.2, deep) };
    });
    // Where a lane bends or lies at a slant, the corners of the yard reach it before its middle does.
    const cornersOf = () => {
      const [low, right, up, left] = sides.map(({ deep }) => deep / unit);
      return [to(s0 - left, t0 - low), to(s1 + right, t0 - low), to(s1 + right, t1 + up), to(s0 - left, t1 + up)];
    };
    for (const [i, side] of sides.entries())
      while (side.deep > 0.2) {
        const all = cornersOf(),
          [q, r] = [all[i], all[(i + 1) % 4]];
        // Nor does a yard go on where the map ends.
        if ([q, r].every(onMap) && [0, 0.2, 0.4, 0.6, 0.8, 1].every((f) => {
          const at = [q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f];
          return lanes.every((o) => off(...at, o.a, o.b) >= o.r + 0.15 / unit);
        })) break;
        side.deep = Math.max(0.2, side.deep - 0.4);
      }
    const outline = cornersOf(),
      lone = quarter(...heart(home.box)) < 1,
      walled = isWalled(b);
    const floor = floorOf(),
      plot = { b, outline, sides, floor, box: boxOf([...outline, ...floor]), walled, tone: Math.floor(pick(6) * plotTones.yard.length), pieces: [], gate: null, bed: null, tree: null, cars: [] };
    /** The outline up to below the pavement: a street at a slant leaves no strip of other ground before it. */
    function floorOf() {
      const normals = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([i, k]) => to(i, k)),
        more = sides.map((side, i) => {
          if (!side.lane) return 0;
          const far = [outline[i], outline[(i + 1) % 4]].map((q) => {
            const hit = room(...q, ...normals[i], b, list, lanes);
            return hit.lane && hit.far < FLOOR ? hit.far + 0.8 : 0;
          });
          const most = Math.max(...far) / unit;
          const reached = [0, 0.5, 1].map((f) => [0, 1].map((k) =>
            outline[i][k] + (outline[(i + 1) % 4][k] - outline[i][k]) * f + normals[i][k] * most));
          return greens.some(({ rings }) => rings.some((ring) => reached.some((q) => inside(ring, ...q)))) ? 0 : most;
        });
      return outline.map((q, i) => [0, 1].map((k) => q[k] + normals[i][k] * more[i] + normals[(i + 3) % 4][k] * more[(i + 3) % 4]));
    }
    // Persimmon and the like, in the corner of the two deepest yards.
    const corner = sides.map((o, i) => [Math.min(o.deep, sides[(i + 1) % 4].deep), (i + 1) % 4]).sort((a, c) => c[0] - a[0])[0];
    if (corner[0] > 2.2 && pick(11) < 0.42) {
      const q = outline[corner[1]],
        [cx, cz] = to((s0 + s1) / 2, (t0 + t1) / 2),
        l = Math.hypot(cx - q[0], cz - q[1]);
      plot.tree = [q[0] + ((cx - q[0]) * 1.9) / unit / l, q[1] + ((cz - q[1]) * 1.9) / unit / l, (1.5 + 1.1 * pick(12)) / unit];
    }
    // A strip of green along the widest yard, away from the lane.
    const rear = sides.map((o, i) => ({ ...o, i })).filter((o) => !o.lane && o.deep > 1.4).sort((a, c) => c.deep - a.deep)[0];
    if (rear && walled && pick(7) < 0.85) {
      const [a, c] = [outline[rear.i], outline[(rear.i + 1) % 4]],
        inner = [outline[(rear.i + 3) % 4], outline[(rear.i + 2) % 4]],
        lerp = (q, r, f) => [q[0] + (r[0] - q[0]) * f, q[1] + (r[1] - q[1]) * f],
        depth = Math.min(0.9, (rear.deep > 3 ? 2.1 : 1.1) / unit / Math.hypot(inner[0][0] - a[0], inner[0][1] - a[1])),
        [f0, f1] = [0.08 + 0.3 * pick(8), 0.6 + 0.32 * pick(9)];
      const base = [lerp(a, c, f0), lerp(a, c, f1)],
        back = [lerp(inner[0], inner[1], f0), lerp(inner[0], inner[1], f1)];
      plot.bed = [lerp(base[0], back[0], 0.05), lerp(base[1], back[1], 0.05), lerp(base[1], back[1], depth), lerp(base[0], back[0], depth)];
    }
    if (b.stilts) return plot; // its cars stand below it
    if (!walled) {
      // Tenants park before the house, nose to the wall or along it.
      const clear = (q) => inside(outline, ...q) && list.every((o) => offOutline(o.b.p, ...q) * unit > 0.4) && lanes.every((o) => off(...q, o.a, o.b) > o.r);
      sides.forEach((side, i) => {
        if (!side.lane || side.deep < 2.5) return;
        const [a, c] = [outline[i], outline[(i + 1) % 4]],
          l = Math.hypot(c[0] - a[0], c[1] - a[1]),
          [ax, az] = [(c[0] - a[0]) / l, (c[1] - a[1]) / l],
          deep = side.deep >= 5.4,
          pitch = deep ? 2.7 : 5.6,
          count = Math.min(lone ? 1 : 4, Math.floor((l * unit - 1) / pitch));
        // From the lane back to the house.
        const [bx, bz] = [-az, ax],
          half = deep ? [0.95, 2.3] : [2.3, 0.95];
        for (let k = 0; k < count; k++) {
          const n = hash(p[0][0] + i, p[0][1] + k, 31);
          if (n > 0.55) continue;
          const s = l / 2 + ((k - (count - 1) / 2) * pitch) / unit,
            o = side.deep / 2 / unit,
            at = (u, v) => [a[0] + ax * (s + u / unit) + bx * (o + v / unit), a[1] + az * (s + u / unit) + bz * (o + v / unit)];
          if (![-1, 1].every((g) => [-1, 0, 1].every((h) => clear(at(g * half[0], h * half[1]))))) continue;
          const way = n < 0.27 ? 1 : -1,
            [x, z] = at(0, 0);
          plot.cars.push({ x, z, ux: way * (deep ? bx : ax), uz: way * (deep ? bz : az), look: (n * 17.3) % 1 });
        }
      });
      return plot;
    }
    // The gate opens to the closest lane.
    const front = sides.reduce((best, o, i) => (o.lane && o.deep > THIN && (best < 0 || o.deep < sides[best].deep) ? i : best), -1);
    /** The place just before the closest house, if it is near and no lane lies between. */
    const footOf = ([x, z]) => {
      let best = { d: LEAD / unit };
      for (const { b: { p: walls } } of list)
        walls.forEach((q, j) => {
          const r = walls[(j + 1) % walls.length],
            [ex, ez] = [r[0] - q[0], r[1] - q[1]],
            t = Math.max(0, Math.min(1, ((x - q[0]) * ex + (z - q[1]) * ez) / (ex * ex + ez * ez || 1))),
            [fx, fz] = [q[0] + ex * t, q[1] + ez * t],
            d = Math.hypot(fx - x, fz - z);
          if (d < best.d) best = { d, fx, fz };
        });
      if (best.fx === undefined || best.d * unit < 0.6) return null;
      const f = 1 - 0.35 / unit / best.d,
        foot = [x + (best.fx - x) * f, z + (best.fz - z) * f];
      return lanes.some((o) => [0.5, 1].some((g) => off(x + (foot[0] - x) * g, z + (foot[1] - z) * g, o.a, o.b) <= o.r + 0.1 / unit)) ? null : foot;
    };
    const theirs = []; // sides with the wall of a neighbour
    sides.forEach((side, i) => {
      // Where the house itself stands at the edge, a wall is only needed beside the yards before and behind it.
      const thin = side.deep <= THIN;
      if (thin && [1, 3].every((k) => sides[(i + k) % 4].deep <= THIN + 1)) return;
      // Neighbours share one wall, that of the first of them.
      if (side.home && isHome.has(side.home.b) && side.home.b.h < WALLED && side.home.n < n) return void theirs.push([outline[i], outline[(i + 1) % 4]]);
      const [a, c] = [outline[i], outline[(i + 1) % 4]],
        l = Math.hypot(c[0] - a[0], c[1] - a[1]) * unit,
        at = (s) => [a[0] + ((c[0] - a[0]) * s) / l, a[1] + ((c[1] - a[1]) * s) / l];
      let gap = null;
      if (i === front && l > GATE + 2) {
        const s = 1 + (l - GATE - 2) * (0.15 + 0.7 * pick(10));
        gap = [s, s + GATE];
      }
      const free = (s) => {
        if (gap && s > gap[0] && s < gap[1]) return false;
        const [x, z] = at(s),
          mine = offOutline(p, x, z);
        if (thin && mine * unit < THIN) return false;
        const most = Math.max(mine * 0.6 - 0.3 / unit, 0.35 / unit);
        return list.every((o) => {
          if (o.b === b || beyond(o.box, [x, z], most)) return true;
          const d = offOutline(o.b.p, x, z);
          return d * unit > 0.35 && d > mine * 0.6 - 0.3 / unit;
        }) && lanes.every((o) => off(x, z, o.a, o.b) > o.r + 0.1 / unit);
      };
      const steps = Math.max(1, Math.ceil(l)),
        marks = Array.from({ length: steps }, (_, k) => free(((k + 0.5) / steps) * l));
      let from = -1;
      for (let k = 0; k <= steps; k++) {
        if (marks[k]) {
          if (from < 0) from = k;
          continue;
        }
        if (from >= 0 && k - from >= 2) {
          // Up to the gate itself where it ends there.
          let [s, e] = [(from / steps) * l, (k / steps) * l];
          if (gap && Math.abs(e - gap[0]) < 1.1) e = gap[0];
          if (gap && Math.abs(s - gap[1]) < 1.1) s = gap[1];
          const count = Math.max(1, Math.ceil((e - s) / PIECE));
          for (let j = 0; j < count; j++) plot.pieces.push([at(s + ((e - s) * j) / count), at(s + ((e - s) * (j + 1)) / count)]);
        }
        from = -1;
      }
      if (gap && free(gap[0] - 0.4) && free(gap[1] + 0.4)) plot.gate = [at(gap[0]), at(gap[1])];
    });
    // A wall that would end in the open, as another house is in its way, is led up to that house.
    const own = [...plot.pieces, ...(plot.gate ? [plot.gate] : [])];
    for (const line of [...plot.pieces])
      for (const end of line) {
        const foot = [...own.filter((o) => o !== line), ...theirs].every(([p, q]) => off(...end, p, q) * unit > TOUCH) && footOf(end);
        if (foot) plot.pieces.push([end, foot]);
      }
    // Without a wall and a gate around it, a strip of green is only a patch on the paving.
    if (!plot.gate || !enclosing(plot.pieces, [plot.gate], unit).size) plot.bed = null;
    return plot;
  }
  const find = later(() => indexBoxes(homes.map((home) => ({ home, box: boxOf(home.b.p, reach + FLOOR / unit) })), 0.3)),
    cell = QUARTER.cell / unit,
    counts = new Map(),
    spot = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
  for (const { box } of homes) {
    const k = spot(...heart(box));
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  function quarter(x, z) {
    let sum = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) sum += counts.get(spot(x + i * cell, z + j * cell)) ?? 0;
    return Math.min(1, sum / QUARTER.homes);
  }
  const plotsNear = ([x0, x1, z0, z1]) => find()([x0, x1, z0, z1]).filter(({ box: o }) => o[0] < x1 && o[1] > x0 && o[2] < z1 && o[3] > z0).map(({ home }) => {
    if (!done.has(home)) done.set(home, plotOf(home));
    return done.get(home);
  });
  // The parts of the walls and which of them touch, found once for the map and when somebody asks: the plots
  // of the whole of a large town take a while, and so does a look from each of its walls at all others.
  const partsOf = remembered(({ b, pieces, gate }) => [...pieces.map((line) => ({ b, line, wall: true })), ...(gate ? [{ b, line: gate }] : [])]),
    beside = remembered((part) => plotsNear(boxOf(part.line, TOUCH / unit)).flatMap(partsOf).filter((o) => o !== part && touching(part.line, o.line, unit)));
  /** Whether a yard is closed all around: by walls that `stand`, a gate, a house or the raised yard next to it. */
  function shut({ outline }, stands) {
    const around = boxOf(outline, CLOSE / unit),
      walls = plotsNear(around).flatMap(partsOf).filter(stands).map(({ line }) => line),
      raised = plotsNear(around).filter(({ terrace }) => terrace).map(({ terrace }) => terrace.ring),
      solid = [...near().solids(around).map(({ b }) => b.p), ...raised],
      sides = outline.map((a, i) => {
        const c = outline[(i + 1) % 4];
        return { a, c, n: Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) * unit * 2) };
      });
    let left = (1 - SHUT) * sides.reduce((sum, { n }) => sum + n, 0); // places that may still be open
    for (const { a, c, n } of sides)
      for (let k = 0; k < n; k++) {
        const x = a[0] + ((c[0] - a[0]) * (k + 0.5)) / n,
          z = a[1] + ((c[1] - a[1]) * (k + 0.5)) / n;
        if (!walls.some(([p, r]) => off(x, z, p, r) * unit < CLOSE) && !solid.some((p) => offOutline(p, x, z) * unit < CLOSE) && --left < 0) return false;
      }
    return true;
  }
  return {
    count: homes.length,
    partsOf, beside, shut,
    has: (b) => isHome.has(b),
    /** Whether a home has walls around its yard, or cement of its own. */
    walledIn: (b) => isHome.has(b) && isWalled(b),
    /** Makes the plots near a box one by one, as many of them take a while. */
    *prepare([x0, x1, z0, z1]) {
      let count = 0;
      for (const { home } of find()([x0, x1, z0, z1])) {
        if (done.has(home)) continue;
        done.set(home, plotOf(home));
        if (++count % 40 === 0) yield;
      }
    },
    /** The plots whose house is near a box [x0, x1, z0, z1]. */
    near: plotsNear,
    /** Whether a place lies in one of them, or within `r` units of a wall. */
    covers: (x, z, r = 0) => plotsNear([x - r, x + r, z - r, z + r]).some(({ floor, pieces }) =>
      inside(floor, x, z) || pieces.some(([a, b]) => off(x, z, a, b) < r)),
    /** Whether a wall of one of them stands within `r` units of a place. */
    walled: (x, z, r) => plotsNear([x - r, x + r, z - r, z + r]).some(({ pieces }) => pieces.some(([a, b]) => off(x, z, a, b) < r)),
    /** How much a place belongs to a quarter of such houses, from 0 to 1. */
    quarter,
  };
}

/** Whether two lines touch, or one of them ends at the other. */
const touching = (p, q, unit) => p.some((e) => off(...e, ...q) * unit < TOUCH) || q.some((e) => off(...e, ...p) * unit < TOUCH);
/** Whether two lines run different ways, as at a corner. */
function atAngle([[a, b], [c, d]], [[e, f], [g, h]]) {
  const l = Math.hypot(c - a, d - b) * Math.hypot(g - e, h - f);
  return Math.abs((c - a) * (g - e) + (d - b) * (h - f)) < 0.8 * l;
}
/**
 * Whether a part of a wall belongs to something: one that stands alone in the open, along no corner and
 * beside no gate, encloses nothing and looks forgotten. A part is { line, wall }, a gate one without `wall`,
 * and `beside(part)` lists those that touch it. Goes from one to the next only until that is clear.
 */
function belongs(part, beside, unit) {
  const all = new Set([part]);
  let metres = 0,
    turns = false;
  for (const own of all) {
    const { line, wall } = own;
    if (wall) metres += Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]) * unit;
    turns ||= !wall || [...all].some((o) => atAngle(o.line, line));
    if (turns && metres >= ENCLOSES) return true;
    for (const next of beside(own)) all.add(next);
  }
  return false;
}
/** Of the parts of walls, those that belong to something. `gates` are lines like them. For a few of them, as all are held against all. */
export function enclosing(pieces, gates, unit) {
  const all = [...pieces.map((line) => ({ line, wall: true })), ...gates.map((line) => ({ line }))],
    beside = ({ line }) => all.filter((o) => touching(line, o.line, unit));
  return new Set(all.filter((part) => belongs(part, beside, unit)).map(({ line }) => line));
}

const trace = (ctx, p, close = true) => {
  p.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
  if (close) ctx.closePath();
};
/**
 * Paint the plots that meet `rect` [x, z, width, depth] on a context scaled to map units. With
 * `bare` that tone covers them all, for yard-cover.js. Only those that are `seen(plot)` have a floor of
 * their own, as in a block of cement all is one.
 */
export function paintHomePlots(ctx, plots, [x, z, w, d], { unit, bare = null, seen = () => true }) {
  const list = plots.near([x, x + w, z, z + d]),
    floors = bare ? list : list.filter(seen);
  if (!list.length) return;
  ctx.save();
  ctx.lineJoin = "round";
  plotTones.yard.forEach((tone, k) => {
    ctx.beginPath();
    for (const o of floors) if (o.tone === k) trace(ctx, o.floor);
    ctx.fillStyle = bare ?? tone;
    ctx.fill("nonzero");
  });
  if (!bare) {
    ctx.beginPath();
    for (const o of list) if (o.bed) trace(ctx, o.bed);
    ctx.fillStyle = plotTones.bed;
    ctx.fill("nonzero");
  }
  ctx.restore();
}

/**
 * The walls and gates of the plots whose house has its first corner in `rect`. `free(x, z,
 * metres)` tells where nothing else stands. Returns the `trees` in their yards, as [x, z, radius,
 * tint, stand] for grove() in region.js, and the `cars`, for car-fleet.js.
 */
export function addHomeWalls(batch, plots, [x, z, w, d], { ground, unit, vertical, free = () => true }) {
  const SOLID = -1,
    thick = 0.11 / unit;
  const trees = [],
    cars = [];
  /** An upright slab from a to b that follows the ground. */
  function slab(a, b, half, low, high, color, lid) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      [nx, nz] = [(b[1] - a[1]) / l, (a[0] - b[0]) / l],
      [ya, yb] = [ground(...a), ground(...b)],
      at = ([u, v], way) => [u + nx * half * way, v + nz * half * way];
    for (const way of [1, -1]) {
      const [p, q] = way > 0 ? [a, b] : [b, a],
        [yp, yq] = way > 0 ? [ya, yb] : [yb, ya],
        [px, pz] = at(p, way),
        [qx, qz] = at(q, way),
        first = batch.push(px, yp + low * vertical, pz, nx * way, 0, nz * way, color, 0, 0, SOLID);
      batch.push(px, yp + high * vertical, pz, nx * way, 0, nz * way, color, 0, 0, SOLID);
      batch.push(qx, yq + high * vertical, qz, nx * way, 0, nz * way, color, 0, 0, SOLID);
      batch.push(qx, yq + low * vertical, qz, nx * way, 0, nz * way, color, 0, 0, SOLID);
      batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const top = [at(a, 1), at(b, 1), at(b, -1), at(a, -1)].map(([u, v], i) =>
      batch.push(u, (i === 0 || i === 3 ? ya : yb) + high * vertical, v, 0, 1, 0, lid, 0, 0, SOLID));
    batch.index.push(top[0], top[2], top[1], top[0], top[3], top[2]);
  }
  const stands = remembered(({ b, line: [p, q], wall }) => !b.shop && (!wall || [0.1, 0.5, 0.9].every((t) => free(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, WALL)))),
    // With all that a wall goes on to, wherever that is, so that two tiles never tell another thing of it.
    beside = (part) => plots.beside(part).filter(stands),
    shut = remembered((plot) => plots.shut(plot, stands)),
    // A wall between two yards stays if it closes either of them.
    closes = (plot, { line }) => shut(plot) || plots.near(boxOf(line, CLOSE / unit)).some((o) => o !== plot && !o.terrace && shut(o) && [0.2, 0.5, 0.8].every((t) =>
      Math.min(...o.outline.map((q, i) => off(line[0][0] + (line[1][0] - line[0][0]) * t, line[0][1] + (line[1][1] - line[0][1]) * t, q, o.outline[(i + 1) % 4]))) * unit < CLOSE));
  for (const plot of plots.near([x, x + w, z, z + d])) {
    const { b, gate, tree, cars: parked } = plot;
    const [px, pz] = b.p[0];
    if (b.shop || plot.terrace || px < x || px >= x + w || pz < z || pz >= z + d) continue;
    const pick = (list, salt) => list[Math.floor(hash(px, pz, salt) * list.length)],
      color = pick(walls, 21),
      lid = pick(copings, 22),
      high = 1.5 + 0.5 * hash(px, pz, 23);
    let own = 0;
    for (const part of plots.partsOf(plot)) {
      if (!part.wall || !stands(part) || !belongs(part, beside, unit) || !closes(plot, part)) continue;
      const [p, q] = part.line;
      slab(p, q, thick, -0.5, high, color, lid);
      own++;
    }
    if (gate && own && shut(plot) && free((gate[0][0] + gate[1][0]) / 2, (gate[0][1] + gate[1][1]) / 2, 0.6)) {
      const [p, q] = gate;
      slab(p, q, thick * 0.5, 0.05, 1.95, pick(gates, 24), lid);
      slab(p, q, thick * 4.5, 2.1, 2.28, lid, lid);
    }
    if (tree && free(tree[0], tree[1], 1)) trees.push([...tree, hash(px, pz, 25), hash(px, pz, 26)]);
    for (const { x: u, z: v, ux, uz, look } of parked) {
      const y = [-2, 2].map((s) => ground(u + (ux * s) / unit, v + (uz * s) / unit));
      // Nobody parks on a steep yard.
      if (Math.abs(y[1] - y[0]) > 0.35 * vertical || !free(u, v, 1.6)) continue;
      cars.push({ x: u, z: v, y: Math.max(...y), ux, uz, rise: 0, lean: 0, size: 1, look });
    }
  }
  return { trees, cars };
}
