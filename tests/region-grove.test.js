import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { PART } from "#engine/foliage-detail.js";
import { dressMapGroves } from "#engine/region-grove.js";
import { foliageMaterial, paintGrove, plantGrove, urbanTree } from "#engine/urban-trees.js";

/** The far crown as region.js models it. */
function treeModel() {
  const g = new T.IcosahedronGeometry(1, 0).scale(1, 0.85, 1);
  g.deleteAttribute("uv");
  g.setAttribute("color", g.attributes.position.clone());
  return g.translate(0, 0.5, 0);
}
function dressed(compact = false) {
  const material = foliageMaterial(),
    near = urbanTree(compact),
    far = treeModel();
  dressMapGroves(material, near, far, compact);
  return { material, near, far };
}
function compile(material, name) {
  const { vertexShader, fragmentShader } = T.ShaderLib[name],
    shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}
const at = (attribute, i) => new T.Vector3().fromBufferAttribute(attribute, i);

test("the far crown is closed, faces outward and keeps to its bounds and budget", () => {
  for (const [compact, triangles, vertices] of [
    [false, 36, 20],
    [true, 20, 12],
  ]) {
    const { far } = dressed(compact),
      { position, normal, color } = far.attributes,
      index = far.index.array,
      edges = new Set();
    assert.equal(index.length, triangles * 3);
    assert.equal(position.count, vertices);
    for (let i = 0; i < vertices; i++) {
      const p = at(position, i);
      assert.ok(Math.hypot(p.x, p.z) <= 1 && Math.abs(p.y - 0.5) <= 0.8501);
      assert.ok(Math.abs(at(normal, i).length() - 1) < 1e-6);
      const [r, g] = at(color, i).toArray();
      assert.ok(r > 0.4 && g > r && g < 1.05, "leaves, never taken for bark");
    }
    for (let i = 0; i < index.length; i += 3) {
      const ids = [...index.slice(i, i + 3)],
        [a, b, c] = ids.map((k) => at(position, k));
      const middle = a.clone().add(b).add(c).divideScalar(3).setY((a.y + b.y + c.y) / 3 - 0.5);
      const face = b.sub(a).cross(c.sub(a));
      assert.ok(face.dot(middle) > 0, `triangle ${i / 3} is turned inside out`);
      for (const k of ids) assert.ok(face.dot(at(normal, k)) > 0);
      ids.forEach((k, j) => edges.add(`${k} ${ids[(j + 1) % 3]}`));
    }
    assert.equal(edges.size, triangles * 3);
    for (const edge of edges) assert.ok(edges.has(edge.split(" ").reverse().join(" ")));
  }
});

test("the close-up tree keeps its buffers, shape and bark, and gains shaded folds", () => {
  const plain = urbanTree(false).attributes,
    material = foliageMaterial(),
    near = urbanTree(false),
    before = { ...near.attributes };
  dressMapGroves(material, near, treeModel(), false);
  const { color, leaf } = near.attributes;
  assert.deepEqual(Object.keys(near.attributes), Object.keys(before));
  for (const name in before) assert.equal(near.attributes[name], before[name]);
  for (const name of ["position", "normal", "leaf"])
    assert.deepEqual(near.attributes[name].array, plain[name].array);
  let folds = 0;
  for (let i = 0; i < color.count; i++) {
    const now = at(color, i),
      was = at(plain.color, i),
      part = leaf.getZ(i);
    if (part === PART.bark || part === PART.branch) assert.ok(now.equals(was));
    else assert.ok(now.y > now.x && now.x / was.x > 0.69 && now.x / was.x < 1.09);
    if (part === PART.crown && now.x < was.x * 0.9) folds++;
  }
  assert.ok(folds > 6, `${folds} vertices in the folds`);
});

