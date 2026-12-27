import test from "node:test";
import assert from "node:assert/strict";
import { Group } from "three";
import { METRES, VERTICAL } from "#engine/walk-path.js";

const { addUnderpasses, bentBy, cuttings, passages, planUnderpasses, sinkApproaches, UNDERPASS_BUDGET } = await import("#engine/underpasses.js");
const { createWalkPath, decksOf, deckLevels } = await import("#engine/walk-path.js");
const { overlap } = await import("#engine/terrain-cuts.js");
const { loadRegion, regionGround } = await import("#engine/region.js");
const { createObstacles } = await import("#engine/walk.js");

const metres = (points) => points.map((q) => q.map((n) => n / METRES));
const boxed = (o, p) => {
  const xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return { ...o, p, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const road = (points, w = 12, more = {}) =>
  boxed({ kind: "secondary", w, bridge: false, ...more }, metres(points));
const tunnel = (points, open = [true, true], w = 12) => ({ p: metres(points), w, kind: "secondary", open });
const mapOf = (roads, buildings = []) => ({ roads, buildings, areas: [], streams: [] });

class Batch {
  vertices = [];
  index = [];
  push(x, y, z, nx, ny, nz, c, u, v, kind) {
    return this.vertices.push({ x, y, z, n: [nx, ny, nz], c, u, v, kind }) - 1;
  }
}
function build(map, roads, { ground = () => 0, compact = false } = {}) {
  const batch = new Batch(),
    count = addUnderpasses(batch, map, ground, compact, { source: roads && { roads } });
  return { ...batch, count };
}
// A road along +x that goes below a street at x = 30.
const west = road([[-120, 0], [0, 0]]),
  east = road([[60, 0], [180, 0]]),
  street = road([[30, -80], [30, 80]]),
  below = tunnel([[0, 0], [60, 0]]),
  inwards = { ...below, open: [true, false] };

function facesOutward({ vertices, index }) {
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3).map((k) => vertices[k]);
    const u = [b.x - a.x, b.y - a.y, b.z - a.z],
      v = [c.x - a.x, c.y - a.y, c.z - a.z];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // Slivers without an area have no direction.
    if (Math.hypot(...n) < 1e-12) continue;
    assert.ok(n[0] * a.n[0] + n[1] * a.n[1] + n[2] * a.n[2] > 0, `triangle ${i / 3}`);
  }
  for (const { x, y, z, n } of vertices) {
    assert.ok([x, y, z].every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-3);
  }
}

test("both mouths lie on their approaches and leave the street above free", () => {
  const map = mapOf([west, east, street]);
  for (const compact of [false, true]) {
    const mouth = build(map, [below], { compact });
    assert.equal(mouth.count.portals, 2);
    assert.equal(mouth.count.vertices, mouth.vertices.length);
    facesOutward(mouth);
    for (const { x } of mouth.vertices) assert.ok(Math.abs(x * METRES - 30) > 6);
    assert.ok(mouth.vertices.some(({ x }) => x * METRES < -30));
    assert.ok(mouth.vertices.some(({ x }) => x * METRES > 90));
    assert.ok(mouth.vertices.some(({ kind }) => kind === -3), "lamps");
  }
});

test("only real entrances with an approach get a mouth", () => {
  const map = mapOf([west, east]);
  assert.equal(build(map, [inwards]).count.portals, 1);
  assert.equal(build(map, [{ ...below, open: [false, false] }]).count.portals, 0);
  assert.equal(build(mapOf([west]), [inwards]).count.portals, 1);
  // Shorter ones that are open at both ends lead through a building, at street level.
  const passage = tunnel([[0, 0], [10, 0]], [true, true], 4);
  assert.equal(build(map, [passage]).count.portals, 0);
  assert.deepEqual(passages({ roads: [passage, below] }).map(({ p, bridge }) => [p, bridge]), [[passage.p, false]]);
});

