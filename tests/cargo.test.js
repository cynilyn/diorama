// Goods on the bare pavement along the railways and the harbours of European towns.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf } from "#maker/faults.mjs";
import { between, curve, gap, inside, rectangle } from "#maker/geometry.mjs";
import { overlap } from "#maker/rows.mjs";
import { obstacles } from "#maker/landmarks.mjs";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example, plain } from "./examples.mjs";

registerTown(example("markenau")); // the last one wins
const { landmarkSites } = await import("#engine/european-landmarks.js"),
  { LANDMARKS, outlineOf } = await import("#engine/landmark-kinds.js");
const rail = [[-150, -100], [150, -100]],
  streets = [{ kind: "minor", straight: true, p: [[-150, -20], [150, -20]] }],
  zoneAt = ([, z]) => (z < -25 && z > -96 ? "station" : "row"),
  town = (more) => complete(plain({ theme: "european", grid: true, zoneAt, streets, rail, ...more })),
  cargoOf = (plan) => plan.landmarks.filter(({ kind }) => kind === "cargo");

test("goods stand beside a railway where the plan leaves the ground bare, free of all else", () => {
  const plan = town({ paths: [[[-60, -20], [-60, -90]]], sites: [{ keep: rectangle(40, -80, 50, 20), buildings: [] }] }),
    all = cargoOf(plan),
    { landmarks, ...rest } = plan;
  assert.ok(all.length >= 3, `${all.length}`);
  for (const [i, cargo] of all.entries()) {
    assert.equal(cargo.look, "goods");
    assert.ok(cargo.ring.every((q) => zoneAt(q) === "station"), "beyond the pavement");
    assert.ok(between(curve(plan.rail), cargo.ring) >= 6, "on the track");
    assert.ok(between(curve(plan.paths[0]), cargo.ring) >= 2, "on a path");
    for (const { name, ring, line, reach } of obstacles({ ...rest, landmarks: [] })) assert.ok(ring ? !cargo.ring.some((q) => inside(ring, q)) : between(line, cargo.ring) > reach, `on ${name}`);
    for (const other of all.slice(0, i)) assert.ok(gap([cargo.x, cargo.z], [other.x, other.z]) > 20);
  }
  assert.ok(!plan.sites3d.some(([name]) => name === LANDMARKS.cargo.name), "no place that one would go to see");
  assert.deepEqual(faultsOf(plan, layOut(plan)).filter((text) => /cargo/.test(text)), []);
});

test("a harbour gets nets and barrels behind its quay, with the water at its back", () => {
  const sea = [[-400, 80], [400, 80], [400, 400], [-400, 400]],
    plan = town({
      rail: [], sea, shore: sea.slice(0, 2), quays: [[10, [[-90, 80], [90, 80]]]],
      zoneAt: ([, z]) => (z > 10 && z < 80 ? "station" : "row"), height: ([, z]) => 2 + Math.max(0, 80 - z) * 0.05,
    }),
    all = cargoOf(plan);
  assert.ok(all.length >= 3, `${all.length}`);
  for (const { look, ring, turn } of all) {
    assert.equal(look, "harbour");
    assert.equal(turn, 180);
    assert.ok(between(plan.quays[0][1], ring) > 10, "on the wall of the quay");
  }
});

