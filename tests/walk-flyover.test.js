// Who gets onto a deck, and where, when it passes less than a step above a street.
import test from "node:test";
import assert from "node:assert/strict";
import { createWalkPath, METRES } from "#engine/walk-path.js";

const m = (metres) => metres / METRES;
const flat = () => 0;
const street = (points, more = {}) => ({
  kind: "secondary", w: 9, bridge: false, p: points.map((q) => q.map(m)), ...more,
});
const deck = (points, levels, more) => street(points, { bridge: true, levels, ...more });
const pathOn = (...roads) => createWalkPath({ roads, buildings: [] }, flat, { crossings: [] });
const at = (x, z, floor = 0) => ({ x: m(x), z: m(z), floor });
/** Walk by steps as short as those of a frame, and note the highest floor. */
function walk(path, from, x, z) {
  let place = from,
    top = from.floor;
  for (let i = 0; i < 400; i++) {
    place = path.move(place, m(x) / 400, m(z) / 400);
    top = Math.max(top, place.floor);
  }
  return { ...place, x: place.x * METRES, z: place.z * METRES, top, place };
}

const LOW = 0.02; // units, within a step of the ground
const approach = [street([[-90, 0], [-30, 0]]), street([[30, 0], [90, 0]])];
const low = deck([[-30, 0], [0, 0], [30, 0]], [0.002, LOW, 0.002]);
const below = street([[0, -60], [0, 60]], { kind: "minor", w: 6 });

test("a street passes below a low deck without a step onto it", () => {
  const path = pathOn(...approach, low, below);
  for (const way of [1, -1]) {
    const end = walk(path, at(0, -40 * way), 0, 80 * way);
    assert.ok(Math.abs(end.z - 40 * way) < 0.1, `stopped at ${end.z} m`);
    assert.ok(end.top < LOW / 2, `lifted to ${end.top}`);
  }
  // Turning below the deck does not lead onto it either.
  const middle = walk(path, at(0, -40), 0, 40).place;
  const turned = walk(path, middle, 60, 0);
  assert.ok(turned.x < 6 && turned.top < LOW / 2);
});

test("the same deck is entered and left by its ends, both ways", () => {
  const path = pathOn(...approach, low, below);
  for (const way of [1, -1])
    for (const side of [0, 5, 6]) {
      const end = walk(path, at(-60 * way, side), 120 * way, 0);
      assert.ok(end.x * way > 50, `from ${side} m beside the middle it stops at ${end.x} m`);
      assert.ok(Math.abs(end.top - LOW) < 0.001, "over the deck");
      assert.equal(end.deck, null);
    }
});

test("a climbing deck is not entered from its side, a few metres behind its end", () => {
  // The round end of the street reaches beside the deck, which already stands 0.6 m high.
  const climb = deck([[-30, 0], [0, 0], [30, 0]], [0.002, 0.03, 0.002]);
  for (const x of [-27, -25, -24])
    for (const way of [1, -1]) {
      const lane = street([[x, -40], [x, 40]], { kind: "minor", w: 6 });
      const end = walk(pathOn(...approach, climb, lane), at(x, -30 * way), 0, 60 * way);
      assert.equal(end.top, 0, `lifted to ${end.top} at ${x} m`);
      assert.ok(Math.abs(end.z - 30 * way) < 0.1, `stopped at ${end.z} m`);
    }
});

test("nobody steps off the side of a low deck", () => {
  const beside = street([[-60, 9], [60, 9]]);
  const path = pathOn(...approach, low, below, beside);
  const end = walk(path, at(0, 0, LOW), 0, 30);
  assert.ok(end.deck && end.z < 5.4, `it reaches ${end.z} m`);
  assert.equal(walk(path, at(0, 9), 0, -30).top < LOW / 2, true, "nor onto it");
});

test("a joint of two decks above a street is no way up, but carries on", () => {
  const halves = [deck([[-30, 0], [0, 0]], [0.002, LOW]), deck([[30, 0], [0, 0]], [0.002, LOW])];
  const path = pathOn(...approach, ...halves, below);
  const under = walk(path, at(0, -40), 0, 80);
  assert.ok(under.z > 39.9 && under.top < LOW / 2);
  const over = walk(path, at(-60, 0), 120, 0);
  assert.ok(over.x > 59 && over.top > LOW - 0.001);
});

test("a ramp leads from a deck to the ground and back", () => {
  const main = deck([[-90, 0], [0, 0], [90, 0]], [0.06, 0.06, 0.06]),
    ramp = deck([[0, 0], [60, 60]], [0.06, 0.002], { w: 7 }),
    foot = street([[60, 60], [90, 90]]);
  const path = pathOn(main, ramp, foot);
  const down = walk(path, at(0, 0, 0.06), 80, 80);
  assert.ok(down.x > 79 && down.floor < 0.002 && down.deck === null);
  const up = walk(path, down.place, -80, -80);
  assert.ok(Math.abs(up.floor - 0.06) < 0.002 && up.deck);
});

test("decks that only cross stay apart", () => {
  const upper = deck([[0, -60], [0, 60]], [0.08, 0.08]),
    lower = deck([[-60, 0], [60, 0]], [0.06, 0.06]);
  const path = pathOn(upper, lower);
  const along = walk(path, at(-40, 0, 0.06), 80, 0);
  assert.ok(along.x > 39.9 && along.top < 0.061);
  const across = walk(path, at(0, -40, 0.08), 0, 80);
  assert.ok(across.z > 39.9 && across.floor > 0.079);
});
