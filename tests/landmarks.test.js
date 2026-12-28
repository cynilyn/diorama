// The `landmarks` of a plan: where they stand, how they face, the ground below them, and what is drawn.
import assert from "node:assert/strict";
import test from "node:test";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example, plain } from "./examples.mjs";

registerTown(example("markenau")); // the last one wins
const { furnish, landmarkSites } = await import("#engine/european-landmarks.js"),
  { LANDMARKS, onMap, outlineOf } = await import("#engine/landmark-kinds.js"),
  { sites } = await import("#engine/town-sites.js"),
  { complete, filesOf, layOut } = await import("#maker/town.mjs"),
  { faultsOf } = await import("#maker/faults.mjs"),
  { forEngine, vinesIn } = await import("#maker/landmarks.mjs"),
  { areaOf, boxOf, gap, inside, middleOf, rectangle, toLine } = await import("#maker/geometry.mjs"),
  { plan } = await import("./towns/markenau/plan.mjs");

const ring = (x0, z0, x1, z1) => ({ kind: "minor", straight: true, p: [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]] }),
  cross = [{ kind: "minor", straight: true, p: [[-150, 0], [150, 0]] }, { kind: "minor", straight: true, p: [[0, -150], [0, 150]] }],
  // As drawn, with a ruler: what bends a chessboard has tests of its own in countryside.test.js.
  town = (landmarks, more = {}) => plain({ theme: "european", grid: true, zoneAt: () => "cottage", streets: cross, landmarks, ...more }),
  settled = (landmarks, more) => complete(town(landmarks, more)),
  faults = (landmarks, more) => {
    const own = town(landmarks, more);
    return faultsOf(complete(own), layOut(own));
  };
/** What a model draws, as { kind, args } in metres around its place. */
function drawn(site) {
  const list = [],
    pen = new Proxy({}, { get: (_, kind) => (kind === "at" ? () => pen : (...args) => list.push({ kind, args })) });
  site.draw(pen);
  return list;
}

test("landmarks that mean nothing are refused with what they may be", () => {
  const refused = (landmark, why, more) => assert.throws(() => settled([landmark], more), why);
  refused({ kind: "church", x: 50, z: 50 }, /those of an old European town/, { theme: undefined });
  refused({ kind: "cathedral", x: 50, z: 50 }, /kind "cathedral".*"square", "townhall", "church"/);
  refused({ kind: "toString", x: 50, z: 50 }, /kind "toString"/);
  refused({ kind: "church" }, /takes `x` and `z`/);
  refused({ kind: "church", x: 50, z: 50, look: "gothic" }, /"gothic" is no look of a church.*"spire", "onion", "stone"/);
  refused({ kind: "castle", x: 50, z: 50, look: "red" }, /A castle has no `look`/);
  refused({ kind: "church", x: 50, z: 50, wide: 30 }, /Only a square has a `wide`.*53 by 24/);
  refused({ kind: "church", x: 50, z: 50, ring: [] }, /Only a vineyard has a `ring`/);
  refused({ kind: "church", x: 50, z: 50, turn: "north" }, /0 south, 90 east/);
  refused({ kind: "square", x: 50, z: 50, wide: 12 }, /18 to 90/);
  refused({ kind: "vineyard", x: 50, z: 50 }, /takes a `ring`/);
  refused({ kind: "church", x: 50, z: 50, height: 3 }, /`height`, which means nothing/);
  assert.equal("landmarks" in filesOf(plain()).config, false, "a town without any does not name them");
});

