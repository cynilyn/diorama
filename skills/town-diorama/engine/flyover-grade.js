import { above, atEdge, END, flushAt, halfOf, landing, TOE, twists, walked } from "./deck-ends.js";
import { alike, isMajor, isRamp, travelOf } from "./road-flow.js";
import { ARCH, deckLevels } from "./walk-path.js";
import { indexBoxes } from "./box-index.js";

// Heights of the grade separated roads of the regional map. The map only tells which
// roads are bridges, often by two points, so the profile of a deck is planned here:
// it climbs from the ground at both ends and passes clear above what it crosses.
// Pure geometry. deckLevels() in walk-path.js hands the result to everybody else.

const METRES = 150, // per unit, as in walk-path.js
  VERTICAL = 1.65 / METRES;
/** Metres kept free between a road and the girders of the deck above it. */
export const CLEARANCE = 5.5;
/** Units from the surface of a flyover down to its girders, see flyovers.js. */
export const DECK_DEPTH = 0.035;
/** The same down to the foot of its slim edge beam, see addBridges() in region.js. */
export const EDGE_BEAM = 0.016;
/** Steepest climb that planning adds to the slope of the land, in units per unit. */
export const STEEPEST = 0.09 * 1.65;

const TAPER = 0.24, // units over which the rest is taken off, if no crossing comes first
  SHORT_TAPER = 0.08,
  GROUND_GAP = 0.012, // least height above the ground anywhere
  RISE = 0.035, // the least arch of a deck that crosses something, or a long way
  RAMPED = new Set(["motorway", "trunk", "rail"]); // these climb long before a crossing
/** A shorter bridge has no deck, see deckLevels(). In units. */
export const SHORTEST = 0.08;
const STRAIGHT = 0.7, // part of a ramp before its crest begins to round off
  EFFORT = 1 / (STRAIGHT + (1 - STRAIGHT) / 2); // slope of a ramp of height and length 1
const BLUFF = 0.045, // units; an abutment ends where the deck stands this high
  LONGEST_ABUTMENT = 25 / METRES;
const LOOSE = 0.0015, // units that straight pieces may leave the profile
  FINEST = 6 / METRES, // no piece is halved below this
  APPROACH = 110 / METRES, // climb of an expressway before the first road below it
  PARALLEL = 0.12; // sine; lines that almost run together are lanes that merge
const STREETS = new Set(["primary", "secondary", "tertiary"]), // these climb only as needed
  LEFTOVER = 60 / METRES, // between two decks
  JUNCTION = 12 / METRES, // what passes this close to an end is a junction there
  STREET_GAP = 15 / METRES, // stays on the ground before the next junction or crossing
  // From the middle of a street to where a deck that clears it can begin.
  STREET_CLIMB = ((CLEARANCE * VERTICAL + DECK_DEPTH - END) * EFFORT) / STEEPEST + 7 / METRES;

const BESIDE = 30 / METRES, // both ways of a road lie closer together than this
  STOREY = 5 * VERTICAL, // what lies higher is another storey
  EASE = 0.04 * 1.65, // slope that a deck gets to reach the height of its twin
  OWN = 12 / METRES, // from an end, where a deck keeps its own height
  EVERY = 8 / METRES; // between two places that are compared

/** The same in metres, for those who lay out where a flyover begins. */
export const CLIMB = STREET_CLIMB * METRES;

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const nodeKey = ([x, z]) => Math.round(x * 1000) + "," + Math.round(z * 1000);
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const drawable = (road) =>
  road.bridge && (road.w >= 6 || isMajor(road)) && road.kind !== "runway" && road.kind !== "path";

/** Height of a ramp from 0 to 1: straight first, then rounded into the level part. */
function ramp(t) {
  if (t >= 1) return 1;
  if (t <= STRAIGHT) return Math.max(0, t) * EFFORT;
  return 1 - (EFFORT * (1 - t) ** 2) / (2 * (1 - STRAIGHT));
}

