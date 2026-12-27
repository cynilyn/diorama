// Where the trees along a street stand, whose places are invented. Beside a lawn they stand on it, so
// that the pavement stays free. Elsewhere they make one even row right behind the kerb, each in a pit of
// its own, with a low clipped hedge between them here and there, but only along the main streets and
// where people pass behind them with ease. Their crowns are narrow and high, and end at the wall of a
// house. Where a pavement is too narrow, or something needs the place, there is a gap in the row.
import { indexBoxes } from "./box-index.js";
import { odd } from "./plan-geometry.js";
import { pavementOf, WIDEST } from "./road-metres.js";

/** Metres from the edge of a carriageway to a trunk, and from one trunk to the next. */
export const KERB = 0.8,
  APART = 8.5;
/** Metres from a trunk at the kerb to a wall at least, so that people pass each other behind its pit. */
export const PASSAGE = 3.1;
const LAWN = 1.1, // metres from the pavement to a trunk on a lawn
  TRUNK = 1.2, // metres from that to a wall at least
  FURTHER = 0.8, // that it stands further in where people come by
  SHIFTS = [0, 1.5, -1.5, 3, -3], // metres along the row to the next best places, where the first one is taken
  NEXT = 5.5, // metres that two trees keep between them wherever they move
  LEAN = 0.4, // that a crown may reach into the line of a wall
  SMALL = 1.7, // metres of radius of the smallest crown
  REACH = 7; // further away no wall matters
const CROWN = [2.5, 0.6], // metres of radius, and how much more some have
  SLIM = 1.55; // how much higher they are than trees with room around them
const MOUTH = 3, // metres that drivers out of a side street need to look around
  VIEW = 3, // metres before a zebra crossing without a tree
  POST = 2.4, // metres to a lamp or a traffic light
  GATE = 2.6; // metres to the middle of a gate
// Metres between the trees along a stream, from the water to a trunk, and of a crown. The stand makes cherries of them, see speciesAt().
const CHERRY = { apart: 10, off: 5.6, crown: [2.8, 0.9], stand: 50.95 / 97 };
const STREETS = new Set(["primary", "secondary", "tertiary"]);
// Metres from the edge of a carriageway to the middle of a tub, half of the lengths of a long and a square one, and from the
// middle of a pair to each. `stretches` is the share of those with tubs, of so many `places`.
const TUB = { kerb: 0.72, long: 0.95, square: 0.36, pair: 0.8, stretches: 0.7, places: 8 };
const HEDGE = { street: 9, blocks: 0.55, trees: 5, from: 1.15 }; // least metres of carriageway, share, trees in one go, metres from a trunk

const part = (n) => n - Math.floor(n);
const hash = (x, z) => part(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);

/** `toWall(x, z)`: metres to the nearest wall of a house, 0 in a house, and never more than REACH. */
export function wallDistance(buildings, unit) {
  const near = indexBoxes(buildings),
    reach = REACH / unit;
  return (x, z) => {
    let least = reach;
    for (const { p } of near([x - reach, x + reach, z - reach, z + reach])) {
      if (odd(p, x, z)) return 0;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [a, b] = p[j],
          dx = p[i][0] - a,
          dz = p[i][1] - b,
          t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
        least = Math.min(least, Math.hypot(a + dx * t - x, b + dz * t - z));
      }
    }
    return least * unit;
  };
}

/** The radius of a crown that would like to have `r` metres, `wall` metres from a house, or 0 for no tree. */
export function crownBeside(wall, r, least = TRUNK) {
  if (wall < least) return 0;
  const room = wall >= REACH ? r : Math.min(r, wall + LEAN);
  return room < Math.min(r, SMALL) ? 0 : room;
}

/**
 * The trees along `roads`, as { x, z, r, tint, stand, slim, ux, uz, road, side, n, lawn } in units, the n-th
 * place of its row. `within(x, z)` tells which places are wanted: they are the same whoever asks.
 * `green(x, z)` tells where a lawn is, on which a tree stands without a pit, and `free(tree)` whether nothing else needs
 * its place. If something does, the tree moves up to 3 m along the row, as people who plant them do.
 */
