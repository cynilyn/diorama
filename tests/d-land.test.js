import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { dressLand, plantedMask } from "#engine/d-land.js";
import { tones } from "#engine/rail-tracks.js";

const { smoothstep } = T.MathUtils;
const evaluate = new Function("c", "smoothstep", "max", `return ${plantedMask}`);
const planted = (hex) =>
  evaluate(new T.Color(hex), (a, b, x) => smoothstep(x, a, b), Math.max);

function terrain(calls = []) {
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = function (shader, renderer) {
    calls.push([this, renderer]);
    shader.uniforms.clock = { value: 0 };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPlan;")
      .replace("#include <map_fragment>", "#include <map_fragment>\n/* water */");
  };
  return material;
}
function compile(material) {
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader, "renderer");
  return shader;
}

test("only planted land is dressed", () => {
  for (const hex of ["#abc47e", "#97b969", "#9fc174", "#769753", "#c3c78c", "#b3c08c"])
    assert.ok(planted(hex) > 0.6, `${hex} ${planted(hex)}`);
  const open = planted("#cdd2b2");
  assert.ok(open > 0.2 && open < 0.7, `open ground ${open}`);
  // Water, pitch, sand, playground, paths, streets, rails, runway, bridges and plazas.
  for (const hex of [
    "#42a6ae", "#79aa80", "#dfd2a8", "#dfbd8d", "#efe3c5", "#f5ecd6", "#5d6664",
    "#b9bdb4", "#8b918c", ...Object.values(tones), "#cfcbc1", "#e6d8c6", "#808080", "#000000",
  ])
    assert.ok(planted(hex) < 0.02, `${hex} ${planted(hex)}`);
});

test("the earlier hook still runs, and the season comes after the ground", () => {
  const calls = [];
  const material = terrain(calls);
  assert.equal(dressLand(material), material);
  const { uniforms, vertexShader, fragmentShader } = compile(material);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], material);
  assert.equal(calls[0][1], "renderer");
  assert.deepEqual(Object.keys(uniforms), ["clock"]);
  assert.equal(vertexShader, T.ShaderLib.lambert.vertexShader);
  const order = ["float landNoise", "/* water */", "landCover=", "#include <normal_fragment_maps>"]
    .map((s) => fragmentShader.indexOf(s));
  assert.ok(order[0] > 0);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // Derivatives are undefined within a branch.
  assert.ok(fragmentShader.indexOf("fwidth(landAt)") < fragmentShader.indexOf("if(landCover"));
});

test("overview and close-ups share a program, dressed once each", () => {
  const plain = terrain(),
    a = dressLand(terrain()),
    b = dressLand(dressLand(terrain()));
  assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey());
  assert.notEqual(a.customProgramCacheKey(), plain.customProgramCacheKey());
  assert.equal(compile(b).fragmentShader.split("float landHash(").length, 2);
});

test("phones skip the finest layer under a key of their own", () => {
  const full = dressLand(terrain()),
    compact = dressLand(terrain(), true);
  // One occurrence is the definition.
  const layers = (m) => compile(m).fragmentShader.split("landNoise(").length - 2;
  assert.equal(layers(full), 4);
  assert.equal(layers(compact), 3);
  assert.notEqual(full.customProgramCacheKey(), compact.customProgramCacheKey());
});
