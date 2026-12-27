// What the plan of the town has of the open land: piers and quays, chimneys, masts and lighthouses,
// rows of trees, petrol stations, and also the parts of golf courses, driving ranges, power
// lines and cable cars. Reads the lines of outdoors.json, which maker/town.mjs writes. Pure data in map units.

const GRID = 1000; // steps of a line in a unit

/** The points of a line that is told as its first one and the steps between the others. */
export function pointsOf(line) {
  let [x, z] = [0, 0];
  const points = [];
  for (let i = 0; i < line.length; i += 2) {
    x += line[i];
    z += line[i + 1];
    points.push([x / GRID, z / GRID]);
  }
  return points;
}

const EVERY = 7.5; // metres between two trees of a row
/** The trees of the rows `rows`, { p } each, as [x, z, of which row], and the single ones. */
export function treesOf({ rows, trees }, unit) {
  const list = trees.map(([x, z]) => [x, z, x + z]);
  for (const { p } of rows) {
    let next = 0;
    for (let i = 1; i < p.length; i++) {
      const [[a, b], [c, d]] = [p[i - 1], p[i]],
        l = Math.hypot(c - a, d - b) * unit;
      let s = next;
      for (; s < l; s += EVERY) list.push([a + ((c - a) * s) / l, b + ((d - b) * s) / l, p[0][0]]);
      next = s - l;
    }
  }
  return list;
}

const KERB = 0.7, // metres from the edge of a carriageway to the middle of a trunk
  TRIES = 3; // from one carriageway to the next
/**
 * The `trees` of treesOf() with those that would stand on a carriageway beside it, as the lines of
 * trees and the widths of streets come from different hands. Where streets are on all sides there is
 * no tree. `near(box)` lists the roads { p, w } that may meet a box.
 */
export function offLanes(trees, near, unit) {
  return trees.flatMap(([x, z, row]) => {
    for (let n = 0; n <= TRIES; n++) {
      let worst = null;
      for (const { p, w, kind, bridge, sunk } of near([x, x, z, z])) {
        if (kind === "path" || bridge || sunk) continue;
        for (let i = 1; i < p.length; i++) {
          const [[a, b], [c, d]] = [p[i - 1], p[i]],
            [dx, dz] = [c - a, d - b],
            l2 = dx * dx + dz * dz || 1,
            t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / l2)),
            [u, v] = [x - a - t * dx, z - b - t * dz],
            far = Math.hypot(u, v),
            deep = w / 2 + KERB - far * unit;
          if (deep <= 0.01 || (worst && deep <= worst.deep)) continue;
          // From the very middle of a street either side will do.
          const l = Math.sqrt(l2);
          worst = { deep, way: far * unit > 0.05 ? [u / far, v / far] : [-dz / l, dx / l] };
        }
      }
      if (!worst) return [[x, z, row]];
      x += (worst.way[0] * worst.deep) / unit;
      z += (worst.way[1] * worst.deep) / unit;
    }
    return [];
  });
}

const PARTS = { f: "fairway", g: "green", b: "bunker", t: "tee" };

/** All of the `facts` as lists of { p } and more, with the box of each by `bound(item, points)`. */
export function readOutdoors(facts, bound) {
  const shape = (more, line) => {
    const p = pointsOf(line);
    return bound({ ...more, p }, p, 0);
  };
  return {
    golf: facts.golf.map(([part, line]) => shape({ part: PARTS[part] }, line)),
    ranges: facts.ranges.map((line) => shape({}, line)),
    wires: facts.wires.map(([kv, circuits, line, posts]) => shape({ kv, circuits, posts }, line)),
    ropes: (facts.ropes ?? []).map((line, i) => ({ ...shape({}, line), high: facts.ropeHigh?.[i] })), // of cable cars, a stand at each point
    rows: facts.rows.map((line) => shape({}, line)),
    piers: facts.piers.map(([wide, line, pond]) => shape({ wide, pond: Boolean(pond), hut: pond === 2 }, line)),
    quays: (facts.quays ?? []).map(([wide, line]) => shape({ wide }, line)),
    aprons: (facts.aprons ?? []).map((line) => shape({}, line)), // concrete beside them, without an edge
    trams: facts.trams ?? [], // { p, stops } in units
    trees: facts.trees,
    exits: facts.exits,
    fuel: facts.fuel,
    elders: facts.elders ?? [], // the middles of the small parks around the old tree of a village
    poles: facts.poles ?? [], // places in the blocks whose lanes have poles
    tall: facts.tall.map(([kind, x, z, wide, high, color]) => ({ kind, x, z, wide, high, red: color === "red" })),
  };
}
