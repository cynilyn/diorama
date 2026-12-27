// The wide grounds of works and campuses on the regional map, which the map leaves empty
// between their buildings: slabs of concrete, stains of traffic and staff car parks near the
// buildings, grass further out. All of it is invented, but it keeps clear of every mapped
// building, road and stream, and a car park is only there if the map has none on the site, a car
// can get to it from a mapped road and a building is near. Everything lies in the grid of the
// site. Painted into the terrain textures of region.js, below the lots of lot-surface.js. Lengths
// are in metres unless noted.
// The ground shader takes tones for water whose blue exceeds red by 0.1 in linear light.

import { boxOf, createIndex, createKerbs, gap, inside, meets, signedArea } from "./block-paving.js";
import { createKeepOff } from "./car-park-rules.js";
import { fieldAngle } from "./land-detail.js";
import { createParkedNearby } from "./mapped-parks.js";
import { softOutlines } from "./soft-outline.js";
import { european } from "./theme.js";

export const worksKinds = new Set(["industrial", "school", "hospital"]);
/**
 * Square metres from which a school or a hospital is a campus, with car parks of its own. A smaller
 * school has lawns in finer steps and no car park, and a smaller hospital keeps its plain ground.
 */
const CAMPUS = 60000;
export const worksTones = {
  joint: "#8d887c",
  dark: "#98948a",
  light: "#d3cec1",
  asphalt: "#858b8d",
  kerb: "#d5d1c6",
  bay: "#e8e6de",
  island: "#4f7f3b",
  lawn: "#568440",
  meadow: "#879d5d", // as the open country of region.js
};
const EARTH = { cinders: "#7d776c", worn: "#d9cba6" }; // of the works of an old European town
/** One field of the site's grid, which holds a car park of two double rows or none. */
export const FIELD = [64, 48];
const SLAB = 16, // a slab of concrete with one tone, a quarter of a field
  FINE = 8, // the same at a smaller school
  LOT = [54, 38], // a car park
  RISE = 5.5, // from one corner of it to another, at most
  STALL = 5,
  BAY = 5, // two cars, as on the other car parks
  AISLE = 6,
  WALL = 15, // clear of buildings, whose own yards are 13 m wide
  HALF = 2 * STALL + AISLE, // the depth of a car park of a single double row
  KERB = 5, // clear of roads and streams
  DRIVE = 3, // half of the way to a car park
  LONGEST = 45, // from a road, or from the car park before it
  SERVES = 150; // on foot to a building, as nobody parks on an empty site
/** Share of the groups of fields with car parks, and of the fields in such a group. */
const GROUPS = european ? 0 : 0.55, // hands of old came on foot
  FULL = 0.8;
/**
 * Metres around the buildings that are paved, by the kind of the site. Lorries need all of a yard,
 * but the ground of a campus is green right up to its houses. What lies further out is grass, as
 * nobody lays concrete where nothing stands. A cell of the grid is one or the other, and the
 * grass is painted with an even border instead of the steps of its cells.
 */
const PAVED = { industrial: 45, school: 9, hospital: 9 };
const PATCH = 4; // cells of grass at least, as nobody mows a spot
const SEAM = 0.002; // units that a cut of the map may stray from an axis

function hash(x, z, salt) {
  let n = Math.imul(Math.round(x) + salt, 374761393) + Math.imul(Math.round(z), 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The grid of a site: its angle and what turns a point of the map to metres in it, and back. */
export function siteGrid(rings, unit, angle = fieldAngle(rings)) {
  const c = Math.cos(angle) * unit,
    s = Math.sin(angle) * unit;
  return {
    angle,
    to: ([x, z]) => [x * c + z * s, z * c - x * s],
    from: ([u, v]) => [(u * c - v * s) / unit ** 2, (v * c + u * s) / unit ** 2],
  };
}

/**
 * The angle for each of `list`, as [ring, ...holes]. The map cuts large areas along both of its
 * axes. Pieces that share such a cut are one site, whose largest piece gives the angle.
 */
export function siteAngles(list) {
  const root = list.map((_, i) => i),
    find = (i) => (root[i] === i ? i : (root[i] = find(root[i]))),
    size = list.map(([ring]) => Math.abs(signedArea(ring))),
    cuts = new Map(); // by the line that they lie on
  list.forEach(([ring], i) =>
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % ring.length];
      for (const axis of [0, 1]) {
        if (Math.abs(a[axis] - b[axis]) > SEAM) continue;
        const key = `${axis} ${Math.round(a[axis] / SEAM / 2)}`,
          from = Math.min(a[1 - axis], b[1 - axis]),
          to = Math.max(a[1 - axis], b[1 - axis]);
        if (to - from < SEAM) continue;
        const line = cuts.get(key) ?? [];
        for (const o of line) if (Math.min(to, o.to) - Math.max(from, o.from) > SEAM) root[find(i)] = find(o.i);
        cuts.set(key, [...line, { i, from, to }]);
      }
    }),
  );
  const largest = new Map();
  list.forEach((_, i) => {
    const r = find(i);
    if (!(size[largest.get(r)] >= size[i])) largest.set(r, i);
  });
  return list.map((_, i) => fieldAngle(list[largest.get(find(i))]));
}

