// Railway bridges: which tracks share a deck, and which streets dive below a yard.
import test from "node:test";
import assert from "node:assert/strict";
import { METRES } from "#engine/walk-path.js";

const { planRailDecks, sinkStreets, trackOffsets, trackStrips } = await import("#engine/rail-viaducts.js");
const { planFlyovers } = await import("#engine/flyover-grade.js");
const { mouthsOf, planUnderpasses } = await import("#engine/underpasses.js");

const units = (points) => points.map((q) => q.map((n) => n / METRES)),
  metres = (points) => points.map((q) => q.map((n) => n * METRES));
const bound = (o, p) => {
  const xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  o.box = [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2];
  return o;
};
const road = (points, more = {}) => {
  const p = units(points);
  return bound({ kind: "secondary", w: 12, bridge: false, p, ...more }, p);
};
const track = (points, more = {}) => road(points, { kind: "rail", w: 5, ...more });
const mapOf = (...roads) => ({ roads, areas: [], streams: [], buildings: [] });
const length = (p) => p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0) * METRES;
/** The tracks of a line from x = -600 to 600, `bridge` apart from both ends. */
const line = (z, from = -200, to = 200) => [
  track([[-600, z], [from, z]]), track([[from, z], [0, z], [to, z]], { bridge: true }), track([[to, z], [600, z]]),
];
const plan = (map) => planRailDecks(map, METRES, bound);

test("tracks side by side share one deck, and those further away have their own", () => {
  const map = mapOf(...line(0), ...line(5), ...line(10.5), ...line(40), road([[0, -90], [0, 90]]));
  const decks = plan(map).sort((a, b) => b.w - a.w);
  assert.equal(decks.length, 2);
  assert.equal(decks[0].tracks.length, 3);
  assert.ok(decks[0].w > 15 && decks[0].w < 17, `${decks[0].w} m for three tracks`);
  assert.equal(decks[1].tracks.length, 1);
  assert.ok(metres(decks[0].p).every(([, z]) => Math.abs(z - 5.25) < 0.01), "the deck lies in the middle");
  assert.equal(map.roads.filter((r) => r.kind === "rail" && r.bridge).length, 2, "no track is drawn twice");
  assert.equal(map.roads.filter((r) => r.kind === "secondary").length, 1);
  assert.ok(decks.every((r) => r.box[0] < r.p[0][0] && r.box[1] > r.p.at(-1)[0]));
});

test("every track lies where it is mapped, on the deck and beyond it", () => {
  // The second track is a bridge for longer on one side and begins later on the other.
  const map = mapOf(...line(0), ...line(6, -150, 260), road([[0, -90], [0, 90]]));
  const [deck] = plan(map);
  const offsets = trackOffsets(deck).map((list) => list.map(({ off, on }, i) => {
    assert.ok(on || !i || i === deck.p.length - 1, "both tracks are there all along the deck");
    return (deck.p[i][1] + off) * METRES;
  }));
  for (const [k, z] of [0, 6].entries()) {
    const at = offsets.some((list) => list.every((v) => Math.abs(v - z) < 0.01));
    assert.ok(at, `track ${k}`);
  }
  // Nothing is missing between the deck and what is left on the ground.
  const [x0, x1] = [deck.p[0][0], deck.p.at(-1)[0]].map((x) => x * METRES).sort((a, b) => a - b);
  for (const z of [0, 6]) {
    const ground = map.roads.filter((r) => r.kind === "rail" && !r.bridge && Math.abs(r.p[0][1] * METRES - z) < 0.01);
    for (let x = -595; x < 600; x += 10) {
      const on = ground.some(({ p }) => {
        const xs = p.map(([u]) => u * METRES);
        return Math.min(...xs) - 6 <= x && x <= Math.max(...xs) + 6;
      });
      assert.ok(on || (x > x0 - 6 && x < x1 + 6), `track at z ${z} is gone at x ${x}`);
    }
  }
});

test("a track that leaves the others comes down along a deck of its own", () => {
  // The second track lies beside the first for 300 m and then turns away.
  const away = [track([[-600, 6], [-300, 6]]), track([[-300, 6], [0, 6], [100, 40], [200, 140]], { bridge: true }),
    track([[200, 140], [500, 440]])];
  const map = mapOf(...line(0, -300, 400), ...away, road([[-150, -90], [-150, 90]])),
    decks = plan(map).sort((a, b) => b.w - a.w);
  assert.equal(decks[0].tracks.length, 2);
  const others = decks.slice(1);
  assert.ok(others.length === 2 && others.every((r) => r.tracks.length === 1), `${decks.map((r) => r.tracks.length)}`);
  assert.ok(others.every((r) => r.w < decks[0].w - 4), "a deck is as wide as the tracks on it need");
  // The one that turns away begins as high as the shared deck, which knows where.
  planFlyovers({ ...map, bounds: [-9, 9, -9, 9] }, () => 0);
  const branches = decks.flatMap((r) => [...(r.branches ?? new Map())].flatMap(([k, list]) => list.map((q) => ({ r, k, q }))));
  assert.equal(branches.length, 1);
  const [{ r, k, q }] = branches,
    own = others.find(({ p }) => [p[0], p.at(-1)].some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) * METRES < 0.5)),
    at = r.p.findIndex(([x, z]) => `${Math.round(x * 1000)},${Math.round(z * 1000)}` === k);
  const start = Math.hypot(own.p[0][0] - q[0], own.p[0][1] - q[1]) * METRES < 0.5 ? own.levels[0] : own.levels.at(-1);
  assert.ok(Math.abs(start - r.levels[at]) < 1e-6 && start > 0.05, `${start} next to ${r.levels[at]}`);
});