test("a mouth moves back for a close street and gives way where nothing fits", () => {
  const close = road([[5, -80], [5, 80]]);
  const [site] = planUnderpasses(mapOf([west, close]), { roads: [below] });
  assert.ok(site.at < 0);
  const crowded = [4, -5, -12, -18, -24].map((x) => road([[x, -80], [x, 80]]));
  const one = { roads: [inwards] };
  // Then the way down may begin behind the streets, further along the tunnel.
  const [deep] = planUnderpasses(mapOf([west, ...crowded]), one);
  assert.ok(deep.start > 4 + 6 && deep.at < 60 * 0.85, `${deep.start} to ${deep.at}`);
  crowded.push(...[16, 28, 40, 52].map((x) => road([[x, -80], [x, 80]])));
  assert.equal(planUnderpasses(mapOf([west, ...crowded]), one).length, 0);
  const house = boxed({}, metres([[-30, 5], [58, 5], [58, 20], [-30, 20]]));
  assert.equal(planUnderpasses(mapOf([west], [house]), one).length, 0);
});

test("the approach ends before a side street", () => {
  const side = road([[-40, 0], [-40, 80]], 6);
  const [site] = planUnderpasses(mapOf([west, side]), { roads: [below] });
  assert.ok(site.length <= 37 && site.length >= 15);
});

test("the carriageways of a divided road share one portal", () => {
  const twins = [-7, 7].map((z) => road([[-120, z], [0, z]], 16));
  const pair = [-7, 7].map((z) => tunnel([[0, z], [60, z]], [true, false], 16));
  const sites = planUnderpasses(mapOf(twins), { roads: pair });
  assert.equal(sites.length, 1);
  assert.equal(sites[0].mouths.length, 2);
  const [[, a], [b]] = sites[0].mouths;
  assert.ok(b > a);
  facesOutward(build(mapOf(twins), pair));
});

test("the land between two carriageways stays, unless it is too narrow", () => {
  const sites = (gap) => {
    const at = (gap + 12) / 2;
    return planUnderpasses(mapOf([-at, at].map((z) => road([[-120, z], [0, z]]))), {
      roads: [-at, at].map((z) => tunnel([[0, z], [60, z]], [true, false])),
    });
  };
  const [[narrow], [wide]] = [1, 6].map(sites);
  assert.deepEqual([narrow.pits.length, wide.pits.length], [1, 2]);
  assert.equal(cuttings([narrow, wide]).length, 3);
  assert.ok(wide.pits[1].left - wide.pits[0].right > 3);
});

test("the road goes down between walls that hold the land, and the land goes on above the portal", () => {
  const slope = (x, z) => x * 0.05 + z * 0.02;
  for (const compact of [false, true]) {
    const map = mapOf([west]),
      [site] = planUnderpasses(map, { roads: [below] }),
      mouth = build(map, [inwards], { ground: slope, compact });
    facesOutward(mouth);
    const { frame, start, at, left, right, depth } = site;
    assert.ok(depth > 4.5 && at - start >= 60);
    let lowest = 0;
    for (const { x, y, z, n } of mouth.vertices) {
      const [s, t] = frame.from([x, z]),
        h = (y - slope(x, z)) / VERTICAL;
      lowest = Math.min(lowest, h);
      // Nothing stands higher than the parapet, before, beside or behind the mouth.
      assert.ok(h < 1.2, `${h} at ${s}`);
      if (t < left - 0.01 || t > right + 0.01) assert.fail(`${t} lies beside the cutting`);
      // The floor is level with the road where it begins.
      if (n[1] === 1 && Math.abs(s - start) < 1e-6 && t > left + 0.5 && t < right - 0.5) assert.ok(Math.abs(h) < 1e-6);
      // Behind the portal all but its parapet lies below the land.
      if (s > at + 0.5) assert.ok(h < -0.2, `${h}`);
    }
    assert.ok(Math.abs(lowest + depth) < 0.5, `${lowest}`);
  }
});

