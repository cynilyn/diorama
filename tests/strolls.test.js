// Who walks through the streets, on small maps.
import assert from "node:assert/strict";
import test from "node:test";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy({ canvas }, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
    canvas.getContext = () => context;
    return canvas;
  },
};
const { planStrolls, planWays, strollAt } = await import("#engine/strolls.js");
const { deckBelow } = await import("#engine/moving-town.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");

const METRES = 150;
// Far from every landmark of the example town.
const [X, Z] = [200, 200];
const at = (x, z) => [X + x / METRES, Z + z / METRES];
const road = (points, more) => ({ kind: "secondary", w: 12, bridge: false, p: points.map((q) => at(...q)), ...more });
const box = (x0, x1, z0, z1) => ({ p: [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)] });
const back = ([x, z]) => [x - X * METRES, z - Z * METRES];
function waysOf(roads, { buildings = [], stops = [], moving = roads, gates = [] } = {}) {
  const map = { roads, gates },
    index = createStreetIndex({ roads, buildings }, () => 0);
  return planWays(map, { index, stops, moving: new Set(moving), bounds: [X - 3, X + 3, Z - 3, Z + 3] });
}
const east = [[-300, 0], [300, 0]];
const lengthOf = (way) => way.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - way[i][0], z - way[i][1]), 0);

test("ways lead along both pavements of a street and never over its carriageway", () => {
  const ways = waysOf([road(east)]);
  assert.equal(ways.length, 2);
  for (const way of ways) {
    assert.ok(lengthOf(way) > 580);
    for (const [, z] of way.map(back)) assert.ok(Math.abs(z) > 8 && Math.abs(z) < 9.2, `${z}`);
  }
  assert.notEqual(Math.sign(back(ways[0][0])[1]), Math.sign(back(ways[1][0])[1]));
  for (const more of [{ kind: "motorway" }, { kind: "rail", w: 5 }, { bridge: true }]) assert.equal(waysOf([road(east, more)]).length, 0, JSON.stringify(more));
});

test("ways step aside before a shelter, and end where a wall leaves no room", () => {
  const [x, z] = at(-100, 7.6),
    shelter = { x, z, ex: 1, ez: 0, fx: 0, fz: 1, size: { along: 5, across: 0.9 } },
    ways = waysOf([road(east)], { stops: [shelter], buildings: [box(100, 200, 6.5, 30)] });
  const south = ways.flat().map(back).filter(([, v]) => v > 0);
  assert.ok(south.every(([u, v]) => Math.abs(u + 100) > 5.3 || Math.abs(v - 7.6) > 1.3), "through the shelter");
  assert.ok(south.some(([u]) => Math.abs(u + 100) < 3), "nobody gets past the shelter");
  assert.ok(south.every(([u, v]) => u < 99.6 || u > 200.4 || v < 6.1), `through the wall: ${south.filter(([u, v]) => u > 99.6 && u < 200.4 && v > 6.1)}`);
  for (const way of ways) for (let i = 1; i < way.length; i++) assert.ok(Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]) < 2.5 || way.length < 40, "a leap");
});

test("the corner of a house that points at the pavement keeps everybody away from it", () => {
  // A square on its corner, which reaches 0 to 1 m into the way beside the kerb.
  for (let reach = 0; reach <= 1.001; reach += 0.05) {
    const tip = 8.6 - reach,
      house = { p: [at(0.5, tip), at(6.5, tip + 6), at(0.5, tip + 12), at(-5.5, tip + 6)] },
      ways = waysOf([road(east)], { buildings: [house] });
    // Also between two points of a way.
    const walked = ways.flatMap((way) => way.slice(1).flatMap((q, i) => [0, 0.25, 0.5, 0.75].map((k) => back([0, 1].map((n) => way[i][n] + (q[n] - way[i][n]) * k)))));
    for (const [u, v] of walked) {
      const along = Math.abs(u - 0.5);
      // Metres to the closest of the two walls that meet in the tip, or to the tip.
      const off = v - tip > along ? -1 : along - (v - tip) > 0 && along < tip - v ? Math.hypot(along, tip - v) : (along - (v - tip)) / Math.SQRT2;
      assert.ok(off > 0.28, `${off.toFixed(2)} m from the corner at a reach of ${reach.toFixed(2)}`);
    }
  }
});

