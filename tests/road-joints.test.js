import test from "node:test";
import assert from "node:assert/strict";
import { endsAtKerbs, mendCuts, taperJoints } from "#engine/road-joints.js";

const unit = 150;
const road = (p, w = 6, kind = "minor", more = {}) => ({ p, w, kind, ...more });
/** Seven roads that end at x = 5, which makes it the edge of a tile. */
const edge = () => Array.from({ length: 7 }, (_, i) => road([[4, 20 + i], [5, 20 + i]]));
const length = (p) => p.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - p[i][0], z - p[i][1]), 0) * unit;

test("pieces that the edge of a tile cut apart meet again, and nothing else does", () => {
  const cut = [road([[4, 1], [5, 1]]), road([[5, 1.005], [6, 1.1]])];
  assert.equal(mendCuts([...cut, ...edge()], unit), 1);
  assert.deepEqual(cut[0].p[1], cut[1].p[0]);
  assert.ok(Math.abs(cut[0].p[1][1] - 1.0025) < 1e-9 && cut[0].p[1][0] === 5);
  const apart = [
    // Too far away, of another kind, on a bridge, around a corner, and from the same side.
    [road([[4, 1], [5, 1]]), road([[5, 1.02], [6, 1.02]])],
    [road([[4, 1], [5, 1]]), road([[5, 1.005], [6, 1]], 4, "service")],
    [road([[4, 1], [5, 1]]), road([[5, 1.005], [6, 1]], 6, "minor", { bridge: true })],
    [road([[4, 1], [5, 1]]), road([[5, 1.005], [5.2, 2]])],
    [road([[4, 1], [5, 1]]), road([[4, 1.1], [5, 1.005]])],
  ];
  for (const pair of apart) {
    const before = structuredClone(pair);
    assert.equal(mendCuts([...pair, ...edge()], unit), 0);
    assert.deepEqual(pair, before);
  }
  // Elsewhere two ends that close by are none of our business.
  assert.equal(mendCuts([road([[1, 1], [2, 1]]), road([[2, 1.005], [3, 1]])], unit), 0);
  // Nor does it make an edge that many junctions happen to lie on one line.
  const crossings = Array.from({ length: 9 }, (_, i) => [road([[4, 20 + i], [5, 20 + i]]), road([[5, 20 + i], [5.5, 21 + i]])]).flat();
  assert.equal(mendCuts([road([[4, 1], [5, 1]]), road([[5, 1.005], [6, 1]]), ...crossings], unit), 0);
  // An end that meets another road already stays there.
  assert.equal(mendCuts([road([[4, 1], [5, 1]]), road([[5, 1], [5.1, 3]]), road([[5, 1.005], [6, 1.1]]), ...edge()], unit), 0);
});

test("the wider of two streets narrows down to the other, along its own course", () => {
  const wide = road([[1, 0], [2, 0], [2.4, 0.2]], 12, "secondary"),
    narrow = road([[0, 0], [1, 0]], 9, "secondary"),
    before = length(wide.p);
  assert.equal(taperJoints([narrow, wide], unit), 1);
  assert.equal(narrow.widths, undefined);
  assert.equal(wide.w, 12);
  assert.equal(wide.widths.length, wide.p.length);
  assert.ok(Math.abs(length(wide.p) - before) < 1e-6);
  assert.equal(wide.widths[0], 9);
  for (let i = 1; i < wide.widths.length; i++) assert.ok(wide.widths[i] >= wide.widths[i - 1]);
  assert.equal(wide.widths.at(-1), 12);
  assert.ok(wide.widths.every((w, i) => !i || w - wide.widths[i - 1] < 0.7), "in small steps");
});

test("every width is a number between both, however many bends a street has", () => {
  for (let n = 1; n < 60; n++)
    for (const turned of [false, true]) {
      const p = Array.from({ length: n + 2 }, (_, i) => [1 + i * 0.0137 * n ** 0.3, 0.004 * Math.sin(i * 1.7)]),
        wide = road(turned ? [...p].reverse() : p, 9);
      assert.equal(taperJoints([road([[0, 0], p[0]], 6), wide], unit), 1);
      assert.ok(wide.widths.every((w) => w >= 6 - 1e-9 && w <= 9 + 1e-9), `${wide.widths}`);
      assert.ok(Math.abs(wide.widths.at(turned ? -1 : 0) - 6) < 1e-6);
      assert.equal(wide.widths.length, wide.p.length);
    }
});

