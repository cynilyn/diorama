// Materials, wall relief and roof utilities that tell neighbouring buildings apart.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { FAMILY, familyDetail, familyFor, familyGrid, familyWalls } from "#engine/building-types.js";
import { facadeShader } from "#engine/region-facades.js";
import { planRoof } from "#engine/roof-detail.js";

const strip = (code) => code.replace(/\/\/.*/g, "").replace(/\s+/g, "");
const detail = strip(familyDetail),
  grid = strip(familyGrid);
// The limit by which the shader tells brick from stone, in linear colour.
const limit = Number(detail.match(/diffuseColor\.b<diffuseColor\.r\*([\d.]+);/)[1]);
const isBrick = (hex) => {
  const { r, b } = new T.Color(hex);
  return b < r * limit;
};
const share = (list) => list.filter(isBrick).length / list.length;

test("walls are clearly brick or clearly something else", () => {
  assert.equal(share(familyWalls[FAMILY.brick]), 1);
  assert.equal(share(familyWalls[FAMILY.stone]), 0);
  assert.equal(share(familyWalls[FAMILY.villa]), 0.5);
  for (const hex of familyWalls.flat().filter(Boolean)) {
    const { r, b } = new T.Color(hex);
    assert.ok(Math.abs(b / r - limit) > 0.03, `${hex} is on the limit`);
  }
});

test("the tones of one family differ at a distance", () => {
  for (const list of familyWalls.filter(Boolean)) {
    const light = list.map((hex) => new T.Color(hex).getHSL({}).l);
    assert.ok(Math.max(...light) - Math.min(...light) > 0.15, list.join());
  }
});

test("large ordinary blocks are stone or concrete, campuses and homes stay plain", () => {
  const big = { type: 0, h: 26, area: 1200, shop: false, campus: false };
  assert.equal(familyFor({ ...big, n: 0.2 }), FAMILY.stone);
  assert.equal(familyFor({ ...big, n: 0.8 }), FAMILY.picture);
  assert.equal(familyFor({ ...big, campus: true, n: 0.2 }), FAMILY.plain);
  assert.equal(familyFor({ ...big, type: 1, n: 0.2 }), FAMILY.plain);
});

test("piers and bands have warm edges, cool shade and fade before they alias", () => {
  assert.ok(grid.includes("vec3relief=vec3(1.,0.,0.);"));
  assert.ok(grid.match(/relief(=|\.z=)/g).length >= 7, "a rhythm per family");
  for (const part of ["pier", "band", "cool"])
    assert.match(detail, new RegExp(`float${part}=[^;]*above`), part);
  const [r, , b] = detail.match(/vec3\(([\d.,]+)\),cool\*/)[1].split(",").map(Number);
  assert.ok(r < b && b < 1, "shade is cool");
  const edge = detail.match(/paint\*=1\.\+vec3\(([\d.,]+)\)/)[1].split(",").map(Number);
  assert.ok(edge[0] > edge[2], "the lit edge is warm");
  assert.match(strip(facadeShader), /floatrails=mix\([^;]*smoothstep/, "rails dissolve");
});

test("roofs gain tanks and ducts on desktops only, the same every time", () => {
  const look = {
    wall: new T.Color("#ecdfca"), plant: new T.Color("#eceee6"), cap: new T.Color("#c6cbc8"),
    shape: [1, 1, 1], rim: true, gear: true, shafts: false,
  };
  const tank = ({ gear }) => gear.some(({ points }) => points.length === 8 && points[0][2] === 1.9);
  const duct = ({ gear }) => gear.some(({ points }) => points.every((q) => q[2] === 0.8));
  const count = { tank: 0, duct: 0 };
  for (let i = 0; i < 60; i++)
    for (const type of [0, 2, 3]) {
      const p = [[0, 0], [24, 0], [24, 16], [0, 16]].map(([x, z]) => [x / 150 + i * 0.31, z / 150 + i * 0.17]);
      const b = { p, type, h: 12, style: 0 },
        [plan, again] = [0, 1].map(() => {
          const { extras, ...rest } = planRoof(b, look);
          return { ...rest, ...extras() };
        });
      assert.deepEqual(again, plan);
      assert.ok(plan.rim.some(({ color }) => color === look.cap));
      if (tank(plan)) count.tank++;
      if (duct(plan)) count.duct++;
      const phone = planRoof(b, look, { compact: true });
      assert.ok(!tank(phone) && !duct(phone));
    }
  assert.ok(count.tank > 8 && count.tank < 50, `${count.tank} tanks`);
  assert.ok(count.duct > 40, `${count.duct} ducts`);
});
