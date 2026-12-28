// What a plan may say: its parts, the kinds that can be drawn, and the faults that are told before a
// page is made.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { along, areaOf, curve, inside, lengthOf, randomizer, rectangle, toLine, withinSquare } from "#maker/geometry.mjs";
import { faultsOf } from "#maker/faults.mjs";
import { JOIN } from "#maker/streets.mjs";
import { forecourtsOf } from "#maker/taken.mjs";
import { complete, filesOf, levelOf, heightOf, KINDS, layOut, ZONES } from "#maker/town.mjs";
import { KINDS as places } from "#engine/known-places.js";
import { tagOf } from "#engine/court-rows.js";
import { decodeRoads } from "#engine/road-flow.js";
import { streamOf } from "#maker/water.mjs";
import { example, names, plain } from "./examples.mjs";

const plans = await Promise.all(names.map(async (name) => (await import(pathToFileURL(`${example(name)}plan.mjs`).href)).plan));
const faults = (plan) => faultsOf(complete(plan), layOut(plan));

test("whatever a plan can name is drawn in one of the towns", async () => {
  // Chalets make the whole country alpine, so they have a village of their own.
  const { plan: alpine } = await import(pathToFileURL(`${example("gruenwyl")}plan.mjs`).href),
    { plan: rural } = await import(pathToFileURL(`${example("dapgol")}plan.mjs`).href),
    { plan: feast } = await import(pathToFileURL(`${example("klosterau")}plan.mjs`).href),
    { plan: mill } = await import(pathToFileURL(`${example("muehlau")}plan.mjs`).href),
    drawn = [...plans, alpine, rural, feast, mill],
    all = drawn.map(complete),
    used = {
      known: all.flatMap(({ sites }) => sites.flatMap(({ known }) => (known ? [known[1]] : []))),
      tall: all.flatMap(({ tall }) => tall.map(([kind]) => kind)),
      sport: all.flatMap(({ pitches }) => pitches.map(([, , sport]) => sport)),
      street: all.flatMap(({ streets }) => streets.map(({ kind }) => kind)),
      water: all.flatMap(({ streams }) => streams.map(({ kind }) => kind)),
      area: [...all.flatMap(({ areas }) => areas.map(({ kind }) => kind)), ...drawn.flatMap((plan) => layOut(plan).areas.map(({ kind, zone }) => kind ?? ZONES[zone].area))],
      look: all.flatMap(({ sites }) => sites.flatMap(({ known }) => (known?.[2] ? [known[2]] : []))),
      zone: drawn.flatMap((plan) => layOut(plan).areas.map(({ zone }) => zone)),
      landmark: all.flatMap(({ landmarks }) => landmarks.map(({ kind }) => kind)),
      theme: plans.map(({ theme }) => theme ?? "korean"),
    },
    can = { ...KINDS, look: Object.values(KINDS.look).flat(), zone: Object.keys(ZONES) };
  for (const [what, kinds] of Object.entries(can)) assert.deepEqual(kinds.filter((kind) => !used[what].includes(kind)), [], `${what} that no town has. Add it to tests/towns/moeum/plan.mjs or tests/towns/markenau/plan.mjs.`);
  // And each part of a plan.
  for (const name of ["islet", "dapgol"]) all.push(complete((await import(pathToFileURL(`${example(name)}plan.mjs`).href)).plan));
  const parts = Object.keys(all[0]);
  assert.deepEqual(parts.filter((part) => all.every((plan) => Array.isArray(plan[part]) && !plan[part].length)), []);
});

test("a street has as many lanes as it has room for", () => {
  const street = (more) => () => complete(plain({ streets: [{ kind: "secondary", p: [[-150, 0], [150, 0]], ...more }] }));
  assert.doesNotThrow(street({ lanes: 6, w: 17 }));
  assert.throws(street({ lanes: 6, w: 14 }), /no room for 6 lanes.*17 or more/);
  assert.throws(street({ lanes: 6 }), /12 m wide/);
  for (const lanes of [0, 1, 3, 10, "4"]) assert.throws(street({ lanes, w: 40 }), /2, 4, 6 or 8/);
});

