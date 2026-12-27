// The tram: two tracks along the plan's line, trams that stop and go without a jump, and nothing in their way.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { faultsOf } from "#maker/faults.mjs";
import { dense, HALF, headsAt, meetsTram, PLATFORM, planTram, ranBy, runOf, TRACK, TRAM, WIRE } from "#engine/tram-line.js";
import { createTrams, tramShape, waitingAt } from "#engine/trams.js";
import { planNet } from "#engine/traffic-net.js";
import { plain } from "./examples.mjs";

const UNIT = 150,
  units = (list) => list.map((q) => q.map((n) => n / UNIT)),
  bend = Array.from({ length: 41 }, (_, i) => [-150 + i * 7.5, 12 * Math.sin((i * Math.PI) / 40)]),
  street = { w: 9 },
  free = () => true,
  open = { level: () => 0.05, wall: () => 0, road: (x, z, any) => (any ? { other: false } : street), free },
  lay = (more = {}, stops = [[-60, 11], [70, 11]]) => planTram([{ p: units(bend), stops: units(stops) }], { ...open, ...more });

test("a tram comes in at speed, stands at each stop, and goes on without a jump", () => {
  for (const [length, stops] of [[600, [150, 300, 420]], [300, [100, 118]], [200, []]]) {
    const run = runOf(length, stops),
      stood = stops.map(() => 0);
    let last = 0,
      pace = null;
    for (let t = 0; t <= run.lasts; t += 0.1) {
      const s = ranBy(run, t),
        v = (s - last) / 0.1;
      assert.ok(s >= last - 1e-9 && v < 8.01, `${last} to ${s}`);
      if (t > 0.05) {
        if (pace !== null) assert.ok(Math.abs(v - pace) < 0.1, `from ${pace} to ${v} m/s in a tenth of a second`);
        pace = v;
      }
      stops.forEach((stop, i) => (stood[i] += Math.abs(s - stop) < 1e-6));
      last = s;
    }
    assert.ok(Math.abs(last - length) < 1, `${last} of ${length} m`);
    for (const n of stood) assert.ok(n > 95 && n < 110, `${n / 10} s at a stop`);
  }
});

test("each direction keeps to the right, and its trams follow each other with room between them", () => {
  const { lines: [{ tracks, line }] } = lay();
  assert.equal(tracks.length, 2);
  for (const { pts, way } of tracks) {
    const [x, , ] = pts[pts.length >> 1],
      middle = line.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
    // Right of who drives east is south.
    assert.ok(Math.abs((pts[pts.length >> 1][1] - middle[1]) * way - TRACK) < 0.1);
  }
  for (const track of tracks) {
    let before = null;
    for (let t = 0; t < 400; t += 0.5) {
      const heads = headsAt(track, t),
        there = heads.filter((h) => h !== null).sort((a, b) => a - b);
      assert.ok(there.length, `none at ${t}`);
      there.slice(1).forEach((h, i) => assert.ok(h - there[i] > TRAM + 5, `${h - there[i]} m apart`));
      // Each number stays with its tram.
      if (before) heads.forEach((h, i) => h !== null && before[i] !== null && !(h < 5 && before[i] > track.run.length - 5) && assert.ok(h - before[i] > -1e-6 && h - before[i] < 4.1, `tram ${i} jumps from ${before[i]} to ${h}`));
      before = heads;
    }
  }
});

