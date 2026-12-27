// A plan only has the towers of an apartment estate and the streets around them, not the drive to
// its gate. These drives follow from a rule. Each leaves a street where the estate leaves room for one, preferably across from a
// pedestrian crossing, and ends in a turning circle. An estate with any mapped street or
// lane into it keeps exactly what is mapped. The gate itself is built by neighborhood.js,
// which puts one wherever a lane enters an estate. Pure numbers, without a scene.

const METRES = 150; // per unit
const TOWER = 30, // metres from which on a home counts as a tower
  TOWERS = 3,
  LARGEST = 9, // square units, as in neighborhood.js
  WIDE = 2.4; // square units, 54,000 m²; larger estates get a second way in
const WIDTH = 6, // metres of the drive
  STEP = 10, // metres between two places along the boundary that are tried
  REACH = 34, // metres from the boundary to the middle of the street, at most
  LEAST = 26, // metres that the drive needs behind the boundary
  DEEPEST = 58,
  SPARE = 5, // metres kept free beside the drive
  CIRCLE = 8, // metres; radius of the turning circle
  CLEAR = CIRCLE + WIDTH / 2 + 2.5,
  CORNER = 24, // metres to the next junction, at least
  APART = 160; // metres between two ways in
const CELL = 0.4; // units
const STREETS = new Set(["minor", "tertiary", "secondary", "primary"]);
/** How well a class of street suits, in metres of drive. Gates avoid the busiest roads. */
const SUITS = { minor: 6, tertiary: 14, secondary: 8, primary: -6 };

const overlap = (p, q) => p[0] < q[1] && p[1] > q[0] && p[2] < q[3] && p[3] > q[2];
function inside(p, x, z) {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
      odd = !odd;
  return odd;
}
const sizeOf = (p) =>
  Math.abs(p.reduce((sum, a, i) => {
    const b = p[(i + 1) % p.length];
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0)) / 2;
/** Metres from x, z to a segment, and how far along it that is, from 0 to 1. */
function toSegment(x, z, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return { d: Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) * METRES, t };
}

class Grid {
  cells = new Map();
  put([x0, x1, z0, z1], item) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = i * 65536 + j;
        if (this.cells.has(k)) this.cells.get(k).push(item);
        else this.cells.set(k, [item]);
      }
  }
  within([x0, x1, z0, z1]) {
    const found = new Set();
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++)
        for (const item of this.cells.get(i * 65536 + j) ?? []) found.add(item);
    return found;
  }
  near(x, z, metres) {
    const r = metres / METRES;
    return this.within([x - r, x + r, z - r, z + r]);
  }
}
const boxOf = (p, margin = 0) => {
  const xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin];
};

/**
 * Drives for the estates of `map` { areas, roads, buildings, streams } that have none, as
 * roads with `estimated`. `crossings` holds the places of pedestrian crossings, in units.
 */
