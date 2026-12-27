import assert from "node:assert/strict";
import test from "node:test";
import { APART, crownBeside, inTheWay, KERB, PASSAGE, placeTubs, plantBanks, plantHedges, plantRows, wallDistance } from "#engine/street-trees.js";
import { speciesAt } from "#engine/urban-trees.js";

const UNIT = 150;
/** A house of `w` by `d` metres with its corner at x, z in metres. */
function house(x, z, w, d) {
  const p = [[x, z], [x + w, z], [x + w, z + d], [x, z + d]].map((q) => q.map((n) => n / UNIT));
  return { p, box: [x / UNIT, (x + w) / UNIT, z / UNIT, (z + d) / UNIT] };
}
const road = (points, more) => ({ kind: "secondary", w: 12, bridge: false, p: points.map((q) => q.map((n) => n / UNIT)), ...more });
const east = road([[-200, 0], [200, 0]]);
const rows = (roads, houses = []) => plantRows(roads, { unit: UNIT, toWall: wallDistance(houses, UNIT) });
const metres = ({ x, z }) => [x * UNIT, z * UNIT];

test("the way to a wall is measured from outside, and there is none in a house", () => {
  const wall = wallDistance([house(10, 0, 12, 9), house(-20, 0, 8, 8)], UNIT);
  assert.equal(wall(15 / UNIT, 4 / UNIT), 0);
  assert.ok(Math.abs(wall(7 / UNIT, 4 / UNIT) - 3) < 1e-9);
  assert.ok(Math.abs(wall(7 / UNIT, -4 / UNIT) - 5) < 1e-9, "around a corner");
  assert.ok(wall(1, 1) > 6, "far from all");
});

test("a crown ends at the wall, and a trunk in a house or right at it means no tree", () => {
  assert.equal(crownBeside(0, 4), 0);
  assert.equal(crownBeside(0.9, 4), 0);
  const small = crownBeside(2.25, 4);
  assert.ok(small > 1.6 && small < 2.7, `${small}`);
  assert.equal(crownBeside(7, 5.5), 5.5, "nothing is cut where no house is near");
});

test("the trees of a street make one even row on each side, right behind the kerb", () => {
  const trees = rows([east]);
  assert.equal(trees.length, 2 * Math.round(400 / APART));
  for (const side of [-1, 1]) {
    const own = trees.filter((o) => o.side === side).map(metres);
    own.forEach(([x, z], i) => {
      assert.ok(Math.abs(z * side - 6 - KERB) < 1e-6, "off the row");
      if (i) assert.ok(Math.abs(x - own[i - 1][0] - APART) < 1e-6, "not even");
    });
  }
  assert.equal(new Set(trees.map(({ stand }) => stand)).size, 1, "of one species");
  assert.deepEqual(rows([east]), trees, "always the same");
  for (const more of [{ kind: "minor" }, { kind: "motorway" }, { bridge: true }]) assert.equal(rows([{ ...east, ...more }]).length, 0);
});

test("a tree leaves the pavement free: on a lawn it stands behind it, and beside a wall there is none", () => {
  // From the kerb to a wall there is room for a pit and for two people beside it, or there is no tree.
  for (const [gap, some] of [[2, false], [3.5, false], [KERB + PASSAGE - 0.1, false], [KERB + PASSAGE + 0.1, true]]) {
    const south = rows([east], [house(-200, 6 + gap, 400, 10)]).filter(({ side }) => side > 0);
    assert.equal(south.length > 0, some, `${gap} m to the wall`);
  }
  const narrow = { ...east, kind: "tertiary", w: 9 };
  assert.equal(rows([narrow]).length, 0, "a narrow street has none at its kerb");
  const beside = plantRows([narrow], { unit: UNIT, toWall: () => 7, green: (x, z) => z > 0 }).map((o) => [metres(o)[1] - 4.5, o.lawn]);
  assert.ok(beside.length > 40);
  for (const [off, lawn] of beside) assert.ok(lawn && off > 2.9, `${off} m from the kerb`);
  const both = plantRows([east], { unit: UNIT, toWall: () => 7, green: (x, z) => z > 0 });
  assert.ok(both.every(({ lawn, side }) => Boolean(lawn) === side > 0) && both.some(({ lawn }) => !lawn));
  assert.ok(plantHedges(both, UNIT).every(({ from }) => from[1] < 0), "no hedge on the lawn");
});

