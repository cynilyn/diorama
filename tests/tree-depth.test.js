import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeTree } from "#engine/miniature.js";
import { makeMapTree } from "#engine/mini-tree.js";
import { dressMapGroves } from "#engine/region-grove.js";
import { foliageMaterial, urbanTree } from "#engine/urban-trees.js";

const kinds = ["zelkova", "pine", "cherry"];
// What a compact middle tree is planned with, before hidden parts are left out.
const broad = { sprigs: 130, spread: 2.8, blades: 3, cushion: 4, sides: [5, 3], steps: [5, 2] },
  plans = { pine: { ...broad, sprigs: 100, cushion: 3 } };
const count = (g) => (g.index ?? g.attributes.position).count / 3;

test("phones save at least 4% on every middle tree and keep all of its sprigs", (t) => {
  for (const species of kinds) {
    const detail = plans[species] ?? broad,
      [wood, heart, leaves] = makeTree({ species, compact: true, detail }).children,
      before = count(wood.geometry) + heart.count * count(heart.geometry) + leaves.count * 6,
      g = makeMapTree({ species, compact: true }),
      { uv } = g.attributes,
      sprigs = new Set();
    for (let i = 0; i < g.index.count; i++) {
      const k = g.index.getX(i);
      // The cards come last, 12 vertices to a sprig.
      if (Math.max(uv.getX(k), uv.getY(k)) > 0.5) sprigs.add(Math.floor((uv.count - 1 - k) / 12));
    }
    t.diagnostic(`${species}: ${before} to ${count(g)}`);
    assert.ok(count(g) <= before * 0.96, `${species}: ${count(g)} of ${before}`);
    assert.equal(sprigs.size, leaves.count);
  }
});

test("summer crowns are sage on top, without glaring yellow", () => {
  for (const species of kinds)
    for (const tier of ["hero", "middle"]) {
      const { position, color } = makeMapTree({ species, tier }).attributes,
        sum = [0, 0, 0];
      for (let i = 0; i < position.count; i++) {
        const c = [color.getX(i), color.getY(i), color.getZ(i)];
        if (position.getY(i) > 2 && c[1] > c[0]) c.forEach((x, k) => (sum[k] += x)); // no bark
      }
      const [r, g, b] = sum;
      assert.ok(g > r, `${species} ${tier} stays green`);
      assert.ok(b / (r + g + b) > 0.08, `${species} ${tier}: ${b / (r + g + b)} blue`);
    }
});

test("broad crowns reach out unevenly", () => {
  for (const species of ["zelkova", "cherry"]) {
    const { position } = makeMapTree({ species }).attributes,
      reach = Array(8).fill(0);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getZ(i),
        side = Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * 8) % 8;
      reach[side] = Math.max(reach[side], Math.hypot(x, z));
    }
    assert.ok(Math.max(...reach) - Math.min(...reach) > 0.04, `${species}: ${reach}`);
  }
});

test("close-up crowns taper alike in color and shadow", () => {
  const material = foliageMaterial();
  dressMapGroves(material, urbanTree(true), new T.IcosahedronGeometry(1, 0), true);
  for (const [m, name] of [[material, "lambert"], [material.userData.depth, "depth"]]) {
    const { vertexShader, fragmentShader } = T.ShaderLib[name],
      shader = { uniforms: {}, vertexShader, fragmentShader };
    m.onBeforeCompile(shader);
    assert.match(shader.vertexShader, /if\(!far\)width\*=1\.-\.12\*smoothstep/);
  }
});
