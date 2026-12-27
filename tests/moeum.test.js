// What the engine makes of the parts of a plan that no example has, in the town of tests/towns/moeum.
import assert from "node:assert/strict";
import test from "node:test";
import { example, plain } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

registerTown(example("moeum")); // the last one wins
const { loadRegion, regionGround: ground } = await import("#engine/region.js"),
  { CLEARANCE, CLIMB: NEEDED, DECK_DEPTH } = await import("#engine/flyover-grade.js"),
  { VERTICAL } = await import("#engine/walk-path.js"),
  { lanesEachWay } = await import("#engine/road-flow.js"),
  { CLIMB, faultsOf } = await import("#maker/faults.mjs"),
  { exitsOf, fairwayOf } = await import("#maker/taken.mjs"),
  { planExits } = await import("#engine/subway-exits.js"),
  { planRanges } = await import("#engine/driving-range.js"),
  { areaOf, grown, inside, meet, rectangle, toLine } = await import("#maker/geometry.mjs"),
  { complete, filesOf, layOut } = await import("#maker/town.mjs"),
  { plan } = await import("./towns/moeum/plan.mjs");
const map = loadRegion();
/** Whether a place lies within an outline, further than the steps in which the rules look for room. */
const into = (ring, q) => inside(ring, q) && toLine(ring, q, true).d > 0.6;

test("a flyover climbs clear above the street that it crosses, with all of its lanes", () => {
  const decks = map.roads.filter(({ bridge, w, levels }) => bridge && w === 22 && levels),
    main = map.roads.filter(({ kind, bridge }) => kind === "secondary" && !bridge);
  assert.ok(decks.length > 0);
  let crossings = 0;
  for (const { p, levels } of decks)
    for (let i = 1; i < p.length; i++)
      for (const { p: o } of main)
        for (let k = 1; k < o.length; k++) {
          const met = meet(p[i - 1], p[i], o[k - 1], o[k]);
          if (!met) continue;
          crossings++;
          const [x, z] = [0, 1].map((n) => p[i - 1][n] + (p[i][n] - p[i - 1][n]) * met[0]),
            y = levels[i - 1] + (levels[i] - levels[i - 1]) * met[0];
          assert.ok(y - ground(x, z) >= CLEARANCE * VERTICAL + DECK_DEPTH - 0.002, `${(y - ground(x, z)) / VERTICAL} m`);
        }
  assert.ok(crossings > 0);
  for (const deck of decks) assert.equal(lanesEachWay(deck), 3);
});

test("a flyover is told apart from a street, and what does not fit below or beside it is a fault", () => {
  assert.ok(CLIMB >= NEEDED && CLIMB < NEEDED + 1, `the engine needs ${NEEDED} m`);
  const across = { kind: "minor", p: [[0, -150], [0, 150]] },
    main = (a, b) => ({ kind: "secondary", lanes: 4, w: 14, p: [[a, 0], [b, 0]] }),
    told = (streets, more = {}) => {
      const it = complete(plain({ streets, flyovers: [{ kind: "secondary", lanes: 4, w: 14, p: [[-110, 0], [110, 0]] }], ...more }));
      return faultsOf(it, layOut(it)).join("\n");
    },
    ends = [main(-150, -110), main(110, 150)];
  assert.equal(told([...ends, across]), "");
  assert.match(told([...ends, { kind: "minor", p: [[60, -150], [60, 150]] }]), /minor\) passes below the flyover at \[60, 0\], 50 m from its end. It takes 97 m/);
  assert.match(told([...ends, across], { rail: [[-60, -150], [-60, 150]] }), /railway passes below the flyover at \[-60, 0\]/);
  assert.match(told([...ends, { kind: "minor", p: [[0, -150], [0, 2]] }]), /ends at \[0, 0\] below a flyover/);
  assert.match(told(ends), /passes over no street/);
  assert.match(told([ends[0], across]), /flyover ends at \[110, 0\], where no street goes on/);
  assert.match(told([...ends, across], { playgrounds: [[50, 4]] }), /playground at .* lies on a flyover/);
  assert.throws(() => told([...ends, across], { flyovers: [{ kind: "minor", p: [[0, 0], [9, 9]] }] }), /not a minor one/);
  // The houses of the rules keep off, and the lanes do not run through.
  const { buildings, streets } = layOut(plain({ streets: [...ends, across], flyovers: [{ kind: "secondary", lanes: 4, w: 14, p: [[-110, 0], [110, 0]] }] }));
  assert.equal(streets.filter(({ over }) => over).length, 1);
  assert.ok(buildings.length > 20);
  for (const { p } of buildings) assert.ok(p.every(([x, z]) => Math.abs(z) > 7 || Math.abs(x) > 110));
  const lanes = streets.filter(({ lane }) => lane);
  assert.ok(lanes.length > 0);
  for (const { p } of lanes) assert.ok(p.every(([x, z]) => Math.abs(z) > 7 || Math.abs(x) > 110), JSON.stringify(p));
});

