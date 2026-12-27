// Where a pedestrian of the regional map can stand. Pure geometry, without a scene:
// the streets of the map with their pavements, less its buildings.
import { walkwayHeight } from "./sidewalk-profile.js";
import { isMajor } from "./road-flow.js";
import { pavementOf } from "./road-metres.js";

export const METRES = 150; // per unit of the map
export const VERTICAL = 1.65 / METRES; // heights are exaggerated, see region.js
const CELL = 1; // units
const STRIDE = 0.5 / METRES; // longest move between two checks
const WALL = 0.6 / METRES; // kept free before a wall
const STEP = 0.032; // units up or down at once; decks may end 0.02 high
// Units beside a deck that still count as before its end: pavements are wider than it.
const ENTRY = 8 / METRES;
// Units behind the end of a deck within which one gets onto it from the ground. Further on
// it has climbed, and the round end of a street would lead up its side.
const ENTRY_DEPTH = 1 / METRES;
// Who walks along the deck, by this cosine, on the outer edge of the pavement follows that
// round end up to the deck. It is reached where the two outlines meet, see `reach`.
const ALIGNED = 0.8;
/** Height of the arch of a bridge for its length: it begins with a slope of 3 %. */
export const ARCH = 0.016;
const closed = new Set(["motorway", "rail", "runway"]);
// Added to the distance when choosing a place to start, in units.
const reluctance = { path: 0.2, service: 0.08, trunk: 0.4 };
const OBSCURED = 0.5; // the same for a place with something right before it
const AMONG_CARS = 2; // and for one on the carriageway of a street with pavements
// Directions tried in turn, so that a walker slides along whatever is in the way.
const turns = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.35, -1.35];

// What sidewalk-profile.js has to know around a place. The other half of a divided road
// lies up to 32 m away, and a crossing lowers the kerb across the whole street.
const KERB_REACH = 40 / METRES,
  RAMP_REACH = 30 / METRES;
const NONE = []; // always the same list, as profiles are kept by their lists

// Read with the module, so that they are there before anybody starts to walk. The
// close-ups of the streets use the same file.
let known = null;
import("#town/streets.json").then(
  (m) => (known = m.default.crossings),
  () => {}, // without them a walk stays level, rather than step up at every ramp
);

/**
 * Which way is across a drawn bridge at each of its points, to its right. Decks that go on
 * into each other share this at their joint, by `before` and `after` of flyover-grade.js.
 */
export function deckNormals({ p, before, after }) {
  return p.map((_, i) => {
    const q = p[i - 1] ?? before ?? p[0],
      r = p[i + 1] ?? after ?? p.at(-1);
    const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
    return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l];
  });
}
/**
 * Height of a drawn bridge at each point, for everything that is drawn or walks on it,
 * or null. Flyovers bring the `levels` of flyover-grade.js, and low bridges
 * over water the `seat` of deck-ends.js.
 */
export function deckLevels(road, ground) {
  const { p, w, bridge, kind, levels } = road;
  if (levels ?? road.seat) return levels ?? road.seat;
  if (!bridge || (w < 6 && !isMajor(road)) || kind === "runway") return null;
  let length = 0;
  const at = p.map((q, i) =>
    i ? (length += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1])) : 0,
  );
  if (length < 0.08) return null;
  const a = ground(...p[0]),
    b = ground(...p.at(-1)),
    line = (s) => a + ((b - a) * s) / length,
    arch = Math.min(0.035, length * ARCH);
  // A train climbs no hump: its bridge runs straight on, just high enough for the banks below it.
  if (kind === "rail") {
    let over = 0;
    p.slice(1).forEach((q, i) => {
      const [x, z] = p[i],
        l = at[i + 1] - at[i],
        [nx, nz] = [((z - q[1]) / l) * (w / 2 / METRES), ((q[0] - x) / l) * (w / 2 / METRES)],
        n = Math.max(1, Math.ceil(l / 0.02));
      for (let k = 0; k <= n; k++)
        for (const side of [-1, 0, 1]) over = Math.max(over, ground(x + ((q[0] - x) * k) / n + nx * side, z + ((q[1] - z) * k) / n + nz * side) - line(at[i] + (l * k) / n));
    });
    return p.map((_, i) => line(at[i]) + over + 0.004);
  }
  return p.map(
    (q, i) =>
      Math.max(ground(...q) + 0.012, line(at[i]) + 0.02) +
      arch * Math.sin((Math.PI * at[i]) / length),
  );
}
/**
 * Both edges of a drawn bridge at each point: [x, z] on the right, [x, z] on the left, and the
 * heights there. Where it comes down on sloping ground, one lies higher. They are `half` units
 * from its middle, or where deck-edges.js has put them.
 */
