// Cars that drive and people who cross: nobody runs into anybody, all heed the lights, nothing gets
// stuck, and it is always the same.
import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      own = { canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ width: 1, addColorStop() {} })) });
    return Object.assign(canvas, { getContext: () => context });
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };
const { loadRegion, regionGround } = await import("#engine/region.js");
const { createMovingTown, lanesOver, planRoutes, vehicleShape } = await import("#engine/moving-town.js");
const { finePersonShape, personShape, peopleMaterial } = await import("#engine/street-people.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { finish } = await import("#engine/road-paint.js");
const { crossingDepth } = await import("#engine/road-flow.js");
const { deckLevels } = await import("#engine/walk-path.js");
const { placeOn, planNet } = await import("#engine/traffic-net.js");
const { createTraffic, lightAt, TICK, walkLeft } = await import("#engine/traffic.js");
const { default: region } = await import("#town/region.json");

const METRES = 150;
const road = (p, more) => ({ kind: "secondary", w: 14, major: true, flow: { oneway: 0, lanes: 4 }, p: p.map((q) => q.map((n) => n / METRES)), ...more });
const flat = () => 0;
const bounds = [-1, 1, -1, 1]; // 300 m
const cross = [
  road([[-150, 0], [0, 0]]), road([[0, 0], [150, 0]]),
  road([[0, -150], [0, 0], [0, 150]], { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } }),
];
/** The zebra crossings of a map at places in metres. */
function zebrasOf(roads, places) {
  const index = createStreetIndex({ roads, buildings: [] }, flat);
  return places.map(([x, z]) => {
    const { seg, foot } = index.pick(x / METRES, z / METRES, 5, (_, d) => d);
    return { x: foot.x, z: foot.z, ux: seg.ux, uz: seg.uz, seg };
  });
}
/** Somebody who walks to and fro over a crossing. */
function routeOver(zebra) {
  const { x, z, ux, uz, seg } = zebra,
    half = seg.w / 2,
    pts = [-half - 5, -half, half, half + 5].map((t) => [x - uz * t, z + ux * t, 0]);
  return { zebra, pts, at: [0, 5, 5 + seg.w, 10 + seg.w], enter: 5, leave: 5 + seg.w, start: -half, back: 0.6 };
}
const boxOf = (sim, car) => {
  const [x, z, y, ux, uz] = sim.place(car, []);
  return { x, z, y, ux, uz, half: car.length / 2 - 0.1, wide: 0.9 };
};
/** Whether two boxes share some ground. */
const touch = (a, b) =>
  Math.abs(a.y - b.y) < 0.03 && [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]].every(([x, z]) => {
    const reach = ({ ux, uz, half, wide }) => half * Math.abs(ux * x + uz * z) + wide * Math.abs(ux * z - uz * x);
    return Math.abs((b.x - a.x) * x + (b.z - a.z) * z) < reach(a) + reach(b);
  });
/** Lets a town live for some seconds and looks for everything that must not happen. */
function live(sim, seconds) {
  const stands = new Map(),
    over = (car) => car.path && !car.path.across && car.path.junction && car.s + car.length / 2 > car.path.length + 0.5, // its nose
    told = { passed: 0, crossed: 0, longest: 0, speed: 0 };
  for (let step = 0; step < seconds / TICK; step++) {
    const from = sim.cars.map(({ path }) => path),
      gone = sim.cars.map(over),
      on = sim.walkers.map((o) => o.on);
    sim.step();
    sim.cars.forEach((car, i) => {
      const was = from[i];
      if (was && !was.across && car.path?.across) told.passed++;
      if (!gone[i] && over(car) && car.path === was) {
        const { junction: node, arm } = was;
        if (node.signal) assert.ok([0, 0.5, 1].some((s) => lightAt(node, arm.phase, sim.time - s) !== "red"), "a car passes a red light");
      }
      if (car.calls.length) assert.ok(!car.pass, "it keeps the junction to itself while it stands at a stop");
      if (car.path?.across) assert.equal(car.way, null, "it would look for others on the way that it has taken");
      stands.set(car, car.v < 0.1 && car.path ? (stands.get(car) ?? 0) + TICK : 0);
      told.longest = Math.max(told.longest, stands.get(car));
      told.speed += car.v / sim.cars.length / (seconds / TICK);
    });
    sim.walkers.forEach((o, i) => {
      if (o.on && !on[i]) told.crossed++;
      if (o.on && o.zebra.node) assert.equal(lightAt(o.zebra.node, o.zebra.phase, sim.time), "red", "somebody walks while cars have a green light");
    });
    if (step % 10) continue;
    const boxes = sim.cars.filter(({ path }) => path).map((car) => boxOf(sim, car));
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 16) assert.ok(!touch(a, b), `two cars at ${a.x.toFixed()}, ${a.z.toFixed()}`);
    }));
    for (const o of sim.walkers) {
      if (!o.on) continue;
      const [x, z] = sim.placeWalker(o, []);
      for (const { x: u, z: v, ux, uz, half, wide } of boxes)
        assert.ok(Math.abs((x - u) * ux + (z - v) * uz) > half + 0.1 || Math.abs((z - v) * ux - (x - u) * uz) > wide + 0.1, `somebody is run over at ${x.toFixed()}, ${z.toFixed()}`);
    }
  }
  return told;
}

