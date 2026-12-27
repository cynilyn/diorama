// What a European town does by itself where a plan forgets it: bends in water and streets, the way to a ring, valleys,
// farms, yards that are not a wilderness. See maker/countryside.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example, plain } from "./examples.mjs";

registerTown(example("markenau"));
const { complete, filesOf, layOut } = await import("#maker/town.mjs"),
  { chessboard, LOFTY } = await import("#maker/countryside.mjs"),
  { faultsOf } = await import("#maker/faults.mjs"),
  { along, areaOf, boxOf, crossesOf, gap, inside, lengthOf, middleOf, rectangle, toLine } = await import("#maker/geometry.mjs"),
  { shoresOf, streamOf } = await import("#maker/water.mjs");

const minor = (...p) => ({ kind: "minor", straight: true, p }),
  ringOf = (x0, z0, x1, z1) => minor([x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]),
  cross = [minor([-150, 0], [150, 0]), minor([0, -150], [0, 150])],
  town = (more = {}) => plain({ theme: "european", zoneAt: () => "cottage", streets: cross, ...more }),
  faults = (plan) => faultsOf(complete(plan), layOut(plan)),
  /** How much longer a line is than the way from end to end. */
  bends = (p) => lengthOf(p) / gap(p[0], p.at(-1));

test("water that was drawn with a ruler winds, but not at a bridge, a quay or a house, and no ditch between Korean fields", () => {
  const brook = { kind: "stream", p: [[-300, 80], [300, 80]] },
    more = { size: 600, streets: [minor([-300, 0], [300, 0]), minor([0, -300], [0, 300])], zoneAt: () => "meadow" },
    streamIn = (extra) => complete(town({ ...more, streams: [brook], ...extra })).streams[0].p,
    off = (p) => p.map(([x, z]) => [x, Math.abs(z - 80)]),
    p = streamIn();
  assert.ok(bends(p) > 1.01 && Math.max(...off(p).map(([, d]) => d)) > 4, `it is ${bends(p)} times as long`);
  assert.ok(off(p).every(([, d]) => d < 10), "it stays about where it was told");
  assert.ok(off(p).filter(([x]) => Math.abs(x) < 9).every(([, d]) => d < 1), "it moves below its bridge");
  assert.deepEqual(streamIn(), p, "the same plan gives the same water");
  const quay = off(streamIn({ quays: [[8, [[-200, 87], [-100, 87]]]] })).filter(([x]) => x > -205 && x < -95);
  assert.ok(quay.length > 5 && quay.every(([, d]) => d < 0.1), "it moves away from its quay");
  // Between two pitches the whole bed stays out of both.
  const pitches = [64, 96].map((z) => [-150, z + Math.sign(z - 80) * 15, "soccer", 100, 30, 0]),
    held = off(streamIn({ pitches })).filter(([x]) => x > -205 && x < -95);
  assert.ok(held.length > 5 && held.every(([, d]) => d < 7), "its bank lies in a pitch");
  assert.deepEqual(faults(town({ ...more, streams: [brook] })), []);
  const wound = [[-300, 80], [-200, 40], [-100, 120], [0, 80], [100, 120], [200, 40], [300, 80]];
  assert.ok(streamIn({ streams: [{ ...brook, p: wound }] }).filter((q) => wound.some((o) => gap(o, q) < 0.01)).length >= 5, "what winds already stays as it is");
  const korean = (kind) => bends(complete(plain({ size: 600, zoneAt: () => "farm", streams: [{ ...brook, kind }] })).streams[0].p);
  assert.ok(korean("stream") > 1.01 && korean("river") > 1.005 && korean("drain") < 1.0001, "those are laid with a ruler");
  assert.ok(bends(complete(plain({ size: 600, zoneAt: () => "farm", streams: [{ ...brook, straight: true }] })).streams[0].p) < 1.0001, "and so is what the plan wants straight");
});

test("two waters that meet still do when they wind", () => {
  const streams = [{ kind: "river", p: [[200, -300], [200, 300]] }, { kind: "stream", p: [[-300, 90], [200, 90]] }],
    { streams: [river, brook] } = complete(town({ size: 600, streets: [minor([-300, 0], [300, 0])], zoneAt: () => "meadow", streams }));
  assert.ok(toLine(streamOf(river).p, brook.p.at(-1)).d < 2, "the brook ends beside the river");
  assert.ok(bends(brook.p) > 1.005 && bends(river.p) > 1.003);
});

