// A harbour of the European south: coloured plaster, low roofs, Italian signs and the boats of fishermen.
import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { Color } from "three";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { faultsOf } from "#maker/faults.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example, plain } from "./examples.mjs";

registerTown(example("portolume")); // the last one wins
const { plan } = await import(pathToFileURL(`${example("portolume")}plan.mjs`).href),
  { southern } = await import("#engine/theme.js"),
  { southernRoof } = await import("#engine/southern-roofs.js"),
  { familyFor, familyWalls } = await import("#engine/european-walls.js"),
  words = await import("#engine/european-words.js"),
  { iconOf } = await import("#engine/sign-icons.js"),
  { addTall } = await import("#engine/tall-things.js"),
  { YARD } = await import("#engine/yard-stock.js"),
  { moor, planQuays, quayHeights } = await import("#engine/quays.js"),
  { addTetrapods } = await import("#engine/harbour.js");
const n = (k) => (Math.abs(Math.sin(k * 12.9898)) * 43758.5453) % 1;

test("a plan tells that its town lies in the south, and only a European one can", () => {
  assert.equal(southern, true);
  assert.equal(filesOf(complete(plain({ theme: "european", south: true, zoneAt: () => "cottage" }))).config.south, true);
  assert.ok(!("south" in filesOf(complete(plain({ theme: "european", zoneAt: () => "cottage" }))).config));
  for (const wrong of [{ south: true }, { theme: "european", south: "yes" }]) assert.throws(() => complete(plain(wrong)), /`south` is true for a town of the European south/);
  assert.throws(() => complete(plain({ theme: "european", south: true, zoneAt: () => "chalet" })), /"chalet".*town of the `south` has none/);
});

test("the harbour is without a fault, and its landmarks are those of the south", () => {
  const told = complete(plan);
  assert.deepEqual(faultsOf(told, layOut(told)), []);
  assert.deepEqual(told.landmarks.filter(({ look }) => look).map(({ kind, look }) => [kind, look]), [["townhall", "plaster"], ["church", "campanile"]]);
});

test("houses are of coloured plaster, sheds are not", () => {
  for (const type of [0, 2]) assert.ok(familyWalls[familyFor({ type, n: 0.2 })].length > 8);
  assert.equal(familyFor({ type: 1, n: 0.2 }), 0, "blocks of flats have tones of their own");
  assert.notEqual(familyFor({ type: 3, n: 0.2 }), familyFor({ type: 0, n: 0.2 }));
});

test("roofs are flat faces over their house, low, and cover all of it", () => {
  let terraces = 0;
  for (const [s, t] of [[7, 11], [11, 7], [9, 9.5], [12, 9], [20, 11], [4, 9]])
    for (let from = 0; from < 40; from++)
      for (const compact of [false, true]) {
        const faces = southernRoof({ s0: -s / 2, s1: s / 2, t0: -t / 2, t1: t / 2 }, { wall: new Color("#de8f63"), color: new Color("#c67b50"), n: (k) => n(k + from * 97), compact });
        if (!faces.some(({ finish }) => finish)) terraces++;
        // Whatever one looks at from above is a face that looks up.
        const over = ([x, y], p) => p.reduce((odd, [a, b], i) => {
          const [c, d] = p[(i + 1) % p.length];
          return b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a ? !odd : odd;
        }, false);
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
          const q = [s * ((i + 0.52) / 6 - 0.5), t * ((j + 0.47) / 6 - 0.5)];
          assert.ok(faces.some(({ points, out }) => out[2] > 0 && over(q, points)), `${s} x ${t}: a hole at ${q}`);
        }
        for (const { points, out } of faces) {
          const [u, v] = [1, 2].map((i) => points[i].map((x, k) => x - points[0][k])),
            across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
            long = Math.hypot(...across);
          assert.ok(long > 1e-6 && Math.abs(across.reduce((sum, x, k) => sum + x * out[k], 0)) > 1e-6, `${s} x ${t}`);
          for (const p of points) {
            assert.ok(Math.abs(p.reduce((sum, x, k) => sum + (x - points[0][k]) * across[k], 0)) / long < 1e-6, "flat");
            assert.ok(Math.abs(p[0]) <= s / 2 + 0.65 && Math.abs(p[1]) <= t / 2 + 0.65 && p[2] < 4.5, `${p}`);
          }
        }
      }
  assert.ok(terraces > 10 && terraces < 150, `${terraces} terraces`);
  for (let from = 0; from < 60; from++) assert.ok(southernRoof({ s0: 0, s1: 12, t0: 0, t1: 8 }, { wall: new Color("#8a6a4c"), color: new Color("#c67b50"), barn: true, n: (k) => n(k + from * 97) }).some(({ finish }) => finish), "no terrace on a shed");
  assert.equal(southernRoof({ s0: 0, s1: 40, t0: 0, t1: 30 }, { n }), null);
});

