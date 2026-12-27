import test from "node:test";
import assert from "node:assert/strict";
import { cutTerrain, overlap, terrainPiece } from "#engine/terrain-cuts.js";

/** A square of `n` by `n` cells of 1 unit on a slope, with uv and a normal that tell the place. */
function sheet(n) {
  const mesh = { position: [], normal: [], uv: [], index: [] };
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      mesh.position.push(i, i * 0.1 + j * 0.2, j);
      mesh.normal.push(0, 1, 0);
      mesh.uv.push(i / n, j / n);
      if (i < n && j < n) {
        const a = j * (n + 1) + i,
          b = a + n + 1;
        mesh.index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  return mesh;
}
const trianglesOf = ({ position }, index) =>
  Array.from({ length: index.length / 3 }, (_, i) =>
    index.slice(3 * i, 3 * i + 3).map((k) => position.slice(3 * k, 3 * k + 3)));
const areaOf = (triangles) =>
  triangles.reduce((sum, [a, b, c]) => sum + ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) / 2, 0);

test("an opening across the border of two pieces of land is open in both", () => {
  const cols = 9,
    ground = (x, z) => x * 0.1 + z * 0.2,
    grid = { heights: Array.from({ length: cols * cols }, (_, i) => ground(i % cols, Math.floor(i / cols))), cols, spacing: 1, ground, bounds: [0, 8, 0, 8] },
    hole = [[2.5, 3.2], [5.5, 3.2], [5.5, 4.7], [2.5, 4.7]],
    inside = ([x, z]) => x > 2.5 && x < 5.5 && z > 3.2 && z < 4.7;
  let area = 0;
  for (const x of [0, 4]) for (const z of [0, 4]) {
    const piece = terrainPiece(grid, [x, z, 4, 4], [hole]),
      triangles = trianglesOf(piece, piece.index);
    area += areaOf(triangles);
    for (const t of triangles) assert.ok(!inside([0, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3)));
    for (let i = 0; i < piece.position.length; i += 3)
      assert.ok(Math.abs(piece.position[i + 1] - ground(piece.position[i], piece.position[i + 2])) < 1e-9);
  }
  assert.ok(Math.abs(area - (64 - 4.5)) < 1e-6, `${area}`);
});

test("the opening is missing from the land, and nothing else", () => {
  const turned = [[1.2, 1.1], [2.9, 1.6], [2.5, 2.8], [0.8, 2.3]];
  for (const hole of [turned, [...turned].reverse()]) {
    const mesh = sheet(4),
      whole = areaOf(trianglesOf(mesh, mesh.index)),
      index = cutTerrain(mesh, [hole]),
      left = trianglesOf(mesh, index);
    const size = Math.abs(hole.reduce((sum, [x, z], i) => sum + x * hole[(i + 1) % 4][1] - hole[(i + 1) % 4][0] * z, 0)) / 2;
    assert.ok(Math.abs(whole - areaOf(left) - size) < 1e-9, `${whole - areaOf(left)} of ${size}`);
    // Seen from above, all triangles still face up, and none reaches into the opening.
    for (const t of left) {
      assert.ok(areaOf([t]) > 0);
      const [x, , z] = [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);
      assert.ok(!hole.every(([ax, az], i) => {
        const [bx, bz] = hole[(i + 1) % 4],
          side = (bx - ax) * (z - az) - (bz - az) * (x - ax);
        return hole === turned ? side > 1e-9 : side < -1e-9;
      }), `${x} ${z}`);
    }
    // New corners lie on the slope and know their place in the picture of the land.
    for (let i = 0; i < mesh.position.length / 3; i++) {
      const [x, y, z] = mesh.position.slice(3 * i, 3 * i + 3);
      assert.ok(Math.abs(y - x * 0.1 - z * 0.2) < 1e-9);
      assert.ok(Math.hypot(mesh.uv[2 * i] - x / 4, mesh.uv[2 * i + 1] - z / 4) < 1e-9);
    }
    assert.equal(mesh.normal.length, mesh.position.length);
  }
});

test("two openings in one triangle, one beside the land and none at all", () => {
  const mesh = sheet(2),
    small = (x, z) => [[x, z], [x + 0.1, z], [x + 0.1, z + 0.1], [x, z + 0.1]];
  assert.equal(cutTerrain(mesh, []), mesh.index);
  assert.deepEqual(cutTerrain(sheet(2), [small(5, 5)]), mesh.index);
  const index = cutTerrain(mesh, [small(0.2, 0.2), small(0.2, 0.4)]);
  assert.ok(Math.abs(areaOf(trianglesOf(mesh, index)) - 3.98) < 1e-9);
  assert.ok(overlap(small(0, 0), small(0.05, 0.05)) && !overlap(small(0, 0), small(0.1, 0)));
});