test("platforms fill the room up to the kerb, and wires hang from houses or from posts beside the street", () => {
  const plan = lay({ wall: (x, z) => (z < -7.5 && x < 0 ? 10 : 0) }),
    [{ platforms, spans, line }] = plan.lines;
  assert.equal(platforms.length, 4);
  for (const { wide, open } of platforms) assert.ok(!open && Math.abs(PLATFORM.from + wide - 4.5) < 1e-9);
  assert.ok(spans.length > 9, `${spans.length} wires across`);
  const ends = spans.flatMap(({ ends }) => ends);
  assert.ok(ends.some(({ post }) => post) && ends.some(({ post }) => !post), "both kinds");
  for (const { x, z, post, high } of ends) {
    const off = Math.min(...line.map(([a, b]) => Math.hypot(a - x, b - z)));
    if (post) assert.ok(off > 4.8 && off < 5.1, `a post ${off} m from the middle`);
    assert.ok(high > WIRE.high);
  }
  spans.slice(1).forEach(({ i }, k) => assert.ok(i - spans[k].i > 5 && i - spans[k].i < 45, `${i - spans[k].i} m`));
  // A low house holds no wire, and there is no room for a post before it.
  assert.ok(lay({ wall: (x, z) => (z < -5.5 ? 4 : 0) }).lines[0].spans.every(({ ends }) => ends.every(({ z }) => z > -5.5)));
  // No post where none may stand or another street comes in.
  assert.equal(lay({ free: () => false }).posts.length, 0);
  assert.equal(lay({ road: (x, z, any) => (any ? { other: true } : street) }).posts.length, 0);
  // On a square the platforms have a width of their own.
  assert.ok(lay({ road: (x, z, any) => (any ? { other: false } : null) }).lines[0].platforms.every(({ open, wide }) => open && wide === PLATFORM.wide));
});

test("what stands beside the tracks keeps off trams, platforms and posts, and lamps may stand at a platform", () => {
  const plan = lay(),
    at = (x, z, metres) => plan.covers(x / UNIT, z / UNIT, metres),
    [{ line, platforms: [{ middle }] }] = plan.lines,
    [x, z] = line.find(([a]) => a > 20);
  assert.ok(at(x, z, 0) && at(x, z + TRACK + HALF, 0) && !at(x, z + 4, 0) && at(x, z + 4, 1.5));
  assert.ok(at(middle.x, middle.z + 4, 0), "on the platform");
  assert.ok(at(middle.x, middle.z + 4.7, 1) && !at(middle.x, middle.z + 4.95, 1), "a lamp behind the kerb");
  for (const o of plan.posts) assert.ok(at(o.x, o.z, 0));
});

test("streets of the tram and those it crosses have no other traffic", () => {
  const line = dense(units([[-150, 0], [150, 0]])),
    road = (kind, p) => ({ kind, w: 9, p: units(p) }),
    roads = [road("tertiary", [[-150, 0], [0, 0]]), road("tertiary", [[0, 0], [150, 0]]), road("tertiary", [[0, -150], [0, 0], [0, 150]]), road("tertiary", [[-150, 60], [150, 60]])];
  assert.deepEqual(roads.map((o) => meetsTram(o, [line])), ["along", "along", "over", null]);
  for (const o of roads) o.tram = meetsTram(o, [line]);
  const net = planNet({ roads }, { ground: () => 0, bounds: [-1, 1, -1, 1] });
  assert.deepEqual([...net.roads], [roads[3]]);
  // A long street that it leaves again, and one that it crosses at a sharp angle.
  assert.equal(meetsTram(road("tertiary", [[-150, 0], [450, 0]]), [dense(units([[-150, 0], [-80, 0], [-60, 20], [-60, 150]]))]), "along");
  assert.equal(meetsTram(road("tertiary", [[-150, -40], [150, 40]]), [line]), "over");
});

test("each face of a tram looks outward, and it stands on the rails and reaches the wire", () => {
  for (const motor of [true, false]) {
    const { position, normal } = tramShape(motor).attributes,
      index = tramShape(motor).index.array;
    let high = 0;
    for (let i = 0; i < index.length - 6; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(position, index[i + k])),
        n = new T.Vector3().fromBufferAttribute(normal, index[i]);
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).normalize().dot(n) > 0.8, `triangle ${i / 3} of ${motor ? "motor" : "trailer"} is seen from inside: ${[a, b, c].map((v) => v.toArray().map((q) => q.toFixed(2)))} ${n.toArray()}`);
      assert.ok(Math.abs(a.z) < HALF + 0.08 && a.y >= 0);
      high = Math.max(high, a.y, b.y, c.y);
    }
    assert.ok(motor ? Math.abs(high - WIRE.high) < 0.05 : high < 3.4, `${high} m`);
  }
});