test("a short bridge over a street gets approaches and clears it", () => {
  const map = mapOf(...line(0, -15, 15), ...line(5, -15, 15), road([[0, -90], [0, 90]]));
  const [deck] = plan(map);
  assert.ok(length(deck.p) > 200, `${length(deck.p)} m`);
  planFlyovers({ ...map, bounds: [-9, 9, -9, 9] }, () => 0);
  const middle = deck.p.findIndex(([x]) => Math.abs(x) * METRES < 12);
  assert.ok(deck.levels[middle] > 0.075, `${deck.levels[middle]} above the street`);
  assert.ok(deck.levels[0] < 0.01 && deck.levels.at(-1) < 0.01, "it comes down at both ends");
  // Over a stream alone nothing needs to climb.
  const [low] = plan(mapOf(...line(0, -15, 15)));
  assert.ok(length(low.p) < 31);
});

test("the strips of a deck face up and show two rails for each track", () => {
  const [deck] = plan(mapOf(...line(0), ...line(5)));
  const levels = deck.p.map(() => 0.1),
    strips = trackStrips(deck, levels);
  for (const { points: [a, b, c] } of strips) {
    const u = b.map((n, i) => n - a[i]),
      v = c.map((n, i) => n - a[i]);
    assert.ok(u[2] * v[0] - u[0] * v[2] > 0, "it can only be seen from below");
    assert.ok(a[1] > 0.1);
  }
  assert.equal(strips.filter(({ tone }) => tone === "rail").length, 4 * (deck.p.length - 1));
});

const yard = (count, more = []) => mapOf(
  ...Array.from({ length: count }, (_, i) => line(i * 20, -10, 10)).flat(), ...more, road([[0, -200], [0, 300]]));

test("a street dives below a yard, whose tracks stay on the ground", () => {
  const map = yard(5),
    tunnels = sinkStreets(map, METRES, bound);
  assert.equal(tunnels.length, 1);
  const [from, to] = metres([tunnels[0].p[0], tunnels[0].p.at(-1)]).map(([, z]) => z);
  assert.ok(from < -12 && from > -30 && to > 92 && to < 110, `${from} to ${to}`);
  const parts = map.roads.filter((r) => r.kind === "secondary");
  assert.equal(parts.length, 2);
  for (const { p, box } of parts)
    for (const [, z] of metres(p)) {
      assert.ok(z <= from + 0.01 || z >= to - 0.01, `the street still runs at ${z}`);
      assert.ok(z / METRES > box[2] && z / METRES < box[3]);
    }
  assert.ok(map.roads.every((r) => !r.bridge));
  assert.deepEqual(plan(map), []);
  // Both ends get a mouth, though no file knows of this tunnel.
  assert.equal(planUnderpasses(map, { roads: [] }).length, 2);
});

test("a street that finds no room for its mouths stays, and so do the bridges over it", () => {
  const map = yard(5),
    before = map.roads.length;
  assert.deepEqual(sinkStreets(map, METRES, bound, ({ tunnels }) => tunnels.map(() => [true, false])), []);
  assert.equal(map.roads.length, before);
  assert.ok(map.roads.filter((r) => r.kind === "rail" && r.p.length === 3).every((r) => r.bridge && r.flat));
  assert.deepEqual(plan(map), [], "a yard has no viaducts");
  // A mouth that fits further in is taken.
  const near = yard(5),
    [tunnel] = sinkStreets(near, METRES, bound, ({ tunnels }) => tunnels.map(({ p }) => [p[0][1] * METRES > -15, true]));
  assert.ok(tunnel.p[0][1] * METRES > -15);
});

