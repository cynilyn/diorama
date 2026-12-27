// Where the deck of a bridge meets the road on the ground: it begins at the height of that
// road, without a step, and its parapets rise from there. Pure numbers, without a scene.
import { isRamp } from "./road-flow.js";
import { pavementOf } from "./road-metres.js";
import { deckLevels, deckNormals, METRES } from "./walk-path.js";

/** Metres over which a parapet rises to its height, as the rails of an expressway do. */
export const TOE = 10;
/** Units that a deck keeps above the ground anywhere, so that no grass comes through. */
export const FLUSH = 0.0015;
/** The same right at its end: a higher lip draws a dark line across the road. */
export const LIP = 0.0001;
export const LIFTS = 6 / METRES; // units from its end until it has the whole distance
/** What a deck keeps above the ground `s` units from its end. */
export const flushAt = (s) => LIP + (FLUSH - LIP) * Math.min(1, s / LIFTS);
/** Units that the levels of deckLevels() keep above the bank at both ends. */
export const END = 0.02;
const CLIMB = 0.045 * 1.65, // units per unit, at which a low bridge leaves the road
  LEAST = 0.004; // units above the ground anywhere, when it is too short to climb to END

const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const nodeKey = ([x, z]) => Math.round(x * 1000) + "," + Math.round(z * 1000);

/** Whether people walk across: such a bridge begins with a post, not with a low rail. */
export const walked = (road) => !["motorway", "trunk", "rail"].includes(road.kind) && !isRamp(road);

/** Whether a road ends here only because the map does. */
export const atEdge = (bounds, [x, z]) =>
  Boolean(bounds) && Math.min(x - bounds[0], bounds[1] - x, z - bounds[2], bounds[3] - z) < 1e-3;

const TWIST = 0.001; // units between the two triangles of a deck and the lines painted on it
/** In how many pieces a deck of `half` its width turns by `bank`, so that no paint sinks into it. */
export const twists = (bank, half) => Math.ceil((Math.abs(bank) * half) / 2 / TWIST);
const ACROSS = [-1, -0.5, 0, 0.5, 1]; // places across a deck, by half its width
/** The heights of the ground across a deck, as [units to the right, height]. */
const profile = (ground, [x, z], nx, nz, half) =>
  ACROSS.map((k) => [k * half, ground(x + nx * half * k, z + nz * half * k)]);
/** The least height of the middle of a deck that rises by `bank` to its right, `gap` above all ground below it. */
export const above = (ground, at, nx, nz, half, bank, gap = FLUSH) =>
  Math.max(...profile(ground, at, nx, nz, half).map(([off, y]) => y - off * bank)) + gap;
const SEAMS = 13; // places across the end of a deck where it follows the ground
/**
 * What a seated deck rises or sinks beside its plane, as warp(x, z): at its ends it takes the shape of the
 * ground there, which is hardly ever flat, so that no gap opens before the road. Within its first piece it
 * comes back to its plane. `ends` are the free ones, as { at, ux, uz, reach, bank, y } with the direction into the deck.
 */
function warpOf(ends, half, ground) {
  const list = ends.map(({ at: [x, z], ux, uz, reach, bank, y }) => ({
    x, z, ux, uz, reach,
    off: Array.from({ length: SEAMS }, (_, k) => {
      const t = half * ((2 * k) / (SEAMS - 1) - 1);
      return ground(x - uz * t, z + ux * t) + LIP - y - bank * t;
    }),
  }));
  return (x, z) => {
    let sum = 0;
    for (const o of list) {
      const s = (x - o.x) * o.ux + (z - o.z) * o.uz;
      if (s >= o.reach || s < -o.reach) continue;
      const t = (z - o.z) * o.ux - (x - o.x) * o.uz,
        at = Math.max(0, Math.min(SEAMS - 1, ((t / half + 1) / 2) * (SEAMS - 1))),
        k = Math.min(SEAMS - 2, Math.floor(at));
      sum += (o.off[k] + (o.off[k + 1] - o.off[k]) * (at - k)) * (1 - Math.max(0, s) / o.reach);
    }
    return sum;
  };
}
const VERGE = 0.3; // metres that a deck is wider than its road on each side, before its parapets rise
/**
 * Half the width of a deck in units, where its parapets have the part `rim` of their height. `walks` are the
 * metres that it is wider on each side to hold the pavements of its street, see paveBridges().
 */
export const halfOf = ({ w, walks = 0 }, rim = 1) => (w / 2 + VERGE + (1.5 - VERGE + walks) * rim) / METRES;
/**
 * Lets the pavements of a street go on over its low bridges: these get their `walks`, and the roads before
 * them the places in metres where a paved deck goes `on`.
 */
export function paveBridges(bridges, roads) {
  const ends = new Map();
  for (const road of bridges) {
    if (!walked(road) || road.kind === "service" || road.kind === "path") continue;
    road.walks = pavementOf(road) + 0.4 - 1.5; // as wide as beside the street, and the parapet of 0.4 m behind it
    for (const i of [0, road.p.length - 1]) ends.set(nodeKey(road.p[i]), { road, i });
  }
  for (const road of roads) {
    const on = road.walks ? [] : [road.p[0], road.p.at(-1)].filter((q) => ends.has(nodeKey(q)));
    if (on.length) road.on = on.map(([x, z]) => [x * METRES, z * METRES]);
    // The end of a deck lies askew where the street bends there, as the end of the street does.
    for (const q of on) {
      const { road: bridge, i } = ends.get(nodeKey(q)),
        next = q === road.p[0] ? road.p[1] : road.p.at(-2),
        inner = bridge.p[i ? i - 1 : 1],
        [ax, az, bx, bz] = [q[0] - next[0], q[1] - next[1], inner[0] - q[0], inner[1] - q[1]];
      if (Math.abs(bridge.w - road.w) < 3 && ax * bx + az * bz > 0.9 * Math.hypot(ax, az) * Math.hypot(bx, bz)) bridge[i ? "after" : "before"] = next;
    }
  }
}