const batch = () => ({
  position: [], normal: [], index: [],
  push(x, y, z, nx, ny, nz) {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    return this.position.length / 3 - 1;
  },
  mesh(material) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    g.setIndex(this.index);
    return new T.Mesh(g, material);
  },
});
const drawn = (plan = lay(), compact = false) => createTrams(plan, {
  level: open.level, lift: () => "street", bounds: [-1, 1, -1, 1], newBatch: batch, material: new T.MeshBasicMaterial(), darkness: { value: 0 },
  person: new T.BoxGeometry(), clothes: new T.MeshBasicMaterial(), part: (x, z) => Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43758) % 1, seen: { people: 5, fine: 1, wires: 7 }, compact,
});

test("rails, platforms and posts show their outside", () => {
  for (const wide of [street, null]) {
    const trams = drawn(lay({ road: (x, z, any) => (any ? { other: false } : wide) })),
      { geometry } = trams.group.children[0],
      { position, normal } = geometry.attributes,
      index = geometry.index.array;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(position, index[i + k])),
        n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.length() < 1e-12) continue;
      assert.ok(n.normalize().dot(new T.Vector3().fromBufferAttribute(normal, index[i])) > 0.5, `triangle ${i / 3} at ${a.toArray().map((v) => (v * UNIT).toFixed(2))} looks the wrong way`);
    }
  }
});

test("a line beside the middle of its street has posts and platforms at the kerbs all the same", () => {
  for (const off of [0, 0.5, 1]) {
    const p = [[-150, off], [150, off]],
      middle = { road: (x, z) => ({ w: 9, middle: [x, 0], other: false }) },
      { posts, lines: [{ platforms }] } = planTram([{ p: units(p), stops: units([[0, off]]) }], { ...open, ...middle });
    assert.ok(posts.length > 15, `${posts.length} posts`);
    for (const { z } of posts) assert.ok(Math.abs(Math.abs(z) - 4.9) < 1e-6, `a post at ${z}`);
    for (const { outer } of platforms) for (const [, z] of outer) assert.ok(Math.abs(Math.abs(z) - 4.5) < 1e-6, `the edge of a platform at ${z}`);
  }
});

test("on a slope the platforms rise with the street, and who waits stands on them", () => {
  const level = (x) => 0.05 + x * 0.1 * (1.65 / UNIT),
    plan = lay({ level, road: (x, z, any) => (any ? { other: false } : null) }),
    trams = createTrams(plan, { level, lift: () => "street", bounds: [-1, 1, -1, 1], newBatch: batch, material: new T.MeshBasicMaterial(), darkness: { value: 0 }, person: new T.BoxGeometry(), clothes: new T.MeshBasicMaterial(), part: () => 0.4, seen: { people: 5, fine: 1, wires: 7 }, compact: true }),
    { geometry } = trams.group.children[0],
    solid = new T.Mesh(geometry, new T.MeshBasicMaterial()),
    people = waitingAt(plan.lines, level, () => 0.4);
  assert.ok(people.length > 5, `${people.length} people`);
  for (const { x, z, y } of people) {
    const [hit] = new T.Raycaster(new T.Vector3(x, y + 1e-2, z), new T.Vector3(0, -1, 0)).intersectObject(solid);
    assert.ok(hit && Math.abs(hit.point.y - y) * UNIT / 1.65 < 0.2, `${hit ? ((hit.point.y - y) * UNIT) / 1.65 : "nothing"} m from the feet at ${x * UNIT}`);
  }
});

