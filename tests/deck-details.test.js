// Piers and girders by cells of the map: all of them, and only a few at once.
import test from "node:test";
import assert from "node:assert/strict";

const { createDeckDetails, deckCells } = await import("#engine/deck-details.js");
const { decksOf, METRES } = await import("#engine/walk-path.js");

// Hills with 48 bridges of 40 to 90 m over a stream, a street or nothing, all over a map of 1 km.
const regionGround = (x, z) => 0.2 + 0.05 * Math.sin(x) * Math.cos(z);
const line = (x, z, length, more = {}) => {
  const half = length / 2 / METRES,
    p = Array.from({ length: 7 }, (_, i) => [x + half * (i / 3 - 1), z]);
  return { kind: "secondary", w: 14, bridge: true, p, box: [x - half - 0.2, x + half + 0.2, z - 0.2, z + 0.2], ...more };
};
const across = (x, z) => ({ p: [[x, z - 0.3], [x, z + 0.3]], w: 7, box: [x - 0.2, x + 0.2, z - 0.5, z + 0.5] });
const places = Array.from({ length: 48 }, (_, i) => [(i % 8) * 0.9 - 3.15, Math.floor(i / 8) * 0.7 - 1.75]);
const map = {
  roads: places.flatMap(([x, z], i) => [
    line(x, z, 40 + (i % 6) * 10, i % 5 === 4 ? { kind: "path", w: 4 } : {}),
    ...(i % 3 === 1 ? [{ kind: "minor", bridge: false, ...across(x, z) }] : []),
  ]),
  streams: places.filter((_, i) => i % 3 === 0).map(([x, z]) => across(x, z)),
  areas: [],
  buildings: [],
};
const decks = decksOf(map, regionGround);
class Batch {
  vertices = [];
  index = [];
  push(...v) {
    return this.vertices.push(v) - 1;
  }
}
/** Most vertices of one cell. A close view shows up to nine of them. */
const MOST = { desktop: 45000, compact: 18000 };

test("every drawn bridge belongs to one cell, which holds all of it", () => {
  const cells = deckCells(decks, regionGround),
    all = cells.flatMap(({ roads }) => [...roads]);
  assert.equal(all.length, decks.size);
  assert.equal(new Set(all).size, decks.size);
  assert.ok(cells.length > 6, `${cells.length} cells`);
  for (const { roads, bounds: [x0, x1, y0, y1, z0, z1] } of cells)
    for (const { p } of roads)
      p.forEach(([x, z]) => assert.ok(x0 < x && x < x1 && z0 < z && z < z1 && y0 < regionGround(x, z) && y0 < y1));
});

for (const compact of [false, true])
  test(`each cell draws all of its bridges, ${compact ? "phone" : "desktop"}`, (t) => {
    const details = createDeckDetails(map, regionGround, compact);
    let most = 0,
      built = 0;
    for (const cell of details.cells) {
      const batch = new Batch();
      for (const count of details.draw(batch, cell)) {
        assert.equal(count.structures, count.flyovers ?? count.bridges, "a bare deck");
        built += count.structures;
      }
      const [x0, x1, y0, y1, z0, z1] = cell.bounds;
      for (const [x, y, z] of batch.vertices)
        assert.ok(x > x0 && x < x1 && z > z0 && z < z1 && y > y0 - 0.1 && y < y1, `${[x, y, z]} is outside its cell`);
      assert.ok(batch.index.every((i) => i < batch.vertices.length));
      most = Math.max(most, batch.vertices.length);
    }
    t.diagnostic(`${built} bridges, at most ${most} vertices in a cell`);
    // A footbridge is its deck and nothing else.
    assert.equal(built, [...decks.keys()].filter(({ kind }) => kind !== "path").length);
    assert.ok(most <= MOST[compact ? "compact" : "desktop"], `${most} vertices`);
  });

test("a cell is drawn bridge by bridge, with the same result as at once", () => {
  const details = createDeckDetails(map, regionGround),
    cell = details.cells.reduce((a, b) => (b.roads.size > a.roads.size ? b : a)),
    [whole, parts] = [new Batch(), new Batch()];
  const counts = details.draw(whole, cell),
    steps = details.steps(parts, cell);
  let n = 0,
    step;
  for (; !(step = steps.next()).done; n++);
  const drawn = [...cell.roads].filter(({ kind }) => kind !== "path").length;
  assert.ok(drawn > 1 && n >= drawn, `${n} steps for ${drawn} bridges`);
  assert.deepEqual(step.value, counts);
  assert.equal(JSON.stringify(parts.vertices), JSON.stringify(whole.vertices));
});

test("a cell looks the same whichever others were seen before", () => {
  const one = createDeckDetails(map, regionGround),
    other = createDeckDetails(map, regionGround),
    drawn = (details, n) => {
      const batch = new Batch();
      details.draw(batch, details.cells[n]);
      return JSON.stringify(batch.vertices);
    };
  drawn(other, 3);
  drawn(other, 5);
  assert.equal(drawn(one, 4), drawn(other, 4));
});