test("where water would climb over a swell of the ground, a valley is cut for it, and hills stay", () => {
  const swell = (high) => ([x]) => 6 + high * Math.exp(-((x / 60) ** 2)),
    more = { size: 600, streets: [minor([-300, -60], [300, -60])], zoneAt: () => "meadow", streams: [{ kind: "stream", p: [[-300, 100], [300, 100]] }] },
    made = complete(town({ ...more, height: swell(8) })),
    levels = made.streams[0].p.filter(([x]) => Math.abs(x) < 300).map(made.height);
  const climbs = Math.min(...[levels, levels.toReversed()].map((list) => list.reduce(([most, low], h) => [Math.max(most, h - low), Math.min(low, h)], [0, Infinity])[0]));
  assert.ok(climbs < 0.9, `it climbs ${climbs} m`);
  assert.ok(Math.abs(made.height([0, -60]) - 14) < 0.1, "the hill away from the water is as high as before");
  let steep = 0;
  for (let z = 20; z < 180; z++) steep = Math.max(steep, Math.abs(made.height([0, z + 1]) - made.height([0, z])));
  assert.ok(steep < 0.35, `the side of the valley rises ${steep} m on a metre`);
  assert.deepEqual(faults(town({ ...more, height: swell(8) })).filter((text) => /stream/.test(text)), []);
  // A hill of 40 m is a mistake that nobody but the author can mend.
  assert.match(faults(town({ ...more, height: swell(40) })).join("\n"), /stream .*(climb|rise|uphill|higher)/i);
});

test("a town on a block of earth is lowered as a whole, unless the sea holds it", () => {
  const height = ([x]) => 60 + x * 0.05,
    made = complete(town({ height })),
    lows = [-150, 0, 150].map((x) => made.height([x, 100]));
  assert.ok(Math.min(...lows) > 4 && Math.min(...lows) < 9, `${lows}`);
  assert.ok(Math.abs(lows[2] - lows[0] - 15) < 0.01, "its slopes stay");
  const low = ([x]) => LOFTY - 5 + x * 0.01;
  assert.equal(complete(town({ height: low })).height([40, 100]), low([40, 100]));
  assert.equal(complete(plain({ height: () => 60 })).height([100, 100]), 60);
});

