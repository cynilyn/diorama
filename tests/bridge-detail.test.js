import test from "node:test";
import assert from "node:assert/strict";
import { bridgeDetails, waterBridges } from "#engine/bridge-detail.js";
import { deckLevels, METRES } from "#engine/walk-path.js";

const { loadRegion, regionGround } = await import("#engine/region.js");

const flat = () => 0;
const metres = (points) => points.map((q) => q.map((n) => n / METRES));
const boxed = (o, p) => {
  const xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return { ...o, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const road = (points, more = {}) => {
  const p = metres(points);
  return boxed({ kind: "secondary", w: 12, bridge: true, p, ...more }, p);
};
const river = (z0 = -200, z1 = 200) => {
  const ring = metres([[-30, z0], [30, z0], [30, z1], [-30, z1]]);
  return boxed({ kind: "water", rings: [ring] }, ring);
};
const mapOf = (roads, areas = [river()], streams = []) => ({ roads, areas, streams });

class Batch {
  vertices = [];
  index = [];
  push(x, y, z, nx, ny, nz, c, u, v, kind) {
    return this.vertices.push({ x, y, z, n: [nx, ny, nz], c, kind }) - 1;
  }
}
function build(map, { ground = flat, compact = false } = {}) {
  const batch = new Batch(),
    count = bridgeDetails(map, ground, compact).add(batch);
  return { ...batch, count };
}
const straight = [[-60, 0], [0, 0], [60, 0]]; // 120 m along +x
/** Highest and lowest vertex relative to the deck of a straight bridge along +x. */
function deckAt(r, ground = flat) {
  const levels = deckLevels(r, ground);
  return (x) => {
    let i = 1;
    while (i < r.p.length - 1 && r.p[i][0] < x) i++;
    const t = (x - r.p[i - 1][0]) / (r.p[i][0] - r.p[i - 1][0]);
    return levels[i - 1] + (levels[i] - levels[i - 1]) * Math.max(0, Math.min(1, t));
  };
}

test("only drawn bridges over water get details", () => {
  const over = (r, ...rest) => waterBridges(mapOf([r], ...rest), flat).length;
  assert.equal(over(road(straight)), 1);
  assert.equal(over(road(straight), []), 0);
  assert.equal(over(road(straight, { bridge: false })), 0);
  assert.equal(over(road(straight, { w: 5, kind: "minor" })), 0);
  assert.equal(over(road(straight, { w: 34, kind: "runway" })), 0);
  const p = metres([[0, -50], [0, 50]]);
  assert.equal(over(road(straight), [], [boxed({ w: 6, p }, p)]), 1);
  assert.equal(over(road(straight), [], [boxed({ w: 3, p }, p)]), 0, "a drain");
});

test("railings, ledges and posts lean with the ends of a deck", () => {
  const p = [[-60, 0], [-40, 0], [40, 0], [60, 0]],
    levels = [0.0015, 0.02, 0.02, 0.0015],
    banks = [0.1, 0, 0, -0.2];
  for (const compact of [false, true]) {
    const [level, leaning] = [{}, { banks }].map((more) => build(mapOf([road(p, { levels, ...more })]), { compact }).vertices);
    assert.equal(leaning.length, level.length);
    let moved = 0;
    level.forEach(({ x, y, z }, i) => {
      const bank = x < 0 ? 0.1 * Math.max(0, (-x * METRES - 40) / 20) : -0.2 * Math.max(0, (x * METRES - 40) / 20),
        rise = leaning[i].y - y;
      if (rise) moved++;
      // The posts at the ends are upright, with a level head.
      const deep = y < -0.005,
        post = Math.abs(x) * METRES > 59 && y > 0.0015 + 0.0165;
      if (!deep) assert.ok(Math.abs(rise - bank * z) < (post ? 0.001 : 0.0006), `${x * METRES}, ${z * METRES}: ${rise}, not ${bank * z}`);
    });
    assert.ok(moved > 40, `${moved}`);
  }
});

test("every triangle faces the way its normals point", () => {
  const bent = road([[-60, -20], [-10, 0], [60, 30]]);
  for (const compact of [false, true]) {
    const { vertices, index } = build(mapOf([bent]), { compact });
    assert.ok(index.length > 300);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => vertices[k]);
      const u = [b.x - a.x, b.y - a.y, b.z - a.z],
        v = [c.x - a.x, c.y - a.y, c.z - a.z];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const facing = [a, b, c].reduce((sum, q) => sum + q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2], 0);
      assert.ok(facing > 0, `triangle ${i / 3}`);
    }
    for (const { x, y, z, n } of vertices) {
      assert.ok([x, y, z].every(Number.isFinite));
      assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-3);
    }
  }
});