test("a square fills the ground between its streets, straight or askew, and its block is paved", () => {
  const streets = [...cross, ring(40, 30, 100, 80)],
    [square] = settled([{ kind: "square", x: 66, z: 50 }], { streets }).landmarks;
  assert.ok(Math.abs(square.x - 70) < 1 && Math.abs(square.z - 55) < 1, "its middle moves to that of the block");
  // A street of 6 m and a pavement of 2 m lie on each side.
  assert.ok(Math.abs(square.wide - 50) <= 1 && Math.abs(square.deep - 40) <= 1, `${square.wide} by ${square.deep}`);
  const all = complete(plan),
    askew = all.landmarks[0];
  assert.ok(askew.turn > 10 && askew.turn < 20 && askew.wide > 55 && askew.deep > 36);
  assert.equal(all.zoneAt([askew.x + 25, askew.z]), "station");
  assert.equal(all.zoneAt([-100, 100]), "burgher");
  // One of a size of its own that leaves much of the block free changes no zone.
  assert.equal(settled([{ kind: "square", x: 70, z: 55, wide: 20, deep: 20 }], { streets }).zoneAt([70, 55]), "cottage");
  assert.match(faults([{ kind: "square", x: 50, z: 45 }], { streets: [...cross, ring(40, 35, 60, 55)] }).join(), /square at \[50, 45\] has only 10 by 10 m between the streets/);
});

test("a landmark looks at the square or the street before it, and says where it fits if it does not", () => {
  const face = ({ kind, turn = 0 }) => (turn + LANDMARKS[kind].looks) % 360,
    at = (x, z, more) => face(settled([{ kind: "townhall", x, z }], more).landmarks[0]);
  assert.deepEqual([[60, 14], [60, -14], [14, 60], [-14, 60]].map((q) => at(...q)), [180, 0, 270, 90]);
  assert.equal(face(settled([{ kind: "townhall", x: 60, z: 14, turn: 90 }]).landmarks[0]), 90, "as it is told");
  // The church is longer than wide, and so looks along where it has room.
  const [church] = settled([{ kind: "church", x: 60, z: 40 }]).landmarks;
  assert.ok([0, 180].includes(face(church)) || inside(outlineOf(church), [80, 40]));
  const around = [...cross, ring(40, 30, 100, 80)],
    hall = settled([{ kind: "square", x: 70, z: 55 }, { kind: "townhall", x: 70, z: 94 }], { streets: [...around, { kind: "minor", straight: true, p: [[0, 106], [150, 106]] }] }).landmarks[1];
  assert.equal(face(hall), 180, "a square comes before a street that is closer");
  assert.deepEqual(faults([{ kind: "castle", x: 70, z: 70 }]), []);
  const [text] = faults([{ kind: "castle", x: 6, z: 70 }]),
    [, x, z] = /The castle at \[6, 70\] takes 48 by 44 m, but meets a street \(minor\)\. It fits at \[(-?\d+), (-?\d+)\]/.exec(text) ?? assert.fail(text);
  assert.deepEqual(faults([{ kind: "castle", x: +x, z: +z }]), [], "it does fit there");
  // One that only a few metres are wrong with moves by itself, as far as it has to and into nothing else.
  const pitch = [90, 70, "soccer", 30, 60, 0];
  for (const [told, more] of [[{ kind: "castle", x: 20, z: 70 }], [{ kind: "townhall", x: 70, z: 70 }, { pitches: [pitch] }]]) {
    const [moved] = settled([told], more).landmarks,
      by = gap([moved.x, moved.z], [told.x, told.z]);
    assert.ok(by > 1 && by < 17, `the ${told.kind} moves ${by} m`);
    assert.deepEqual(faults([told], more), []);
    assert.ok(moved.ring.every((q) => q[0] > 3 && !(more && inside(rectangle(90, 70, 30, 60), q))), "off the street and the pitch");
  }
  assert.match(faults([{ kind: "church", x: 70, z: 70 }, { kind: "castle", x: 70, z: 70 }]).join(), /meets the (castle|church)/);
  assert.match(faults([{ kind: "crane", x: 60, z: 60 }]).join(), /crane at \[60, 60\] has no water below its arm/);
  assert.match(faults([{ kind: "vineyard", ring: rectangle(60, 60, 8, 8) }]).join(), /no room for a line of vines/);
});

