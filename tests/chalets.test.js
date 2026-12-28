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

test("a lane crosses the brook on a bridge of wood, with room below it, and the main road on one of stone", async () => {
  const { loadRegion, regionGround: ground } = await import("#engine/region.js"),
    { archesOf, bridgeDetails, survey, TIMBER, waterBridges, wooden } = await import("#engine/bridge-detail.js"),
    map = loadRegion(),
    bridges = waterBridges(map, ground),
    ofWood = bridges.filter(({ road }) => wooden(road));
  assert.ok(ofWood.length && ofWood.length < bridges.length, `${ofWood.length} of ${bridges.length}`);
  assert.ok(ofWood.every(({ road }) => road.kind === "minor") && bridges.some(({ road }) => road.kind === "tertiary"));
  assert.equal(wooden(ofWood[0].road, false), false, "only in the mountains");
  assert.equal(wooden({ kind: "rail", w: 4 }), false);
  for (const { road, levels } of ofWood) {
    const points = [], index = [];
    bridgeDetails(map, ground).add({ index, push: (...o) => points.push(o) - 1 }, [{ road, levels }]);
    const tones = new Set(points.map((o) => o[6]));
    for (const name of ["beam", "gap"]) assert.ok(tones.has(TIMBER[name]), name);
    assert.ok(points.every((o) => o.slice(0, 6).every(Number.isFinite)));
    // Every face is turned the way that its corners tell.
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => points[k]),
        [u, v] = [b, c].map((q) => [0, 1, 2].map((k) => q[k] - a[k])),
        across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        n = [0, 1, 2].map((k) => a[3 + k] + b[3 + k] + c[3 + k]);
      assert.ok(across.reduce((sum, m, k) => sum + m * n[k], 0) > -1e-12, `face ${i / 3}`);
    }
    // Over the middle of the water nothing wide closes the opening.
    const line = survey(road, levels),
      { deep, arches } = archesOf(line, ground),
      [from, to] = [arches[0].from, arches.at(-1).to],
      f = line.frame((from + to) / 2);
    const low = points.filter(([x, y, z]) => Math.abs((x - f.x) * f.nz - (z - f.z) * f.nx) * 150 < (to - from) * 0.1 && y < f.y - deep * 0.7);
    assert.equal(low.length, 0, `${low.length} corners in the opening`);
  }
});

test("steep ground in the Alps is cut by gullies, which spare the village and raise nothing", async () => {
  const { complete } = await import("#maker/town.mjs"),
    { faultsOf } = await import("#maker/faults.mjs"),
    { withCrags } = await import("#maker/crags.mjs"),
    made = complete(plan);
  let deepest = 0, cut = 0;
  for (let x = -248; x <= 248; x += 8) for (let z = -248; z <= 248; z += 8) {
    const less = plan.height([x, z]) - made.height([x, z]);
    // Streets and brooks are graded as in any town. Only the mountain is cut.
    if (z > -80) continue;
    deepest = Math.max(deepest, less);
    if (less > 3) cut++;
  }
  assert.ok(deepest > 12 && deepest < 60, `${deepest} m`);
  assert.ok(cut > 100, `${cut} places`);
  // On its own: nowhere higher than before, and as before on the meadows.
  const before = { ...complete({ ...plan, zoneAt: (q) => (plan.zoneAt(q) === "chalet" ? "cottage" : plan.zoneAt(q)) }), zoneAt: plan.zoneAt },
    after = withCrags(before);
  assert.notEqual(after, before);
  assert.equal(withCrags(after), after);
  for (let x = -245; x <= 245; x += 7) for (let z = -245; z <= 245; z += 7) {
    const less = before.height([x, z]) - after.height([x, z]);
    assert.ok(less > -1e-9, `raised at ${x}, ${z}`);
    if (z > -60) assert.ok(less < 1e-9, `cut at ${x}, ${z}`);
  }
  // The brook does not run on a dam: what lay above it still does.
  const { curve, toLine } = await import("#maker/geometry.mjs"),
    [{ p }] = before.streams;
  for (let x = -120; x <= 10; x += 4) for (let z = -244; z <= -90; z += 4) {
    const { d, at } = toLine(curve(p), [x, z]);
    if (d < 8 || d > 40 || before.height([x, z]) < before.height(at)) continue;
    assert.ok(after.height([x, z]) > after.height(at) - 0.5, `below the brook at ${x}, ${z}`);
  }
  // It is no fault there, but in a town without chalets.
  assert.deepEqual(faultsOf(made, layOut(plan)).filter((text) => /no tree holds on/.test(text)), []);
});