test("a ring of streets that touches no other gets a way or two to the closest, off all that stands there", () => {
  const ring = ringOf(40, 30, 100, 80),
    streetsOf = (more) => complete(town({ grid: true, streets: [...cross, ring], ...more })).streets,
    made = streetsOf();
  assert.ok(made.length > 3 && made.length < 6, `${made.length} streets`);
  for (const { kind, p } of made.slice(3)) {
    assert.equal(kind, "minor");
    assert.ok(toLine(ring.p, p[0]).d < 1 && Math.min(...cross.map((o) => toLine(o.p, p.at(-1)).d)) < 1, `${p}`);
    assert.ok(lengthOf(p) <= 75);
  }
  assert.ok(!faults(town({ grid: true, streets: [...cross, ring] })).some((text) => /around|leads to/.test(text)), "nobody gets there");
  // Not through a car park.
  const parking = [rectangle(70, 15, 80, 16)],
    aside = streetsOf({ parking }).slice(3);
  assert.ok(made.slice(3).some(({ p }) => crossesOf(p, [...parking[0], parking[0][0]]).length), "it would be the shortest way");
  assert.ok(aside.length && aside.every(({ p }) => crossesOf(p, [...parking[0], parking[0][0]]).length === 0), "through the car park");
  assert.equal(streetsOf({ streets: [...cross, { ...ring, blind: true }] }).length, 3, "it is alone on purpose");
  assert.equal(streetsOf({ streets: [...cross, ring, minor([70, 0], [70, 30])] }).length, 4, "it has its way already");
  assert.equal(complete(plain({ streets: [...cross, ring] })).streets.length, 3, "a Korean town keeps its streets");
  // One that is too far away is told.
  const far = town({ size: 600, grid: true, streets: [minor([-300, 0], [300, 0]), ringOf(40, 120, 100, 180)], zoneAt: () => "meadow" });
  assert.equal(complete(far).streets.length, 2);
  assert.match(faults(far).join("\n"), /around \[/);
});

test("a chessboard is bent as a whole, so that its junctions, quarters and places stay together", () => {
  const lines = [-200, -100, 0, 100, 200],
    board = lines.flatMap((v) => [minor([-300, v], [300, v]), minor([v, -300], [v, 300])]),
    zoneAt = ([x]) => (x < 100 ? "row" : "farm"),
    plan = town({ size: 600, streets: board, zoneAt, landmarks: [{ kind: "square", x: 50, z: 50 }] }),
    made = complete(plan),
    was = complete({ ...plan, grid: true });
  assert.ok(chessboard(was.streets) > 0.95 && chessboard(made.streets) < chessboard(was.streets) - 0.2, `${chessboard(made.streets)}`);
  assert.ok(made.streets.filter(({ p }) => bends(p) > 1.0015).length > 5);
  // Each of the 25 junctions is where both of its streets are.
  let moved = 0;
  for (const i of lines.keys()) for (const k of lines.keys()) {
    const at = crossesOf(made.streets[2 * i].p, made.streets[2 * k + 1].p);
    assert.equal(at.length, 1, `${lines[k]}, ${lines[i]}`);
    const by = gap(at[0], [lines[k], lines[i]]);
    moved = Math.max(moved, by);
    assert.ok(by < 17.1, `a junction moves ${by} m`);
  }
  assert.ok(moved > 4, `${moved} m`);
  // Around the square nothing does.
  for (const { p } of made.streets) for (const q of p.filter(([x, z]) => Math.abs(x - 50) < 55 && Math.abs(z - 50) < 55 && Math.min(Math.abs(x - 50), Math.abs(z - 50)) < 25)) assert.ok(lines.some((v) => Math.abs(q[0] - v) < 2.5 || Math.abs(q[1] - v) < 2.5), `${q}`);
  // The border of the quarters goes with the street on which it lies.
  const border = made.streets[7].p.filter(([, z]) => Math.abs(z) < 280 && Math.abs(z - 50) > 70); // but at the square
  for (const [x, z] of border) assert.deepEqual([made.zoneAt([x - 3, z]), made.zoneAt([x + 3, z])], ["row", "farm"], `at ${x}, ${z}`);
  assert.deepEqual(was.streets.slice(0, 10).map(({ p }) => p), board.map(({ p }) => p));
  assert.throws(() => complete({ ...plan, gird: true }), /gird/);
  // One that is no chessboard keeps its lines, and so does a Korean town.
  const loose = town({ size: 600, streets: [minor([-300, 0], [300, 0]), minor([-300, -280], [280, 300]), minor([-300, 200], [100, -300]), minor([-120, -300], [40, 300])] });
  assert.deepEqual(complete(loose).streets[0].p, [[-300, 0], [300, 0]]);
  assert.deepEqual(complete(plain({ size: 600, streets: board })).streets[0].p, board[0].p);
});

test("fields have farms of their own at a street, off the houses and all that stands there, unless the plan tells some", () => {
  const more = { size: 600, grid: true, streets: [minor([-300, 0], [300, 0]), minor([0, -300], [0, 300]), ringOf(-80, -80, 80, 80)], zoneAt: ([x, z]) => (Math.max(Math.abs(x), Math.abs(z)) < 80 ? "cottage" : "farm") },
    farmsOf = (extra) => complete(town({ ...more, ...extra })).landmarks.filter(({ kind }) => kind === "farmstead"),
    farms = farmsOf();
  assert.ok(farms.length > 2 && farms.length <= 5, `${farms.length} farms`);
  for (const [i, { x, z, ring }] of farms.entries()) {
    const near = Math.min(...more.streets.map(({ p }) => toLine(p, [x, z]).d));
    assert.ok(Math.max(Math.abs(x), Math.abs(z)) > 80 + 38 && near > 18 && near < 32, `${x}, ${z}, ${near} m from its street`);
    assert.ok(ring.every((q) => more.streets.every(({ p }) => toLine(p, q).d > 5)), "it stands on a street");
    for (const o of farms.slice(0, i)) assert.ok(gap([x, z], [o.x, o.z]) > 119, "two of them side by side");
  }
  assert.deepEqual(faults(town(more)), []);
  const { buildings } = layOut(town(more));
  assert.ok(!buildings.some(({ p }) => farms.some(({ ring }) => inside(ring, middleOf(p)))));
  assert.ok(!complete(town(more)).sites3d.length, "none of them is on the list of places to go to");
  assert.deepEqual(farmsOf({ landmarks: [{ kind: "farmstead", x: 200, z: 30 }] }).map(({ x, z }) => [x, z]), [[200, 30]]);
  assert.equal(farmsOf({ zoneAt: () => "meadow" }).length, 0);
  assert.equal(farmsOf({ height: ([x, z]) => 60 + 0.2 * (x + z) }).length, 0, "a farm on a slope");
  assert.equal(complete(plain({ ...more, theme: undefined })).landmarks.length, 0);
});

test("a large block of houses is divided by lanes, and nobody looks into the window of the house behind", () => {
  const streets = [...cross, ringOf(-140, -140, 140, 140)],
    { streets: made, buildings } = layOut(town({ grid: true, streets, zoneAt: () => "row" }));
  assert.ok(made.length > streets.length + 3, `${made.length} streets`);
  assert.ok(buildings.length > 240, `${buildings.length} houses`);
  // In no direction is anybody far from a house: before, there was a wilderness of 120 m.
  for (let x = -130; x <= 130; x += 10) for (let z = -130; z <= 130; z += 10) assert.ok(buildings.some(({ p }) => gap(middleOf(p), [x, z]) < 42), `nothing around ${x}, ${z}`);
  // Behind the back of a house, half way along it, there are metres of a yard.
  let close = 0;
  for (const { p } of buildings) {
    const [a, b, c, d] = p, // the first two at the street
      back = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2],
      front = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      l = gap(front, back),
      behind = [1, 2, 3].map((m) => [0, 1].map((k) => back[k] + ((back[k] - front[k]) / l) * m)),
      /** Whether the back of another house is there, and not the side of one around the corner. */
      facing = ([, f, g]) => ((g[0] - f[0]) * (back[0] - front[0]) + (g[1] - f[1]) * (back[1] - front[1])) / l / gap(f, g) < -0.7;
    if (buildings.some((o) => o.p !== p && facing(o.p) && behind.some((q) => inside(o.p, q)))) close++;
  }
  assert.ok(close <= buildings.length * 0.02, `${close} of ${buildings.length} houses stand back to back`);
  // Where a block has no room for two rows of deep houses, they are less deep, or stand on one side only.
  const shallow = layOut(town({ grid: true, streets: [...cross, ringOf(20, 30, 140, 61), minor([20, 45], [0, 45])], zoneAt: ([x, z]) => (x > 20 && z > 30 && z < 61 ? "row" : "meadow") })).buildings.map(({ p }) => boxOf(p)).filter(([a, b]) => a > 36 && b < 124), // but at the ends
    yards = shallow.flatMap(([a, b, , north]) => shallow.filter(([c, d, south]) => south > north && Math.min(b, d) - Math.max(a, c) > 1).map(([, , south]) => south - north));
  assert.ok(shallow.length > 8 && yards.length > 1 && Math.min(...yards) > 4.4, `${shallow.length} houses, ${Math.min(...yards)} m between their backs`);
  // A small block gets no lane.
  const small = layOut(town({ grid: true, streets: [...cross, ringOf(30, 30, 90, 80), minor([60, 0], [60, 30])], zoneAt: ([x, z]) => (x > 30 && x < 90 && z > 30 && z < 80 ? "row" : "meadow") }));
  assert.ok(!small.streets.some(({ p }) => { const [x0, x1, z0, z1] = boxOf(p); return x0 > 28 && x1 < 92 && z0 > 28 && z1 < 82 && x1 - x0 < 59; }), "a lane in a small block");
});