test("the ground below a landmark is level and goes over into the slope, and nothing else moves", () => {
  const height = ([x]) => 0.12 * x,
    { height: made, landmarks: [{ ring: outline }] } = settled([{ kind: "castle", x: 70, z: 70 }], { height }),
    inner = [[70, 70], [50, 52], [92, 90]].map(made);
  assert.ok(inner.every((h) => Math.abs(h - 0.12 * 70) < 0.05), `${inner}`);
  for (const q of [[-60, 60], [70, -90], [10, 120]]) assert.equal(made(q), height(q));
  let steep = 0;
  for (let z = 30; z < 120; z += 5) for (let x = 10; x < 140; x++) steep = Math.max(steep, Math.abs(made([x + 1, z]) - made([x, z])));
  assert.ok(steep < 0.5, `a step of ${steep} m`);
  assert.ok(outline.length === 4 && Math.abs(areaOf(outline)) > 2000);
  assert.ok(!layOut(town([{ kind: "castle", x: 70, z: 70 }])).buildings.some(({ p }) => p.some((q) => inside(outline, q))), "a house within the walls");
});

test("streets beside level ground stay passable, and water and hills keep their height", () => {
  const height = ([x]) => 20 + 0.07 * x,
    streets = [...cross, ring(40, 30, 100, 80)];
  assert.deepEqual(faults([{ kind: "square", x: 70, z: 55 }], { streets, height }).filter((text) => /climbs/.test(text)), []);
  // On a steep slope the whole ground is raised or lowered, so that the street beside it need not make up for all of it.
  const steep = ([x]) => 40 + 0.2 * x,
    beside = { streets: [...cross, { kind: "minor", straight: true, p: [[0, 96], [150, 96]] }], height: steep },
    castle = [{ kind: "castle", x: 70, z: 70 }];
  assert.deepEqual(faults(castle, beside).filter((text) => /climbs/.test(text)), []);
  const { height: moved, landmarks: [{ ring: walls }] } = complete(town(castle, beside)),
    levels = [[70, 70], ...walls.map(([x, z]) => [70 + (x - 70) * 0.99, 70 + (z - 70) * 0.99])].map(moved);
  assert.ok(Math.max(...levels) - Math.min(...levels) < 0.05, `the castle is tilted by ${Math.max(...levels) - Math.min(...levels)} m`);
  // Beside water it has to stay, and then the fault names the landmark, not the street alone.
  assert.match(faults(castle, { ...beside, streams: [{ kind: "stream", p: [[-150, 36], [150, 36]] }] }).join(), /climbs by .* made level for the castle at \[70, 70\]/);
  // A river beside a castle on a slope.
  const streams = [{ kind: "river", w: 12, deep: 2, p: [[-150, 110], [150, 110]] }],
    slope = ([, z]) => 30 - 0.15 * z,
    { height: made, streams: [{ p: bed }] } = settled([{ kind: "castle", x: 70, z: 75 }], { height: slope, streams });
  for (const q of bed.filter(([x]) => x > 40 && x < 110)) assert.ok(made(q) < slope(q) + 0.01 && made(q) > slope(q) - 1.5, `the river is lifted at ${q}`);
  // A chapel on level ground stays level beside a castle on a slope, and is not blamed for it.
  const edge = ([x]) => 6 + Math.max(0, x - 60) * 0.3,
    pair = [{ kind: "castle", x: 105, z: 70, turn: 0 }, { kind: "chapel", x: 45, z: 70, turn: 0 }],
    { height: both, landmarks: [, chapel] } = settled(pair, { height: edge });
  for (const q of [[45, 70], ...chapel.ring]) assert.ok(Math.abs(both(q) - 6) < 0.05, `the floor of the chapel is at ${both(q)}`);
  const blamed = faults([{ kind: "castle", x: 114, z: 70 }, { kind: "chapel", x: 50, z: 20 }], { streets: [...cross, { kind: "minor", straight: true, p: [[70, 0], [70, 150]] }], height: ([x]) => 6 + Math.max(0, x - 60) * 0.2 });
  assert.ok(!blamed.some((text) => /made level for the chapel/.test(text)), blamed.join("\n"));
  // A round hill does not get steeper than it was by more than a tenth or so.
  const hill = ([x, z]) => 40 * Math.exp(-(((x - 70) / 100) ** 2) - ((z - 70) / 80) ** 2),
    top = settled([{ kind: "castle", x: 70, z: 70 }], { height: hill }).height,
    most = (h) => Math.max(...Array.from({ length: 70 }, (_, k) => Math.abs(h([70, 94 + k]) - h([70, 95 + k]))));
  assert.ok(most(top) < most(hill) + 0.15, `${most(top)} and ${most(hill)}`);
});

