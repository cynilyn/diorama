import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { castOf, castSoftly, followSun, sheet, sunReach, withSheet } from "#engine/soft-shade.js";

test("shadows fall away from the sun, and a low sun does not draw them over the whole street", () => {
  followSun(new T.Vector3(1, 2, -1));
  assert.deepEqual(sunReach.value.toArray(), [-0.5, 0.5]);
  followSun(new T.Vector3(10, 0.5, 0));
  assert.ok(sunReach.value.x < -1 && sunReach.value.x > -2 && Math.abs(sunReach.value.y) < 1e-9);
});

test("the last four corners of a shape are its sheet, which faces up", () => {
  const size = [2, 0.8, 1.5],
    cast = castOf(10, size);
  assert.equal(cast.count, 10);
  for (let i = 0; i < 10; i++) assert.deepEqual([cast.getX(i), cast.getY(i), cast.getZ(i)], i < 6 ? [0, 0, 0] : size.map(Math.fround));
  const [a, b, c] = sheet(size).map((q) => new T.Vector3(...q));
  assert.ok(b.sub(a).cross(c.sub(a)).y > 0);
});

test("a shape is drawn in two goes, and only the second one is its sheet", () => {
  const box = new T.BoxGeometry();
  box.clearGroups();
  const shape = withSheet(box);
  assert.deepEqual(shape.groups, [{ start: 0, count: 30, materialIndex: 0 }, { start: 30, count: 6, materialIndex: 1 }]);
});

test("the shades of neighbours lie over each other, as no sheet writes its depth", () => {
  const body = new T.MeshLambertMaterial({ vertexColors: true }),
    [own, shade] = castSoftly(body);
  assert.equal(own, body);
  assert.ok(!body.transparent && body.depthWrite, "bodies are solid");
  assert.ok(shade.transparent && !shade.depthWrite && shade.vertexColors);
});

test("the material of the sheets keeps what others changed in the first, and finds every place it changes", () => {
  const body = new T.MeshLambertMaterial();
  let asked = 0;
  body.onBeforeCompile = () => asked++;
  const key = body.customProgramCacheKey(),
    [, material] = castSoftly(body);
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert,
    shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  assert.equal(asked, 1);
  assert.notEqual(material.customProgramCacheKey(), key);
  assert.equal(shader.uniforms.sunReach, sunReach);
  assert.match(shader.vertexShader, /attribute vec3 shadeOf[\s\S]*vGround=corner/);
  assert.match(shader.fragmentShader, /float offBody[\s\S]*diffuseColor\.a=1\.-[\s\S]*#include <opaque_fragment>/);
});