test("no bank of sand lies before a quay", () => {
  const river = streamOf({ kind: "river", w: 24, p: [[-300, 0], [300, 0]] }),
    narrow = (ring) => ring.filter(([x, z]) => Math.abs(x) < 60 && Math.abs(z) < 11).length,
    quays = [-60, -30, 0, 30, 60].map((x) => [x, 14]);
  assert.ok(narrow(shoresOf(river)) > 0, "this river has sand there");
  assert.equal(narrow(shoresOf(river, quays)), 0);
  assert.ok(Math.abs(areaOf(shoresOf(river, quays))) > Math.abs(areaOf(shoresOf(river))));
  // Of a whole town only that sand is another: this river winds already, so that it stays where it is.
  const p = [[-300, 0], [-200, 60], [-100, 0], [0, -60], [100, 0], [200, 60], [300, 0]],
    groundOf = (more) => filesOf(town({ size: 600, streets: [minor([-300, 200], [300, 200])], zoneAt: () => "meadow", streams: [{ kind: "river", w: 24, p }], ...more })).region.areas.data,
    pier = { quays: [[8, [[-110, 18], [-60, -12], [0, -46], [60, -20]]]] };
  assert.notEqual(groundOf(pier), groundOf({}));
  assert.equal(groundOf({ ...pier, theme: undefined }), groundOf({ theme: undefined }), "a Korean river keeps its sand");
});