test("vines leave room for what stands among them, and end with the town", () => {
  const field = { kind: "vineyard", ring: rectangle(75, 75, 120, 110) },
    of = (landmarks, more) => settled(landmarks, more).landmarks.find(({ kind }) => kind === "vineyard").rows.flat(),
    [chapel] = settled([{ kind: "chapel", x: 75, z: 75 }]).landmarks;
  assert.ok(of([field]).some((q) => inside(chapel.ring, q)));
  const around = of([field, { kind: "chapel", x: 75, z: 75 }]);
  assert.ok(around.length > 200 && !around.some((q) => inside(chapel.ring, q)), "vines in the chapel");
  const pitch = [75, 75, "soccer", 40, 30, 0];
  assert.ok(!of([field], { pitches: [pitch] }).some((q) => inside(rectangle(75, 75, 40, 30), q)), "vines on a pitch");
  const two = settled([field, { kind: "vineyard", ring: rectangle(110, 75, 60, 60) }]).landmarks;
  assert.ok(!two[1].rows.flat().some((q) => inside(two[0].ring, q)), "one vineyard in another");
  assert.match(faults([{ kind: "vineyard", ring: rectangle(140, 75, 60, 60) }]).join(), /vineyard around \[140, 75\] reaches beyond the town, which ends 150 m/);
});

test("a landmark meets whatever takes room, and the place that is told instead is a good one", () => {
  const meets = (more, what, landmark = { kind: "townhall", x: 70, z: 70 }) => assert.match(faults([landmark], more).join("\n"), what);
  meets({ pitches: [[70, 70, "soccer", 40, 30, 0]] }, /townhall at \[70, 70\] .* meets a pitch/);
  meets({ playgrounds: [[70, 70], [54, 70], [86, 70], [70, 54], [70, 86], [56, 56], [84, 84], [56, 84], [84, 56]] }, /meets a playground/);
  meets({ parking: [rectangle(70, 70, 60, 60)] }, /meets a car park/);
  // A path goes around it by itself.
  assert.doesNotMatch(faults([{ kind: "townhall", x: 70, z: 70 }], { paths: [[[0, 70], [140, 70]]] }).join(), /runs through/);
  // The way it faces is found anew there.
  for (const kind of ["church", "chapel", "townhall", "windmill"]) for (const q of [[34, 60], [60, 32], [-32, -44], [36, 36]]) {
    const more = { parking: [rectangle(...q, 56, 56)] },
      text = faults([{ kind, x: q[0], z: q[1] }], more).find((one) => /It fits at/.test(one)) ?? assert.fail(`${kind} at ${q}`),
      [, x, z] = /It fits at \[(-?\d+), (-?\d+)\]/.exec(text);
    assert.deepEqual(faults([{ kind, x: +x, z: +z }], more).filter((one) => /fits|room/.test(one)), [], `${kind} at ${q}`);
    // One at a street steps aside by itself instead.
    assert.deepEqual(faults([{ kind, x: q[0] > 0 ? 6 : -6, z: q[1] }]).filter((one) => /fits|room/.test(one)), [], `${kind} at the street`);
  }
  // Nor does a path run through it there.
  const lead = { streets: [...cross, { kind: "minor", p: [[-150, 62], [150, 62]] }], paths: [[[70, 0], [70, 62]]] },
    aside = /It fits at \[(-?\d+), (-?\d+)\]/.exec(faults([{ kind: "castle", x: 81, z: -4 }], lead).join("\n"));
  if (aside) assert.deepEqual(faults([{ kind: "castle", x: +aside[1], z: +aside[2] }], lead).filter((one) => /castle/.test(one)), []);
  const streams = [{ kind: "river", w: 12, deep: 2, p: [[-150, 110], [150, 110]] }];
  assert.deepEqual(faults([{ kind: "crane", x: 70, z: 98.5 }], { streams }).filter((one) => /crane/.test(one)), []);
  meets({ streams }, /crane at \[70, 58\] has no water below its arm\. Put it 4 to 6 m/, { kind: "crane", x: 70, z: 58 });
  assert.deepEqual(faults([{ kind: "crane", x: 70, z: 85 }], { streams }).filter((one) => /crane/.test(one)), [], "it goes to the edge of the water");
  assert.deepEqual(faults([{ kind: "crane", x: 70, z: 106 }], { streams }).filter((one) => /crane/.test(one)), [], "it steps ashore");
  meets({ streams: [{ ...streams[0], w: 60 }] }, /crane at \[70, 110\] .* meets the water\. It fits at/, { kind: "crane", x: 70, z: 110 });
});

