// Depth of walls, shopfronts and roofs that costs no geometry on phones.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { facadeRecess, facadeView } from "#engine/building-types.js";
import { facadeShader } from "#engine/region-facades.js";
import { addRoofDetails, planRoof } from "#engine/roof-detail.js";

const UNIT = 150;
const shape = [[0, 0], [24, 0], [24, 16], [0, 16]].map((q) => q.map((v) => v / UNIT));
const look = {
  top: 0, wall: new T.Color("#ecdfca"), plant: new T.Color("#eceee6"),
  shape: [1, 1, 1], rim: true, gear: true, shafts: false,
};
const office = { p: shape, type: 2, h: 12, style: 0 };

test("recesses use the real eye and sun, and only close by", () => {
  assert.match(facadeView, /#ifdef LAMBERT\r?\n[^]*vViewPosition[^]*directionalLights\[0\][^]*#endif/);
  assert.equal(facadeView.match(/^#if/gm).length, facadeView.match(/^#endif/gm).length);
  assert.match(facadeRecess, /if\(closeup>0\./);
  const order = [facadeView, facadeRecess, "vec3 plain=paint;"].map((s) => facadeShader.indexOf(s));
  assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2]);
});

test("the depth shader has no costly calls or reserved names", () => {
  const code = (facadeView + facadeRecess).replace(/\/\/.*/g, "");
  assert.doesNotMatch(code, /texture|clock|\b(for|while)\b|dFd[xy]|fwidth|discard|sin\(/);
  assert.doesNotMatch(
    code,
    /\b(in|out|half|input|output|common|filter|active|sample|partition|flat|smooth|patch|cast|fixed)\b/,
  );
});

test("things on a roof are darker at their foot", () => {
  const seen = [];
  const batch = {
    index: [],
    push(x, y, z, nx, ny, nz, c) {
      seen.push({ y, ny, light: c.r + c.g + c.b });
      return seen.length - 1;
    },
  };
  // Compact gear consists of boxes, so every face has four corners.
  addRoofDetails(batch, [office], () => ({ ...look, rim: false }), {
    unit: UNIT, vertical: 1 / UNIT, compact: true,
  });
  let walls = 0;
  for (let i = 0; i < seen.length; i += 4) {
    const quad = seen.slice(i, i + 4);
    if (quad[0].ny > 0.5) continue;
    const feet = quad.filter((v) => v.y < 1e-6),
      heads = quad.filter((v) => v.y >= 1e-6);
    walls++;
    assert.equal(feet.length, 2);
    assert.ok(Math.max(...feet.map((v) => v.light)) < 0.7 * Math.min(...heads.map((v) => v.light)));
  }
  assert.ok(walls >= 4);
});

test("pads under machines are for desktops only", () => {
  const pads = (compact) =>
    planRoof(office, look, { unit: UNIT, compact }).gear.filter(({ points }) =>
      points.every((q) => q[2] === 0.06),
    ).length;
  assert.ok(pads(false) >= 2);
  assert.equal(pads(true), 0);
});
