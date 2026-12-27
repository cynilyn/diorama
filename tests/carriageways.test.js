// Both directions of a divided road give way to each other where the map draws them too close.
import test from "node:test";
import assert from "node:assert/strict";
import { partCarriageways } from "#engine/carriageways.js";

const UNIT = 150;
const box = (p) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))];
/** Turns points in metres into units, by quarters of a turn, away from the middle of the map. */
const turned = (quarters) => (p) => p.map(([x, z]) => {
  for (let i = 0; i < quarters; i++) [x, z] = [-z, x];
  return [Math.round((x / UNIT + 3) * 1e6) / 1e6, Math.round((z / UNIT - 7) * 1e6) / 1e6];
});
const road = (p, more = {}) => ({ kind: "primary", w: 14, flow: { oneway: 1, lanes: 4 }, p, box: box(p), ...more });
const toLine = ([x, z], p) => Math.min(...p.slice(1).map((b, i) => {
  const a = p[i],
    [dx, dz] = [b[0] - a[0], b[1] - a[1]],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) * UNIT;
}));
/** Places along a line every `step` metres, without its ends. */
const along = (p, step = 5) => p.slice(1).flatMap((b, i) => {
  const a = p[i],
    n = Math.max(1, Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT) / step));
  return Array.from({ length: n }, (_, k) => [0, 1].map((j) => a[j] + ((b[j] - a[j]) * (k + 0.5)) / n));
});
const length = (p) => p.slice(1).reduce((sum, b, i) => sum + Math.hypot(b[0] - p[i][0], b[1] - p[i][1]) * UNIT, 0);

// Traffic keeps to the right: to the east on the southern line, to the west on the northern one.
const EAST = [[-400, 0], [-300, 3.5], [0, 3.5], [300, 3.5], [400, 0]],
  WEST = [[400, 0], [300, -3.5], [0, -3.5], [-300, -3.5], [-400, 0]];

for (const quarters of [0, 1, 2, 3]) {
  const at = turned(quarters);

  test(`two directions 7 m apart find room for 14 m each, turned ${quarters} times`, () => {
    const [east, west] = [EAST, WEST].map((p) => road(at(p))),
      ahead = road(at([[400, 0], [700, 0]]), { flow: { oneway: 0 } }),
      street = road(at([[0, -200], [0, -3.5], [0, 3.5], [0, 200]]), { kind: "minor", w: 6, flow: { oneway: 0 } });
    const before = [east, west].map(({ p }) => [p[0], p.at(-1)]);
    assert.equal(partCarriageways({ roads: [east, west, ahead, street] }, UNIT), 3);
    // As far as the most that one may go: 3.7 m each, half of 14 + 0.4 - 7.
    for (const q of along(east.p)) {
      const middle = Math.hypot(...at([[0, 0]])[0].map((v, i) => v - q[i])) * UNIT;
      if (middle < 180) assert.ok(toLine(q, west.p) > 14.2, `${toLine(q, west.p)} m, ${middle} m from the middle`);
    }
    assert.ok(Math.abs(east.parted - 3.7) < 0.05 && Math.abs(west.parted - 3.7) < 0.05, `${east.parted} ${west.parted}`);
    // They meet the road that goes on where they did, and turn there gently.
    assert.deepEqual([east, west].map(({ p }) => [p[0], p.at(-1)]), before);
    for (const { p } of [east, west])
      for (let i = 2; i < p.length; i++) {
        const [a, b] = [1, 0].map((k) => Math.atan2(p[i - k][1] - p[i - k - 1][1], p[i - k][0] - p[i - k - 1][0])),
          turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        assert.ok(turn < 0.08, `a bend of ${turn} at point ${i}`);
      }
    // The street across still meets both at one of their points.
    for (const line of [east, west]) assert.ok(street.p.some((q) => line.p.some((o) => o[0] === q[0] && o[1] === q[1])));
    assert.equal(street.p.length, 4);
  });

  test(`a building or a street beside it leaves less room, turned ${quarters} times`, () => {
    const house = at([[-20, 14], [20, 14], [20, 30], [-20, 30]]),
      block = { p: house, box: box(house) };
    const [east, west] = [EAST, WEST].map((p) => road(at(p)));
    partCarriageways({ roads: [east, west], buildings: [block] }, UNIT);
    // Without it the kerb would lie at 14.2 m, in the house.
    const nearest = Math.min(...along(east.p, 3).map((q) => toLine(q, [...house, house[0]])));
    assert.ok(nearest > 7 + 2, `${nearest} m from the line to the house`);
    assert.ok(east.parted < 3.75 && east.parted > 3.5, `elsewhere it goes all the way, not ${east.parted}`);

    const side = road(at([[-250, 16], [250, 16]]), { kind: "service", w: 5, flow: undefined });
    const [e, w] = [EAST, WEST].map((p) => road(at(p)));
    partCarriageways({ roads: [e, w, side] }, UNIT);
    const gaps = along(e.p).map((q) => toLine(q, side.p));
    assert.ok(Math.min(...gaps) > 9.5 + 0.1 && Math.min(...gaps.slice(35, -35)) > 9.5 + 0.35, `${Math.min(...gaps)} m`);
    assert.deepEqual(side.p, at([[-250, 16], [250, 16]]));
  });

  test(`nothing moves at the mouth of a tunnel, turned ${quarters} times`, () => {
    const [east, west] = [EAST, WEST].map((p) => road(at(p))),
      mouth = at([[0, 3.5]])[0];
    partCarriageways({ roads: [east, west] }, UNIT, { fixed: [mouth] });
    assert.ok(toLine(mouth, east.p) < 0.1);
    assert.ok(east.parted > 3, "but further on");
  });
}