test("a square with one side told lies in the middle of its block along the other, and one on a street says so", () => {
  const streets = [...cross, ring(40, 30, 100, 80)],
    [square] = settled([{ kind: "square", x: 70, z: 45, wide: 40 }], { streets }).landmarks;
  assert.ok(square.wide === 40 && Math.abs(square.x - 70) < 1 && Math.abs(square.z - 55) < 1 && Math.abs(square.deep - 40) <= 1, JSON.stringify([square.x, square.z, square.deep]));
  assert.match(faults([{ kind: "square", x: 100, z: 55 }], { streets }).join(), /square at \[100, 55\] has its middle on a street \(minor\)/);
  assert.match(faults([{ kind: "square", x: 500, z: 70 }], { streets }).join(), /square at \[500, 70\] lies beyond the town, which ends 150 m/);
  // One in the open is as large as it may be, and leaves the rest of its block to houses.
  assert.equal(settled([{ kind: "square", x: 75, z: 75 }]).zoneAt([75, 140]), "cottage");
});

test("what is Korean is told in a European town, and only there", () => {
  const told = (more) => faults([], more).filter((text) => /Korean/.test(text));
  // Zones of Korean houses become those of Europe that are most like them.
  assert.deepEqual(told({ zoneAt: ([x]) => (x < 0 ? "villa" : "cottage") }).filter((text) => /zoneAt/.test(text)), []);
  const zones = new Set(layOut(complete(plain({ theme: "european", zoneAt: ([x]) => (x < 0 ? "waterfront" : "village") }))).areas.map(({ zone }) => zone));
  assert.ok(zones.has("burgher") && zones.has("cottage") && !zones.has("waterfront") && !zones.has("village"), [...zones].join());
  assert.match(told({ areas: [{ kind: "cemetery", ring: rectangle(70, 70, 40, 40) }] }).join(), /cemetery at \[70, 70\] would have the mounds of Korean graves/);
  assert.deepEqual(told({}), []);
  assert.deepEqual(told({ theme: undefined, landmarks: [], zoneAt: () => "villa" }), []);
});

test("vines lie at one height each, apart from another, off the ways, and also on level ground", () => {
  const hill = ([x, z]) => 30 * Math.exp(-((x / 70) ** 2) - ((z / 60) ** 2)),
    field = [[-50, 20], [40, 24], [60, 80], [-60, 84]],
    way = { line: [[0, 0], [5, 100]], reach: 1 },
    { rows, hut } = vinesIn(field, hill, [way]);
  assert.ok(rows.length > 25 && rows.flat().length > 200, `${rows.length} lines`);
  for (const [i, row] of rows.entries()) {
    const heights = row.map(hill);
    assert.ok(Math.max(...heights) - Math.min(...heights) < 1.6, `line ${i} climbs ${Math.max(...heights) - Math.min(...heights)} m`);
    for (const q of row) {
      assert.ok(inside(field, q) && toLine(way.line, q).d > 3 && gap(q, hut) > 4.9);
      for (const other of rows.slice(0, i)) assert.ok(toLine(other, q).d > 1.7, `two lines meet at ${q}`);
    }
  }
  const flat = vinesIn(rectangle(0, 0, 80, 40), () => 5);
  assert.ok(flat.rows.length > 10 && flat.rows.every((row) => row.every(([, z]) => Math.abs(z - row[0][1]) < 0.2)), "along the longer side");
});