/** Where ab crosses cd: how far along each, and the sine of the angle. */
function crossing(a, b, c, d) {
  const rx = b[0] - a[0],
    rz = b[1] - a[1],
    sx = d[0] - c[0],
    sz = d[1] - c[1];
  const turn = rx * sz - rz * sx;
  if (!turn) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / turn,
    u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / turn;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, sine: Math.abs(turn) / (Math.hypot(rx, rz) * Math.hypot(sx, sz)) };
}

/** Bridges over water that also cross a street or track, and so need headroom. */
export function spansRoad(road, map) {
  const length = road.p.slice(1).reduce((sum, q, i) => sum + distance(road.p[i], q), 0);
  return cutsOf(road, map.roads).some((s) => within(s, length));
}

/** Join bridges that continue each other, so that a deck cut in pieces climbs once. */
export function chainsOf(roads) {
  const nodes = new Map();
  for (const road of roads)
    for (const last of [false, true]) {
      const p = last ? road.p.at(-1) : road.p[0],
        q = last ? road.p.at(-2) : road.p[1],
        l = distance(p, q) || 1,
        end = { road, last, x: (q[0] - p[0]) / l, z: (q[1] - p[1]) / l };
      const k = nodeKey(p);
      if (nodes.has(k)) nodes.get(k).push(end);
      else nodes.set(k, [end]);
    }
  const partner = new Map(); // road -> [the end that joins its start, its end]
  for (const ends of nodes.values()) {
    const pairs = [];
    ends.forEach((a, i) => {
      for (const b of ends.slice(i + 1)) {
        const straight = -(a.x * b.x + a.z * b.z);
        if (a.road !== b.road && straight > 0.5) pairs.push({ a, b, straight });
      }
    });
    const taken = new Set();
    for (const { a, b } of pairs.sort((p, q) => q.straight - p.straight)) {
      if (taken.has(a) || taken.has(b)) continue;
      taken.add(a).add(b);
      for (const [from, to] of [[a, b], [b, a]]) {
        if (!partner.has(from.road)) partner.set(from.road, []);
        partner.get(from.road)[Number(from.last)] = to;
      }
    }
  }
  const used = new Set(),
    chains = [];
  for (const road of roads) {
    if (used.has(road)) continue;
    // Back to the first piece, then forward through all of them.
    let at = { road, back: false };
    const step = ({ road: r, back }, ahead) => {
      const next = partner.get(r)?.[Number(back !== ahead)];
      return next && { road: next.road, back: ahead ? next.last : !next.last };
    };
    const seen = new Set([road]);
    for (let q = step(at, false); q && !seen.has(q.road); q = step(q, false)) {
      seen.add(q.road);
      at = q;
    }
    const pieces = [];
    let length = 0;
    for (let q = at; q && !used.has(q.road); q = step(q, true)) {
      used.add(q.road);
      const own = q.road.p.slice(1).reduce((sum, b, i) => sum + distance(q.road.p[i], b), 0);
      pieces.push({ ...q, from: length, length: own });
      length += own;
    }
    chains.push({ pieces, length });
  }
  return chains;
}

/**
 * A bridge that passes over nothing but a tunnel is a street on the ground: the land lies above
 * the tunnel. `wet` are those over water. Returns how many bridges came down.
 */
export function layFlat(map, tunnels, wet = new Set()) {
  const near = indexBoxes(map.roads),
    below = indexBoxes(tunnels.map((road) => ({ ...road, box: boxOf(road.p) }))),
    streams = indexBoxes(map.streams ?? []);
  let count = 0;
  for (const { pieces } of chainsOf(map.roads.filter((road) => drawable(road) && road.kind !== "rail"))) {
    const own = new Set(pieces.map(({ road }) => road)),
      crosses = (list, counts) => pieces.some(({ road, length }) =>
        cutsOf(road, list(road.box), counts).some((s) => within(s, length)));
    if (pieces.some(({ road }) => wet.has(road)) || !crosses(below, () => true)) continue;
    if (crosses(near, (o) => tall(o) && !own.has(o)) || crosses(streams, () => true)) continue;
    for (const road of own) Object.assign(road, { bridge: false, lowered: true });
    count += own.size;
  }
  return count;
}