test("trees end below the snow and at walls of rock", async () => {
  const { HIGH, ROCK, createTreeLine } = await import("#engine/crags.js"),
    unit = 150, vertical = 1.65 / unit,
    line = (height) => createTreeLine({ heights: [0], unit, vertical, ground: height });
  assert.ok(HIGH.trees + 2 * HIGH.waver <= HIGH.snow + 1 && ROCK.from < ROCK.all);
  const level = (metres) => line(() => metres * vertical);
  for (const [x, z] of [[0, 0], [1, -1], [-1.3, 0.4]]) {
    assert.equal(level(HIGH.trees - HIGH.waver - 1)(x, z), false);
    assert.equal(level(HIGH.trees + HIGH.waver + 1)(x, z), true);
    assert.equal(level(HIGH.trees + HIGH.waver + 1 - 10)(x, z, true), false); // bushes go higher
    assert.equal(level(HIGH.snow + HIGH.waver + 1)(x, z, true), true);
    assert.equal(line((a) => 10 * vertical + (a - x) * (ROCK.all + 0.1))(x, z), true);
    assert.equal(line((a) => 10 * vertical + (a - x) * (ROCK.from - 0.1))(x, z, true), false);
  }
});

test("a crest is cut up to the edge of the town, and nothing steps at the end of a wood", async () => {
  const { complete } = await import("#maker/town.mjs"),
    town = (height, zoneAt) => complete({ id: "x", title: "x", theme: "european", size: 500, seed: 3, streets: [], height, zoneAt: ([x, z]) => (z > 150 ? "chalet" : zoneAt([x, z])) }),
    ridge = ([, z]) => 5 + Math.max(0, 95 - 0.65 * Math.abs(z + 150)),
    crest = town(ridge, () => "wood"),
    slope = ([, z]) => 5 + 0.95 * Math.max(0, 100 - z),
    half = town(slope, ([x]) => (x < 0 ? "wood" : "farm"));
  for (let x = -248; x < 244; x += 4) assert.ok(Math.abs(crest.height([x, -150]) - crest.height([x + 4, -150])) < 5.5, `a step at ${x}`);
  let near = 0, deep = 0;
  for (let x = -248; x < -222; x += 4) near = Math.max(near, ridge([x, -150]) - crest.height([x, -150]));
  assert.ok(near > 1, "cut near the edge as well");
  for (let z = -240; z < 60; z += 4) for (let x = -12; x < 8; x += 4) {
    assert.ok(slope([x, z]) - half.height([x, z]) - (slope([x + 4, z]) - half.height([x + 4, z])) < 5.5, `a step at ${x}, ${z}`);
    deep = Math.max(deep, slope([x - 60, z]) - half.height([x - 60, z]));
  }
  assert.ok(deep > 6);
});

test("a long bridge of wood stands on trestles", async () => {
  const { bridgeDetails, waterBridges, wooden } = await import("#engine/bridge-detail.js"),
    { loadRegion, regionGround: ground } = await import("#engine/region.js"),
    map = loadRegion(),
    { road } = waterBridges(map, ground).find(({ road }) => wooden(road));
  // The same road over a valley of 50 m, 6 m deep.
  const unit = 150, up = (m) => (m * 1.65) / unit, long = { ...road, p: [[0, 0], [60 / unit, 0]], box: [-0.2, 0.6, -0.2, 0.2] },
    valley = (x) => (x * unit > 5 && x * unit < 55 ? 0 : up(6)),
    points = [], levels = [up(6), up(6)];
  bridgeDetails({ ...map, roads: [long], rails: [], streams: [], areas: [] }, valley).add({ index: [], push: (...o) => points.push(o) - 1 }, [{ road: long, levels }]);
  const feet = new Set(points.filter(([x, y]) => y < up(1) && x * unit > 9 && x * unit < 51).map(([x]) => Math.round((x * unit) / 3)));
  assert.ok(feet.size >= 3, `${feet.size} trestles`);
  // On a bend its beams follow the deck.
  const { kind, w, bridge } = road, bow = { kind, w, bridge, p: Array.from({ length: 13 }, (_, i) => [(i * 5) / unit, (8 * Math.sin((Math.PI * i) / 12)) / unit]), box: [-0.2, 0.6, -0.2, 0.3] },
    bent = [];
  bridgeDetails({ ...map, roads: [bow], rails: [], streams: [], areas: [] }, valley).add({ index: [], push: (...o) => bent.push(o) - 1 }, [{ road: bow, levels: bow.p.map(() => up(6)) }]);
  const middle = bent.filter(([x, y]) => Math.abs(x * unit - 30) < 3 && y > up(3)).map(([, , z]) => z * unit - 8);
  assert.ok(middle.length && middle.every((off) => Math.abs(off) < road.w / 2 + 3.5), `${Math.min(...middle)} to ${Math.max(...middle)} m from the middle`);
});