test("each landmark is drawn within its outline whichever way it looks, and its lamps have lanterns", () => {
  for (const [kind, { look: looks = [undefined], asked, wide }] of Object.entries(LANDMARKS)) {
    const look = asked ? [undefined, ...looks] : looks;
    if (!wide || kind === "cargo") continue; // the heaps of cargo have a test of their own
    for (const one of look) for (const turn of [0, 90, 200]) {
      const landmark = { kind, x: 30, z: -20, turn, look: one },
        [site] = landmarkSites([landmark]),
        list = drawn(site),
        outline = outlineOf(landmark, kind === "crane" ? 8 : 1.5), // the arm of a crane hangs over the water
        heads = list.filter(({ kind: part, args: [, y, , w, , , , , , lit] }) => part === "box" && lit === true && w === 0.34 && Math.abs(y - 3.6) < 0.5).map(({ args: [x, , z] }) => [x, z]);
      assert.ok(list.length > 20, `${kind}: ${list.length}`);
      for (const { kind: part, args } of list) {
        const places = part === "ridge" ? args[0].map(([x, , z]) => [x, z]) : [[args[0], args[2]]];
        assert.ok(args.flat(3).every((n) => typeof n !== "number" || Number.isFinite(n)), `${kind}: ${part} ${args}`);
        for (const [x, z] of places) assert.ok(inside(outline, [x + 30, z - 20]), `${kind} turned by ${turn}: ${part} at ${x}, ${z}`);
      }
      // Before Christmas a fir and cords of lamps shine as well.
      const lights = one === "christmas" ? list.filter(({ kind: part, args }) => part === "box" && args[9] === true).map(({ args: [x, , z] }) => [x, z]) : heads;
      if (one === "christmas") assert.ok(site.lamps.length > heads.length);
      else assert.equal(heads.length, site.lamps.length, `${kind}: ${heads.length} lanterns and light of ${site.lamps.length}`);
      for (const q of site.lamps) assert.ok(lights.some((o) => gap(o, q) < (one === "christmas" ? 1.2 : 0.1)), `${kind}: light without a lantern at ${q}`);
      assert.equal(Boolean(site.lot), turn % 90 !== 0);
    }
  }
  // South of a model comes to the east with a quarter turn, as its yaw does.
  assert.deepEqual(onMap({ kind: "castle", turn: 90 }, [0, 10]).map(Math.round), [10, 0]);
});

test("a square of any size has room between its things, and a tram gets through", () => {
  const count = (o, kind) => furnish(o).filter((thing) => thing.kind === kind).length,
    usual = furnish({ wide: 53, deep: 41 });
  assert.deepEqual(["lantern", "stall", "cab", "table", "tree", "bench"].map((kind) => count({ wide: 53, deep: 41 }, kind)), [6, 6, 3, 18, 8, 2], "all of it on one of the usual size");
  const line = Array.from({ length: 60 }, (_, i) => [-45 + i * 1.5, 11]);
  for (const [wide, deep] of [[18, 18], [26, 20], [34, 30], [53, 41], [70, 44], [90, 90]])
    for (const tram of [[], line]) {
      const things = furnish({ wide, deep, tram });
      assert.ok(things.length > (tram.length ? 2 : 6), `${things.length} things on ${wide} by ${deep} m`);
      for (const [i, { kind, at }] of things.entries()) {
        assert.ok(Math.abs(at[0]) < wide / 2 && Math.abs(at[1]) < deep / 2, `${kind} beyond the square`);
        assert.ok(gap(at, [0, 0]) > 5, `${kind} in the fountain`);
        assert.ok(tram.every((q) => gap(at, q) > 2.6), `${kind} on the rails`);
        for (const other of things.slice(0, i)) assert.ok(gap(at, other.at) > 0.4, `${kind} in a ${other.kind}`);
      }
    }
  assert.ok(count({ wide: 90, deep: 70 }, "stall") > 9 && count({ wide: 90, deep: 70 }, "tree") > 16);
  assert.ok(usual.length > 50);
});

