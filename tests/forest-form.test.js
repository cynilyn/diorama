import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { leafAtlas, miniTreeMaterial } from "#engine/mini-leaf.js";
import { limits } from "#engine/mini-groves.js";
import { makeMapTree } from "#engine/mini-tree.js";
import { dressMapGroves } from "#engine/region-grove.js";
import { foliageMaterial, urbanTree } from "#engine/urban-trees.js";

const kinds = ["zelkova", "pine", "cherry", "fir"],
  tiers = [
    { tier: "hero" },
    { tier: "middle" },
    { tier: "hero", compact: true },
    { tier: "middle", compact: true },
  ];

/** Radius of the leaves in each of `n` directions, about the 90th percentile. */
function outline(g, n = 12) {
  const { position, color } = g.attributes,
    sides = Array.from({ length: n }, () => []);
  for (let i = 0; i < position.count; i++) {
    if (color.getY(i) <= color.getX(i)) continue; // bark
    const x = position.getX(i),
      z = position.getZ(i);
    sides[Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * n) % n].push(Math.hypot(x, z));
  }
  return sides.map((list) => list.sort((a, b) => a - b)[Math.floor(list.length * 0.9)]);
}

test("broad crowns have boughs and bays, in the same places in every tier", () => {
  for (const species of ["zelkova", "cherry"]) {
    const [hero, ...others] = tiers.map((o) => outline(makeMapTree({ species, ...o }))),
      mean = (list) => list.reduce((a, b) => a + b) / list.length;
    assert.ok(Math.max(...hero) - Math.min(...hero) > 0.12, `${species}: ${hero}`);
    for (const other of others) {
      const [a, b] = [mean(hero), mean(other)],
        along = hero.reduce((sum, r, i) => sum + (r - a) * (other[i] - b), 0);
      assert.ok(along > 0, `${species} changes its outline between tiers`);
    }
  }
});

test("boughs stay within the room of the tree, and models are deterministic", () => {
  for (const species of kinds)
    for (const o of tiers) {
      const [a, b] = [makeMapTree({ species, ...o }), makeMapTree({ species, ...o })],
        { position } = a.attributes;
      for (let i = 0; i < position.count; i++)
        assert.ok(Math.hypot(position.getX(i), position.getZ(i)) < 1.1001);
      for (const name in a.attributes) assert.deepEqual(a.attributes[name].array, b.attributes[name].array);
      assert.deepEqual(a.index.array, b.index.array);
    }
});

test("phones keep their caps and their triangles", () => {
  assert.deepEqual(limits(true), { hero: 2, middle: 48 });
  for (const species of kinds) {
    const count = makeMapTree({ species, compact: true }).index.count / 3;
    assert.ok(count < 2100, `${species} has ${count}`);
  }
});

test("a sprig of leaves is lacy: dense at heart, open between its twigs", () => {
  const { data, width } = leafAtlas().image,
    half = width / 2,
    share = [0, 0],
    all = [0, 0];
  for (let y = 0; y < half; y++)
    for (let x = 0; x < half; x++) {
      const far = Math.hypot(x - half / 2, y - half / 2) / (half / 2),
        ring = far < 0.5 ? 0 : far > 0.7 && far < 0.95 ? 1 : -1;
      if (ring < 0) continue;
      all[ring]++;
      share[ring] += data[(y * width + half + x) * 4 + 3] > 89;
    }
  const [heart, fringe] = share.map((n, i) => n / all[i]);
  assert.ok(heart > 0.65, `heart ${heart}`);
  assert.ok(fringe > 0.05 && fringe < 0.6, `fringe ${fringe}`);
});

test("leaves of both tiers let light through, wood does not", () => {
  const { uv, color } = makeMapTree({ tier: "hero" }).attributes;
  let leaves = 0;
  for (let i = 0; i < uv.count; i++)
    if (uv.getX(i) > 0.2503) {
      leaves++;
      assert.ok(color.getY(i) > color.getX(i));
    }
  assert.ok(leaves > uv.count / 2);
  const shader = { fragmentShader: T.ShaderLib.lambert.fragmentShader };
  miniTreeMaterial().onBeforeCompile(shader);
  const at = (text) => shader.fragmentShader.indexOf(text);
  assert.ok(at("float behind=") > at("gl_FrontFacing ||"), "after the normal is known");
  assert.ok(at("float behind=") < at("#include <lights_fragment_begin>"));
});

test("woods share the light of their stand, and far crowns do not speckle", () => {
  const material = foliageMaterial();
  dressMapGroves(material, urbanTree(true), new T.IcosahedronGeometry(1, 0), true);
  const compile = (m, name) => {
    const { vertexShader, fragmentShader } = T.ShaderLib[name],
      shader = { uniforms: {}, vertexShader, fragmentShader };
    m.onBeforeCompile(shader);
    return shader;
  };
  const color = compile(material, "lambert"),
    depth = compile(material.userData.depth, "depth");
  // The number is changed before it is handed on, alike for color and shadow.
  for (const { vertexShader } of [color, depth]) {
    const stand = vertexShader.indexOf("tree+=.4*sin(place.x");
    assert.ok(stand > 0 && stand < vertexShader.indexOf("vLeaf=vec4(leaf,tree)"));
  }
  assert.match(color.vertexShader, /mix\(instanceColor\.rgb,vec3\([\d.,]+\),\.3\*foliageSeason\.y\)/);
  assert.doesNotMatch(depth.vertexShader, /instanceColor\.rgb/);
  assert.match(color.fragmentShader, /float storey=/);
});
