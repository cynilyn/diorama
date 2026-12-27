import test from "node:test";
import assert from "node:assert/strict";
import { createFacades, facadeShader } from "#engine/region-facades.js";
import { plausibleFloors, withFloors } from "#engine/wall-floors.js";

test("only storeys that suit the height count", () => {
  assert.equal(plausibleFloors({ floors: 25, h: 73, type: 1 }), 25);
  assert.equal(plausibleFloors({ floors: 1, h: 9, type: 0 }), 1);
  assert.equal(plausibleFloors({ floors: 1, h: 14, type: 3 }), 1);
  for (const b of [
    { h: 30, type: 0 },
    { floors: 0, h: 30, type: 0 },
    { floors: 2.5, h: 8, type: 0 },
    { floors: 30, h: 30, type: 1 },
    { floors: 2, h: 60, type: 2 },
    { floors: 1, h: 9, type: 1 },
  ])
    assert.equal(plausibleFloors(b), 0, JSON.stringify(b));
});

test("codes survive 32-bit floats, and stay as they were without storeys", () => {
  const step = (seed) => Math.floor(seed * 511 + 0.5);
  for (const type of [0, 1, 2, 3, 4])
    for (const seed of [0.05, 0.3337, 0.5, 0.95]) {
      assert.equal(withFloors(type + seed, 0), type + seed);
      for (const floors of [1, 25, 200]) {
        const code = Math.fround(withFloors(type + seed, floors)),
          rows = Math.floor(code / 8),
          kind = code - 8 * rows;
        assert.equal(rows, floors);
        assert.equal(Math.floor(kind), type);
        assert.equal(step(kind % 1), step(seed));
      }
    }
});

test("the shader decodes storeys and gives shops one street level", () => {
  const shader = facadeShader.replace(/\/\/.*/g, "").replace(/\s+/g, "");
  assert.ok(shader.includes("storeys=floor(vFacade.z*.125),tag=vFacade.z-8.*storeys;"));
  assert.ok(shader.includes("if(storeys>.5)count.y=max(1.,storeys-shop);"));
  assert.ok(shader.includes("boollone=shop>.5&&storeys>.5&&storeys<1.5;"));
  assert.ok(shader.includes("if(lone||gable||"));
});

test("balconies and stair shafts carry the storeys of their building", () => {
  const relief = (floors) => {
    const codes = [];
    const batch = {
      position: [],
      index: [],
      push() {
        return this.position.push(0, 0, 0) / 3 - 1;
      },
      add(p, foot, top, metres, wall, roof, kind) {
        if (kind >= 0) codes.push({ kind, foot, top });
      },
    };
    const facades = createFacades({ ground: () => 0, unit: 100, vertical: 0.01 });
    const p = [[0, 0], [0.5, 0], [0.5, 0.12], [0, 0.12]];
    const building = { p, box: [0, 0.5, 0, 0.12], h: 60, type: 1, floors };
    const map = { areas: [], buildings: [building] };
    facades.classify(map);
    facades.addRelief(batch, map.buildings, false, () => false);
    return codes;
  };
  const plain = relief(),
    known = relief(18);
  for (const type of [1, 4]) {
    const parts = known.filter(({ kind }) => Math.floor(kind % 8) === type);
    assert.ok(parts.length > 0);
    assert.ok(parts.every(({ kind }) => Math.floor(kind / 8) === 18));
  }
  assert.equal(known.length, plain.length);
  assert.ok(plain.every(({ kind }) => kind < 8));
  assert.deepEqual(relief(90), plain, "an unphysical count changes nothing");
  // Balconies end one storey below the roof, where the shader draws a slab. The storeys
  // share the height above the ground, without the part of the wall that is buried.
  const { top } = known.find(({ kind }) => Math.floor(kind % 8) === 1);
  assert.ok(Math.abs(top - (0.6 - 0.6 / 18)) < 1e-9);
});