export const deckEdges = ({ p, banks, sides }, levels, across, half) =>
  p.map(([x, z], i) => {
    const [nx, nz] = across[i],
      [r, l] = [0, 1].map((k) => (sides ? sides[i][k][0] / METRES : half)),
      bank = banks?.[i] ?? 0;
    return [x + nx * r, z + nz * r, x - nx * l, z - nz * l, levels[i] + bank * r, levels[i] - bank * l];
  });

/** All drawn bridges of a map with their heights, without the ramps that lead below the land. */
export function decksOf(map, ground) {
  const decks = new Map();
  for (const road of map.roads) {
    if (road.sunk) continue;
    const levels = deckLevels(road, ground);
    if (levels) decks.set(road, levels);
  }
  return decks;
}

function hitsBuilding(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[j],
      [bx, bz] = p[i];
    if (bz > z !== az > z && x < ((ax - bx) * (z - bz)) / (az - bz) + bx)
      inside = !inside;
    const dx = bx - ax,
      dz = bz - az;
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
    );
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < WALL) return true;
  }
  return inside;
}

/**
 * `map` holds the roads and buildings of loadRegion(). Models that the map does not
 * list are asked for separately: `solid(from, x, z)` tells whether one stands
 * between two points, and `covered(x, z, floor)` whether one stands on a point.
 * `obscured(x, z, floor, yaw)` tells whether something blocks the view from there.
 * `crossings` lists the nodes where kerbs are lowered, by default those of the map.
 * Kerbs count only once these are known.
 */
