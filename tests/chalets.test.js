// A village in the high mountains: chalets far apart on a meadow, with cattle between them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { Color } from "three";
import { layOut } from "#maker/town.mjs";
import { middleOf, gap, areaOf } from "#maker/geometry.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example } from "./examples.mjs";

registerTown(example("gruenwyl")); // the last one wins
const { plan } = await import(pathToFileURL(`${example("gruenwyl")}plan.mjs`).href),
  { chaletRoof } = await import("#engine/european-chalets.js"),
  { familyFor } = await import("#engine/european-walls.js"),
  { alpine } = await import("#engine/theme.js"),
  { crowd, planStock } = await import("#engine/yard-stock.js"),
  town = layOut(plan),
  chalets = town.buildings.filter(({ zone }) => zone === "chalet");

test("chalets stand alone on a meadow that no lane divides, and the map tells of the mountains", () => {
  assert.ok(chalets.length > 45 && chalets.length < 110, `${chalets.length} chalets`);
  for (const a of chalets) {
    assert.ok(a.type === 0 && a.h === 6 && a.p.length === 4 && Math.abs(areaOf(a.p)) < 155);
    for (const b of town.buildings) if (a !== b) assert.ok(gap(middleOf(a.p), middleOf(b.p)) > 13, `two houses at ${middleOf(a.p).map(Math.round)}`);
  }
  assert.ok(town.areas.filter(({ zone }) => zone === "chalet").every(({ kind }) => kind === "grass"));
  assert.equal(town.streets.filter(({ lane }) => lane).length, 0);
  assert.equal(alpine, true);
  const told = (name) => JSON.parse(readFileSync(join(example(name), "map/config.json"), "utf8")).alpine;
  for (const name of ["fellenbruck", "markenau", "noeulpo"]) assert.equal(told(name), undefined, name);
});

test("a chalet has walls and a roof of its own", () => {
  assert.equal(familyFor({ type: 0, n: 0.9, chalet: true }), 3);
  assert.notEqual(familyFor({ type: 0, n: 0.9 }), 3);
  const wall = new Color("#8a5a38"), color = new Color("#5c5651"),
    normal = (points) => {
      const n = [0, 0, 0];
      points.forEach((p, i) => {
        const q = points[(i + 1) % points.length];
        for (let k = 0; k < 3; k++) n[k] += p[(k + 1) % 3] * q[(k + 2) % 3] - p[(k + 2) % 3] * q[(k + 1) % 3];
      });
      return n;
    };
  for (const [wide, deep] of [[9, 12], [12, 9], [5.5, 5.5]]) for (const compact of [false, true]) for (const luck of [0.05, 0.4, 0.95]) {
    const faces = chaletRoof({ s0: 0, s1: wide, t0: 0, t1: deep }, { wall, color, compact, h: 6, n: () => luck });
    for (const { points, out } of faces) {
      const n = normal(points);
      assert.ok(Math.abs(n[0] * out[0] + n[1] * out[1] + n[2] * out[2]) > 0.25 * Math.hypot(...n) * Math.hypot(...out) && Math.hypot(...n) > 1e-3, `${wide} × ${deep}: ${JSON.stringify(points)}`);
      // The first three corners tell the engine where a face looks, so that they may not lie on one line.
      assert.ok(Math.hypot(...normal(points.slice(0, 3))) > 1e-3, JSON.stringify(points));
    }
    const all = faces.flatMap(({ points }) => points);
    for (const [k, size] of [[0, wide], [1, deep]]) assert.ok(Math.min(...all.map((p) => p[k])) < -1.2 && Math.max(...all.map((p) => p[k])) > size + 1.2, "it reaches far beyond the walls");
    assert.ok(Math.min(...all.map((p) => p[2])) > -3, "and hangs above the ground floor");
  }
  assert.equal(chaletRoof({ s0: 0, s1: 30, t0: 0, t1: 30 }, { wall, color, n: () => 0.5 }), null);
});

test("cattle graze on the meadows behind fences that do not meet", () => {
  const ring = [[-4, -4], [4, -4], [4, 4], [-4, 4]],
    meadow = [{ kind: "grass", rings: [ring], box: [-4, 4, -4, 4] }],
    stock = planStock(meadow, [], { unit: 150, vertical: 0.011, ground: () => 0, angleOf: () => 0, free: (x) => x < 0.5 });
  assert.ok(stock.length > 8 && stock.every(({ kind }) => kind === "herd"), `${stock.length} herds`);
  for (const a of stock) {
    assert.ok(a.x < 0.5 && Math.abs(a.z) < 4);
    for (const b of stock) if (a !== b) assert.ok(!crowd(a, b, 150), `the fence at ${a.x},${a.z} meets the one at ${b.x},${b.z}`);
  }
  // Nor on a slope that is a wood or a rock elsewhere.
  assert.equal(planStock(meadow, [], { unit: 150, vertical: 0.011, ground: (x) => x * 150 * 0.7 * 0.011, angleOf: () => 0, free: () => true }).length, 0);
});
