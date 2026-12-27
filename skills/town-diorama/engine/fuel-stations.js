// Petrol stations: a flat roof on columns above the pumps, a small shop behind it, light concrete up
// to the street and a tall board with the prices. The places are those of the map, and where it has
// a building there, its outline tells how large the roof is and which way it lies. The colours, the
// pumps, the board and which part is the shop are a guess, and nothing on them is that of a brand.

import { Color } from "three";
import { addBar } from "./bars.js";
import { indexBoxes } from "./box-index.js";
import { footprint } from "./building-types.js";
import { crosses, meets, odd, wrap } from "./plan-geometry.js";

const REACH = 45, // metres from the place to its street
  BESIDE = 8, // metres to a building that still is the one of the station
  HOST = { least: 40, most: 1300, high: 16 }, // square metres and metres of such a building
  WIDE = 26, // metres of a roof along its long side at most
  SHOP = { deep: 5.5, wide: 10, high: 4 },
  SIDE = 5, // metres of concrete beside the roof
  FRONT = 14, // and before it at most
  UNDER = 4.7, // metres below the roof
  FASCIA = 0.95,
  GATE = 6, // metres of a way in
  PAVED = 0.0021, // units above the ground, over the pavement
  SIZES = [[18, 10], [16, 9], [14, 8], [12, 7]], // roofs where the map has no building
  SHIFTS = [0, -2, -4, -6, 2],
  MARGIN = 0.2; // map units, the most that something keeps off a station
const STREETS = { trunk: 0, primary: 0, secondary: 0, tertiary: 2, minor: 9, motorway: 14, service: 16 };
const tone = (hex) => new Color(hex),
  tones = (list) => list.map(tone);
const concrete = "#c9c6bc",
  joint = "#b7b3a8";
const white = tone("#eceae4"),
  steel = tone("#dfe0dc"),
  kerb = tone("#dcd8cc"),
  dark = tone("#3c464b"),
  floor = tone("#cbc8be"),
  light = tone("#ffe6b4"),
  glass = tone("#a9b9ba"),
  marks = tones(["#b5483a", "#2f7d6b", "#d2a03a", "#3f6ea0", "#c56a35"]),
  roofs = tones(["#d9dcd9", "#c3cbce", "#e3e1da", "#a9bcc6"]);
const PLAIN = -1,
  LIT = -3, // a lamp, see buildingMaterial()
  GLOW = -4; // what the lamps shine on

const pick = (x, z, salt) => {
  const n = Math.sin(x * 127.1 + z * 311.7 + salt * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

/** The foot of a place on a line, and how far it is. */
function footOn(p, x, z) {
  let best = null;
  for (let i = 1; i < p.length; i++) {
    const [[a, b], [c, d]] = [p[i - 1], p[i]],
      t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1), 0, 1),
      foot = [a + (c - a) * t, b + (d - b) * t],
      far = Math.hypot(x - foot[0], z - foot[1]);
    if (!best || far < best.far) best = { foot, far };
  }
  return best;
}
const wallTo = (p, x, z) => footOn([...p, p[0]], x, z).far;

/**
 * The stations at `places` [x, z]. Each has the `roof`, its `apron` and maybe a `shop` as turned
 * rectangles { x, z, c, s, a, b } of plan-geometry.js, whose second direction (-s, c) points to
 * the street, a `sign` [x, z] and the `gates` of retail-driveways.js. `gone` holds the buildings that they stand for and `shops`
 * the outlines of those that they bring. A place in a tall building or without room has none.
 */
export function planStations(places, { roads, buildings, wet = () => false }, unit) {
  const reach = (REACH + 25) / unit,
    sites = places.map(([x, z]) => ({ x, z, box: [x - reach, x + reach, z - reach, z + reach], houses: [], ways: [] })),
    near = indexBoxes(sites);
  const meet = ([a, b, c, d], { box: [e, f, g, h] }) => a < f && b > e && c < h && d > g;
  for (const [list, key] of [[buildings, "houses"], [roads, "ways"]])
    for (const item of list) for (const site of near(item.box)) if (meet(item.box, site)) site[key].push(item);
  const stations = [],
    gone = new Set(),
    shops = [];
  for (const site of sites) {
    const made = settle(site, stations, wet, unit);
    if (!made) continue;
    stations.push(made.station);
    if (made.host) gone.add(made.host);
    if (made.shop) shops.push(made.shop);
  }
  return { stations, gone, shops };
}