test("Markenau has no fault, a shortcut to each landmark, and each of them in the engine", () => {
  const all = complete(plan);
  assert.equal(sites.length, plan.landmarks.length);
  assert.equal(new Set(sites.map(({ key }) => key)).size, sites.length);
  assert.ok(all.landmarks.every((o) => all.sites3d.some(([, x, z]) => gap([x, z], o.x === undefined ? middleOf(o.ring) : [o.x, o.z]) < 26)));
  assert.ok(all.sites3d.some(([name]) => name === "장터 광장"));
  assert.deepEqual(landmarkSites(all.landmarks.map(forEngine)).map(({ box }) => box), sites.map(({ box }) => box));
  for (const { box: [x0, x1, z0, z1] } of sites) assert.ok(x1 > x0 && z1 > z0);
  assert.ok(boxOf(all.landmarks[2].ring)[0] < -40);
  assert.equal(complete(all), all, "what is complete stays as it is");
});

test("streets are led on up to a landmark and not into it, and are graded around its level ground", () => {
  const lane = (z) => ({ kind: "minor", straight: true, p: [[-150, z], [28, z]] }),
    across = { kind: "minor", straight: true, p: [[50, -150], [50, 150]] },
    end = (z, landmarks) => complete(town(landmarks, { streets: [lane(z), across] })).streets[0];
  assert.deepEqual(end(60, []).p.at(-1).map(Math.round), [50, 60], "without one the lane goes on to the next street");
  const beside = end(60, [{ kind: "townhall", x: 38, z: 60 }]);
  assert.equal(beside.p.at(-1)[0], 28);

  // A hill with a slope of 26% and a church halfway up.
  const steep = settled([{ kind: "church", x: 45, z: -50 }], { height: ([, z]) => 5 + Math.max(0, -z) * 0.26 }),
    [church] = steep.landmarks,
    heights = [...church.ring, middleOf(church.ring)].map(steep.height);
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.05, `level: ${heights}`);
  for (let z = -140; z < -5; z += 5) {
    const rise = Math.abs(steep.height([0, z - 5]) - steep.height([0, z])) / 5;
    assert.ok(rise < 0.24, `${rise} at ${z}`);
  }
  assert.equal(complete(steep), steep, "a complete plan stays as it is");
});

test("a ring has no ends to lead on, a station keeps off landmarks, and nothing is turned into vines", () => {
  const minor = (...p) => ({ kind: "minor", straight: true, p }),
    ring = minor([40, 28], [100, 28], [100, 78], [40, 78], [40, 28]);
  assert.deepEqual(complete(town([], { streets: [...cross, ring, minor([70, 0], [70, 28])] })).streets[2].p, ring.p);

  for (const side of [-1, 1]) {
    const more = { size: 400, streets: [minor([-200, -75], [200, -75]), minor([-200, 75], [200, 75])], rail: [[-200, 0], [200, 0]], stations: [{ name: "빈터", x: 0, z: 0 }] },
      list = faults([{ kind: "townhall", x: 0, z: 25 * side }], more);
    assert.deepEqual(list, []);
  }

  const vines = { kind: "vineyard", ring: [[30, 25], [130, 25], [130, 130], [30, 130]] },
    pitch = [70, 45, "soccer", 50, 30, 0],
    plan = complete(town([vines], { streets: [{ kind: "minor", straight: true, p: [[-150, -20], [150, 20]] }], pitches: [pitch] })),
    [x, z, , wide, deep, turn] = plan.pitches[0];
  assert.ok(plan.landmarks[0].rows.length);
  assert.ok(!plan.landmarks[0].rows.flat().some((q) => inside(rectangle(x, z, wide, deep, turn), q)));
});

