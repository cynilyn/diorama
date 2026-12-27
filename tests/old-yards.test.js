// The yards of old houses on made-up ground: which houses share one, where its gates are, what it keeps off.
import test from "node:test";
import assert from "node:assert/strict";
import { inside, meets, planBlocks, createIndex, boxOf } from "#engine/block-paving.js";
import { pavementOf } from "#engine/road-metres.js";
import { addOldYards, paintOldYards, planOldYards, wallsOf, yardCover } from "#engine/old-yards.js";

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const m = (points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
const bound = (item, points, margin = 0) => {
  const [xs, zs] = [0, 1].map((k) => points.map((q) => q[k]));
  return Object.assign(item, { box: [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin] });
};
/** A house of `wide` by `deep` metres around x, z, turned by `angle`. */
const house = (x, z, wide, deep, { straw = false, angle = 0, place = 0, kind = "hanok", tag } = {}) => ({
  known: { kind, straw, place, tag },
  p: m([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + (s * wide * Math.cos(angle) - t * deep * Math.sin(angle)) / 2, z + (s * wide * Math.sin(angle) + t * deep * Math.cos(angle)) / 2])),
});
const street = { kind: "minor", w: 7, p: m([[-200, 40], [200, 40]]) };
const flat = { unit: UNIT, vertical: VERTICAL, ground: () => 0, bound };
const plan = (buildings, roads = [street], more = {}) => planOldYards({ buildings, roads }, { ...flat, ...more });
const metres = ([x, z]) => [x * UNIT, z * UNIT];
function draw(yards, more = {}, own = () => true) {
  const list = [];
  addOldYards({ index: [], push: () => 0, add: (p, foot, top, high, side, over) => list.push({ p: p.map(metres), foot: foot / VERTICAL, top: top / VERTICAL, side, over }) }, yards, { ...flat, ...more }, own);
  return list;
}

test("halls that stand together share a yard, and each house of straw has its own", () => {
  const temple = [house(0, 0, 16, 10), house(-17, 12, 8, 14), house(17, 12, 8, 14)];
  assert.equal(plan(temple).length, 1);
  // Walls of neighbours keep a metre from each other, however close the houses are.
  for (const [far, count] of [[60, 2], [24, 2], [20, 2], [18, 2], [14, 0]])
    for (const other of [{ straw: true }, { straw: true, angle: 0.5 }, { place: 1 }]) {
      const yards = plan([house(0, 0, 12, 9, { straw: other.straw }), house(far, 0, 12, 9, other)]);
      if (!other.angle) assert.ok(yards.length >= count, `${yards.length} yards, ${far} m`);
      if (yards.length > 1) assert.ok(!meets(yards[0].ring, yards[1].ring, 0.6 / UNIT), `${far} m, ${JSON.stringify(other)}`);
    }
  assert.equal(plan([house(0, 0, 16, 10), house(60, 0, 16, 10)]).length, 2, "too far apart");
  assert.equal(plan([house(0, 0, 16, 10, { kind: "market" })]).length, 0);
  assert.deepEqual(plan([]), []);
});