/** The box that the rest of the map expects, with its margin of 0.2 units. */
function boxOf(p) {
  const xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2];
}
const meet = (a, b) => a[0] < b[1] && a[1] > b[0] && a[2] < b[3] && a[3] > b[2];
/** Whether something needs headroom: any street or track. */
const tall = ({ kind }) => Boolean(kind) && kind !== "path" && kind !== "runway";
/** Whether s lies between the ends of a deck; a short one crosses streets close to them. */
const within = (s, length) => Math.min(s, length - s) > Math.min(JUNCTION, length / 4);
/** Distances along a road at which others cross it, by default those that need headroom. */
function cutsOf(road, others, counts = tall) {
  const cuts = [];
  for (const o of others) {
    if (o === road || !counts(o) || !meet(o.box, road.box)) continue;
    let from = 0;
    for (let i = 1; i < road.p.length; i++) {
      const l = distance(road.p[i - 1], road.p[i]);
      for (let j = 1; j < o.p.length; j++) {
        const hit = crossing(road.p[i - 1], road.p[i], o.p[j - 1], o.p[j]);
        if (hit && hit.sine >= PARALLEL) cuts.push(from + hit.t * l);
      }
      from += l;
    }
  }
  return cuts;
}

/**
 * A bridge of an expressway is often mapped no longer than the road below is wide. Its
 * approaches climb too, so the nearest part of the road on both sides becomes a deck.
 * The rest stays a road on the ground; new decks go to the end of the list.
 * Larger streets do the same where their bridge is too short to clear the road below, but
 * only on their next piece, and they are down again before anything joins or crosses it.
 */
export function addApproaches(map, bridges) {
  // A road may get shorter below, but never leaves its first box.
  const roadsNear = indexBoxes(map.roads);
  const nodes = new Map(); // how many roads pass each point, and those that end there
  for (const road of map.roads) {
    if (road.kind === "path") continue;
    road.p.forEach((q, i) => {
      const k = nodeKey(q),
        node = nodes.get(k) ?? { count: 0, ends: [] };
      node.count++;
      if (!i || i === road.p.length - 1) node.ends.push(road);
      nodes.set(k, node);
    });
  }
  const added = [];
  for (const { pieces, length } of chainsOf(bridges)) {
    const { kind } = pieces[0].road;
    const street = STREETS.has(kind);
    if (!street && !RAMPED.has(kind)) continue;
    const cuts = pieces
      .flatMap(({ road, back, from, length: l }) =>
        cutsOf(road, roadsNear(road.box), street ? (o) => tall(o) && !o.bridge : tall)
          .map((t) => (back ? from + l - t : from + t)))
      .filter((s) => !street || within(s, length));
    if (!cuts.length) continue;
    for (const last of [false, true]) {
      const { road, back } = last ? pieces.at(-1) : pieces[0];
      let end = back === last ? road.p[0] : road.p.at(-1),
        want = (street ? STREET_CLIMB : APPROACH) - (last ? length - Math.max(...cuts) : Math.min(...cuts)),
        from = road;
      while (want > FINEST) {
        const node = nodes.get(nodeKey(end));
        // Slip roads part and join on the ground.
        if (node.count !== 2 || node.ends.length !== 2) break;
        const next = node.ends.find((o) => o !== from);
        if (!next || next.bridge || !alike(next, pieces[0].road)) break;
        const turned = nodeKey(next.p[0]) !== nodeKey(end),
          p = turned ? [...next.p].reverse() : next.p;
        if (street) {
          const total = p.slice(1).reduce((sum, b, i) => sum + distance(p[i], b), 0),
            before = from,
            hits = cutsOf(next, [...roadsNear(next.box), ...added], (o) => o !== before)
              .map((t) => (turned ? total - t : t));
          want = Math.min(want, Math.min(total, ...hits) - STREET_GAP);
          if (want <= FINEST) break;
        }
        if (kind === "rail") {
          // No train climbs into a flyover above its track.
          const total = p.slice(1).reduce((sum, b, i) => sum + distance(p[i], b), 0),
            above = cutsOf(next, roadsNear(next.box), (o) => o.bridge && o.kind !== "rail" && drawable(o))
              .map((t) => (turned ? total - t : t));
          want = Math.min(want, ...above.map((t) => t - STREET_GAP));
          if (want <= FINEST) break;
        }
        let i = 1,
          l = distance(p[0], p[1]);
        while (i < p.length - 1 && l < want && nodes.get(nodeKey(p[i])).count === 1)
          l += distance(p[i], p[++i]);
        // The deck ends right at the point before, give or take the rounding.
        const step = distance(p[i - 1], p[i]);
        if (i > 1 && l - want > step - 1e-4) {
          l -= step;
          i--;
        }
        const spare = l - want,
          whole = i === p.length - 1 && spare < 2 * FINEST;
        if (whole) {
          Object.assign(next, { bridge: true, lowered: false });
          end = p.at(-1);
          from = next;
          want -= l;
          continue;
        }
        let cut = p[i];
        const own = distance(p[i - 1], p[i]);
        const inner = spare > FINEST / 2 && own - spare > 1e-4;
        if (inner) cut = [0, 1].map((k) => mix(p[i][k], p[i - 1][k], spare / own));
        const climb = [...p.slice(0, i), cut],
          rest = [cut, ...p.slice(inner ? i : i + 1)];
        const box = boxOf(climb);
        added.push({ ...next, bridge: true, lowered: false, approach: true, p: turned ? climb.reverse() : climb, box });
        next.p = turned ? rest.reverse() : rest;
        next.box = boxOf(rest);
        // Its first point has moved, for a deck that comes from the other side.
        const start = nodes.get(nodeKey(end));
        start.ends = start.ends.map((o) => (o === next ? added.at(-1) : o));
        nodes.set(nodeKey(cut), { count: 2, ends: [added.at(-1), next] });
        break;
      }
    }
  }
  map.roads.push(...added);
  return nodes;
}
/**
 * A short stretch that is left between two decks would drop to the ground and climb at
 * once. Unless something joins it, the deck goes on. `nodes` are those of addApproaches().
 */
