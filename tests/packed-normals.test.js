// Checks the normals that Prisms of region.js packs into signed bytes.
import { PETAL } from "#engine/petals.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { createFacades } from "#engine/region-facades.js";

// region.js keeps the class to itself, so it is taken from the source.
const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
const [code] = source.match(/^class Prisms \{[\s\S]*?^\}/m);
const unit = 150;
const facades = createFacades({ ground: () => 0, unit, vertical: 1.65 / unit });
const Prisms = new Function("T", "facades", "unit", "blank", "PETAL", `${code}\nreturn Prisms;`)(
  T,
  facades,
  unit,
  [0, 0, 0, 0],
  PETAL,
);
const grey = new T.Color("#888888");
const material = new T.MeshLambertMaterial();

/** The packed normals of a mesh with one vertex for each of `list`. */
function pack(list) {
  const batch = new Prisms();
  for (const n of list) batch.push(0, 0, 0, ...n, grey, 0, 0, -1);
  batch.index.push(0, 0, 0);
  return batch.mesh(material).geometry.attributes.normal;
}
const read = (normals, i) => new T.Vector3().fromBufferAttribute(normals, i);

test("normals take three normalized bytes per vertex", () => {
  const normals = pack([[0, 1, 0], [1, 0, 0]]);
  assert.ok(normals.array instanceof Int8Array);
  assert.equal(normals.normalized, true);
  assert.equal(normals.itemSize, 3);
  assert.equal(normals.count, 2);
  assert.equal(normals.array.byteLength, 6);
});

test("axes stay exact and other directions keep length and angle", () => {
  const axes = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const exact = pack(axes);
  axes.forEach((n, i) => assert.ok(read(exact, i).distanceTo(new T.Vector3(...n)) < 1e-9));

  const sphere = [];
  for (let i = 0; i < 2000; i++) {
    const y = 1 - (2 * i + 1) / 2000,
      r = Math.sqrt(1 - y * y),
      turn = i * 2.399963;
    sphere.push([r * Math.cos(turn), y, r * Math.sin(turn)]);
  }
  const normals = pack(sphere);
  sphere.forEach((n, i) => {
    const got = read(normals, i);
    assert.ok(Math.abs(got.length() - 1) < 0.008, `length ${got.length()}`);
    assert.ok(got.angleTo(new T.Vector3(...n)) < 0.008, `angle of ${n}`);
  });
});

test("lengths other than one neither wrap nor lose the direction", () => {
  const normals = pack([[3, 4, 0], [0, 1.02, 0], [0, -0.01, 0], [0, 0, 0]]);
  assert.ok(read(normals, 0).distanceTo(new T.Vector3(0.6, 0.8, 0)) < 0.008);
  assert.deepEqual(read(normals, 1).toArray(), [0, 1, 0]);
  assert.equal(read(normals, 2).y, -1);
  assert.equal(read(normals, 3).length(), 0);
});

test("walls and roofs of a turned block face as before", () => {
  const batch = new Prisms();
  batch.add([[0, 0], [2, 1], [1, 3], [-1, 2]], 0, 1, 90, grey, grey, -1);
  const { normal, position } = batch.mesh(material).geometry.attributes;
  assert.equal(normal.count, position.count);
  for (let i = 0; i < normal.count; i++) {
    const wanted = new T.Vector3().fromArray(batch.normal, i * 3);
    assert.ok(read(normal, i).angleTo(wanted) < 0.008);
  }
});

test("an empty batch still draws nothing", () => {
  assert.equal(new Prisms().mesh(material), null);
});