test("the setts between the rails are a shade over the street, which leaves them its light", () => {
  const setts = drawn().group.children.find(({ name }) => name === "setts"),
    { material, geometry: { index, attributes: { position } } } = setts;
  assert.ok(material.transparent && !material.depthWrite && material.opacity < 0.3);
  assert.ok(index.count > 100);
  const corner = (i) => new T.Vector3().fromBufferAttribute(position, index.getX(i));
  for (let i = 0; i < index.count; i += 3) assert.ok(corner(i + 1).sub(corner(i)).cross(corner(i + 2).sub(corner(i))).y > 0, `triangle ${i / 3} lies face down`);
  assert.ok(!drawn(lay(), true).group.children.some(({ name }) => name === "setts"), "phones do without");
});

test("both cars of a tram stay on their track, and trams wait for who walks before them", () => {
  const trams = drawn(),
    cars = trams.group.children.filter((o) => o.isInstancedMesh && !o.userData.people),
    m = new T.Matrix4();
  assert.equal(cars.length, 2);
  for (let t = 0; t < 200; t += 0.7) {
    trams.update(t, 1);
    for (const mesh of cars)
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const { elements: e } = m;
        if (e[5] < 1e-3) continue;
        const x = e[12] * UNIT, z = e[14] * UNIT;
        if (Math.abs(x) > 148) continue;
        const off = Math.min(...trams.plan.lines[0].tracks.flatMap(({ pts }) => pts.map(([a, b]) => Math.hypot(a - x, b - z))));
        assert.ok(off < 0.75, `${off} m off the track at ${x}`);
      }
  }
  const at = () => trams.heads().filter(([track, head]) => track.way > 0 && head !== null).map(([, head]) => head);
  // Somebody on the track right before a tram that drives.
  let t = 200;
  const moving = () => {
    const a = at();
    trams.update((t += 0.1), 1);
    return at().findIndex((h, i) => h - a[i] > 0.7);
  };
  while (moving() < 0 || at()[moving()] > 200) assert.ok(t < 400);
  const track = trams.plan.lines[0].tracks[0],
    head = Math.max(...at().filter((h) => h < 260)),
    [x, z] = track.pts[track.at.findIndex((s) => s > head + 10)],
    guest = { x: x / UNIT, z: z / UNIT };
  for (let k = 0; k < 40; k++) trams.update((t += 0.1), 0, guest);
  const stood = at();
  for (let k = 0; k < 60; k++) trams.update((t += 0.1), 0, guest);
  assert.deepEqual(at(), stood, "it waits");
  assert.ok(stood.every((h) => Math.abs(h - head - 10) > 1.5), "before them");
  for (let k = 0; k < 40; k++) trams.update((t += 0.1), 0);
  assert.notDeepEqual(at(), stood, "and goes on");
});