test("the lanes of a crossing lead on in every direction that makes sense", () => {
  const { paths, junctions, roads } = planNet({ roads: cross }, { ground: flat, bounds, signals: [[0, 0]] });
  assert.equal(roads.size, 3);
  assert.equal(junctions.length, 1);
  const [node] = junctions,
    lanes = paths.filter((path) => !path.across);
  assert.ok(node.signal);
  assert.equal(lanes.length, 2 * 4 + 2 * 2);
  assert.equal(lanes.filter(({ enters }) => enters).length, 6);
  for (const lane of lanes) {
    if (!lane.junction) assert.equal(lane.next.length, 0, "it leaves the town");
    else assert.ok(lane.next.length >= (lane.road.w === 14 ? 2 : 3));
    // Traffic keeps right.
    const [x, z, , ux, uz] = placeOn(lane, lane.length / 2, []),
      out = Math.abs(ux) > 0.5 ? z * ux : -x * uz;
    assert.ok(Math.abs(out - (lane.road.w === 14 ? [5.25, 1.75][lane.lane] : 2.25)) < 0.01, `${out} m to the right`);
  }
  for (const path of paths)
    for (const next of path.next) {
      const [a, b] = [path.pts.at(-1), next.pts[0]];
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01, "a path begins where the one before ends");
    }
  const ways = paths.filter((path) => path.across),
    way = (ux, uz, turn, lane = 0) => ways.find((o) => o.arm.ux === ux && o.arm.uz === uz && o.turn === turn && o.origin.lane === lane);
  // From the west to the east, against those from the south and those that come towards it.
  assert.ok(way(-1, 0, 0).clash.has(way(0, 1, 0)));
  assert.ok(!way(-1, 0, 0).clash.has(way(1, 0, 0)));
  assert.ok(way(-1, 0, -1, 1).clash.has(way(1, 0, 0)), "who turns left lets them pass");
});

test("roads to nowhere and small ones have no traffic, and a way out at the edge has", () => {
  const dead = road([[60, 0], [60, 60]]),
    lane = road([[-60, 0], [-60, 150]], { kind: "minor" });
  const { roads } = planNet({ roads: [...cross, dead, lane] }, { ground: flat, bounds });
  assert.deepEqual([roads.has(dead), roads.has(lane), roads.size], [false, false, 3]);
});

test("a one-way street is driven one way", () => {
  const oneway = road([[-150, 60], [150, 60]], { w: 7, flow: { oneway: -1, lanes: 2 } }),
    { paths } = planNet({ roads: [oneway] }, { ground: flat, bounds });
  assert.equal(paths.length, 2);
  for (const path of paths) assert.ok(placeOn(path, 10, [])[3] < -0.99);
});

test("the lights let one street go at a time, and walkers while cars wait", () => {
  const node = { shift: 3 };
  for (let t = 0; t < 80; t += 0.1) {
    const [a, b] = [0, 1].map((phase) => lightAt(node, phase, t));
    assert.ok(a === "red" || b === "red");
    [a, b].forEach((light, phase) => {
      if (walkLeft(node, phase, t) > 0) assert.equal(light, "red");
    });
  }
});

test("at lights, crossings and junctions without lights nobody meets anybody", () => {
  const places = [[-15, 0], [15, 0], [0, -14], [0, 14], [-90, 0]],
    zebras = zebrasOf(cross, places);
  for (const signals of [[[0, 0]], []]) {
    const net = planNet({ roads: cross }, { ground: flat, bounds, signals, zebras }),
      sim = createTraffic(net, { spacing: 30, routes: net.zebras.flatMap((zebra) => [routeOver(zebra), routeOver(zebra)]) });
    const { passed, crossed, longest } = live(sim, 200);
    assert.ok(passed > 40, `${passed} cars passed`);
    assert.ok(crossed > 20, `${crossed} walks over the street`);
    assert.ok(longest < 60, `somebody waited for ${longest} s`);
  }
});

test("buses wait at their stops, clear of crossings and junctions, and others do not", () => {
  // One in the open, and one right at a crossing. Both are south of the street, as is one that turns its back to it.
  const stops = [[-90, 9, -1], [-42, 9, -1], [-70, 9, 1]].map(([x, z, fz]) => ({ x: x / METRES, z: z / METRES, fx: 0, fz })),
    zebras = zebrasOf(cross, [[-40, 0]]),
    net = planNet({ roads: cross }, { ground: flat, bounds, signals: [[0, 0]], zebras, stops }),
    lanes = net.paths.filter((path) => path.stops.length);
  assert.equal(lanes.length, 1, "only the lane beside them");
  const [lane] = lanes;
  assert.equal(lane.stops.length, 2);
  const [open, near] = lane.stops.map((s) => placeOn(lane, s, [])),
    [zebra] = net.zebras;
  assert.ok(Math.abs(open[0] + 90) < 0.5 && Math.abs(open[1] - 5.25) < 0.01, "the middle of the bus is before the shelter");
  assert.ok(near[0] + 4.8 < zebra.x - zebra.deep / 2, "its nose stays off the crossing");
  assert.ok(near[0] > -42 - 15);
  const sim = createTraffic(net, { spacing: 40 }),
    stays = [];
  let halted = new Map();
  for (let i = 0; i < 900 / TICK; i++) {
    const before = new Map(sim.cars.map((car) => [car, car.called ?? 0]));
    sim.step();
    for (const car of sim.cars) {
      if (car.v < 0.3) halted.set(car, (halted.get(car) ?? 0) + TICK);
      if ((car.called ?? 0) > before.get(car)) {
        assert.equal(car.type, "bus");
        stays.push(halted.get(car));
        const [x] = placeOn(car.path, car.s, []);
        assert.ok([open, near].some(([u]) => Math.abs(x - u) < 1.3), `it stands at ${x.toFixed(1)}`);
      }
      if (car.v >= 0.3) halted.delete(car);
    }
  }
  assert.ok(stays.length > 3, `${stays.length} calls`);
  assert.ok(stays.every((s) => s > 5.9), `${Math.min(...stays)} s`);
});

