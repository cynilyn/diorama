import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { CELLS, cellOf, cutIntoCells, sortByCell } from "#engine/chunk-cells.js";

const rect = [12, -9.2, 12, 9.2],
  n = CELLS[0] * CELLS[1];

/** Small upright triangles all over the chunk, some of which reach out of it. */
function soup(count) {
  const position = [], index = [];
  for (let i = 0; i < count; i++) {
    const x = rect[0] - 0.1 + ((i * 0.618034) % 1) * (rect[2] + 0.2),
      z = rect[1] - 0.1 + ((i * 0.754878) % 1) * (rect[3] + 0.2);
    position.push(x, 0, z, x + 0.2, 0.3, z, x, 0.1, z + 0.2);
    index.push(i * 3, i * 3 + 2, i * 3 + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Uint8BufferAttribute(position.map(() => 7), 3, true));
  g.setIndex(index);
  const mesh = new T.Mesh(g, new T.MeshLambertMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
const triangles = (g, from = 0, count = Infinity) => {
  const { array } = g.index, out = [];
  for (let i = from; i < Math.min(array.length, from + count); i += 3) out.push(array.slice(i, i + 3).join());
  return out;
};

test("every place belongs to one cell, and what lies outside to the nearest", () => {
  const found = new Set();
  for (let x = 12.1; x < 24; x += 0.5) for (let z = -9.1; z < 0; z += 0.5) found.add(cellOf(x, z, rect));
  assert.deepEqual([...found].sort(), Array.from({ length: n }, (_, i) => i));
  assert.equal(cellOf(11, -20, rect), 0);
  assert.equal(cellOf(99, 99, rect), n - 1);
  const list = Array.from({ length: 100 }, (_, i) => [12 + (i % 10) * 1.2, -9 + Math.floor(i / 10) * 0.9, i]);
  const lists = sortByCell(list, rect);
  assert.equal(lists.length, n);
  assert.deepEqual(lists.flat().map(([, , i]) => i).sort((a, b) => a - b), list.map(([, , i]) => i));
});

test("the cells hold every triangle of the mesh once, share its data and know their reach", () => {
  const mesh = soup(3000),
    before = triangles(mesh.geometry).sort(),
    cells = cutIntoCells(mesh, rect);
  assert.equal(cells.length, n);
  assert.deepEqual(triangles(mesh.geometry).sort(), before, "the whole mesh is unchanged but for its order");
  const seen = [], p = new T.Vector3();
  for (const { geometry: g, material, castShadow, receiveShadow, visible } of cells) {
    assert.ok(material === mesh.material && castShadow && receiveShadow && !visible);
    for (const name of ["position", "color"]) assert.equal(g.attributes[name], mesh.geometry.attributes[name]);
    assert.equal(g.index, mesh.geometry.index);
    const { start, count } = g.drawRange,
      own = triangles(g, start, count);
    seen.push(...own);
    for (const v of own.flatMap((t) => t.split(",")).map(Number)) {
      p.fromBufferAttribute(g.attributes.position, v);
      assert.ok(g.boundingSphere.distanceToPoint(p) < 1e-5 && g.boundingBox.distanceToPoint(p) < 1e-5);
    }
    assert.ok(g.boundingSphere.radius < 4.5, `${g.boundingSphere.radius} is hardly smaller than a chunk`);
  }
  assert.deepEqual(seen.sort(), before);
});

test("a cell without anything makes no draw call", () => {
  const mesh = soup(4000);
  const { array } = mesh.geometry.index, at = mesh.geometry.attributes.position.array, kept = [];
  for (let i = 0; i < array.length; i += 3) if (at[array[i] * 3] < 15) kept.push(...array.slice(i, i + 3));
  mesh.geometry.setIndex(kept);
  assert.equal(cutIntoCells(mesh, rect).length, CELLS[1]);
});

test("a chunk of a small town stays whole, as its cells would only add draw calls", () => {
  const small = [0, 0, 1, 1],
    list = Array.from({ length: 50 }, (_, i) => [(i * 0.618) % 1, (i * 0.755) % 1]);
  assert.deepEqual(sortByCell(list, small), [list]);
  assert.equal(sortByCell(list, small, [6, 5]).length, 1);
  assert.equal(sortByCell(list, [0, 0, 3, 2.9]).length, 2, "two cells of 1.5 one way, one the other");
  assert.equal(cutIntoCells(soup(300), [...rect.slice(0, 2), 1, 1]).length, 1);
  assert.equal(sortByCell(list, rect, [6, 5]).length, 30, "but not those of a large map");
});
