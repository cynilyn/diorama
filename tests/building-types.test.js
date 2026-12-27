import test from "node:test";
import assert from "node:assert/strict";
import {
  FAMILY,
  facadeRecess,
  familyDetail,
  familyFor,
  familyGrid,
  familyOf,
  familyWalls,
  footprint,
  withFamily,
} from "#engine/building-types.js";
import { createFacades, facadeShader, paletteOf } from "#engine/region-facades.js";

const plain = { type: 0, h: 12, area: 300, shop: false, campus: false, n: 0.5 };
const range = Array.from({ length: 100 }, (_, i) => i / 100);
const seen = (site) => new Set(range.map((n) => familyFor({ ...plain, ...site, n })));

test("families follow the mapped type, height, footprint and use", () => {
  assert.deepEqual(seen({ type: 1, h: 60 }), new Set([FAMILY.plain]));
  assert.deepEqual(seen({ type: 3 }), new Set([FAMILY.panel]));
  assert.deepEqual(seen({ type: 2, h: 40 }), new Set([FAMILY.glazed, FAMILY.finned]));
  assert.deepEqual(seen({}), new Set([FAMILY.villa]));
  assert.deepEqual(seen({ campus: true }), new Set([FAMILY.plain]));
  assert.deepEqual(seen({ shop: true }), new Set([FAMILY.brick, FAMILY.stone, FAMILY.picture]));
  const bricks = (site) =>
    range.filter((n) => familyFor({ ...plain, shop: true, ...site, n }) === FAMILY.brick).length;
  assert.ok(bricks({}) < 30, "brick is occasional");
  assert.ok(bricks({ area: 2000 }) < bricks({}), "and rare on large blocks");
});

test("towers among the industrial floorplates get office fronts, factories stay sheds", () => {
  const modern = new Set([FAMILY.glazed, FAMILY.finned]);
  for (const campus of [false, true]) {
    for (const h of [9, 32, 55])
      assert.deepEqual(seen({ type: 3, h, area: 8000, campus }), new Set([FAMILY.panel]));
    for (const h of [55.1, 182])
      assert.deepEqual(seen({ type: 3, h, area: 8000, campus }), modern);
  }
  // The family must set the grid after the industrial default of the shader.
  const shed = facadeShader.indexOf("else if(kind>2.5){size=");
  assert.ok(shed >= 0 && shed < facadeShader.indexOf(familyGrid));
});

test("a family fits the 16-bit style and leaves its older bits alone", () => {
  for (const family of Object.values(FAMILY))
    for (const style of [0, 37, 1023]) {
      const packed = withFamily(style, family);
      assert.ok(packed < 65536);
      assert.equal(familyOf(packed), family);
      assert.equal(packed & 1023, style);
    }
});

test("footprints are in square metres, whatever the winding", () => {
  const ring = [[0, 0], [2, 0], [2, 1], [0, 1]];
  assert.equal(footprint(ring, 10), 200);
  assert.equal(footprint([...ring].reverse(), 10), 200);
});

test("classify is stable and keeps apartment estates alike", () => {
  const box = ([x, z]) => ({
    p: [[x, z], [x + 0.2, z], [x + 0.2, z + 0.2], [x, z + 0.2]],
    box: [x, x + 0.2, z, z + 0.2],
  });
  const make = () => ({
    areas: [
      { kind: "residential", box: [0, 2, 0, 2], rings: [[[0, 0], [2, 0], [2, 2], [0, 2]]] },
    ],
    buildings: [
      { ...box([0.3, 0.3]), h: 45, type: 1 },
      { ...box([1.2, 1.2]), h: 45, type: 1 },
      { ...box([3, 3]), h: 9, type: 3 },
      { ...box([5, 3]), h: 30, type: 2 },
    ],
  });
  const facades = createFacades({ ground: () => 0, unit: 100, vertical: 0.01 });
  const [one, two] = [make(), make()];
  facades.classify(one);
  facades.classify(two);
  const styles = one.buildings.map((b) => b.style);
  assert.deepEqual(styles, two.buildings.map((b) => b.style));
  assert.equal(styles[0], styles[1]);
  assert.equal(familyOf(styles[0]), FAMILY.plain);
  assert.equal(familyOf(styles[2]), FAMILY.panel);
  assert.ok([FAMILY.glazed, FAMILY.finned].includes(familyOf(styles[3])));
});

test("every family has muted walls that paletteOf uses", () => {
  for (const family of Object.values(FAMILY).filter(Boolean)) {
    assert.ok(familyWalls[family].length > 2);
    const { wall, roof } = paletteOf(0, withFamily(5, family), 1.2, 3.4);
    assert.ok(familyWalls[family].includes("#" + wall.getHexString()));
    assert.ok(roof.isColor);
    for (const hex of familyWalls[family]) {
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      assert.ok(Math.max(...rgb) - Math.min(...rgb) < 125, hex + " is too vivid");
    }
  }
});

test("most punched windows are wider than they look tall on the stretched map", () => {
  // Heights are drawn 1.65 times as large as lengths.
  const STRETCH = 1.65;
  const rooms = [...familyGrid.matchAll(
    /size=vec2\((?:look<1\.5\?([\d.]+):)?([\d.]+),([\d.]+)\);low=vec2\(([\d.]+),([\d.]+)\);high=vec2\(([\d.]+),([\d.]+)\)/g,
  )].map(([, a, b, tall, l, foot, r, head]) => ({
    wide: Math.max(a ?? 0, b) * (r - l), high: tall * (head - foot) * STRETCH,
  }));
  assert.ok(rooms.length >= 4);
  assert.ok(rooms.filter(({ wide, high }) => wide > high).length >= 3, JSON.stringify(rooms));
});

test("sills, frames and rails belong to windows in a wall, not to flats or curtain walls", () => {
  assert.match(facadeRecess, /bool punched=!home&&\(masonry\|\|form<\.5&&kind<\.5\);/);
  assert.match(facadeRecess, /if\(punched\)\{/);
  assert.match(facadeRecess, /if\(closeup>0\./, "only from close by");
  assert.doesNotMatch(facadeRecess, /texture|clock|\b(for|while)\b|dFd[xy]|fwidth|discard|sin\(/);
});

test("the shader stays cheap and avoids reserved names", () => {
  const code = familyGrid + familyDetail;
  assert.ok(facadeShader.includes(familyGrid) && facadeShader.includes(familyDetail));
  assert.doesNotMatch(code, /texture|clock|\b(for|while)\b|dFd[xy]|fwidth|discard|sin\(/);
  assert.doesNotMatch(
    code.replace(/\/\/.*/g, ""),
    /\b(half|input|output|common|filter|active|sample|partition|flat|smooth|patch|cast|fixed)\b/,
  );
});