test("a small bus goes round on a narrow ring, and the big ones stay on the broad street", () => {
  const narrow = { kind: "tertiary", w: 8, flow: { oneway: 0, lanes: 2 } },
    ring = [road([[0, 0], [0, 90]], narrow), road([[0, 90], [-90, 90], [-90, 0]], narrow)],
    main = [road([[-150, 0], [-90, 0]]), road([[-90, 0], [0, 0]]), road([[0, 0], [150, 0]])],
    // On both sides of the ring, and on the broad street beyond it.
    stops = [[-45, 96, 0, -1], [-45, 84, 0, 1], [75, 9, 0, -1]].map(([x, z, fx, fz]) => ({ x: x / METRES, z: z / METRES, fx, fz }));
  for (let seed = 1; seed <= 4; seed++) {
    const net = planNet({ roads: [...main, ...ring] }, { ground: flat, bounds, signals: [[0, 0], [-90 / METRES, 0]], stops }),
      sim = createTraffic(net, { spacing: 45, seed }),
      small = sim.cars.filter(({ type }) => type === "minibus"),
      called = new Set();
    let broad = 0,
      lost = 0; // steps of big buses on the one and the other
    assert.equal(net.paths.flatMap((path) => path.stops).length, 3);
    assert.ok(small.length > 0 && small.length < sim.cars.length / 4, `${small.length} of ${sim.cars.length}`);
    for (let i = 0; i < 600 / TICK; i++) {
      const before = sim.cars.map(({ called: n = 0 }) => n);
      sim.step();
      sim.cars.forEach((car, k) => {
        if ((car.called ?? 0) > before[k]) called.add(`${car.type} ${car.path.road.w}`);
        if (car.type === "bus" && car.path && !car.path.across) car.path.road.w > 9 ? broad++ : lost++;
      });
    }
    assert.ok(called.has("minibus 8"), [...called].join());
    // Only who finds its way full for long takes another one.
    assert.ok(broad > 1000 && lost < broad / 10, `${lost} of ${broad}`);
  }
});

test("each line of small buses has one from the beginning, and streets without stops have none", () => {
  const narrow = { kind: "tertiary", w: 8, flow: { oneway: 0, lanes: 2 } },
    // A ring that no other street with lanes leads to, and a narrow street without any stop.
    ring = road([[-60, 40], [60, 40], [60, 120], [-60, 120], [-60, 40]], narrow),
    main = road([[-150, 0], [0, 0], [150, 0]]),
    lane = road([[0, -150], [0, 0]], narrow),
    stops = [[0, 46, 0, -1], [0, 34, 0, 1]].map(([x, z, fx, fz]) => ({ x: x / METRES, z: z / METRES, fx, fz }));
  for (let seed = 1; seed <= 40; seed++) {
    const net = planNet({ roads: [ring, main, lane] }, { ground: flat, bounds, signals: [[0, 0]], stops }),
      called = net.paths.filter((path) => path.stops.length),
      small = createTraffic(net, { spacing: 50, seed }).cars.filter(({ type }) => type === "minibus");
    assert.equal(called.length, 2, "one stop each way");
    const lines = new Set(small.map(({ path }) => (path.across ? path.next[0] : path)));
    assert.deepEqual([...lines].filter((path) => !path.road.p.every(([, z]) => z > 0)), [], "a small bus where none stops");
    for (const path of called) assert.ok([...lines].some((o) => { for (let k = 0, at = o; at && k < 9; k++, at = at.next[0]?.next[0]) if (at === path) return true; return false; }), `seed ${seed}: a line without a bus`);
    const plain = planNet({ roads: [main, lane] }, { ground: flat, bounds, signals: [[0, 0]] });
    assert.ok(createTraffic(plain, { spacing: 45, seed }).cars.every(({ type }) => type !== "minibus"));
  }
});

test("nor does anybody in many other towns, where buses stop close to the junction", () => {
  const places = [[-15, 0], [15, 0], [0, -14], [0, 14]],
    // Behind the junction to the east, and before it from there.
    stops = [[24, 9, 0, -1], [-24, -9, 0, 1], [-30, 9, 0, -1], [30, -9, 0, 1], [-7, 26, 1, 0]].map(([x, z, fx, fz]) => ({ x: x / METRES, z: z / METRES, fx, fz })),
    zebras = zebrasOf(cross, places);
  let calls = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const net = planNet({ roads: cross }, { ground: flat, bounds, signals: seed % 4 ? [[0, 0]] : [], zebras, stops }),
      sim = createTraffic(net, { spacing: 26, seed, routes: net.zebras.map(routeOver) }),
      { passed } = live(sim, 200);
    assert.ok(passed > 25, `${passed} cars passed`);
    calls += sim.cars.reduce((sum, { called = 0 }) => sum + called, 0);
  }
  assert.ok(calls > 16, `${calls} calls`);
});

test("junctions close to each other or to the edge neither break the town nor jam it", () => {
  const main = (...xs) => road([[-150, 0], ...xs.map((x) => [x, 0]), [150, 0]]),
    side = (x, a = -150, b = 150) => road([[x, a], ...(a < 0 && b > 0 ? [[x, 0]] : []), [x, b]], { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } });
  const flows = (roads, signals) => {
    const net = planNet({ roads }, { ground: flat, bounds, signals: signals.map((x) => [x / METRES, 0]) }),
      sim = createTraffic(net, { spacing: 42 });
    for (let i = 0; i < 400 / TICK; i++) sim.step();
    const { longest, speed, passed } = live(sim, 60);
    assert.ok(longest < 45 && speed > 1 && passed > 8, `${longest} s, ${speed} m/s, ${passed} cars passed`);
    return net;
  };
  for (const x of [149, 145, 140, 136]) flows([main(x), side(x)], []);
  for (const gap of [3, 8, 12, 20, 24])
    for (const signals of [[], [0, gap]]) {
      flows([main(0, gap), side(0), side(gap)], signals);
      flows([main(0, gap), side(0, -150, 0), side(gap, 0, 150)], signals);
    }
  assert.equal(flows([main(0, 40), side(0), side(40)], []).junctions.length, 2, "there is room enough");
  // Somebody whose tail stays on one of them would in the end keep everybody from everything.
  for (const seed of [3, 6]) {
    const sim = createTraffic(planNet({ roads: [main(0, 33), side(0), side(33)] }, { ground: flat, bounds }), { spacing: 26, seed });
    for (let i = 0; i < 1000 / TICK; i++) sim.step();
    assert.ok(live(sim, 60).speed > 0.5, "all wait for each other");
  }
});