test("they go around a corner, over the mouth of a lane without traffic, but not over a street", () => {
  const main = road(east),
    lane = road([[0, 0], [0, 200]], { kind: "minor", w: 5 }),
    across = (ways) => ways.some((way) => {
      const own = way.map(back).filter(([, v]) => v > 6 && v < 9);
      return own.some(([u]) => u < -10) && own.some(([u]) => u > 10);
    });
  assert.ok(across(waysOf([main, lane], { moving: [main] })), "over the mouth");
  const both = waysOf([main, { ...lane, kind: "secondary", w: 12 }]);
  assert.ok(!across(both), "over the street");
  for (const [u, v] of both.flat().map(back)) assert.ok(v < 7 || Math.abs(u) > 6.2, "on the other carriageway");
  assert.ok(both.some((way) => way.map(back).some(([, v]) => v > 150) && way.map(back).some(([u, v]) => v < 9 && Math.abs(u) > 150)), "around the corner");
});

test("nobody turns into a car park through its barrier, and the pavement goes on before it", () => {
  const main = road(east);
  for (const booth of [true, false]) {
    const [x, z] = at(0, 14),
      drive = road([[0, 0], [0, 40]], { kind: "service", w: 5.8 }),
      past = (way) => way.map(back).some(([u, v]) => Math.abs(u) < 2 && v > 8);
    // Also where the pavement ends behind the mouth, so that the way in is all that goes on from it.
    for (const buildings of [[], [box(6, 60, 6.2, 30)]]) {
      const ways = waysOf([main, drive], { moving: [main], gates: [{ x, z, dx: 0, dz: 1, booth }], buildings }),
        near = ways.flatMap((way) => way.map(back)).filter(([u, v]) => Math.abs(u) < 3.5 && v > 0);
      assert.ok(near.length > 0 && near.every(([, v]) => v < 10), `${near.map(([, v]) => v.toFixed(1))}, ${booth ? "a booth" : "a machine"}`);
      if (!buildings.length) assert.ok(ways.some((way) => lengthOf(way) > 580 && past(way)), "past the mouth");
    }
  }
});

test("where only the row of trees leaves a way, people still get through", () => {
  // A wall for 20 m that leaves 2.4 m of a pavement of 600 m, which is less than the share that a wider way may lose.
  const ways = waysOf([road(east)], { buildings: [box(-10, 10, 8.75, 30)] }).filter((way) => way.map(back).every(([, v]) => v > 0));
  assert.equal(ways.length, 1);
  assert.ok(lengthOf(ways[0]) > 580);
});

test("everybody keeps walking, without a leap, and always the same way", () => {
  const ways = waysOf([road(east), road([[0, 0], [0, 200]], { kind: "minor", w: 5 })]),
    people = planStrolls(ways, () => 0.25),
    phone = planStrolls(ways, () => 0.25, true);
  assert.ok(people.length > 40 && phone.length < people.length / 1.8, `${people.length}, ${phone.length}`);
  assert.deepEqual(planStrolls(ways, () => 0.25), people);
  const [a, b] = [[], []];
  for (const o of people) {
    for (let t = 0; t < 900; t += 7.3) {
      strollAt(o, t, a);
      strollAt(o, t + 0.05, b);
      const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      assert.ok(step < 0.3, `a leap of ${step} m`);
      assert.ok(b[5] > a[5], "stands still");
      assert.equal(a[2], 0.25);
      assert.ok(Math.abs(Math.hypot(a[3], a[4]) - 1) < 1e-6);
    }
    strollAt(o, 0, a);
    strollAt(o, 12, b);
    if (o.start % 7 < 5) assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) < 22);
  }
  const moved = people.filter((o) => {
    strollAt(o, 0, a);
    strollAt(o, 10, b);
    return Math.hypot(b[0] - a[0], b[1] - a[1]) > 6;
  });
  assert.ok(moved.length > 0.85 * people.length, `${moved.length} of ${people.length} get somewhere`);
});