test("no street ends above a tunnel, but ways of the yard do not stop it", () => {
  // The avenue has a point where the others join it, at -10 and 30 m.
  const sunk = (...more) => {
    const map = yard(5, more);
    map.roads.at(-1).p = units([[0, -200], [0, -10], [0, 30], [0, 300]]);
    return sinkStreets(map, METRES, bound, mouthsOf);
  };
  const way = road([[0, 30], [150, 30]], { kind: "service", w: 4 }),
    [tunnel, ...others] = sunk(way);
  assert.ok(tunnel && !others.length, "one tunnel below all tracks");
  const [from, to] = [tunnel.p[0], tunnel.p.at(-1)].map(([, z]) => z * METRES);
  assert.ok(from < -7 && to > 87, `${from} to ${to}`);
  // One that others use between the tracks has to stay, and so does one that they join right
  // beside them: there is no room for a mouth before that junction.
  assert.deepEqual(sunk(road([[0, 30], [150, 30]])), []);
  // The mouth comes after a street that ends on this one a little before, though not at a point of it.
  const map = yard(5, [road([[-150, -22], [-0.5, -22]], { kind: "minor", w: 6 })]);
  map.roads.at(-1).w = 6;
  sinkStreets(map, METRES, bound, mouthsOf);
  const [mouth] = planUnderpasses(map, { roads: [] }).filter(({ frame }) => frame.uz > 0);
  assert.ok(mouth.frame.to(mouth.at, 0)[1] * METRES > -22 + 3, `${mouth.frame.to(mouth.at, 0)[1] * METRES}`);
  assert.deepEqual(sunk(road([[0, -10], [150, -10]])), []);
});

test("all streets below a track that lies on the ground now dive", () => {
  // The other street passes below two of the tracks only, which would leave it as mapped.
  const map = yard(5);
  map.roads = map.roads.filter((r) => !(r.kind === "rail" && r.p.length === 3 && r.p[0][1] === 0));
  const [left, right] = [track([[-10, 0], [0, 0], [60, 0]], { bridge: true }), road([[50, -200], [50, 15]])];
  map.roads.push(left, right);
  assert.equal(sinkStreets(map, METRES, bound).length, 1);
  right.p = units([[50, -200], [50, 300]]);
  bound(right, right.p);
  const both = yard(5);
  both.roads = both.roads.filter((r) => !(r.kind === "rail" && r.p.length === 3 && r.p[0][1] === 0));
  both.roads.push(track([[-10, 0], [0, 0], [60, 0]], { bridge: true }), right);
  assert.equal(sinkStreets(both, METRES, bound).length, 2);
  assert.ok(both.roads.every((r) => !r.bridge));
});

test("a line of few tracks, a viaduct and the end of a street stay as mapped", () => {
  assert.deepEqual(sinkStreets(yard(2), METRES, bound), []);
  const close = mapOf(...[0, 5, 10, 15].flatMap((z) => line(z, -10, 10)), road([[0, -90], [0, 90]]));
  assert.deepEqual(sinkStreets(close, METRES, bound), [], "four tracks side by side are one bridge");
  const viaduct = mapOf(...[0, 20, 40, 60, 80].flatMap((z) => line(z, -300, 300)), road([[0, -200], [0, 300]]));
  assert.deepEqual(sinkStreets(viaduct, METRES, bound), []);
  const end = mapOf(...[0, 20, 40, 60, 80].flatMap((z) => line(z, -10, 10)), road([[0, -10], [0, 300]]));
  assert.deepEqual(sinkStreets(end, METRES, bound), [], "there is no room for a mouth");
});

test("two tracks share the short bridge over a brook, though their ends miss each other by a hair", () => {
  const over = (z, by) => [
    track([[-100, z], [-9 + by, z]]), track([[-9 + by, z], [0, z], [9 + by, z]], { bridge: true }), track([[9 + by, z], [100, z]]),
  ];
  const map = mapOf(...over(-2.2, 0), ...over(2.2, 0.3)),
    decks = plan(map);
  assert.equal(decks.length, 1);
  assert.equal(decks[0].tracks.length, 2);
  for (const list of trackOffsets(decks[0])) assert.ok(list.every(({ on }) => on), "a track is missing on a part of the deck");
});

test("on a low bridge the sleepers go on, and a viaduct has slabs", () => {
  const [deck] = plan(mapOf(...line(0, -20, 20), ...line(5, -20, 20))),
    levels = deck.p.map(() => 0.1),
    tonesOf = (road) => trackStrips(road, levels).reduce((sum, { tone }) => ({ ...sum, [tone]: (sum[tone] ?? 0) + 1 }), {});
  assert.ok(!tonesOf(deck).sleeper && tonesOf(deck).slab);
  const low = { ...deck, seat: levels },
    count = tonesOf(low);
  assert.ok(!count.slab && count.ballast);
  assert.ok(Math.abs(count.sleeper - (2 * length(deck.p)) / 1.2) <= 4, `${count.sleeper} sleepers on ${length(deck.p)} m`);
  for (const { points: [a, b, c], tone } of trackStrips(low, levels)) {
    const [u, v] = [b, c].map((q) => q.map((n, i) => n - a[i]));
    assert.ok(u[2] * v[0] - u[0] * v[2] > 0, `${tone} can only be seen from below`);
  }
});