test("houses of two alike quarters in one block are no fault, and houses among fields are", () => {
  const told = (a, b) => faults(town({ grid: true, streets: [...cross, ringOf(-140, -140, 140, 140)], zoneAt: ([x, z]) => ((Math.floor(x / 18) + Math.floor(z / 18)) % 2 ? a : b) })).filter((text) => /is all "/.test(text)).length;
  assert.equal(told("row", "cottage"), 0);
  assert.equal(told("burgher", "row"), 0);
  assert.equal(told("meadow", "farm"), 0);
  assert.ok(told("row", "wood") > 0);
});

/** Two of each street of a chessboard of 100 m, in a town of 600 m. */
const board = [-200, -100, 0, 100, 200].flatMap((v) => [minor([-300, v], [300, v]), minor([v, -300], [v, 300])]);

test("a crossroads is no chessboard, and a street of a bent town is as busy as it was told to be", () => {
  assert.equal(chessboard([minor([-300, 0], [300, 0])]), 0);
  assert.equal(chessboard(cross), 0);
  assert.equal(chessboard([...cross, minor([-150, 60], [150, 60])]), 0);
  assert.ok(chessboard([...cross, minor([-150, 60], [150, 60]), minor([-60, -150], [-60, 150]), minor([60, -150], [60, 150])]) > 0.99);
  const shops = (streets) => {
    const { buildings } = layOut(town({ size: 600, zoneAt: ([x, z]) => (Math.max(Math.abs(x), Math.abs(z)) < 200 ? "row" : "meadow"), streets }));
    return buildings.filter(({ type }) => type === 2).length / buildings.length;
  };
  const [straight, plainly] = [shops(board), shops(board.map(({ straight: _, ...street }) => street))];
  assert.ok(straight > 0.15 && plainly < 0.1, `${straight} and ${plainly} of the houses have a shop`);
});

test("what lies beside a bent street moves with it, or holds it where it is", () => {
  const of = (more) => town({ size: 600, zoneAt: () => "meadow", streets: board, ...more }),
    way = complete(of({ paths: [[[-300, 110], [300, 110]]] })),
    fence = complete(of({ fences: [[[-300, 50], [300, 50]]] })).fences[0];
  let least = Infinity;
  for (let s = 0; s < lengthOf(way.paths[0]); s += 4) least = Math.min(least, ...way.streets.filter(({ p }) => Math.abs(p[0][0] - p.at(-1)[0]) > 300).map(({ p }) => toLine(p, along(way.paths[0], s)).d));
  assert.ok(least > 6, `the path comes within ${least} m of the middle of a street`);
  assert.ok(Math.max(...fence.map(([, z]) => Math.abs(z - 50))) > 3, "a fence stays behind");
  // A street along a brook stays beside it.
  const brook = { kind: "stream", p: [[-300, 118], [-150, 124], [0, 116], [150, 124], [300, 118]] };
  for (const { p } of complete(of({ streams: [brook] })).streets) if (p.every(([, z]) => z > 85 && z < 115)) assert.ok(p.every(([, z]) => Math.abs(z - 100) < 1.5), "a street moves towards the brook");
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const more of [
    { ranges: [rectangle(-150, -150, 60, 80)] },
    { powerLines: [{ p: [[-330, -91], [-150, -91], [150, -91], [330, -91]] }] },
    { cableCars: [{ p: [[-150, -82], [-150, 82]] }] },
    { streams: [{ kind: "stream", p: [[-300, 50], [-100, 60], [0, 40], [100, 60], [300, 50]] }] },
    { parking: [rectangle(-150, -150, 60, 70)] },
  ]) {
    const [before, after] = [true, false].map((grid) => faults(of({ ...more, seed, grid })).map((text) => text.replaceAll(/-?\d+(\.\d+)?/g, "")));
    assert.deepEqual(after, before, `${Object.keys(more)} with the seed ${seed}`);
  }
});