test("each hole has its fairway, a green at its end, tees at its start and a path", () => {
  const { list, paths } = map.golf,
    of = (part) => list.filter((o) => o.part === part);
  assert.equal(of("fairway").length, plan.holes.length);
  assert.equal(of("green").length, plan.holes.length);
  assert.ok(of("tee").length >= plan.holes.length && of("bunker").length > 0 && paths.length > 0);
  for (const hole of plan.holes) {
    const ring = fairwayOf(hole),
      middle = ({ p }) => [0, 1].map((k) => (p.reduce((sum, q) => sum + q[k], 0) / p.length) * 150),
      near = (part, q) => Math.min(...of(part).map(middle).map((o) => Math.hypot(o[0] - q[0], o[1] - q[1])));
    assert.ok(Math.abs(areaOf(ring)) > 1500 && hole.slice(1, -1).every((q) => inside(ring, q)));
    assert.ok(near("green", hole.at(-1)) < 25, "the green is where the hole ends");
    assert.ok(near("tee", hole[0]) < 25, "and the tee where it begins");
  }
});

test("a building on a flyover or on a hole is a fault, whoever has put it there", () => {
  const it = complete(plain({ streets: [{ kind: "minor", p: [[0, -150], [0, 150]] }], flyovers: [{ kind: "secondary", p: [[-110, 0], [110, 0]] }], holes: [[[-100, -20], [-100, -130]]] })),
    laid = layOut(it),
    told = (x, z, more) => faultsOf(it, { ...laid, buildings: [{ p: [[x, z], [x + 8, z], [x + 8, z + 8], [x, z + 8]], h: 6, type: 0, ...more }] }).join("\n");
  for (const more of [{}, { site: 0 }]) {
    assert.match(told(50, -4, more), /building at \[50, -4\] stands on a flyover/);
    assert.match(told(-104, -80, more), /building at \[-104, -80\] stands on a hole of the golf course/);
    assert.doesNotMatch(told(60, 60, more), /on a flyover|on a hole/);
  }
});

test("nothing is built on a hole, and one that is too short is refused", () => {
  const holes = [[[-100, -20], [-100, -130]]],
    { buildings, streets } = layOut(plain({ holes }));
  assert.ok(buildings.length > 20);
  const ring = fairwayOf(holes[0]);
  for (const { p } of buildings) assert.ok(!p.some((q) => inside(ring, q)) && !ring.some((q) => inside(p, q)));
  for (const { p, lane } of streets) if (lane) assert.ok(!p.some((q) => inside(ring, q)));
  assert.throws(() => filesOf(plain({ holes: [[[0, 0], [0, 40]]] })), /40 m long. It takes 90 to 550/);
});

test("a street that gets below a flyover at a slant, or runs along beside it, is a fault", () => {
  const main = (a, b) => ({ kind: "secondary", lanes: 4, w: 14, p: [[a, 0], [b, 0]] }),
    told = (...more) => {
      const it = complete(plain({ size: 600, streets: [main(-300, -100), main(150, 300), ...more], flyovers: [{ kind: "secondary", lanes: 4, w: 14, p: [[-100, 0], [150, 0]] }] }));
      return faultsOf(it, layOut(it)).filter((text) => /flyover/.test(text));
    },
    across = { kind: "minor", p: [[20, -300], [20, 300]] };
  assert.deepEqual(told(across), []);
  const slanted = told({ kind: "tertiary", lanes: 2, straight: true, p: [[-150, -40], [150, 40]] });
  assert.equal(slanted.length, 1);
  assert.match(slanted[0], /passes below the flyover at .*, \d\d m from its end/);
  assert.equal(told(across, { kind: "minor", p: [[-60, 6], [90, 6]], blind: true }).length, 1);
  // One that leaves the end of the flyover to the side is a junction like any other.
  assert.deepEqual(told(across, { kind: "minor", p: [[-100, 0], [-20, 80], [-20, 300]] }), []);
});

