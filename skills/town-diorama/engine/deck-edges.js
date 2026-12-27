// How far a deck reaches to both sides of its middle. It begins as wide as the road that it
// comes from and gets the room for its parapets on the way up. Beside another deck at the same
// height both end at one line between them, with half of the median barrier on each.
// Pure numbers, without a scene.
import { indexBoxes } from "./box-index.js";
import { halfOf } from "./deck-ends.js";
import { BARRIER, opposed } from "./deck-parapets.js";
import { deckLevels, deckNormals, METRES } from "./walk-path.js";

const LEVEL = 0.03, // units; what passes higher or lower is another storey
  ALONG = 0.95, // cosine of the angle within which two decks run side by side
  BEND = 1.5 / METRES, // units beyond a piece of the other deck that its next one turns away from
  MEDIAN = [0.15, 0.25]; // metres, half of the thinnest and of the usual median barrier

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

/** Metres to each side that a deck reaches at one of its points, if nothing lies beside it. */
const ownReach = (road, i, t = 0) =>
  halfOf(road, road.rims ? mix(road.rims[i], road.rims[i + 1] ?? road.rims[i], t) : 1) * METRES;

/**
 * Both sides of the deck `road` at its point `i`, right first, as [metres to the edge, metres
 * that the barrier is thick, whether it is half of a median].
 */
function sidesAt(road, levels, normals, i, near) {
  const [x, z] = road.p[i],
    [nx, nz] = normals[i],
    own = ownReach(road, i),
    whole = halfOf(road) * METRES,
    beside = [null, null];
  for (const { road: o, levels: heights } of near) {
    if (o === road) continue;
    for (let k = 1; k < o.p.length; k++) {
      const [a, b] = [o.p[k - 1], o.p[k]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!l) continue;
      const ux = (b[0] - a[0]) / l,
        uz = (b[1] - a[1]) / l,
        along = nz * ux - nx * uz; // the deck goes on along [nz, -nx]
      if (Math.abs(along) < ALONG) continue;
      const at = (x - a[0]) * ux + (z - a[1]) * uz,
        s = clamp(at, 0, l);
      if (Math.abs(at - s) > BEND) continue;
      const lateral = ((a[0] + ux * s - x) * nx + (a[1] + uz * s - z) * nz) * METRES,
        d = Math.abs(lateral),
        side = lateral > 0 ? 0 : 1,
        median = opposed(road, o, along);
      // Whose parapets still rise soon gets the room up to the line between both ways.
      if (d < 1 || d >= (median ? whole + halfOf(o) * METRES : own + ownReach(o, k - 1, s / l))) continue;
      if (beside[side]?.d <= d) continue;
      if (Math.abs(mix(heights[k - 1], heights[k], s / l) - levels[i]) >= LEVEL) continue;
      beside[side] = { d, w: o.w, median };
    }
  }
  return beside.map((o) => {
    if (!o) return [own, BARRIER, false];
    // A slip road that comes in keeps its whole width until it has joined.
    if (!o.median) return [Math.max(road.w / 2, (o.d + road.w / 2 - o.w / 2) / 2), BARRIER, false];
    // Lanes that the map draws over each other end in the middle, as they do on the ground.
    const lanes = Math.min(road.w / 2, o.d / 2),
      room = o.d - lanes - Math.min(o.w / 2, o.d / 2);
    return [
      Math.min(own, Math.max(lanes + room / 2, o.d - halfOf(o) * METRES)),
      clamp(room / 2, ...MEDIAN),
      true,
    ];
  });
}

/**
 * Give every drawn deck of `roads` its `sides` at each of its points, see sidesAt(). Roads in a
 * cutting lie between walls, see underpasses.js.
 */
export function planDeckEdges(roads, ground) {
  const decks = roads
    .map((road) => ({ road, box: road.box, levels: deckLevels(road, ground) }))
    .filter(({ road, levels }) => levels && !road.sunk);
  const nearby = indexBoxes(decks);
  for (const { road, box, levels } of decks) {
    const near = nearby(box).filter(({ box: b }) => b[0] < box[1] && b[1] > box[0] && b[2] < box[3] && b[3] > box[2]),
      normals = deckNormals(road);
    road.sides = road.p.map((_, i) => sidesAt(road, levels, normals, i, near));
  }
}