function closeGaps(map, nodes) {
  for (const road of map.roads) {
    if (road.bridge || road.kind === "path" || !(isMajor(road) || isRamp(road))) continue;
    const length = road.p.slice(1).reduce((sum, b, i) => sum + distance(road.p[i], b), 0);
    if (length > LEFTOVER || road.p.slice(1, -1).some((q) => nodes.get(nodeKey(q))?.count > 1)) continue;
    const between = [road.p[0], road.p.at(-1)].every((q) => {
      const node = nodes.get(nodeKey(q));
      return node?.count === 2 && node.ends.length === 2 &&
        node.ends.some((o) => o !== road && o.bridge && alike(o, road));
    });
    if (between && !cutsOf(road, map.roads, (o) => tall(o) && !o.bridge).length) Object.assign(road, { bridge: true, lowered: false });
  }
}
/** Tell decks that go on into each other, so that their edges meet without a gap. */
function joinDecks(decks) {
  for (const { pieces } of chainsOf(decks))
    pieces.slice(1).forEach((next, i) => {
      const last = pieces[i],
        inner = ({ p }, end) => (end ? p.at(-2) : p[1]);
      last.road[last.back ? "before" : "after"] = inner(next.road, next.back);
      next.road[next.back ? "after" : "before"] = inner(last.road, !last.back);
    });
}

/**
 * The outlines of all `decks`, which are roads, by cells of the map. The result tells
 * whether a crown of radius `r` units, up to 0.25, reaches over or under one of them.
 */
export function indexDecks(decks) {
  const CELL = 0.5,
    WIDEST = 0.25,
    cells = new Map();
  const key = (i, j) => (i + 4096) * 8192 + j + 4096;
  for (const { p, w } of decks) {
    const half = (w / 2 + 1.5) / METRES; // with the parapets, as in region.js
    for (let k = 1; k < p.length; k++) {
      const [a, b] = [p[k - 1], p[k]],
        seg = { a, dx: b[0] - a[0], dz: b[1] - a[1], half };
      const [i0, j0] = [0, 1].map((n) => Math.floor((Math.min(a[n], b[n]) - half - WIDEST) / CELL)),
        [i1, j1] = [0, 1].map((n) => Math.floor((Math.max(a[n], b[n]) + half + WIDEST) / CELL));
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const at = key(i, j);
          if (cells.has(at)) cells.get(at).push(seg);
          else cells.set(at, [seg]);
        }
    }
  }
  return (x, z, r = 0) =>
    (cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []).some(({ a, dx, dz, half }) => {
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < half + r;
    });
}