test("friends walk side by side where there is room, and one after the other before a wall", () => {
  const ways = waysOf([road(east)], { buildings: [box(-100, 100, 9.3, 30)] }),
    friends = planStrolls(ways, () => 0).filter(({ friend }) => friend),
    [a, b] = [[], []];
  let [wide, narrow] = [0, 0];
  assert.ok(friends.length > 5);
  for (const o of friends) {
    for (let t = 0; t < 900; t += 1.7) {
      strollAt(o, t, a);
      strollAt({ ...o, friend: false }, t, b);
      const apart = Math.hypot(a[0] - b[0], a[1] - b[1]),
        along = Math.abs((a[0] - b[0]) * b[3] + (a[1] - b[1]) * b[4]),
        [u, v] = back(a);
      assert.ok(apart > 0.35 && apart < 1.3, `${apart} m apart`);
      assert.ok(Math.abs(v) - 6 > 1.7, `in the row of trees, ${Math.abs(v) - 6} m from the kerb`);
      if (Math.abs(u) < 100) assert.ok(v < 9.3 - 0.25, "through the wall");
      if (v < 0 && Math.abs(u) < 90 && along < 0.2 && apart > 0.6) wide++;
      if (v > 0 && Math.abs(u) < 90 && along > 0.7) narrow++;
    }
  }
  assert.ok(wide > 20 && narrow > 20, `${wide} times side by side, ${narrow} times in a line`);
});

test("nobody goes on and comes back where two ways meet, at whatever angle, and friends keep apart there", () => {
  const [a, b, c] = [[], [], []];
  for (const angle of [50, 70, 90, 110, 130]) {
    const [u, v] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)],
      ways = waysOf([road(east), road([[0, 0], [200 * u, 200 * v]]), road([[-140, -200], [-140, 0]], { kind: "minor", w: 5 })]);
    for (const way of ways) {
      const pts = way.closed ? [...way, way[1]] : way;
      for (let i = 1; i < pts.length - 1; i++) {
        const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]],
          [dx, dz, ex, ez] = [q[0] - p[0], q[1] - p[1], r[0] - q[0], r[1] - q[1]];
        assert.ok(Math.hypot(dx, dz) < 2.6, `${Math.hypot(dx, dz)} m without a point`);
        assert.ok(dx * ex + dz * ez > -0.15 * Math.hypot(dx, dz) * Math.hypot(ex, ez), `back at ${back(q)}, ${angle} degrees`);
      }
    }
    for (const o of planStrolls(ways, () => 0))
      for (let t = 0; t < 500; t += 0.1) {
        strollAt(o, t, a);
        strollAt(o, t + 0.1, b);
        assert.ok(a[3] * b[3] + a[4] * b[4] > Math.cos(0.5), `a jerk at ${back(a)}, ${angle} degrees`);
        if (o.friend) assert.ok(Math.hypot(...[0, 1].map((k) => strollAt({ ...o, friend: false }, t, c)[k] - a[k])) > 0.25, `friends at ${back(a)}, ${angle} degrees`);
      }
  }
});

test("nobody walks through anybody, neither on a way, nor at a corner or a mouth", () => {
  const main = road(east),
    ways = waysOf([main, road([[0, 0], [0, 200]]), road([[-150, 0], [-150, 200]], { kind: "minor", w: 5 }), road([[-250, 0], [-250, 200]], { kind: "path", w: 2 })], { moving: [main] }),
    people = planStrolls(ways, () => 0),
    at = people.map(() => []);
  assert.ok(people.length > 40 && people.length <= 620);
  let met = 0;
  for (let t = 0; t < 300; t += 0.5) {
    people.forEach((o, i) => strollAt(o, t, at[i]));
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) if (Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) < 0.3) met++;
  }
  assert.ok(met < 5, `${met} times`);
});