test("every change finds its place, and the shadow has the shape of the crown", () => {
  const { material } = dressed(),
    color = compile(material, "lambert"),
    depth = compile(material.userData.depth, "depth");
  for (const { vertexShader, fragmentShader } of [color, depth]) {
    assert.match(vertexShader, /y-=\.16\*/);
    assert.match(fragmentShader, /work\.x=max\(tuft,/);
  }
  const body = ({ fragmentShader }) =>
    fragmentShader.match(/vec3 leafCover\(bool leafy\)\{[^]*?\n\}/)[0];
  assert.equal(body(color), body(depth));
  const { fragmentShader } = color;
  assert.match(fragmentShader, /<\(leafTuft>1\.\?\.5:\.22\)\*cover\.z/);
  // Leaves gather into tufts before they get too small, and only then break the outline.
  assert.match(fragmentShader, /leafTuft=foot>1\.1&&!spray\?4\.:foot>\.5\?2\.:1\.;/);
  assert.match(fragmentShader, /float ragged=leafTuft>1\.&&/);
  assert.match(fragmentShader, /if\(open&&cover\.x<ragged\)discard;/);
  assert.match(fragmentShader, /\?\.7:/);
  assert.match(fragmentShader, /if\(vHabit\.y<\.5\)diffuseColor\.rgb\*=crownLight;/);
  assert.match(fragmentShader, /!gl_FrontFacing\)diffuseColor\.rgb\*=\.76;/);
  // Derivatives come before neighboring pixels may part.
  const main = fragmentShader.slice(fragmentShader.indexOf("void main() {"));
  assert.ok(main.indexOf("=groveLight()") > 0);
  assert.ok(main.indexOf("=groveLight()") < main.indexOf("discard"));
  assert.equal(fragmentShader.match(/uniform vec2 foliageSeason;/g).length, 1);
  assert.doesNotMatch(fragmentShader + color.vertexShader, /uniform (sampler|float time)/);
});

test("an undressed material, as in the arboretum, is left alone", () => {
  const plain = foliageMaterial(),
    { fragmentShader } = compile(plain, "lambert"),
    { material } = dressed();
  assert.equal(compile(foliageMaterial(), "lambert").fragmentShader, fragmentShader);
  assert.doesNotMatch(fragmentShader, /groveLight/);
  assert.notEqual(material.customProgramCacheKey(), plain.customProgramCacheKey());
  const { depth } = material.userData;
  assert.notEqual(depth.customProgramCacheKey(), plain.userData.depth.customProgramCacheKey());
});

test("planting and the seasons work as before, near and far", () => {
  const { material, near, far } = dressed();
  const { foliageSeason } = compile(material, "lambert").uniforms;
  const list = [
    [1, 2, 0.1, Math.fround(0.3)],
    [4, -3, 0.2, Math.fround(0.8), 0.5],
  ];
  for (const geometry of [near, far]) {
    const colors = ["summer", "winter"].map((season) => {
      const [mesh, plain] = [
        [geometry, material],
        [geometry === near ? urbanTree(false) : treeModel(), foliageMaterial()],
      ].map(([g, m]) => {
        const mesh = new T.InstancedMesh(g, m, list.length),
          matrix = new T.Matrix4();
        list.forEach(([x, z, r], i) =>
          mesh.setMatrixAt(i, matrix.makeScale(r, r, r).setPosition(x, 0, z)),
        );
        plantGrove(mesh, list, geometry === near);
        paintGrove(mesh, season);
        return mesh;
      });
      assert.equal(mesh.customDepthMaterial, material.userData.depth);
      assert.deepEqual(mesh.userData.grove.seeds, plain.userData.grove.seeds);
      assert.deepEqual(mesh.instanceMatrix.array, plain.instanceMatrix.array);
      assert.deepEqual(mesh.instanceColor.array, plain.instanceColor.array);
      assert.equal(foliageSeason.value.x, Number(season === "winter"));
      return mesh.instanceColor.array;
    });
    assert.notDeepEqual(colors[0], colors[1]);
  }
  assert.equal(far.attributes.leaf.getZ(0), PART.far);
  assert.equal(far.attributes.leaf.count, far.attributes.position.count);
});