test("a temple has a pagoda and a lantern in its yard, clear of its halls, its walls and the way in, and a gate on two pillars", () => {
  for (const angle of [0, 0.4, 2.5]) for (const halls of [[[0, 0, 16, 10]], [[0, 0, 16, 10], [-17, 12, 8, 14], [17, 12, 8, 14]]]) {
    const own = (tag) => halls.map(([x, z, ...size]) => house(x * Math.cos(angle) - z * Math.sin(angle), x * Math.sin(angle) + z * Math.cos(angle), ...size, { angle, tag })),
      far = [{ ...street, p: m([[-200, 70], [200, 70]]) }],
      [yard] = plan(own("temple"), far),
      [plainYard] = plan(own(), far);
    assert.deepEqual(plainYard.stones, []);
    assert.equal(yard.stones.length, 2);
    const [pagoda, lantern] = yard.stones.map(metres),
      edge = (ring, [x, z]) => Math.min(...ring.map(metres).map(([a, b], i, all) => {
        const [c, d] = all[(i + 1) % all.length],
          t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
        return Math.hypot(x - a - t * (c - a), z - b - t * (d - b));
      }));
    assert.ok(Math.hypot(pagoda[0] - lantern[0], pagoda[1] - lantern[1]) >= 2.6);
    for (const q of [pagoda, lantern]) {
      assert.ok(inside([yard.ring], m([q])[0]) && edge(yard.ring, q) > 1.5);
      for (const { p } of yard.houses) assert.ok(!inside([p], m([q])[0]) && edge(p, q) > 1.5);
      for (const { side, s } of yard.gates) assert.ok(Math.hypot(...metres(yard.on(yard.sides[side], s)).map((v, k) => v - q[k])) > 3.5);
      for (const step of yard.steps) assert.ok(Math.hypot(...metres(step).map((v, k) => v - q[k])) > 1.5, "no stepping stone under it");
    }
    const tallest = (yards) => Math.max(...draw(yards).map(({ top }) => top));
    assert.ok(tallest([yard]) > 5 && tallest([plainYard]) < 3.5);
    // Each of them is there: the pagoda in its place, the lantern in its own, and the roof over the first gate.
    const { side, s } = yard.gates[0],
      topAt = (q, compact) => Math.max(0, ...draw([yard], { compact }).filter(({ p }) => Math.hypot(...[0, 1].map((k) => (p[0][k] + p[2][k]) / 2 - q[k])) < 0.1).map(({ top }) => top));
    for (const compact of [false, true]) {
      assert.ok(topAt(pagoda, compact) > 5.2, "a pagoda");
      assert.ok(topAt(lantern, compact) > 2 && topAt(lantern, compact) < 3, "a lantern");
      assert.ok(topAt(metres(yard.on(yard.sides[side], s)), compact) > 5, "a gate under a heavy roof");
    }
    for (const { foot, top } of draw([yard], { compact: true })) assert.ok(top > foot);
  }
});

test("the gate on two pillars is the one closest to a street, and the pagoda stands on the ground of a steep yard", () => {
  // A path that crosses the yard from the back to the front.
  const hall = house(0, 0, 16, 10, { tag: "temple" });
  for (const line of [[[12, -60], [12, 38]], [[12, 38], [12, -60]]]) {
    const [yard] = plan([hall], [{ ...street, p: m([[-200, 40], [200, 40]]) }, { kind: "path", w: 2, p: m(line) }]);
    assert.equal(yard.gates.length, 2);
    const [z, back] = yard.gates.map(({ side, s }) => metres(yard.on(yard.sides[side], s))[1]);
    assert.ok(z > 0 && back < 0, `${z}, ${back}`);
  }
  const slope = (x) => 0.29 * x * UNIT * VERTICAL,
    [yard] = plan([hall], [{ ...street, p: m([[-200, 70], [200, 70]]) }], { ground: slope }),
    [q] = yard.stones.map(metres),
    low = Math.min(...draw([yard], { ground: slope }).filter(({ p }) => Math.hypot(...[0, 1].map((k) => (p[0][k] + p[2][k]) / 2 - q[k])) < 0.1).map(({ foot }) => foot));
  assert.ok(low < 0.29 * (q[0] - 1.1), "no gap below its base");
});

test("the wall goes around the houses at any angle, with a gate towards the street", () => {
  for (const angle of [0, 0.4, 1.2, 2.5]) {
    const own = house(0, 0, 16, 10, { angle }),
      [yard] = plan([own]);
    assert.ok(own.p.every((q) => inside([yard.ring], q)));
    assert.equal(yard.gates.length, 1);
    const [{ side, s }] = yard.gates,
      [, z] = metres(yard.on(yard.sides[side], s));
    for (const o of yard.sides) assert.ok(z >= metres(yard.on(o, o.l / 2))[1] - 0.01, "another side is closer to the street");
    // Neither the wall nor a stone stands in a house or before the gate.
    for (const { p } of draw([yard])) for (const q of p) assert.ok(!inside([own.p], m([q])[0]), "in the house");
    for (const { a, b } of wallsOf(yard)) for (const q of [a, b]) assert.ok(Math.hypot(...metres(q).map((v, k) => v - metres(yard.on(yard.sides[side], s))[k])) > 1.39, "in the gate");
  }
});