/**
 * Plan every drawn bridge of `map.roads` over land. Each gets its path with points
 * where the deck bends, `levels` with the height at each of them, and `solid`, which
 * tells for each stretch whether an abutment fills the space below. `fixed` lists
 * decks that stay as they are, as { road, levels }: flyovers join and cross them.
 * `free` tells of the start and the end of each road whether nothing but the ground holds
 * it there, `banks` how much it rises to its right at each point, as the land does where it
 * begins, and `rims` how much of its height the parapet has at each point. It rises from
 * such an end, but on those of the `wet` bridges, which cross water, that people walk on.
 * At the edge of the map, `map.bounds`, a deck is only cut off, and keeps its height.
 */
export function planFlyovers(map, ground, fixed = [], wet = new Set()) {
  const kept = new Map(fixed.map(({ road, levels }) => [road, levels]));
  const bridges = () => map.roads.filter((r) => drawable(r) && r.p.length > 1 && !kept.has(r));
  closeGaps(map, addApproaches(map, bridges()));
  const chains = chainsOf(bridges()).filter(({ length }) => length >= SHORTEST);
  const chainOf = new Map();
  const joints = new Map(); // decks by the points of the map that they pass
  const note = (p, item) => {
    const k = nodeKey(p);
    if (joints.has(k)) joints.get(k).push(item);
    else joints.set(k, [item]);
  };
  for (const [road, levels] of kept) road.p.forEach((q, i) => note(q, { y: levels[i] }));
  for (const chain of chains)
    for (const { road, back, from, length } of chain.pieces) {
      chainOf.set(road, chain);
      let t = 0;
      road.p.forEach((q, i) => {
        if (i) t += distance(road.p[i - 1], q);
        const place = { chain, s: back ? from + length - t : from + t };
        note(q, place);
        for (const branch of road.branches?.get(nodeKey(q)) ?? []) note(branch, place);
      });
    }
  const tip = (chain, last) => {
    const { road, back } = last ? chain.pieces.at(-1) : chain.pieces[0];
    return back === last ? road.p[0] : road.p.at(-1);
  };

  /** How a free end meets the ground, along the chain. */
  function land(chain, last) {
    const { road, back } = last ? chain.pieces.at(-1) : chain.pieces[0];
    const [p, q] = back === last ? road.p : [road.p.at(-1), road.p.at(-2)];
    const { gap, bank } = landing(ground, p, q, road.w, wet.has(road) && walked(road) ? 1 : 0);
    return { gap, bank: last ? -bank : bank };
  }

  /** Where along its chain a road is, `t` of the way through its piece `j`. */
  function placeOn(road, j, t) {
    const { back, from, length } = chainOf.get(road).pieces.find((o) => o.road === road);
    let s = t * distance(road.p[j - 1], road.p[j]);
    for (let i = 1; i < j; i++) s += distance(road.p[i - 1], road.p[i]);
    return back ? from + length - s : from + s;
  }
  const around = indexBoxes([...map.roads, ...(map.streams ?? [])]);
  /** Everything below or across a chain, by the distance from its start. */
  function crossed(chain) {
    const found = [];
    for (const { road, back, from, length } of chain.pieces) {
      const [x0, x1, z0, z1] = road.box;
      for (const o of around(road.box)) {
        if (o === road || chainOf.get(o) === chain) continue;
        const { box: b } = o;
        if (b[0] > x1 || b[1] < x0 || b[2] > z1 || b[3] < z0) continue;
        let t = 0;
        for (let i = 1; i < road.p.length; i++) {
          const l = distance(road.p[i - 1], road.p[i]);
          for (let j = 1; j < o.p.length; j++) {
            const hit = crossing(road.p[i - 1], road.p[i], o.p[j - 1], o.p[j]);
            if (!hit || hit.sine < PARALLEL) continue;
            const along = t + hit.t * l,
              levels = kept.get(o) ?? o.levels,
              upon = chainOf.get(o), // its height counts once it is planned
              x = mix(o.p[j - 1][0], o.p[j][0], hit.u),
              z = mix(o.p[j - 1][1], o.p[j][1], hit.u);
            found.push({
              s: back ? from + length - along : from + along,
              half: Math.min(30, o.w / 2 / hit.sine) / METRES,
              // Paths and streams need no headroom. A deck planned later goes above.
              y: !o.kind || o.kind === "path" || (upon && !upon.level)
                ? null
                : upon ? upon.level(placeOn(o, j, hit.u))
                  : levels ? mix(levels[j - 1], levels[j], hit.u) : ground(x, z),
            });
          }
          t += l;
        }
      }
    }
    return found.sort((a, b) => a.s - b.s);
  }

  function plan(chain) {
    const { length: L } = chain;
    const place = (s) => {
      const piece = chain.pieces.find((o) => s <= o.from + o.length) ?? chain.pieces.at(-1),
        { p } = piece.road;
      let t = clamp(piece.back ? piece.from + piece.length - s : s - piece.from, 0, piece.length),
        i = 1;
      for (; i < p.length - 1 && t > distance(p[i - 1], p[i]); i++) t -= distance(p[i - 1], p[i]);
      const [a, b] = [p[i - 1], p[i]],
        l = distance(a, b) || 1,
        k = clamp(t / l, 0, 1),
        way = (piece.back ? -1 : 1) / l;
      return { at: [mix(a[0], b[0], k), mix(a[1], b[1], k)], nx: (a[1] - b[1]) * way, nz: (b[0] - a[0]) * way, road: piece.road };
    };
    chain.place = place;
    const ends = [false, true].map((last) => {
      const p = tip(chain, last);
      let pin = null,
        lean = 0; // of the deck that it joins
      for (const o of joints.get(nodeKey(p)) ?? []) {
        if (pin !== null || o.chain === chain) continue;
        pin = o.y ?? o.chain.level?.(o.s) ?? null;
        if (!o.chain?.level) continue;
        const [m, n] = [place(last ? L : 0), o.chain.place(o.s)];
        lean = o.chain.bank(o.s) * (m.nx * n.nx + m.nz * n.nz);
      }
      const free = pin === null,
        lands = free && !atEdge(map.bounds, p),
        y = pin ?? ground(...p) + END,
        { gap, bank } = lands ? land(chain, last) : { gap: Math.min(GROUND_GAP, y - ground(...p)), bank: lean };
      return { y, free, lands, gap, bank, drop: lands ? END - gap : 0 };
    });
    const line = (s) => mix(ends[0].y, ends[1].y, s / L);
    const below = crossed(chain);
    // What passes right at an end is a junction there.
    const over = below.filter(({ s, y }) => y !== null && within(s, L));
    let rise = over.length ? RISE : Math.min(RISE, L * ARCH);
    for (const { s, half, y } of over)
      for (const q of [s - half, s + half])
        rise = Math.max(rise, y + CLEARANCE * VERTICAL + DECK_DEPTH - line(clamp(q, 0, L)));
    rise = Math.min(rise, (STEEPEST * L) / 2 / EFFORT);
    const least = (rise * EFFORT) / STEEPEST;
    const reach = (room) => clamp(room, Math.min(least, L / 2), L / 2);
    const up = reach(over.length ? over[0].s - over[0].half : L / 2),
      down = reach(over.length ? L - over.at(-1).s - over.at(-1).half : L / 2);
    // Free ends run down to the road. The taper is over before the first crossing, so
    // that it takes no headroom.
    const taper = (room) => Math.min(L / 2, clamp(room, SHORT_TAPER, TAPER)),
      tapers = [
        taper(over.length ? over[0].s - over[0].half : TAPER),
        taper(over.length ? L - over.at(-1).s - over.at(-1).half : TAPER),
      ];
    // The parapets rise from the road, but those that people walk along begin with a post.
    const toes = [false, true].map((last) => {
      const { road } = last ? chain.pieces.at(-1) : chain.pieces[0];
      return ends[Number(last)].lands && !(wet.has(road) && walked(road)) ? Math.min(TOE / METRES, L / 3) : 0;
    });
    const rim = (s) => clamp(Math.min(toes[0] ? s / toes[0] : 1, toes[1] ? (L - s) / toes[1] : 1), 0, 1);
    /** The rise to the right, seen along the chain. It goes where a free end has left the ground. */
    chain.bank = (s) =>
      ends[0].bank * Math.max(0, 1 - s / tapers[0]) + ends[1].bank * Math.max(0, 1 - (L - s) / tapers[1]);
    chain.level = (s) => {
      const last = Number(s > L / 2),
        { gap, drop, lands, y } = ends[last],
        t = clamp((last ? L - s : s) / tapers[last], 0, 1),
        { at, nx, nz, road } = place(s),
        edges = above(ground, at, nx, nz, halfOf(road, rim(s)), chain.bank(s), lands ? flushAt(last ? L - s : s) : undefined);
      return Math.max(
        ground(...at) + mix(gap, GROUND_GAP, t),
        mix(lands ? edges : Math.min(edges, y), edges, t), // it goes on level from another deck
        line(s) + rise * Math.min(ramp(s / up), ramp((L - s) / down)) - drop * (1 - t),
      ) + (chain.lift?.(s) ?? 0);
    };
    // An abutment reaches until the deck is high enough to see through below it, and
    // never onto a road, path or stream.
    const abutment = (last) => {
      if (!ends[Number(last)].free) return 0;
      let room = Math.min(LONGEST_ABUTMENT, L / 3);
      for (const { s, half } of below) room = Math.min(room, (last ? L - s : s) - half - 2 / METRES);
      for (let d = 0; d < room; d += 0.01) {
        const s = last ? L - d : d;
        if (chain.level(s) - ground(...place(s).at) > BLUFF) return d;
      }
      return Math.max(0, room);
    };
    chain.shape = () => shape(chain, ends, abutment(false), L - abutment(true), toes, rim);
  }

  /** Cut the roads of a planned chain into pieces, and tell them their heights. */
  function shape(chain, ends, first, final, toes, rim) {
    const { length: L } = chain;
    const shaped = chain.pieces.map(({ road, back, from, length }) => {
      const along = (t) => (back ? from + length - t : from + t),
        bank = (s) => (back ? -1 : 1) * chain.bank(s);
      const p = [],
        levels = [],
        banks = [],
        solid = [],
        rims = [];
      let start = 0;
      road.p.forEach((b, i) => {
        if (!i) {
          p.push(b);
          levels.push(chain.level(along(0)));
          banks.push(bank(along(0)));
          rims.push(rim(along(0)));
          return;
        }
        const a = road.p[i - 1],
          l = distance(a, b);
        const spot = (t) => (t >= l ? b : [mix(a[0], b[0], t / l), mix(a[1], b[1], t / l)]),
          height = (t) => chain.level(along(start + t));
        const put = (t0, t1) => {
          p.push(spot(t1));
          levels.push(height(t1));
          banks.push(bank(along(start + t1)));
          rims.push(rim(along(start + t1)));
          const s = along(start + (t0 + t1) / 2);
          solid.push(s < first || s > final);
        };
        /** Straight pieces, halved where the profile leaves them most. */
        const refine = (t0, t1) => {
          const y0 = height(t0),
            y1 = height(t1),
            steps = Math.ceil((t1 - t0) / 0.025);
          let worst = LOOSE,
            cut = 0;
          for (let k = 1; k < steps; k++) {
            const t = mix(t0, t1, k / steps),
              off = Math.abs(height(t) - mix(y0, y1, k / steps));
            if (off <= worst || t - t0 < FINEST || t1 - t < FINEST) continue;
            worst = off;
            cut = t;
          }
          if (!cut && twists(bank(along(start + t1)) - bank(along(start + t0)), halfOf(road)) > 1) cut = (t0 + t1) / 2;
          if (!cut) return put(t0, t1);
          refine(t0, cut);
          refine(cut, t1);
        };
        // Abutments and the rise of the parapets end at points of their own.
        const stops = [first, final, toes[0], L - toes[1]]
          .map((s) => (back ? from + length - s : s - from) - start)
          .filter((t) => t > 1e-4 && t < l - 1e-4)
          .sort((m, n) => m - n);
        let t0 = 0;
        for (const t of [...stops, l]) {
          refine(t0, t);
          t0 = t;
        }
        start += l;
      });
      const free = [back, !back].map(
        (last) => ends[Number(last)].free && road === (last ? chain.pieces.at(-1) : chain.pieces[0]).road,
      );
      return { road, p, levels, banks, solid, free, rims };
    });
    // Added points lie on the old lines, so chain.level() stays the same.
    for (const { road, p, levels, banks, solid, free, rims } of shaped) {
      road.rims = rims;
      road.p = p;
      road.levels = levels;
      road.banks = banks;
      road.solid = solid;
      road.free = free;
    }
  }

  /**
   * What the lower one of both ways of a road has to rise to lie as high as the other, by the
   * distance from the start of its chain. Each is planned for what passes below it alone.
   */
  function liftOf(chain) {
    const steps = Math.max(1, Math.ceil(chain.length / EVERY)),
      wants = Array.from({ length: steps + 1 }, (_, k) => {
        const s = (chain.length * k) / steps,
          { at: [x, z], nx, nz, road } = chain.place(s);
        let least = BESIDE,
          rise = 0;
        for (const o of around([x - BESIDE, x + BESIDE, z - BESIDE, z + BESIDE])) {
          const other = chainOf.get(o),
            levels = kept.get(o);
          if (o === road || other === chain || !(other || levels) || !alike(o, road)) continue;
          for (let j = 1; j < o.p.length; j++) {
            const [a, b] = [o.p[j - 1], o.p[j]],
              l = distance(a, b) || 1,
              [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
              along = nz * ux - nx * uz,
              t = ((x - a[0]) * ux + (z - a[1]) * uz) / l;
            if (t < 0 || t > 1 || Math.abs(along) < 0.95 || along * travelOf(o) * travelOf(road) > 0) continue;
            const d = distance([x, z], [mix(a[0], b[0], t), mix(a[1], b[1], t)]);
            if (d >= least || d < 1 / METRES || d > (o.w + road.w) / 2 / METRES + 3 / METRES) continue;
            least = d;
            rise = (other ? other.level(placeOn(o, j, t)) : mix(levels[j - 1], levels[j], t)) - chain.level(s);
          }
        }
        return rise < STOREY ? Math.max(0, rise) : 0;
      });
    if (!wants.some((n) => n > 1e-4)) return null;
    // It climbs gently to each of these heights and down again.
    const step = (chain.length / steps) * EASE;
    for (let k = 1; k <= steps; k++) wants[k] = Math.max(wants[k], wants[k - 1] - step);
    for (let k = steps; k--; ) wants[k] = Math.max(wants[k], wants[k + 1] - step);
    return (s) => {
      const k = clamp((s / chain.length) * steps, 0, steps),
        i = Math.min(steps - 1, Math.floor(k));
      return Math.min(mix(wants[i], wants[i + 1], k - i), Math.max(0, Math.min(s, chain.length - s) - OWN) * EASE);
    };
  }

  const visited = new Set();
  function visit(chain) {
    if (visited.has(chain)) return;
    visited.add(chain);
    // A branch starts at the height of the deck that it leaves.
    for (const last of [false, true])
      for (const { chain: o, s } of joints.get(nodeKey(tip(chain, last))) ?? [])
        if (o && o !== chain && s > 1e-9 && s < o.length - 1e-9) visit(o);
    plan(chain);
  }
  // Longer decks have more room to climb, so they pass above the shorter ones.
  const order = [...chains].sort((a, b) => a.length - b.length);
  for (const chain of order) visit(chain);
  const lifts = chains.map(liftOf);
  if (lifts.some(Boolean)) {
    chains.forEach((chain, i) => Object.assign(chain, { lift: lifts[i], level: null }));
    visited.clear();
    for (const chain of order) visit(chain);
  }
  for (const chain of chains) chain.shape();
  // A bridge too short for a deck is a road, which the deck before it meets squarely.
  joinDecks(map.roads.filter((road) => drawable(road) && deckLevels(road, ground)));
  return chains.length;
}