test("a tree moves along its row where something else has its place, and never close to the next one", () => {
  const plant = (taken, within) => plantRows([east], { unit: UNIT, toWall: () => 7, within, free: (o) => !taken(metres(o)[0]) }),
    even = plant(() => false),
    spots = even.filter(({ side }) => side > 0).map((o) => metres(o)[0]);
  // A lamp at every third place: each of these trees stands a little further on, none is missing.
  const lamps = spots.filter((_, i) => i % 3 === 1),
    moved = plant((x) => lamps.some((q) => Math.abs(q - x) < 1.2));
  assert.equal(moved.length, even.length);
  assert.equal(moved.filter(({ shift }) => shift).length, 2 * lamps.length);
  // Where a stop takes 12 m, a gap stays.
  assert.ok(plant((x) => Math.abs(x) < 6).length < even.length);
  // Each part of the town plants its own trees, and asks nobody what stands beyond its border.
  for (let border = -9; border < 9; border += 0.7) {
    const taken = (x) => spots.some((q, i) => Math.abs(q - x) < (i % 2 ? 1.2 : 2.2)),
      both = [(x) => x * UNIT < border, (x) => x * UNIT >= border].flatMap((within) => plant(taken, within)).filter(({ side }) => side > 0).map((o) => metres(o)[0]).sort((a, b) => a - b);
    for (let i = 1; i < both.length; i++) assert.ok(both[i] - both[i - 1] > 5.4, `${both[i] - both[i - 1]} m between two trees, the border being at ${border}`);
  }
});

test("a row has gaps at side streets and where a house leaves no room", () => {
  const trees = rows([east], [house(50, 8, 60, 20)]).map(metres);
  // Wherever the lane comes in, drivers see past the trees beside it.
  for (let at = 0; at < 8; at++) {
    const lane = road([[at, 0], [at, 80]], { kind: "minor", w: 6 }),
      beside = rows([east, lane]).map(metres);
    assert.ok(beside.every(([x, z]) => z < 0 || Math.abs(x - at) > 6 - 1e-6), "in the mouth of the lane");
    assert.ok(beside.some(([x, z]) => z < 0 && Math.abs(x - at) < 6), "the other side goes on");
  }
  assert.ok(trees.every(([x, z]) => z < 0 || x < 49 || x > 111), "against the wall");
});

test("no tree hides a crossing or stands at a lamp or before a gate", () => {
  const seg = { ux: 1, uz: 0, w: 12 },
    tree = (x) => ({ x: x / UNIT, z: 7 / UNIT, r: 2.6 / UNIT }),
    at = (x) => ({ x: x / UNIT, z: 7 / UNIT });
  const zebras = [{ x: 0, z: 0, seg }];
  assert.ok(inTheWay(tree(5), { zebras }, UNIT) && !inTheWay(tree(9), { zebras }, UNIT));
  assert.ok(inTheWay(tree(2), { posts: [at(0)] }, UNIT) && !inTheWay(tree(3), { posts: [at(0)] }, UNIT));
  assert.ok(inTheWay(tree(2), { gates: [at(0)] }, UNIT) && !inTheWay(tree(3), { gates: [at(0)] }, UNIT));
});