/** Two streets that cross a main one, with lights, crossings and walkers like in a town of the maker. */
function sideBySide(a, b, wide, seed) {
  const side = (x) => road([[x, -150], [x, 0], [x, 150]], wide ? {} : { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } }),
    // The maker gives a road the same point twice where a street comes in at one of its own points.
    roads = [road([[-150, 0], [a, 0], [a, 0], [b, 0], [150, 0]]), side(a), side(b)],
    places = [a, b].flatMap((x) => [[x - 15, 0], [x + 15, 0], [x, -15], [x, 15]]),
    net = planNet({ roads }, { ground: flat, bounds, signals: [a, b].map((x) => [x / METRES, 0]), zebras: zebrasOf(roads, places) });
  return { net, sim: createTraffic(net, { spacing: 36, seed, routes: net.zebras.flatMap((zebra) => [routeOver(zebra), routeOver(zebra)]) }) };
}
test("streets close to each other keep flowing with crossings and people on them", () => {
  for (const [a, b] of [[-16, 16], [-18, 18], [-20, 20], [10, 55], [-40, 40]])
    for (const wide of [false, true]) {
      const { net, sim } = sideBySide(a, b, wide, 5),
        name = `${b - a} m apart, ${wide ? "wide" : "narrow"}`;
      assert.ok(net.junctions.every(({ free }) => !free), "a point that is there twice is no place where a street goes on");
      live(sim, 420);
      const { passed, crossed, speed } = live(sim, 120);
      assert.ok(passed > 20 && crossed > 10 && speed > 0.8, `${name}: ${passed} cars, ${crossed} people, ${speed} m/s`);
      // Nobody stops on a crossing before the junction that it belongs to.
      for (const { zebra, path, s } of net.zebras.flatMap((zebra) => zebra.lanes.map((o) => ({ zebra, ...o }))))
        if (zebra.node && path.junction === zebra.node && !path.across) assert.ok(path.length <= s - zebra.deep / 2, name);
    }
  assert.equal(sideBySide(-40, 40, true, 5).net.junctions.length, 2, "there is room enough");
});

test("nobody is caught on a crossing when the cars get green, however short the street behind it", () => {
  // Those who turned off the junction stood on the crossing before the next one, and walkers before them.
  const zebras = (roads) => zebrasOf(roads, [-25, 25].flatMap((x) => [[x - 15, 0], [x + 15, 0], [x, -15], [x, 15]]));
  for (const wide of [false, true]) {
    const side = (x) => road([[x, -150], [x, 0], [x, 150]], wide ? {} : { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } }),
      roads = [road([[-150, 0], [-25, 0], [25, 0], [150, 0]]), side(-25), side(25)],
      net = planNet({ roads }, { ground: flat, bounds, signals: [-25, 25].map((x) => [x / METRES, 0]), zebras: zebras(roads) }),
      sim = createTraffic(net, { spacing: 30, seed: 1, routes: net.zebras.flatMap((zebra) => [routeOver(zebra), routeOver(zebra), routeOver(zebra)]) }),
      { crossed, speed } = live(sim, 600);
    assert.ok(crossed > 40 && speed > 1.5, `${crossed} people, ${speed} m/s`);
  }
});

/**
 * Lets people walk for some seconds and looks at those of the crossings: nobody walks into another one or
 * beside the bars, all keep right, nobody leaps. Returns how many meet, and how often two overlap on the pavement.
 */
function meet(sim, seconds) {
  const BODY = 0.28, // half of what somebody is wide
    told = { met: 0, pairs: 0, shared: 0 };
  let was = null;
  for (let step = 0; step < seconds / TICK; step++) {
    sim.step();
    const at = sim.walkers.map((o) => {
      const { zebra } = o,
        [x, z, , ux, uz] = sim.placeWalker(o, []),
        [dx, dz] = [x - zebra.x, z - zebra.z],
        s = dx * zebra.ux + dz * zebra.uz,
        t = dz * zebra.ux - dx * zebra.uz,
        over = Math.abs(t) < zebra.seg.w / 2 && Math.abs(s) < zebra.deep / 2 + 1;
      if (over) {
        assert.ok(Math.abs(s) + BODY <= zebra.deep / 2 + 1e-6, `somebody walks ${s.toFixed(2)} m from the middle of bars that are ${zebra.deep} m wide`);
        assert.ok(-s * (uz * zebra.ux - ux * zebra.uz) > 0.2, "somebody does not keep right");
      }
      return { x, z, over, zebra, way: o.way };
    });
    at.forEach((a, i) => {
      if (was) assert.ok(Math.hypot(a.x - was[i].x, a.z - was[i].z) < 0.15, `somebody leaps at ${a.x.toFixed()}, ${a.z.toFixed()}`);
      for (const b of at.slice(i + 1)) {
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d > 0.8) continue;
        if (a.over && b.over) {
          assert.ok(d >= 0.4, `two walk into each other, ${d.toFixed(2)} m apart on the crossing at ${a.x.toFixed()}, ${a.z.toFixed()}`);
          if (a.way !== b.way) told.met++;
          told.pairs++;
        } else if (d < 0.3) told.shared += TICK / seconds;
      }
    });
    was = at;
  }
  return told;
}
test("those who meet on a crossing pass beside each other, on its bars", () => {
  const kinds = [{}, { w: 12 }, { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } }, { kind: "minor", w: 7, major: false }, { kind: "minor", w: 5, major: false }],
    widths = new Set();
  let passed = 0;
  for (const more of kinds) {
    const roads = [road([[-150, 0], [150, 0]], more)],
      index = createStreetIndex({ roads, buildings: [] }, flat),
      zebras = zebrasOf(roads, [[-60, 0], [0, 0], [60, 0]]).map((o) => ({ ...o, deep: crossingDepth(o.seg), lanes: [], x: o.x * METRES, z: o.z * METRES })),
      // As many as there may be, from every place.
      routes = [0, 1, 2].flatMap((n) => planRoutes({ zebras: [zebras[n]] }, index, flat, 25)).filter(({ zebra }, i, all) => all.slice(0, i).filter((o) => o.zebra === zebra).length < 6),
      sim = createTraffic({ paths: [], junctions: [], zebras }, { routes }),
      { met, pairs, shared } = meet(sim, 300);
    widths.add(zebras[0].deep);
    assert.ok(routes.length > 8, `${routes.length} walk`);
    passed += met;
    assert.ok(pairs > 20, `${pairs} close to each other`);
    assert.ok(shared < 0.1, `${shared} overlap on the pavement`);
    assert.ok(sim.walkers.every(({ walked }) => walked > 100), "somebody stands there for good");
  }
  assert.ok(passed > 40, `${passed} times two passed`);
  assert.deepEqual([...widths].sort(), [2.6, 3.4, 4.2, 5]);
  assert.deepEqual([2.6, 3.4, 4.2, 5].map(lanesOver), [2, 2, 3, 4]);
});

