// The example with a hill, a railway and a harbour: nothing stands where it cannot, with this seed or
// another, and what was modelled by hand fits into it.
import assert from "node:assert/strict";
import test from "node:test";
import { along, curve, inside, lengthOf, meet, toLine } from "#maker/geometry.mjs";
import { layOut } from "#maker/town.mjs";
import { plan } from "#town/plan.mjs";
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
const { createRegionalModels, regionalSites } = await import("#engine/regional-models.js");
const { addRegion, loadRegion } = await import("#engine/region.js");
const { default: region } = await import("#town/region.json");

const town = layOut(plan),
  { buildings, streets } = town;
const overlap = (p, q) =>
  p.some((a) => inside(q, a)) || q.some((a) => inside(p, a)) ||
  p.some((a, i) => q.some((c, k) => meet(a, p[(i + 1) % p.length], c, q[(k + 1) % q.length])));
/** Metres between a line and an outline, 0 where the line runs through it. */
function between(line, ring) {
  const closed = [...ring, ring[0]];
  if (line.some((q) => inside(ring, q))) return 0;
  for (let i = 1; i < line.length; i++) for (let k = 1; k < closed.length; k++) if (meet(line[i - 1], line[i], closed[k - 1], closed[k])) return 0;
  return Math.min(...ring.map((q) => toLine(line, q).d), ...line.map((q) => toLine(closed, q).d));
}

for (const seed of [plan.seed, 3, 8])
  test(`no building reaches into another, a street, the railway or the water, with the seed ${seed}`, () => {
    const { buildings, streets } = seed === plan.seed ? town : layOut({ ...plan, seed }),
      rail = curve(plan.rail),
      streams = plan.streams.map(({ p }) => curve(p));
    assert.ok(buildings.length > 250, `${buildings.length}`);
    for (const [i, { p }] of buildings.entries()) {
      const at = p[0].map(Math.round).join(", ");
      assert.ok(p.every((q) => q.every((n) => Math.abs(n) < plan.size / 2)), `beyond the map at ${at}`);
      for (const { p: other } of buildings.slice(i + 1)) assert.ok(!overlap(p, other), `two in one place at ${at}`);
      for (const street of streets) assert.ok(between(street.p, p) > street.w / 2, `on the ${street.kind} at ${at}`);
      assert.ok(between(rail, p) > 6 && !overlap(plan.sea, p), `on the line or in the sea at ${at}`);
      for (const stream of streams) assert.ok(between(stream, p) > 4, `in a stream at ${at}`);
    }
  });

test("what is placed by hand stands on ground that is kept for it", () => {
  for (const { keep, buildings } of plan.sites)
    for (const { p } of buildings) for (const q of p) assert.ok(inside(keep, q), `${q.map(Math.round)}`);
});

test("another stream takes only the houses in its way", () => {
  const more = layOut({ ...plan, streams: [...plan.streams, { kind: "stream", p: [[-60, -280], [-52, -270]] }] });
  assert.ok(more.buildings.length > 0.95 * buildings.length, `${more.buildings.length}`);
  assert.throws(() => layOut({ ...plan, streams: [{ kind: "canal", p: [[-60, -280], [-52, -270]] }] }), /canal/);
});

test("streets end on land, and none is too steep", () => {
  const streams = plan.streams.map(({ p }) => curve(p)),
    wet = (q) => streams.some((p) => toLine(p, q).d < 8) || inside(plan.sea, q);
  for (const { kind, p } of streets) {
    const at = p[0].map(Math.round).join(", ");
    // An end that no other street goes on from.
    if (kind !== "path")
      for (const q of [p[0], p.at(-1)])
        if (streets.filter((o) => o.kind !== "path" && toLine(o.p, q).d < 0.1).length < 2) assert.ok(!wet(q), `the ${kind} at ${q.map(Math.round)} ends in the water`);
    for (let s = 0; s + 6 <= lengthOf(p); s += 2) {
      const [a, b] = [along(p, s), along(p, s + 6)];
      if (kind !== "path" && [a, b].some(wet)) continue; // on a bridge
      const steep = Math.abs(plan.height(a) - plan.height(b)) / 6;
      // The paths on the hill are as steep as stairs.
      assert.ok(steep < (kind === "path" ? 0.42 : 0.22), `${Math.round(steep * 100)}% on the ${kind} at ${a.map(Math.round)}, from ${at}`);
    }
  }
});

test("the ground is level below the station, and water lies at its lowest", () => {
  const { terrain } = region,
    bytes = Buffer.from(terrain.data, "base64"),
    step = terrain.spacing * 150,
    at = (x, z) => bytes.readUInt16LE((Math.round((z + 300) / step) * terrain.cols + Math.round((x + 300) / step)) * 2) / 100;
  const platform = [-60, -30, 0, 30, 60].map((x) => at(x, -104));
  assert.ok(Math.max(...platform) - Math.min(...platform) < 0.1, `${platform}`);
  for (const q of [[0, 230], [-200, 250], [280, 280]]) assert.equal(at(...q), 0);
  assert.ok(at(-104, -264) > 40, "the hill");
});