test("a hole outside of the golf course or of the town is a fault", () => {
  const told = (hole, zone) => {
    const it = complete(plain({ holes: [hole], zoneAt: () => zone }));
    return faultsOf(it, layOut(it)).join("\n");
  };
  assert.equal(told([[-100, -20], [-100, -130]], "golf"), "");
  assert.match(told([[-100, -20], [-100, -130]], "villa"), /leaves the golf course at \[-100, -20\], where zoneAt\(\) tells "villa"/);
  const split = complete(plain({ holes: [[[-100, -20], [-100, -130]]], zoneAt: ([, z]) => (z < -60 && z > -90 ? "wood" : "golf") }));
  assert.match(faultsOf(split, layOut(split)).join("\n"), /leaves the golf course at .* tells "wood"/);
  assert.match(told([[-100, -20], [-100, -154]], "golf"), /The hole at .* lies beyond the town/);
});

test("a subway station has its stairs beside the street, free of houses and of other streets", () => {
  const [station] = plan.subways,
    exits = exitsOf(complete(plan));
  assert.equal(exits.length, 4);
  const real = planExits({ exits: map.exits, stations: [{ x: station.x / 150, z: station.z / 150 }] }, map, 150).near([-2, 2, -2, 2]);
  assert.equal(real.length, 4, "the engine finds room for each of them");
  // It leaves them where the rules have made room.
  for (const { ring } of exits) assert.ok(real.some((o) => Math.hypot(o.x * 150 - ring[0][0], o.z * 150 - ring[0][1]) < 4), JSON.stringify(ring[0]));
  // Between houses that stand close to the street as well.
  const town = complete(plain({ size: 600, zoneAt: () => "old", streets: [{ kind: "secondary", lanes: 2, w: 12, p: [[-300, 0], [300, 0]] }, { kind: "minor", p: [[35, -300], [35, 300]] }], subways: [{ name: "빈터역", x: 0, z: 0 }] })),
    laid = layOut(town);
  assert.deepEqual(faultsOf(town, laid), []);
  const own = exitsOf(town);
  assert.equal(own.length, 4);
  for (const { ring, room } of own) {
    assert.ok(ring.every(([x, z]) => Math.abs(z) > 6 && Math.abs(x - 35) > 2.5));
    for (const { p } of laid.buildings) assert.ok(!p.some((q) => into(room, q)));
  }
  // One that is told in the middle of a block comes to the kerb.
  const [lost] = exitsOf(complete(plain({ subways: [{ name: "빈터역", x: 60, z: 0, exits: [[60, 45]] }], streets: [{ kind: "minor", p: [[-150, 0], [150, 0]] }] })));
  assert.ok(lost.far < 6 && Math.abs(lost.at[0] - 60) < 0.1 && lost.at[1] > 0, JSON.stringify(lost.at));
  // The lanes of the rules stay far enough for the engine to take the street of the plan, wherever the exits are.
  for (const [seed, off] of [[2, 15], [3, 15], [4, 15], [8, 15], [1, 25], [2, 25], [3, 25], [4, 25]]) {
    const it = complete(plain({ size: 600, seed, zoneAt: () => "hill", streets: [{ kind: "tertiary", p: [[0, -300], [0, 300]] }], subways: [{ name: "빈터역", x: 0, z: 0, exits: [[-off, -30], [off, -30], [-off, 30], [off, 30]] }] })),
      made = layOut(it),
      scale = (p) => p.map((q) => q.map((n) => n / 150)),
      boxed = (p) => [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))];
    assert.deepEqual(faultsOf(it, made), []);
    const stairs = planExits({ exits: exitsOf(it).map(({ at: q }) => [...scale([q])[0], ""]), stations: [{ x: 0, z: 0 }] },
      { roads: made.streets.map((road) => ({ ...road, p: scale(road.p), box: boxed(scale(road.p)) })), buildings: made.buildings.map(({ p }) => ({ p: scale(p), box: boxed(scale(p)) })) }, 150).near([-1, 1, -1, 1]);
    assert.equal(stairs.length, 4, `seed ${seed}`);
    assert.ok(stairs.every(({ x, u }) => Math.abs(x * 150) < off + 2 && Math.abs(u) < 0.01), "beside the street and along it");
  }
  const told = (more) => {
    const it = complete(plain(more));
    return faultsOf(it, layOut(it)).join("\n");
  };
  assert.match(told({ subways: [{ name: "빈터역", x: 60, z: 100 }], streets: [{ kind: "minor", p: [[-150, 0], [150, 0]] }] }), /빈터역 at \[60, 100\] has no street/);
  assert.match(told({ size: 600, rail: [[-300, 92], [300, 92]], subways: [{ name: "빈터역", x: 60, z: 0 }] }), /is 92\.0 m from the railway/);
  assert.match(told({ size: 600, rail: [[-300, 120], [300, 120]], stations: [{ name: "큰역", x: 60, z: 120 }], subways: [{ name: "빈터역", x: 60, z: 0, exits: [[0, 100]] }] }), /closer to the station 큰역/);
  assert.equal(told({ size: 600, streams: [{ kind: "stream", p: [[-35, -300], [-35, 300]] }], subways: [{ name: "빈터역", x: 0, z: 0 }], streets: [{ kind: "secondary", p: [[-300, 0], [300, 0]] }] }), "");
  assert.match(told({ rail: [[-150, 60], [150, 60]], subways: [{ name: "빈터역", x: 60, z: 0 }] }), /is 60\.0 m from the railway/);
  assert.match(told({ subways: [{ name: "빈터역", x: 60, z: 0, exits: [[60, 100]] }], streets: [{ kind: "minor", p: [[-150, 0], [150, 0]] }] }), /exit of the subway station 빈터역 at .*\.\d m from a street/);
});