test("after dark the lamps go on down the ramp to the portal, and the tunnel ends dark", () => {
  const STREETLIT = -1.75; // code of the `facade` attribute, as in region.js
  const floorOf = (kind, length) => {
    const ends = [[-length - 30, 0], [0, 0]];
    const { vertices } = build(mapOf([road(ends, 12, { kind })]), [{ ...tunnel([[0, 0], [60, 0]], [true, false]), kind }]);
    return vertices.filter(({ n, kind: code }) => code === STREETLIT && n[1] === 1)
      .map(({ x, u, v }) => ({ s: x * METRES, u, v })).sort((a, b) => a.s - b.s);
  };
  // As in the shader of region.js.
  const light = ({ u, v }) => {
    const lamp = u - 32 * Math.round(u / 32);
    return Math.exp((-lamp * lamp) / 60) * (1 - v);
  };
  for (const length of [15, 40, 90]) {
    const floor = floorOf("secondary", length),
      // The ramp lies in one stretch, and what shows of the tunnel in another.
      portal = floor.filter(({ s }) => Math.abs(s) < 0.01);
    assert.ok(floor.length > 8 && portal.length >= 4);
    for (const q of portal) assert.ok(light(q) > 0.75, "a lamp at the portal");
    assert.ok(light(floor[0]) > 0.3 && light(floor[0]) < 0.6, "no step of light where the ramp begins");
    assert.equal(light(floor.at(-1)), 0);
  }
  assert.ok(light(floorOf("service", 40)[0]) < light(floorOf("secondary", 40)[0]) / 2);
});

test("the road of the map follows the ramp, whichever way it was drawn", () => {
  const slope = (x, z) => x * 0.05 + z * 0.02;
  for (const back of [false, true])
    for (const parts of [1, 3]) {
      // In one piece, or in pieces that the cutting takes whole.
      const line = [[-160, 0], [-60, 0.3], [-20, 0], [0, 0]],
        pieces = parts === 1 ? [line] : [line.slice(0, 2), line.slice(1, 3), line.slice(2)];
      const map = mapOf(pieces.map((p) => road(back ? [...p].reverse() : p, 12, { flow: { oneway: back ? -1 : 1 } })));
      const sites = planUnderpasses(map, { roads: [inwards] }),
        [{ frame, start, at, rows, depth, mouths }] = sites;
      const before = map.roads.length;
      sinkApproaches(map, sites, slope, (o, p) => Object.assign(o, boxed({}, p)));
      assert.equal(map.roads.length, before + 1);
      const sunk = map.roads.filter((r) => r.sunk),
        open = map.roads.filter((r) => !r.sunk);
      assert.ok(sunk.length >= 1 && open.length >= 1);
      const s = (q) => frame.from(q)[0];
      for (const r of open) for (const q of r.p) assert.ok(s(q) < start + 1e-6);
      for (const r of sunk) {
        assert.equal(r.levels.length, r.p.length);
        assert.equal(r.banks.length, r.p.length);
        assert.deepEqual(r.flow, { oneway: back ? -1 : 1 }, "traffic goes the same way");
        assert.ok(r.p.slice(1).every((q, i) => (s(q) - s(r.p[i])) * (back ? -1 : 1) > 0), "in one direction");
        r.p.forEach((q, i) => {
          const h = (r.levels[i] - slope(...q)) / VERTICAL;
          assert.ok(h <= 1e-6 && h > -depth - 0.5, `${h}`);
          // It leans as the land does, seen along the road.
          const lean = (0.02 * frame.ux - 0.05 * frame.uz) * (back ? -1 : 1);
          assert.ok(Math.abs(r.banks[i] - lean) < 1e-6);
        });
      }
      const all = sunk.flatMap((r) => r.p.map((q, i) => [s(q), (r.levels[i] - slope(...q)) / VERTICAL])).sort((a, b) => a[0] - b[0]);
      assert.ok(Math.abs(all[0][0] - start) < 1e-6 && Math.abs(all[0][1]) < 1e-6);
      assert.ok(all.at(-1)[0] > at && Math.abs(all.at(-1)[1] + depth) < 0.1);
      // It has a point wherever the floor bends, so that its paint lies on it.
      for (const r of rows) assert.ok(all.some(([at]) => Math.abs(at - r) < 0.06), `${r}`);
      assert.ok(mouths.every(([a, b]) => a < 0 && b > 0));
      // It is no bridge, and nobody walks on it.
      assert.equal(decksOf(map, slope).size, 0);
      const [x, z] = frame.to((start + at) / 2, 0),
        path = createWalkPath({ ...map, buildings: [] }, slope, { crossings: [] });
      const [u, v] = [path.start(x, z)].map((spot) => [spot.x, spot.z])[0];
      assert.ok(s([u, v]) < start + 2, "a walk begins outside");
    }
});