test("a walk crosses a brook on a bridge in a European town", async () => {
  const { bridged, layOut } = await import("#maker/town.mjs"),
    { streamOf } = await import("#maker/water.mjs"),
    walk = { kind: "path", w: 2, p: [[-60, 0], [60, 0]] },
    brook = [streamOf({ kind: "stream", p: [[0, -60], [0, 60]], straight: true })];
  assert.deepEqual(bridged(walk, brook), [walk], "as it was in a Korean one");
  const parts = bridged(walk, brook, []);
  assert.deepEqual(parts.map(({ bridge }) => bridge), [false, true, false]);
  assert.ok(parts[1].p[0][0] < -2 && parts[1].p.at(-1)[0] > 2);
  // Beside a lane along the bank it begins past that lane, and it never ends in the water.
  const lane = { kind: "minor", w: 6, p: [[-11, -60], [-11, 60]] },
    [, deck] = bridged({ ...walk, p: [[-11, 0], [60, 0]] }, brook, [lane]);
  assert.ok(deck.bridge && deck.p[0][0] >= -7.6 && deck.p[0][0] < -3.5, `begins at ${deck.p[0]}`);
  assert.ok(bridged({ ...walk, p: [[-60, 0], [0, 0]] }, brook, []).every(({ bridge }) => !bridge));
  // A lane between two waters is not walled up by a bridge over both, and one that crosses beside the walk does not push it into the bed.
  const drain = streamOf({ kind: "drain", p: [[25, -60], [25, 60]], straight: true }),
    between = { kind: "minor", w: 6, p: [[14, -60], [14, 60]] },
    decks = bridged(walk, [...brook, drain], [between]).filter(({ bridge }) => bridge).map(({ p }) => [p[0][0], p.at(-1)[0]]);
  assert.ok(decks.length === 2 && decks[0][1] <= 11 && decks[1][0] >= 17, JSON.stringify(decks));
  const [, along] = bridged(walk, brook, [{ kind: "tertiary", w: 7, p: [[-60, 3.8], [60, 3.8]] }]);
  assert.deepEqual([along.p[0][0], along.p.at(-1)[0]].map(Math.round), [-12, 12]);
  const banks = [-7, 7].map((x) => ({ kind: "minor", w: 6, p: [[x, -60], [x, 60]] })),
    [, tight] = bridged(walk, [streamOf({ kind: "drain", p: [[0, -60], [0, 60]], straight: true })], banks);
  assert.ok(tight.p[0][0] > -7 && tight.p.at(-1)[0] < 7 && tight.p.at(-1)[0] - tight.p[0][0] > 12, JSON.stringify(tight.p));
  const { faultsOf } = await import("#maker/faults.mjs"),
    { complete } = await import("#maker/town.mjs"),
    { plan } = await import("./towns/klosterau/plan.mjs"),
    wet = (paths) => faultsOf(complete({ ...plan, paths }), layOut({ ...plan, paths })).filter((fault) => /path ends in the water/.test(fault)).length;
  assert.deepEqual([wet(plan.paths), wet([[[-100, 95], [-150, 95]]])], [0, 1]);
});

test("the picture of the whole town holds a high mountain", async () => {
  const { usualViews } = await import("../skills/town-diorama/tools/shoot.mjs"),
    map = (high) => ({ bounds: [-1.7, 1.7, -1.7, 1.7], metadata: { metersPerUnit: 150 }, terrain: { cols: 2, rows: 2, spacing: 3.4, high, data: Buffer.from(new Uint16Array(4).buffer).toString("base64") }, sites: [] }),
    corners = (view, high) => {
      const [, y, , size, az, el] = view.map((n, k) => (k > 3 ? (n * Math.PI) / 180 : n)),
        top = (high * 1.65) / 150;
      // Above the middle of the picture, as a share of half its height, which is a little more than the size of the view.
      return [[-1.7, -1.7, top], [1.7, -1.7, top], [-1.7, 1.7, 0], [1.7, 1.7, 0]].map(([x, z, h]) =>
        ((h - y) * Math.cos(el) - (x * Math.sin(az) + z * Math.cos(az)) * Math.sin(el)) / (size * 0.55));
    };
  assert.deepEqual(usualViews(map(20)).whole, [0, 0, 0, 3.74, 20, 45], "a town on low ground is seen as before");
  for (const high of [90, 150, 220, 330]) assert.ok(corners(usualViews(map(high)).whole, high).every((n) => Math.abs(n) < 1.02), `${high} m: ${corners(usualViews(map(high)).whole, high).map((n) => n.toFixed(2))}`);
});