for (const [i, name] of names.entries()) {
  test(`${name} has no fault, and is the same town every time`, () => {
    assert.deepEqual(faults(plans[i]), []);
    const files = filesOf(plans[i]);
    assert.deepEqual(filesOf(plans[i]), files);
    assert.notDeepEqual(filesOf({ ...plans[i], seed: 77 }).region.buildings, files.region.buildings);
  });

  test(`${name} owes nothing to a map: what makes it reads its plan and nothing else`, () => {
    for (const file of ["plan.mjs", "places.js"]) {
      if (!existsSync(example(name) + file)) continue;
      const code = readFileSync(example(name) + file, "utf8");
      assert.doesNotMatch(code, /node:|fetch\(|import\(|\.json"|readFile/, file);
      for (const [, from] of code.matchAll(/from "([^"]+)"/g)) assert.match(from, /^(#maker\/|#engine\/blank\/|\.\/models\/)/, file);
    }
  });
}

test("a wood on a cliff is told, as no tree holds on there", () => {
  const cliff = (rise) => faults(plain({ streets: [], zoneAt: () => "wood", height: ([, z]) => rise * Math.max(0, Math.min(40, -z - 20)) })).filter((text) => /no tree holds on/.test(text));
  assert.equal(cliff(1.1).length, 0);
  assert.match(cliff(1.4).join(), /steeper than 50 degrees on \d+00 m²/);
});

test("a town needs no sea, no railway and no place of its own", () => {
  const { region, streets } = filesOf(plain());
  assert.ok(region.buildings.count > 40, `${region.buildings.count}`);
  assert.equal(region.stations.length, 0);
  assert.deepEqual(streets.signals, []);
  assert.deepEqual(faults(plain()), []);
});

test("a plan is refused if a part is missing, unknown, or of a kind that nobody can draw", () => {
  const refused = (more, why) => assert.throws(() => complete(plain(more)), why);
  refused({ streets: undefined }, /no `streets`/);
  refused({ river: [] }, /`river`, which means nothing/);
  refused({ size: 200 }, /300 to 1500/);
  refused({ sites: [{ known: ["큰집", "castle"], keep: [], buildings: [] }] }, /"castle".*"store"/);
  refused({ sites: [{ known: ["큰집", "market", "straw"], keep: [], buildings: [] }] }, /"straw" is no look of the kind "market".*"straw" or "temple" or "house" for "hanok"/);
  for (const known of [[undefined, "church"], [119, "church"]]) refused({ sites: [{ known, keep: [], buildings: [] }] }, /`known` of a site is \["name", "kind"\].*not \[(null|119),"church"\]/);
  refused({ sites: [{ known: ["church"], keep: [], buildings: [] }] }, /a known of the kind "undefined"/);
  refused({ sites: [{ known: [119, "church"], keep: [], buildings: [] }] }, /its name is written on the building/);
  refused({ tall: [["ferris", 0, 0]] }, /"ferris".*"lighthouse"/);
  refused({ streets: [{ kind: "alley", p: [] }] }, /"alley".*"minor"/);
  refused({ streets: [{ kind: "minor", p: [[0, 0], [0, 9]], lane: 2 }] }, /`streets` has `lane`.*`lanes`/);
  refused({ streets: [{ kind: "minor" }] }, /`p` of a minor in `streets` takes a list of 2 or more points \[x, z\], not undefined/);
  refused({ streets: [{ kind: "minor", p: [[0, 0], [0, NaN]] }] }, /2 or more points/);
  refused({ streams: [{ kind: "stream", p: [[0, 0]] }] }, /`p` of a stream in `streams`/);
  refused({ sea: rectangle(0, 100, 300, 100) }, /`sea` needs a `shore`/);
  refused({ rail: [[0, 0]] }, /`rail` takes/);
  refused({ quays: [[17, [0, 0]]] }, /each of the `quays`/);
  refused({ playgrounds: [[1, 2, 3]] }, /`playgrounds` takes/);
  refused({ stations: [{ name: "빈터", x: 0 }] }, /`stations`, with `x` and `z`/);
  refused({ parking: [[[0, 0], [9, 0]]] }, /`parking` takes a list of 3/);
  refused({ sites: [{ buildings: [] }] }, /The `keep` of each of the `sites`/);
  const keep = rectangle(60, 60, 40, 40),
    p = rectangle(60, 60, 12, 12);
  refused({ sites: [{ keep, buildings: [{ p, h: 9, type: "shop" }] }] }, /building at \[54,54\] needs a height.*not 9 and "shop"/);
  refused({ sites: [{ keep, buildings: [{ p, type: 0 }] }] }, /not undefined and 0/);
  refused({ sites: [{ keep, buildings: [{ p, h: 9, type: 0, roof: "red" }] }] }, /`roof`, which means nothing/);
  assert.deepEqual(complete(plain({ sites: [{ keep }] })).sites, [{ keep, buildings: [] }]);
  refused({ streams: [{ kind: "canal", p: [] }] }, /"canal".*"river"/);
  refused({ streams: [{ kind: "stream", p: [], w: 9 }] }, /Only a river/);
  refused({ streams: [{ kind: "river", p: [], w: 90 }] }, /10 to 60 metres/);
  refused({ streams: [{ kind: "river", p: [], deep: -1 }] }, /0 to 8 metres/);
  refused({ areas: [{ kind: "lawn", ring: [] }] }, /"lawn".*"park"/);
  refused({ pitches: [[0, 0, "golf", 1, 1, 0]] }, /"golf".*"tennis"/);
  refused({ pitches: [[0, "x", "tennis", 24, 11, 0]] }, /\[x, z, sport, wide, deep, turn\]/);
  refused({ tall: [["silo", 0, 0]] }, /silo in `tall` is \["silo", x, z, width, height\], not \["silo",0,0\]/);
  refused({ sites3d: [["역", 0, 0]] }, /`sites3d` is \[name, x, z, size\], not \["역",0,0\]/);
  refused({ pitches: [[0, 0, "tennis"]] }, /\[x, z, sport, wide, deep, turn\]/);
  assert.throws(() => layOut(plain({ zoneAt: () => "forest" })), /"forest" around \[-?\d+,-?\d+\].*wood/);
  assert.doesNotThrow(() => layOut(plain({ zoneAt: () => null })));
  for (const [height, why] of [[() => -2, /height\(\) tells -2 at \[-?\d+,-?\d+\]/], [([x]) => (x > 0 ? 700 : 1), /tells 700 at/], [() => {}, /tells undefined/]])
    assert.throws(() => filesOf(plain({ height })), why);
});

test("what is left between the houses of a quarter gets a tree in a bed, clear of walls, streets and forecourts, on level ground and not in a crowd", () => {
  for (const plan of plans) {
    const whole = complete(plan),
      town = layOut(whole),
      height = heightOf(whole),
      courts = forecourtsOf(whole, town.streets.filter(({ lane }) => !lane), true),
      parks = town.areas.filter(({ pocket }) => pocket),
      corners = town.areas.filter(({ corner }) => corner),
      middle = (p) => [0, 1].map((k) => p.slice(0, 4).reduce((sum, q) => sum + q[k], 0) / 4),
      apart = (a, b) => Math.hypot(...[0, 1].map((k) => middle(a.ring)[k] - middle(b.ring)[k]));
    corners.forEach((one, i) => {
      assert.ok(Math.abs(areaOf(one.ring)) >= 19 && Math.abs(areaOf(one.ring)) <= 64);
      for (const other of corners.slice(i + 1)) assert.ok(apart(one, other) > 15, `two corners ${apart(one, other)} m apart`);
      for (const park of parks) assert.ok(apart(one, park) > 15);
      const levels = one.ring.map(height);
      assert.ok(Math.max(...levels) - Math.min(...levels) < 0.6, "a rim that is a wall on one side");
      for (const { ring, name } of courts) for (const q of [...one.ring, middle(one.ring)]) assert.ok(!inside(ring, q), `a corner at ${q.map(Math.round)} on the forecourt of ${name}`);
      for (const q of one.ring) {
        for (const { p } of town.buildings) assert.ok(!inside(p, q) && toLine(p, q, true).d > 1, `a corner ${toLine(p, q, true).d} m from a wall`);
        for (const { p, w, kind } of town.streets) if (kind !== "rail") assert.ok(toLine(p, q).d > w / 2 + 1.7, `a corner on the ${kind}`);
      }
    });
  }
  assert.ok(layOut(complete(plans[names.indexOf("noeulpo")])).areas.filter(({ corner }) => corner).length > 15);
});
test("what a plan tells comes out in the files, part by part", () => {
  const plan = complete(plans[names.indexOf("noeulpo")]),
    { grounds, outdoors, streets, region, underpasses, known } = filesOf(plan);
  for (const [list, part] of [
    [grounds.parking, plan.parking], [grounds.playgrounds, plan.playgrounds], [grounds.pitches, plan.pitches.filter(([, , sport]) => sport)],
    [outdoors.rows, plan.rows], [outdoors.tall, plan.tall], [outdoors.piers, plan.piers], [outdoors.quays, plan.quays], [outdoors.aprons, plan.aprons], [outdoors.fuel, plan.fuel],
    [streets.stops, plan.stops], [region.sites, plan.sites3d], [region.stations, plan.stations], [underpasses.roads, plan.underpasses], [known.places, plan.sites.filter((site) => site.known)],
  ]) {
    assert.ok(part.length > 0);
    assert.equal(list.length, part.length);
  }
  assert.equal(grounds.schools.length, 1);
  // The one of the town beside it has a college as well, on whose ground no child has a slide.
  const levels = filesOf(complete(plans[names.indexOf("solyeoul")])).grounds.schools.map((fact) => fact[3]);
  assert.deepEqual(levels.sort(), ["1", "u"]);
  assert.deepEqual([[], ["school"], ["campus"], ["campus", "school"], ["kindergarten", "campus"]].map(levelOf), ["1", "1", "u", "1", "1"]);
});

test("two main streets have lights and four crossings where they cross, also in the middle of both", () => {
  const main = { kind: "secondary", lanes: 2, w: 12 },
    { streets } = filesOf(plain({ streets: [{ ...main, p: [[-150, 20], [150, 20]] }, { ...main, p: [[30, -150], [30, 150]] }] })),
    metres = (list) => list.map(([x, z]) => [Math.round(x * 150), Math.round(z * 150)]);
  assert.deepEqual(metres(streets.signals), [[30, 20]]);
  assert.deepEqual(metres(streets.crossings).sort(), [[15, 20], [30, 35], [30, 5], [45, 20]].sort());
});

test("an underpass and a street that ends beside the railway divide the ground", () => {
  const rail = [[-150, 0], [150, 0]],
    under = [{ kind: "tertiary", w: 8, p: [[0, -14], [0, 14]], open: [true, true] }],
    blocks = (more) => layOut(plain({ rail, zoneAt: () => "farm", ...more })).areas; // with one use, as two would divide a block as well
  const arms = [{ kind: "tertiary", p: [[0, -150], [0, -14]] }, { kind: "tertiary", p: [[0, 14], [0, 150]] }];
  assert.equal(blocks({ streets: arms, underpasses: under }).length, 4);
  assert.equal(blocks({ streets: arms }).length, 2, "without it there is one block on each side of the tracks");
  const short = (gap) => [{ kind: "minor", p: [[0, -150], [0, -gap]] }, { kind: "minor", p: [[0, gap], [0, 150]] }];
  assert.equal(blocks({ streets: short(JOIN - 0.2) }).length, 4);
  assert.equal(blocks({ streets: short(JOIN + 0.2) }).length, 2);
});

test("rules build nothing on a pitch, in a car park or in the sea", () => {
  const pitch = [70, 70, "soccer", 60, 40, 10],
    lot = rectangle(-70, 70, 40, 30),
    sea = [[-150, -90], [150, -90], [150, -150], [-150, -150]],
    { buildings } = layOut(plain({ pitches: [pitch], parking: [lot], sea, shore: sea.slice(0, 2) })),
    [x, z, , wide, deep, turn] = pitch;
  assert.ok(buildings.length > 20);
  for (const { p } of buildings)
    for (const ring of [rectangle(x, z, wide, deep, turn), lot, sea])
      assert.ok(!p.some((q) => inside(ring, q)) && !ring.some((q) => inside(p, q)), `${p[0]}`);
});

test("all that a plan may name can be drawn", () => {
  assert.deepEqual([...KINDS.known].sort(), [...places].sort());
  for (const sport of KINDS.sport.filter(Boolean)) assert.notEqual(tagOf({ sport }), tagOf({ sport: "quidditch" }), sport);
  const kinds = new Set(filesOf(plain()).region.areaKinds);
  for (const [name, { area }] of Object.entries(ZONES)) assert.ok(kinds.has(area), name);
  for (const kind of KINDS.area) assert.ok(kinds.has(kind), kind);
  // Each kind of street gets onto the map with its own width.
  const streets = KINDS.street.map((kind, i) => ({ kind, p: [[-150, -100 + i * 50], [150, -100 + i * 50]] }));
  const made = decodeRoads(filesOf(plain({ streets, zoneAt: () => "villa" })).region);
  for (const kind of KINDS.street) assert.ok(made.some((road) => road.kind === kind), kind);
});

test("whatever the river and the streets of a sound plan are, the rules make no fault of their own", () => {
  const wave = (z, by, half, rand) => [-1, -0.5, 0, 0.5, 1].map((t) => [t * half, z + (rand() - 0.5) * by]),
    turned = (p) => p.map(([x, z]) => [z, x]),
    main = { kind: "secondary", lanes: 2, w: 12 };
  let lanes = 0;
  for (let n = 1; n <= 14; n++) {
    const rand = randomizer(n * 7919),
      half = 200 + 50 * (n % 3),
      [kind, w] = [["river", 15], ["river", 30], ["river", 60], ["stream"]][n % 4],
      p = wave((rand() - 0.5) * 0.6 * half, 90, half, rand),
      off = (w ?? 6) / 2 + 22 + rand() * 30,
      zones = [["old", "hill"], ["villa", "farm"], ["hill", "villa"], ["centre", "old"], ["yard", "old"]][n % 5];
    const plan = plain({
      size: 2 * half, seed: n, bends: true, height: () => 8, streams: [{ kind, p, ...(w && { w }) }],
      zoneAt: ([x, z]) => zones[toLine(curve(p), [x, z]).at[1] > z ? 0 : 1],
      streets: [{ ...main, p: turned(wave((rand() - 0.5) * 0.8 * half, 50, half, rand)) }, ...[-off, off].map((by) => ({ ...main, p: p.map(([x, z]) => [x, z + by]) }))],
    });
    const laid = layOut(plan);
    lanes += laid.streets.filter(({ lane }) => lane).length;
    assert.deepEqual(faultsOf(complete(plan), laid), [], `${n}: ${kind} ${w ?? ""}, ${zones}`);
  }
  assert.ok(lanes > 300, `${lanes} lanes`);
});

test("a street may stop short of the edge of the town or at the bank of a stream", () => {
  const { streets } = plain(),
    streams = [{ kind: "river", w: 20, p: [[60, -150], [60, 150]] }],
    zoneAt = ([, z]) => (z < 0 ? "farm" : "wood"),
    zones = (more) => layOut(plain({ zoneAt, height: () => 8, ...more })).areas.map(({ zone }) => zone).sort().join(" ");
  for (const from of [-150, -149, -147, -145.5]) {
    const plan = { streets: [{ ...streets[0], p: [[from, 0], [150, 0]] }] };
    assert.equal(zones(plan), "farm wood", `${from}`);
    assert.deepEqual(faults(plain({ zoneAt, ...plan })), []);
    assert.equal(layOut(plain({ zoneAt, ...plan })).streets[0].p[0][0], -150, "it goes on to the edge");
  }
  // 18 m from the middle of the water is where the bank of this one ends.
  for (const to of [38, 42]) {
    const plan = { streams, streets: [{ ...streets[0], p: [[-150, 0], [to, 0]] }] };
    assert.equal(zones({ ...plan, zoneAt: () => "farm" }), "farm farm farm", "the near bank is two blocks, the far one is one");
    assert.deepEqual(faults(plain({ height: () => 8, zoneAt, ...plan })).filter((text) => text.startsWith("A street")), []);
  }
  const wrong = (to) => faults(plain({ height: () => 8, zoneAt, streams, streets: [{ ...streets[0], p: [[-150, 0], [to, 0]] }] })).join("\n");
  assert.doesNotMatch(wrong(50), /within the bank/, "see mends.test.js");
  // Two of them that end there side by side are nothing that offBanks() can tell the meaning of.
  assert.match(faults(plain({ height: () => 8, zoneAt, streams, streets: [{ ...streets[0], p: [[41, 0], [50, 0]] }, { ...streets[0], p: [[-150, 90], [150, 90]] }] })).join("\n"), /A street \(secondary\) ends within the bank of a stream at \[50, 0\]/);
});

test("no lane of the rules runs over a car park or a pitch of the plan", () => {
  const over = (more, ring) => layOut(plain({ zoneAt: () => "old", ...more })).streets
    .filter(({ lane, p }) => lane && Array.from({ length: Math.ceil(lengthOf(p)) }, (_, i) => along(p, i)).some((q) => inside(ring, q))).length;
  const places = layOut(plain({ zoneAt: () => "old" })).streets.filter(({ lane, p }) => lane && lengthOf(p) > 30).map(({ p }) => along(p, lengthOf(p) / 2)).filter((q) => q.every((n) => Math.abs(n) > 25 && Math.abs(n) < 125));
  assert.ok(places.length > 3);
  for (const at of places.slice(0, 3)) {
    const ring = rectangle(...at, 30, 24);
    assert.ok(over({}, ring) > 0, `a lane would run there: ${at}`);
    assert.equal(over({ parking: [ring] }, ring), 0, `car park ${at}`);
    assert.equal(over({ pitches: [[...at, "tennis", 30, 24, 0]] }, ring), 0, `pitch ${at}`);
  }
});

test("a ring of streets that no other one leads to is told as an island, and only that", () => {
  const ring = { kind: "minor", straight: true, p: [[40, 40], [100, 40], [100, 100], [40, 100], [40, 40]] },
    sides = ring.p.slice(1).map((q, i) => ({ kind: "minor", straight: true, p: [ring.p[i], q] })),
    lead = { kind: "minor", straight: true, p: [[70, 40], [70, 0]] },
    { streets } = plain(),
    told = (...more) => faults(plain({ streets: [...streets, ...more] })).filter((text) => /island/.test(text));
  for (const [list, start] of [[[ring], /^The ring of a street around \[70, 70\] touches no other/], [sides, /^The 4 streets around \[70, 70\] touch no other/]]) {
    const [text, ...rest] = told(...list);
    assert.match(text, start);
    assert.match(text, /nearest of which passes \[-?\d+, -?\d+\]/);
    assert.deepEqual(rest, []);
    assert.deepEqual(told(...list, lead), [], "a street leads to it");
  }
  assert.equal(told({ ...ring, blind: true }).length, 0, "it is meant to be alone");
  assert.match(told({ ...sides[0], blind: true }, ...sides.slice(1)).join(), /^The 4 streets around/, "one that may end does not speak for the others");
  // Those that lead nowhere around are blind streets.
  assert.deepEqual(told(...sides.slice(0, 3)), []);
  assert.deepEqual(told(sides[0]), []);
});

test("faults name what is wrong and where", () => {
  const told = (more, why) => {
    const list = faults(plain(more));
    assert.ok(list.some((text) => why.test(text)), `${why} is not in ${list.slice(0, 5).join("\n")}`);
  };
  const { streets } = plain(),
    house = (x, z, wide = 12) => ({ p: rectangle(x, z, wide, 12), h: 6, type: 0 });
  told({ sites: [{ keep: rectangle(60, 0, 40, 40), buildings: [house(60, 0)] }] }, /The building at \[\d+, -?\d+\] stands on a street \(secondary\)/);
  told({ sites: [{ keep: rectangle(60, 60, 60, 40), buildings: [house(60, 60), house(66, 60)] }] }, /overlap/);
  told({ sites: [{ keep: rectangle(60, 60, 20, 20), buildings: [house(60, 60, 40)] }] }, /reaches out of the `keep`/);
  told({ streams: [{ kind: "stream", p: [[60, -150], [60, 150]] }], sites: [{ keep: rectangle(60, 60, 30, 30), buildings: [house(60, 60)] }] }, /stands in a stream/);
  told({ height: ([x]) => 60 + 0.3 * x }, /\(secondary\) climbs by 30%/);
  told({ rail: [[-150, 80], [150, 80]], stations: [{ name: "빈터", x: 0, z: 80, own: true }], height: ([x]) => 20 + 0.05 * x }, /not level at the station 빈터/);
  told({ rail: [[-150, 80], [150, 80]], height: ([x]) => (x < 40 ? 6 : 12) }, /ground under the railway steps by 6\.0 m at \[(3\d|2[89]), 80\]/);
  told({ rail: [[-150, 80], [150, 80]], height: ([, z]) => (z < 80 ? 6 : 9) }, /railway steps by 3\.0 m/);
  told({ height: () => 8, streams: [{ kind: "river", p: [[-150, 80], [150, 80]] }], paths: [[[-150, 92], [150, 92]]] }, /\(path\) runs along the bank of a stream for \d+ m, up to \[\d+, 9[23]\]\. Keep it 16 m/);
  // One zone in the midst of another cannot be divided by a line.
  told({ zoneAt: ([x, z]) => ((Math.floor(x / 18) + Math.floor(z / 18)) % 2 ? "wood" : "farm") }, /is all "farm", but zoneAt\(\) tells "wood" for \d+% of it/);
  const sea = [[-150, 60], [150, 60], [150, 150], [-150, 150]],
    shore = sea.slice(0, 2),
    coast = { sea, shore, streets: [streets[0], { kind: "minor", p: [[0, -150], [0, 60]] }] },
    alone = (list) => assert.deepEqual(faults(plain(list)), []);
  // Without a sea such a town is lowered by itself, see countryside.test.js.
  told({ ...coast, theme: "european", height: () => 40 }, /lowest ground of the town is 40 m high.*Take 34 m off `height`/);
  alone(coast);
  told({ sea, shore }, /street \(minor\) runs into the sea at \[0, 6\d\]/);
  told({ ...coast, sites: [{ keep: rectangle(60, 100, 40, 40), buildings: [house(60, 100)] }] }, /stands in the sea/);
  told({ ...coast, quays: [[17, [[-40, 60], [40, 60], [40, 40]]]] }, /quay leaves the edge of the sea at \[40, 40\]/);
  const canal = { ...coast, streams: [{ kind: "river", w: 14, deep: 2.2, p: [[-60, -150], [-60, 60]] }] };
  assert.ok(!faults(plain({ ...canal, quays: [[12, [[-67, -60], [-67, 0]]], [12, [[-52, -60], [-52, 0]]]] })).some((text) => /quay/.test(text)), "a quay at a canal of a town by the sea");
  const bent = { ...coast, streams: [{ kind: "river", p: [[-110, -150], [-50, -60], [-110, 60]] }] };
  const [river] = bent.streams.map(streamOf),
    bank = Array.from({ length: 9 }, (_, i) => {
      const s = 60 + i * 8,
        [a, b] = [along(river.p, s), along(river.p, s + 1)];
      return [a[0] - (b[1] - a[1]) * (river.w / 2), a[1] + (b[0] - a[0]) * (river.w / 2)];
    });
  assert.ok(!faults(plain({ ...bent, quays: [[12, bank]] })).some((text) => /quay leaves/.test(text)), "of a river that bends and tells no width");
  told({ ...canal, quays: [[12, [[-67, -60], [-80, 0]]]] }, /quay leaves the edge of the sea at \[-80, 0\]/);
  const astray = faults(plain({ ...coast, quays: [[17, [[-40, 60], [40, 60], [40, 40], [30, 30], [20, 20]]]] })).filter((text) => /quay leaves/.test(text));
  assert.equal(astray.length, 1, "told once for one line");
  assert.match(astray[0], /at \[40, 40\] and at 2 more of its 5 points, up to \[20, 20\]/);
  told({ ...coast, aprons: [[[-40, 50], [40, 50], [40, 70], [-40, 70]]] }, /apron reaches into the sea at \[40, 70\]/);
  told({ sites: [{ keep: rectangle(130, 60, 60, 40), buildings: [house(148, 60)] }] }, /reaches beyond the town/);
  told({ rail: [[-150, 80], [150, 80]], sites: [{ keep: rectangle(60, 80, 40, 40), buildings: [house(60, 80)] }] }, /stands on the railway/);
  told({ stations: [{ name: "빈터", x: 60, z: 60 }] }, /station 빈터 at \[60, 60\] has no railway/);
  told({ rail: [[-150, 80], [150, 80]], stations: [{ name: "빈터", x: 60, z: 40 }] }, /has no railway/);
  told({ pitches: [[60, 60, "tennis", 24, 11, 0]], sites: [{ keep: rectangle(60, 60, 40, 40), buildings: [house(60, 60)] }] }, /stands on a pitch/);
  told({ parking: [rectangle(60, 60, 30, 20)], sites: [{ keep: rectangle(60, 60, 40, 40), buildings: [house(60, 60)] }] }, /stands on a car park/);
  told({ pitches: [[60, 0, "tennis", 24, 11, 0]] }, /A street \(secondary\) runs across the pitch \(tennis\) at \[60, 0\]/);
  told({ sites: [{ keep: rectangle(60, 45, 90, 60) }, { keep: rectangle(60, -45, 90, 60) }], playgrounds: [[60, 2]] }, /A street \(secondary\) runs across the playground at \[60, 2\]/);
  told({ quays: [[17, [[-40, 60], [40, 60]]]] }, /quay at \[-40, 60\] has no water/);
  told({ piers: [[3, [[-40, 60], [-40, 90]]]] }, /pier at \[-40, 60\] has no water/);
  told({ fuel: [[0, 200]] }, /petrol station at \[0, 200\] lies beyond the town/);
  told({ tall: [["mast", 160, 0, 0, 30]] }, /The mast at \[160, 0\] lies beyond/);
  told({ sites3d: [["어딘가", 0, -400, 1]] }, /"어딘가" of `sites3d` at \[0, -400\] lies beyond/);
  told({ ...coast, playgrounds: [[40, 100]] }, /playground at \[40, 100\] lies in the sea/);
  alone({ ...coast, tall: [["lighthouse", 40, 100, 0, 12]] });
  told({ zoneAt: ([x, z]) => (x < 0 && z < 0 ? undefined : "farm") }, /block around \[-\d+, -\d+\] stays bare, as zoneAt\(\) tells no zone/);
  // Neither the sea nor a river needs a zone, whatever zoneAt() tells there.
  for (const zone of [null, "old"]) alone({ ...coast, zoneAt: ([, z]) => (z > 60 ? zone : "farm") });
  // A steep street of the plan is told apart from a lane that nobody drew.
  told({ height: ([x]) => 60 + 0.3 * x }, /^A street \(secondary\)/);
});

test("a small change of the plan changes the town around it, and nothing elsewhere", () => {
  const plan = plans[names.indexOf("noeulpo")],
    house = ({ p, h, type }) => JSON.stringify([p.map((q) => q.map((n) => Math.round(n * 100))), h, type]),
    { buildings } = layOut(plan),
    was = new Set(buildings.map(house));
  const at = [60, 60];
  for (const [more, reach] of [
    // The lane that ran there gives way, and its houses with it. The next block stays.
    [{ parking: [...plan.parking, rectangle(...at, 24, 18)] }, 60],
    [{ fences: [...plan.fences, [[250, -60], [250, -20]]] }, 0],
  ]) {
    const now = layOut({ ...plan, ...more }).buildings,
      is = new Set(now.map(house)),
      other = [...now.filter((b) => !was.has(house(b))), ...buildings.filter((b) => !is.has(house(b)))];
    assert.ok(reach ? other.length > 0 && other.length < 40 : !other.length, `${other.length}`);
    for (const { p } of other) assert.ok(Math.hypot(p[0][0] - at[0], p[0][1] - at[1]) < reach, `${p[0].map(Math.round)}`);
  }
});

test("a river gets a bed, shores and bridges from its line and its width alone", () => {
  const river = { kind: "river", w: 24, p: [[60, -150], [70, 0], [60, 150]] },
    plan = plain({ height: () => 8, streams: [river], rail: [[-150, 100], [150, 100]] }),
    files = filesOf(plan);
  assert.deepEqual(faults(plan), []);
  const ground = heightOf(complete(plan));
  assert.ok(plan.height([70, 0]) - ground([70, 0]) > 2.5);
  assert.equal(plan.height([95, 0]), ground([95, 0]));
  const roads = decodeRoads(files.region),
    { widths } = files["road-flow"],
    bridges = roads.map((road, i) => ({ ...road, mark: widths[i] })).filter(({ bridge }) => bridge);
  assert.equal(bridges.filter(({ kind }) => kind === "rail").length, 2, "one for each track");
  const streets = bridges.filter(({ kind }) => kind !== "rail");
  assert.equal(streets.length, plan.streets.filter(({ p }) => p[0][0] === -150 && p.at(-1)[0] === 150).length);
  // The engine draws no deck below 7 m, and a street without one dips into the water.
  for (const { mark } of streets) assert.notEqual(mark, "-");
  assert.ok(files.region.areas.count > filesOf(plain()).region.areas.count, "its water is an area with shores");
});

test("the probe tells what a place of the plan is", () => {
  const tool = fileURLToPath(new URL("../skills/town-diorama/tools/probe.mjs", import.meta.url)),
    ask = (...places) => spawnSync(process.execPath, [tool, example("deulmaru"), ...places], { encoding: "utf8" });
  const [creek, field] = ask("-126,-40", "-180,100").stdout.trim().split("\n");
  assert.match(creek, /^\[-126, -40\]; 4\.3 m high, 2\.7 m in the bed of a stream; in a stream; .* to the middle of a street \(\w+\); .* m to a building$/);
  assert.match(field, /^\[-180, 100\]; 3\.2 m high; zone "farm"; /);
  const wrong = ask("12");
  assert.deepEqual([wrong.status, wrong.stdout], [1, ""]);
  assert.match(wrong.stderr, /Not a place such as 12,-40: 12/);
});

test("a street that the plan leads beyond the edge ends there, as the ground does", () => {
  const { streets } = layOut(plain({ streets: [
    { kind: "secondary", lanes: 4, w: 14, p: [[-240, 10], [0, 0], [190, -20]] },
    { kind: "minor", p: [[-60, -150], [-60, 150]] },
    { kind: "minor", p: [[60, 0], [70, 170], [100, 170], [110, 0]] }, // out and in again
  ] }));
  const drawn = streets.filter(({ lane }) => !lane);
  assert.equal(drawn.length, 4);
  for (const { p } of drawn) assert.ok(p.flat().every((n) => Math.abs(n) <= 150.001), JSON.stringify(p));
  const main = drawn.find(({ kind }) => kind === "secondary").p;
  assert.ok(Math.abs(main[0][0] + 150) < 0.01 && Math.abs(main.at(-1)[0] - 150) < 0.01, "from edge to edge");
  // Its points lie within the town, but the curve through them does not.
  const swung = layOut(plain({ streets: [{ kind: "secondary", lanes: 4, w: 14, p: [[-140, 0], [0, 148], [40, 148], [140, 0]] }] })).streets;
  for (const { p } of swung) assert.ok(p.flat().every((n) => Math.abs(n) <= 150.001), JSON.stringify(p));
  const flyover = { kind: "secondary", lanes: 2, w: 8, p: [[-240, 0], [240, 0]] },
    [deck] = complete(plain({ flyovers: [flyover] })).flyovers;
  assert.deepEqual(deck.p, [[-150, 0], [150, 0]]);
  for (const p of [[[200, -100], [260, 100]], [[149, 154], [154, 149]]]) assert.throws(() => complete(plain({ streets: [{ kind: "minor", p }] })), /lies beyond the town, which reaches 150 m/);
});

test("a line is cut at the edge of a square", () => {
  const cut = (...p) => withinSquare(p, 150);
  assert.deepEqual(cut([0, 0], [150, 0], [200, 50]), [[[0, 0], [150, 0]]], "at a point that lies on the edge");
  assert.deepEqual(cut([-150, 150], [150, 150]), [[[-150, 150], [150, 150]]], "along the edge");
  assert.deepEqual(cut([110, 190], [190, 110]), [], "past a corner");
  assert.deepEqual(cut([0, 0], [300, 0], [300, 100], [0, 100]), [[[0, 0], [150, 0]], [[150, 100], [0, 100]]]);
});

test("water neither climbs nor crosses other water, and flows on at the edge", () => {
  const of = (streams, more = {}) => { const plan = complete(plain({ streams, ...more })); return faultsOf(plan, layOut(plan)).filter((s) => /Water/.test(s)); },
    creek = { kind: "stream", p: [[0, -150], [0, 150]] };
  assert.match(of([creek, { kind: "drain", p: [[-150, 20], [150, 20]] }]).join(), /The stream and the drain cross at \[0, 20\]/);
  assert.deepEqual(of([creek, { kind: "drain", p: [[-150, 20], [0, 20]] }]), [], "one that ends there joins the other");
  assert.deepEqual(of([{ kind: "stream", p: [[-100, 60], [0, 150]] }, { kind: "drain", p: [[100, 60], [0, 150]] }]), [], "two that leave at the same place");
  const along = complete(plain({ streams: [{ kind: "stream", p: [[150, -100], [150, 0]] }] })).streams[0].p;
  assert.deepEqual(along, [[150, -100], [150, 0]], "one along the edge does not grow");
  const hill = (high) => ([, z]) => 5 + high * Math.exp(-((z / 40) ** 2));
  assert.match(of([creek], { height: hill(20) }).join(), /^The stream climbs over ground that is \d+\.\d m higher at \[/, "too high for a valley");
  assert.deepEqual(of([creek], { height: hill(12) }), [], "a valley leads it through");
  assert.deepEqual(of([creek], { height: ([, z]) => 20 + z / 10 }), [], "downhill all the way");
  assert.deepEqual(complete(plain({ streams: [creek] })).streams[0].p, [[0, -180], [0, -150], [0, 150], [0, 180]]);
});