test("the tracks and the first street lie level where the streams go below them", () => {
  for (const [line, from, to] of [[plan.rail, -240, -90], [plan.streets.find(({ name }) => name === "front").p, -190, -105]]) {
    const heights = [];
    for (let i = 1; i < line.length; i++)
      for (let k = 0; k < 20; k++) {
        const q = [0, 1].map((j) => line[i - 1][j] + ((line[i][j] - line[i - 1][j]) * k) / 20);
        if (q[0] > from && q[0] < to) heights.push(plan.height(q));
      }
    assert.ok(heights.length > 15);
    assert.ok(Math.max(...heights) - Math.min(...heights) < 0.2, `${Math.min(...heights)} to ${Math.max(...heights)} m`);
  }
});

test("quays run along the edge of the sea, and the concrete beside them ends there", () => {
  for (const ring of plan.aprons) for (const q of ring) assert.ok(!inside(plan.sea, q) || toLine(plan.sea, q, true).d < 1.5, `${q}`);
  for (const [, line] of plan.quays)
    for (const q of line) assert.ok(toLine(plan.sea, q, true).d < 2.6, `${q}`);
});

/* ---------- What was modelled by hand ---------- */

const slope = (x, z) => 0.05 + 0.01 * x - 0.02 * z;

test("each model stays within its box, and its faces are sound", () => {
  const models = createRegionalModels(slope, new T.MeshLambertMaterial());
  models.update(() => 1, { intersectsBox: () => true });
  models.group.updateMatrixWorld(true);
  const meshes = [];
  models.group.traverse((o) => o.isMesh && meshes.push(o));
  assert.ok(meshes.length > regionalSites.length);
  for (const { geometry } of meshes) {
    const { position, normal } = geometry.attributes;
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox,
      home = regionalSites.some(({ box: [x0, x1, z0, z1] }) => min.x > x0 - 0.02 && max.x < x1 + 0.02 && min.z > z0 - 0.02 && max.z < z1 + 0.02);
    assert.ok(home, `${min.toArray()} to ${max.toArray()}`);
    for (let i = 0; i < position.count; i++) {
      const l = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      assert.ok(Math.abs(l - 1) < 1e-4, "a normal without its length");
    }
  }
});

test("a gable slopes on two sides and is closed on the others", () => {
  const models = createRegionalModels(() => 0, new T.MeshLambertMaterial()),
    church = regionalSites.findIndex(({ key }) => key === "church"),
    { position, normal } = models.group.children[church].geometry.attributes;
  const [[x0, x1, z0, z1]] = [regionalSites[church].box],
    leaning = new Set();
  for (let i = 0; i < position.count; i++) {
    assert.ok(position.getX(i) > x0 && position.getX(i) < x1 && position.getZ(i) > z0 && position.getZ(i) < z1);
    const up = normal.getY(i);
    if (up > 0.1 && up < 0.95) leaning.add([normal.getX(i), normal.getZ(i)].map((n) => Math.sign(+n.toFixed(3))).join());
  }
  assert.ok(leaning.has("1,0") && leaning.has("-1,0"), [...leaning].join(" "));
});

test("the station of the map is the one that was modelled, and no house stands in a model", () => {
  const models = createRegionalModels(slope, new T.MeshLambertMaterial());
  assert.equal(region.stations.length, 1);
  for (const { x, z } of region.stations) assert.ok(models.hasStation(x, z));
  const { buildings } = loadRegion();
  assert.ok(buildings.length > 270);
  for (const b of buildings) {
    assert.ok(!models.replaces(b), `the plan has a house at ${b.p[0]}`);
    // Not even with a corner.
    for (const { key, box: [x0, x1, z0, z1] } of regionalSites) {
      const ring = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      assert.ok(!b.p.some((q) => inside(ring, q)) && !ring.some((q) => inside(b.p, q)), `a house at ${b.p[0].map((n) => Math.round(n * 150))} reaches into ${key}`);
    }
  }
});

test("the town is drawn as a piece of ground, with boats at its quays and no tree on them or in a house", () => {
  const { group, update } = addRegion(new T.Scene()),
    camera = new T.OrthographicCamera(-1.2, 1.2, 1.2, -1.2, -70, 220),
    fixed = new Set(group.children);
  assert.ok(group.getObjectByName("cut-edge"));
  const at = new T.Vector3(0.3, 0.05, 1.2);
  camera.position.setFromSphericalCoords(58, 0.6, 0.4).add(at);
  camera.lookAt(at);
  camera.updateMatrixWorld();
  for (let n = 0; update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  // Hulls rise from the water within some metres of the quay.
  const hulls = [...fixed].filter((o) => o.isMesh && o.geometry.attributes.facade).flatMap(({ geometry: { attributes: { position: p } } }) =>
    Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)])).filter(([x, y, z]) => x > -0.1 && x < 0.7 && z > 187.5 / 150 && z < 193 / 150 && y > 0.005 && y < 0.03);
  assert.ok(hulls.length > 60, `${hulls.length}`);
  const trees = group.children.filter((o) => !fixed.has(o)).flatMap((near) => near.children.filter((o) => o.userData.grove)).flatMap((mesh) => {
    const m = new T.Matrix4();
    return Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, m), [m.elements[12], m.elements[14]]));
  });
  assert.ok(trees.length > 20, `${trees.length}`);
  for (const q of trees) assert.ok(!loadRegion().buildings.some(({ p }) => inside(p, q)), `a tree in the house at ${q}`);
  for (const q of trees) for (const { apron } of loadRegion().quays) assert.ok(!inside(apron, q), `a tree on the quay at ${q}`);
});
