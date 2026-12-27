// Holds the poles and wires of one of the example towns against its map, its houses, its people and
// all else that is drawn around them. Each town needs a process of its own, so each has its own test.
import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { boxOf, inside, toLine } from "#maker/geometry.mjs";
import { layOut } from "#maker/town.mjs";
import * as T from "three";
import { example } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      own = { canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) });
    return Object.assign(canvas, { getContext: () => context });
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
export const phone = { value: false };
globalThis.window = { matchMedia: () => ({ matches: phone.value }), navigator: { userAgent: "" } };

const UNIT = 150,
  METRE = 1.65 / UNIT; // of height
const metres = (p) => p.map((q) => [q[0] * UNIT, q[1] * UNIT]);

/** The town `name` with every part of it drawn close up, `turn` telling where to begin. */
export async function drawn(name, turn = 1) {
  registerTown(example(name)); // the last one wins
  const { addRegion } = await import("#engine/region.js"),
    { default: { chunks } } = await import("#town/region.json"),
    region = addRegion(new T.Scene()),
    fixed = new Set(region.group.children),
    camera = new T.OrthographicCamera(-1.2, 1.2, 1.2, -1.2, -70, 220),
    look = (x, z, width = 1.2) => {
      Object.assign(camera, { left: -width, right: width, top: width, bottom: -width });
      camera.updateProjectionMatrix();
      const at = new T.Vector3(x, 0.05, z);
      camera.position.setFromSphericalCoords(58, 0.6, 0.4).add(at);
      camera.lookAt(at);
      camera.updateMatrixWorld();
      for (let n = 0; region.update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
    };
  for (let x = -1.5; x < 2; x++) for (let z = -1.5; z < 2; z++) look(x * turn, z * turn);
  const nears = region.group.children.filter((o) => !fixed.has(o) && o.userData.houses);
  assert.equal(nears.length, chunks[0] * chunks[1], "all parts of the town are drawn");
  return { ...region, map: region.walkMap, nears, look };
}
/** Where the instances of some meshes stand, in metres. */
const places = (meshes) => meshes.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => {
  const m = new T.Matrix4();
  mesh.getMatrixAt(i, m);
  return [m.elements[12] * UNIT, m.elements[14] * UNIT];
}));

