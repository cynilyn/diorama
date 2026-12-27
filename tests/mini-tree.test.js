import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeTree } from "#engine/miniature.js";
import { leafAtlas, miniTreeMaterial } from "#engine/mini-leaf.js";
import { makeMapTree } from "#engine/mini-tree.js";

const kinds = ["zelkova", "pine", "cherry", "fir"],
  seasons = ["spring", "summer", "autumn"];
const variants = kinds.flatMap((species) =>
  ["hero", "middle"].flatMap((tier) => [false, true].map((compact) => ({ species, tier, compact }))),
);
const name = (o) => `${o.species} ${o.tier}${o.compact ? " compact" : ""}`;
const triangles = (g) => g.index.count / 3;

test("every tier keeps to its triangle budget, and phones get less", (t) => {
  const budget = { hero: [3000, 12000], middle: [1000, 3200] };
  for (const species of kinds)
    for (const tier of ["hero", "middle"]) {
      const [full, compact] = [false, true].map((compact) => triangles(makeMapTree({ species, tier, compact })));
      t.diagnostic(`${species} ${tier}: ${full}, compact ${compact}`);
      const [least, most] = budget[tier];
      assert.ok(full > least && full < most, `${species} ${tier} has ${full}`);
      assert.ok(compact > least && compact < full * 0.8, `${species} ${tier} compact has ${compact}`);
    }
});

test("trees stand on the origin at the agreed size, whatever the season", () => {
  for (const variant of variants) {
    const [g, ...others] = seasons.map((season) => makeMapTree({ ...variant, season })),
      { position } = g.attributes;
    let wide = 0;
    for (let i = 0; i < position.count; i++) wide = Math.max(wide, Math.hypot(position.getX(i), position.getZ(i)));
    assert.ok(wide > (variant.species === "fir" ? 0.6 : 0.85) && wide < 1.25, `${name(variant)} is ${wide} wide`);
    for (const { boundingBox } of [g, ...others]) {
      assert.ok(Math.abs(boundingBox.min.y) < 1e-5);
      assert.ok(Math.abs(boundingBox.max.y - 2.65) < 1e-5);
    }
  }
});

test("a baked tree is complete, and its faces look the way their normals do", () => {
  const [a, b, c, n, m] = Array.from({ length: 5 }, () => new T.Vector3());
  for (const variant of variants)
    for (const season of seasons) {
      const g = makeMapTree({ ...variant, season }),
        { position, normal, color } = g.attributes,
        { index } = g;
      assert.equal(normal.count, position.count);
      assert.equal(color.count, position.count);
      for (const { array } of [position, normal, color]) assert.ok(array.every(Number.isFinite));
      assert.ok(color.array.every((x) => x >= 0 && x < 1.4));
      let agree = 0;
      for (let i = 0; i < index.count; i += 3) {
        const at = [0, 1, 2].map((k) => index.getX(i + k));
        assert.ok(at.every((k) => k < position.count));
        [a, b, c].forEach((p, k) => p.fromBufferAttribute(position, at[k]));
        n.set(0, 0, 0);
        for (const k of at) n.add(m.fromBufferAttribute(normal, k));
        if (b.sub(a).cross(c.sub(a)).dot(n) > 0) agree++;
      }
      assert.ok(agree > triangles(g) * 0.97, `${name(variant)} ${season}: ${agree} of ${triangles(g)}`);
    }
});

test("summer crowns run from dark undersides to sunlit tops", () => {
  for (const variant of variants) {
    const { position, color } = makeMapTree({ ...variant, season: "summer" }).attributes,
      low = [0, 0],
      high = [0, 0];
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i),
        green = color.getY(i);
      if (green <= color.getX(i)) continue; // bark
      const half = y > 2 ? high : y < 1.5 ? low : null;
      if (half) (half[0] += green), half[1]++;
    }
    assert.ok(high[0] / high[1] > (low[0] / low[1]) * 1.08, name(variant));
  }
});

