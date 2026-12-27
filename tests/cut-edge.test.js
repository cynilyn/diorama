import test from "node:test";
import assert from "node:assert/strict";
import { createCutEdge } from "#engine/cut-edge.js";

const { chunkSize, partsOf } = await import("#engine/chunk-size.js");

const core = { X0: -2, X1: 2, Z0: -2, Z1: 2, ground: (x, z) => 0.1 + 0.02 * x - 0.01 * z };
const wet = (x, z) => z > 1;

test("the sides close the piece from the ground down to a flat foot, and face outwards", () => {
  const [sides, shade] = createCutEdge({ core, wet }).children,
    { position, normal } = sides.geometry.attributes;
  let foot = Infinity;
  for (let i = 0; i < position.count; i++) foot = Math.min(foot, position.getY(i));
  let atGround = 0;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) > 2 - 1e-6, "on the edge");
    assert.ok(y <= core.ground(x, z) + 1e-6, "above the ground");
    if (Math.abs(y - core.ground(x, z)) < 1e-6) atGround++;
    assert.ok(normal.getX(i) * x + normal.getZ(i) * z > 1.9, "faces outwards");
  }
  assert.ok(atGround > 700 && foot < -0.15);
  assert.ok(shade.position.y < foot, "the shade lies below it");
  assert.deepEqual(Object.keys(shade.material.uniforms).sort(), ["extent", "spread"]);
  for (const name of Object.keys(shade.material.uniforms)) assert.match(shade.material.fragmentShader, new RegExp(`uniform \\w+ ${name}`));
});

test("water shows at the edge only where the sea reaches it", () => {
  const blues = (sea) => {
    const { position, color } = createCutEdge({ core, wet: sea }).children[0].geometry.attributes,
      places = [];
    for (let i = 0; i < position.count; i++) if (color.getZ(i) > color.getX(i) * 1.8) places.push(position.getZ(i));
    return places;
  };
  assert.equal(blues(() => false).length, 0);
  const found = blues(wet);
  assert.ok(found.length > 200 && Math.min(...found) > 0.95, `${Math.min(...found)}`);
});

test("a map has the chunks that it tells", () => {
  assert.deepEqual(partsOf({ chunks: [4, 4] }), [4, 4]);
  assert.deepEqual(chunkSize({ bounds: [-2, 2, -2, 2], chunks: [4, 4] }), [1, 1]);
});