test("walkers stop at the whole edge of a cutting", () => {
  // Turned by an angle, so that the posts must be too.
  const turn = ([s, t]) => [s * 0.8 - t * 0.6, s * 0.6 + t * 0.8];
  const twins = (kind) => [-7, 7].map((t) => road([[-120, t], [0, t]].map(turn), 12, { kind }));
  const pair = [-7, 7].map((t) => tunnel([[0, t], [60, t]].map(turn), [true, false]));
  const slope = (x, z) => x * 0.05 + z * 0.02;
  const map = mapOf(twins("secondary")),
    { posts, portals } = build(map, pair, { ground: slope }).count,
    [{ mouths, left, right, start, at, frame }] = planUnderpasses(map, { roads: pair });
  assert.equal(portals, 1);
  const group = new Group(),
    mesh = new Group();
  mesh.userData.posts = posts;
  group.add(mesh);
  const obstacles = createObstacles(group);
  obstacles.refresh();
  const blocked = (from, to) => {
    const [x, z] = frame.to(...from);
    return obstacles.solid({ x, z, floor: slope(x, z) }, ...frame.to(...to));
  };
  for (let s = start + 0.5; s < at - 0.5; s++) {
    assert.ok(blocked([s, left - 0.6], [s, left - 0.2]), `left at ${s}`);
    assert.ok(blocked([s, right + 0.6], [s, right + 0.2]), `right at ${s}`);
  }
  for (const [a, b] of mouths)
    for (const t of [a + 0.6, (a + b) / 2, b - 0.6]) {
      assert.ok(blocked([at + 0.9, t], [at + 0.5, t]), "above the portal");
      assert.ok(blocked([start - 0.5, t], [start - 0.1, t]), "on the way in");
      assert.ok(!blocked([start - 1.5, t], [start - 1, t]));
      assert.ok(!blocked([at + 2, t], [at + 1.6, t]));
    }
  const motorway = build(mapOf(twins("motorway")), pair).count;
  assert.equal(motorway.portals, 1);
  assert.equal(motorway.posts.length, 0);
});

test("the example: every cutting is clear of buildings, other streets and other cuttings", (t) => {
  const map = loadRegion(),
    sites = map.underpasses,
    holes = cuttings(sites);
  t.diagnostic(`${sites.length} mouths, ${sites.filter((s) => s.short).length} of them short, ${holes.length} cuttings`);
  assert.equal(sites.length, 2, "one street dives below the railway");
  holes.forEach((hole, i) => assert.ok(!holes.some((o, k) => k > i && overlap(hole, o))));
  for (const { frame, pits, start, at } of sites) {
    const [x, z] = frame.to((start + at) / 2, 0),
      near = ({ box }) => box[0] < x + 0.5 && box[1] > x - 0.5 && box[2] < z + 0.5 && box[3] > z - 0.5;
    const within = ([s, side], spare = 0) =>
      s > start + 0.1 && s < at && pits.some(({ left, right }) => side > left - spare && side < right + spare);
    for (const { p, w, kind } of map.roads.filter((r) => near(r) && !r.sunk && !deckLevels(r, regionGround)))
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [frame.from(p[i - 1]), frame.from(p[i])];
        const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1;
        for (let k = 0; k <= steps; k++)
          assert.ok(!within([0, 1].map((e) => a[e] + ((b[e] - a[e]) * k) / steps)), `a ${kind} of ${w} m at ${frame.to(start, 0)}`);
      }
    for (const { p } of map.buildings.filter(near)) for (const q of p) assert.ok(!within(frame.from(q)));
  }
  for (const compact of [false, true]) {
    const mouth = build(map, undefined, { ground: regionGround, compact });
    assert.equal(mouth.count.portals, sites.length);
    t.diagnostic(`${compact ? "compact" : "desktop"} ${mouth.count.vertices} vertices, ${mouth.count.posts.length} posts`);
    assert.ok(mouth.count.vertices <= UNDERPASS_BUDGET[compact ? "compact" : "desktop"]);
    facesOutward(mouth);
    assert.ok(mouth.count.posts.length <= sites.length * 24);
    for (const post of mouth.count.posts) assert.ok(Object.values(post).every(Number.isFinite));
  }
});

