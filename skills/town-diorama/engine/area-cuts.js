// A map may come in tiles, whose borders cut an area along the axes. For land that is only
// painted this does not show, but a sports ground in two parts would get two fields, or none, and
// a school a yard in each of them.
// Coordinates are map units.

const CUT = 12; // areas with an edge on the very same line make it the border of a tile
const NEAR = 0.0051; // between the corners of two parts, one step of the map's precision
const SHORT = 0.02; // the least length of an edge that two parts share

/** The borders of the tiles as [axis, place], from the areas that end there. */
export function bordersOf(areas) {
  const counts = [new Map(), new Map()],
    last = [new Map(), new Map()]; // the area that was counted last on a line
  areas.forEach(({ rings }, n) => {
    for (const ring of rings)
      for (let i = 0, a = ring.at(-1); i < ring.length; a = ring[i++])
        for (const axis of [0, 1]) {
          const at = a[axis];
          if (at !== ring[i][axis] || Math.abs(a[1 - axis] - ring[i][1 - axis]) <= SHORT || last[axis].get(at) === n) continue;
          last[axis].set(at, n);
          counts[axis].set(at, (counts[axis].get(at) ?? 0) + 1);
        }
  });
  return counts.flatMap((lines, axis) => [...lines].filter(([, count]) => count >= CUT).map(([at]) => [axis, at]));
}
const signed = (ring) => ring.reduce((sum, [x, z], i) => sum + ring.at(i - 1)[0] * z - x * ring.at(i - 1)[1], 0) / 2;
/** All rings of an area, the outline one way round and its holes the other way. */
const wound = (rings) => rings.map((ring, i) => (signed(ring) > 0 === !i ? ring : [...ring].reverse()));
const least = (list) => list.reduce((sum, ring) => sum + signed(ring), 0);

/**
 * One area out of two that share an edge on the line where `axis` is `at`, as its rings, or null.
 * Both run along that line in opposite ways, so there only stays what one of them has alone. That
 * also closes a ring that the border cuts in two places.
 */
export function joined(p, q, axis, at) {
  const rings = [...wound(p), ...wound(q)],
    on = (a) => Math.abs(a[axis] - at) < NEAR;
  // The places on the line where anything ends. What was rounded apart is one place.
  const places = [];
  for (const n of rings.flat().filter(on).map((a) => a[1 - axis]).sort((a, b) => a - b))
    if (!(n - places.at(-1) < NEAR)) places.push(n);
  const placeOf = (a) => places.findLastIndex((n) => n <= a[1 - axis]),
    spot = (k) => (axis ? [places[k], at] : [at, places[k]]),
    snap = (a) => (on(a) ? spot(placeOf(a)) : a);
  const count = places.map(() => 0), // how often the stretch behind a place is run along, up or down
    met = new Set(), // the stretches that are run along at all
    edges = [];
  for (const ring of rings)
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      if (!on(a) || !on(b)) return edges.push([snap(a), snap(b)]);
      const [from, to] = [placeOf(a), placeOf(b)];
      for (let k = Math.min(from, to); k < Math.max(from, to); k++) {
        count[k] += Math.sign(to - from);
        met.add(k);
      }
    });
  if (!count.some((n, k) => !n && met.has(k) && places[k + 1] - places[k] > SHORT)) return null;
  count.forEach((n, k) => {
    if (n) edges.push(n > 0 ? [spot(k), spot(k + 1)] : [spot(k + 1), spot(k)]);
  });
  // Edge by edge around the whole.
  const starts = new Map();
  for (const edge of edges) starts.set(String(edge[0]), [...(starts.get(String(edge[0])) ?? []), edge]);
  const found = [];
  for (const first of edges) {
    if (first.used) continue;
    const ring = [];
    for (let edge = first; edge; edge = starts.get(String(edge[1]))?.find((o) => !o.used)) {
      edge.used = true;
      if (String(edge[0]) !== String(edge[1])) ring.push(edge[0]);
    }
    if (ring.length > 2 && Math.abs(signed(ring)) > NEAR * NEAR) found.push(ring);
  }
  found.sort((a, b) => Math.abs(signed(b)) - Math.abs(signed(a)));
  // Nothing may get lost, whatever the shape.
  const size = least(wound(p)) + least(wound(q)),
    reach = rings.flat().length * NEAR * 0.5;
  if (!found.length || signed(found[0]) <= 0 || found.slice(1).some((ring) => signed(ring) > 0)) return null;
  return Math.abs(least(found) - size) < reach ? found : null;
}

const meet = (a, b) => a[0] < b[1] + NEAR && a[1] > b[0] - NEAR && a[2] < b[3] + NEAR && a[3] > b[2] - NEAR;
/**
 * Make one area of the parts of each area of the `kinds` that the borders of tiles cut apart, in
 * place. `bound(area, ring)` renews its box. Returns the number of parts that are gone.
 */
export function mendAreas(areas, kinds, bound) {
  const borders = bordersOf(areas),
    gone = new Set(),
    cut = areas.filter((area) => kinds.includes(area.kind)
      && borders.some(([axis, at]) => area.rings[0].some((q) => Math.abs(q[axis] - at) < NEAR)));
  for (const area of cut) {
    const list = cut.filter((o) => o.kind === area.kind);
    if (gone.has(area)) continue;
    // A part that this passes over, as only a later one leads there, finds them both in its own turn.
    for (const part of list) {
      if (part === area || gone.has(part) || !meet(tight(area), tight(part))) continue;
      for (const [axis, at] of borders) {
        if (![area, part].every((o) => o.rings.some((ring) => ring.some((q) => Math.abs(q[axis] - at) < NEAR)))) continue;
        const rings = joined(area.rings, part.rings, axis, at);
        if (!rings) continue;
        gone.add(part);
        area.rings = rings;
        bound(area, rings[0]);
        boxes.delete(area);
        break;
      }
    }
  }
  if (gone.size) areas.splice(0, areas.length, ...areas.filter((area) => !gone.has(area)));
  return gone.size;
}
const boxes = new WeakMap(); // without the margins of the map
function tight(area) {
  if (!boxes.has(area)) {
    const [xs, zs] = [0, 1].map((k) => area.rings[0].map((q) => q[k]));
    boxes.set(area, [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]);
  }
  return boxes.get(area);
}