test("a slip road that leaves one of them follows on its first metres, and nothing else moves", () => {
  const at = turned(0);
  const [east, west] = [EAST, WEST].map((p) => road(at(p))),
    WAY = [[0, 3.5], [30, 8.5], [60, 20], [200, 90]],
    slip = road(at(WAY), { ramp: true, w: 7 }),
    beyond = road(at([[200, 90], [300, 90]]), { ramp: true, w: 7 });
  const far = JSON.stringify(beyond.p);
  partCarriageways({ roads: [east, west, slip, beyond] }, UNIT);
  assert.ok(east.p.some((o) => o[0] === slip.p[0][0] && o[1] === slip.p[0][1]), "still joined");
  const down = slip.p.map((q, i) => Math.round((q[1] - at(WAY)[i][1]) * UNIT * 10) / 10);
  assert.ok(down[0] > 3.4 && down[1] > 0.8 && down[1] < 1.8 && down[2] === 0 && down[3] === 0, `${down}`);
  assert.equal(JSON.stringify(beyond.p), far);
  // Beside the lane that leaves it, the road goes as far as anywhere else.
  assert.ok(toLine(at([[25, 7.2]])[0], east.p) < 0.1);
});

test("what is far enough apart, goes the same way, is about to join or is a bus lane stays", () => {
  const at = turned(0),
    line = (z, more, back) => road(at(back ? [[300, z], [-300, z]] : [[-300, z], [300, z]]), more);
  const same = (roads) => {
    const was = JSON.stringify(roads.map(({ p }) => p));
    assert.equal(partCarriageways({ roads }, UNIT), 0);
    assert.equal(JSON.stringify(roads.map(({ p }) => p)), was);
  };
  same([line(7.3), line(-7.3, {}, true)]);
  same([line(3.5), line(-3.5)]);
  same([line(1.8), line(-1.8, {}, true)]);
  same([line(3.5, { kind: "service" }), line(-3.5, { kind: "service" }, true)]);
  // The carriageway beside a bus lane of the other direction makes all of the room itself.
  const [car, bus] = [line(3.5), line(-3.5, { w: 4.2, flow: { oneway: 1, bus: true } }, true)];
  assert.equal(partCarriageways({ roads: [car, bus] }, UNIT), 1);
  assert.ok(Math.abs(car.parted - (9.1 + 0.4 - 7)) < 0.05, `${car.parted}`);
  // A motorway needs room for its barrier.
  const [m, n] = [line(7.3, { kind: "motorway" }), line(-7.3, { kind: "motorway" }, true)];
  partCarriageways({ roads: [m, n] }, UNIT);
  assert.ok(toLine(at([[0, 0]])[0], m.p) + toLine(at([[0, 0]])[0], n.p) > 15.7);
});

test("a road that comes back as its own other direction parts as well", () => {
  const at = turned(0),
    p = at([[-300, 3.5], [0, 3.5], [290, 3.5], [300, 0], [290, -3.5], [0, -3.5], [-300, -3.5]]),
    both = road(p);
  assert.equal(partCarriageways({ roads: [both] }, UNIT), 1);
  const [low, high] = [0, 1].map((k) => both.p.filter((q) => (k ? q[1] > at([[0, 0]])[0][1] : q[1] < at([[0, 0]])[0][1])));
  assert.ok(toLine(at([[0, 0]])[0], low) + toLine(at([[0, 0]])[0], high) > 14.2);
});

test("lines hardly get more points", () => {
  const at = turned(0),
    [east, west] = [EAST, WEST].map((p) => road(at(p)));
  partCarriageways({ roads: [east, west] }, UNIT);
  assert.ok(length(east.p) < length(at(EAST)) + 2);
  assert.ok(east.p.length <= 12, `${east.p.length} points`);
});