test("no farm stands on what the plan tells, nor close to another place", () => {
  const more = { size: 600, grid: true, streets: [minor([-300, 0], [300, 0]), minor([0, -300], [0, 300])], zoneAt: () => "farm" },
    free = complete(town(more)).landmarks;
  assert.ok(free.length > 2);
  const [{ x, z }] = free;
  for (const own of [{ powerLines: [{ p: [[x - 200, z], [x, z], [x + 200, z]] }] }, { ranges: [rectangle(x, z, 60, 80)] }, { parking: [rectangle(x, z, 40, 40)] }, { cableCars: [{ p: [[x, z], [x, z > 0 ? z - 200 : z + 200]] }] }, { landmarks: [{ kind: "windmill", x: x + (x > 0 ? 24 : -24), z: z + (z > 0 ? 24 : -24) }] }]) {
    const farms = complete(town({ ...more, ...own })).landmarks.filter(({ kind }) => kind === "farmstead");
    assert.ok(farms.length && farms.every((farm) => gap([farm.x, farm.z], [x, z]) > 12), `${Object.keys(own)}: ${JSON.stringify(farms.map((farm) => [farm.x, farm.z]))}`);
  }
});

test("no valley is dug that is not needed, nor for water in a pipe, nor below what has to stay level", () => {
  const more = { size: 600, grid: true, streets: [minor([-300, -120], [300, -120]), minor([0, -300], [0, 300])], zoneAt: () => "meadow" },
    swell = (high) => ([x]) => 5 + high * Math.exp(-((x / 40) ** 2)),
    stream = { kind: "stream", p: [[-300, 20], [300, 50]] };
  assert.deepEqual(faults(town({ ...more, height: swell(1.8), streams: [stream] })), []);
  assert.ok(Math.abs(complete(town({ ...more, height: swell(1.8), streams: [stream] })).height([0, 35]) - 6.8) < 0.05, "a small swell stays");
  // Where one is dug, no street gets too steep by it.
  assert.deepEqual(faults(town({ ...more, height: swell(7), streams: [stream] })), []);
  const pipe = complete(town({ ...more, height: swell(2.2), streams: [{ ...stream, deep: 0 }] }));
  assert.ok(Math.abs(pipe.height([0, 35]) - 7.2) < 0.01 && bends(pipe.streams[0].p) < 1.0001);
  const keep = rectangle(40, 80, 50, 30),
    hall = complete(town({ ...more, height: swell(9), streams: [stream], sites: [{ name: "마당", keep, buildings: [] }] }));
  for (const q of keep) assert.ok(Math.abs(hall.height(q) - swell(9)(q)) < 0.6, "the ground of a site is tilted");
});

test("only a ring gets a way, and one that is gentle", () => {
  const count = (streets, more) => complete(town({ size: 600, grid: true, zoneAt: () => "meadow", streets: [minor([-300, 0], [300, 0]), minor([0, -300], [0, 300]), ...streets], ...more })).streets.length - 2 - streets.length;
  assert.equal(count([minor([60, 40], [60, 100])]), 0, "a lone street");
  assert.equal(count([minor([20, 20], [20, 22])]), 0, "hardly a street");
  assert.ok(count([ringOf(40, 30, 100, 80)]) > 0);
  assert.equal(count([ringOf(40, 30, 100, 80)], { underpasses: [{ kind: "minor", p: [[0, 60], [40, 60]] }] }), 0, "an underpass leads there");
  assert.equal(count([ringOf(40, 60, 100, 110)], { height: ([x, z]) => 6 + Math.max(0, Math.min(x, z)) * 0.4 }), 0, "up a wall");
  layOut(town({ size: 600, streets: [minor([-300, 0], [300, 0]), minor([0, -300], [0, 300]), minor([20, 20], [20, 22])] }));
  assert.throws(() => complete(town({ grid: "no" })), /`grid` is true or left out/);
});