test("a lane beside a cutting makes room for its wall, and its junctions stay whole", () => {
  // Its middle lies 10 m from that of the road: half a carriageway of 6 m, a wall of 1.25 m and
  // half a lane of 3.5 m want 10.75 m.
  const lane = road([[-200, 10], [-110, 10], [60, 10], [160, 10]], 7, { kind: "secondary" }),
    side = road([[-40, 10], [-40, 90]], 6, { kind: "minor" }),
    map = mapOf([{ ...west }, lane, side]);
  /** Metres between the lane and the axis of the road at x. */
  const beside = (x) => {
    const i = lane.p.findIndex((q) => q[0] * METRES >= x),
      [a, b] = [lane.p[i - 1], lane.p[i]].map((q) => q.map((n) => n * METRES));
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
  };
  const [site] = planUnderpasses(map, { roads: [inwards] });
  assert.ok(!site.short && site.length >= 45, `${site.length} m`);
  sinkApproaches(map, [site], () => 0);
  for (let x = Math.ceil(site.start); x < site.at; x++) assert.ok(beside(x) >= 10.75 && beside(x) < 11.5, `${beside(x)} m at ${x}`);
  for (const x of [-200, 160]) assert.ok(lane.p.some((q) => Math.hypot(q[0] * METRES - x, q[1] * METRES - 10) < 0.01));
  // The street that joins it still does.
  const [u, v] = side.p[0];
  assert.ok(lane.p.some((a, i) => {
    const b = lane.p[i + 1];
    if (!b || u < Math.min(a[0], b[0]) || u > Math.max(a[0], b[0])) return false;
    return Math.abs(a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]) - v) * METRES < 0.1;
  }));
  // It does not move into a house, nor does a bridge move at all.
  const house = boxed({}, metres([[-60, 14], [-30, 14], [-30, 30], [-60, 30]]));
  const other = road([[-200, 10], [160, 10]], 7);
  assert.ok(!planUnderpasses(mapOf([west, other], [house]), { roads: [inwards] }).some(({ moves }) => moves.length));
  assert.ok(!planUnderpasses(mapOf([west, { ...other, bridge: true }]), { roads: [inwards] }).some(({ moves }) => moves.length));
  // A footpath keeps a step away from walls.
  const path = () => road([[-200, 7.5], [160, 7.5]], 2, { kind: "path" }),
    yard = boxed({}, metres([[-60, 8.5], [-30, 8.5], [-30, 30], [-60, 30]])),
    moving = (...houses) => planUnderpasses(mapOf([west, path()], houses), { roads: [inwards] }).flatMap(({ moves }) => moves);
  assert.ok(moving().length === 1);
  assert.equal(moving(yard).length, 0);
});

test("a straight road stays straight, and a loop may turn elsewhere", () => {
  const line = Array.from({ length: 40 }, (_, i) => [i * 5, 0]),
    bump = line.map(([x]) => [x, 5 * Math.exp(-(((x - 100) / 15) ** 2))]),
    ease = line.map(([x]) => [x, 5 * Math.exp(-(((x - 100) / 70) ** 2))]);
  assert.equal(bentBy(line, line), 0);
  assert.ok(bentBy(line, bump) > 15 && bentBy(line, ease) < 5);
  // The same whichever way the road runs, also where the bend lies close to its end.
  const end = line.map(([x, z], i) => [x, z + (i > line.length - 4 ? 3 : 0)]);
  for (const [a, b] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const turned = (p) => p.map(([x, z]) => [a * x + 0.1 * z, b * z + b * 0.1 * x]);
    assert.ok(bentBy(turned(line), turned(end)) > 10, `${a},${b}`);
    assert.ok(bentBy(turned(line), turned(ease)) < 5, `${a},${b}`);
  }
  const loop = Array.from({ length: 30 }, (_, i) => [30 * Math.cos(i / 6), 30 * Math.sin(i / 6)]);
  assert.ok(bentBy(loop, loop.map(([x, z]) => [x * 1.1, z])) < 6);
});