export async function hold(name, least) {
  const town = await drawn(name),
    { map, nears, group } = town,
    { poles } = map,
    { plan } = await import(pathToFileURL(`${example(name)}plan.mjs`).href),
    { regionGround: ground } = await import("#engine/region.js"),
    { crossingsOf, indexOf } = await import("#engine/regional-streets.js"),
    { homePlots } = await import("#engine/home-plots.js"),
    { onWire, wiresOf } = await import("#engine/lane-poles.js"),
    { isJetty } = await import("#engine/pier-gear.js"),
    { wallsOf } = await import("#engine/old-yards.js");
  const list = poles.list.map((o) => ({ ...o, q: [o.x * UNIT, o.z * UNIT] })),
    say = ({ q }) => `the pole at ${q.map(Math.round)}`,
    gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  test(`${name}: signs, goods, outdoor units, graves, jetties and yards are really drawn`, () => {
    // As the town is drawn here anyway: each of these has tests of its own, which pass without region.js.
    const count = town.nears.map((o) => o.userData.count),
      sum = (key) => count.reduce((n, o) => n + o[key], 0);
    assert.ok(sum("gear") > 40 && sum("goods") > 10, `${sum("gear")} units and pipes, ${sum("goods")} goods`);
    const shops = map.buildings.filter((b) => b.shop).length;
    assert.ok(town.nears.filter((o) => o.userData.writing?.parent === o).length >= Math.min(4, shops / 6), "signs");
    const corners = town.nears.flatMap((o) => o.children.filter((m) => !m.isInstancedMesh && m.geometry.attributes.facade).map((m) => m.geometry.attributes.position));
    /** How many corners lie less than so many metres from a place, and between two heights above it, in metres. */
    const at = ([x, z], far, low, high) => {
      const base = ground(x, z);
      let n = 0;
      for (const p of corners)
        for (let i = 0; i < p.count; i++)
          if (Math.abs(p.getX(i) - x) < far / UNIT && Math.abs(p.getZ(i) - z) < far / UNIT && p.getY(i) > base + low * METRE && p.getY(i) < base + high * METRE) n++;
      return n;
    };
    const mounds = map.graves.flatMap(({ list: all }) => all);
    if (name === "moeum") assert.ok(mounds.length > 20);
    if (mounds.length) assert.ok(at([mounds[0].x, mounds[0].z], 2, 0.3, 1.6) > 10, "no mound");
    const jetties = map.piers.filter((o) => isJetty(o, UNIT));
    if (name === "noeulpo") assert.equal(jetties.length, 3);
    for (const { p } of jetties) assert.ok(at(p.at(-1), 2.5, 1.5, 4.5) > 8, "no lamp at the head of a jetty");
    if (name === "noeulpo" || name === "moeum") assert.ok(map.oldYards.length > 0);
    for (const yard of map.oldYards) {
      const { a, b } = wallsOf(yard)[1];
      assert.ok(at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 2, 0.6, 2.4) > 8, "no wall around a yard");
    }
  });
  test(`${name}: the lanes have poles, all of them in old quarters and beside streets without marked lanes`, () => {
    assert.ok(list.length >= least, `${list.length} poles`);
    const { areas } = layOut(plan);
    for (const o of list) {
      assert.ok(["service", "minor", "tertiary"].includes(o.road.kind) && !o.road.flow && !o.road.bridge && !o.road.sunk, `${say(o)} at a ${o.road.kind}`);
      const { zone } = areas.find(({ ring, zone }) => zone && inside(ring, o.q)) ?? {};
      assert.ok(["old", "village", "villa", "hill", "waterfront", "yard", "farm"].includes(zone), `${say(o)} in "${zone}"`);
    }
  });

  test(`${name}: no pole stands on a street, a crossing, a corner, a bridge or the tracks`, () => {
    const { zebras, stops } = crossingsOf(indexOf(map));
    for (const o of list) {
      for (const road of map.roads) {
        const { d } = toLine(metres(road.p), o.q),
          off = d - (road.kind === "path" ? 1.6 : road.w / 2);
        const least = road.kind === "rail" ? 5 : road.bridge || road.sunk ? 4 : 0.2;
        assert.ok(off > least, `${say(o)} is ${off.toFixed(2)} m from the ${road.kind}`);
        // Drivers who turn have to see past it. An end of another street, not a joint of one that goes on.
        if (road === o.road || road.kind === "path" || road.kind === "rail" || road.bridge || road.sunk) continue;
        const own = metres(o.road.p);
        for (const [end, next] of [[road.p[0], road.p[1]], [road.p.at(-1), road.p.at(-2)]].map(metres)) {
          const turn = Math.abs((next[0] - end[0]) * o.u + (next[1] - end[1]) * o.v) / gap(end, next);
          if (toLine(own, end).d < 0.5 && turn < 0.5) assert.ok(off > 2, `${say(o)} in the mouth of the ${road.kind}`);
        }
      }
      for (const { x, z, ux, uz, seg } of zebras) {
        const [dx, dz] = [o.q[0] - x * UNIT, o.q[1] - z * UNIT];
        assert.ok(Math.abs(dx * ux + dz * uz) > 4 || Math.abs(dz * ux - dx * uz) > seg.w / 2 + 4, `${say(o)} at a crossing`);
      }
      for (const { x, z } of stops) assert.ok(gap(o.q, [x * UNIT, z * UNIT]) > 6, `${say(o)} at a bus stop`);
    }
  });

  test(`${name}: no pole stands in a house, in water, on a pitch or before a gate or a door`, () => {
    const plots = homePlots(map, UNIT).near([-9, 9, -9, 9]);
    for (const o of list) {
      for (const { p } of map.buildings) assert.ok(!inside(metres(p), o.q) && toLine(metres(p), o.q, true).d > 0.3, `${say(o)} in a wall`);
      for (const { p, w } of map.streams ?? []) assert.ok(toLine(metres(p), o.q).d > w / 2 + 3, `${say(o)} at a stream`);
      for (const { kind, rings } of map.areas) if (["water", "pitch", "playground"].includes(kind)) assert.ok(!inside(metres(rings[0]), o.q), `${say(o)} in ${kind}`);
      for (const { gate } of plots) if (gate) assert.ok(toLine(metres(gate), o.q).d > 1.4, `${say(o)} before a gate`);
      for (const [x, z] of map.parks.flatMap(({ ground }) => ground.flat())) assert.ok(gap(o.q, [x * UNIT, z * UNIT]) > 0.3, `${say(o)} at a car park`);
      for (const { ground } of map.parks) for (const ring of ground) assert.ok(!inside(metres(ring), o.q), `${say(o)} in a car park`);
    }
  });

  test(`${name}: people, trees, parked cars and lamps keep off the poles`, () => {
    const { ways } = group.children.find((o) => o.userData.ways).userData,
      trees = places(nears.flatMap((near) => near.children.filter((o) => o.userData.grove))),
      cars = places(nears.flatMap((near) => near.userData.fleet.cells)),
      posts = nears.flatMap((near) => near.userData.posts);
    assert.ok(ways.length > 3 && trees.length > 20 && cars.length > 5);
    for (const o of list) {
      for (const way of ways) assert.ok(toLine(way, o.q).d > 0.75, `people walk into ${say(o)}`);
      for (const q of trees) assert.ok(gap(o.q, q) > 1, `a tree at ${say(o)}`);
      for (const q of cars) assert.ok(gap(o.q, q) > 1.1, `a car at ${say(o)}`);
      const here = posts.filter(({ x, z }) => gap(o.q, [x * UNIT, z * UNIT]) < 0.8);
      assert.equal(here.length, 1, `${say(o)} is one obstacle for walks, and nothing else stands there`);
    }
  });

  test(`${name}: the poles of a street stand in one row, 28 to 40 m apart`, () => {
    for (const { a, b, around } of poles.spans) {
      const l = gap([a.x * UNIT, a.z * UNIT], [b.x * UNIT, b.z * UNIT]);
      if (around) assert.ok(a.road !== b.road && l <= 42, `${l} m around a corner`);
      else assert.ok(a.road === b.road && a.side === b.side && l >= 24.9 && l <= 40, `${l} m`);
    }
    list.forEach((o, i) => {
      for (const other of list.slice(i + 1)) {
        assert.ok(gap(o.q, other.q) >= 14, `two at ${o.q.map(Math.round)}`);
        if (o.road === other.road) assert.equal(o.side, other.side, `${say(o)} is at the other side`);
      }
    });
    const cans = list.filter((o) => o.cans).length;
    assert.ok(cans > list.length / 8 && cans < list.length / 2, `${cans} of ${list.length} have transformers`);
  });

  test(`${name}: every pole has a wire, and none leads through a house, a tree or the traffic`, () => {
    const trees = places(nears.flatMap((near) => near.children.filter((o) => o.userData.grove))),
      size = { unit: UNIT, vertical: METRE },
      // How high the roofs are drawn, with all that is on them.
      points = nears.flatMap(({ userData: { houses: { whole: { geometry: { attributes: { position: p } } } } } }) => Array.from({ length: p.count }, (_, i) => [p.getX(i) * UNIT, p.getZ(i) * UNIT, p.getY(i)])),
      houses = map.buildings.map((b) => {
        const p = metres(b.p),
          box = boxOf(p);
        return { p, box, eaves: ground(...b.p[0]) + b.h * METRE, top: Math.max(...points.filter(([x, z]) => x > box[0] && x < box[1] && z > box[2] && z < box[3] && inside(p, [x, z])).map((q) => q[2])) };
      }),
      roads = map.roads.filter(({ kind, bridge, sunk }) => kind !== "path" && !bridge && !sunk).map((road) => ({ road, p: metres(road.p) }));
    const held = new Set(poles.spans.flatMap(({ a, b }) => [a, b]));
    for (const o of poles.list) assert.ok(held.has(o), "a pole without a wire");
    const wires = [
      ...poles.spans.flatMap(({ a, b }) => wiresOf(a, b, size).map((wire) => ({ wire, to: 1 }))),
      // Those to a house end at its wall.
      ...poles.list.flatMap(({ drops }) => drops.map((wire) => ({ wire, to: 0.97, home: true }))),
    ];
    assert.ok(wires.some(({ home }) => home));
    for (const { wire, to, home } of wires)
      for (let k = 0; k <= 30; k++) {
        const [x, y, z] = onWire(wire, (to * k) / 30, METRE),
          q = [x * UNIT, z * UNIT],
          high = (y - ground(x, z)) / METRE;
        // At its very edge a house is only as high as its walls, wherever its ridge is.
        for (const { p, eaves, top: ridge } of houses) if (inside(p, q)) {
          const top = toLine(p, q, true).d < 0.5 ? eaves + 0.5 * METRE : ridge;
          assert.ok(y > top, `a wire leads ${((top - y) / METRE).toFixed(1)} m below the top of a house at ${q.map(Math.round)}`);
        }
        assert.ok(high > 2, `a wire ${high.toFixed(1)} m above the ground at ${q.map(Math.round)}`);
        if (high < 4.5) for (const { road, p } of roads) assert.ok(toLine(p, q).d > road.w / 2, `a wire ${high.toFixed(1)} m above the ${road.kind} at ${q.map(Math.round)}`);
        if (!home) for (const tree of trees) assert.ok(gap(tree, q) > 0.4, `a wire in the tree at ${tree.map(Math.round)}`);
      }
  });
  return town;
}