export function plantRows(roads, { unit, toWall, within = () => true, green = () => false, free = () => true }) {
  const rows = [],
    step = APART / unit;
  for (const road of roads) {
    const { p, w, kind, bridge } = road;
    if (bridge || !STREETS.has(kind)) continue;
    const stand = hash(...p[0]), // one species from end to end
      places = [[pavementOf(road) + LAWN, TRUNK, true], [KERB, PASSAGE, false]].slice(0, pavementOf(road) < WIDEST ? 1 : 2);
    const last = { [-1]: -Infinity, 1: -Infinity }; // metres along the street to the last tree on each side
    let next = step / 2, // goes on over the bends
      n = 0,
      gone = 0;
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        l = Math.hypot(p[i][0] - x, p[i][1] - z),
        [ux, uz] = [(p[i][0] - x) / l, (p[i][1] - z) / l];
      let d = next;
      for (; d < l; d += step, n++)
        for (const side of [-1, 1]) {
          const at = (metres, shift) => {
            const [out, on] = [((w / 2 + metres) / unit) * side, d + shift / unit];
            return [x + ux * on - uz * out, z + uz * on + ux * out];
          };
          /** The tree at a place, if it can stand there. */
          const tree = ([metres, least, lawn], shift) => {
            const [u, v] = at(metres, shift);
            if (!clear(roads, road, u, v, unit)) return null;
            const r = crownBeside(toWall(u, v), CROWN[0] + CROWN[1] * hash(v, u), least) / unit,
              own = { x: u, z: v, r, tint: hash(u, v), stand, slim: SLIM, ux, uz, road, side, n, lawn, shift };
            return r && free(own) ? own : null;
          };
          // Whoever asks for the place of the row gets the tree, and one that moves stays away from what others ask for.
          for (const shift of SHIFTS) {
            const place = places.find(([metres, , lawn]) => !lawn || green(...at(metres, shift)));
            if (!place || !within(...at(place[0], 0))) continue;
            if (shift && (d + shift / unit < 0 || d + shift / unit > l || !within(...at(place[0], shift + Math.sign(shift) * (NEXT / 2))))) continue;
            const along = (gone + d) * unit + shift;
            if (along - last[side] < NEXT) continue;
            const own = tree(place, shift) ?? (place[2] && green(...at(place[0] + FURTHER, shift)) ? tree([place[0] + FURTHER, ...place.slice(1)], shift) : null);
            if (!own) continue;
            rows.push(own);
            last[side] = along;
            break;
          }
        }
      gone += l;
      next = d - l;
    }
  }
  return rows;
}
/**
 * Stone tubs right behind the kerbs of the streets with broad pavements, as [from, to] in units, in every other place
 * halfway between two trees, whether these stand there or not. Along one stretch all are long ones, or all pairs of
 * square ones. `blocked(x, z, r)` tells where something else needs the ground.
 */
