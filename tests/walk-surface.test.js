import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createWalkPaving } from "#engine/walk-paving.js";
import { METRES } from "#engine/walk-path.js";

function compile() {
  const group = new T.Group();
  const paving = createWalkPaving({
    map: { roads: [{ kind: "secondary", w: 12, p: [[-600 / METRES, 0], [600 / METRES, 0]] }] },
    ground: () => 0,
    group,
    crossings: [],
  });
  paving.follow({ x: 0, z: 0 });
  const root = group.getObjectByName("walk-paving");
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  root.children[0].material.onBeforeCompile(shader);
  const start = shader.fragmentShader.indexOf("vec4 field=texture2D(streetField"),
    end = shader.fragmentShader.indexOf("diffuseColor.a*=shown;");
  assert.ok(start > 0 && end > start);
  return { root, shader, body: shader.fragmentShader.slice(start, end) };
}
const count = (text, pattern) => text.match(pattern)?.length ?? 0;

test("the detail of the surfaces stays within its budget for phones", () => {
  const { root, body } = compile();
  // Before there was any detail beyond grain and pavers it took ten hashes a pixel.
  const hashes = count(body, /streetHash\(/g) + 4 * count(body, /streetNoise\(/g);
  assert.ok(hashes <= 10, `${hashes} hashes`);
  assert.ok(count(body, /texture2D\(/g) <= 3);
  assert.equal(count(body, /\b(for|while)\s*\(/g), 0);
  assert.equal(root.children.length, 2, "no further draw calls");
});

test("every tone of the shader has a uniform, and no texture was added", () => {
  const { shader } = compile();
  const declared = [...shader.fragmentShader.matchAll(/uniform (?:vec3|vec2|sampler2D) ([^;]*(?:Tone|street)[^;]*);/g)]
    .flatMap(([, names]) => names.split(","));
  assert.ok(declared.includes("asphaltTone") && declared.includes("streetField"));
  for (const name of declared) assert.ok(shader.uniforms[name], name);
  const textures = Object.values(shader.uniforms).filter(({ value }) => value.isTexture);
  assert.equal(textures.length, 1);
});
