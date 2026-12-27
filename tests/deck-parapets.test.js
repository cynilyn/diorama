import test from "node:test";
import assert from "node:assert/strict";
import { planParapets } from "#engine/deck-parapets.js";
import { deckNormals, METRES } from "#engine/walk-path.js";

const flat = () => 0;
const road = (points, more = {}) => ({
  kind: "primary", w: 10, bridge: true, p: points.map((q) => q.map((n) => n / METRES)), ...more,
});
const deck = (o, y = 0.1) => ({ road: o, levels: o.p.map(() => y), across: deckNormals(o) });
const metres = (list, l) => list.map((q) => q.map((t) => Math.round(t * l)));

test("a bridge on its own has whole barriers on both sides of every segment", () => {
  const bridge = road([[0, 0], [60, 0], [120, 20]]),
    below = road([[50, -50], [50, 50]], { bridge: false });
  const [sides] = planParapets([deck(bridge)], [bridge, below], flat);
  assert.deepEqual(sides, [[[[0, 1]], [[0, 1]]], [[[0, 1]], [[0, 1]]]]);
});

test("the barrier opens where a slip road joins, on that side only", () => {
  const bridge = road([[0, 0], [100, 0]]),
    slip = road([[100, 5], [60, 7], [0, 40]], { w: 7 });
  const plan = planParapets([deck(bridge), deck(slip)], [bridge, slip], flat);
  const [[right, left]] = plan[0];
  assert.deepEqual(left, [[0, 1]]);
  const [[from, to]] = metres(right, 100);
  assert.equal(right.length, 1);
  assert.ok(from === 0 && to > 40 && to < 60, `${from} to ${to}`);
  // One that passes far above opens nothing.
  const above = planParapets([deck(bridge), deck(slip, 0.2)], [bridge, slip], flat);
  assert.deepEqual(above[0], [[[[0, 1]], [[0, 1]]]]);
});

test("a deck that goes on under another number keeps its barriers up to the joint", () => {
  const a = road([[0, 0], [50, 0]]),
    b = road([[50, 0], [100, 10]]);
  a.after = b.p[1];
  b.before = a.p[0];
  assert.deepEqual(deckNormals(a)[1], deckNormals(b)[0], "both edges meet");
  for (const [[right, left]] of planParapets([deck(a), deck(b)], [a, b], flat))
    for (const side of [right, left]) {
      const covered = side.reduce((sum, [from, to]) => sum + to - from, 0);
      assert.ok(covered > 0.9, `${covered}`);
    }
});