test("things give way to walkers also between two points of their way", () => {
  const town = createMovingTown(loadRegion(), { ground: regionGround, occupied: () => false, bounds: region.bounds, compact: false, night: { value: 0 }, person: personShape(), clothes: peopleMaterial() });
  finish(town.populate());
  for (const way of town.group.userData.ways)
    way.slice(1).forEach(([x, z], i) => assert.ok(town.strolled((x + way[i][0]) / 2 / METRES, (z + way[i][1]) / 2 / METRES, 0), `${x}, ${z}`));
});

test("wide streets at right angles never lead across each other's lanes", () => {
  const roads = (gap) => [
    road([[-150, 0], [0, 0], [gap, 0], [150, 0]]),
    road([[0, -150], [0, 0], [0, 150]]), road([[gap, -150], [gap, 0], [gap, 150]]),
  ];
  const corner = [road([[-150, 140], [140, 140]]), road([[140, 140], [140, -150]])]; // close to two edges
  for (const map of [roads(20), roads(26), roads(30), corner]) {
    const net = planNet({ roads: map }, { ground: flat, bounds });
    for (const node of net.junctions) if (node.free) assert.ok(node.arms[0].ux * node.arms[1].ux + node.arms[0].uz * node.arms[1].uz < -0.85);
    assert.ok(net.paths.length, "some of it has traffic");
    assert.ok(live(createTraffic(net, { spacing: 26 }), 400).passed > 0 || !net.junctions.length);
  }
});

test("a street that goes on as another road is one street, however close to a junction", () => {
  const side = road([[0, -150], [0, 0], [0, 150]]),
    [from, to] = [[-150, 0], [150, 0]];
  const parts = {
    bridge: [road([from, [-60, 0]]), road([[-60, 0], [-24, 0]], { bridge: true }), road([[-24, 0], [0, 0], to])],
    turned: [road([[-24, 0], from]), road([[-24, 0], [0, 0], to])],
    wider: [road([from, [-120, 0]]), road([[-120, 0], [0, 0], to], { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } })],
    narrower: [road([from, [-20, 0]], { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } }), road([[-20, 0], [0, 0], to])],
  };
  for (const [name, main] of Object.entries(parts)) {
    const roads = [...main, side],
      zebras = zebrasOf(roads, [[-15, 0], [15, 0], [0, -15], [0, 15]]),
      net = planNet({ roads }, { ground: flat, bounds, signals: [[0, 0]], zebras }),
      sim = createTraffic(net, { spacing: 30, routes: net.zebras.map(routeOver) });
    assert.equal(net.junctions.length, 1, name);
    assert.equal(net.roads.size, roads.length, "all of them have traffic");
    assert.ok(net.zebras.every(({ node }) => node), "the lights hold for each crossing");
    // Those that leave the junction to the west have the lanes for which there is room everywhere.
    const west = net.paths.filter(({ enters, arm }) => enters && arm?.ux < -0.9);
    assert.equal(west.length, name === "wider" || name === "narrower" ? 1 : 2, name);
    // A bridge is as high as it is drawn, right from its ends.
    if (name === "bridge") {
      const deck = deckLevels(main[1], flat);
      for (const { pts } of west) for (const [x, , y] of pts) assert.ok(x < -60 || x > -24 ? y === 0 : y >= Math.min(...deck) - 1e-9, `${y} at ${x}`);
    }
    const { passed } = live(sim, 300);
    assert.ok(passed > 40, `${name}: ${passed} cars`);
    // Nobody waits for good, as cars would stand on the crossing.
    for (const zebra of net.zebras) assert.ok(zebra.walkers.every(({ walked }) => walked > 40), name);
  }
  // Long streets of other widths keep their own lanes, and who leaves the lane that ends waits for a gap.
  const wider = [road([from, [-75, 0]], { kind: "tertiary", w: 9, flow: { oneway: 0, lanes: 2 } }), road([[-75, 0], [0, 0], to]), side],
    lay = () => planNet({ roads: wider }, { ground: flat, bounds }),
    net = lay();
  assert.equal(net.junctions.length, 2);
  assert.deepEqual([...new Set(net.paths.map(({ road: o }) => o?.w).filter(Boolean))].sort(), [14, 9]);
  for (const seed of [1, 2, 3]) assert.ok(live(createTraffic(lay(), { spacing: 30, seed }), 300).passed > 40);
});

test("drivers have a while without anybody who asks, however many wait at a crossing", () => {
  const roads = [road([[-150, 0], [150, 0]])],
    net = planNet({ roads }, { ground: flat, bounds, zebras: zebrasOf(roads, [[0, 0]]) }),
    [zebra] = net.zebras,
    sim = createTraffic(net, { spacing: 1000, routes: Array.from({ length: 6 }, () => routeOver(zebra)) }),
    asked = [];
  // Somebody stands on the crossing for good, so that nobody may walk, and they arrive one after the other.
  const [car] = sim.cars,
    { path, s } = zebra.lanes[0];
  for (const o of sim.walkers) if (o.on) o.on = false;
  for (let i = 0; i < 90 / TICK; i++) {
    for (const o of net.paths) o.cars.length = 0;
    Object.assign(car, { path, s, v: 0 });
    path.cars.push(car);
    sim.step();
    if (i > 40 / TICK) asked.push(zebra.asks);
  }
  const part = asked.filter(Boolean).length / asked.length;
  assert.ok(part > 0.3 && part < 0.6, `they ask for ${part.toFixed(2)} of the time`);
});