test("tubs stand at the kerbs of broad pavements, halfway between the trees, and leave 2 m to walk", () => {
  const long = road([[-900, 0], [900, 0]]),
    tubs = placeTubs([long], { unit: UNIT }),
    trees = rows([long]);
  assert.ok(tubs.length > 0.2 * trees.length && tubs.length < trees.length, `${tubs.length} of ${trees.length}`);
  const sizes = new Set();
  for (const [a, b] of tubs) {
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      out = Math.abs(z * UNIT) - 6; // from the kerb
    assert.ok(out - 0.36 > 0.3 && 3.5 - out - 0.36 > 2, `${out} m from the kerb`);
    assert.ok(trees.every((o) => Math.hypot(o.x - x, o.z - z) * UNIT > 2.5), "at a tree");
    sizes.add(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT * 10));
  }
  assert.equal(sizes.size, 2, "long ones and square ones");
  assert.equal(placeTubs([{ ...long, kind: "tertiary" }], { unit: UNIT }).length, 0, "too narrow a pavement");
  assert.equal(placeTubs([{ ...long, bridge: true }], { unit: UNIT }).length, 0);
  // Nowhere in the mouth of a lane, and a pair stands as a whole.
  const lane = road([[0, 0], [0, 80]], { kind: "minor", w: 6 });
  assert.ok(placeTubs([long, lane], { unit: UNIT }).every(([a, b]) => a[1] < 0 || Math.min(Math.abs(a[0]), Math.abs(b[0])) * UNIT > 4));
  const odd = placeTubs([long], { unit: UNIT, blocked: (x) => Math.floor(x * UNIT) % 3 === 0 }).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT < 1);
  assert.equal(odd.length % 2, 0);
  // Something at one end is enough.
  const [from, to] = tubs.find(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT > 1.5),
    post = (x, z) => Math.hypot(x - to[0], z - to[1]) * UNIT < 0.3;
  assert.ok(placeTubs([long], { unit: UNIT, blocked: post }).every(([a]) => a[0] !== from[0] || a[1] !== from[1]), "on a post");
});

test("hedges fill parts of the gaps between two trees, and nothing else", () => {
  const long = road([[-900, 0], [900, 0]]),
    trees = rows([long]),
    hedges = plantHedges(trees, UNIT);
  assert.ok(hedges.length > 0.3 * trees.length && hedges.length < 0.8 * trees.length, `${hedges.length} of ${trees.length}`);
  for (const { from, to } of hedges) {
    assert.ok(Math.abs(from[1] - to[1]) < 1e-9 && Math.abs(Math.abs(from[1] * UNIT) - 6 - KERB) < 1e-6);
    for (const o of trees) assert.ok(Math.abs(o.z - from[1]) > 0.01 || o.x < from[0] - 1 / UNIT || o.x > to[0] + 1 / UNIT, "over a pit");
  }
  assert.equal(plantHedges(trees.filter(({ n }) => n % 2), UNIT).length, 0, "not where a tree is missing");
  assert.equal(plantHedges(rows([{ ...long, w: 7 }]), UNIT).length, 0, "not on a narrow street");
  const free = plantHedges(trees, UNIT, (x) => x > 0);
  assert.ok(free.length && free.every(({ to }) => to[0] <= 0));
});

test("cherries stand along a stream, on top of its banks and off the paths", () => {
  const stream = { w: 6, p: [[-1, 0], [1, 0]] },
    path = road([[-150, 8], [150, 8]], { kind: "path", w: 2 }),
    all = plantBanks([stream], [], { unit: UNIT, toWall: () => 7 }),
    some = plantBanks([stream], [path], { unit: UNIT, toWall: () => 7 });
  assert.equal(all.length, 60);
  assert.ok(all.every(({ z }) => Math.abs(z * UNIT) > 7 && Math.abs(z * UNIT) < 10));
  assert.ok(some.length === 30 && some.every(({ z }) => z < 0), "on the path");
  assert.equal(speciesAt(0, 0, 0.5, Math.fround(all[0].stand)), "cherry");
});