function settle({ x, z, houses, ways }, others, wet, unit) {
  const m = (metres) => metres / unit,
    size = (b) => footprint(b.p, unit),
    modest = (b) => b.type !== 1 && !b.known && !b.tunnel && !b.vessel && b.h <= HOST.high && size(b) <= HOST.most;
  const around = houses.filter((b) => odd(b.p, x, z));
  if (around.some((b) => !modest(b))) return null; // it is gone, or in the ground floor
  const host = around[0] ?? houses.filter((b) => modest(b) && size(b) >= HOST.least)
    .map((b) => ({ b, far: wallTo(b.p, x, z) })).filter(({ far }) => far < m(BESIDE)).sort((p, q) => p.far - q.far)[0]?.b;
  const lanes = ways.filter(({ kind, bridge, sunk }) => kind in STREETS && !bridge && !sunk),
    hull = host && wrap(host.p),
    [ox, oz] = host ? [hull.x, hull.z] : [x, z];
  let street = null;
  for (const { p, w, kind } of lanes) {
    const { foot, far } = footOn(p, ox, oz),
      edge = far * unit - w / 2;
    if (edge > REACH || far < 1e-6) continue;
    const worth = edge + STREETS[kind];
    if (!street || worth < street.worth) street = { worth, foot, w, n: [(foot[0] - ox) / far, (foot[1] - oz) / far] };
  }
  if (!street) return null;
  // Toward the street, but square to the walls where there are some.
  let n = street.n;
  if (host) {
    const { c, s } = hull;
    n = [[c, s], [-c, -s], [-s, c], [s, -c]].reduce((best, o) => (o[0] * n[0] + o[1] * n[1] > best[0] * n[0] + best[1] * n[1] ? o : best));
  }
  const [c, s] = [n[1], -n[0]], // so that (-s, c) is n
    /** A rectangle by its ends along the street and toward it, in metres from the middle. */
    rect = (u0, u1, t0, t1) => {
      const [u, t] = [(u0 + u1) / 2, (t0 + t1) / 2];
      return { x: ox + m(u * c - t * s), z: oz + m(u * s + t * c), c, s, a: m(u1 - u0) / 2, b: m(t1 - t0) / 2 };
    },
    to = (q) => [((q[0] - ox) * c + (q[1] - oz) * s) * unit, ((q[1] - oz) * c - (q[0] - ox) * s) * unit],
    edge = to(street.foot)[1] - street.w / 2;
  const onWay = (plot, margin, all) => ways.some(({ p, w, kind, sunk }) => {
    if (sunk || kind === "path" || (!all && kind === "service")) return false;
    return p.some((q, i) => i && meets(plot, ...p[i - 1], ...q, m((kind === "rail" ? Math.max(w, 8) : w) / 2 + margin)));
  });
  const built = (plot) => houses.some((b) => b !== host && (crosses(plot, b.p) || odd(b.p, plot.x, plot.z) || within(plot, ...b.p[0])));
  const open = (plot, margin, all) => !onWay(plot, margin, all) && !built(plot) && !corners(plot).some((q) => wet(...q)) &&
    !others.some((o) => crosses(plot, corners(o.roof), m(2)));

  for (const { roof: r, shop, keep } of layouts(host && { hull, n, size: size(host) }, unit)) {
    const roof = rect(...r);
    if (!open(roof, 0.8)) continue;
    const room = shop?.map((o) => rect(...o)).find((plot) => (keep || open(plot, 0.5, true)) && (keep || !crosses(plot, corners(roof)) || host)),
      back = Math.min(r[2] - SIDE, ...(room ? [to([room.x, room.z])[1] - room.b * unit - 1] : []));
    // Concrete up to the street, behind the roof and beside it, each as far as no other street or
    // house comes: one end after the other moves away from the roof, metre by metre.
    const ends = [...r];
    for (const [k, end] of [[3, clamp(edge, r[3] + 1, r[3] + FRONT)], [2, back], [0, r[0] - SIDE], [1, r[1] + SIDE]])
      for (const way = Math.sign(end - ends[k]); (end - ends[k]) * way > 1e-6;) {
        const next = way * Math.min(way * (ends[k] + way), way * end),
          strip = [...ends];
        [strip[k], strip[k ^ 1]] = [next, ends[k]];
        const plot = rect(...strip);
        if (onWay(plot, 0) || built(plot)) break;
        ends[k] = next;
      }
    const wide = ends.slice(0, 2),
      front = ends[3],
      apron = rect(...ends);
    const board = [[1, 0], [0, 0], [1, 2.5], [0, 2.5]].map(([k, more]) => [k ? r[1] + 2 + more : r[0] - 2 - more, clamp(edge - 3.4, r[3] + 0.6, Math.max(front - 1.2, r[3] + 0.6))])
      .map(([u, t]) => rect(u - 0.9, u + 0.9, t - 0.9, t + 0.9)).find((plot) => !onWay(plot, 0.6, true) && !built(plot));
    // A way in at one end and a way out at the other.
    const end = Math.max(edge - 4.5, r[3]),
      gates = (wide[1] - wide[0] < 17 ? [(wide[0] + wide[1]) / 2] : [wide[0] + GATE / 2 + 1, wide[1] - GATE / 2 - 1])
        .map((u) => ({ ends: [-1, 1].map((way) => corners(rect(u + (way * GATE) / 2, u + (way * GATE) / 2, end, end))[0]), out: n, top: 0.1, lift: PAVED }));
    const fresh = !keep && room;
    return {
      station: {
        x: roof.x, z: roof.z, roof, apron, gates, box: boxAround(apron), sign: board && [board.x, board.z], shop: fresh || null,
        office: keep ? host.p : null, // a building of the map that stays
        mark: marks[Math.floor(pick(x, z, 1) * marks.length)], top: roofs[Math.floor(pick(x, z, 2) * roofs.length)],
      },
      host: keep ? null : host,
      shop: fresh ? { p: corners(room), h: SHOP.high, floors: 1, type: 2, fuel: true } : null,
    };
  }
  return null;
}