test("a way through a yard has a gate wherever it crosses the wall, and no jars stand on it", () => {
  const path = { kind: "path", w: 2, p: m([[-60, 14], [-13, 10], [0, 9], [2, -40]]) },
    [yard] = plan([house(-8, 0, 8, 12), house(12, 0, 8, 12)], [street, path]);
  assert.equal(yard.gates.length, 2);
  for (const { a, b } of wallsOf(yard))
    for (let t = 0; t <= 1; t += 0.05) {
      const [x, z] = metres([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      for (let i = 1; i < path.p.length; i++) {
        const [[u, v], [c, d]] = [path.p[i - 1], path.p[i]].map(metres),
          k = Math.max(0, Math.min(1, ((x - u) * (c - u) + (z - v) * (d - v)) / ((c - u) ** 2 + (d - v) ** 2)));
        assert.ok(Math.hypot(x - u - k * (c - u), z - v - k * (d - v)) > 1, "the wall stands on the way");
      }
    }
});

test("a yard draws in before a street, a house or water, and is left out where it finds no room", () => {
  const wide = (yards) => Math.max(...yards[0].sides.map(({ l }) => l));
  const free = wide(plan([house(0, 0, 16, 10)])),
    near = { ...street, p: m([[-200, 13.2], [200, 13.2]]) };
  const tight = plan([house(0, 0, 16, 10)], [near]);
  assert.ok(wide(tight) < free - 2);
  for (const q of tight[0].ring) assert.ok(metres(q)[1] < 13.2 - street.w / 2 - pavementOf(street), "on the pavement");
  assert.equal(plan([house(0, 0, 16, 10)], [{ ...street, p: m([[-200, 9], [200, 9]]) }]).length, 0);
  assert.equal(plan([house(0, 0, 16, 10), house(0, 8, 6, 4, { kind: "store" })]).length, 0);
  assert.equal(plan([house(0, 0, 16, 10)], [street], { wet: (x) => x * UNIT > 9 }).length, 0);
  assert.equal(plan([house(0, 0, 16, 10)], [street], { ground: (x) => x * UNIT * 0.6 * VERTICAL }).length, 0, "on a steep slope");
});

test("walls stand in the ground on a slope, and each part of the map draws its own", () => {
  const ground = (x) => x * UNIT * 0.15 * VERTICAL,
    yards = plan([house(0, 0, 16, 10)], [street], { ground }),
    all = draw(yards, { ground });
  assert.ok(all.length > 60);
  for (const { p, foot, top } of all) {
    assert.ok(top > foot);
    // Whatever begins below the ground at one end does so everywhere.
    const levels = p.map(([x]) => x * 0.15);
    if (foot < Math.min(...levels)) continue;
    assert.ok(foot > Math.min(...levels) - 0.01);
  }
  const lowest = all.filter(({ p, foot }) => foot > Math.max(...p.map(([x]) => x * 0.15)) + 3.4);
  assert.equal(lowest.length, 0, "in the air");
  const halves = [-1, 1].map((k) => draw(yards, { ground }, (x) => Math.sign(x || 1) === k).length);
  assert.equal(halves[0] + halves[1], all.length);
  assert.ok(draw(yards, { ground, compact: true }).length < all.length / 2);
});

test("the yard is known to all that grows or parks, and painted where it is in sight", () => {
  const yards = plan([house(0, 0, 16, 10)]),
    covers = yardCover(yards, UNIT);
  assert.ok(covers(0, 9 / UNIT) && !covers(0, 30 / UNIT) && covers(0, 13 / UNIT, 5));
  const calls = [],
    ctx = new Proxy({}, { get: (o, key) => (...args) => calls.push([key, args]), set: () => true });
  paintOldYards(ctx, yards, [3, 3, 1, 1], { unit: UNIT, detailed: true });
  assert.equal(calls.length, 0);
  paintOldYards(ctx, yards, [-1, -1, 2, 2], { unit: UNIT, detailed: false });
  assert.equal(calls.filter(([key]) => key === "fill").length, 1);
});

test("no wall stands on a path that runs beside it, and a slanted way gets a wider gap", () => {
  const beside = { kind: "path", w: 2, p: m([[-60, -11], [60, -11]]) };
  for (const yard of plan([house(0, 0, 16, 10)], [street, beside]))
    for (const { a, b } of wallsOf(yard)) for (const q of [a, b]) assert.ok(Math.abs(metres(q)[1] + 11) > 1.3, "on the path");
  const across = (dx) => plan([house(0, 0, 40, 10)], [street, { kind: "path", w: 2, p: m([[-22 - dx, -30], [-22 + dx, 30]]) }])[0].gates[0].wide;
  assert.ok(across(25) > across(0) + 0.5, `${across(25)} and ${across(0)}`);
});

test("the gate is where nothing stands before it, and the way to the street begins there", () => {
  const own = house(0, 0, 16, 10),
    shop = house(0, 16, 14, 8, { kind: "store" }),
    side = (yard) => metres(yard.on(yard.sides[yard.gates[0].side], yard.gates[0].s, 2));
  const [open] = plan([own]),
    [shut] = plan([own, shop]);
  assert.ok(side(open)[1] > 10);
  assert.ok(!inside([shop.p], m([side(shut)])[0]) && side(shut)[1] < 10, "a shop stands before it");
  const covers = yardCover([open], UNIT);
  assert.ok(covers(...m([side(open)])[0]), "a tree before the gate");
  const lot = { box: boxOf(own.p) },
    index = createIndex();
  index.add(lot.box, { p: own.p, box: lot.box });
  planBlocks([{ b: Object.assign(own, { h: 5, type: 0 }), lot, commercial: false }], { unit: UNIT, roads: [{ ...street, p: m([[-200, 25], [200, 25]]) }], footprints: index, borders: createIndex(), yards: [open] });
  assert.equal(lot.paving.entries.length, 1);
  const zs = lot.paving.entries[0].map((q) => metres(q)[1]),
    wall = metres(open.on(open.sides[open.gates[0].side], open.gates[0].s))[1];
  assert.ok(Math.min(...zs) > wall && Math.min(...zs) < wall + 1 && Math.max(...zs) > 20, `${zs}`);
});

test("tiles that reach over a wall or a gate have a lower side", () => {
  const down = [];
  const yards = plan([house(0, 0, 16, 10)]);
  for (const compact of [false, true]) {
    const at = [],
      index = [];
    addOldYards({ index, push: (...q) => at.push(q) - 1, add: () => {} }, yards, { ...flat, compact }, () => true);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => at[k]);
      assert.ok(a[4] === -1 && (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0, "faces down");
    }
    down.push(index.length / 6);
  }
  assert.deepEqual(down, [wallsOf(yards[0]).length + 1, 1]);
});

test("whatever paths and houses are around, no wall stands on a path, and no yard closes the gate of another", () => {
  let yards = 0, seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 150; n++) {
    const homes = Array.from({ length: 4 }, (_, i) => house((i % 2) * 26 - 13 + 6 * rand(), (i >> 1) * 26 - 13 + 6 * rand(), 9 + 5 * rand(), 7, { straw: true, angle: 3 * rand() })),
      path = { kind: "path", w: 2, p: m([[-60, 60 * rand() - 30], [60 * rand() - 30, 40 * rand() - 20], [60, 60 * rand() - 30]]) },
      all = plan(homes, [street, path]);
    yards += all.length;
    for (const yard of all) {
      for (const { a, b } of wallsOf(yard))
        for (let t = 0; t <= 1; t += 0.1) {
          const [x, z] = metres([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
          for (let i = 1; i < path.p.length; i++) {
            const [[u, v], [c, d]] = [path.p[i - 1], path.p[i]].map(metres),
              k = Math.max(0, Math.min(1, ((x - u) * (c - u) + (z - v) * (d - v)) / ((c - u) ** 2 + (d - v) ** 2)));
            assert.ok(Math.hypot(x - u - k * (c - u), z - v - k * (d - v)) > 1.1, `a wall on the path in ${n}`);
          }
        }
      const [{ side, s, way }] = yard.gates,
        before = yard.on(yard.sides[side], s, 1);
      if (!way) for (const other of all) assert.ok(other === yard || !inside([other.ring], before), `a gate is shut in ${n}`);
    }
  }
  assert.ok(yards > 200, `${yards}`);
});

test("a yard draws in before the gate of its neighbour", () => {
  const [first, second] = plan([house(0, 0, 12, 7, { straw: true }), house(0, 16, 12, 7, { straw: true })]),
    gate = metres(first.on(first.sides[first.gates[0].side], first.gates[0].s));
  assert.ok(gate[1] > 3.5, "it looks to the street, where the other house stands");
  assert.ok(Math.min(...second.ring.map((q) => metres(q)[1])) - gate[1] > 2.4, `${gate} and ${second.ring.map((q) => metres(q)[1].toFixed(1))}`);
});