export function placeTubs(roads, { unit, within = () => true, blocked = () => false }) {
  const tubs = [],
    step = APART / unit;
  for (const road of roads) {
    const { p, w, kind, bridge } = road;
    if (bridge || !STREETS.has(kind) || pavementOf(road) < WIDEST) continue;
    const own = hash(p[0][1], p[0][0]);
    let next = step,
      n = 1;
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        l = Math.hypot(p[i][0] - x, p[i][1] - z),
        [ux, uz] = [(p[i][0] - x) / l, (p[i][1] - z) / l];
      let d = next;
      for (; d < l; d += step, n++)
        for (const side of [-1, 1]) {
          const stretch = own + Math.floor(n / TUB.places);
          if (n % 2 || hash(stretch, side) > TUB.stretches) continue;
          const out = (w / 2 + TUB.kerb) / unit,
            at = (s) => [x + ux * (d + s / unit) - uz * out * side, z + uz * (d + s / unit) + ux * out * side],
            parts = hash(side, stretch) < 0.5 ? [[0, TUB.long]] : [[-TUB.pair, TUB.square], [TUB.pair, TUB.square]];
          if (!within(...at(0)) || !clear(roads, road, ...at(0), unit) || parts.some(([s, half]) => [s - half, s, s + half].some((o) => blocked(...at(o), 0.6 / unit)))) continue;
          tubs.push(...parts.map(([s, half]) => [at(s - half), at(s + half)]));
        }
      next = d - l;
    }
  }
  return tubs;
}
/** The cherries on top of the banks of `streams`, as plantRows() returns trees. */
export function plantBanks(streams, roads, { unit, toWall, within = () => true }) {
  const trees = [],
    step = CHERRY.apart / unit;
  for (const { p, w } of streams) {
    const out = (w / 2 + CHERRY.off) / unit;
    let next = step / 2;
    for (let i = 1; i < p.length; i++) {
      const [x, z] = p[i - 1],
        l = Math.hypot(p[i][0] - x, p[i][1] - z),
        [ux, uz] = [(p[i][0] - x) / l, (p[i][1] - z) / l];
      let d = next;
      for (; d < l; d += step)
        for (const side of [-1, 1]) {
          const u = x + ux * d - uz * out * side,
            v = z + uz * d + ux * out * side;
          if (!within(u, v) || !clear(roads, null, u, v, unit)) continue;
          const r = crownBeside(toWall(u, v), CHERRY.crown[0] + CHERRY.crown[1] * hash(v, u)) / unit;
          if (r) trees.push({ x: u, z: v, r, tint: hash(u, v), stand: CHERRY.stand, slim: 1 });
        }
      next = d - l;
    }
  }
  return trees;
}
/** Whether no road runs over a place, nor so close beside it that a tree is in the way. */
function clear(roads, own, x, z, unit) {
  return !roads.some((road) => {
    const { p, w, kind, box } = road,
      room = (w / 2 + (road === own ? KERB - 0.1 : kind === "path" ? 1.2 : MOUTH)) / unit;
    if (box && (x < box[0] || x > box[1] || z < box[2] || z > box[3])) return false;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = p[i - 1],
        dx = p[i][0] - a,
        dz = p[i][1] - b,
        t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
      if ((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 < room * room) return true;
    }
    return false;
  });
}

/** Whether a tree would hide a zebra crossing, or stand at a post or before a gate. All but `metres` in units. */
export function inTheWay({ x, z, r }, { zebras = [], posts = [], gates = [] }, unit) {
  const off = (o) => Math.hypot(o.x - x, o.z - z) * unit;
  return (
    zebras.some(({ x: a, z: b, seg, deep = 5 }) => {
      const dx = (x - a) * unit,
        dz = (z - b) * unit;
      return (
        Math.abs(dx * seg.ux + dz * seg.uz) < deep / 2 + VIEW + r * unit * 0.5 &&
        Math.abs(dz * seg.ux - dx * seg.uz) < seg.w / 2 + 6
      );
    }) ||
    posts.some((o) => off(o) < POST) ||
    gates.some((o) => off(o) < GATE)
  );
}

/**
 * The clipped hedges between the trees of `rows` that are left, as { from, to } in units, on parts of
 * the wider streets. `blocked(x, z, r)` tells where something else needs the ground.
 */
export function plantHedges(rows, unit, blocked = () => false) {
  const own = new Map(),
    roads = new Map();
  const key = ({ road, side, n }) => {
    if (!roads.has(road)) roads.set(road, roads.size);
    return `${roads.get(road)} ${side} ${n}`;
  };
  for (const tree of rows) own.set(key(tree), tree);
  const hedges = [];
  for (const tree of rows) {
    const { road, side, n, stand } = tree,
      next = own.get(key({ road, side, n: n + 1 }));
    if (!next || tree.lawn || next.lawn || road.w < HEDGE.street || hash(stand + Math.floor(n / HEDGE.trees), side) > HEDGE.blocks) continue;
    const [dx, dz] = [next.x - tree.x, next.z - tree.z],
      l = Math.hypot(dx, dz),
      cut = HEDGE.from / unit / l,
      at = (t) => [tree.x + dx * t, tree.z + dz * t];
    // Not across a sharp bend, where the middle would lie on the carriageway, nor where trees moved far apart.
    if (tree.ux * next.ux + tree.uz * next.uz < 0.98 || l < (NEXT * 0.95) / unit || l > (APART * 1.4) / unit) continue;
    if ([cut, 0.3, 0.5, 0.7, 1 - cut].some((t) => blocked(...at(t), 0.6 / unit))) continue;
    hedges.push({ from: at(cut), to: at(1 - cut) });
  }
  return hedges;
}