export function planEstateEntrances({ areas, roads, buildings, streams = [] }, crossings = []) {
  const estates = areas.filter(({ kind, rings }) => kind === "residential" && sizeOf(rings[0]) < LARGEST);
  const homes = new Grid();
  for (const { p, h } of buildings) {
    const box = boxOf(p);
    homes.put(box, { p, h, box });
  }
  const lines = new Grid(); // segments of everything that a drive may meet
  for (const road of [...roads, ...streams])
    for (let i = 1; i < road.p.length; i++)
      lines.put(boxOf([road.p[i - 1], road.p[i]]), { road, a: road.p[i - 1], b: road.p[i] });
  const kept = areas.filter(({ kind }) => ["water", "pitch", "playground", "school"].includes(kind));
  const added = [];
  let around = []; // of those, the ones at the estate in hand

  /** Whether nothing stands or runs within `metres` of a place inside an estate. */
  function free(x, z, metres) {
    const r = metres / METRES;
    for (const { p, box } of homes.near(x, z, metres)) {
      if (x < box[0] - r || x > box[1] + r || z < box[2] - r || z > box[3] + r) continue;
      if (inside(p, x, z)) return false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if (toSegment(x, z, p[j], p[i]).d < metres) return false;
    }
    for (const { road, a, b } of lines.near(x, z, metres + 16))
      if (road.kind !== "path" && toSegment(x, z, a, b).d < metres + (road.w ?? 0) / 2) return false;
    return !around.some(({ rings, box }) =>
      x > box[0] - r && x < box[1] + r && z > box[2] - r && z < box[3] + r &&
      (inside(rings[0], x, z) ||
        rings[0].some((q, i) => toSegment(x, z, q, rings[0][(i + 1) % rings[0].length]).d < metres)));
  }
  /** The street before a place on the boundary, if nothing else lies between. */
  function streetAt(x, z) {
    let best = null;
    for (const { road, a, b } of lines.near(x, z, REACH)) {
      if (road.kind === "path") continue;
      const { d, t } = toSegment(x, z, a, b);
      if (d - (road.w ?? 0) / 2 >= (best?.gap ?? REACH)) continue;
      best = { road, a, b, d, t, gap: d - (road.w ?? 0) / 2 };
    }
    if (!best || best.d > REACH || best.d < 4) return null;
    const { road, a, b, t } = best;
    if (!STREETS.has(road.kind) || road.bridge || road.ramp || road.w === 7 || t <= 0 || t >= 1) return null;
    return { road, x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t };
  }
  /** Whether another street meets this one close by. */
  const corner = ({ road, x, z }) =>
    [...lines.near(x, z, CORNER)].some(({ road: o, a, b }) => {
      if (o === road || o.kind === "path" || !o.kind || o.kind === "rail") return false;
      const { d } = toSegment(x, z, a, b);
      if (d > CORNER) return false;
      // The other carriageway and the street under its next number run along.
      const [p, q] = road.p.reduce(
        (near, c, i) => (i && toSegment(x, z, road.p[i - 1], c).d < 0.5 ? [road.p[i - 1], c] : near),
        [road.p[0], road.p[1]],
      );
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return Math.abs((q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1])) / l < 0.9;
    });

  for (const area of estates) {
    const [ring] = area.rings,
      box = area.box ?? boxOf(ring);
    let towers = 0;
    for (const { h: height, box: h } of homes.within(box)) {
      if (height >= TOWER && overlap(h, box) && inside(ring, (h[0] + h[1]) / 2, (h[2] + h[3]) / 2)) towers++;
      if (towers === TOWERS) break;
    }
    if (towers < TOWERS) continue;
    const enters = [...lines.within(box)].some(({ road: { kind }, a, b }) =>
      (kind === "service" || kind === "minor") && inside(ring, ...a) !== inside(ring, ...b));
    if (enters) continue;

    around = kept.filter((o) => overlap(o.box, box));
    const nodes = crossings.filter(([x, z]) => x > box[0] - 1 && x < box[1] + 1 && z > box[2] - 1 && z < box[3] + 1);
    const places = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) * METRES;
      for (let s = STEP / 2; s < l; s += STEP) {
        const x = a[0] + ((b[0] - a[0]) * s) / l,
          z = a[1] + ((b[1] - a[1]) * s) / l,
          foot = streetAt(x, z);
        if (!foot) continue;
        const d = Math.hypot(x - foot.x, z - foot.z) * METRES,
          ux = ((x - foot.x) * METRES) / d,
          uz = ((z - foot.z) * METRES) / d;
        // The boundary runs along the street here, and the estate lies behind it.
        if (Math.abs((ux * (b[0] - a[0]) + uz * (b[1] - a[1])) * METRES) / l > 0.5) continue;
        const at = (m) => [x + (ux * m) / METRES, z + (uz * m) / METRES];
        // Across from a crossing, but never on it.
        const near = Math.min(...nodes.map(([u, v]) => Math.hypot(u - foot.x, v - foot.z) * METRES));
        if (near < 11 || corner(foot)) continue;
        let deep = 0;
        while (deep < DEEPEST) {
          const [u, v] = at(deep + 4);
          if (!inside(ring, u, v) || !free(u, v, WIDTH / 2 + SPARE)) break;
          deep += 4;
        }
        if (deep < LEAST) continue;
        const score = Math.min(deep, 46) + SUITS[foot.road.kind] + (near < 45 ? 56 - near : 0);
        places.push({ foot, at, deep, score, x, z });
      }
    });
    places.sort((p, q) => q.score - p.score);
    const chosen = [];
    for (const place of places) {
      if (chosen.length >= (sizeOf(ring) > WIDE ? 2 : 1)) break;
      if (chosen.some((o) => Math.hypot(o.x - place.x, o.z - place.z) * METRES < APART)) continue;
      chosen.push(place);
      const { foot, at, deep } = place;
      // The circle takes the end of the drive where there is room for one.
      let end = deep - WIDTH / 2,
        circle = null;
      for (let m = deep; m > LEAST && !circle; m -= 4) {
        const [u, v] = at(m - CIRCLE);
        if (!free(u, v, CLEAR)) continue;
        circle = [u, v];
        end = m - 2 * CIRCLE;
      }
      const road = (p) => ({ kind: "service", bridge: false, estimated: true, w: WIDTH, p, box: boxOf(p, 0.2) });
      added.push(road([[foot.x, foot.z], at(end)]));
      if (!circle) continue;
      const start = Math.atan2(at(end)[1] - circle[1], at(end)[0] - circle[0]);
      added.push(road(Array.from({ length: 17 }, (_, k) => [
        circle[0] + (Math.cos(start + (k * Math.PI) / 8) * CIRCLE) / METRES,
        circle[1] + (Math.sin(start + (k * Math.PI) / 8) * CIRCLE) / METRES,
      ])));
    }
  }
  return added;
}