test("both carriageways go down where the map ends them at one tunnel", () => {
  const other = road([[-160, 24], [-60, 12], [0, 0]], 8),
    map = mapOf([{ ...west }, other]),
    [site] = planUnderpasses(map, { roads: [inwards] });
  const [, p] = site.moves.find(([o]) => o === other),
    [x, z] = p.at(-1).map((n) => n * METRES);
  assert.ok(Math.abs(z) < 0.01 && x < site.start && x > site.start - 8, `joins at ${x}, before ${site.start}`);
  assert.ok(p.slice(0, -1).every((q) => q[0] * METRES < site.start - 35), "over 40 m");
  // It stays where a street branches off from the part that would go.
  const branched = road([[-160, 24], [-60, 12], [-20, 4], [0, 0]], 8),
    joins = (...more) => planUnderpasses(mapOf([{ ...west }, branched, ...more]), { roads: [inwards] }).some(({ moves }) => moves.some(([o]) => o === branched));
  assert.ok(joins() && joins(road([[-60, 12], [-60, 80]], 4)));
  assert.ok(!joins(road([[-20, 4], [-20, 80]], 4)));
  // One that comes from the other side is no carriageway of it.
  const across = road([[20, 80], [0, 0]], 8);
  assert.ok(!planUnderpasses(mapOf([{ ...west }, across]), { roads: [inwards] }).some(({ moves }) => moves.some(([o]) => o === across)));
});

test("a way that leaves its street at an angle goes down on its own", () => {
  const across = road([[0, -80], [0, 80]], 6, { kind: "minor" }),
    garage = { ...tunnel([[0, 0], [70, 0]], [true, false], 4), kind: "service" },
    map = mapOf([across]),
    [site] = planUnderpasses(map, { roads: [garage] });
  assert.ok(site.start > 3 && site.at < 70 * 0.85, `${site.start} to ${site.at}`);
  sinkApproaches(map, [site], () => 0);
  const own = map.roads.filter(({ kind }) => kind === "service"),
    [flat, ramp] = [own.find((r) => !r.sunk), own.find((r) => r.sunk)];
  assert.equal(own.length, 2);
  assert.deepEqual([flat, ramp].map(({ p }) => [Math.min(...p.map(([x]) => x)), Math.max(...p.map(([x]) => x))].map((x) => Math.round(x * METRES))),
    [[0, Math.round(site.start)], [Math.round(site.start), Math.round(site.at + 0.9)]]);
  assert.ok(ramp.levels.every((y) => y < 0.001) && Math.min(...ramp.levels) < -1.5 * VERTICAL);
  // A tunnel that begins high up on a deck is no way down.
  const deck = { ...road([[0, -80], [0, 0], [0, 80]], 6, { kind: "minor" }), bridge: true, levels: [0.1, 0.1, 0.1] };
  assert.equal(planUnderpasses(mapOf([deck]), { roads: [garage], ground: () => 0 }).length, 0);
});

test("nobody crosses a ramp, and no stream runs into it if there is another place", () => {
  const [free] = planUnderpasses(mapOf([west]), { roads: [inwards] });
  assert.ok(free.start < -80);
  const [site] = planUnderpasses(mapOf([west]), { roads: [inwards], crossings: metres([[-50, 1], [-20, 40]]) });
  assert.ok(site.start > -48 && site.start < -40, `${site.start}`);
  const stream = { w: 6, ...boxed({}, metres([[-60, -80], [-60, 80]])) },
    [dry] = planUnderpasses({ ...mapOf([west]), streams: [stream] }, { roads: [inwards] });
  assert.ok(dry.start > -57, `${dry.start}`);
});

test("a road that bends right before its tunnel still gets a short mouth", () => {
  const bent = road([[-60, 40], [-9, 1], [0, 0]], 6, { kind: "minor" });
  const culvert = { ...tunnel([[0, 0], [60, 0]], [true, false], 6), kind: "minor" };
  const map = mapOf([bent]);
  const [site] = planUnderpasses(map, { roads: [culvert] });
  assert.ok(site.at <= 0);
  assert.ok(site.short && site.length <= 12);
  // Plain enough to stand wherever a lane goes below a street.
  const mouth = build(map, [culvert]);
  assert.equal(mouth.count.portals, 1);
  assert.ok(mouth.count.vertices < 200, String(mouth.count.vertices));
  facesOutward(mouth);
});
