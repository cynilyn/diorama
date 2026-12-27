import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { extras, grownHeight, habits, kinds, markedSpecies, PART, SPRAY } from "#engine/foliage-detail.js";
import { foliageMaterial, paintGrove, plantGrove, speciesAt, urbanTree } from "#engine/urban-trees.js";

const at = (attribute, i) => new T.Vector3().fromBufferAttribute(attribute, i);

/** A grove as region.js plants it. */
function grove(list, near = true) {
  const geometry = near ? urbanTree(false) : new T.IcosahedronGeometry(1, 0);
  const mesh = new T.InstancedMesh(geometry, foliageMaterial(), list.length),
    dummy = new T.Object3D();
  list.forEach(([x, z, r, tint], i) => {
    dummy.position.set(x, 0.3, z);
    dummy.rotation.set(0, tint * 40, 0);
    dummy.scale.set(r, r * 1.1, r * 0.9);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  const upright = mesh.instanceMatrix.array.slice();
  plantGrove(mesh, list, near);
  return { mesh, upright };
}
const list = Array.from({ length: 400 }, (_, i) => {
  const tint = (i * 0.6180339) % 1,
    place = [(i % 20) * 0.7 - 7, Math.floor(i / 20) * 0.9 - 9, 0.03, tint];
  return i % 2 ? place : [...place, (i * 0.7548777) % 1];
});

test("each part of the tree has the triangles that it is meant to", () => {
  for (const compact of [false, true]) {
    const { leaf } = urbanTree(compact).attributes,
      count = {};
    for (let i = 0; i < leaf.count; i++) count[leaf.getZ(i)] = (count[leaf.getZ(i)] ?? 0) + 1 / 3;
    const [sprays, branches] = extras(compact);
    assert.equal(Math.round(count[PART.spray]), sprays);
    assert.equal(Math.round(count[PART.branch]), branches);
    assert.equal(Math.round(count[PART.bark]), 7);
  }
});

test("no species outgrows the room cleared for a tree", () => {
  assert.equal(habits.length, kinds.length);
  for (const { x, y } of habits) assert.ok(Math.max(x, y) <= 1);
  const { position, leaf } = urbanTree(false).attributes;
  for (let i = 0; i < position.count; i += 3) {
    if (leaf.getZ(i) !== PART.spray) continue;
    const corners = [0, 1, 2].map((k) => at(position, i + k));
    const center = corners[0].clone().add(corners[1]).add(corners[2]).divideScalar(3);
    const u = corners[0].clone().sub(center),
      v = corners[1].clone().sub(corners[2]);
    assert.ok(Math.abs(u.length() - 2 * SPRAY) < 1e-5);
    u.setLength(SPRAY);
    v.setLength(SPRAY);
    // Leaves keep to the inscribed circle.
    for (let a = 0; a < 2 * Math.PI; a += 0.1) {
      const p = center.clone().addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a));
      assert.ok(Math.hypot(p.x, p.z) <= 1.001, `a spray reaches ${Math.hypot(p.x, p.z)}`);
      for (let code = 0; code < kinds.length; code++)
        assert.ok(grownHeight(code, p.y) <= 2.88, `${kinds[code]} ${grownHeight(code, p.y)}`);
    }
  }
});

test("trunks and crowns stay joined in every habit", () => {
  for (let code = 0; code < kinds.length; code++) {
    assert.ok(Math.abs(grownHeight(code, 0.8) - grownHeight(code, 0.80001)) < 1e-4);
    for (let y = -0.1; y < 2.8; y += 0.1)
      assert.ok(grownHeight(code, y + 0.1) > grownHeight(code, y), kinds[code]);
  }
});

test("every instance carries its species, near and far, and hardly moves", () => {
  for (const near of [true, false]) {
    const { mesh, upright } = grove(list, near),
      matrices = mesh.instanceMatrix.array,
      seen = new Set();
    list.forEach(([x, z, , tint, stand], i) => {
      const kind = speciesAt(...[x, z, tint].map(Math.fround), stand && Math.fround(stand));
      assert.equal(kinds[markedSpecies(matrices, i)], kind);
      seen.add(kind);
    });
    assert.deepEqual([...seen].sort(), kinds.slice(1).sort());
    matrices.forEach((n, i) => assert.ok(Math.abs(n - upright[i]) < 0.03 * 0.03));
    assert.equal(mesh.geometry.attributes.leaf.getZ(0), near ? PART.crown : PART.far);
  }
});

test("color and shadow share one shape and one season", () => {
  const { mesh } = grove(list),
    { material, customDepthMaterial: depth } = mesh;
  assert.ok(depth.isMeshDepthMaterial);
  const compiled = [
    [material, "lambert"],
    [depth, "depth"],
  ].map(([m, name]) => {
    const { vertexShader, fragmentShader } = T.ShaderLib[name],
      shader = { uniforms: {}, vertexShader, fragmentShader };
    m.onBeforeCompile(shader);
    // Every hook was found.
    assert.match(shader.vertexShader, /\ngrowTree\(\);/);
    assert.match(shader.vertexShader, /vec3 transformed=grown;/);
    assert.match(shader.fragmentShader, /leafCover\((leafy|open)\)[^]*discard;/);
    return shader;
  });
  const [cover, shadowCover] = compiled.map(
    ({ fragmentShader }) => fragmentShader.match(/vec3 leafCover\(bool leafy\)\{[^]*?\n\}/)[0],
  );
  assert.equal(cover, shadowCover);
  // Derivatives are undefined once neighboring pixels may have parted.
  assert.ok(cover.lastIndexOf("fwidth(") < cover.search(/\bif\(|\breturn\b/));
  // Bark and distant leaves skip the costly part. Bare twigs, coarser from afar, do not.
  const steps = ["if(!leafy)return", "if(vHabit.y>.5)", "leafwork(", "if(detail<=0.)return", "vec2 work=leafwork("];
  const places = steps.map((code) => cover.indexOf(code));
  assert.ok(places[0] > 0);
  assert.deepEqual(places, [...places].sort((a, b) => a - b));
  assert.match(compiled[0].fragmentShader, /bool leafy=vLeaf\.z>\.5&&vLeaf\.z<3\.5;/);
  // In the shadow, only sprays and bare crowns have gaps.
  assert.match(
    compiled[1].fragmentShader,
    /bool open=vLeaf\.z<2\.5&&\(vLeaf\.z>1\.5\|\|\(vLeaf\.z>\.5&&vHabit\.y>\.5\)\);/,
  );
  assert.match(compiled[0].vertexShader, /objectNormal\/stretch/);
  assert.match(compiled[0].vertexShader, /treeKind==1\./);
  assert.match(compiled[0].fragmentShader, /normal=normalize\(vNormal\);\s+#include <normal_fragment_maps>/);
  const [{ foliageSeason }, other] = compiled.map((s) => s.uniforms);
  assert.equal(foliageSeason, other.foliageSeason);
  for (const [season, value] of Object.entries({
    winter: [1, 0],
    spring: [0, 0],
    summer: [0, 1],
    autumn: [0, 0],
  })) {
    paintGrove(mesh, season);
    assert.deepEqual(foliageSeason.value.toArray(), value, season);
  }
});