/** The fields of a grid that a box of the map may meet, as [i, j]. */
function* fieldsIn([x0, x1, z0, z1], to, [wide, deep]) {
  const [u0, u1, v0, v1] = boxOf([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(to));
  for (let i = Math.floor(u0 / wide); i <= Math.floor(u1 / wide); i++)
    for (let j = Math.floor(v0 / deep); j <= Math.floor(v1 / deep); j++) yield [i, j];
}

const cellKey = (i, j) => (i + 32768) * 65536 + j + 32768;
/**
 * Tells of a cell (i, j) of a grid of `slab` metres whether it lies further than `reach` from all
 * `buildings`. Only holds for the cells of the site with the outline `ring`.
 */
function openGround(grid, ring, buildings, reach, slab) {
  const paved = new Set(),
    far = reach + slab / 2,
    [s0, s1, t0, t1] = boxOf(ring.map(grid.to), slab);
  for (const p of buildings) {
    const wall = p.map(grid.to),
      around = boxOf(wall, far),
      [u0, u1, v0, v1] = [Math.max(around[0], s0), Math.min(around[1], s1), Math.max(around[2], t0), Math.min(around[3], t1)];
    for (let i = Math.floor(u0 / slab); i <= Math.floor(u1 / slab); i++)
      for (let j = Math.floor(v0 / slab); j <= Math.floor(v1 / slab); j++) {
        const middle = [(i + 0.5) * slab, (j + 0.5) * slab];
        if (paved.has(cellKey(i, j))) continue;
        if (inside([wall], middle) || wall.some((a, k) => gap(middle, middle, a, wall[(k + 1) % wall.length]) < far))
          paved.add(cellKey(i, j));
      }
  }
  return (i, j) => !paved.has(cellKey(i, j));
}

/**
 * The sites of a map as { kind, rings, box, grid, slab, parks, drives, open, above }, the last the
 * outlines of mapped areas that cover parts of the site. Cells of the grid, of `slab` metres, for
 * which `open(i, j)` holds are grass. Drives are the outlines of the ways that lead to the car parks, from a road or
 * from one to the next. Car parks have an `outline`, `marks` between two stalls each and
 * `islands`, in units of the map. `height(x, z)` is that of the ground in metres and
 * `taken(box, outline)` tells what else keeps them out.
 */
export function planWorks(
  { areas, roads, buildings, streams = [], parks: known, footings = [], ranges = [] }, { unit, height = () => 0, taken = () => false },
) {
  const others = createIndex(),
    // Chimneys, pylons and driving ranges are in the way as walls are.
    walled = [...(known ?? []), { ground: [...footings, ...ranges].map(({ p }) => p) }],
    blocked = createKeepOff({ roads, streams, buildings, parks: walled }, unit),
    crossed = createKeepOff({ roads: roads.filter(({ kind }) => kind === "rail"), streams, buildings, parks: walled }, unit),
    { facing } = createKerbs(roads, streams, unit),
    parked = createParkedNearby(known ?? [], unit),
    doors = createIndex();
  for (const { p } of buildings) doors.add(boxOf(p, SERVES / unit), p);
  /** Whether a building is within reach of a car park. */
  const serves = (outline) => {
    const middle = [0, 1].map((k) => (outline[0][k] + outline[2][k]) / 2);
    return [...doors.near(boxOf([middle]))].some((p) =>
      p.some((a, i) => gap(middle, middle, a, p[(i + 1) % p.length]) * unit <= SERVES));
  };
  const isLarge = ({ kind, rings }) => kind === "industrial" || Math.abs(signedArea(rings[0])) * unit * unit > CAMPUS;
  const isSite = (area) => worksKinds.has(area.kind) && (area.kind === "school" || isLarge(area));
  areas.forEach(({ rings }, order) => {
    const box = boxOf(rings[0]);
    others.add(box, { rings, order, box });
  });

  const walls = createIndex();
  for (const { p } of buildings) walls.add(boxOf(p), p);
  const site = (area, order, angle) => {
    const { kind, rings } = area,
      large = isLarge(area),
      slab = large ? SLAB : FINE,
      box = boxOf(rings[0]),
      // Lawns, pitches and all else that the map draws on top of the site.
      above = [...others.near(box)].filter((o) =>
        o.order > order && o.box[0] < box[1] && o.box[1] > box[0] && o.box[2] < box[3] && o.box[3] > box[2]),
      grid = siteGrid(rings, unit, angle),
      borders = rings.flatMap((ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]])),
      parks = [],
      open = openGround(grid, rings[0], [...walls.near(boxOf(rings[0], PAVED[kind] / unit))], PAVED[kind], slab);
    /** A rectangle of the grid around (u, v), as [half its width, half its depth], if it fits. */
    function place([u, v], [wide, deep], rise) {
      const at = (s, t) => grid.from([u + s, v + t]),
        outline = [at(-wide, -deep), at(wide, -deep), at(wide, deep), at(-wide, deep)],
        near = boxOf(outline);
      if (!outline.every((q) => inside(rings, q))) return null;
      const levels = [...outline, at(0, 0)].map((q) => height(...q));
      if (Math.max(...levels) - Math.min(...levels) > rise) return null;
      const edges = outline.map((a, k) => [a, outline[(k + 1) % 4]]);
      const clear = (a, b, metres) => edges.every(([c, d]) => gap(a, b, c, d) * unit >= metres);
      if (!borders.every(([a, b]) => clear(a, b, KERB))) return null;
      if (blocked(outline, { wall: WALL, way: KERB })) return null;
      if (above.some((o) => meets(outline, o.rings[0], 1 / unit)) || taken(near, outline)) return null;
      return { box: near, outline, at, span: [u - wide, u + wide, v - deep, v + deep] };
    }
    /** Stalls that start at `rows`, each STALL deep, and planted `islands` along the middle. */
    function lot({ box, outline, at, span }, wide, rows, middle) {
      const marks = rows.flatMap((from) => {
        const line = [];
        for (let s = -wide + 2; s <= wide - 2 + 1e-6; s += BAY) line.push([at(s, from), at(s, from + STALL)]);
        return line;
      });
      parks.push({ box, outline, span, marks, islands: middle ? [[at(-wide + 1.2, 0), at(wide - 1.2, 0)]] : [] });
    }
    const [wide, deep] = LOT.map((l) => l / 2),
      row = STALL + AISLE,
      first = -(2 * row + STALL) / 2 - STALL / 2;
    // Where the map tells of a car park, the site has the ones that it tells of.
    for (const [i, j] of large && !parked(rings[0], -1) ? fieldsIn(box, grid.to, FIELD) : []) {
      const middle = [(i + 0.5) * FIELD[0], (j + 0.5) * FIELD[1]];
      // Car parks gather in groups of two by two fields.
      if (hash(i >> 1, j >> 1, 7) >= GROUPS || hash(i, j, 11) >= FULL) continue;
      // Two double rows: a stall, the aisle, two stalls back to back, the aisle, a stall.
      const whole = place(middle, [wide, deep], RISE);
      if (whole) {
        lot(whole, wide, [first, first + row, first + row + STALL, first + 2 * row + STALL], true);
        continue;
      }
      // Where that does not fit, one aisle between two rows may, on either half of the field.
      const halves = [-1, 1].flatMap((side) => [0, -1, 1].flatMap((shift) => {
        const w = shift ? wide / 2 : wide,
          half = place([middle[0] + shift * (wide / 2 + 1), middle[1] + side * (FIELD[1] / 4)], [w, HALF / 2 + 1], RISE * 0.6);
        return half ? [{ half, w, side, shift }] : [];
      }));
      // The long one first, and the two short ones only without it.
      for (const { half, w } of halves.filter(({ side, shift }) => !shift || !halves.some((o) => o.side === side && !o.shift)))
        lot(half, w, [-HALF / 2, AISLE / 2], false);
    }
    const { reached, drives } = connect(parks.filter(({ outline }) => serves(outline)), grid, above);
    return {
      kind, rings, box, grid, slab, drives, open, above: above.map((o) => o.rings),
      parks: reached.map(({ span, ...park }) => park),
    };
  };
  /** The car parks that a car can reach, and the ways there: from a road, or through another one. */
  function connect(parks, grid, above) {
    const drives = [],
      open = new Set(parks);
    const strip = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(grid.from);
    const clear = (outline, own) =>
      !crossed(outline) && !above.some((o) => meets(outline, o.rings[0], 0.5 / unit)) &&
      !parks.some((o) => !own.includes(o) && meets(outline, o.outline, 0.5 / unit));
    const origin = grid.from([0, 0]);
    for (const park of parks) {
      const [u0, u1, v0, v1] = park.span;
      let best = null;
      for (const [along, end, way] of [[1, u0, -1], [1, u1, 1], [0, v0, -1], [0, v1, 1]]) {
        const [from, to] = along ? [v0, v1] : [u0, u1],
          put = (s, t) => (along ? [t, s] : [s, t]),
          ahead = grid.from(put(0, way)),
          n = [0, 1].map((k) => (ahead[k] - origin[k]) * unit);
        for (const share of [0.5, 0.2, 0.8]) {
          const s = from + (to - from) * share,
            d = facing(grid.from(put(s, end)), n, LONGEST);
          if (d === null || (best && best.d <= d)) continue;
          const [near, far] = [end, end + way * d].sort((a, b) => a - b),
            drive = along ? strip(near, far, s - DRIVE, s + DRIVE) : strip(s - DRIVE, s + DRIVE, near, far);
          if (clear(drive, [park])) best = { d, drive };
        }
      }
      if (!best) continue;
      drives.push(best.drive);
      open.delete(park);
    }
    // Then from those to the next ones, for as long as there are any.
    const reached = parks.filter((park) => !open.has(park));
    for (let i = 0; i < reached.length; i++)
      for (const next of open) {
        const [a, b] = [reached[i].span, next.span];
        const drive = [0, 2].map((k) => {
          const o = 2 - k,
            from = Math.max(a[o], b[o]),
            to = Math.min(a[o + 1], b[o + 1]),
            near = Math.min(a[k + 1], b[k + 1]),
            far = Math.max(a[k], b[k]),
            s = (from + to) / 2;
          if (to - from < 2 * DRIVE || far - near > LONGEST || far < near) return null;
          return k ? strip(s - DRIVE, s + DRIVE, near, far) : strip(near, far, s - DRIVE, s + DRIVE);
        }).find((shape) => shape && clear(shape, [reached[i], next]));
        if (!drive) continue;
        drives.push(drive);
        open.delete(next);
        reached.push(next);
      }
    return { reached, drives };
  }
  const found = areas.flatMap((area, order) => (isSite(area) ? [{ area, order }] : [])),
    angles = siteAngles(found.map(({ area }) => area.rings));
  return found.map(({ area, order }, i) => site(area, order, angles[i]));
}

