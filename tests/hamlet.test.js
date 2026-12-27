// The farmhouses of a hamlet: low, along lanes, each below a pitched roof, with sheds and kitchen gardens.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { faultsOf } from "#maker/faults.mjs";
import { areaOf, between, inside, middleOf, rectangle } from "#maker/geometry.mjs";
import { shedOn } from "#maker/lots.mjs";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { farTones } from "#engine/region-facades.js";
import { farmTone, planRoof } from "#engine/roof-detail.js";
import { applyFarms } from "#engine/stilts.js";
import { example, plain } from "./examples.mjs";

const { plan } = await import(pathToFileURL(`${example("dapgol")}plan.mjs`).href),
  town = layOut(plan),
  farms = town.buildings.filter(({ farm }) => farm),
  homes = farms.filter(({ type }) => type !== 3),
  sheds = farms.filter(({ type }) => type === 3);

test("a hamlet has low farmhouses with sheds and gardens, and nothing is wrong with it", () => {
  assert.deepEqual(faultsOf(complete(plan), town), []);
  assert.ok(homes.length > 30 && sheds.length > 8, `${homes.length} houses, ${sheds.length} sheds`);
  assert.ok(town.buildings.filter(({ zone }) => zone === "hamlet").every(({ farm }) => farm));
  for (const { p, h } of farms) assert.ok(p.length === 4 && h <= 4, `${h} m`);
  const gardens = town.areas.filter(({ kind, zone, idle }) => kind === "farmland" && (zone === "hamlet" || idle));
  assert.ok(gardens.length > 8, `${gardens.length} gardens`);
  assert.ok(!town.areas.some(({ kind, idle }) => kind === "park" && idle), "no lawns between them");
  // As thin as in the country: a village of the same plan has far more houses.
  const dense = layOut({ ...plan, zoneAt: (q) => (plan.zoneAt(q) === "hamlet" ? "village" : plan.zoneAt(q)) });
  assert.ok(dense.buildings.length > 1.4 * town.buildings.length, `${dense.buildings.length} and ${town.buildings.length}`);
});

test("the lanes of a hamlet have no pavement", () => {
  const lanes = town.streets.filter(({ lane, p }) => lane && plan.zoneAt(middleOf(p)) === "hamlet");
  assert.ok(lanes.length > 3 && lanes.filter(({ kind }) => kind === "minor").length < lanes.length / 3, lanes.map(({ kind }) => kind).join());
});

test("a shed stands by its house and on its own lot, or nowhere", () => {
  for (const { p } of sheds) {
    const near = homes.map((o) => between([...o.p, o.p[0]], [...p, p[0]])).sort((a, b) => a - b)[0];
    assert.ok(near > 1 && near < 12, `${near} m from a house`);
    assert.ok(Math.abs(areaOf(p)) < 25);
  }
  const lot = rectangle(0, 0, 20, 20),
    room = { at: (s, t) => [s, t], box: [-6, 6, -6, 0] },
    size = { wide: 5, deep: 3, h: 2.7 },
    of = (free, turn) => shedOn(lot, room, size, { free, rand: () => turn });
  for (const turn of [0.2, 0.8]) {
    const { p, type, farm } = of(() => true, turn);
    assert.ok(type === 3 && farm && p.every((q) => inside(lot, q)));
    assert.ok(p.every(([x, z]) => x <= -7.2 || x >= 7.2 || z >= 1.2), "clear of the house");
  }
  assert.equal(of(() => false, 0.2), null);
  assert.ok(of(([, z]) => z > 1, 0.8).p.every(([, z]) => z > 1), "where it is free");
});

test("the engine learns which houses are farms, and gives each a roof with a ridge", () => {
  const { known } = filesOf(complete(plan), town);
  assert.equal(known.farms.length, farms.length);
  assert.equal(filesOf(complete(plain())).known.farms, undefined, "other towns say nothing of it");
  const [i, hash] = known.farms[0],
    list = Array.from({ length: i + 1 }, () => ({ p: town.buildings[i].p.map((q) => q.map((n) => n / 150)) }));
  applyFarms(list, [[i, hash + 1]], 1e4);
  assert.ok(!list[i].farm, "not if the house is another one by now");
  let sheets = 0;
  for (let n = 0; n < 60; n++) {
    const p = rectangle(n * 31, n * 17, 11, 7).map((q) => q.map((v) => v / 150)),
      b = { p, h: 3.6, type: 0, style: 0, farm: true },
      [cx, cz] = middleOf(p);
    assert.equal(farTones(b).roof, farmTone(cx, cz), "from afar as well");
    const { pitch } = planRoof(b, { wall: farTones(b).wall, plant: farTones(b).plant, pitched: true, farm: true, rim: false, gear: false }),
      ends = pitch.filter(({ points }) => points.length === 5).length;
    assert.ok(pitch.length > 4);
    if (ends) sheets++;
  }
  assert.ok(sheets > 15 && sheets < 45, `${sheets} of 60 with a gable`);
});

test("a plan is told where the names of districts belong", () => {
  assert.throws(() => complete(plain({ themes: [] })), /`themes`, which means nothing there. It belongs into places.js, as `export const themes/);
  assert.throws(() => complete(plain({ wizards: [] })), /`wizards`, which means nothing. See/);
});