test("buses turn off to where there are stops", () => {
  // The street goes straight on without any. The only stop is in the one that begins there.
  const side = road([[0, 0], [0, 150]]),
    main = road([[-150, 0], [0, 0], [150, 0]]),
    stops = [{ x: -9 / METRES, z: 60 / METRES, fx: 1, fz: 0 }],
    lay = () => planNet({ roads: [main, side] }, { ground: flat, bounds, signals: [[0, 0]], stops });
  let ways = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const net = lay(),
      has = net.paths.filter((path) => path.stops.length),
      // So few that no way is ever full, as who waits before one takes another.
      sim = createTraffic(net, { spacing: 90, seed });
    assert.equal(has.length, 1);
    for (let i = 0; i < 300 / TICK; i++) {
      sim.step();
      for (const { type, path, way } of sim.cars) {
        if (type !== "bus" || !way || !path.next.some(({ next }) => next[0] === has[0])) continue;
        ways++;
        assert.ok(way.next[0] === has[0], "a bus passes the street with the stop");
      }
    }
  }
  assert.ok(ways > 0);
});

test("cars stop at lights where only an alley comes in", () => {
  const { junctions, paths } = planNet({ roads: [road([[-150, 0], [20, 0], [150, 0]])] }, { ground: flat, bounds, signals: [[20 / METRES, 0]], zebras: [] });
  assert.equal(junctions.length, 1);
  assert.ok(junctions[0].signal);
  assert.equal(paths.filter(({ junction, across }) => junction && !across).length, 4);
});

/** A junction with only two cars, the later one behind the first on the same lane. */
function pair(first, second) {
  const net = planNet({ roads: cross }, { ground: flat, bounds, signals: [[0, 0]] }),
    sim = createTraffic(net, { spacing: 40 }),
    lane = net.paths.find((path) => !path.across && path.lane === 0 && path.arm?.ux < -0.9),
    [ahead, right] = [0, 1].map((turn) => lane.next.find((way) => way.turn === turn));
  while (lightAt(lane.junction, lane.arm.phase, sim.time) !== "red") sim.step();
  for (const path of net.paths) path.cars.length = 0;
  for (const node of net.junctions) node.inside.clear();
  sim.cars.length = 2;
  [first, second].forEach((tell, i) => {
    const car = Object.assign(sim.cars[i], { type: "car", length: 4.9, haste: 1, v: 0, calls: [], back: null, left: null, pass: false, way: null }, tell({ lane, ahead, right, node: lane.junction }));
    car.path.cars.push(car);
  });
  return { sim, lane, node: lane.junction };
}
test("who follows sees the tail of those that turn off", () => {
  const bus = { type: "bus", length: 9.6 };
  const after = (first, second) => {
    const { sim } = pair(first, second),
      [a, b] = sim.cars,
      { s } = a; // where it stays
    for (let i = 0; i < 6 / TICK; i++) {
      Object.assign(a, { s, v: 0 });
      sim.step();
      if (a.path && b.path) assert.ok(!touch(boxOf(sim, a), boxOf(sim, b)), `it drives into them after ${(i * TICK).toFixed(1)} s`);
    }
  };
  // Its tail is still before the line, on the way across, and there when it has reached the next lane.
  after(({ lane, right }) => ({ ...bus, path: right, s: 1, back: lane }), ({ lane, ahead }) => ({ path: lane, way: ahead, s: lane.length - 22, v: 7 }));
  after(({ lane, right }) => ({ ...bus, path: right, s: 9, back: lane }), ({ lane, ahead }) => ({ path: ahead, s: 0.5, v: 2, back: lane }));
  after(({ right, node }) => ({ ...bus, path: right.next[0], s: 0.5, back: right, left: node }), ({ lane, ahead }) => ({ path: ahead, s: 0.5, v: 2, back: lane }));
});
test("who was held up until the lights changed waits for the next green", () => {
  const { sim, lane, node } = pair(({ lane, ahead }) => ({ path: lane, way: ahead, s: lane.length - 6 }), ({ lane, ahead }) => ({ path: lane, way: ahead, s: 20 })),
    [car] = sim.cars;
  while (lightAt(node, lane.arm.phase, sim.time) !== "red") sim.step();
  Object.assign(car, { path: lane, way: lane.next[0], s: lane.length - 6, v: 0, pass: true });
  if (!lane.cars.includes(car)) lane.cars.unshift(car);
  for (const path of lane.next) path.cars.length = 0;
  while (lightAt(node, lane.arm.phase, sim.time + 1) === "red") {
    sim.step();
    assert.ok(car.path === lane && car.s + car.length / 2 < lane.length + 0.5, "it drives at red");
  }
  for (let i = 0; i < 8 / TICK; i++) sim.step();
  assert.ok(car.path !== lane, "and then goes");
});

test("a guest on the street stops the cars", () => {
  const net = planNet({ roads: cross.slice(0, 2) }, { ground: flat, bounds }),
    sim = createTraffic(net, { spacing: 40 }),
    [x, z] = [40, 5.25];
  sim.guest = [x, z];
  for (let i = 0; i < 40 / TICK; i++) sim.step();
  const near = sim.cars.filter((car) => car.path?.lane === 0 && car.path.pts[0][1] > 0).map((car) => sim.place(car, [])[0] + car.length / 2);
  assert.ok(near.some((nose) => nose > x - 6 && nose < x), "one waits before them");
  assert.ok(near.every((nose) => nose < x || nose > x + 60), "and none has passed for a while");
});

const map = loadRegion(),
  empty = (compact = false, night = { value: 0 }) =>
    createMovingTown(map, { ground: regionGround, occupied: () => false, bounds: region.bounds, compact, night, person: personShape(compact), clothes: peopleMaterial() }),
  moving = (...how) => {
    const town = empty(...how);
    finish(town.populate());
    return town;
  };

test("in the whole town nobody meets anybody, and nothing is stuck after an hour", () => {
  const { traffic } = moving();
  const { passed, crossed } = live(traffic, 60);
  assert.ok(passed > 60 && crossed > 60, `${passed} cars, ${crossed} walks`);
  for (let i = 0; i < 3600 / TICK; i++) traffic.step();
  const { longest, speed } = live(traffic, 60);
  assert.ok(longest < 59 && speed > 2, `${longest} s, ${speed} m/s`);
  const calls = traffic.cars.reduce((sum, { called = 0 }) => sum + called, 0);
  assert.ok(calls > 40, `buses have called ${calls} times`);
});