const town = (trams, more = {}) => plain({ theme: "european", zoneAt: () => "cottage", trams, streets: [{ kind: "tertiary", p: [[-150, 0], [150, 0]] }, { kind: "minor", p: [[0, -150], [0, 150]] }], ...more });
test("the plan tells what is wrong with a tram, and a town without one keeps its files", () => {
  const good = [{ p: [[-150, 0], [0, 0], [150, 0]], stops: [[40, 0]] }];
  assert.deepEqual(faultsOf(complete(town(good)), layOut(town(good))), []);
  const { outdoors } = filesOf(town(good));
  assert.ok(outdoors.trams[0].p.length > 150 && outdoors.trams[0].stops.length === 1);
  assert.ok(!("trams" in filesOf(town([])).outdoors));
  assert.throws(() => complete(town([{ p: [[-150, 0], [100, 0]] }])), /ends at \[100,0\] within the town/);
  assert.throws(() => complete(town([{ ...good[0], stops: [[40, 30]] }])), /30 m from the line/);
  assert.throws(() => complete(town([{ ...good[0], stops: [[40, 0], [40, 0]] }])), /has 0 m between its stop at \[40,0\] and the next one/);
  assert.throws(() => complete(town([{ ...good[0], stops: [[-130, 0]] }])), /20 m between the edge of the town and its stop/);
  assert.throws(() => complete(town([{ ...good[0], stops: [[130, 0]] }])), /20 m between its stop at \[130,0\] and the edge/);
  assert.throws(() => complete(town([good[0], { p: [[0, -150], [0, 150]] }])), /Two trams come within 9 m/);
  assert.throws(() => complete({ ...town(good), theme: undefined }), /theme: "european"/);
  // Beside the middle, in a lane, and where a street is too narrow for a stop.
  const told = (trams, streets, more) => faultsOf(complete(town(trams, { streets, ...more })), layOut(town(trams, { streets, ...more }))).filter((o) => /tram/i.test(o)).join(),
    straight = (z, stops = []) => [{ p: [[-150, z], [150, z]], stops }],
    way = (kind, more) => [{ kind, p: [[-150, 0], [150, 0]], ...more }];
  assert.equal(told(straight(0, [[40, 0]]), way("tertiary")), "");
  assert.match(told(straight(2.5), way("tertiary")), /leaves the street/);
  assert.match(told(straight(0), way("service", { w: 4 })), /leaves the street/);
  for (const z of [0, 4]) assert.match(told(straight(0, [[40, z]]), way("minor")), /no room for its platforms 0.0 m from the middle of a street that is 6 m wide/);
  assert.match(told(straight(0.9, [[40, 0]]), way("tertiary")), /no room for its platforms/);
  // Around a corner from one street into another.
  const turn = (r) => [{ p: [[-150, 0], [-90, 0], [-r - 12, 0], ...Array.from({ length: 9 }, (_, i) => [-r + r * Math.sin((i * Math.PI) / 16), r - r * Math.cos((i * Math.PI) / 16)]), [0, r + 12], [0, 90], [0, 150]] }],
    corner = [{ kind: "tertiary", p: [[-150, 0], [150, 0]] }, { kind: "tertiary", p: [[0, -150], [0, 150]] }];
  for (const r of [15.5, 16, 18]) assert.equal(told(turn(r), corner), "", `a radius of ${r} m`);
  assert.match(told(turn(45), corner), /leaves the street .* a radius of 15 to 18 m fits/);
  assert.throws(() => complete(town([{ p: [[-150, 0], [0, 0], [50, 10], [75, 45], [50, 80], [10, 80], [-20, 50], [-20, 0], [-20, -60], [-20, -150]] }])), /comes back to within 9 m of its own line/);
  assert.equal(told(straight(0), way("minor")), "");
  const hall = { keep: [[-20, 10], [-20, -75], [20, -75], [20, 10]], buildings: [{ p: [[-7, -60], [7, -60], [7, 1], [-7, 1]], h: 9, type: 2 }] };
  assert.match(told(straight(0), way("tertiary"), { sites: [hall] }), /runs into the building/, "a deep one, whose middle is far away");
  assert.throws(() => complete(town([{ p: [[-150, 0], [-6, 0], [0, 6], [0, 150]] }])), /radius of .* It takes 15 m/);
  const off = [{ p: [[-150, 0], [-60, 0], [0, 20], [60, 0], [150, 0]] }],
    faults = faultsOf(complete(town(off)), layOut(town(off)));
  assert.ok(faults.some((o) => /The tram from .* leaves the street/.test(o)), `${faults}`);
  // A square carries it.
  const square = town(off, { sites: [{ name: "광장", keep: [[-110, -5], [110, -5], [110, 30], [-110, 30]] }] });
  assert.ok(!faultsOf(complete(square), layOut(square)).some((o) => /tram/i.test(o)));
  const laid = layOut(town(good));
  assert.ok(faultsOf(complete(town(good)), { ...laid, buildings: [...laid.buildings, { p: [[20, 1], [30, 1], [30, 12], [20, 12]], h: 6, type: 0 }] }).some((o) => /The tram .* runs into the building/.test(o)));
});