test("an outline grows by as much on every side, and has no spikes", () => {
  const near = (ring, q) => toLine(ring, q, true).d;
  // A pointed corner, a narrow notch, a corner in a straight side, and each of them the other way round.
  for (const ring of [[[0, 0], [200, 0], [0, 35]], [[0, 0], [100, 0], [100, 80], [54, 80], [50, 30], [46, 80], [0, 80]], [[0, 0], [50, 0], [100, 0], [100, 60], [0, 60]]])
    for (const it of [ring, ring.toReversed()]) {
      const out = grown(it, 7.5);
      assert.ok(it.every((q) => inside(out, q)), JSON.stringify(out));
      assert.ok(out.every((q) => near(it, q) < 22.6), JSON.stringify(out));
    }
  // An outline whose first point is told again at its end is the same one.
  const ring = [[-40, -40], [40, -40], [40, 40], [-40, 40]];
  assert.deepEqual(grown(ring, 5).map((q) => q.map(Math.round)), [[-45, -45], [45, -45], [45, 45], [-45, 45]]);
  assert.deepEqual(complete(plain({ ranges: [[...ring, ring[0]]] })).ranges, [ring]);
});

test("a power line hangs on pylons that stand free, the last ones at the edge of the town", () => {
  const { pylons, spans } = map.wires,
    [{ p }] = plan.powerLines;
  assert.equal(pylons.length, p.length);
  assert.equal(spans.length, p.length - 1);
  assert.ok(pylons.every(({ portal, high }) => !portal && high === 38));
  const told = (line, more = {}) => {
    const it = complete(plain({ powerLines: [{ p: line }], ...more }));
    return faultsOf(it, layOut(it)).join("\n");
  };
  assert.equal(told([[-250, 60], [-60, 60], [250, 60]]), "");
  assert.match(told([[-250, 60], [0, 60], [250, 60]]), /street \(minor\) runs across the pylon at \[0, 60\]/);
  assert.match(told([[-250, 60], [-60, 60], [250, 60]], { playgrounds: [[-60, 60]] }), /pylon at \[-60, 60\] lies on a playground/);
  assert.throws(() => told([[-250, 60], [250, 60]]), /500 m apart. It takes 60 to 450/);
  assert.throws(() => complete(plain({ powerLines: [{ p: [[0, 0], [200, 0]], kv: 100 }] })), /154 or 345/);
  // No wire ends in the air, whichever way the line leads out, and completing the plan again changes nothing.
  const lines = (line, size = 500) => {
    const it = complete(plain({ size, powerLines: [{ p: line }], zoneAt: () => "farm", streets: [{ kind: "minor", p: [[0, -250], [0, 250]] }] }));
    assert.deepEqual(complete(it).powerLines, it.powerLines);
    return it.powerLines.map(({ p }) => p);
  };
  const edge = (q) => 250 - Math.max(...q.map(Math.abs));
  for (const line of [[[-400, 60], [-60, 60], [350, 60]], [[-400, 100], [-200, 100], [-20, 100], [180, 300]], [[-290, 40], [-60, -290]], [[-300, 0], [-100, 90], [100, 90], [205, 90], [300, 90]]]) {
    const [p, ...more] = lines(line);
    assert.equal(more.length, 0);
    for (const q of [p[0], p.at(-1)]) assert.ok(edge(q) > 9 && edge(q) < 50, `${q} of ${JSON.stringify(line)}`);
    p.forEach((q, i) => i && assert.ok(Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) >= 60));
  }
  for (const line of [[[220, 120], [550, 120]], [[300, 0], [300, 200]]]) assert.throws(() => lines(line), /no two pylons in the town/);
  assert.equal(lines([[150, 120], [550, 120]])[0].length, 2);
  assert.deepEqual(lines([[-150, 60], [150, 60]]), [[[-150, 60], [150, 60]]], "one that stays in the town is left alone");
  const { buildings } = layOut(plain({ powerLines: [{ p: [[-250, 60], [-60, 60], [250, 60]] }] }));
  assert.ok(buildings.length > 20);
  for (const { p: ring } of buildings) assert.ok(!inside(ring, [-60, 60]) && ring.every((q) => Math.hypot(q[0] + 60, q[1] - 60) > 3.2));
});

