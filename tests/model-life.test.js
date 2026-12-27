// What the models plant, and the people and cars around them, as part of the region. That they
// are drawn with everything else is asked in map-wiring.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy({ canvas }, { get: (own, key) => own[key] ?? (() => ({})) });
    canvas.getContext = () => context;
    return canvas;
  },
};
const { settle, together } = await import("#engine/model-life.js");
const { createRegionalModels, regionalSites } = await import("#engine/regional-models.js");
const { regionGround } = await import("#engine/region.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;

test("the same place always gets the same things, green unless a bloom is named", () => {
  const lists = [0, 1].map(() => {
    const all = settle();
    all.tree(1, 0.2, 3, 4.5, 0.3);
    all.shrub(1, 0.2, 3, 0.6);
    all.shrub(1.1, 0.2, 3, 0.6, 1, "#a5545c");
    all.person(1, 0.2, 3, Math.PI / 2);
    all.car(1, 0.2, 3, 0, 0.5);
    return all.list;
  });
  assert.deepEqual(lists[0], lists[1]);
  const [{ trees: [tree], shrubs: [green, bloom], people: [person], cars: [car] }] = lists;
  assert.deepEqual([tree[0], tree[1], tree[2], tree[4], tree[5]], [1, 3, 0.03, 0.3, 0.2]);
  assert.ok(green[4].g > green[4].r && green[4].g > green[4].b);
  assert.equal(bloom[4].getHexString(), "a5545c");
  assert.ok(Math.abs(person.ux - 1) < 1e-9 && Math.abs(person.uz) < 1e-9, "turned towards east");
  assert.deepEqual([car.ux, car.uz, car.size], [0, 1, 0.5]);
  assert.equal(together(lists).trees.length, 2);
});

test("who is seated has the back a little behind the middle of the seat", () => {
  const all = settle();
  all.seated(1, 0.2, 3, Math.PI / 2);
  const [{ x, y, z, ux, uz, sits }] = all.list.people;
  assert.ok(sits && y === 0.2 && Math.abs(ux - 1) < 1e-9 && Math.abs(uz) < 1e-9);
  assert.ok(x < 1 && x > 1 - 0.1 / UNIT && Math.abs(z - 3) < 1e-9);
});

test("who sits on a chair is as high as the chair, also where nothing is paved", () => {
  const site = { key: "chair", x: 0, z: 0, box: [-0.02, 0.02, -0.02, 0.02], draw(b) {
    b.box(0, 0.42, 0, 0.42, 0.06, 0.42, 0x8c5a43, 0, true);
    b.seated(0, 0, 0, 0);
    b.person(1, 0, 0, 0);
  } };
  regionalSites.push(site);
  try {
    const { people } = createRegionalModels(() => 0.05, new T.MeshLambertMaterial()).life,
      [seated, standing] = people.slice(-2);
    assert.ok(seated.sits && Math.abs((seated.y - 0.05) / VERTICAL - 0.36) < 0.01, `${(seated.y - 0.05) / VERTICAL} m above the ground`);
    assert.equal(standing.y, 0.05);
  } finally {
    regionalSites.pop();
  }
});

test("every model of the example plants and peoples its own place", () => {
  const { life } = createRegionalModels(regionGround, new T.MeshLambertMaterial());
  for (const [key, least] of [["trees", 10], ["shrubs", 8], ["people", 20]])
    assert.ok(life[key].length > least, `${life[key].length} ${key}`);
  for (const [x, z, r, tint, stand, y] of life.trees) {
    assert.ok(regionalSites.some(({ box: [a, b, c, d] }) => x > a - 0.2 && x < b + 0.2 && z > c - 0.2 && z < d + 0.2), `A tree at ${x}, ${z}`);
    assert.ok(r * UNIT > 0.8 && r * UNIT < 5 && tint >= 0 && tint < 1 && stand >= 0 && stand < 1);
    const above = (y - regionGround(x, z)) / VERTICAL;
    assert.ok(above > -0.01, `A tree ${above} m below the ground at ${x}, ${z}`);
  }
  for (const { x, y, z } of [...life.people, ...life.cars])
    assert.ok(y >= regionGround(x, z) - 1e-6, `Sunk at ${x}, ${z}`);
});