test("in the whole town nobody walks through anybody on a crossing", () => {
  const { met, pairs, shared } = meet(moving().traffic, 300);
  assert.ok(met > 20 && pairs > 100, `${met} of ${pairs}`);
  assert.ok(shared < 0.15, `${shared} overlap on the pavement at a time`); // it was 1.3 when each walked on a line of their own
});

test("the lamps of the lights show what cars heed", () => {
  const { group, traffic, net, update } = moving(),
    lit = group.children.find((o) => o.isInstancedMesh && o.geometry.type === "CircleGeometry"),
    m = new T.Matrix4(),
    c = new T.Color(),
    shown = Array.from({ length: lit.count }, () => new Set());
  let agree = 0;
  for (let t = 0; t < 45; t += 0.25) {
    update(t, 1, { people: 5, detail: 2.6 });
    for (let i = 0; i < lit.count; i++) {
      lit.getColorAt(i, c);
      const tone = c.g > c.r * 1.5 ? "green" : c.g > c.r * 0.35 ? "amber" : "red";
      shown[i].add(tone);
      // It faces those who come from there.
      lit.getMatrixAt(i, m);
      const [, , , , , , , , ax, , az, , x, , z] = m.elements,
        node = net.junctions.filter((o) => o.signal).sort((a, b) => Math.hypot(a.x - x * METRES, a.z - z * METRES) - Math.hypot(b.x - x * METRES, b.z - z * METRES))[0],
        arm = node.arms.reduce((a, b) => (b.ux * ax + b.uz * az > a.ux * ax + a.uz * az ? b : a));
      if (tone === lightAt(node, arm.phase, traffic.time)) agree++;
    }
  }
  assert.ok(lit.count > 10);
  assert.ok(shown.every(({ size }) => size === 3), shown.map((s) => [...s].join("/")).join(" "));
  assert.equal(agree, lit.count * 180);
});

test("lights that nobody heeds any more stay amber", () => {
  // The street that crossed another one at some lights now does so a little further on.
  const { x, z, arms } = moving().net.junctions.find((o) => o.signal && o.arms.length > 3),
    { ux, uz, edge: { road: main } } = arms.find(({ edge }, i) => arms.some((o, k) => k !== i && o.edge.road === edge.road)), // it goes through
    at = [(x + ux * 20) / METRES, (z + uz * 20) / METRES],
    far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
    next = main.p.findIndex((q, i) => i && far(q, at) + far(at, main.p[i - 1]) - far(q, main.p[i - 1]) < 1e-3),
    roads = [...map.roads.filter((o) => arms.every(({ edge }) => !edge.roads.includes(o))), { ...main, p: main.p.toSpliced(next, 0, at) }, { ...main, p: [[at[0] - uz * 9, at[1] + ux * 9], at, [at[0] + uz * 9, at[1] - ux * 9]] }],
    { group, net, update } = createMovingTown({ ...map, roads }, {
      ground: regionGround, occupied: () => false, bounds: region.bounds, compact: false, night: { value: 0 }, person: personShape(false), clothes: peopleMaterial(),
    }),
    lit = group.children.find((o) => o.isInstancedMesh && o.geometry.type === "CircleGeometry"),
    m = new T.Matrix4(),
    c = new T.Color();
  assert.ok(next > 0 && net.junctions.every((o) => Math.hypot(o.x - x, o.z - z) > 12), "no light there means anything");
  let heads = 0;
  for (let t = 0; t < 45; t += 5) {
    update(t, 1, { people: 5, detail: 2.6 });
    for (let i = 0; i < lit.count; i++) {
      lit.getMatrixAt(i, m);
      if (Math.hypot(m.elements[12] * METRES - x, m.elements[14] * METRES - z) > 25) continue;
      lit.getColorAt(i, c);
      assert.ok(c.g < c.r * 1.5 && c.g > c.r * 0.35, "it is amber");
      heads++;
    }
  }
  assert.ok(heads > 0);
});

test("a town at rest is always the same and costs nothing, and each second counts once", () => {
  const night = { value: 0 },
    seen = { people: 5, detail: 2.6 },
    [a, b] = [moving(false, night), moving()],
    look = ({ group }) => group.children.filter((o) => o.isInstancedMesh && o.visible).map((o) => [...o.instanceMatrix.array]);
  a.update(0, 4, seen);
  b.update(0, 4, seen);
  assert.deepEqual(look(a), look(b));
  const versions = () => a.group.children.map((o) => o.instanceMatrix?.version),
    before = versions();
  a.update(0, 4, seen);
  assert.deepEqual(versions(), before, "it was drawn anew for nothing");
  const { time } = a.traffic;
  for (let i = 1; i <= 60; i++) a.update(i / 30, 4, seen);
  assert.ok(Math.abs(a.traffic.time - time - 2) < 0.06, `${a.traffic.time - time} s`);
  assert.notDeepEqual(look(a), look(b));
  // The lamps of cars are there by night only.
  const lit = () => a.group.children.filter((o) => o.isPoints || o.material.blending === T.AdditiveBlending).map((o) => o.visible);
  assert.deepEqual(lit(), [false, false]);
  night.value = 1;
  a.update(2, 4, seen);
  assert.deepEqual(lit(), [true, true]);
  // From afar people are too small to be seen.
  const people = a.group.children.find((o) => o.userData.people);
  assert.ok(people.visible);
  a.update(2, 9, seen);
  assert.ok(!people.visible);
});

test("a town shows before anybody walks in it, and they come also while its time stands still", () => {
  const town = empty(),
    seen = { people: 5, detail: 2.6 },
    people = () => town.group.children.filter((o) => o.userData.people);
  town.update(0, 4, seen);
  const cars = town.group.children.filter((o) => o.isInstancedMesh && o.count && o.visible).length;
  assert.ok(cars > 0 && !people().length && !town.group.userData.ways);
  const steps = town.populate();
  steps.next();
  town.update(0, 4, seen);
  assert.ok(!people().length, "half of them");
  finish(steps);
  assert.deepEqual(people().map((o) => o.visible), [false], "before they have a place");
  town.update(0, 4, seen);
  const [{ visible, count, instanceMatrix: { array } }] = people();
  assert.ok(visible && count > 300);
  for (let i = 0; i < count; i++) assert.ok(array[16 * i + 12] || array[16 * i + 14], `the ${i}th is nowhere`);
});

