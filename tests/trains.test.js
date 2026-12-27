// The trains come from both ends in turn, stop at the platform, and never leave the map.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { TRAIN, createTrains, headAt, heightOfTracks, joinTracks, planTrains, pointAt, travelled } from "#engine/trains.js";

const UNIT = 150,
  m = (list) => list.map((q) => q.map((v) => v / UNIT)),
  tracks = [{ p: m([[-300, 0], [0, 10], [300, 0]]) }, { p: m([[300, 5], [0, 15], [-300, 5]]) }],
  station = [{ x: 0, z: 12 / UNIT }];

test("tracks that bridges have cut are whole again, in whatever order and direction the pieces come", () => {
  const p = m([[0, 0], [10, 0], [20, 5], [30, 5]]),
    twice = [p[1], p[1], p[2]], // a point may stand in it twice
    piece = (a, b, turned) => ({ kind: "rail", p: turned ? p.slice(a, b + 1).reverse() : p.slice(a, b + 1) }),
    whole = joinTracks([piece(2, 3), { kind: "primary", p: m([[0, 0], [5, 5]]) }, piece(0, 1, true), { kind: "rail", p: twice }, { kind: "rail", p: [p[2]] }]);
  assert.equal(whole.length, 1);
  const line = whole[0].p[0][0] === 0 ? whole[0].p : whole[0].p.toReversed();
  assert.deepEqual(line, p);
});

test("on two tracks trains keep to the left, one direction after the other, and none is there in between", () => {
  const services = planTrains(tracks, station, UNIT);
  assert.deepEqual(services.map(({ way }) => way), [1, -1]);
  assert.notEqual(services[0].track, services[1].track);
  for (const { track, way } of services) {
    const a = pointAt(track, track.length / 2, UNIT),
      other = pointAt(services.find((o) => o.track !== track).track, track.length / 2, UNIT);
    // Left of who drives east (+x) is north (-z).
    assert(way > 0 ? a.z < other.z : a.z > other.z, `way ${way}`);
  }
  const seen = [0, 0];
  let both = 0, none = 0;
  for (let t = 0; t < 2 * services[0].cycle; t += 0.5) {
    const heads = services.map((o) => headAt(o, t));
    if (heads.every((h) => h !== null)) both++;
    if (heads.every((h) => h === null)) none++;
    heads.forEach((h, i) => (seen[i] += h !== null));
  }
  assert.equal(both, 0);
  assert(none > 10 && seen.every((n) => n > 50), `${none} ${seen}`);
  // A line with one track takes both directions as well.
  const single = planTrains(tracks.slice(0, 1), [], UNIT);
  assert(single.length === 2 && single[0].track === single[1].track && single.every(({ stop }) => stop === null));
  assert.deepEqual(planTrains([{ p: m([[0, 0], [40, 0]]) }], [], UNIT), [], "a siding is too short for a train");
});

test("a train slows down, stands before the station and speeds up again, without a jump", () => {
  for (const { length, stop, lasts, track, way } of planTrains(tracks, station, UNIT)) {
    let last = 0, stood = 0;
    for (let t = 0; t <= lasts; t += 0.1) {
      const s = travelled(t, length, stop);
      assert(s >= last - 1e-9 && s - last < 1.6, `${last} to ${s}`);
      if (t && s === last) stood++;
      last = s;
    }
    assert(stood > 80, `${stood / 10} s at the platform`);
    assert(Math.abs(last - length) < 1.6, "it leaves the map");
    const middle = stop - TRAIN / 2,
      { x } = pointAt(track, way > 0 ? middle : track.length - middle, UNIT);
    assert(Math.abs(x * UNIT) < 1, "its middle is at the station");
  }
});

test("a train is cut at the edge of the map, as the ground is", () => {
  const bounds = [-250, 250, -200, 200].map((v) => v / UNIT);
  class Batch {
    position = []; normal = []; color = []; index = [];
    push(x, y, z, nx, ny, nz) {
      this.position.push(x, y, z);
      this.normal.push(nx, ny, nz);
      return this.position.length / 3 - 1;
    }
    mesh(material) {
      const g = new T.BufferGeometry();
      for (const name of ["position", "normal"]) g.setAttribute(name, new T.Float32BufferAttribute(this[name], 3));
      g.setIndex(this.index);
      return new T.Mesh(g, material);
    }
  }
  const trains = createTrains(tracks, station, { unit: UNIT, vertical: 1.65 / UNIT, bounds, level: () => 0.1, newBatch: () => new Batch(), material: new T.MeshBasicMaterial(), darkness: { value: 0 } });
  let shown = 0, cut = 0;
  for (let t = 0; t < trains.services[0].cycle; t += 0.7) {
    trains.update(t);
    for (const mesh of trains.group.children) {
      if (!mesh.visible) continue;
      shown++;
      const { position } = mesh.geometry.attributes;
      let onEdge = 0;
      for (let i = 0; i < position.count; i++) {
        assert(position.getX(i) > bounds[0] - 1e-6 && position.getX(i) < bounds[1] + 1e-6 && position.getZ(i) > bounds[2] && position.getZ(i) < bounds[3]);
        if (Math.abs(Math.abs(position.getX(i)) - bounds[1]) < 1e-6) onEdge++;
      }
      if (onEdge) cut++;
    }
  }
  assert(shown > 100 && cut > 10, `${shown} ${cut}`);
});

test("tracks lie on the ground, or on the bridge that carries them", () => {
  const level = heightOfTracks([{ road: { p: m([[0, 0], [100, 0]]), w: 8 }, levels: [1, 2] }], () => 0.5, UNIT);
  assert.equal(level(-1 / UNIT, 0), 0.5);
  assert(Math.abs(level(50 / UNIT, 2 / UNIT) - 1.5) < 1e-9);
  assert.equal(level(50 / UNIT, 6 / UNIT), 0.5);
});

test("on the outside of a bend a train stays on the bridge", () => {
  // A quarter of a ring of 300 m, with a point every 10 m, and the track 2.2 m outside of its middle.
  const ring = (r, n) => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos(((i / n) * Math.PI) / 5), r * Math.sin(((i / n) * Math.PI) / 5)]),
    level = heightOfTracks([{ road: { p: m(ring(300, 19)), w: 9.6 }, levels: Array(20).fill(2) }], () => 0.5, UNIT);
  for (const q of m(ring(302.2, 2000)).slice(1, -1)) assert.equal(level(...q), 2, `${q}`);
});

test("before a bridge and behind it a train is on the ground, however short the first part of the deck is", () => {
  const level = heightOfTracks([{ road: { p: m([[0, 0], [1.5, 0], [50, 0], [98.5, 0], [100, 0]]), w: 9.6 }, levels: [1, 2, 2, 2, 1] }], () => 0.5, UNIT);
  for (const x of [-3, -1, -0.1, 100.1, 101, 103]) assert.equal(level(x / UNIT, 2 / UNIT), 0.5, `${x}`);
  assert.equal(level(50 / UNIT, 2 / UNIT), 2);
});