export function createWalkPath(
  map,
  ground,
  { solid = () => false, covered = () => false, obscured = () => false, crossings } = {},
) {
  const roads = new Map(),
    houses = new Map(),
    kerbs = new Map(); // segments in metres, as sidewalk-profile.js takes them
  let ramps = null; // crossings by cell, once they are known
  const key = (i, j) => (i + 1024) * 4096 + j + 1024;
  const cellAt = (cells, x, z) =>
    cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  // Items reach into every cell where they matter, so one cell answers a question.
  function put(cells, item, points, margin) {
    const xs = points.map((q) => q[0]),
      zs = points.map((q) => q[1]);
    const from = (list) => Math.floor((Math.min(...list) - margin) / CELL),
      to = (list) => Math.floor((Math.max(...list) + margin) / CELL);
    for (let i = from(xs); i <= to(xs); i++)
      for (let j = from(zs); j <= to(zs); j++) {
        const k = key(i, j);
        if (cells.has(k)) cells.get(k).push(item);
        else cells.set(k, [item]);
      }
  }
  // Decks know the others that share a point with them, and their ends on the ground.
  const decks = new Map(),
    nodes = new Map(); // points of decks: the decks there, and whether a street joins
  const nodeKey = ([x, z]) => Math.round(x * 1000) + "," + Math.round(z * 1000);
  const open = map.roads.filter(({ sunk }) => !sunk); // nobody walks down into a tunnel
  for (const road of open) {
    const levels = deckLevels(road, ground);
    if (!levels) continue;
    const pavement = pavementOf(road),
      half = (road.w / 2 + (road.walks === undefined ? 0.8 : pavement - 0.3)) / METRES, // off the parapet
      reach = Math.sqrt(Math.max(0, ((road.w / 2 + pavement) / METRES) ** 2 - half ** 2)) + STRIDE;
    const deck = { levels, half, reach, links: new Set(), ends: [] };
    decks.set(road, deck);
    for (const q of road.p) {
      const k = nodeKey(q);
      if (!nodes.has(k)) nodes.set(k, { decks: new Set(), street: false });
      nodes.get(k).decks.add(deck);
    }
  }
  for (const road of open) {
    const { p, w, kind } = road;
    const deck = decks.get(road);
    // Closed roads interrupt a kerb as well. Decks have a floor of their own, and
    // footpaths no kerb. The fields are those of indexStreets() that a profile reads.
    let from = 0; // metres from the start of the road
    for (let i = 1; !deck && kind !== "path" && i < p.length; i++) {
      const [ax, az] = p[i - 1].map((n) => n * METRES),
        [bx, bz] = p[i].map((n) => n * METRES);
      const l = Math.hypot(bx - ax, bz - az);
      if (!l) continue;
      const seg = {
        road, kind, w, ax, az, bx, bz, l, from,
        ux: (bx - ax) / l,
        uz: (bz - az) / l,
      };
      from += l;
      put(kerbs, seg, [p[i - 1], p[i]], w / 2 / METRES + KERB_REACH);
    }
    if (closed.has(kind)) continue;
    if (!deck && nodes.size)
      for (const q of p) {
        const node = nodes.get(nodeKey(q));
        if (node) node.street = true;
      }
        const half = deck ? deck.half : (w / 2 + (kind === "path" ? 0.5 : Math.max(2, pavementOf(road)))) / METRES;
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1],
        [bx, bz] = p[i];
      const l = Math.hypot(bx - ax, bz - az);
      if (!l) continue;
      const seg = {
        ax, az, l, w, kind, half,
        ux: (bx - ax) / l,
        uz: (bz - az) / l,
        deck,
        levels: deck && [deck.levels[i - 1], deck.levels[i]],
        banks: (deck && road.banks?.slice(i - 1, i + 1)) || [0, 0],
        first: i === 1,
        last: i === p.length - 1,
      };
      put(roads, seg, [p[i - 1], p[i]], half);
    }
  }
  for (const [{ p }, deck] of decks) {
    for (const q of p) for (const other of nodes.get(nodeKey(q)).decks) deck.links.add(other);
    for (const [a, b] of [[p[0], p[1]], [p.at(-1), p.at(-2)]]) {
      const node = nodes.get(nodeKey(a));
      // Where only decks meet, the joint may hang above a street.
      if (node.decks.size > 1 && !node.street) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      deck.ends.push({ x: a[0], z: a[1], ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, street: node.street });
    }
  }
  /** Whether a point lies before an end of a deck, where one leaves it for the ground. */
  const atEnd = ({ ends, half }, x, z) =>
    ends.some((e) => {
      const dx = x - e.x,
        dz = z - e.z;
      return dx * e.ux + dz * e.uz <= 1e-9 && Math.hypot(dx, dz) <= half + ENTRY;
    });
  /** Whether one gets onto a deck from the ground at a point, heading for [dx, dz]. */
  const enters = (deck, x, z, [dx, dz]) =>
    deck.ends.some((e) => {
      const px = x - e.x,
        pz = z - e.z;
      const aligned = dx * e.ux + dz * e.uz >= ALIGNED * Math.hypot(dx, dz);
      // Only a street on the ground leads up along the deck; at the map edge none does.
      return (
        px * e.ux + pz * e.uz <= (e.street && aligned ? deck.reach : ENTRY_DEPTH) + 1e-9 &&
        Math.hypot(px, pz) <= deck.half + ENTRY
      );
    });
  for (const { p } of map.buildings) put(houses, p, p, WALL);

  const built = (x, z) => cellAt(houses, x, z).some((p) => hitsBuilding(p, x, z));

  /**
   * Height of the pavement above the carriageway at a point, in units. The lists of a
   * cell never change, so walkwayHeight() makes one profile for each cell visited.
   */
  function kerbAt(x, z) {
    if (!ramps) {
      const nodes = crossings ?? known;
      if (!nodes) return 0;
      ramps = new Map();
      for (const node of nodes) put(ramps, node, [node], RAMP_REACH);
    }
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
    return walkwayHeight(x, z, kerbs.get(k) ?? NONE, ramps.get(k) ?? NONE) * VERTICAL;
  }

  /**
   * The street at a point as { floor, deck }, or null beside the streets. `from` is the
   * height the walker comes from, and `on` the deck, or null for the ground. The ground
   * and a deck only meet at its ends, and decks where they share a point, however low
   * one passes above the other. Of several the highest counts. Without `on` it is the
   * one closest to `from`, and without `from` only streets on the ground count.
   * `heading` is the way the walker wants to go, needed with `on`.
   */
  function surfaceAt(x, z, from, on, heading) {
    let best = null,
      level = null; // of the ground with its kerbs, the same for all streets here
    for (const { ax, az, ux, uz, l, half, deck, levels, banks, first, last } of cellAt(roads, x, z)) {
      if (deck && from === undefined) continue;
      const along = (x - ax) * ux + (z - az) * uz;
      if (deck && ((first && along < 0) || (last && along > l))) continue;
      const t = Math.max(0, Math.min(l, along));
      if (Math.hypot(x - ax - ux * t, z - az - uz * t) > half) continue;
      if (on === null && deck && !enters(deck, x, z, heading)) continue;
      if (on && !(deck ? on.links.has(deck) : atEnd(on, x, z))) continue;
      const y = deck
        ? levels[0] + ((levels[1] - levels[0]) * t) / l +
          (banks[0] + ((banks[1] - banks[0]) * t) / l) * ((z - az) * ux - (x - ax) * uz)
        : (level ??= ground(x, z) + kerbAt(x, z));
      if (from !== undefined && Math.abs(y - from) > STEP) continue;
      const better =
        !best ||
        (on === undefined && from !== undefined
          ? Math.abs(y - from) < Math.abs(best.floor - from)
          : y > best.floor);
      if (better) best = { floor: y, deck: deck ?? null };
    }
    return best;
  }
  /** Height of the street closest to `from`, or of the ground without it, or null. */
  const floorAt = (x, z, from) => surfaceAt(x, z, from)?.floor ?? null;

  function slide(at, dx, dz) {
    const heading = [dx, dz];
    for (const angle of turns) {
      const c = Math.cos(angle),
        s = Math.sin(angle);
      // Only the part of the move that points this way is left.
      const x = at.x + (dx * c - dz * s) * c,
        z = at.z + (dx * s + dz * c) * c;
      const next = surfaceAt(x, z, at.floor, at.deck, heading);
      if (!next || built(x, z) || solid(at, x, z)) continue;
      return { x, z, ...next };
    }
    return null;
  }
  /**
   * Walk from { x, z, floor } as far as the streets allow. The result also tells the
   * `deck` walked on, or null. A place without it is on the street closest to its floor.
   */
  function move(from, dx, dz) {
    const parts = Math.ceil(Math.hypot(dx, dz) / STRIDE);
    let at = from;
    if (parts && at.deck === undefined)
      at = { ...at, deck: surfaceAt(at.x, at.z, at.floor)?.deck ?? null };
    for (let i = 0; i < parts; i++) {
      const next = slide(at, dx / parts, dz / parts);
      if (!next) return i ? at : from; // walk.js sees by `from` that nothing moved
      at = next;
    }
    return at;
  }

  /**
   * Whether a point lies on the carriageway of a street with pavements. Lanes have none, so a walk
   * begins in their middle, but they end in the middle of the street that they lead to.
   */
  const amongCars = (x, z) =>
    cellAt(roads, x, z).some(({ ax, az, ux, uz, l, w, deck }) => {
      if (deck || w < 6) return false;
      const t = Math.max(0, Math.min(l, (x - ax) * ux + (z - az) * uz));
      return Math.hypot(x - ax - ux * t, z - az - uz * t) * METRES < w / 2;
    });

  /**
   * The nearest safe place beside a street as { x, z, floor, yaw }, looking along
   * it, rather the way `yaw` already looks. Null on a map without any.
   */
  function start(x, z, yaw = 0) {
    let best = null;
    function consider(seg) {
      const { ax, az, ux, uz, l, w, kind, deck } = seg;
      if (deck) return;
      const nearest = Math.max(0, Math.min(l, (x - ax) * ux + (z - az) * uz));
      const way = -Math.sin(yaw) * ux - Math.cos(yaw) * uz < 0 ? -1 : 1;
      const tx = ux * way,
        tz = uz * way,
        heading = Math.atan2(-tx, -tz);
      const side = w >= 6 ? (w / 2 + 0.6) / METRES : 0;
      for (const shift of [0, 8, -8, 20, -20, 40, -40, 80, -80]) {
        const t = nearest + shift / METRES;
        if (t < 0 || t > l) continue;
        for (const out of side ? [side, -side] : [0]) {
          const px = ax + ux * t - tz * out,
            pz = az + uz * t + tx * out;
          let cost = Math.hypot(px - x, pz - z) + (reluctance[kind] ?? 0);
          if (best && cost >= best.cost) continue;
          const floor = floorAt(px, pz);
          if (floor === null || built(px, pz) || covered(px, pz, floor)) continue;
          if (amongCars(px, pz)) cost += AMONG_CARS;
          if (obscured(px, pz, floor, heading)) cost += OBSCURED;
          if (best && cost >= best.cost) continue;
          best = { x: px, z: pz, floor, yaw: heading, cost };
        }
      }
    }
    const ci = Math.floor(x / CELL),
      cj = Math.floor(z / CELL);
    // Everything beyond ring r is at least r cells away.
    for (let r = 0; r < 400 && !(best && best.cost <= (r - 1) * CELL); r++)
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j += Math.abs(i) === r ? 1 : 2 * r || 1)
          for (const seg of roads.get(key(ci + i, cj + j)) ?? []) consider(seg);
    if (!best) return null;
    const { cost, ...place } = best;
    return place;
  }

  return { floorAt, built, move, start };
}