test("ground for houses that no street closes, and a square in the fields, are told", () => {
  const minor = (...p) => ({ kind: "minor", straight: true, p }),
    street = minor([-150, 0], [150, 0]),
    around = minor([-30, 0], [-30, 50], [30, 50], [30, 0]),
    zoneAt = ([x, z]) => (Math.abs(x) < 100 && z > 0 && z < 90 ? "burgher" : "farm"),
    square = { kind: "square", x: 0, z: 25 },
    // As Haiku drew it: a strip of three zones along the street, with nothing behind them.
    strip = ([x, z]) => (x > 95 || x < -150 ? "farm" : z < -150 ? "wood" : x < -60 && z < -40 ? "meadow" : z > 6 && z < 60 ? (Math.abs(x + 5) < 40 ? "burgher" : x < -40 ? "cottage" : "row") : z <= 6 && z > -60 ? "row" : "farm"),
    streets = [minor([-200, 6], [200, 6]), minor([-40, 6], [-40, 60], [30, 60], [30, 6]), minor([-4, 6], [-4, -70]), minor([-110, 6], [-120, -98])],
    open = faults([{ kind: "square", x: -5, z: 33 }], { size: 400, streets, zoneAt: strip });
  assert.match(open.join("\n"), /zoneAt\(\) tells houses for \d+ m² of ground, but \d+ m² of it became fields/);
  assert.match(open.join("\n"), /The square at \[-5, 33\] has houses on (only one side|none of its sides), and lies in the open/);
  const closed = [street, around, minor([-100, 0], [-100, 90], [100, 90], [100, 0])];
  assert.deepEqual(faults([square], { streets: closed, zoneAt }), []);
});

test("the way to a mill in the fields is a farm track, and one to a church has pavements", () => {
  const kinds = (kind, x, z) => layOut(town([{ kind, x, z, turn: 270 }], { streets: [{ kind: "minor", straight: true, p: [[-150, 0], [150, 0]] }, { kind: "minor", straight: true, p: [[60, 0], [60, -55]] }], zoneAt: () => "meadow" })).streets
    .filter(({ p }) => p.every(([x]) => Math.abs(x - 60) < 1)).map(({ kind }) => kind);
  assert.deepEqual(kinds("windmill", 60, -85), ["service"]);
  assert.deepEqual(kinds("church", 95, -28), ["minor"]);
});

test("the wall of a gable lies on the end of its roof, which would hide it", () => {
  let gables = 0;
  for (const kind of ["townhall", "church", "chapel", "castle", "abbey", "farmstead"]) {
    const roofs = drawn(landmarkSites([{ kind, x: 0, z: 0 }])[0]).filter((o) => o.kind === "roof" && !o.args[7]?.yaw).map(({ args: [x, y, z, wide, high, deep, , { top }] }) => ({ at: [x, z], size: [wide, deep], top, low: y - high / 2, high: y + high / 2 }));
    for (const wall of roofs) {
      const k = wall.size[0] < 0.35 ? 0 : wall.size[1] < 0.35 ? 1 : -1;
      if (k < 0) continue;
      const roof = roofs.filter((o) => o.size[k] > 2 && o.top[k] === o.size[k] && o.top[1 - k] === 0 && Math.abs(o.at[1 - k] - wall.at[1 - k]) < 0.1 && o.low < wall.high && o.high > wall.low)
        .sort((a, b) => Math.abs(Math.abs(a.at[k] - wall.at[k]) - a.size[k] / 2) - Math.abs(Math.abs(b.at[k] - wall.at[k]) - b.size[k] / 2))[0];
      assert.ok(roof, `${kind}: a gable without a roof at ${wall.at}`);
      gables++;
      const beyond = Math.abs(wall.at[k] - roof.at[k]) + (wall.size[k] - roof.size[k]) / 2;
      assert.ok(beyond > 0.03 && beyond < 0.3, `${kind}: a gable ${beyond.toFixed(2)} m before the end of its roof at ${wall.at}`);
      assert.ok(wall.size[1 - k] < roof.size[1 - k], "the edge of the tiles shows around it");
    }
  }
  assert.ok(gables >= 11, `${gables} gables`);
});
