import assert from "node:assert/strict";
import test from "node:test";
import { addMast, catenaryWires, planCatenary } from "#engine/catenary.js";
import { CONTACT } from "#engine/rail-tracks.js";
import { planVerge } from "#engine/rail-verge.js";

const unit = 150,
  m = 1 / unit,
  vertical = 1.65 / unit,
  level = () => 0,
  open = () => true,
  /** Two tracks beside each other, 300 m long. */
  pair = [{ p: [[0, 0], [300 * m, 0]] }, { p: [[0, 5 * m], [300 * m, 5 * m]] }],
  plan = (tracks, free = open) => planCatenary(tracks, { unit, level, free });

test("masts stand outside of both tracks, a span apart, and lead from one end to the other", () => {
  const { masts, spans } = plan(pair);
  for (const { z } of masts) assert(Math.abs(z * unit + 3) < 0.01 || Math.abs(z * unit - 8) < 0.01, `${z * unit}`);
  assert.equal(spans.length, masts.length - 2);
  for (const { l } of spans) assert(l > 30 && l < 50, `${l}`);
  assert(masts[0].x * unit < 4 && Math.max(...masts.map(({ x }) => x)) * unit > 296);
});

test("a mast moves along or behind what is in its way, and nothing hangs over a long gap", () => {
  // A platform beside the track, 3 m to 9 m from it.
  const platform = plan([pair[0]], (x, z) => Math.abs(x * unit - 150) > 60 || Math.abs(z * unit) > 9);
  assert(platform.masts.some(({ reach }) => reach > 9), "behind the platform");
  assert.equal(platform.spans.length, platform.masts.length - 1);
  const gap = plan([pair[0]], (x) => Math.abs(x * unit - 150) > 45);
  assert(gap.masts.every(({ x }) => Math.abs(x * unit - 150) > 45));
  assert(gap.spans.every(({ l }) => l <= 72) && gap.spans.length === gap.masts.length - 2, `${gap.spans.map(({ l }) => l)}`);
});

test("trees and poles keep off masts and cabinets", () => {
  const { masts, covers } = plan(pair),
    { box } = masts.find((o) => o.box);
  assert(covers(masts[2].x, masts[2].z) && covers(...box, 0.2) && !covers(masts[2].x, masts[2].z + 5 * m, 1));
  // The same as a look at each of them, also right at the edge of its reach.
  let on = 0;
  for (let i = 0; i < 6000; i++) {
    const [x, z, metres] = [((i * 7.31) % 320) - 10, ((i * 3.17) % 24) - 9, (i % 7) / 2],
      told = masts.some((o) => Math.hypot(o.x * unit - x, o.z * unit - z) < metres + 0.35 || (o.box && Math.hypot(o.box[0] * unit - x, o.box[1] * unit - z) < metres + 0.9));
    assert.equal(covers(x * m, z * m, metres), told, `${x}, ${z}, ${metres}`);
    on += told;
  }
  assert(on > 200 && on < 3000, `${on}`);
});

test("the wires meet at every mast, above the pantograph, and phones get two of them", () => {
  const catenary = plan(pair),
    all = [-1, -1, 4, 4],
    wires = catenaryWires(catenary, all, { vertical }),
    few = catenaryWires(catenary, all, { vertical, compact: true });
  assert.equal(few.length, catenary.spans.length * 2);
  assert.equal(wires.length, catenary.spans.length * 8);
  for (const { wire: [a, b] } of wires) for (const [, y] of [a, b]) assert(y > (CONTACT - 0.01) * vertical, `${y / vertical}`);
  // Each span belongs to one part of the town only.
  const halves = [[-1, -1, 2, 4], [1, -1, 2, 4]].map((rect) => catenaryWires(catenary, rect, { vertical }).length);
  assert.equal(halves[0] + halves[1], wires.length);
  assert(halves[0] && halves[1]);
});

test("a mast is as high as it should be, and has fewer parts on a phone", () => {
  const count = (compact) => {
    const batch = { ys: [], index: [], push(...v) { this.ys.push(v[1]); return this.ys.length - 1; } };
    addMast(batch, plan(pair).masts[2], { unit, vertical, compact });
    assert(Math.max(...batch.ys) < 8.3 * vertical && Math.max(...batch.ys) > 7.5 * vertical);
    return batch.ys.length;
  };
  assert(count(true) < count(false));
});

test("in a bend the masts stand closer, so that the wire stays above the train", () => {
  const R = 250,
    bend = { p: Array.from({ length: 60 }, (_, i) => [R * m * Math.sin(i / 60), R * m * (1 - Math.cos(i / 60))]) },
    { spans, masts } = plan([bend]);
  assert(masts.length > 8);
  for (const { a, b } of spans) {
    const middle = [0, 1].map((k) => (a.on[k] + b.on[k]) / 2);
    assert(R - Math.hypot(middle[0], middle[1] - R * m) * unit < 0.42, "within the pantograph");
  }
});

test("where a street leads over the track hangs only the wire for the trains, and a short track has one as well", () => {
  const over = planCatenary([pair[0]], { unit, level, free: open, roofed: (x) => Math.abs(x * unit - 150) < 6 }),
    low = over.spans.filter((o) => o.low);
  assert(low.length >= 1 && low.length <= 2);
  const wires = (spans) => catenaryWires({ spans }, [-1, -1, 4, 4], { vertical });
  assert.equal(wires(low).length, low.length);
  assert(wires(low).every(({ wire: [a] }) => Math.abs(a[1] / vertical - CONTACT) < 0.01));
  assert.equal(plan([{ p: [[0, 0], [60 * m, 0]] }]).masts.length, 2);
  assert.equal(plan([{ p: [[0, 0], [5 * m, 0]] }]).masts.length, 0);
});

test("the arm is as high as the wire, wherever the mast stands", () => {
  const { masts, spans } = planCatenary([pair[0]], { unit, free: open, level: (x, z) => (Math.abs(z * unit) > 1 ? 1.2 * vertical : 0) }),
    batch = { ys: [], index: [], push(...v) { this.ys.push(v[1]); return this.ys.length - 1; } };
  assert(masts[1].y > masts[1].top);
  addMast(batch, masts[1], { unit, vertical });
  assert(Math.max(...batch.ys) < 8.3 * vertical, `${Math.max(...batch.ys) / vertical}`);
  assert(spans.length);
});

test("weeds grow beside a railway up to what belongs to somebody, and never between two tracks", () => {
  const free = (x, z) => z * unit > -9 && z * unit < 30 && !(x * unit > 100 && x * unit < 150),
    { rings, plants } = planVerge(pair, { unit, free });
  assert.equal(rings.length, 4); // two on each side, as a street crosses
  assert(plants.some((o) => o.length === 3) && plants.some((o) => o.length === 4));
  for (const [x, z] of [...rings.flat(), ...plants]) {
    assert(z * unit > -9 - 0.1 && z < 18.3 * m, `${z * unit}`);
    assert(z * unit <= -3.3 || z * unit >= 8.3, `${z * unit}`);
    assert(!(x * unit > 102.5 && x * unit < 147.5), `${x * unit}`);
  }
  assert.deepEqual(planVerge(pair, { unit, free: () => false }), { rings: [], plants: [] });
});