test("at the end of a way people turn around in a few steps, and no way with ends is short", () => {
  const ways = waysOf([road(east), road([[0, 100], [40, 100]], { kind: "minor", w: 5 })], { moving: [] });
  assert.ok(ways.every((way) => way.closed || lengthOf(way) >= 60), ways.map(lengthOf).join());
  const o = planStrolls(ways, () => 0).find(({ path, friend }) => !path.closed && !friend),
    [a, b] = [[], []];
  let most = 0;
  for (let t = 0; t < 1200; t += 0.05) {
    strollAt(o, t, a);
    strollAt(o, t + 0.05, b);
    most = Math.max(most, Math.acos(Math.min(1, a[3] * b[3] + a[4] * b[4])));
  }
  assert.ok(most < 0.25, `${most} in a moment`);
});

test("people walk down the middle of a lane between houses, and over a bridge on its pavement", () => {
  const lane = waysOf([road([[0, 0], [0, 200]], { kind: "service", w: 4 })], { moving: [], buildings: [box(-20, -2.4, 0, 200), box(2.4, 20, 0, 200)] });
  assert.equal(lane.length, 1);
  assert.ok(lane[0].map(back).every(([x]) => Math.abs(x) < 0.2), "in the middle");
  // Two find room side by side where it is as wide as beside a main street, and one after the other elsewhere.
  for (const [kind, w, walks, wide, pair] of [["tertiary", 9, 1.4, 2.5, 0], ["secondary", 14, 2.4, 3.5, 1]]) {
    const parts = [road([[-100, 0], [-10, 0]], { kind, w }), road([[-10, 0], [10, 0]], { kind, w, bridge: true, walks }), road([[10, 0], [100, 0]], { kind, w })];
    parts[0].on = [at(-10, 0)].map((q) => q.map((n) => n * METRES));
    parts[2].on = [at(10, 0)].map((q) => q.map((n) => n * METRES));
    const over = waysOf(parts).filter((way) => way.map(back).some(([x]) => Math.abs(x) < 1));
    assert.equal(over.length, 2, "one on each side");
    for (const way of over) {
      assert.ok(lengthOf(way) > 170, `${lengthOf(way)} m`);
      for (const [x, z, ...rooms] of way.map((q) => [...back(q), q[2], q[3]]))
        if (Math.abs(x) < 9) {
          const out = Math.abs(z) - w / 2,
            body = 0.3 + 0.3 + 0.62 * pair; // from the middle of the way to a shoulder
          assert.ok(out > body && out < wide - body, `${kind}: ${x}, ${z}`);
          if (Math.abs(x) < 3) assert.deepEqual(rooms, [pair, pair], `${kind}: ${rooms}`);
        }
    }
    assert.equal(waysOf([{ ...parts[1], walks: undefined }]).length, 0);
  }
});

test("who walks over a bent bridge is on its deck everywhere, also where two of its pieces meet", () => {
  const bridge = road([[-9, 0], [-3, 0], [3, 1], [8, 4]], { w: 9, bridge: true, walks: 0.9 }),
    index = createStreetIndex({ roads: [bridge], buildings: [] }, () => 0);
  const [first, , last] = index.segments(bridge);
  for (const side of [-5.4, 5.4])
    for (const { a, l, ux, uz } of index.segments(bridge))
      for (let k = 0; k <= 12; k++) {
        const t = (l * k) / 12,
          [x, z] = [a[0] + ux * t - (uz * side) / METRES, a[1] + uz * t + (ux * side) / METRES];
        assert.ok(deckBelow(index, x, z), `nothing below ${back([x * METRES, z * METRES])}`);
      }
  assert.equal(deckBelow(index, ...at(-9.5, 5)), null, "before it");
  assert.equal(deckBelow(index, last.b[0] + (last.ux * 0.5) / METRES, last.b[1] + (last.uz * 0.5) / METRES), null, "behind it");
  assert.equal(deckBelow(index, ...at(-9, 5)), first);
  assert.equal(deckBelow(index, ...at(0, 9)), null, "beside it");
});