test("the carriageway and its pavements stay free", () => {
  const r = road(straight),
    { vertices } = build(mapOf([r])),
    deck = deckAt(r);
  // walk-path.js lets people walk up to 0.8 m beside the carriageway.
  const above = vertices.filter((q) => q.y > deck(q.x) + 1e-6);
  assert.ok(above.length > 100);
  assert.ok(above.every((q) => Math.abs(q.z) * METRES > r.w / 2 + 0.8 + 0.2));
  // Nothing towers over the bridge or reaches far beyond its parapets.
  assert.ok(vertices.every((q) => q.y < deck(q.x) + 0.0225 && Math.abs(q.z) * METRES < r.w / 2 + 2.4));
});

test("a low deck shows the heads of its piers, clear of a riverside path", () => {
  const r = road([[-60, 0], [60, 0]]), // without a point between, no arch
    top = deckLevels(r, flat)[0];
  const heads = (map) =>
    build(map).vertices.filter((q) => q.n[1] === 1 && q.y < top - 0.01 && Math.abs(q.z) * METRES > 8);
  const all = heads(mapOf([r]));
  // Three piers, two sides, two outer corners each.
  assert.equal(all.length, 12);
  assert.ok(all.every((q) => q.y > 0.005), "they stand out of the water");
  const path = road([[0, 7], [0, 80]], { kind: "path", w: 2, bridge: false });
  const left = heads(mapOf([r, path]));
  assert.equal(left.length, 10);
  assert.ok(!left.some((q) => q.z > 0 && Math.abs(q.x) * METRES < 3));
});

test("both ends rest on the ground", () => {
  const slope = (x) => x * 0.01,
    r = road(straight);
  const { vertices } = build(mapOf([r]), { ground: slope });
  const levels = deckLevels(r, slope);
  for (const [end, y, way] of [[r.p[0], levels[0], -1], [r.p.at(-1), levels.at(-1), 1]]) {
    // The abutment: as wide as the deck, from its edge into the ground.
    const face = vertices.filter((q) => Math.abs(q.x - end[0]) < 1e-9 && q.n[0] === way);
    const full = face.filter((q) => Math.abs(Math.abs(q.z) * METRES - r.w / 2 - 1.5) < 1e-6);
    assert.ok(full.some((q) => Math.abs(q.y - y) < 1e-9));
    assert.ok(full.some((q) => q.y < slope(end[0])));
  }
});

test("bridges that continue each other have no wall or posts at the joint", () => {
  const joined = mapOf([road([[-60, 0], [0, 0]]), road([[0, 0], [60, 0]])]);
  const { vertices, count } = build(joined);
  assert.equal(count.bridges, 2);
  const joint = vertices.filter((q) => Math.abs(q.x) * METRES < 1 && Math.abs(q.z) * METRES > 7);
  assert.ok(joint.length);
  assert.ok(joint.every((q) => q.y < deckLevels(joined.roads[0], flat)[1] + 0.018));
  assert.ok(!vertices.some((q) => Math.abs(q.x) < 1e-9 && q.y < -0.0151));
});

