import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  crowns,
  foliageMaterial,
  leafColor,
  leaves,
  speciesAt,
  treeLook,
  urbanTree,
} from "#engine/urban-trees.js";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const own = {
      canvas,
      createImageData: pixels,
      // Lawn everywhere, so that every chunk plants trees.
      getImageData(x, y, w, h) {
        const image = pixels(w, h);
        for (let i = 1; i < image.data.length; i += 4) image.data[i] = 255;
        return image;
      },
      createPattern: () => ({ setTransform() {} }),
    };
    const context = new Proxy(own, {
      get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })),
    });
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
globalThis.window = { matchMedia: () => ({ matches: true }), navigator: { userAgent: "" } };
const { default: data } = await import("#town/region.json");
const [X0, X1, Z0, Z1] = data.bounds;

const places = [];
for (let x = X0; x < X1; x += 0.7)
  for (let z = Z0; z < Z1; z += 0.7) places.push([x, z, (places.length * 0.6180339) % 1]);
const color = (...args) => leafColor(new T.Color(), ...args);

test("summer keeps the colors it had", () => {
  for (const [x, z, tint] of places.slice(0, 300)) {
    assert.ok(color("summer", x, z, tint).equals(leaves[Math.floor(tint * leaves.length)]));
    const { leaf, shade } = treeLook(tint, 0.4);
    assert.equal(leaf, crowns[Math.floor(0.4 * crowns.length)]);
    assert.ok(color("summer", x, z, tint, 0.4, true).equals(leaf.clone().multiplyScalar(shade)));
  }
  assert.ok(color("summer", 0, 0, 1).equals(leaves.at(-1)), "a tint rounded up to 1");
});
test("a road keeps one species, and cherry rows are rare", () => {
  const stands = Array.from({ length: 1000 }, (_, i) => (i * 0.7548777) % 1);
  for (const stand of stands.slice(0, 50))
    assert.equal(new Set(places.slice(0, 40).map((p) => speciesAt(...p, stand))).size, 1);
  const cherries = stands.filter((stand) => speciesAt(0, 0, 0.5, stand) === "cherry").length;
  assert.ok(cherries > 40 && cherries < 160, `${cherries} of 1000`);
});

test("autumn has yellow, red and green, winter is muted and nothing is garish", () => {
  const hsl = {};
  const seen = { yellow: 0, red: 0, green: 0 };
  let blossoms = 0;
  for (const season of ["spring", "autumn", "winter"])
    for (const [x, z, tint] of places) {
      const { h, s } = color(season, x, z, tint).getHSL(hsl, T.SRGBColorSpace);
      assert.ok(s < 0.72, `${season} saturation ${s}`);
      if (season === "winter") assert.ok(s < 0.2, `winter saturation ${s}`);
      const cherry = season === "spring" && speciesAt(x, z, tint) === "cherry";
      blossoms += cherry;
      if (cherry) assert.ok(h > 0.9 || h < 0.02, `blossom hue ${h}`);
      else if (season === "spring") assert.ok(h > 0.2 && h < 0.4, `spring hue ${h}`);
      if (season === "autumn") seen[h < 0.07 ? "red" : h < 0.15 ? "yellow" : "green"]++;
    }
  for (const [name, count] of Object.entries(seen)) assert.ok(count > 0.08 * places.length, name);
  assert.ok(blossoms > 0.02 * places.length && blossoms < 0.15 * places.length, `${blossoms} of ${places.length} in blossom`);
});

test("the bark alone ignores the leaf color and stays brown", () => {
  const material = foliageMaterial();
  assert.equal(material.userData.foliage, true, "exempt from the climate's lawn tint");
  const shader = { vertexShader: T.ShaderLib.lambert.vertexShader };
  material.onBeforeCompile(shader);
  const rule = /if\(color\.r>color\.g\)vColor\.rgb=color\.rgb\*vec3\((.+?)\);/;
  const under = shader.vertexShader.match(rule)[1].split(",").map(Number);
  const shape = urbanTree().attributes.color;
  let bark = 0;
  for (let i = 0; i < shape.count; i++) {
    const [r, g, b] = [shape.getX(i), shape.getY(i), shape.getZ(i)];
    if (r <= g) continue;
    bark++;
    const brown = new T.Color(r * under[0], g * under[1], b * under[2]);
    assert.equal(brown.getHexString(), "7d6753");
  }
  assert.equal(bark, 7 * 3, "both limbs and no leaves");
});