/** Ways to divide the ground, the best first: `roof` and places for a `shop` as [u0, u1, t0, t1]. */
function* layouts(host, unit) {
  if (!host) {
    for (const [wide, deep] of SIZES)
      for (const t of SHIFTS) {
        const [w, d] = [wide / 2, deep / 2];
        yield { roof: [-w, w, t - d, t + d], shop: behind(-w, w, t - d) };
      }
    return;
  }
  const { hull, n, size } = host,
    turned = Math.abs(hull.c * n[0] + hull.s * n[1]) > 0.7, // its long side points to the street
    [w, d] = (turned ? [hull.b, hull.a] : [hull.a, hull.b]).map((o) => o * unit);
  if (size < 110) {
    // Too small for a roof, so that it is the shop, and the roof stands before it.
    for (const [wide, deep] of SIZES)
      for (const u of [0, 3, -3, 6, -6]) yield { roof: [u - wide / 2, u + wide / 2, d + 1.2, d + 1.2 + deep], shop: [[-w, w, -d, d]], keep: true };
    return;
  }
  for (const share of [1, 0.8, 0.65])
    for (const t of [0, -2, -4]) {
      const half = Math.min(w * share, WIDE / 2);
      if (d * 2 >= 13) {
        const shop = clamp(0.8 * d, 5, 9),
          deep = Math.min(2 * d - shop + 1, 13) * Math.max(share, 0.75);
        yield { roof: [-half, half, d - deep + t, d + t], shop: [[-Math.min(half, 8), Math.min(half, 8), -d, Math.min(-d + shop, d - deep + t + 1)]] };
      } else {
        const deep = clamp(2 * d, 7, 12);
        yield { roof: [-half, half, d - deep + t, d + t], shop: behind(-half, half, d - deep + t) };
      }
    }
}
const behind = (u0, u1, t) => {
  const { deep, wide } = SHOP,
    middle = (u0 + u1) / 2;
  return [
    [middle - wide / 2, middle + wide / 2, t - 1 - deep, t - 1], [u0, u0 + wide * 0.8, t - 1 - deep, t - 1], [u1 - wide * 0.8, u1, t - 1 - deep, t - 1],
    [u1 + 2, u1 + 2 + deep, t, t + wide * 0.8], [u0 - 2 - deep, u0 - 2, t, t + wide * 0.8],
  ];
};

