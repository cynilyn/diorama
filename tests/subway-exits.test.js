// Ways down to underground stations: beside made-up streets, and on the example town.
import test from "node:test";
import assert from "node:assert/strict";
import { Group } from "three";
import { inside } from "#engine/block-paving.js";
import { addExits, exitNames, exitPosts, planExits, stationWord } from "#engine/subway-exits.js";
import { createObstacles } from "#engine/walk.js";

globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };

const UNIT = 150,
  VERTICAL = 1.65 / UNIT,
  all = [-40, 40, -50, 50];
const m = (points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
const shape = (points, more = {}) => {
  const p = m(points),
    [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return { ...more, p, box: [Math.min(...xs) - 0.05, Math.max(...xs) + 0.05, Math.min(...zs) - 0.05, Math.max(...zs) + 0.05] };
};
/** A crossing of two wide streets above the station, with a house 9 m off the kerb in the north-east. */
const main = shape([[-300, 0], [300, 0]], { kind: "primary", w: 24 }),
  side = shape([[0, -300], [0, 300]], { kind: "tertiary", w: 12 }),
  house = shape([[15, -60], [60, -60], [60, -21], [15, -21]]),
  station = { name: "가상", x: 0, z: 0 };
const town = { roads: [main, side], buildings: [house] };
const planned = (exits, more = {}, known) =>
  planExits({ exits: exits.map(([x, z]) => [x / UNIT, z / UNIT, "1"]), stations: more.stations ?? [station] }, { ...town, ...more }, UNIT, known);
const metres = ({ x, z }) => [x * UNIT, z * UNIT];
const off = ([x, z], [ax, az], [bx, bz]) => {
  const [dx, dz] = [bx - ax, bz - az],
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) * UNIT;
};
const offLine = (q, p) => Math.min(...p.slice(1).map((b, i) => off(q, p[i], b)));
/** Places all along the walls. */
const walls = ({ p }) => p.flatMap((a, i) => Array.from({ length: 8 }, (_, k) => [0, 1].map((n) => a[n] + ((p[(i + 1) % 4][n] - a[n]) * k) / 8)));

test("stairs go down along the street toward the station, clear of the lanes", () => {
  const [one, ...more] = planned([[60, 17]]).near(all);
  assert.equal(more.length, 0);
  assert.ok(Math.hypot(metres(one)[0] - 60, metres(one)[1] - 17) < 1, `${metres(one)}`);
  assert.ok(one.u < -0.99 && Math.abs(one.v) < 0.01, "down to the west, where the station is");
  // One that is mapped in the middle of the lanes stands beside them, on its own side.
  for (const [z, sign] of [[-5, -1], [5, 1]]) {
    const [o] = planned([[-60, z]]).near(all);
    assert.ok(Math.abs(metres(o)[0] + 60) < 1 && o.u > 0.99);
    for (const q of walls(o)) assert.ok(q[1] * sign * UNIT > 12.6 && q[1] * sign * UNIT < 17.5, `${q[1] * UNIT}`);
  }
});

test("where the crossing or a house is in the way the stairs move or turn, and need some room", () => {
  // 12 m of stairs toward the crossing would end on the other street.
  const [corner] = planned([[14, 15]]).near(all);
  for (const q of walls(corner)) assert.ok(offLine(q, side.p) > 6 && offLine(q, main.p) > 12);
  const [tight] = planned([[40, -17]]).near(all);
  for (const q of walls(tight)) assert.ok(!inside([house.p], q) && offLine(q, main.p) > 12);
  // A door in the wall of a house is no stairwell, and neither is one without any pavement.
  assert.equal(planned([[40, -30]]).near(all).length, 0);
  const block = shape([[-300, 12.5], [-7, 12.5], [-7, 60], [-300, 60]]);
  assert.equal(planned([[-60, 12.2]], { buildings: [block] }).near(all).length, 0);
  // Two at one place do not stand in each other.
  const pair = planned([[60, 17], [61, 17]]).near(all);
  assert.equal(pair.length, 2);
  for (const q of walls(pair[0])) assert.ok(!inside([pair[1].p], q));
});

test("stations with rails beside them or a model of their own have none, one without exits gets four", () => {
  const rail = shape([[-300, 50], [300, 50]], { kind: "rail", w: 8 });
  assert.equal(planned([[60, 17]], { roads: [main, side, rail] }).near(all).length, 0);
  assert.equal(planned([[60, 17]], {}, () => true).near(all).length, 0);
  const guess = planned([]).near(all);
  assert.equal(guess.length, 4);
  assert.deepEqual(guess.map(({ x, z }) => [Math.sign(x), Math.sign(z)].join()).sort(), ["-1,-1", "-1,1", "1,-1", "1,1"]);
  // Each exit belongs to the closest of two stations.
  const far = { name: "다음", x: 2.4, z: 0 },
    two = planned([[60, 17], [300, 17]], { stations: [station, far] }).near(all);
  assert.deepEqual(two.map((o) => o.station.name), ["가상", "다음"]);
});

test("a place is told to be taken as far as the walls and the paving before them go", () => {
  const plan = planned([[60, 17]]),
    covers = (x, z, r) => plan.covers(x / UNIT, z / UNIT, r);
  for (const [x, z, r, there] of [[55, 17, 0, true], [62, 17, 0, true], [64, 17, 0, false], [64, 17, 2, true], [55, 20, 0, false], [55, 20, 2, true], [48, 17, 0, false]])
    assert.equal(covers(x, z, r), there, `${x}, ${z}, ${r}`);
  assert.equal(plan.near([1, 2, 1, 2]).length, 0);
});

test("the name of the station stands on both sides of its sign, above the heads and clear of each other", () => {
  assert.deepEqual([{ name: "가상" }, { name: "가상역" }, {}].map(stationWord), ["가상역", "가상역", null]);
  const exits = planned([[60, 17], [-60, -17]]).near(all),
    kit = { ground: () => 0.2, unit: UNIT, vertical: VERTICAL, here: () => true },
    names = exitNames(exits, kit);
  assert.equal(names.length, 2 * exits.length);
  for (const { word, a, nx, nz, ux, uz, y, tall, foot } of names) {
    assert.equal(word, "가상역");
    const own = exits.find((o) => Math.hypot(o.x - a[0], o.z - a[1]) * UNIT < 4);
    assert.ok(own && Math.abs(Math.abs(nx * own.u + nz * own.v) - 1) < 1e-9, "square to the way down");
    assert.ok(Math.abs(nx * ux + nz * uz) < 1e-9 && y - tall / 2 > 4 && foot >= 0.2);
    // Whoever looks at it has the direction of the wall to the left.
    assert.ok(Math.abs(ux + nz) < 1e-9 && Math.abs(uz - nx) < 1e-9);
  }
  assert.equal(exitNames(exits, { ...kit, here: (x) => x > 0 }).length, 2, "each in its own part of the town");
  assert.deepEqual(exitNames(exits.map((o) => ({ ...o, station: { x: 0, z: 0 } })), kit), []);
});

test("whoever walks there comes neither through the walls nor into the pole", () => {
  const near = planned([[60, 17]]).near(all),
    [{ x, z, u }] = near,
    group = new Group(),
    closeUp = new Group();
  closeUp.userData.posts = exitPosts(near, () => 2, UNIT);
  group.add(closeUp);
  const obstacles = createObstacles(group);
  obstacles.refresh();
  /** Steps of 0.2 m until something is in the way, in metres along the stairs and to their side. */
  const walk = ([s, t], [ds, dt], floor = 2) => {
    for (let n = 0; n < 100; n++) {
      const at = [s, t].map((m, k) => m + [ds, dt][k] * n * 0.2),
        [a, b] = [0, 1].map((k) => [x + (u * at[0] + u * [ds, dt][0] * 0.2 * k) / UNIT, z + (u * at[1] + u * [ds, dt][1] * 0.2 * k) / UNIT]);
      if (obstacles.solid({ x: a[0], z: a[1], floor }, ...b)) return at;
    }
    return null;
  };
  const beside = walk([5, 8], [0, -1]);
  assert.ok(beside && Math.abs(beside[1] - 2.55) < 0.3, `stops at the wall, not at ${beside}`);
  const before = walk([-6, 0], [1, 0]);
  assert.ok(before && Math.abs(before[0] + 0.45) < 0.3, `stops at the first step, not at ${before}`);
  const pole = walk([-0.5, 8], [0, -1]);
  assert.ok(pole && Math.abs(pole[1] - 3.1) < 0.3, `stops at the pole, not at ${pole}`);
  assert.equal(walk([5, 8], [1, 0]), null, "the pavement beside it is free");
  assert.equal(walk([5, 8], [0, -1], 3), null, "a street above it is free");
});

test("a stairwell stands on its slope and shows no more than it needs on phones", () => {
  const ground = (x) => 1 + x * UNIT * 0.06 * VERTICAL,
    kit = { ground, unit: UNIT, vertical: VERTICAL };
  const batch = () => ({
    points: [], index: [], colors: [],
    push(x, y, z, a, b, c, color) {
      this.colors.push(color);
      return this.points.push([x, y, z, a, b, c]) - 1;
    },
    add(p, foot, top, high, wall, roof) {
      assert.ok(top > foot && wall.isColor && roof.isColor);
      for (const [x, z] of p) this.points.push([x, foot, z], [x, top, z]);
      this.index.push(...Array(30).fill(0));
    },
  });
  const near = planned([[60, 17]]).near(all);
  const [full, small, other] = [batch(), batch(), batch()];
  addExits(full, near, [0, 0, 1, 1], kit);
  addExits(small, near, [0, 0, 1, 1], { ...kit, compact: true });
  addExits(other, near, [-1, 0, 1, 1], kit);
  assert.equal(other.points.length, 0, "the next part of the map draws it");
  const [own] = near,
    high = full.points.map(([x, y]) => (y - ground(x)) / VERTICAL);
  assert.ok(Math.min(...high) < 0 && Math.max(...high) > 3 && Math.max(...high) < 6, `${Math.min(...high)} to ${Math.max(...high)}`);
  // Its paving is nowhere below the ground, whose highest place is at one end.
  const top = Math.max(...own.p.map(([x]) => ground(x)));
  assert.ok(full.points.some(([, y]) => Math.abs(y - top) / VERTICAL < 0.5));
  for (const [x, , z] of full.points) assert.ok(Math.abs(x - own.x) * UNIT < 13 && Math.abs(z - own.z) * UNIT < 4);
  assert.ok(small.points.length < full.points.length / 2, `${small.points.length} of ${full.points.length}`);
  assert.ok(full.index.length / 3 < 1500, `${full.index.length / 3} triangles`);
});

test("on a slope the door is at the upper end, and steps lead up to what is left", () => {
  /** The stairs of an exit on ground that rises by `along` and `across` metres per metre. */
  const on = (along, across) => {
    const rise = (x, z) => 40 + (x * along + z * across) * UNIT,
      [o] = planned([[60, 17]], { rise }).near(all),
      tops = [];
    addExits({ push: () => 0, index: [], add: (p, foot, top) => tops.push({ top: top / VERTICAL, s: p.map(([x, z]) => ((x - o.x) * o.u + (z - o.z) * o.v) * UNIT) }) }, [o], [-1, -1, 2, 2],
      { ground: (x, z) => rise(x, z) * VERTICAL, unit: UNIT, vertical: VERTICAL });
    // The paving is the longest box, and the steps are all that lies before it.
    const paving = tops.reduce((a, b) => (Math.max(...b.s) - Math.min(...b.s) > Math.max(...a.s) - Math.min(...a.s) ? b : a)),
      start = Math.min(...paving.s),
      door = (t) => rise(o.x + (-2.6 * o.u - t * o.v) / UNIT, o.z + (-2.6 * o.v + t * o.u) / UNIT);
    return { o, foot: Math.min(door(-3), door(3)), tops: [...tops.filter(({ s }) => Math.max(...s) < start + 0.01).map(({ top }) => top).sort((a, b) => a - b), paving.top] };
  };
  const flat = on(0, 0);
  assert.ok(flat.o.u < -0.99 && flat.tops.length === 1, "no steps on flat ground");
  assert.ok(on(0.06, 0).o.u < -0.99, "down to the station, which is downhill");
  const turned = on(-0.06, 0);
  assert.ok(turned.o.u > 0.99, "away from it where that is downhill");
  assert.equal(turned.tops.length, 1);
  const { foot, tops } = on(0, 0.08);
  assert.ok(tops.length > 2);
  for (const [i, top] of tops.entries()) assert.ok(top - (tops[i - 1] ?? foot) > 0.05 && top - (tops[i - 1] ?? foot) < 0.19, `${top - (tops[i - 1] ?? foot)} m`);
});