test("piers stand in the ground, under the girders, on long bridges only", () => {
  // A river bed lower than the banks leaves room below the deck.
  const bed = (x) => (Math.abs(x) * METRES < 45 ? -0.06 : 0);
  const long = build(mapOf([road(straight)]), { ground: bed }),
    short = build(mapOf([road([[-14, 0], [14, 0]])]), { ground: bed });
  const deepOf = (o) => o.vertices.filter((q) => q.y < -0.061);
  assert.ok(deepOf(long).length >= 24);
  assert.equal(deepOf(short).filter((q) => Math.abs(q.x) * METRES < 12).length, 0);
  assert.ok(deepOf(long).every((q) => Math.abs(q.z) * METRES <= 6 + 1.5));
});

test("piers keep clear of roads, paths and tracks below", () => {
  // A river bed that leaves room for them below the girders.
  const bed = { ground: (x) => (Math.abs(x) * METRES < 55 ? -0.06 : 0) },
    feet = (o) => o.vertices.filter((q) => q.y < -0.061 && q.n[1] === 0);
  const free = feet(build(mapOf([road(straight)]), bed));
  assert.ok(free.length);
  const x = 0; // the middle pier of four spans
  assert.ok(free.some((q) => Math.abs(q.x * METRES - x) < 1));
  for (const [kind, w] of [["path", 2], ["minor", 6], ["rail", 5]]) {
    const below = road([[x, -80], [x, 80]], { kind, w, bridge: false });
    const piers = feet(build(mapOf([road(straight), below]), bed));
    assert.ok(piers.every((q) => Math.abs(q.x * METRES - x) > w / 2 + 1), kind);
    assert.ok(piers.length, "the others remain");
  }
});

test("a carriageway that joins the deck finds no railing in its way", () => {
  const main = road(straight),
    ramp = road([[0, 0], [0.5, 60]], { kind: "primary", w: 7 });
  // Keep the ramp at the height of the deck where the two meet.
  const level = deckLevels(main, flat)[1];
  const ground = (x, z) => (z * METRES > 30 || z === 0 && x === 0 ? level - 0.02 : 0);
  const { vertices } = build(mapOf([main, ramp]), { ground });
  const y = deckAt(main, ground)(0);
  const across = vertices.filter(
    (q) => q.y > y + 0.001 && Math.abs(q.x) * METRES < 3 && q.z * METRES > 6.5 && q.z * METRES < 8.5,
  );
  assert.equal(across.length, 0);
});

test("expressways have barriers without railings, tracks have no reflectors", () => {
  const kinds = (kind, w) => {
    const r = road(straight, { kind, w }),
      { vertices } = build(mapOf([r])),
      deck = deckAt(r);
    return {
      top: Math.max(...vertices.map((q) => q.y - deck(q.x))),
      lit: vertices.filter((q) => q.kind === -4).length,
    };
  };
  const street = kinds("secondary", 12),
    fast = kinds("motorway", 16),
    rail = kinds("rail", 5 + 2);
  assert.ok(street.top > 0.016 && street.lit > 0);
  assert.ok(fast.top < 0.0145 && fast.lit > 0);
  assert.ok(rail.top < 0.0115 && rail.lit === 0);
});

test("the example: every bridge gets its details, and the map stays as it is", (t) => {
  const map = loadRegion(),
    before = JSON.stringify(map.roads);
  for (const compact of [false, true]) {
    const { count, vertices, index } = build(map, { ground: regionGround, compact });
    t.diagnostic(`${compact ? "compact" : "desktop"} ${JSON.stringify(count)}`);
    assert.equal(count.vertices, vertices.length);
    assert.equal(count.structures, count.bridges, "none is left as a bare deck");
    assert.ok(count.bridges === 2 && count.furnished === 2, JSON.stringify(count));
    assert.ok(index.every((i) => i >= 0 && i < vertices.length));
    assert.ok(vertices.every((q) => Number.isFinite(q.x + q.y + q.z) && q.n.every(Number.isFinite)));
  }
  assert.equal(JSON.stringify(map.roads), before);
});