test("a square that is told too large fits its block, one between farms still lies in the open, and nobody steps onto a path", () => {
  const streets = [...cross, ringOf(20, 20, 90, 64), minor([0, 40], [20, 40])],
    of = (landmarks, more) => complete(town({ grid: true, zoneAt: () => "meadow", streets, landmarks, ...more })),
    [square] = of([{ kind: "square", x: 55, z: 42, wide: 80, deep: 60 }]).landmarks;
  assert.ok(square.wide <= 70 && square.deep <= 44 && square.wide > 40 && square.deep > 24, `${square.wide} by ${square.deep}`);
  assert.ok(square.ring.every(([x, z]) => x > 20 && x < 90 && z > 20 && z < 64));
  const farms = [[112, 42], [36, 86], [74, 86]].map(([x, z]) => ({ kind: "farmstead", x, z })),
    open = town({ size: 600, grid: true, zoneAt: () => "meadow", streets: [minor([-300, 0], [300, 0]), minor([0, -300], [0, 300]), ...streets.slice(2)], landmarks: [{ kind: "square", x: 55, z: 42 }, ...farms] });
  assert.match(faults(open).join("\n"), /The square at \[55, 42\] has houses on/);
  const path = [[14, 0], [14, 150]],
    [hall] = of([{ kind: "townhall", x: 8, z: 100 }], { streets: cross, paths: [path] }).landmarks;
  assert.ok(hall.x > 8 && !(Math.min(...hall.ring.map(([x]) => x)) < 11 && Math.max(...hall.ring.map(([x]) => x)) > 17), `${hall.x}: it steps from the street onto a path`);
  assert.ok(of([{ kind: "townhall", x: 8, z: 100 }], { streets: cross }).landmarks[0].x > 8);
});

test("a town at the sea keeps its height, and a second way leads out of a ring on another side", () => {
  const sea = [[-150, 60], [150, 60], [150, 150], [-150, 150]];
  assert.equal(complete(town({ sea, shore: sea.slice(0, 2), streets: [cross[0], minor([0, -150], [0, 55])], height: () => 40 })).height([0, -100]), 40);
  const ways = complete(town({ size: 600, grid: true, zoneAt: () => "meadow", streets: [minor([-300, 0], [300, 0]), minor([-300, 130], [300, 130]), ringOf(-40, 40, 40, 90)] })).streets.slice(3).map(({ p }) => Math.sign(p.at(-1)[1] - p[0][1]));
  assert.deepEqual(ways.sort(), [-1, 1]);
});

test("water runs straight at the edge of the town, so that no lane beside it ends in its bank", () => {
  for (const [a, b] of [[20, 50], [30, 30], [-20, 25]]) {
    const plan = town({ size: 600, streets: [minor([-300, -120], [300, -120]), minor([0, -300], [0, 300])], streams: [{ kind: "river", p: [[-300, a], [300, b]] }] });
    assert.deepEqual(faults(plan).filter((text) => /bank of a stream/.test(text)), []);
    const { p } = streamOf(complete(plan).streams[0]);
    for (const q of p.filter(([x]) => Math.abs(x) > 272 && Math.abs(x) < 300)) assert.ok(Math.abs(q[1] - (a + ((b - a) * (q[0] + 300)) / 600)) < 0.6, `it bends at ${q}`);
  }
});

test("no way to a ring leads over a hump, and no valley tilts a pitch", () => {
  const hump = { streets: [...cross, ringOf(40, 40, 90, 90)], height: ([x, z]) => 4 + 7 * Math.exp(-(((x - 65) / 60) ** 2) - ((z - 20) / 7) ** 2) };
  for (const { p } of complete(town(hump)).streets.slice(3)) assert.ok(p.every(([x, z]) => z > 38 || x < 38), `a way over the hump at ${p}`);
  const swell = { streams: [{ kind: "stream", p: [[-150, 60], [150, 60]] }], height: ([x]) => 3 + 6 * Math.exp(-(((x - 70) / 40) ** 2)) },
    at = (more) => complete(town({ ...swell, ...more })).height([70, 86]);
  const pitches = [[70, 92, "soccer", 40, 26, 0]];
  assert.ok(at({}) < 8.5, "a valley is cut there");
  assert.ok(Math.abs(at({ pitches }) - swell.height([70])) < 0.05, "and none beside a pitch");
});