test("a fir is a spire from near the ground to its tip, and green all year", () => {
  for (const variant of variants.filter((o) => o.species === "fir")) {
    const [summer, autumn] = ["summer", "autumn"].map((season) => makeMapTree({ ...variant, season })),
      { position, color } = summer.attributes,
      reach = [0, 0, 0, 0]; // of the leaves in each quarter of its height
    for (let i = 0; i < position.count; i++) {
      if (color.getY(i) <= color.getX(i)) continue; // bark
      const k = Math.min(3, Math.floor((position.getY(i) / 2.65) * 4));
      reach[k] = Math.max(reach[k], Math.hypot(position.getX(i), position.getZ(i)));
    }
    assert.ok(reach[0] > reach[2] && reach[1] > reach[2] && reach[2] > 1.4 * reach[3], `${name(variant)}: ${reach}`);
    assert.deepEqual(color.array, autumn.attributes.color.array);
  }
});

test("tufts break the outline of every middle crown on all sides", () => {
  for (const variant of variants.filter((o) => o.tier === "middle")) {
    const { position } = makeMapTree(variant).attributes,
      reach = Array(12).fill(0);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        z = position.getZ(i),
        side = Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * 12) % 12;
      reach[side] = Math.max(reach[side], Math.hypot(x, z));
    }
    assert.ok(Math.min(...reach) > 0.35, `${name(variant)} has a gap: ${reach}`);
    assert.ok(Math.max(...reach) - Math.min(...reach) > 0.03, `${name(variant)} is a ball`);
  }
});

test("the leaf atlas has a solid tile and three dense, rounded sprigs", () => {
  const map = leafAtlas(),
    { data, width } = map.image,
    half = width / 2;
  assert.equal(leafAtlas(), map, "it is shared");
  assert.ok(width <= 256, "small enough for phones");
  assert.equal(map.colorSpace, T.SRGBColorSpace);
  assert.equal(map.minFilter, T.LinearMipmapLinearFilter);
  const texel = (x, y) => data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4);
  for (const [column, row] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const solid = !column && !row,
      tones = new Set();
    let core = 0,
      inner = 0,
      corners = 0;
    for (let y = 0; y < half; y++)
      for (let x = 0; x < half; x++) {
        const [r, , , a] = texel(column * half + x, row * half + y),
          far = Math.hypot(x - half / 2, y - half / 2) / (half / 2);
        if (solid) assert.ok(r === 255 && a === 255);
        if (a > 89) tones.add(r);
        if (far < 0.6) inner++, (core += a > 89);
        if (far > 1.15) corners += a > 89;
      }
    if (solid) continue;
    assert.ok(core > inner * 0.6, `tile ${column},${row} covers ${core / inner}`);
    assert.equal(corners, 0, "no square corners");
    assert.ok(tones.size > 40, "leaves are shaded");
  }
});

test("only cards are cut out, and their material casts such shadows", () => {
  for (const variant of variants)
    for (const season of seasons) {
      const { uv, position } = makeMapTree({ ...variant, season }).attributes;
      assert.equal(uv.count, position.count);
      const [column, row] = ["pine", "fir"].includes(variant.species) ? [0, 1] : variant.species === "cherry" && season === "spring" ? [1, 1] : [1, 0];
      let cards = 0;
      for (let i = 0; i < uv.count; i++) {
        const x = uv.getX(i),
          y = uv.getY(i);
        if (x < 0.5 && y < 0.5) assert.ok(Math.abs(x - 0.25) < 1e-3 && Math.abs(y - 0.25) < 1e-3);
        else assert.deepEqual([Math.floor(x * 2), Math.floor(y * 2)], [column, row]), cards++;
      }
      assert.ok(cards > 0, name(variant));
    }
  const material = miniTreeMaterial();
  assert.equal(material.map, leafAtlas());
  assert.ok(material.alphaTest > 0 && !material.transparent, "the shadow pass copies map and alphaTest");
  const shader = { fragmentShader: T.ShaderLib.lambert.fragmentShader };
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /gl_FrontFacing \|\| max\(vMapUv\.x, vMapUv\.y\) > 0\.5 \?/);
});

test("the arboretum's own trees do not take the map's budget", () => {
  for (const species of kinds) {
    const [wood, heart, leaves] = makeTree({ species }).children;
    assert.equal(heart.geometry.type, "IcosahedronGeometry");
    assert.equal(heart.material.vertexColors, false);
    assert.ok(leaves.count > 2000, `${species} has ${leaves.count} sprigs`);
    assert.ok(wood.geometry.index.count / 3 > 2000);
  }
});
