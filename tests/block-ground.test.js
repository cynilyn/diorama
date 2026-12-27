// Where a garden may lie in a block, on made up ground. The towns are in block-ground-*.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import { blockGround, CEMENT, lotLand, planGardens, takeVacant } from "#engine/block-ground.js";

const unit = 150,
  rect = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z + d], [x, z + d]].map((q) => q.map((n) => n / unit)),
  area = (kind, ...at) => ({ kind, rings: [rect(...at)] }),
  house = (x, z, more) => ({ p: rect(x, z, 8, 8), h: 6, type: 0, ...more });
const metres = ({ p }) => [0, 1].map((k) => p.map((q) => q[k] * unit)).flatMap((list) => [Math.min(...list), Math.max(...list)]);
const mapOf = (more) => ({ areas: [area("residential", 0, 0, 60, 60)], roads: [], buildings: [house(48, 48)], ...more });

test("an empty lot becomes gardens, clear of the houses and streets around", () => {
  const vacant = [rect(5, 5, 30, 20)];
  const plan = (more) => planGardens(mapOf({ vacant, ...more }), { unit }).map(metres);
  const [first, ...rest] = plan();
  assert.ok(first[1] - first[0] >= 18 && first[3] - first[2] >= 12, first.join());
  assert.ok([first, ...rest].every(([a, b, c, d]) => a > 4.99 && b < 35.01 && c > 4.99 && d < 25.01));
  // Before a house that somebody visits there is more room.
  for (const [known, off] of [[undefined, 2], [{ kind: "clinic" }, 6]])
    for (const [a, b, c, d] of plan({ buildings: [house(48, 48), house(5, 5, { known })] }))
      assert.ok(Math.max(a - 13, 5 - b, c - 13, 5 - d) > off - 0.75, `${[a, b, c, d]} beside a house`);
  assert.deepEqual(plan({ buildings: [house(37, 12, { known: { kind: "terminal" } })] }), [], "its coaches need the ground");
  const street = { kind: "minor", w: 6, p: [[0, 15], [60, 15]].map((q) => q.map((n) => n / unit)) };
  for (const [, , c, d] of plan({ roads: [street] })) assert.ok(d < 9.5 || c > 20.5, `${c} to ${d} beside a street`);
});

test("vegetables grow among homes, and flowers beside shops, offices and named places", () => {
  const kinds = (more) => new Set(planGardens(mapOf({ vacant: [rect(5, 5, 30, 20)], ...more }), { unit }).map(({ kind }) => kind));
  assert.deepEqual(kinds(), new Set(["crops"]));
  for (const more of [{ known: { kind: "civic" } }, { type: 2 }, { h: 16 }]) assert.ok(kinds({ buildings: [house(48, 48), house(38, 12, more)] }).has("flowers"), JSON.stringify(more));
});

test("no garden where there is no room for a whole one, or on a slope", () => {
  assert.equal(planGardens(mapOf({ vacant: [rect(5, 5, 40, 3)] }), { unit }).length, 0, "a strip");
  assert.equal(planGardens(mapOf({ vacant: [rect(5, 5, 4.5, 4.5)] }), { unit }).length, 0, "a corner");
  assert.equal(planGardens(mapOf({ vacant: [rect(5, 5, 30, 20)] }), { unit, ground: (x) => x * 0.3 }).length, 0);
});

test("only small fields among houses are empty lots", () => {
  const areas = [area("residential", 0, 0, 60, 60), area("farmland", 5, 5, 20, 20), area("farmland", 100, 0, 20, 20), area("farmland", 0, 0, 59, 59)];
  assert.equal(takeVacant(areas, unit).length, 1);
  assert.equal(areas.length, 3);
});

test("a block has one surface", () => {
  const areas = [area("residential", 0, 0, 60, 60), area("commercial", 70, 0, 60, 60), area("residential", 140, 0, 60, 60)],
    { at, of } = blockGround({ areas, roads: [], buildings: [house(10, 10), house(80, 10)] }, unit);
  assert.deepEqual([[5, 5], [75, 5], [145, 5], [300, 5]].map(([x, z]) => at(x / unit, z / unit)), [CEMENT, lotLand.commercial, lotLand.residential, null]);
  assert.equal(of(areas[1]), lotLand.commercial);
});