const overlap = (b, x, z, w, d) => b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z;
const BATCH = 400; // outlines in one path

/** The car parks of planned sites that meet `rect`, for carParks() of car-fleet.js. */
export const worksParks = (sites, [x, z, w, d]) =>
  sites.flatMap(({ box, parks }) =>
    overlap(box, x, z, w, d) ? parks.filter((o) => overlap(o.box, x, z, w, d)) : []);

const grown = new WeakMap(); // the grass of each site, which every texture that it meets asks for
/** The borders of the grass of a site as { ring, box }, in units of the map. Holes among them. */
export function worksGrass(site) {
  if (!grown.has(site)) {
    const { grid, slab, open, rings } = site,
      // A little more than the site, so that its border cuts the grass and not the other way.
      cells = boxOf(rings[0].map(grid.to), 2 * slab).map((v) => Math.floor(v / slab));
    grown.set(site, softOutlines(open, cells, PATCH).map((loop) => {
      const ring = loop.map(([i, j]) => grid.from([i * slab, j * slab]));
      return { ring, box: boxOf(ring) };
    }));
  }
  return grown.get(site);
}

/** Whether a place on the ground of a site is that grass. Its borders reach over those of the site. */
export const onWorksGrass = (site, x, z) =>
  inside(site.rings, [x, z]) &&
  worksGrass(site).filter(({ ring, box: b }) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && inside([ring], [x, z])).length % 2 === 1;

