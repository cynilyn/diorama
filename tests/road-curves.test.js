// Rounds made up bends, and compares the rounded roads of the example town with the mapped ones:
// no road may leave its course by much, lose a junction, or come closer to a wall.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
const { loadRegion } = await import("#engine/region.js");
const { leadAround } = await import("#engine/path-detours.js");
const { CURVES, piecesOf, roundBends, smoothRoads } = await import("#engine/road-curves.js");
const { default: underpasses } = await import("#town/underpasses.json");

const UNIT = 150;
const metres = (p) => p.map(([x, z]) => [x * UNIT, z * UNIT]);
const units = (p) => p.map(([x, z]) => [x / UNIT, z / UNIT]);
function toLine([x, z], line) {
  let least = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1],
      dx = line[i][0] - ax,
      dz = line[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return least;
}
/** Degrees that a line turns by at its inner points. */
const turns = (p) =>
  p.slice(1, -1).map((q, i) => {
    const [a, b] = [i + 1, i + 2].map((k) => Math.atan2(p[k][1] - p[k - 1][1], p[k][0] - p[k - 1][0]));
    return (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) * 180) / Math.PI;
  });
const bend = (degrees, arm = 80) => {
  const a = (degrees * Math.PI) / 180;
  return units([[-arm, 0], [0, 0], [Math.cos(a) * arm, Math.sin(a) * arm]]);
};

test("a bend becomes a gentle curve between the same ends", () => {
  for (const kind of Object.keys(CURVES))
    for (const degrees of [CURVES[kind].radius > 40 ? 5 : 15, 20, 45, 90]) {
      const old = bend(degrees),
        p = roundBends(old, CURVES[kind], UNIT);
      assert.deepEqual([p[0], p.at(-1)], [old[0], old.at(-1)]);
      assert.equal(p.length, old.length + piecesOf(degrees, CURVES[kind].step), `${kind}, ${degrees} degrees`);
      const most = Math.max(...turns(p));
      assert(most < Math.max(degrees * 0.6, 1), `${kind}: a corner of ${most.toFixed(1)} in ${degrees} degrees`);
      for (const q of metres(p)) {
        const off = toLine(q, metres(old));
        assert(off <= CURVES[kind].drift + 1e-6, `${kind}: ${off.toFixed(2)} m off its course`);
      }
    }
});

test("what is straight, a real corner, or too short stays as it is", () => {
  for (const p of [bend(2), bend(110), bend(170), bend(40, 1), bend(40).slice(0, 2)])
    assert.deepEqual(roundBends(p, CURVES.secondary, UNIT), p);
});

test("neighbouring bends never overlap", () => {
  const zigzag = units([[0, 0], [12, 0], [20, 6], [32, 6], [40, 0], [52, 0]]);
  const p = metres(roundBends(zigzag, CURVES.primary, UNIT));
  for (let i = 1; i < p.length; i++) assert(p[i][0] > p[i - 1][0], `It turns back at ${p[i]}`);
});

test("junctions, and bends beside a place that has no room, keep their points", () => {
  const road = (p) => ({ kind: "secondary", w: 12, p });
  const make = () => [road(bend(40)), road(units([[0, 0], [0, -60]]))];
  const [old] = make();
  assert.deepEqual(smoothRoads(make(), UNIT)[0].p, old.p, "The junction moved");
  const alone = () => [road(bend(40))];
  assert(smoothRoads(alone(), UNIT)[0].p.length > 3);
  assert.deepEqual(smoothRoads(alone(), UNIT, { places: units([[5, 10]]) })[0].p, old.p);
  const told = [];
  smoothRoads([...alone(), road(bend(1).map(([x, z]) => [x, z + 1]))], UNIT, { bound: (r) => told.push(r) });
  assert.equal(told.length, 1, "Only a road that changed needs a new box");
  // Runways are straight.
  assert.equal(smoothRoads([{ ...old, kind: "runway" }], UNIT)[0].p, old.p);
});

/* ---------- The example town ---------- */

const mapped = loadRegion({ curves: false }),
  map = loadRegion();
// Footpaths go around sports grounds in both, see path-detours.js.
mapped.roads = leadAround(mapped, UNIT, (road, p) => {
  const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  road.box = [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2];
});

test("every road of the map keeps to its course, its ends and its box", (t) => {
  // Flyovers cut roads up, each map in its own way, so roads are only compared by course.
  let count = 0;
  // The way to a tunnel goes straight on to the portal, which may lie some metres further, or
  // follows the tunnel until there is room for it.
  const tunnels = underpasses.roads.map(({ kind, p }) => {
    const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
    return { kind, p, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
  });
  const longer = (p) => {
    const beyond = ([ax, az], [bx, bz]) => {
      const l = Math.hypot(ax - bx, az - bz) * UNIT || 1;
      return [ax + ((ax - bx) * 30) / l, az + ((az - bz) * 30) / l];
    };
    return [beyond(p[0], p[1]), ...p, beyond(p.at(-1), p.at(-2))];
  };
  const grid = new Map();
  const cells = ([x0, x1, z0, z1], pad) => {
    const list = [];
    for (let i = Math.floor(x0 - pad); i <= Math.floor(x1 + pad); i++)
      for (let j = Math.floor(z0 - pad); j <= Math.floor(z1 + pad); j++) list.push(`${i},${j}`);
    return list;
  };
  // A track may lie on a deck in one of the maps and beside it in the other.
  const onDecks = mapped.roads.flatMap(({ tracks = [], box, kind }) => tracks.map((p) => ({ p, box, kind })));
  for (const road of [...mapped.roads, ...onDecks])
    for (const key of cells(road.box, 0)) {
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(road);
    }
  for (const { p, box, kind, estimated, tracks, sunk, aside, parted = 0, longer: into } of map.roads) {
    for (const [x, z] of p)
      assert(box[0] <= x && x <= box[1] && box[2] <= z && z <= box[3], `${kind} at ${p[0]}: box`);
    // Estimates follow the rounded roads, and the decks of railways lie between two tracks.
    if (!CURVES[kind] || estimated || tracks) continue;
    count++;
    const same = [...new Set(cells(box, 0.1).flatMap((key) => grid.get(key) ?? [])), ...(sunk || into ? tunnels : [])].filter(
      (o) => o.kind === kind,
    );
    for (const q of p) {
      const near = same.filter(
        ({ box: b }) =>
          b[0] - 0.1 < q[0] && q[0] < b[1] + 0.1 && b[2] - 0.1 < q[1] && q[1] < b[3] + 0.1,
      );
      const off = Math.min(...near.map((o) => toLine(q, sunk ? longer(o.p) : o.p))) * UNIT;
      // Those beside a cutting make room for it, see underpasses.js, and so do both directions
      // of one road for each other, see carriageways.js.
      assert(off <= (sunk ? 2 : CURVES[kind].drift) + (aside ? 6.5 : 0) + parted + 0.01, `${kind} at ${q}: ${off.toFixed(2)} m off`);
    }
  }
  t.diagnostic(`${count} roads`);
});
