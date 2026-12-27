// Houses on the ground that the lots of a quarter have left. A lot takes its house where it is wide enough, and
// what several of them leave side by side is as large as a lot again: a sheet of paving between the houses.
import { areaOf, boxOf, gap, inside, middleOf, randomizerAt, toLine } from "./geometry.mjs";
import { roomOn } from "./lots.mjs";

const ROOM = { sizes: [[6, 11], [5.5, 10]], least: 40, most: 8 }, // metres of a house along its street and away from it, square metres, and houses in a quarter
  WALL = 2.2, // metres to other houses
  GARDEN = 1.4, // and to a garden or a green
  WAY = 0.8, // from a pavement or the edge of a lane
  DEEP = 1.3, // lots away from its street, as the usual houses stand
  SLOPE = 2.5, // metres that its ground may rise
  CELL = 8; // metres of the squares in which things are sorted
const boxed = (p, by) => ({ p, by, box: boxOf(p).map((n, i) => n + (i % 2 ? by : -by)) });

/**
 * The rooms for more houses, as { room, part, street }, the largest of each quarter first. `parts` are { ring, spec, zone },
 * `roads` have their pavement as `beside`, `solid` are the outlines of houses and `greens` those of gardens. `taken` is that of the town.
 */
export function infill(parts, { roads, solid, greens, taken, half, height, seed }) {
  const things = [...solid.map((p) => boxed(p, WALL)), ...greens.map((p) => boxed(p, GARDEN))],
    streets = roads.filter(({ kind, drive }) => kind !== "path" && !drive);
  return parts.flatMap((part) => {
    const { ring, spec } = part,
      middle = middleOf(ring),
      own = boxOf(ring),
      near = things.filter(({ box: b }) => b[0] < own[1] && b[1] > own[0] && b[2] < own[3] && b[3] > own[2]),
      reach = Math.max(...ring.map((q) => gap(q, middle))),
      close = streets.map((road) => ({ road, d: toLine(road.p, middle).d })).filter(({ road, d }) => d < reach + road.w / 2 + spec.lots.deep * DEEP).sort((a, b) => a.d - b.d);
    if (!close.length || Math.abs(areaOf(ring)) < 2 * ROOM.least) return [];
    const { road: street } = close[0],
      open = taken.forHouse(ring, { faces: street, front: WAY, side: WAY }),
      cells = new Map(),
      around = (q) => {
        const [i, j] = q.map((n) => Math.floor(n / CELL)),
          key = `${i} ${j}`;
        if (!cells.has(key)) {
          const at = [(i + 0.5) * CELL, (j + 0.5) * CELL];
          cells.set(key, {
            things: near.filter(({ box: b }) => b[0] < (i + 1) * CELL && b[1] > i * CELL && b[2] < (j + 1) * CELL && b[3] > j * CELL),
            ways: close.filter(({ road }) => toLine(road.p, at).d < road.w / 2 + spec.lots.deep * DEEP + CELL),
          });
        }
        return cells.get(key);
      },
      found = [],
      free = (q) => {
        if (q.some((n) => Math.abs(n) > half - 2)) return false;
        const { things: list, ways } = around(q);
        return ways.some(({ road }) => toLine(road.p, q).d < road.w / 2 + spec.lots.deep * DEEP) && list.every(({ p, by }) => !inside(p, q) && toLine(p, q, true).d > by) && open(q);
      },
      spare = (q) => found.every(({ room: { p } }) => !inside(p, q) && toLine(p, q, true).d > WALL),
      memo = {};
    while (found.length < ROOM.most) {
      const room = roomOn(ring, { street: street.p, sizes: ROOM.sizes, side: WAY, free, spare, memo, least: ROOM.least });
      if (!room) break;
      const levels = [...room.p, middleOf(room.p)].map(height);
      found.push({ room, part, steep: Math.max(...levels) - Math.min(...levels) > SLOPE, rand: randomizerAt(seed + 3, middleOf(room.p)) });
    }
    return found.filter(({ steep }) => !steep);
  });
}