test("a driving range has its nets, a house at a short side, and nothing else on it", () => {
  assert.equal(map.ranges.length, 1);
  const [{ long, house, nets, front }] = map.ranges;
  assert.ok(house && nets.length === 3 && long > 90 && front.l < 45, JSON.stringify({ house, long, l: front.l }));
  const ring = [[40, 40], [80, 40], [80, 130], [40, 130]],
    { buildings, streets } = layOut(plain({ ranges: [ring] }));
  assert.ok(buildings.length > 20);
  for (const { p } of buildings) assert.ok(!p.some((q) => into(ring, q)) && !ring.some((q) => into(p, q)));
  for (const { p, lane } of streets) if (lane) assert.ok(!p.some((q) => inside(ring, q)));
  // Among homes as well it keeps its own house and three nets, however it is turned.
  for (const zone of ["villa", "old", "yard"])
    for (const turn of [0, 25]) {
      const range = rectangle(-75, -75, 45, 70, turn),
        town = complete(plain({ seed: 3, zoneAt: () => zone, ranges: [range] })),
        laid = layOut(town);
      assert.deepEqual(faultsOf(town, laid), []);
      const shape = (p) => ({ p, box: [Math.min(...p.map((q) => q[0])) - 0.1, Math.max(...p.map((q) => q[0])) + 0.1, Math.min(...p.map((q) => q[1])) - 0.1, Math.max(...p.map((q) => q[1])) + 0.1] }),
        [seen] = planRanges([shape(range.map((q) => q.map((n) => n / 150)))], laid.buildings.map(({ p }) => shape(p.map((q) => q.map((n) => n / 150)))), 150);
      assert.ok(seen.house && seen.nets.length === 3, `${zone} ${turn}`);
    }
  assert.throws(() => complete(plain({ ranges: [[[0, 0], [20, 0], [20, 30], [0, 30]]] })), /too small to play on/);
});

test("cars reach the fire station, the parking tower, the car park, the inn, the building site and the hospital, and coaches the terminal, over a lowered kerb", async () => {
  const [{ createKnown }, { createFacades }, { planRetailDriveways }] = await Promise.all(["known-detail", "region-facades", "retail-driveways"].map((name) => import(`#engine/${name}.js`))),
    metre = { unit: 150, vertical: VERTICAL },
    { seat, sidesOf } = createFacades({ ground, ...metre }),
    gates = createKnown(map, { ground, ...metre, seat, sidesOf }).gates([-9, 9, -9, 9]);
  assert.equal(gates.length, 8);
  for (const gate of gates) assert.equal(planRetailDriveways(map.roads, ground, [gate]).length, 1, JSON.stringify(gate));
});

test("the button of a subway station leads to one of its stairs, seen along the street", async () => {
  const { viewsOf } = await import("#maker/taken.mjs"),
    // In a park there is no room for a hall, which the button would lead to.
    town = complete(plain({ zoneAt: () => "park", subways: [{ name: "빈터역", x: 60, z: 4 }], sites3d: [["빈터역", 60, 4, 0.8], ["빈터", 60, 60, 0.8], ["시청", 66, 12, 0.8]] })),
    [station, other, hall] = viewsOf(town),
    exits = exitsOf(town).map(({ at }) => at);
  assert.ok(exits.some(([x, z]) => x === station.x && z === station.z));
  assert.ok(station.size < 0.8 && [90, -90].includes(station.az), `${station.az}`);
  assert.deepEqual([other, hall], [{ name: "빈터", x: 60, z: 60, size: 0.8 }, { name: "시청", x: 66, z: 12, size: 0.8 }]);
});