test("who is in a close view is drawn finer, and once", () => {
  const town = createMovingTown(map, {
    ground: regionGround, occupied: () => false, bounds: region.bounds, compact: false, night: { value: 0 }, person: personShape(), finePerson: finePersonShape(), clothes: peopleMaterial(),
  });
  finish(town.populate());
  const [plain, fine] = town.group.children.filter((o) => o.userData.people),
    seen = { people: 5, fine: 1.1, detail: 2.6 },
    camera = new T.OrthographicCamera(),
    m = new T.Matrix4(),
    placed = (mesh) => Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, m), m.elements.slice()));
  town.update(0, 4, seen, null, camera);
  assert.ok(!fine.visible && placed(plain).every((e) => Math.hypot(e[0], e[2]) > 1e-3), "from afar all are plain");
  const all = placed(plain),
    look = (i, width, time = 0) => {
      const [x, y, z] = all[i].slice(12);
      camera.position.set(x + 3, y + 4, z + 2);
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
      town.update(time, width, seen, null, camera);
    };
  for (const [i, time] of [[0, 0], [Math.floor(all.length / 2), 0], [all.length - 1, 0], [3, 1.5]]) {
    look(i, 0.4, time);
    const near = placed(fine),
      hidden = placed(plain).flatMap((e, k) => (Math.hypot(e[0], e[2]) < 1e-3 ? [k] : []));
    assert.ok(fine.visible && near.length && near.length < all.length / 2, `${near.length} of ${all.length}`);
    assert.equal(hidden.length, near.length);
    hidden.forEach((k, n) => {
      assert.deepEqual(near[n].slice(12), placed(plain)[k].slice(12), "in the same place");
      for (const name of ["wears", "stride"]) {
        const [a, b] = [fine, plain].map((o) => o.geometry.attributes[name]);
        assert.deepEqual([...a.array.slice(n * a.itemSize, (n + 1) * a.itemSize)], [...b.array.slice(k * b.itemSize, (k + 1) * b.itemSize)], name);
      }
      assert.deepEqual([...fine.instanceColor.array.slice(n * 3, n * 3 + 3)], [...plain.instanceColor.array.slice(k * 3, k * 3 + 3)]);
    });
  }
  const { version } = fine.instanceMatrix;
  town.update(1.5, 0.4, seen, null, camera);
  assert.equal(fine.instanceMatrix.version, version, "it was drawn anew for nothing");
  town.update(1.5, 9, seen, null, camera);
  assert.ok(!fine.visible && !plain.visible, "nobody is seen from afar");
});

test("cars stand on their street, and their lamps shine from its height", () => {
  const { group, traffic } = moving(true, { value: 1 }),
    m = new T.Matrix4(),
    p = new T.Vector3();
  const it = moving(true, { value: 1 });
  it.update(0, 1, { people: 5, detail: 2.6 });
  let count = 0;
  for (const mesh of it.group.children.filter((o) => o.isInstancedMesh && o.geometry.attributes.hatch))
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      assert.ok(p.y > regionGround(p.x, p.z) - 0.004, `a car is ${(regionGround(p.x, p.z) - p.y) * 91} m below the ground`);
      count++;
    }
  assert.equal(count, traffic.cars.length);
  // Two lamps at the nose of each car, about as high as a knee.
  const spots = it.group.children.find((o) => o.isPoints).geometry.attributes.position,
    shine = Array.from({ length: spots.count }, (_, i) => [spots.getX(i), spots.getY(i), spots.getZ(i)]);
  for (const car of it.traffic.cars.filter(({ path }) => path)) {
    const [x, z, y, ux, uz, , size] = it.traffic.place(car, []);
    if (size < 1) continue;
    const at = [1, -1].map((s) => [x + (ux * s * car.length) / 2, z + (uz * s * car.length) / 2]);
    for (const [u, v] of at) assert.ok(shine.some(([a, b, c]) => Math.hypot(a * METRES - u, c * METRES - v) < 0.6 && b - y > 0.002 && b - y < 0.02), `${car.type} has no lamp`);
  }
  assert.ok(group.children.length <= 8, "as many draw calls");
});

test("vans and buses keep the paint of their body, their lamps and their size", () => {
  for (const [type, long] of [["van", 5.8], ["bus", 9.6], ["minibus", 7]]) {
    const g = vehicleShape(type),
      { position, coat, shine, back } = g.attributes;
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox.max.x - g.boundingBox.min.x - long) < 0.3);
    assert.ok(g.boundingBox.min.y >= 0 && g.boundingBox.max.y > 2 && g.boundingBox.max.y < 3.5);
    const kinds = new Set(coat.array.map((n) => Math.round(n * 100)));
    assert.deepEqual([...kinds].sort((a, b) => a - b), [0, 72, 100]);
    assert.ok(shine.array.some(Boolean) && shine.array.some((n) => !n));
    assert.equal(back.count, position.count);
  }
});

test("traffic that somebody settles in steps goes on like any other", () => {
  const make = (more) => {
      const net = planNet({ roads: cross }, { ground: flat, bounds, signals: [[0, 0]], zebras: zebrasOf(cross, [[-15, 0], [15, 0]]) });
      return createTraffic(net, { spacing: 40, routes: net.zebras.map(routeOver), ...more });
    },
    placesOf = ({ cars }) => cars.map(({ s, v, born }) => [s, v, born]);
  const now = make(),
    later = make({ warm: false });
  assert.ok(now.settled && !later.settled);
  later.settling.next();
  assert.ok(!later.settled, "one step is not all of it");
  assert.notDeepEqual(placesOf(later), placesOf(now));
  for (const _ of later.settling);
  assert.ok(later.settled);
  assert.deepEqual(placesOf(later), placesOf(now));
  for (const sim of [now, later]) for (let i = 0; i < 100; i++) sim.step();
  assert.deepEqual(placesOf(later), placesOf(now));
});