/**
 * How a deck meets the ground at `p`, from where it goes on to `q`. The road before it lies on the
 * land, and leans with it, so the deck begins with the same `bank`: the rise to its right. `gap` is
 * what its middle keeps above the ground there. `rim` is the part that its parapets have of their height.
 */
export function landing(ground, p, q, w, rim = 1) {
  const l = distance(p, q) || 1,
    [nx, nz] = [(p[1] - q[1]) / l, (q[0] - p[0]) / l],
    half = halfOf({ w }, rim),
    heights = profile(ground, p, nx, nz, half),
    bank = (heights.at(-1)[1] - heights[0][1]) / (2 * half);
  return { bank, gap: Math.min(END, above(ground, p, nx, nz, half, bank, LIP) - ground(...p)) };
}

/**
 * Lets low bridges over water, which deckLevels() has begin above the bank, come down to the
 * road at each end where no other deck goes on, nor the map ends. They get the points where they reach their
 * height, and their `seat`, which deckLevels() returns from then on, with the `banks` at each.
 */
export function seatLowBridges(bridges, roads, ground, bounds) {
  const ends = new Map();
  for (const road of roads)
    if (deckLevels(road, ground))
      for (const q of [road.p[0], road.p.at(-1)]) ends.set(nodeKey(q), (ends.get(nodeKey(q)) ?? 0) + 1);
  for (const road of bridges) {
    const { p, walks = 0 } = road,
      w = road.w + 2 * walks,
      levels = deckLevels(road, ground),
      at = [0];
    p.slice(1).forEach((q, i) => at.push(at[i] + distance(p[i], q)));
    const length = at.at(-1);
    const free = [p[0], p.at(-1)].map((q) => ends.get(nodeKey(q)) < 2 && !atEdge(bounds, q));
    if (!free.includes(true) || road.seat) continue;
    /** The place `s` units from the start, and the height that the deck had there. */
    const spot = (s) => {
      let i = 1;
      while (i < p.length - 1 && at[i] < s) i++;
      const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1),
        mix = (a, b) => a + (b - a) * t;
      return {
        q: [mix(p[i - 1][0], p[i][0]), mix(p[i - 1][1], p[i][1])],
        y: mix(levels[i - 1], levels[i]),
        across: [(p[i - 1][1] - p[i][1]) / (at[i] - at[i - 1] || 1), (p[i][0] - p[i - 1][0]) / (at[i] - at[i - 1] || 1)],
      };
    };
    const toe = Math.min(END / CLIMB, length / 3);
    // A bridge that is too short to climb so high lies lower, but not in the ground.
    // That of a railway is no higher than it must be, see deckLevels().
    let lower = road.kind === "rail" ? 0 : END - toe * CLIMB;
    for (let k = 0; k <= 20; k++) {
      const { q, y } = spot(toe + ((length - 2 * toe) * k) / 20);
      lower = Math.min(lower, Math.max(0, y - ground(...q) - LEAST));
    }
    const lands = [landing(ground, p[0], p[1], w), landing(ground, p.at(-1), p.at(-2), w)];
    // Seen along the bridge, the right of its far end is the left of the way back.
    const bankAt = (s) =>
      [s, length - s].reduce((sum, d, k) =>
        sum + (free[k] ? (k ? -1 : 1) * lands[k].bank * Math.max(0, 1 - d / toe) : 0), 0);
    const toes = lands.flatMap(({ bank }, k) => {
      const n = Math.max(road.kind === "rail" ? 8 : 2, twists(bank, halfOf(road))); // the bed of a track follows the bank closely
      return free[k] ? Array.from({ length: n }, (_, i) => (toe * (i + 1)) / n).map((s) => (k ? length - s : s)) : [];
    });
    const stops = [...at, ...toes.filter((s) => at.every((t) => Math.abs(s - t) > 1e-4))].sort((a, b) => a - b);
    const banks = stops.map(bankAt);
    const seat = stops.map((s, i) => {
      const { q, y, across } = spot(s),
        here = ground(...q);
      const drop = [s, length - s].map((d, k) =>
        free[k] && d < toe ? (levels.at(-k) - ground(...p.at(-k)) - lower - lands[k].gap) * (1 - d / toe) : 0);
      const gap = flushAt(Math.min(free[0] ? s : Infinity, free[1] ? length - s : Infinity)),
        least = banks[i] ? above(ground, q, ...across, halfOf(road), banks[i], gap) : here + gap;
      return Math.max(Math.min(least, y), y - lower - Math.max(...drop));
    });
    road.p = stops.map((s) => (at.includes(s) ? p[at.indexOf(s)] : spot(s).q));
    road.seat = seat;
    road.banks = banks;
    const last = road.p.length - 1;
    road.warp = warpOf(
      [[0, 1, 1], [last, last - 1, -1]].filter((_, k) => free[k]).map(([i, j, way]) => {
        const reach = distance(road.p[i], road.p[j]),
          [nx, nz] = deckNormals(road)[i];
        return { at: road.p[i], ux: nz * way, uz: -nx * way, reach, bank: way * banks[i], y: seat[i] };
      }),
      halfOf(road), ground,
    );
  }
}