/**
 * Paint the sites that meet `rect` on a context scaled to map units, on top of their land. With
 * a tone for `bare`, that is all they get below their car parks and the grass of a campus, see
 * yard-cover.js. `grain(kind)` works the detail of such land into the path of the grass.
 */
export function paintWorks(ctx, sites, { rect: [x, z, w, d], unit, detailed, bare = null, grain }) {
  const trace = (ring, close = true) => {
    ring.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
    if (close) ctx.closePath();
  };
  function stroke(tone, metres, lines, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = tone;
    ctx.lineWidth = metres / unit;
    for (let n = 0; n < lines.length; n += BATCH) {
      ctx.beginPath();
      for (const line of lines.slice(n, n + BATCH)) trace(line, false);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  for (const site of sites) {
    const { kind, rings, box, grid, slab, parks, drives, open, above } = site;
    if (!overlap(box, x, z, w, d)) continue;
    ctx.save();
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";
    const pave = () => {
      if (!drives.length) return;
      ctx.beginPath();
      for (const drive of drives) trace(drive);
      if (detailed) {
        ctx.strokeStyle = worksTones.kerb;
        ctx.lineWidth = 1.4 / unit;
        ctx.stroke();
      }
      ctx.fillStyle = worksTones.asphalt;
      ctx.fill("nonzero");
    };
    pave(); // a road may run a little outside of the site
    ctx.beginPath();
    rings.forEach((ring) => trace(ring));
    ctx.clip("evenodd");
    for (const area of above) {
      ctx.beginPath();
      trace([[box[0], box[2]], [box[1], box[2]], [box[1], box[3]], [box[0], box[3]]]);
      area.forEach((ring) => trace(ring));
      ctx.clip("evenodd");
    }
    // Only what is both on the site and in view.
    const seen = [Math.max(box[0], x), Math.min(box[1], x + w), Math.max(box[2], z), Math.min(box[3], z + d)],
      joints = [];
    if (bare) {
      ctx.fillStyle = bare;
      ctx.fillRect(seen[0], seen[2], seen[1] - seen[0], seen[3] - seen[2]);
    }
    for (const [i, j] of bare || (european && kind === "industrial") ? [] : fieldsIn(seen, grid.to, [slab, slab])) {
      // Slabs go on below the round corners of the grass.
      if (open(i, j) && open(i - 1, j) && open(i + 1, j) && open(i, j - 1) && open(i, j + 1)) continue;
      const [u, v] = [i * slab, j * slab],
        corners = [[u, v], [u + slab, v], [u + slab, v + slab], [u, v + slab]].map(grid.from);
      // Whole stretches were laid in one go, so tones keep over some slabs.
      const n = 0.65 * hash(i >> 2, j >> 1, 3) + 0.35 * hash(i, j, 5);
      ctx.beginPath();
      trace(corners);
      ctx.globalAlpha = Math.abs(n - 0.5) * 0.62;
      ctx.fillStyle = n < 0.5 ? worksTones.dark : worksTones.light;
      ctx.fill();
      if (detailed) joints.push([corners[3], corners[0], corners[1]]);
    }
    if (european && kind === "industrial" && !bare)
      for (const [i, j] of fieldsIn(seen, grid.to, [slab, slab])) {
        // Earth is no slab, but worn by wheels here and strewn with cinders there.
        const [a, b] = [hash(i, j, 11), hash(i, j, 13)],
          [u, v] = grid.from([(i + a) * slab, (j + b) * slab]);
        ctx.fillStyle = a < 0.5 ? EARTH.cinders : EARTH.worn;
        ctx.globalAlpha = 0.09;
        for (const size of [1, 0.75, 0.5]) {
          ctx.beginPath();
          ctx.ellipse(u, v, ((5 + 6 * b) * size) / unit, ((3 + 4 * a) * size) / unit, grid.angle + 3 * b, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    ctx.globalAlpha = 1;
    if (joints.length) stroke(worksTones.joint, 0.7, joints, 0.4);
    // Nobody plants the empty land of a works, so planting does not get to see it.
    const grass = bare && kind === "industrial" ? [] : worksGrass(site).filter((o) => overlap(o.box, x, z, w, d));
    if (grass.length) {
      ctx.beginPath();
      for (const { ring } of grass) trace(ring);
      ctx.fillStyle = kind === "industrial" ? worksTones.meadow : worksTones.lawn;
      ctx.fill("evenodd");
      grain?.(kind === "industrial" ? "open" : "grass");
      if (detailed) {
        ctx.strokeStyle = worksTones.kerb;
        ctx.lineWidth = 0.7 / unit;
        ctx.stroke();
      }
    }
    // Below the car parks, so that their kerbs do not run across the way.
    pave();
    const lots = parks.filter((o) => overlap(o.box, x, z, w, d));
    for (const { outline } of lots) {
      ctx.beginPath();
      trace(outline);
      if (detailed) {
        ctx.strokeStyle = worksTones.kerb;
        ctx.lineWidth = 1.4 / unit;
        ctx.stroke();
      }
      ctx.fillStyle = worksTones.asphalt;
      ctx.fill();
    }
    if (detailed) {
      stroke(worksTones.bay, 0.5, lots.flatMap(({ marks }) => marks), 0.6);
      stroke(worksTones.island, 1.4, lots.flatMap(({ islands }) => islands));
    }
    ctx.restore();
  }
}