test("a short street may narrow at both ends", () => {
  const middle = road([[1, 0], [1.1, 0]], 10);
  assert.equal(taperJoints([road([[0, 0], [1, 0]], 6), middle, road([[1.1, 0], [2, 0]], 7)], unit), 1);
  assert.ok(middle.widths[0] === 6 && Math.abs(middle.widths.at(-1) - 7) < 1e-6 && Math.max(...middle.widths) > 9.5);
  assert.ok(Math.abs(length(middle.p) - 15) < 1e-6);
});

test("bridges, corners, forks and side streets keep their width", () => {
  const same = (...roads) => {
    const before = structuredClone(roads);
    assert.equal(taperJoints(roads, unit), 0);
    assert.deepEqual(roads, before);
  };
  same(road([[0, 0], [1, 0]], 6), road([[1, 0], [2, 0]], 9, "minor", { bridge: true }));
  same(road([[0, 0], [1, 0]], 6), road([[1, 0], [1, 1]], 9));
  same(road([[0, 0], [1, 0]], 6), road([[1, 0], [2, 0.2]], 9), road([[1, 0], [2, -0.2]], 9));
  same(road([[0, 0], [1, 0]], 6), road([[1, 0], [2, 0]], 6.2));
  // Nor does a street narrow at the crossing with one that runs through.
  same(road([[0, 0], [1, 0]], 4), road([[1, 0], [2, 0]], 9), road([[1, -1], [1, 0], [1, 1]], 12, "secondary"));
  // Nor does one that divides into its two directions, though one of them goes on straighter.
  const [both, there, back] = [{ oneway: 0 }, { oneway: 1 }, { oneway: -1 }].map((flow) => ({ flow }));
  same(road([[0, 0], [1, 0]], 14, "primary", both), road([[1, 0], [2, 0]], 7, "primary", there), road([[1, 0], [1.1, 0.2]], 7, "primary", back));
  assert.equal(taperJoints([road([[0, 0], [1, 0]], 14, "primary", both), road([[1, 0], [2, 0]], 7, "primary", there)], unit), 1);
  // A side street does not keep the main one from going on.
  const main = road([[1, 0], [2, 0]], 9);
  assert.equal(taperJoints([road([[0, 0], [1, 0]], 6), main, road([[1, 0], [1, 1]], 4, "service")], unit), 1);
  assert.ok(main.widths);
});

test("dark asphalt ends at the kerb of the lesser street that it meets, and runs on through others", () => {
  const boxed = (p, w, kind, more) => ({ ...road(p, w, kind, more), box: [Math.min(...p.map(([x]) => x)), Math.max(...p.map(([x]) => x)), Math.min(...p.map(([, z]) => z)), Math.max(...p.map(([, z]) => z))] });
  const lane = boxed([[0, 0], [1, 0], [2, 0]], 6, "minor"),
    wide = boxed([[1, 1], [1, 0]], 9, "tertiary");
  const cut = endsAtKerbs([lane, wide], unit);
  assert.deepEqual([...cut.keys()], [wide], "the lesser street runs on");
  const { p, ends, walks } = cut.get(wide);
  assert.deepEqual(walks, { p, ends });
  assert.deepEqual(ends, [[1, 1]], "its other end stays round");
  assert.ok(Math.abs(p.at(-1)[1] * unit - 2.6) < 1e-6, `${p.at(-1)[1] * unit} m from the middle of the lane`);
  assert.deepEqual(wide.p, [[1, 1], [1, 0]], "the road itself is as long as before");
  // Two pieces of the lane that meet there are one street as well.
  const pieces = [boxed([[0, 0], [1, 0]], 6, "minor"), boxed([[1, 0], [2, 0]], 6, "minor")];
  assert.equal(endsAtKerbs([...pieces, wide], unit).size, 1);
  // Not where the lane ends, where the wide street goes on, or on a street of its own class.
  const bend = endsAtKerbs([pieces[0], wide], unit).get(wide);
  assert.deepEqual([bend.p, bend.ends.length], [wide.p, 2]);
  // But the pavement stops even there, and does not go around the corner like the end of a blind street.
  assert.deepEqual(bend.walks.ends, [[1, 1]]);
  assert.ok(Math.abs(bend.walks.p.at(-1)[1] * unit - 2.6) < 1e-6);
  assert.equal(endsAtKerbs([lane, wide, boxed([[1, 0], [1, -1]], 9, "tertiary")], unit).size, 0);
  assert.equal(endsAtKerbs([boxed(lane.p, 9, "tertiary"), wide], unit).size, 0);
  assert.equal(endsAtKerbs([lane, boxed([[1, 1], [1, 0.4]], 9, "tertiary")], unit).size, 0);
});