test("every trade has its Italian word, with the goods and the picture of the other", () => {
  assert.ok(words.words.every((word) => Object.values(words.italian).includes(word)), `${words.words}`);
  assert.ok(Object.keys(words.goodsOf).every((word) => words.words.includes(word)));
  assert.equal(iconOf.Pesce, iconOf.Fisch);
  assert.ok(words.barbers.has("Barbiere"));
});

test("works of old have goods that nobody drives, and a chimney of brick with a closed foot", () => {
  assert.ok(!("lorry" in YARD) && !("containers" in YARD) && YARD.barrels);
  const heights = [];
  addTall({ push: (x, y, z, nx, ny, nz, c) => heights.push([y, c, Math.hypot(x, z) * 150 / 2.5]) && heights.length - 1, index: [], add() {} }, { kind: "chimney", x: 0, z: 0, wide: 5, high: 40 }, { ground: () => 0, unit: 150, vertical: 1.65 / 150 });
  const lid = heights.filter(([y]) => Math.abs(y - (40 * 0.14 * 1.65) / 150) < 1e-6).map(([, , r]) => r);
  assert.ok(Math.max(...lid) > 1.5 && Math.min(...lid) < 1.02, `from ${Math.min(...lid)} to ${Math.max(...lid)}`);
  assert.ok(heights.length > 40 && heights.every(([y, c]) => Number.isFinite(y) && c.isColor));
});

test("fishing boats lie at the quay, longer than the rowing boats of a canal", () => {
  const boats = moor([{ p: [[0, 0], [1, 0]] }], [], () => true, 150);
  assert.ok(boats.length > 3 && boats.every(({ long }) => long >= 9));
});

test("the light of lanterns falls on the slab of a quay, though the ground slopes away below it", () => {
  // Land in the north, 3 m high, that falls to the water between z = -8 m and z = 0.
  const unit = 150,
    vertical = 1.65 / unit,
    height = (z) => 3 * Math.max(0, Math.min(1, (-z * unit) / 8)) * vertical,
    [cols, rows, spacing, x0, z0] = [41, 21, 5 / unit, -100 / unit, -50 / unit],
    heights = Float32Array.from({ length: cols * rows }, (_, n) => height(z0 + Math.floor(n / cols) * spacing)),
    before = heights.slice(),
    quays = planQuays([{ p: [[-40 / unit, 0.5 / unit], [40 / unit, 0.5 / unit]], wide: 12 }], (x, z) => z > 0, unit, (o) => o),
    raised = quayHeights(heights, quays, { cols, spacing, x0, z0 }, { ground: (x, z) => height(z), unit, vertical }),
    at = (list, x, z) => list[Math.round((z / unit - z0) / spacing) * cols + Math.round((x / unit - x0) / spacing)] / vertical;
  assert.deepEqual(heights, before, "the ground itself stays");
  for (const x of [-35, 0, 35]) for (const z of [-5, 0]) assert.ok(at(raised, x, z) > 2.9 && at(raised, x, z) < 3.3, `${at(raised, x, z)} m at ${x}, ${z}`);
  for (const [x, z] of [[0, 20], [0, -40], [80, -5], [-80, 0]]) assert.equal(at(raised, x, z), at(heights, x, z), `far from it, ${x}, ${z}`);
});

test("a mole of old lies behind boulders whose faces look outwards", () => {
  const points = [], normals = [], index = [];
  const blocks = Array.from({ length: 30 }, (_, i) => ({ x: i * 0.03, z: 0.01 * i, size: 3.3, turn: n(i) * 7, lie: n(i + 40), up: i % 3 ? 0 : 1.5 }));
  addTetrapods({ index, push: (...o) => (normals.push(o.slice(3, 6)), points.push(o.slice(0, 3)) - 1) }, [{ blocks }], [-1, -1, 3, 3], { ground: () => 0, unit: 150 });
  assert.equal(index.length, blocks.length * 6 * 3 * 3, "18 faces each, where a block of concrete has more");
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3).map((k) => points[k]),
      { x, z } = blocks[Math.floor(i / 54)],
      middle = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3),
      [u, v] = [b, c].map((p) => p.map((m, k) => m - a[k])),
      across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(Math.hypot(...normals[index[i]]) > 0.99);
    assert.ok(across[0] * (middle[0] - x) + across[2] * (middle[2] - z) + across[1] * 0.003 > 0, `face ${i / 3} looks into its boulder`);
    assert.ok(Math.hypot(middle[0] - x, middle[2] - z) * 150 < 3, "near its place");
  }
});

test("no boulder lies through the wall of its mole", () => {
  const points = [],
    wall = [[0, 0], [1, 0]],
    blocks = Array.from({ length: 30 }, (_, i) => ({ x: i / 30, z: (1.5 + (i % 3)) / 150, size: 3.3, turn: n(i) * 7, lie: n(i + 40), up: 0 }));
  addTetrapods({ index: [], push: (...o) => points.push(o.slice(0, 3)) - 1 }, [{ blocks, wall }], [-1, -1, 3, 3], { ground: () => 0, unit: 150 });
  assert.ok(points.length > 20 * 54, "most of them are there");
  assert.ok(Math.min(...points.map(([, , z]) => z)) * 150 > 0.3, "all of them before it");
});