test("no goods lie in a square, on steep ground, in other towns, or beside those that a plan has told", () => {
  // Pavement far from the railway is a square.
  assert.deepEqual(cargoOf(town({ zoneAt: ([x, z]) => (Math.abs(x - 60) < 40 && z > 0 && z < 60 ? "station" : "row") })), []);
  assert.deepEqual(cargoOf(town({ height: ([x]) => 40 + x * 0.12 })), []);
  assert.deepEqual(cargoOf(town({ theme: undefined, zoneAt: ([, z]) => (z < -25 && z > -96 ? "station" : "old") })), []);
  // What the ponds and the parks of a plan take is not bare, and no ground is moved for goods: a railway would get a step.
  const pond = rectangle(0, -75, 120, 30),
    park = rectangle(0, -65, 200, 50);
  for (const { ring } of cargoOf(town({ ponds: [{ p: pond }] }))) assert.ok(between([...pond, pond[0]], ring) > 8);
  for (const { ring } of cargoOf(town({ areas: [{ kind: "park", ring: park }] }))) assert.ok(between([...park, park[0]], ring) > 0 && !inside(park, ring[0]));
  for (const slope of [0.02, 0.07]) {
    const height = ([x]) => 60 + x * slope,
      told = (more) => faultsOf(town({ height, ...more }), layOut(town({ height, ...more })));
    assert.deepEqual(told({}).filter((text) => /railway|climbs|cargo/.test(text)), []);
  }
  assert.equal(cargoOf(town({ landmarks: [{ kind: "cargo", x: 0, z: -60 }] })).length, 1);
});

test("the models stay on their ground and are sound", () => {
  for (const look of LANDMARKS.cargo.look) for (let k = 0; k < 6; k++) {
    const landmark = { kind: "cargo", look, x: 30 + k, z: -20, turn: k * 50 },
      sites = landmarkSites([landmark]),
      outline = outlineOf(landmark, 0.4),
      list = [];
    assert.equal(new Set(sites.map(({ key }) => key)).size, 3);
    for (const site of sites) site.draw(new Proxy({}, { get: (_, kind) => (x, y, z, ...args) => {
      const [u, v] = [site.x * 150 + x, site.z * 150 + z];
      assert.ok(Math.hypot(x, z) < 6.5, `${look}: ${kind} far from the middle of its heap, by whose ground it stands`);
      list.push({ kind, args: [u, y, v, ...args] });
    } }));
    assert.ok(list.length > 40);
    for (const { kind, args } of list) {
      const [x, y, z, w, h, d] = args,
        yaw = kind === "roof" ? args[7]?.yaw ?? 0 : args[7] ?? 0,
        r = kind === "cylinder" ? Math.max(w, h) : 0,
        places = ["box", "beam", "roof"].includes(kind) ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * w * Math.cos(yaw) + j * d * Math.sin(yaw)) / 2, z + (j * d * Math.cos(yaw) - i * w * Math.sin(yaw)) / 2])
          : [[x - r, z], [x + r, z], [x, z - r], [x, z + r]];
      assert.ok([x, y, z].every(Number.isFinite));
      for (const [u, v] of places) assert.ok(inside(outline, [u, v]), `${look} ${k}: ${kind} at ${u}, ${v}`);
    }
  }
});

test("towns without landmarks do not hand their goods to the next one", () => {
  const count = () => cargoOf(town()).length;
  assert.equal(count(), count());
  assert.deepEqual(cargoOf(town({ rail: [] })), []);
});

test("goods are left out where the block became one of houses", () => {
  let [kept, left] = [0, 0];
  for (const [wide, from, to] of [[15, -96, -60], [30, -96, -50], [60, -90, -30], [150, -96, -25]]) {
    const plan = town({ zoneAt: ([x, z]) => (Math.abs(x) < wide && z > from && z < to ? "station" : "row") }),
      made = layOut(plan),
      { landmarks = [] } = filesOf(plan, made).config;
    left += cargoOf(plan).length - landmarks.length;
    kept += landmarks.length;
    for (const landmark of landmarks) {
      const ring = outlineOf(landmark);
      for (const { p } of made.buildings) assert.ok(!overlap(p, ring), `a house in the goods at ${landmark.x}, ${landmark.z}`);
      for (const { p, w } of made.streets) assert.ok(between(p, ring) > w / 2, `a lane through the goods at ${landmark.x}, ${landmark.z}`);
    }
  }
  assert.ok(kept > 2 && left > 0, `${kept} kept and ${left} left out`);
});