/** The corners of a rectangle, those before the street last. */
export const corners = ({ x, z, c, s, a, b }) =>
  [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, t]) => [x + u * c - t * s, z + u * s + t * c]);
const within = ({ x, z, c, s, a, b }, u, v, margin = 0) =>
  Math.abs((u - x) * c + (v - z) * s) < a + margin && Math.abs((v - z) * c - (u - x) * s) < b + margin;
function boxAround(plot) {
  const p = corners(plot),
    [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
}
const close = ([a, b, c, d], x, z, r) => x > a - r && x < b + r && z > c - r && z < d + r;

/**
 * Tells whether a place is within `r` map units of a station or its concrete, but for the pavement
 * of the street, where people walk by. It is asked for every plant, car and post of the map.
 */
export function stationCover(stations, unit) {
  const cells = new Map(),
    walk = 3.5 / unit;
  for (const { box: b, roof, apron } of stations) {
    const yard = { ...apron, x: apron.x + (apron.s * walk) / 2, z: apron.z - (apron.c * walk) / 2, b: apron.b - walk / 2 };
    for (let i = Math.floor(b[0] - MARGIN); i <= Math.floor(b[1] + MARGIN); i++)
      for (let k = Math.floor(b[2] - MARGIN); k <= Math.floor(b[3] + MARGIN); k++) {
        const key = i * 65536 + k;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push({ box: b, roof, yard });
      }
  }
  return (x, z, r = 0) => {
    const list = cells.get(Math.floor(x) * 65536 + Math.floor(z));
    if (!list) return false;
    r = Math.min(r, MARGIN);
    return list.some(({ box, roof, yard }) => close(box, x, z, r) && (within(roof, x, z, r) || within(yard, x, z, r)));
  };
}
/** Whether an outline reaches into the concrete of one of them. */
export const meetsStation = (stations, outline) =>
  stations.some(({ apron }) => crosses(apron, outline) || within(apron, ...outline[0]) || odd(outline, apron.x, apron.z));

/** Paints the concrete, with its joints up close, or only in the one colour `bare`. */
export function paintStations(ctx, stations, [x, z, w, d], { unit, detailed, bare }) {
  for (const { box: b, apron } of stations) {
    if (b[0] > x + w || b[1] < x || b[2] > z + d || b[3] < z) continue;
    const p = corners(apron);
    ctx.beginPath();
    p.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    ctx.closePath();
    ctx.fillStyle = bare ?? concrete;
    ctx.fill();
    if (!detailed || bare) continue;
    ctx.beginPath();
    const { c, s, a, b: deep } = apron,
      line = (u0, t0, u1, t1) => {
        ctx.moveTo(apron.x + u0 * c - t0 * s, apron.z + u0 * s + t0 * c);
        ctx.lineTo(apron.x + u1 * c - t1 * s, apron.z + u1 * s + t1 * c);
      };
    for (let u = -a + 4.5 / unit; u < a - 1 / unit; u += 4.5 / unit) line(u, -deep, u, deep);
    for (let t = deep - 4.5 / unit; t > -deep + 1 / unit; t -= 4.5 / unit) line(-a, t, a, t);
    ctx.strokeStyle = joint;
    ctx.lineWidth = 0.12 / unit;
    ctx.stroke();
  }
}

/** The islands with pumps below a roof, as [u, t] in metres, and the cars beside them. */
export function islandsOf({ x, z, roof }, unit) {
  const [w, d] = [roof.a * unit, roof.b * unit],
    rows = d > 4.3 ? [-d * 0.48, d * 0.48] : [0],
    count = Math.max(1, Math.floor((2 * w - 2) / 7.5)),
    islands = [],
    cars = [];
  rows.forEach((t, k) => {
    for (let i = 0; i < count; i++) {
      const u = (i - (count - 1) / 2) * (Math.min(9, (2 * w - 2) / count));
      islands.push([u, t]);
      for (const side of rows.length > 1 ? [k ? 1 : -1, k ? -1 : 1] : [-1, 1]) {
        const n = pick(x + i * 0.37, z + k * 0.71, side + 5),
          at = t + side * 1.95;
        if (n > 0.36 || cars.some(([p, q]) => Math.abs(p - u) < 5.4 && Math.abs(q - at) < 2.2)) continue;
        cars.push([u + (n - 0.18) * 2, at, n < 0.18 ? 1 : -1, (n * 31.7) % 1]);
      }
    }
  });
  const { c, s } = roof,
    place = (u, t) => [roof.x + (u * c - t * s) / unit, roof.z + (u * s + t * c) / unit];
  return { islands, cars: cars.map(([u, t, way, look]) => ({ at: place(u, t), ux: way * c, uz: way * s, look })) };
}

/** Draws the stations whose middle is in a rectangle. Returns the cars at their pumps. */
export function addStations(batch, stations, [x0, z0, w, d], kit) {
  const parked = [];
  for (const o of stations)
    if (o.x >= x0 && o.x < x0 + w && o.z >= z0 && o.z < z0 + d) parked.push(...addStation(batch, o, kit));
  return parked;
}

function addStation(batch, station, { ground, unit, vertical, compact }) {
  const { roof, sign, mark, top } = station,
    { x, z, c, s } = roof,
    [wide, deep] = [roof.a * unit, roof.b * unit],
    plan = (u, t) => [x + (u * c - t * s) / unit, z + (u * s + t * c) / unit],
    land = (u, t) => ground(...plan(u, t)),
    level = Math.max(...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k) => land(i * wide, k * deep)))),
    under = level + UNDER * vertical;
  /** A box by its ends in metres, from `y0` to `y1` in map units. */
  const box = (u0, u1, t0, t1, y0, y1, wall, cap = wall, kind = PLAIN) =>
    batch.add([plan(u0, t0), plan(u1, t0), plan(u1, t1), plan(u0, t1)], y0, y1, (y1 - y0) / vertical, wall, cap, kind);

  // The roof: a white rim with a band of colour, and sheets a little lower within it.
  const lid = under + FASCIA * vertical;
  box(-wide, wide, -deep, deep, under, lid, white, white, GLOW);
  box(-wide - 0.05, wide + 0.05, -deep - 0.05, deep + 0.05, under + 0.22 * vertical, under + 0.66 * vertical, mark, mark, GLOW);
  box(-wide + 0.35, wide - 0.35, -deep + 0.35, deep - 0.35, lid - 0.1 * vertical, lid + 0.04 * vertical, top);
  if (!compact) for (const t of deep > 4.3 ? [-0.45, 0.45] : [0]) box(-wide + 0.35, wide - 0.35, t * deep - 0.18, t * deep + 0.18, lid, lid + 0.14 * vertical, white);

  const { islands, cars } = islandsOf(station, unit),
    foot = (u, t) => land(u, t) - 0.3 * vertical;
  // Columns stand on the outer islands.
  const ends = islands.filter(([u]) => Math.abs(u) === Math.max(...islands.map(([o]) => Math.abs(o))));
  for (const [u, t] of ends.length > 1 ? ends : [[-wide * 0.55, 0], [wide * 0.55, 0]]) {
    const [a, b] = plan(u, t);
    addBar(batch, [a, foot(u, t), b], [a, under, b], 0.42 / unit, steel);
  }
  // Concrete in the light of the lamps, close above the ground.
  const cells = compact ? [2, 1] : [Math.ceil(wide / 2), Math.ceil(deep / 2)],
    first = [];
  for (let i = 0; i <= cells[0]; i++)
    for (let k = 0; k <= cells[1]; k++) {
      const [u, t] = [((2 * i) / cells[0] - 1) * (wide + 0.8), ((2 * k) / cells[1] - 1) * (deep + 0.8)],
        [a, b] = plan(u, t);
      first.push(batch.push(a, ground(a, b) + 0.0014, b, 0, 1, 0, floor, 0, 0, GLOW));
    }
  for (let i = 0; i < cells[0]; i++)
    for (let k = 0; k < cells[1]; k++) {
      const [p, q, r, o] = [[i, k], [i, k + 1], [i + 1, k + 1], [i + 1, k]].map(([g, h]) => first[g * (cells[1] + 1) + h]);
      batch.index.push(p, q, r, p, r, o);
    }
  for (const [u, t] of islands) {
    const y = Math.max(land(u - 1.8, t), land(u + 1.8, t));
    if (!compact) box(u - 2, u + 2, t - 0.55, t + 0.55, foot(u, t), y + 0.16 * vertical, kerb, kerb, GLOW);
    for (const k of compact ? [0] : [-1, 1]) {
      const at = u + k * 0.95;
      box(at - 0.42, at + 0.42, t - 0.27, t + 0.27, y, y + 1.15 * vertical, white, white, GLOW);
      box(at - 0.42, at + 0.42, t - 0.27, t + 0.27, y + 1.15 * vertical, y + 1.9 * vertical, mark, mark, GLOW);
      if (!compact) box(at - 0.27, at + 0.27, t - 0.3, t + 0.3, y + 1.3 * vertical, y + 1.62 * vertical, light, light, LIT);
    }
  }
  if (sign) board();
  if (station.shop) front(station.shop);

  /** The glass front of the shop, which is open at night. */
  function front(shop) {
    const [dx, dz] = [shop.x - x, shop.z - z],
      [u, t] = [(dx * c + dz * s) * unit, (dz * c - dx * s) * unit + shop.b * unit],
      half = shop.a * unit * 0.8,
      y = Math.max(land(u - half, t), land(u + half, t));
    box(u - half, u + half, t - 0.1, t + 0.09, y + 0.15 * vertical, y + 2.7 * vertical, glass, glass, LIT);
    if (compact) return;
    for (let k = 1; k < 4; k++) box(u - half + (k * half) / 2 - 0.06, u - half + (k * half) / 2 + 0.06, t, t + 0.14, y, y + 2.7 * vertical, dark);
    box(u - half - 0.3, u + half + 0.3, t - 0.1, t + 0.35, y + 2.7 * vertical, y + 3.15 * vertical, mark, mark, GLOW);
  }

  /** A board across the pavement, with lit rows where the prices are. */
  function board() {
    const [dx, dz] = [sign[0] - x, sign[1] - z],
      [u, t] = [(dx * c + dz * s) * unit, (dz * c - dx * s) * unit],
      y = land(u, t),
      h = (metres) => y + metres * vertical;
    box(u - 0.22, u + 0.22, t - 0.9, t + 0.9, foot(u, t), h(6.4), white, white, GLOW);
    box(u - 0.26, u + 0.26, t - 0.94, t + 0.94, h(4.9), h(6.5), mark, mark, GLOW);
    box(u - 0.25, u + 0.25, t - 0.78, t + 0.78, h(1.5), h(4.6), dark);
    for (let i = 0; i < 3; i++) box(u - 0.28, u + 0.28, t - 0.5, t + 0.6, h(1.85 + i * 0.95), h(2.35 + i * 0.95), light, light, LIT);
  }
  return cars.flatMap(({ at: [a, b], ux, uz, look }) => {
    const [y0, y1] = [-1.4, 1.4].map((m) => ground(a + (ux * m) / unit, b + (uz * m) / unit)),
      rise = (y1 - y0) / (2.8 / unit);
    return Math.abs(rise) > 0.16 ? [] : [{ x: a, z: b, y: ground(a, b), ux, uz, rise, lean: 0, size: 1, look }];
  });
}

/** What nobody walks through, as obstacles of walk.js. */
export const stationPosts = (stations, ground, unit) => stations.flatMap((station) => {
  const { roof, sign } = station,
    { x, z, c, s } = roof,
    post = (a, b, along, across) => ({ x: a, z: b, y: ground(a, b), ex: c, ez: s, along, across, radius: 0 });
  return [
    ...islandsOf(station, unit).islands.map(([u, t]) => post(x + (u * c - t * s) / unit, z + (u * s + t * c) / unit, 2, 0.55)),
    ...(sign ? [post(...sign, 0.25, 0.95)] : []),
  ];
});
