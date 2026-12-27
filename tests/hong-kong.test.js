import test from "node:test";
import assert from "node:assert/strict";
import { complete, layOut, filesOf } from "../skills/town-diorama/maker/town.mjs";
import { hongKongSigns, hkWords } from "#engine/hong-kong/shops.js";
import { reflectedNeon } from "#engine/hong-kong/night.js";
import { plain } from "./examples.mjs";
import { planNet } from "#engine/traffic-net.js";
import { estatePodium, estateSite } from "#maker/themes/hong-kong-catalogue.mjs";
import { addEstate } from "#engine/hong-kong/estate.js";
import { footbridge } from "#engine/hong-kong/footbridge.js";
import { faultsOf } from "#maker/faults.mjs";

test("Hong Kong changes blocks and footprints independently of lettering", () => {
  const plan = plain({ zoneAt: () => "centre" });
  const styled = { ...plan, cityStyle: "hong-kong" };
  const base = layOut(plan), city = layOut(styled);
  assert.equal(filesOf(styled, city).config.cityStyle, "hong-kong");
  assert.equal(filesOf(plan, base).config.cityStyle, undefined);
  assert.notDeepEqual(city.streets, base.streets);
  assert.notDeepEqual(city.buildings.map(b => b.p), base.buildings.map(b => b.p));
  assert.ok(city.buildings.some(b => b.p.length === 7));
  assert.ok(city.buildings.some(b => b.p.length === 12 && b.h > 45));
  assert.deepEqual(faultsOf(complete(styled), city), []);
  assert.deepEqual(layOut(styled).buildings, city.buildings);
  assert.deepEqual(layOut(plan).buildings, base.buildings);
  assert.throws(() => complete({ ...plan, cityStyle: "typo" }), /cityStyle/);
});

test("left-hand traffic serves the near kerb and turns from the outer lane", () => {
  const road = p => ({ kind: "secondary", w: 14, major: true, flow: { oneway: 0, lanes: 4 }, p });
  const roads = [road([[-1,0],[0,0],[1,0]]), road([[0,-1],[0,0],[0,1]])];
  const { paths } = planNet({ roads }, { bounds: [-1,1,-1,1], ground: () => 0, drivingSide: -1,
    signals: [[0,0]], stops: [{ x: -0.5, z: -8/150, fx: 0, fz: 1 }] });
  const bus = paths.find(p => p.stops.length);
  assert.ok(bus && bus.pts[0][0] < bus.pts.at(-1)[0] && bus.pts[0][1] < 0);
  assert.ok(bus.next.some(p => p.turn === -1 && p.next[0].pts.at(-1)[1] < 0));
});

test("three winged towers rise above the podium and fit the deck", () => {
  const b = { p: [[-54,-24],[54,-24],[54,24],[-54,24]], h: 10, type: 2 };
  const styled = plain({ cityStyle: "hong-kong", sites: [estateSite(0, 80)] });
  const city = layOut(styled);
  assert.deepEqual(filesOf(styled, city).known.estates, [city.buildings.findIndex(b => b.site === 0)]);
  assert.ok(estatePodium(b));
  assert.ok(!estatePodium({ ...b, h: 20 }));
  const towers = [];
  addEstate({ add(p, low, high) {
    assert.ok(high > low && low >= 10);
    assert.ok(p.every(([x,z]) => Math.abs(x) <= 54 && Math.abs(z) <= 24));
    if (high-low > 60 && p.length === 20) towers.push(high);
  } }, b, 10, 1, 1);
  assert.equal(new Set(towers).size, 3);
});

test("footbridge leaves the 13 m carriageway clear below the deck", () => {
  const boxes = [];
  footbridge("crossing", 0, 0).draw(new Proxy({}, { get: (_, k) =>
    (...args) => { if (k === "box" || k === "beam") boxes.push(args); } }));
  const overhead = boxes.filter(([, , z, , , d]) => Math.abs(z) - d/2 < 6.5);
  assert.ok(overhead.length && overhead.every(([, y, , , h]) => y-h/2 > 5.4));
});

test("Hong Kong pavement light retains 80 percent of the ordinary shop light", () => {
  const base = Object.freeze([152, 115, 73]);
  const other = [142, 95, 43];
  for (const seed of [0.05, 0.3, 0.72, 0.94]) {
    const a = reflectedNeon(seed, base), b = reflectedNeon(seed, other);
    a.forEach((value, i) => {
      assert.ok(Math.abs(value - b[i] - 0.8 * (base[i] - other[i])) < 1e-6);
      assert.ok(value >= base[i] * 0.8 && value <= base[i] * 0.8 + 255 * 0.2);
    });
  }
});

test("projecting shop signs use the atlas and stay below the roof", () => {
  const house = { x: 0, z: 0, ground: 4, metres: 10, sides: [{ faces: true, length: 8, units: 2 }] };
  const signs = hongKongSigns(house, "common", false, () => 0.5, words => words[0]);
  assert.ok(signs.some(s => s.upright));
  assert.ok(signs.every(s => hkWords.includes(s.word) && s.y + s.tall / 2 <= house.metres));
});
