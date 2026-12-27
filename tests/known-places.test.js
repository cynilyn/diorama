// What the known places of a town look like: made-up buildings first, then the example town.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { outlineHash } from "#engine/outline-hash.js";
import { footprint } from "#engine/building-types.js";
import { createKnown } from "#engine/known-detail.js";
import { cornerRoom } from "#engine/known-deck.js";
import { CLAD, KINDS, applyKnown, dressKnown, horseshoe, hullOf, middleOf, ownRoof, within } from "#engine/known-places.js";
import { planRetailDriveways } from "#engine/retail-driveways.js";
import { FINISH, roofShader } from "#engine/roof-finish.js";
import { doorKind } from "#engine/wall-doors.js";
import { cutYards } from "#engine/yard-beds.js";

const context = new Proxy({}, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
const { createFacades } = await import("#engine/region-facades.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT,
  PRECISION = 10000;
const metre = { unit: UNIT, vertical: VERTICAL };

// ---------------------------------------------------------------- Made-up places

const box = (b) => {
  const [xs, zs] = [0, 1].map((k) => b.p.map((q) => q[k]));
  b.box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return b;
};
/** An outline of metres around the origin, turned by `angle` and moved to (x, z) in metres. */
const lay = (shape, angle = 0, x = 0, z = 0) =>
  shape.map(([u, v]) => [(x + u * Math.cos(angle) - v * Math.sin(angle)) / UNIT, (z + u * Math.sin(angle) + v * Math.cos(angle)) / UNIT]);
const block = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const round = (r, n = 16) => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]);
const house = (p, h = 20) => box({ p, h, type: 0 });
const road = (points, kind = "secondary", w = 20) => box({ p: points.map(([x, z]) => [x / UNIT, z / UNIT]), kind, w });
const placeOf = (kind, buildings, list, more = {}) => ({
  name: null, kind, why: { ...more.why }, ...(more.real && { real: more.real }),
  buildings: list.map((i) => [i, outlineHash(buildings[i].p, PRECISION)]),
});

const newBatch = () => ({
  position: [], normal: [], facade: [], span: [], color: [], index: [], lids: [],
  push(x, y, z, nx, ny, nz, c, u, v, kind, span = [0, 0, 0, 0]) {
    assert.ok(c.isColor, "a face without a colour");
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.color.push(c.getHexString());
    this.facade.push(u, v, kind);
    this.span.push(...span);
    return this.position.length / 3 - 1;
  },
  // As Prisms.add() in region.js, but for the bare walls.
  add(p, foot, top, metres, wall, roof, kind, { style = 0, finish = 0 } = {}) {
    assert.ok(top > foot, "a block upside down");
    const { pts, sides } = facades.sidesOf(p);
    for (const { a, b, l, nx, nz } of sides) {
      const span = [l * UNIT * 10, metres * 10, style, kind === -1 ? finish : 0],
        n = this.push(a.x, foot, a.y, nx, 0, nz, wall, 0, 0, kind, span);
      this.push(a.x, top, a.y, nx, 0, nz, wall, 0, metres, kind, span);
      this.push(b.x, top, b.y, nx, 0, nz, wall, l * UNIT, metres, kind, span);
      this.push(b.x, foot, b.y, nx, 0, nz, wall, l * UNIT, 0, kind, span);
      this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const first = pts.map(({ x, y }) => this.push(x, top, y, 0, 1, 0, roof, 0, 0, -1))[0];
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(pts, [])) this.index.push(first + a, first + c, first + b);
  },
});
const facades = createFacades({ ground: () => 0, ...metre });
/** Finite values, unit normals, and triangles that face the way they are lit. */
function sound({ position, normal, facade, span, index }, what) {
  assert.ok([...position, ...normal, ...facade, ...span].every(Number.isFinite), `${what}: a number is missing`);
  const at = (list, n) => new T.Vector3().fromArray(list, n * 3);
  let away = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(position, index[i + k])),
      n = at(normal, index[i]),
      face = b.sub(a).cross(c.sub(a));
    assert.ok(Math.abs(n.length() - 1) < 1e-4, `${what}: normal ${i / 3}`);
    if (face.length() > 1e-9 && face.dot(n) < -1e-9) away++;
  }
  assert.equal(away, 0, `${what}: ${away} triangles face away`);
}
/** Everything that is drawn of a map of a few buildings: what shows from afar and close up. */
function draw(map, { ground = () => 0, compact = false, told } = {}) {
  const f = createFacades({ ground, ...metre });
  dressKnown(map.buildings);
  const known = createKnown(map, { ground, ...metre, seat: f.seat, sidesOf: f.sidesOf, compact, names: told }),
    [far, near] = [newBatch(), newBatch()],
    whole = map.buildings.filter((b) => known.seen(b) && known.shape(far, b));
  return { known, far, near, whole, ...known.near(near, map.buildings) };
}
const mapOf = (buildings, places, roads = [road([[-300, 60], [300, 60]])], areas = []) => {
  applyKnown(buildings, { places }, { precision: PRECISION, unit: UNIT, bound: box });
  return { buildings, roads, areas };
};
const highest = ({ position }) => Math.max(...position.filter((_, i) => i % 3 === 1)) / VERTICAL;

test("only the outline that was ranked is dressed up", () => {
  const buildings = [house(lay(block(100, 60))), house(lay(block(100, 60), 0, 200))],
    places = [placeOf("store", buildings, [0]), placeOf("store", buildings, [1])];
  places[1].buildings[0][1] += 1; // the map has changed since
  mapOf(buildings, places);
  assert.deepEqual(buildings.map((b) => b.known?.kind), ["store", undefined]);
  assert.doesNotThrow(() => applyKnown(buildings, undefined, { precision: PRECISION, unit: UNIT }));
});

test("a place has its real height, and its tower stands inside the outline at the end of the list", () => {
  const plain = house(lay(block(20, 20), 0, 300)),
    buildings = [house(lay(block(120, 90), 0.4)), plain],
    places = [placeOf("hospital", buildings, [0], { real: { h: 60, floors: 14, of: 0, tower: { from: 4, plate: 2000 } } })];
  mapOf(buildings, places);
  const [podium, same, tower] = buildings;
  assert.ok(same === plain && buildings.length === 3, "indices of the map stay as they are");
  assert.deepEqual([tower.h, tower.floors, podium.floors], [60, 14, 4]);
  assert.ok(podium.h >= 12 && podium.h <= 30);
  assert.ok(Math.abs(footprint(tower.p, UNIT) - 2000) < 5);
  assert.ok(tower.p.every(([x, z]) => within(podium.p, x, z)));
  assert.ok(tower.box, "chunks look for the box");
});

test("the parts of an open stadium become one ring of seats around a field, a hall stays closed", () => {
  // The tiles of the map cut it in two.
  const oval = round(110, 24).map(([x, z]) => [x, z * 0.8]),
    half = (way) => oval.filter(([x]) => x * way >= -1e-6),
    cut = () => [half(1), half(-1)].map((p) => house(lay(hullOf(p)), 24));
  for (const [tag, count] of [["open", 1], [undefined, 2]]) {
    const buildings = cut();
    const map = mapOf(buildings, [placeOf("arena", buildings, [0, 1], { why: { tag } })]);
    assert.equal(buildings.length, count, tag);
    assert.equal(Boolean(buildings[0].known.open), tag === "open");
    const { far, whole } = draw(map);
    assert.equal(whole.length, count, "nothing else may draw it");
    sound(far, `${tag}`);
    const turf = far.position.some((_, i) => i % 3 === 0 && Math.hypot(far.position[i], far.position[i + 2]) * UNIT < 55 && far.position[i + 1] / VERTICAL < 2);
    assert.equal(turf, tag === "open", "a field below the open sky");
  }
});

test("the field of a stadium lies along it and within its stands", () => {
  // The corners of the stripes tell the way it lies.
  // The last one has a corner cut off, by its last wall.
  for (const [wide, deep, turn, shape = block(wide, deep)] of [[88, 72, 0], [72, 88, 0], [84, 80, 0.5], [180, 140, 0.3], [110, 90, 0.2, [[-45, -45], [55, -45], [55, 45], [-55, 45], [-55, -35]]]]) {
    const outline = lay(shape, turn),
      buildings = [house(outline, 18)],
      { far } = draw(mapOf(buildings, [placeOf("arena", buildings, [0], { why: { tag: "open" } })])),
      spots = far.position.flatMap((y, i) => (i % 3 === 1 && Math.abs(y / VERTICAL - 0.46) < 0.02 ? [[far.position[i - 1], far.position[i + 1]]] : []));
    assert.ok(spots.length > 40, "the lines of the field");
    for (const [x, z] of spots) assert.ok(within(outline, x, z), `${wide} x ${deep}: a line at ${x * UNIT}, ${z * UNIT}`);
    const [ux, uz] = wide > deep ? [Math.cos(turn), Math.sin(turn)] : [-Math.sin(turn), Math.cos(turn)],
      long = (a, b) => { const at = spots.map(([x, z]) => (x * a + z * b) * UNIT); return Math.max(...at) - Math.min(...at); };
    const ratio = Math.max(long(ux, uz) / long(-uz, ux), long(ux, -uz) / long(uz, ux));
    assert.ok(Math.abs(ratio - 105 / 68) < 0.02, `${wide} x ${deep}: ${ratio}`);
  }
});

test("stands bend around the field of others and fall towards it", () => {
  const U = [[-60, -60], [60, -60], [60, 60], [35, 60], [35, -30], [-35, -30], [-35, 60], [-60, 60]],
    buildings = [house(lay(U), 20)];
  const { far } = draw(mapOf(buildings, [placeOf("arena", buildings, [0], { why: { tag: "open" } })]));
  sound(far, "stands");
  const height = (x, z) => Math.max(...far.position.flatMap((v, i) => (i % 3 === 0 && Math.hypot(v * UNIT - x, far.position[i + 2] * UNIT - z) < 0.1 ? [far.position[i + 1] / VERTICAL] : [])));
  assert.ok(height(-60, -60) > 19 && height(-35, -30) < 7, `${height(-60, -60)} falls to ${height(-35, -30)}`);
});

test("a stadium has its roof over the main stand alone, and seats that show on the others", () => {
  const ring = Array.from({ length: 21 }, (_, i) => ((i / 20) * 260 - 130) * (Math.PI / 180)),
    arc = (r) => ring.map((a) => [r * Math.cos(a), r * Math.sin(a) * 1.2]),
    bow = lay([...arc(100), ...arc(78).reverse()]),
    // Closes the open side, and one of the same size that only stands near.
    main = lay(block(26, 120), 0, -82, 0),
    other = lay(block(26, 120), 0, 140, 0),
    buildings = [house(bow, 20), house(other, 14), house(main, 14)];
  const { far, whole } = draw(mapOf(buildings, [placeOf("arena", buildings, [0], {})]));
  sound(far, "a stadium");
  assert.equal(whole.length, 2, "both parts are drawn here and not as blocks");
  assert.deepEqual(buildings.map((b) => Boolean(b.known?.field)), [false, false, true]);
  // The rows go down to the field up to both ends, where the open side is close.
  const { depth } = horseshoe(bow, UNIT);
  for (const i of [21, 31, 41]) assert.ok(depth(bow[i]) > 18, `${depth(bow[i])} m deep`);
  assert.equal(horseshoe(main, UNIT), null);
  /** Heights of the faces that look up at a place in metres, from the top down, with their colours. */
  const above = (x, z) => {
    const found = [];
    for (let i = 0; i < far.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => far.index[i + k]),
        at = (n) => [far.position[n * 3] * UNIT, far.position[n * 3 + 2] * UNIT, far.position[n * 3 + 1] / VERTICAL],
        [p, q, r] = [a, b, c].map(at),
        d = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
      if (Math.abs(d) < 1e-6 || far.normal[a * 3 + 1] < 0.2) continue;
      const u = ((x - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (z - p[1])) / d,
        v = ((q[0] - p[0]) * (z - p[1]) - (x - p[0]) * (q[1] - p[1])) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) found.push([p[2] + u * (q[2] - p[2]) + v * (r[2] - p[2]), far.color[a]]);
    }
    return found.sort((s, t) => t[0] - s[0]);
  };
  // On the bend: seats on top, falling towards the field, and nothing over them.
  let seats = 0;
  const colours = new Set();
  for (let i = 0; i < 60; i++) {
    const angle = ((i / 59) * 230 - 115) * (Math.PI / 180),
      on = (r) => above(r * Math.cos(angle), r * Math.sin(angle) * 1.2),
      [[outer, step], [inner]] = [on(94), on(82)];
    if (!outer || !inner) continue;
    assert.ok(outer[0] < 20.5 && inner[0] < outer[0] - 4, `${outer[0]} m falls to ${inner[0]} m`);
    // A block of seats lies on the bare steps, whose colour is another one.
    if (outer[1] === step[1] || outer[0] - step[0] > 0.6) continue;
    seats++;
    colours.add(outer[1]);
  }
  assert.ok(seats > 40, `${seats} of 60 places have seats`);
  assert.equal(colours.size, 4, "blocks of four colours");
  const roof = above(-84, 0)[0][0],
    front = above(-71, 0)[0][0];
  assert.ok(roof > 15 && front < 6, `a roof at ${roof} m, and the first row at ${front} m`);
});

test("the way in lies in the wall that faces a street, on free ground", () => {
  const front = (...more) => fronts(more);
  const fronts = (more, parks) => {
    const buildings = [house(lay(block(100, 60))), ...more];
    mapOf(buildings, [placeOf("store", buildings, [0])]);
    const map = { buildings, roads: [road([[-300, 60], [300, 60]]), road([[-300, -75], [300, -75]], "service", 6)], areas: [], parks };
    createKnown(map, { ground: () => 0, ...metre, seat: facades.seat, sidesOf: facades.sidesOf });
    return buildings[0].front;
  };
  const alone = front();
  assert.ok(alone.side.nz > 0.99, "the street, not the lane behind");
  assert.ok(alone.free > 12 && alone.free < 20, `${alone.free} metres up to the pavement`);
  // A row of houses hides that wall, so guests come by the lane.
  assert.ok(front(house(lay(block(110, 8), 0, 0, 36))).side.nz < -0.99);
  // One house before the middle moves the way in along the wall.
  const aside = front(house(lay(block(14, 8), 0, 0, 38)));
  assert.ok(aside.side.nz > 0.99 && Math.abs(aside.s - 50) > 15);
  // A mapped car park before the wall is no forecourt, unless there is no other wall. One that is
  // only guessed from its aisles gives way.
  const lot = (z, mapped = true) => ({ mapped, ...box({ p: lay(block(140, 14), 0, 0, z) }) }),
    parks = (...list) => list.map(({ p, ...o }) => ({ ...o, ground: [p] }));
  assert.ok(fronts([], parks(lot(37))).side.nz < -0.99);
  assert.ok(fronts([], parks(lot(37, false))).side.nz > 0.99);
  const around = [lot(37), lot(-37), ...[-57, 57].map((x) => ({ mapped: true, ...box({ p: lay(block(14, 90), 0, x, 0) }) }))];
  assert.ok(fronts([], parks(...around)), "a way in for all that");
});

test("every kind has a look, a shape and a close-up of sound faces, with less on phones", () => {
  const sizes = { hanok: [16, 7], market: [90, 40], arena: [80, 70] };
  for (const kind of KINDS)
    for (const angle of [0, 0.7]) {
      const [w, d] = sizes[kind] ?? [110, 80],
        make = () => {
          const buildings = [house(lay(block(w, d), angle), kind === "hospital" ? 60 : 20)];
          return mapOf(buildings, [placeOf(kind, buildings, [0], { why: { tag: "straw" } })]);
        };
      const slope = (x, z) => 0.3 + 0.04 * x - 0.03 * z,
        full = draw(make(), { ground: slope }),
        phone = draw(make(), { ground: slope, compact: true }),
        size = ({ position }) => position.length / 3;
      for (const batch of [full.far, full.near, phone.far, phone.near]) sound(batch, `${kind} ${angle}`);
      assert.ok(size(full.near) > 60, `${kind}: nothing to see close up`);
      assert.ok(size(phone.near) < size(full.near), `${kind}: ${size(phone.near)} and ${size(full.near)}`);
      assert.ok(full.shrubs.length + full.cars.length === 0 || [...full.shrubs.flat(), ...full.cars.flatMap(({ x, y, z }) => [x, y, z])].every((v) => typeof v !== "number" || Number.isFinite(v)));
      // Doors that light the ground, whatever stands there.
      assert.ok(full.near.facade.some((v, i) => i % 3 === 2 && v === -3), `${kind} has no light at night`);
      if (kind === "hanok") continue;
      assert.ok(full.known.doors.length === 1 && full.known.courts.length <= (kind === "hospital" ? 2 : 1) && full.known.courts.length, `${kind}: a court, and the lane of the ambulances`);
      const [[x, z]] = full.known.doors;
      assert.ok(full.known.covers(x, z) && !full.known.covers(x + 3, z), "no tree before the door");
    }
});
/** Holes that people in the street see: the first face that they meet has to face them. */
function holes({ far, near, whole }, buildings, [w, d]) {
  // Walls that are drawn like those of any other house
  for (const b of buildings) if (!whole.includes(b)) far.add(b.p, 0, b.h * VERTICAL, b.h, new T.Color(), new T.Color());
  const meshes = [far, near].map(({ position, index }) => {
      const shape = new T.BufferGeometry();
      shape.setAttribute("position", new T.Float32BufferAttribute(position, 3));
      shape.setIndex(index);
      return new T.Mesh(shape, new T.MeshBasicMaterial({ side: T.DoubleSide }));
    }),
    round = Math.max(w, d) * 0.9,
    found = [];
  let hits = 0;
  for (let i = 0; i < 12; i++) {
    const way = (i / 12) * 2 * Math.PI,
      eye = new T.Vector3((Math.cos(way) * round) / UNIT, 1.7 * VERTICAL, (Math.sin(way) * round) / UNIT);
    for (let k = -12; k <= 12; k++)
      for (let j = 0; j <= 30; j++) {
        const at = new T.Vector3((-Math.sin(way) * k * round) / 21 / UNIT, (2 + j) * VERTICAL, (Math.cos(way) * k * round) / 21 / UNIT),
          look = at.sub(eye).normalize(),
          met = new T.Raycaster(eye, look).intersectObjects(meshes),
          [first] = met;
        if (!first) continue;
        hits++;
        // Cloth has a face for each side at the same place.
        if (!met.some((o) => o.distance < first.distance + 1e-4 && o.face.normal.dot(look) < 1e-6)) found.push(first.point.toArray().map((v, n) => (v * [UNIT, 1 / VERTICAL, UNIT][n]).toFixed(1)).join(" "));
      }
  }
  assert.ok(hits > 200, `${hits}`);
  return found;
}
test("nobody in the street sees through a roof or an awning", () => {
  const sizes = { hanok: [16, 7], market: [90, 40], arena: [80, 70], metro: [18, 11] };
  const all = [];
  for (const kind of KINDS)
    for (const compact of [false, true]) {
      const [w, d] = sizes[kind] ?? [110, 80],
        buildings = [house(lay(block(w, d), 0.3), kind === "hospital" ? 60 : 20)],
        found = holes(draw(mapOf(buildings, [placeOf(kind, buildings, [0])]), { compact }), buildings, [w, d]);
      // The lower side of a thin plate or sign may be left out: a few of thousands of looks.
      if (found.length > 5) all.push(`${kind} ${compact ? "phone" : "full"}: ${found.length}, at ${found.slice(0, 3).join(" | ")}`);
    }
  assert.ok(!all.length, `see-through faces\n${all.join("\n")}`);
});
test("old houses have eaves and a roof that rises to its ridge, of straw or of tiles", () => {
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    const [w, d] = i % 2 ? [18, 9] : [9, 6];
    const buildings = [house(lay(block(w, d), i * 0.4, i * 40), 9)];
    const map = mapOf(buildings, [placeOf("hanok", buildings, [0], { why: { tag: "straw" } })]);
    const { near, far } = draw(map),
      [b] = buildings;
    assert.equal(far.position.length, 0, "too small for the skyline");
    assert.ok(b.h < 5, "one storey, whatever was guessed for a house of brick");
    assert.ok(ownRoof(b), "no machines on it");
    const over = [],
      [mx, mz] = middleOf(b.p);
    for (let k = 0; k < near.position.length; k += 3) {
      const [x, y, z] = near.position.slice(k, k + 3);
      if (y / VERTICAL > highest(near) - 0.5) assert.ok(within(b.p, x, z), "the ridge lies over the house");
      if (y / VERTICAL > 1.5 && !within(b.p, x, z)) over.push(Math.hypot(x - mx, z - mz) * UNIT);
    }
    assert.ok(Math.max(...over) > Math.hypot(w, d) / 2 + 0.6, "eaves");
    assert.ok(highest(near) > 3.4 && highest(near) < 9, `${highest(near)} m`);
    const tiled = near.span.some((v, k) => k % 4 === 3 && v === FINISH.giwa);
    assert.equal(tiled, !b.known.straw);
    assert.equal(near.span.some((v, k) => k % 4 === 3 && v === FINISH.straw), b.known.straw);
    seen.add(tiled);
  }
  assert.equal(seen.size, 2);
});

test("a tiled house has an upright gable at both ends of its ridge, and eaves that swing up at the corners", () => {
  const gable = "a5674a";
  for (const compact of [false, true])
    for (const [w, d] of [[18, 9], [8, 14], [7, 7]]) {
      const buildings = [house(lay(block(w, d)), 9)],
        { near } = draw(mapOf(buildings, [placeOf("hanok", buildings, [0])]), { compact }),
        dots = Array.from({ length: near.position.length / 3 }, (_, i) => ({
          x: near.position[3 * i] * UNIT, y: near.position[3 * i + 1] / VERTICAL, z: near.position[3 * i + 2] * UNIT,
          normal: near.normal.slice(3 * i, 3 * i + 3), color: near.color[i], tiled: near.span[4 * i + 3] === FINISH.giwa,
        })),
        ends = dots.filter(({ color }) => color === gable),
        what = `${w} x ${d} ${compact ? "phone" : "full"}`,
        [along, across] = w >= d ? ["x", "z"] : ["z", "x"];
      assert.equal(ends.length, 6, `${what}: two triangles`);
      for (const side of [-1, 1]) {
        const one = ends.filter((q) => q[along] * side > 0);
        assert.equal(one.length, 3, what);
        assert.ok(one.every((q) => Math.abs(q[along] - one[0][along]) < 0.01), `${what}: upright`);
        assert.ok(one.every((q) => q.normal[along === "x" ? 0 : 2] * side > 0.99), `${what}: looks outwards`);
        assert.ok(Math.max(...one.map((q) => q.y)) - Math.min(...one.map((q) => q.y)) > 0.9, `${what}: high enough to be seen`);
      }
      if (compact) continue;
      const eaves = dots.filter((q) => q.tiled && Math.abs(q[across]) > Math.min(w, d) / 2 + 1),
        far = Math.max(...eaves.map((q) => Math.abs(q[along]))),
        [corner, middle] = [eaves.filter((q) => Math.abs(q[along]) > far - 0.01), eaves.filter((q) => Math.abs(q[along]) < far * 0.7)];
      assert.ok(corner.length && middle.length, what);
      assert.ok(Math.min(...corner.map((q) => q.y)) > Math.max(...middle.map((q) => q.y)) + 0.3, `${what}: the corners swing up`);
    }
});

test("odd outlines of old houses have no steeper roofs, and ridges on their outer corners only", () => {
  const slopes = ({ position, normal, span, color }, b) => ({
      steep: Math.min(...span.flatMap((v, k) => (k % 4 === 3 && v === FINISH.giwa ? [normal[((k - 3) / 4) * 3 + 1]] : []))),
      ridges: color.filter((c, i) => c === b.tones.roof.getHexString() && span[4 * i + 3] !== FINISH.giwa && normal[3 * i + 1] < 0.999 && position[3 * i + 1] / VERTICAL > 2).length / 4,
    }),
    look = (p, compact) => {
      const buildings = [house(lay(p), 9)],
        { near } = draw(mapOf(buildings, [placeOf("hanok", buildings, [0])]), { compact });
      sound(near, "an odd house");
      return slopes(near, buildings[0]);
    },
    lean = (deg) => {
      const [x, z] = [9 * Math.cos((deg * Math.PI) / 180), 9 * Math.sin((deg * Math.PI) / 180)];
      return [[0, 0], [18, 0], [18 + x, z], [x, z]];
    };
  for (const compact of [false, true]) {
    const square = look(lean(90), compact).steep;
    for (const deg of [70, 45, 30]) assert.ok(look(lean(deg), compact).steep > square - 0.12, `${deg} degrees: ${look(lean(deg), compact).steep}, ${square}`);
    // Five of the six corners of an L are outer ones, with two pieces each.
    assert.equal(look([[0, 0], [18, 0], [18, 7], [7, 7], [7, 16], [0, 16]], compact).ridges, 10);
  }
});

test("closed walls are clad, and the shader knows every lie of the sheets", () => {
  const buildings = [house(lay(block(100, 60)), 20)];
  mapOf(buildings, [placeOf("bigbox", buildings, [0])]);
  dressKnown(buildings);
  assert.ok(buildings[0].clad === CLAD.sheet && buildings[0].tones.wall.isColor && buildings[0].shop === false);
  // A large shop of many storeys is no hall.
  const high = [house(lay(block(100, 60)), 40)];
  mapOf(high, [placeOf("bigbox", high, [0])]);
  assert.equal(high[0].known.kind, "store");
  assert.equal(Math.max(...Object.values(FINISH)), FINISH.clad, "its branch comes first");
  assert.ok(roofShader.trim().startsWith(`if(vSpan.w>${FINISH.clad - 0.5})`));
  assert.ok(roofShader.includes(`else if(vSpan.w>${FINISH.giwa - 0.5})`), "the tiles of old houses come next");
  const order = [FINISH.clad, FINISH.straw, FINISH.giwa, FINISH.tiles].map((n) => roofShader.indexOf(`if(vSpan.w>${n - 0.5})`));
  assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), `${order}`);
  assert.ok(roofShader.includes(`mod(vSpan.z+.25,${Object.keys(CLAD).length}.)`));
});

test("no bed grows on a forecourt", () => {
  const drawn = [],
    ctx = new Proxy({}, { get: (own, key) => own[key] ?? ((...args) => drawn.push([key, ...args])), set: () => true }),
    map = { buildings: [], areas: [], roads: [], streams: [], paths: [] };
  cutYards(ctx, map, [0, 0, 1, 1], [], [[[0.2, 0.2], [0.3, 0.2], [0.3, 0.4]]]);
  assert.ok(drawn.some(([name, x, z]) => name === "lineTo" && x === 0.3 && z === 0.4));
});

// ---------------------------------------------------------------- The smaller ones

/** A place of `kind`, `h` metres high, before a street in the south. What is drawn of it, with its faces. */
function small(kind, [w, d], h, { roads = [road([[-300, d / 2 + 22], [300, d / 2 + 22]], "secondary", 12)], ...how } = {}) {
  const buildings = [house(lay(block(w, d)), h)],
    drawn = draw(mapOf(buildings, [placeOf(kind, buildings, [0])], roads), how),
    [b] = buildings,
    /** Vertices in metres, with y above the ground: { x, y, z, color, kind, nz }. */
    dots = (batch) => Array.from({ length: batch.position.length / 3 }, (_, i) => ({
      x: batch.position[3 * i] * UNIT, y: batch.position[3 * i + 1] / VERTICAL, z: batch.position[3 * i + 2] * UNIT,
      nz: batch.normal[3 * i + 2], color: batch.color[i], kind: batch.facade[3 * i + 2],
    }));
  return { ...drawn, b, roads, seen: dots(drawn.far), close: dots(drawn.near), front: d / 2, half: w / 2 };
}
const reach = (list, key) => [Math.min(...list.map((o) => o[key])), Math.max(...list.map((o) => o[key]))];

test("a fire station has a row of red gates at the street, an apron and a slim tower behind", () => {
  const { b, seen, near, front, half, known, roads } = small("fire", [28, 14], 10),
    red = b.tones.mark.getHexString(),
    gates = seen.filter(({ color, y, z, nz }) => color === red && nz === 1 && z > front && y < 5);
  assert.ok(b.tones.mark.r > 3 * b.tones.mark.g, "red");
  assert.ok(gates.length / 4 >= 3 && gates.length / 4 <= 5, `${gates.length / 4} gates`);
  assert.ok(Math.max(...gates.map(({ y }) => y)) > 3.4, "an engine fits through");
  const tower = seen.filter(({ y }) => y > b.h + 5),
    [x0, x1] = reach(tower, "x");
  assert.ok(tower.length > 0 && x1 - x0 < 5 && reach(tower, "z")[1] < front - 6 && Math.abs(x0) < half, "a slim tower at the back");
  // The apron reaches the pavement, whose kerb is lowered as wide as the gates.
  const deep = Math.max(...known.courts[0].map(([, z]) => z * UNIT)) - front,
    [gate] = known.gates([-9, 9, -9, 9]),
    [[a], [c]] = gate.ends;
  assert.ok(deep > 8 && 22 - 6 - deep < 3.5 + 4, `${deep} m deep`);
  assert.ok(Math.abs(a - c) * UNIT > 15);
  assert.equal(planRetailDriveways(roads, () => 0, [gate]).length, 1);
  // It is drawn by the chunk in which it begins, though its middle may lie in the next one.
  const cut = a + Math.sign(c - a) * 0.01;
  assert.deepEqual([known.gates([-9, cut, -9, 9]).length, known.gates([cut, 9, -9, 9]).length].sort(), [0, 1]);
  assert.equal(known.gates([Math.min(a, cut), Math.max(a, cut) + 1e-9, -9, 9]).length, 1);
  assert.ok(near.color.includes(b.tones.parts.engine.getHexString()), "an engine stands before a gate");
});

test("no tree, lamp or row of plants stands where cars cross the pavement", () => {
  for (const [kind, size, h] of [["fire", [28, 14], 10], ["parkingtower", [8, 16], 30], ["parkingdeck", [28, 17], 9.3], ["inn", [13, 13], 16]]) {
    const { known } = small(kind, size, h),
      [{ ends, out }] = known.gates([-9, 9, -9, 9]),
      [x, z] = [0, 1].map((k) => (ends[0][k] + ends[1][k]) / 2 + (out[k] * 3) / UNIT);
    assert.ok(known.drives(x, z) && !known.covers(x, z), `${kind}: on the pavement`);
    assert.ok(22 - 6 - (Math.max(...known.courts[0].map((q) => q[1] * UNIT)) - size[1] / 2) < 3.5 + 4, `${kind}: the apron ends at the pavement`);
    assert.ok(!known.drives(x + 30 / UNIT, z) && !known.drives(x, z + 9 / UNIT), `${kind}: and nowhere else`);
  }
  for (const [kind, size] of [["bath", [17, 13]], ["church", [13, 24]], ["kindergarten", [26, 11]]]) {
    const { known } = small(kind, size, 8);
    assert.ok(!known.gates([-9, 9, -9, 9]).length && !known.drives(0, (size[1] / 2 + 3) / UNIT), `${kind}: people walk there`);
  }
});

test("a bath house has a tall chimney at its back, and hardly a window", () => {
  const { b, seen } = small("bath", [17, 13], 10),
    chimney = seen.filter(({ y }) => y > b.h + 5),
    [x0, x1] = reach(chimney, "x"),
    [z0, z1] = reach(chimney, "z");
  assert.ok(reach(chimney, "y")[1] > b.h + 9 && x1 - x0 < 3.5 && Math.abs(x1 - x0 - (z1 - z0)) < 0.2, "tall, slim and round");
  assert.ok(z1 < 0, "behind the middle");
  assert.equal(b.clad, CLAD.tile);
  const glass = seen.filter(({ nz, z, y, kind }) => nz === 1 && z > 6.5 && y < b.h && kind === -3);
  assert.ok(glass.every(({ y }) => y > 3), "nobody looks in from the street");
});

test("a church shows its gable and a tower with a cross that shines at night", () => {
  // The street along its side is the larger one.
  const roads = [road([[-300, 24], [300, 24]], "minor", 6), road([[22, -300], [22, 300]], "secondary", 12)],
    { b, seen, whole } = small("church", [13, 24], 8, { roads });
  assert.ok(whole.length === 1, "drawn instead of the block");
  assert.ok(b.front.side.nz > 0.9, "the short side");
  const white = b.tones.parts.cross.getHexString(),
    cross = seen.filter(({ color, kind }) => color === white && kind === -3),
    others = seen.filter(({ color }) => color !== white),
    [x0, x1] = reach(cross, "x");
  assert.ok(reach(cross, "y")[1] > reach(others, "y")[1] + 1.5, "above all else");
  assert.ok(x1 - x0 > 1.5 && Math.abs(x0 + x1) < 0.1 && reach(cross, "z")[0] > 5, "over the middle of the front");
  const ridge = others.filter(({ y, z }) => y > b.h + 3 && y < b.h + 7 && z < -11);
  assert.ok(ridge.length > 0 && ridge.every(({ x }) => Math.abs(x) < 1), "the ridge runs away from the street");
  const altar = seen.filter(({ color, nz, z }) => color === b.tones.parts.glass.getHexString() && nz < -0.9 && z < -12);
  assert.equal(altar.length, 3 * 5, "three windows with a point in the wall behind");
});

test("a kindergarten has a fenced yard beside its way in", () => {
  const { b, close, front, known } = small("kindergarten", [26, 11], 7),
    { parts } = b.tones,
    ground = parts.ground.map((c) => c.getHexString()),
    yard = close.filter(({ color, z }) => ground.includes(color) && z > front),
    posts = close.filter(({ color, y, z }) => color === "ffffff" || (z > front + 5 && y > 0.5 && y < 1.2)),
    [x0, x1] = reach(yard, "x"),
    [[door]] = known.doors;
  assert.ok(x1 - x0 > 10 && reach(yard, "z")[1] > front + 6, "room to play");
  assert.ok(reach(posts, "x")[0] <= x0 + 0.2 && reach(posts, "x")[1] >= x1 - 0.2, "a fence all along it");
  assert.ok(door * UNIT < x0 || door * UNIT > x1, "nobody walks in through the fence");
});

test("a low church has no folded windows", () => {
  for (const high of [3, 4, 4.5, 5, 5.2, 8])
    for (const size of [[10, 20], [24, 13]]) for (const compact of [false, true]) sound(small("church", size, high, { compact }).far, `${high} m, ${size}`);
});
test("a kindergarten has windows on all four walls, and a slide for a hurry where the back has room", () => {
  for (const compact of [false, true]) {
    const { far, near, close } = small("kindergarten", [26, 11], 7, { compact }),
      glass = new Set();
    sound(far, "far");
    sound(near, "near");
    for (let i = 0; i < far.color.length; i++) if (far.color[i] === "6f8790" && Math.abs(far.normal[3 * i + 1]) < 0.1) glass.add([0, 2].map((k) => Math.round(far.normal[3 * i + k]) + 0).join(" "));
    assert.deepEqual([...glass].sort(), ["-1 0", "0 -1", "0 1", "1 0"], `${compact}`);
    const behind = close.filter(({ z, y }) => z < -5.5 - 1 && y > 0.6);
    assert.ok(behind.length > 20 && reach(behind, "z")[0] > -5.5 - 1.7, "a slide along the back");
  }
  // On a slope along the wall its end lies a step above the ground, not in it and not in the air.
  for (const tilt of [-0.06, 0.06]) {
    const ground = (x) => tilt * x * UNIT * VERTICAL,
      { near } = small("kindergarten", [26, 11], 7, { ground });
    sound(near, "near");
    const chute = Array.from({ length: near.position.length / 3 }, (_, i) => i).filter((i) => near.position[3 * i + 2] * UNIT < -5.5 - 1.4 && near.normal[3 * i + 1] > 0.7 && near.position[3 * i + 1] / VERTICAL - tilt * near.position[3 * i] * UNIT < 0.8),
      above = chute.map((i) => near.position[3 * i + 1] / VERTICAL - tilt * near.position[3 * i] * UNIT);
    assert.ok(above.length > 1 && Math.min(...above) > 0.2 && Math.min(...above) < 0.55, `${tilt}: ${Math.min(...above)} m above the ground`);
  }
  // With a lane right behind it there is none.
  const { close } = small("kindergarten", [26, 11], 7, { roads: [road([[-300, 28], [300, 28]], "secondary", 12), road([[-300, -11], [300, -11]], "minor", 6)] });
  assert.equal(close.filter(({ z, y }) => z < -6.5 && y > 0.6).length, 0);
});

test("a parking tower is slim, without a window, with one gate and a disc that turns cars", () => {
  const { b, seen, near, close, front } = small("parkingtower", [8, 16], 30);
  assert.ok(b.clad && b.shop === false && !seen.some(({ kind }) => kind === -3), "no light in its walls");
  const disc = close.filter(({ y, z, color }) => y < 0.6 && z > front && color === b.tones.parts.disc.getHexString());
  assert.ok(disc.length > 10 && Math.abs(reach(disc, "x")[0] + reach(disc, "x")[1]) < 0.1, "before the middle of the gate");
  assert.ok(near.position.length / 3 < 900);
});

test("a post office, a police box and a village hall are told apart from afar, and stay whole at any size", () => {
  const red = small("post", [15, 10], 7),
    mark = red.b.tones.marks?.[0] ?? red.b.tones.mark;
  assert.ok(red.seen.some(({ y, color }) => y > red.b.h + 2 && color === mark.getHexString()), "a red fin over the roof");
  assert.deepEqual([...new Set(red.close.filter(({ y, z, color }) => color === mark.getHexString() && y > 0.8 && y < 1.4 && z > red.front + 0.6 && z < red.front + 1.3).map(({ x }) => Math.round(Math.abs(x) * 10)))].sort(), [32, 38, 39, 45], "two letter boxes");
  for (const kind of ["post", "police", "hall"]) {
    const own = [house(lay(block(16, 10)), 7)],
      { names } = draw(mapOf(own, [placeOf(kind, own, [0])], [road([[-300, 27], [300, 27]], "secondary", 12)]), { told: ["들마루"] });
    assert.ok(names.length === 1 && names[0].word === "들마루" && names[0].wide > 4 && names[0].y > 2.5 && names[0].y < 4, `${kind}: its name ${JSON.stringify(names.map(({ word, wide, y }) => [word, wide, y]))}`);
  }
  assert.ok(red.seen.some(({ y, z, color }) => color === mark.getHexString() && y > 4 && y < 4.5 && z > red.front && z < red.front + 0.3), "on a red band");
  // On a slope along its front the fin and the boxes reach the ground.
  for (const tilt of [-0.1, 0.1]) {
    const ground = (x) => tilt * x * UNIT * VERTICAL,
      hill = small("post", [15, 10], 7, { ground }),
      over = ({ x, y }) => y - tilt * x,
      own = (list, z0, z1) => list.filter(({ z, color }) => color === mark.getHexString() && z > hill.front + z0 && z < hill.front + z1);
    const columns = new Map();
    for (const o of [...own(hill.seen, 0.5, 0.6), ...own(hill.close, 1.15, 1.25)]) columns.set(o.x.toFixed(2), Math.min(columns.get(o.x.toFixed(2)) ?? Infinity, over(o)));
    assert.ok(columns.size >= 6 && [...columns.values()].every((y) => y < 0), `${tilt}: ${[...columns]}`);
  }
  const box = small("police", [15, 10], 7),
    mast = box.seen.filter(({ y }) => y > box.b.h + 5);
  assert.ok(mast.length && mast.every(({ z }) => z < 0), "a mast at the back");
  assert.ok(box.close.some(({ kind, y, z }) => kind === -3 && y > 3 && y < 4 && z > box.front), "a beacon that is lit over the door");
  const home = small("hall", [16, 9], 4),
    horns = home.seen.filter(({ y }) => y > 8);
  assert.ok(horns.length && horns.every(({ z }) => z > home.front), "loudspeakers on a mast before the front");
  assert.ok(home.close.some(({ y, z, color }) => color === home.b.tones.parts.deck.getHexString() && y < 0.6 && z > home.front + 1), "a deck to sit on");
  // Its mast stays within the forecourt of a wide one, and the roof of one with a corner cut out covers no more than it.
  const mastOf = (o) => o.seen.filter(({ y }) => y > 8).map(({ x }) => Math.abs(x));
  assert.ok(Math.max(...mastOf(small("hall", [40, 9], 4))) < 11);
  // A trapezoid has a flat roof, and a rectangle told with five points a gable.
  const gabled = (p) => { const own = [house(lay(p), 4)]; return draw(mapOf(own, [placeOf("hall", own, [0])], [road([[-300, 90], [300, 90]], "secondary", 12)])).far.position.some((y, i) => i % 3 === 1 && y / VERTICAL > 5 && y / VERTICAL < 7.5); };
  assert.ok(!gabled([[-10, -5], [-3, 5], [3, 5], [10, -5]].reverse()) && gabled([[-8, -4], [0, -4], [8, -4], [8, 4], [-8, 4]]));
  assert.ok(box.close.filter(({ y, z, color }) => color === box.b.tones.parts.warn.getHexString() && y > 0.8 && y < 0.9 && z > box.front + 5).length >= 16, "bollards before the door");
  const cut = [house(lay([[-10, -8], [10, -8], [10, 8], [0, 8], [0, 0], [-10, 0]]), 4)],
    { far: roofs } = draw(mapOf(cut, [placeOf("hall", cut, [0])], [road([[-300, 30], [300, 30]], "secondary", 12)]));
  sound(roofs, "a hall with a corner cut out");
  for (let i = 0; i < roofs.position.length; i += 3) {
    const [x, y, z] = [roofs.position[i] * UNIT, roofs.position[i + 1] / VERTICAL, roofs.position[i + 2] * UNIT];
    assert.ok(!(x < -1 && z > 1 && y > 3 && y < 7), `${x}, ${y}, ${z}: over the corner`);
  }
  for (const kind of ["post", "police", "hall"]) {
    assert.ok(!small(kind, [15, 10], 7).known.drives(0, (5 + 3) / UNIT), `${kind}: people walk there`);
    for (const size of [[7, 7], [10, 16], [24, 12]]) for (const high of [3, 4, 7, 10]) for (const compact of [false, true]) {
      const { far, near } = small(kind, size, high, { compact });
      sound(far, `${kind}, ${size}, ${high} m`);
      sound(near, `${kind}, ${size}, ${high} m, from close by`);
    }
  }
});

test("strips hang before the way into an inn, and its windows are small", () => {
  const { b, seen, close, front, known } = small("inn", [13, 13], 16),
    tints = b.tones.parts.strips.map((c) => c.getHexString()),
    strips = close.filter(({ color, z, kind }) => tints.includes(color) && kind === -4 && z > front),
    [gate] = known.gates([-9, 9, -9, 9]),
    [a, c] = gate.ends.map(([x]) => x * UNIT).sort((p, q) => p - q),
    [x0, x1] = reach(strips, "x");
  assert.ok(strips.length >= 40 && x0 > a - 0.6 && x1 < c + 0.6, "across the way of the cars");
  assert.ok(strips.some(({ nz }) => nz > 0.9) && strips.some(({ nz }) => nz < -0.9), "seen from both sides");
  assert.ok(reach(strips, "y")[0] > 0.4 && reach(strips, "y")[1] < 2.7);
  const rows = new Set(seen.filter(({ nz, z, y }) => nz === 1 && z > front + 0.05 && y > 3.3 && y < b.h).map(({ y }) => Math.floor(y / 3.2)));
  assert.ok(rows.size === 4, "a row of them on each floor");
});

test("a car park has open floors with cars behind their rails, none in its gate or its stairs, at any size", () => {
  for (const [w, d, h] of [[28, 17, 9.3], [40, 24, 15.5], [16, 14, 6.2], [60, 30, 12]]) {
    const { b, known, near, far, cars, names } = small("parkingdeck", [w, d], h),
      [{ ends }] = known.gates([-9, 9, -9, 9]),
      gate = [Math.min(ends[0][0], ends[1][0]) * UNIT, Math.max(ends[0][0], ends[1][0]) * UNIT],
      storeys = Math.max(2, Math.round(h / 3.1));
    sound(near, `${w} x ${d}`);
    sound(far, `${w} x ${d} from afar`);
    assert.ok(cars.length > (w < 17 ? 0 : 5), `${w} x ${d}: ${cars.length} cars`);
    assert.ok(new Set(cars.map(({ y }) => Math.round((y / VERTICAL) * 10))).size > (w < 17 ? 0 : storeys - 1), "on every floor");
    for (const { x, z, y } of cars) {
      assert.ok(within(b.p, x, z), "a car in the air");
      if (y / VERTICAL < 1 && z * UNIT > d / 2 - 6) assert.ok(x * UNIT < gate[0] - 0.6 || x * UNIT > gate[1] + 0.6, "a car in the gate");
    }
    cars.forEach((a, i) => cars.slice(i + 1).forEach((o) => assert.ok(Math.abs(a.y - o.y) > VERTICAL || Math.hypot(a.x - o.x, a.z - o.z) * UNIT > 2.3, "a car in another")));
    // Its name over the gate, and the word for a car park on its stairs.
    assert.deepEqual(names.map(({ word }) => word).filter((word) => word === "주차").length, 1);
    assert.ok(gate[1] - gate[0] > 3 && gate[0] > -w / 2 && gate[1] < w / 2, `${gate}`);
  }
});

test("a car park keeps its cars apart in sharp corners, and a ramp leads up to its floor on a slope", () => {
  const draws = (p, ground) => {
      const buildings = [house(p, 9.3)];
      return draw(mapOf(buildings, [placeOf("parkingdeck", buildings, [0])], [road([[-300, 34], [300, 34]], "secondary", 12)]), { ground });
    },
    wedge = lay([[-24, 11], [24, 11], [0, -30]]),
    { cars, far } = draws(wedge, () => 0);
  assert.ok(cars.length > 5);
  // Nor does anything come out of its walls, as far as the rails and the frame of the stairs are thick.
  const out = (x, z) => within(wedge, x, z) ? 0 : Math.min(...wedge.map((a, i) => {
    const b = wedge[(i + 1) % 3], [u, v] = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v)));
    return Math.hypot(x - a[0] - u * k, z - a[1] - v * k) * UNIT;
  }));
  for (let i = 0; i < far.position.length; i += 3) assert.ok(out(far.position[i], far.position[i + 2]) < 0.4, `${out(far.position[i], far.position[i + 2])}`);
  cars.forEach((a, i) => cars.slice(i + 1).forEach((o) => assert.ok(Math.abs(a.y - o.y) > VERTICAL || Math.hypot(a.x - o.x, a.z - o.z) * UNIT > 2.4, "a car in another")));
  const slope = (x, z) => -z * UNIT * 0.05 * VERTICAL, // it falls to the street
    { near } = draws(lay(block(28, 17)), slope),
    tilted = near.normal.filter((n, i) => i % 3 === 1 && n > 0.3 && n < 0.9995 && near.color[(i - 1) / 3] === new T.Color("#aaa9a2").getHexString() && near.position[i] > slope(0, near.position[i + 1]) + 0.5 * VERTICAL);
  sound(near, "on a slope");
  assert.ok(tilted.length >= 2, `${tilted.length}`);
});

test("a market has open stalls with goods and small boards, and ways in that nothing blocks", () => {
  const buildings = [house(lay(block(58, 20)), 7)],
    { near, names, known } = draw(mapOf(buildings, [placeOf("market", buildings, [0])], [road([[-300, 34], [300, 34]], "secondary", 12)])),
    words = names.map(({ word }) => word),
    front = buildings[0].front;
  sound(near, "market");
  assert.ok(new Set(words).size > 3 && words.length > 10, `${words}`);
  // At the way in from the street stands nothing but its own frame.
  for (let i = 0; i < near.position.length; i += 3) {
    const [x, y, z] = [near.position[i] * UNIT, near.position[i + 1] / VERTICAL, near.position[i + 2] * UNIT];
    if (z > 10.6 && y > 0.2 && y < 3) assert.ok(Math.abs(x - (front.side.a.x * UNIT + front.s * front.side.ux)) > 2.2, `something before the way in at ${x}, ${y}, ${z}`);
  }
  assert.ok(known.doors.length === 1);
});

test("the ground before the stalls of a market lies in light, but not where a neighbour stands", () => {
  const lamps = (more) => {
    const buildings = [house(lay(block(58, 20)), 7), ...more];
    return draw(mapOf(buildings, [placeOf("market", buildings, [0])], [road([[-300, 34], [300, 34]], "secondary", 12)])).known.lamps.map((q) => q.map((n) => n * UNIT));
  },
    all = lamps([]),
    fewer = lamps([house(lay([[-20, -23], [20, -23], [20, -12], [-20, -12]]), 7)]);
  assert.ok(all.length > 12, `${all.length}`);
  for (const [x, z] of all) {
    const out = Math.max(Math.abs(x) - 29, Math.abs(z) - 10);
    assert.ok(out > 2 && out < 4, `${out}`);
  }
  assert.ok(fewer.length < all.length && fewer.length > 5, `${fewer.length}`);
});

test("the paving before a market is as long as its stalls, and a very long one has goods on all sides", () => {
  const market = (w, d) => {
      const buildings = [house(lay(block(w, d)), 7)];
      return draw(mapOf(buildings, [placeOf("market", buildings, [0])], [road([[-300, d / 2 + 24], [300, d / 2 + 24]], "secondary", 12)]));
    },
    [ring] = market(58, 20).known.courts,
    xs = ring.map(([x]) => x * UNIT);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 55);
  // More than GOODS_CAP allows. The boxes stand 2 to 3 m before the walls.
  const { near } = market(330, 40),
    sides = [0, 0, 0, 0];
  for (let i = 0; i < near.position.length; i += 3) {
    const [x, y, z] = [near.position[i] * UNIT, near.position[i + 1] / VERTICAL, near.position[i + 2] * UNIT];
    if (y < 0.2 || y > 0.8) continue;
    [z - 20, x - 165, -20 - z, -165 - x].forEach((out, k) => (sides[k] += out > 2.15 && out < 2.7 ? 1 : 0));
  }
  assert.ok(sides.every((n) => n > 30), `${sides}`);
  assert.ok(Math.min(sides[0], sides[2]) > 0.6 * Math.max(sides[0], sides[2]), `${sides}`);
});

test("on a slope where no box would stand, the stalls of a market are shut", () => {
  const market = (steep) => {
      const buildings = [house(lay(block(58, 20)), 7)];
      return draw(mapOf(buildings, [placeOf("market", buildings, [0])], [road([[-300, 34], [300, 34]], "secondary", 12)]), { ground: (x) => x * UNIT * steep * VERTICAL });
    },
    signs = ({ names }) => names.filter(({ wide }) => wide <= 2.4).length;
  assert.ok(signs(market(0)) > 10 && signs(market(0.05)) > 10);
  assert.equal(signs(market(0.4)), 0);
  assert.ok(market(0).known.lamps.length > 12);
  assert.equal(market(0.4).known.lamps.length, 0);
});

test("the columns of a car park stay within its walls in a sharp corner", () => {
  const wall = (x, z, u, v) => ({ x, z, ux: u, uz: v });
  assert.equal(cornerRoom(wall(0, 0, 1, 0), wall(0, 0, 0, 1)), 0.25);
  for (const degrees of [30, 45, 60, 80]) {
    // The walls enclose this angle. A column is 0.5 m deep and 0.44 m wide.
    const a = (degrees * Math.PI) / 180,
      s = cornerRoom(wall(0, 0, 1, 0), wall(0, 0, -Math.cos(a), Math.sin(a))) - 0.22;
    assert.ok(s * Math.tan(a) >= 0.5 - 1e-9, `${degrees}: ${s}`);
  }
});

test("the smaller places cost little, less on a phone and from afar", () => {
  const sizes = { fire: [28, 14, 10], bath: [17, 13, 10], church: [13, 24, 8], kindergarten: [26, 11, 7], parkingtower: [8, 16, 30], parkingdeck: [28, 17, 9.3], inn: [13, 13, 16], metro: [18, 11, 5], post: [15, 10, 7], police: [15, 10, 7], hall: [16, 9, 4], construction: [34, 28, 24] };
  for (const [kind, [w, d, h]] of Object.entries(sizes)) {
    const count = ({ far, near }) => [far, near].map(({ position }) => position.length / 3),
      full = count(small(kind, [w, d], h)),
      phone = count(small(kind, [w, d], h, { compact: true }));
    if (process.env.COUNT) console.log(kind, full, phone);
    // The crane and the frame of a site are what one sees of it from afar.
    assert.ok(full[0] < (kind === "construction" ? 5200 : 1500) && full[1] < (kind === "construction" ? 12000 : 6000), `${kind}: ${full}`);
    assert.ok(phone[0] <= full[0] && phone[1] < 0.75 * full[1], `${kind}: ${phone} of ${full}`);
  }
});

test("a hall and a stadium are no bare boxes on any side", () => {
  const [w, d] = [90, 70];
  for (const [kind, tag] of [["culture", "theatre"], ["arena", "open"]])
    for (const compact of [false, true]) {
      const buildings = [house(lay(block(w, d)), 20)],
        { far, near, known } = draw(mapOf(buildings, [placeOf(kind, buildings, [0], { why: { tag } })]), { compact }),
        // Heights at which something begins or ends just before a wall, which a bare one has at its foot and its top only.
        count = { north: 0, east: 0, south: 0, west: 0 };
      for (let i = 0; i < far.position.length; i += 3) {
        const [x, y, z] = [far.position[i] * UNIT, far.position[i + 1] / VERTICAL, far.position[i + 2] * UNIT];
        if (y < 1 || y > 16) continue;
        if (Math.abs(x) < w / 2 && Math.abs(Math.abs(z) - d / 2) < 1.2) count[z > 0 ? "south" : "north"]++;
        if (Math.abs(z) < d / 2 && Math.abs(Math.abs(x) - w / 2) < 1.2) count[x > 0 ? "east" : "west"]++;
      }
      // The front of a hall is made of other things.
      if (kind === "culture") delete count.south;
      for (const [side, n] of Object.entries(count)) assert.ok(n > (compact ? 24 : 60), `${kind} ${side}: ${n}`);
      assert.ok(far.position.length / 3 < (compact ? 3200 : 9000), `${kind}: ${far.position.length / 3}`);
      if (kind === "arena") continue;
      // The gates of the stage are behind, or at the end of a wall that is further from the way in.
      const [[, door]] = known.doors,
        gates = near.position.flatMap((y, i) => (i % 3 === 1 && Math.abs(y / VERTICAL - 4.4) < 0.02 ? [near.position[i + 1] * UNIT] : []));
      assert.ok(gates.length > 0 && gates.every((z) => z * Math.sign(door) < 0), `${gates}`);
    }
});

test("the walls of a hall and of a stadium reach the ground on a slope, and no pier stands in a gate", () => {
  const slope = (x) => (x * UNIT * 0.02) * VERTICAL; // 1.8 m from one end to the other
  for (const [kind, tag, w, d] of [["culture", "theatre", 60, 44], ["arena", "open", 90, 70]]) {
    const buildings = [house(lay(block(w, d)), 22)],
      { far, near } = draw(mapOf(buildings, [placeOf(kind, buildings, [0], { why: { tag } })]), { ground: slope }),
      low = [];
    for (let i = 0; i < far.position.length; i += 3) {
      const [x, y, z] = far.position.slice(i, i + 3);
      if (Math.abs(x * UNIT + w / 2) < 1.2 && Math.abs(z * UNIT) < d / 2) low.push(y / VERTICAL);
    }
    assert.ok(Math.min(...low) < slope(-w / 2 / UNIT) / VERTICAL, `${kind}: ${Math.min(...low)}`);
    if (kind === "arena") continue;
    const at = (list, i) => [list[i] * UNIT, list[i + 1] / VERTICAL, list[i + 2] * UNIT],
      doors = [], piers = [];
    // Behind: the front looks towards z above 0.
    for (let i = 0; i < near.position.length; i += 3) { const [x, y, z] = at(near.position, i); if (Math.abs(z + d / 2 + 0.4) < 0.01 && y > 3) doors.push(x); }
    for (let i = 0; i < far.position.length; i += 3) { const [x, y, z] = at(far.position, i); if (Math.abs(z + d / 2 + 0.5) < 0.01 && y < 1) piers.push(x); }
    assert.ok(doors.length && piers.length, `${doors.length} ${piers.length}`);
    assert.ok(piers.every((x) => x < Math.min(...doors) || x > Math.max(...doors)), "a pier in a gate");
  }
});

test("a front knows its own wall, so that the walls beside it and behind it are told apart", () => {
  const heights = { store: 32, bigbox: 14, culture: 22, arena: 22 };
  for (const [kind, h] of Object.entries(heights)) {
    const [w, d] = [80, 60],
      buildings = [house(lay(block(w, d)), h)],
      { far, near, known, whole } = draw(mapOf(buildings, [placeOf(kind, buildings, [0], { why: { tag: "open" } })])),
      at = ({ position }, i) => [position[i] * UNIT, position[i + 1] / VERTICAL, position[i + 2] * UNIT],
      // What stands before each wall, in metres along it. The front looks towards z above 0.
      before = (batch, test) => Array.from({ length: batch.position.length / 3 }, (_, i) => at(batch, 3 * i)).filter(test);
    assert.ok(whole.length < 2 && buildings[0].front.side.nz > 0.9, kind);
    const [[x]] = known.doors;
    if (kind === "store") {
      // All of one end of the front is glass, around the corner as well.
      const glass = before(far, ([, y, z]) => y > h + 0.9 && Math.abs(z - d / 2 - 0.5) < 0.01).map(([u]) => u);
      assert.ok(glass.length && Math.max(...glass.map(Math.abs)) > w / 2, `${glass}`);
    }
    if (kind === "bigbox") {
      const doors = before(near, ([, y]) => Math.abs(y - 2.82) < 0.01);
      assert.ok(doors.length > 0 && doors.every(([, , z]) => z < d / 2 - 0.5), "no emergency door in the front");
    }
    if (kind === "arena") {
      const gates = before(far, ([u, y, z]) => Math.abs(y - 4) < 0.05 && Math.abs(z - d / 2 - 0.12) < 0.01 && Math.abs(u * UNIT - x) < 6);
      assert.equal(gates.length, 0, "no gate behind the way in");
    }
    if (kind === "arena") continue;
    // Lorries need room before their gates: nothing is planted and no car is left there.
    const lines = before(near, ([u, y, z]) => y < 0.6 && (z < -d / 2 - 1 || Math.abs(u) > w / 2 + 1)).filter(([, , z]) => z < d / 2);
    assert.ok(lines.length > 12, `${kind}: ${lines.length}`);
    const [u, , z] = lines.reduce((sum, q) => sum.map((v, i) => v + q[i] / lines.length), [0, 0, 0]);
    assert.ok(known.covers(u / UNIT, z / UNIT, 0.9), kind);
    assert.ok(!known.covers(u / UNIT, (z - 40) / UNIT, 0.9) || Math.abs(u) > w / 2);
  }
});

test("no yard for lorries reaches over water, a street or a neighbour", () => {
  const shop = () => house(lay(block(80, 60)), 14),
    pond = { kind: "water", rings: [lay(block(8, 5), 0, 20, -34)] }, // small, and between the ends of the row of gates
    linesOf = (more = [], areas = [], roads = []) => {
      const buildings = [shop(), ...more],
        map = mapOf(buildings, [placeOf("bigbox", buildings, [0])], [road([[-300, 60], [300, 60]]), ...roads], areas.map((o) => box({ ...o, p: o.rings[0] }))),
        { near, far, known } = draw(map),
        // Feet of piers along the back.
        piers = far.position.filter((y, i) => i % 3 === 1 && y / VERTICAL < -1 && Math.abs(far.position[i + 1] * UNIT + 30.3) < 0.5 && Math.abs(far.position[i - 1] * UNIT) < 39).length;
      const lines = near.position.flatMap((y, i) => (i % 3 === 1 && y > 0 && y / VERTICAL < 0.6 && near.position[i + 1] * UNIT < -31 ? [near.position[i + 1] * UNIT] : []));
      return { lines, piers, free: known.covers(20 / UNIT, -33 / UNIT, 0.5) || known.covers(-20 / UNIT, -33 / UNIT, 0.5) };
    };
  const open = linesOf();
  assert.ok(open.lines.length > 12 && open.free);
  for (const [what, args] of Object.entries({
    water: [[], [pond, { ...pond, rings: [lay(block(8, 5), 0, -20, -34)] }]],
    street: [[], [], [road([[-300, -42], [300, -42]], "minor", 16)]],
    neighbour: [[house(lay(block(6, 5), 0, 20, -34)), house(lay(block(6, 5), 0, -20, -34))]],
  })) {
    const { lines, free, piers } = linesOf(...args);
    assert.ok(lines.length === 0 && !free, `${what}: ${lines.length}`);
    assert.ok(piers > open.piers, `${what}: a gap is left for gates that are not there, ${piers} and ${open.piers}`);
  }
});

test("an emergency door is left out only where a neighbour stands before it", () => {
  const doors = (more, roads = []) => {
    const buildings = [house(lay(block(80, 60)), 14), ...more],
      { near } = draw(mapOf(buildings, [placeOf("bigbox", buildings, [0])], [road([[-300, 60], [300, 60]]), ...roads]));
    // The frames stand out 0.24 m from the walls at the left and the right, up to 2.45 m.
    return near.position.filter((x, i) => i % 3 === 0 && Math.abs(Math.abs(x * UNIT) - 40.24) < 0.03 && Math.abs(near.position[i + 1] / VERTICAL - 2.45) < 0.05).length;
  };
  const free = doors([]);
  assert.ok(free > 0);
  assert.equal(doors([], [road([[47, -200], [47, 50]], "minor", 8)]), free, "a street beside the wall takes no door");
  assert.ok(doors([house(lay(block(6, 58), 0, 43.5, 0))]) < free, "a neighbour does");
});

test("a building site keeps its frame behind the fence, below a tall crane, and its gate at the lowered kerb", () => {
  for (const compact of [false, true]) {
    const { b, seen, close, front, half, known } = small("construction", [34, 28], 24, { compact }),
      { parts } = b.tones,
      of = (list, tint) => list.filter(({ color }) => color === tint.getHexString()),
      nets = parts.nets.flatMap((tint) => of(seen, tint)),
      crane = of(seen, parts.crane);
    assert.ok(nets.length > 100 && nets.every(({ x, z }) => Math.abs(x) < half - 0.3 && z < front - 5 && z > -front + 0.3), "nets inside, and none before the open side");
    assert.ok(reach(crane, "y")[1] > b.h + 14, "the crane clears the frame");
    // The jib swings over the site.
    assert.ok(crane.every(({ x, z }) => Math.abs(x) < half + 9 && z < front + 4), `${reach(crane, "x")} ${reach(crane, "z")}`);
    const [{ ends }] = known.gates([-9, 9, -9, 9]),
      kerb = ends.map(([x]) => x * UNIT).sort((p, q) => p - q),
      gate = reach(of(close, parts.gate), "x");
    assert.ok(gate[0] > kerb[0] - 0.4 && gate[1] < kerb[1] + 0.4, `${gate} ${kerb}`);
    assert.ok(!seen.some(({ x, y, z }) => Math.abs(z - front) < 0.05 && y > 0.5 && y < 2 && x > gate[0] + 0.3 && x < gate[1] - 0.3), "no fence in the gate");
    // Every bulb hangs from a slab.
    const slabs = of(seen, parts.slab);
    for (const bulb of close.filter(({ kind, y, z }) => kind === -3 && y > 4 && z < front - 5))
      assert.ok(slabs.some(({ y }) => Math.abs(y - bulb.y) < 1) && slabs.some(({ x, y }) => y - bulb.y > 0 && y - bulb.y < 1.2 && x < bulb.x) && slabs.some(({ x, y }) => y - bulb.y > 0 && y - bulb.y < 1.2 && x > bulb.x), "in the air");
  }
});

test("a plot that is too small for a frame has its fence only", () => {
  const { b, seen, close } = small("construction", [14, 12], 20);
  assert.ok(reach(seen, "y")[1] < 3 && seen.some(({ color }) => color === b.tones.wall.getHexString()));
  assert.ok(reach(close, "y")[1] < 5);
});

test("a school looks at its yard, with a bay that carries the clock and the name, and its other house is a gym", () => {
  const buildings = [house(lay(block(66, 12)), 15), house(lay(block(20, 30), 0, -60, 30), 9)],
    yard = { kind: "pitch", rings: [lay(block(70, 40), 0, 0, 40)] },
    map = mapOf(buildings, [placeOf("school", buildings, [0, 1])], [road([[-300, -20], [300, -20]], "secondary", 12)], [box({ ...yard, p: yard.rings[0] })]),
    { far, near, known } = draw(map),
    [main, gym] = buildings;
  assert.ok(main.front.side.nz > 0.99, "the yard in the south, not the street in the north");
  assert.ok(gym.known.hall && ownRoof(gym) && !ownRoof(main));
  sound(far, "far");
  sound(near, "near");
  const dots = Array.from({ length: far.position.length / 3 }, (_, i) => [far.position[3 * i] * UNIT, far.position[3 * i + 1] / VERTICAL, far.position[3 * i + 2] * UNIT]),
    top = Math.max(...dots.filter(([x]) => Math.abs(x) < 40).map(([, y]) => y)),
    crown = dots.filter(([x, y]) => Math.abs(x) < 40 && y > 16.5);
  assert.ok(top > 17 && top < 19, `${top} m`);
  assert.ok(crown.every(([x, , z]) => Math.abs(x) < 6 && z > 2), "only the bay in the middle is higher");
  assert.ok(Math.max(...dots.filter(([x]) => x < -45).map(([, y]) => y)) > 11, "a vault over the gym");
  assert.equal(doorKind(gym, facades.sidesOf(gym.p).sides, UNIT), "hall", "and a way into it");
  assert.equal(doorKind(main, facades.sidesOf(main.p).sides, UNIT), null);
  // The platform stands at the edge of the yard and not on it.
  const [court] = known.courts,
    far0 = Math.max(...court.map(([, z]) => z * UNIT));
  assert.ok(far0 <= 20 && far0 > 17, `${far0} m`);
  assert.ok(near.position.length / 3 < 9000 && far.position.length / 3 < 7000, `${far.position.length / 3} and ${near.position.length / 3}`);
});

test("of the other houses of a school only one that is high enough is a gym", () => {
  const at = (x, h) => house(lay(block(20, 30), 0, x, 30), h),
    halls = (...heights) => {
      const buildings = [house(lay(block(66, 12)), 15), ...heights.map((h, i) => at(-60 - 40 * i, h))];
      draw(mapOf(buildings, [placeOf("school", buildings, buildings.map((_, i) => i))], [road([[-300, -20], [300, -20]], "secondary", 12)]));
      return buildings.slice(1).map((b) => Boolean(b.known.hall));
    };
  assert.deepEqual(halls(9, 9), [true, false]);
  assert.deepEqual(halls(4), [false], "a canteen or a shed");
});

test("a hotel has balconies on its broad walls alone, a lobby below and its name on the narrow ones", () => {
  const draws = (h, compact = false) => {
      const buildings = [house(lay(block(26, 15)), h)],
        map = mapOf(buildings, [placeOf("hotel", buildings, [0])], [road([[-300, -20], [300, -20]], "secondary", 12)]);
      return draw(map, { compact });
    },
    dotsOf = ({ position }) => Array.from({ length: position.length / 3 }, (_, i) => [position[3 * i] * UNIT, position[3 * i + 1] / VERTICAL, position[3 * i + 2] * UNIT]),
    { far, near } = draws(40),
    dots = dotsOf(far);
  sound(far, "far");
  sound(near, "near");
  const rooms = dots.filter(([, y]) => y > 8 && y < 34);
  assert.ok(Math.max(...rooms.map(([, , z]) => Math.abs(z))) > 8.7, "balconies before the broad walls");
  assert.ok(Math.max(...rooms.map(([x]) => Math.abs(x))) < 13.3, "none before the narrow ones");
  assert.ok(Math.max(...dots.map(([, y]) => y)) < 40.2);
  const count = (o) => o.position.length / 3;
  assert.ok(count(far) < 3600 && count(near) < 5000, `${count(far)} and ${count(near)} corners`);
  assert.ok(count(draws(40, true).near) < count(near) * 0.5);
  assert.ok(count(draws(40, true).far) < count(far) * 0.6, `${count(draws(40, true).far)} on a phone`);
  // On a slope its piers go down as deep as its walls.
  const steep = [house(lay(block(26, 15)), 40)],
    slope = ([x]) => (x / 1) * 0.3,
    { far: hung } = draw(mapOf(steep, [placeOf("hotel", steep, [0])], [road([[-300, -20], [300, -20]], "secondary", 12)]), { ground: (x) => slope([x]) });
  const under = dotsOf(hung).filter(([x, , z]) => x < -12 && Math.abs(z) > 7.8);
  assert.ok(Math.min(...under.map(([, y]) => y)) < slope([-13 / UNIT]) / VERTICAL, "a pier hangs above the ground");
  // A low one has no room for all that, and is still sound.
  for (const h of [5, 9, 14, 18]) {
    const low = draws(h);
    sound(low.far, `${h} m`);
    sound(low.near, `${h} m`);
    assert.ok(Math.max(...dotsOf(low.far).map(([, y]) => y)) < h + 0.2);
  }
});

test("nothing runs down over the door of a hospital, whichever wall looks at the street", () => {
  for (const [w, d] of [[22, 16], [20, 40], [40, 20]]) {
    const buildings = [house(lay(block(w, d), 0, 0, 60 - d / 2 - 12), 30)],
      { far, known } = draw(mapOf(buildings, [placeOf("hospital", buildings, [0])], [road([[-300, 72], [300, 72]])])),
      wall = 48,
      before = [];
    for (let i = 0; i < far.position.length; i += 3) {
      const [x, y, z] = [far.position[i] * UNIT, far.position[i + 1] / VERTICAL, far.position[i + 2] * UNIT];
      if (z > wall + 0.1 && Math.abs(x) < 4 && y < 12) before.push([x, y, z].map((v) => v.toFixed(1)).join(" "));
    }
    assert.ok(known.doors[0][1] * UNIT > wall, "it looks at the street");
    assert.deepEqual(before, [], `${w} x ${d}`);
    assert.ok(far.position.length > 60 * 3, "but there is something on the other walls");
  }
});

test("a hospital with two walls towards the street has its door clear and its cross on the wall with the door", () => {
  // An L: one wall looks at the street from z 0, the other from 14 m further back.
  const ring = lay([[-20, 0], [0, 0], [0, 14], [20, 14], [20, 40], [-20, 40]]),
    buildings = [house(ring, 30)],
    { far, known } = draw(mapOf(buildings, [placeOf("hospital", buildings, [0])], [road([[-300, -14], [300, -14]])])),
    { side, s } = buildings[0].front,
    at = [];
  for (let i = 0; i < far.position.length; i += 3) {
    const [dx, dz] = [far.position[i] - side.a.x, far.position[i + 2] - side.a.y].map((v) => v * UNIT);
    at.push([dx * side.ux + dz * side.uz, dx * side.nx + dz * side.nz, far.position[i + 1] / VERTICAL]);
  }
  assert.ok(known.doors.length);
  assert.deepEqual(at.filter(([u, o, y]) => o > 0.1 && o < 8 && Math.abs(u - s) < 4 && y < 12), []);
  assert.ok(at.some(([u, o, y]) => o > 0.55 && o < 0.7 && u > 0 && u < side.l * UNIT && y > 20), "the cross");
});

test("ambulances reach a hospital by a lane of their own, where nothing stands in it", () => {
  const street = [road([[-300, 72], [300, 72]])],
    make = (...others) => {
      const buildings = [house(lay(block(60, 40), 0, 0, 20)), ...others.map((x) => house(lay(block(8, 8), 0, x, 50)))];
      return mapOf(buildings, [placeOf("hospital", buildings, [0])], street);
    },
    laneOf = (map) => createKnown(map, { ground: () => 0.1, seat: facades.seat, sidesOf: facades.sidesOf, names: ["노을포병원"], ...metre }).courts[1],
    middle = (ring) => ring.reduce((sum, [x]) => sum + x * UNIT, 0) / 4,
    [lane, other] = [laneOf(make()), laneOf(make(13.4))];
  assert.ok(Math.abs(Math.abs(middle(lane)) - 13.4) < 0.1, `${middle(lane)}`);
  assert.ok(lane.some(([, z]) => z * UNIT > 55), "up to the pavement");
  const taken = laneOf(make(middle(lane)));
  assert.ok(Math.abs(middle(taken) + middle(lane)) < 0.1, "on the other side of the door");
  assert.ok(other);
  assert.equal(laneOf(make(13.4, -13.4)), undefined, "or not at all");
  const { near, known } = draw(make());
  sound(near, "emergency");
  assert.ok(known.drives(middle(lane) / UNIT, 58 / UNIT) && known.covers(middle(lane) / UNIT, 52 / UNIT), "no tree and no lamp in the way");
  assert.ok(known.visitors.every(({ x }) => Math.abs(x * UNIT - middle(lane)) > 2.7), "nor anybody");
});

const SOIL = new T.Color("#6f6552").getHexString();
test("nobody stands in the planters before a place, large or small", () => {
  for (const [kind, wide, high] of [["civic", 50, 14], ["bath", 18, 12], ["church", 24, 10], ["hospital", 60, 30]]) {
    const buildings = [house(lay(block(wide, 20), 0, 0, 10), high)],
      { near, known } = draw(mapOf(buildings, [placeOf(kind, buildings, [0])], [road([[-300, 44], [300, 44]])])),
      soil = near.color.flatMap((c, i) => (c === SOIL && near.normal[i * 3 + 1] > 0.9 ? [[near.position[i * 3], near.position[i * 3 + 2]]] : [])),
      beds = Array.from({ length: soil.length / 4 }, (_, i) => box({ p: soil.slice(i * 4, i * 4 + 4) }).box);
    assert.ok(beds.length > 1 && known.visitors.length > 1, `${kind}: ${beds.length} beds, ${known.visitors.length} people`);
    for (const { x, z } of known.visitors) assert.ok(beds.every(([x0, x1, z0, z1]) => x < x0 || x > x1 || z < z0 || z > z1), `${kind}: somebody in the planter at ${x * UNIT}, ${z * UNIT}`);
  }
});

test("coaches stand in a yard with two ways to a street, or there are none", () => {
  const hall = () => [house(lay(block(70, 40)), 12)],
    at = (roads, buildings, more = {}) => draw({ ...mapOf(buildings, [placeOf("terminal", buildings, [0])], roads), ...more }),
    west = road([[-60, -300], [-60, 300]]),
    south = road([[-300, 56], [300, 56]], "tertiary", 9),
    inFront = ({ near }) => {
      let n = 0;
      for (let i = 0; i < near.position.length; i += 3) if (near.position[i + 2] * UNIT > 26) n++;
      return n;
    };
  const full = at([west, south], hall());
  sound(full.near, "near");
  sound(full.far, "far");
  // From the wall in the south to the pavement, with two openings.
  assert.ok(full.known.covers(0, 35 / UNIT));
  assert.ok(inFront(full) > 1200, `${inFront(full)}`);
  const ways = full.known.gates([-9, 9, -9, 9]);
  assert.equal(ways.length, 2);
  // Light falls on the yard, not on the street or into the hall.
  assert.ok(full.known.lamps.length >= 4);
  for (const [x, z] of full.known.lamps) assert.ok(full.known.covers(x, z) && z * UNIT > 23, `${x * UNIT} ${z * UNIT}`);
  for (const { ends, out } of ways) {
    assert.ok(out[1] > 0.99);
    const [x, z] = [0, 1].map((k) => ((ends[0][k] + ends[1][k]) / 2) * UNIT);
    assert.ok(full.known.drives(x / UNIT, z / UNIT));
    assert.ok(56 - 4.5 - z > 0.5 && 56 - 4.5 - z < 6, `the opening is ${(56 - 4.5 - z).toFixed(1)} m from the street`);
    // Nothing higher than a line of paint stands in it.
    for (let i = 0; i < full.near.position.length; i += 3) {
      const [u, y, v] = [full.near.position[i] * UNIT, full.near.position[i + 1] / VERTICAL, full.near.position[i + 2] * UNIT];
      if (Math.abs(u - x) < 3 && v > z - 6 && v < z + 6) assert.ok(y < 0.5, `${u} ${y} ${v}`);
    }
  }
  // Where the deep ground is before the longer wall with the wider street, the door is on the other side all the same.
  const deep = at([road([[-300, -40], [300, -40]], "tertiary", 9), road([[-300, 62], [300, 62]], "primary", 18)], hall());
  assert.ok(deep.known.doors[0][1] < 0);
  assert.equal(deep.known.gates([-9, 9, -9, 9]).length, 2);
  // With one street only, people come before coaches. On a slope of 5% no coach would stand.
  const single = at([road([[-300, 62], [300, 62]], "primary", 18)], hall());
  assert.ok(single.known.doors[0][1] * UNIT > 20);
  assert.equal(single.known.gates([-9, 9, -9, 9]).length, 0);
  for (const [slope, count] of [[0.03, 2], [0.05, 0]]) {
    const ground = (x) => slope * x * UNIT * VERTICAL,
      buildings = hall(),
      { known, near } = draw(mapOf(buildings, [placeOf("terminal", buildings, [0])], [west, south]), { ground });
    assert.equal(known.gates([-9, 9, -9, 9]).length, count, `${slope}`);
    sound(near, "on a slope");
    // Nothing that is low hangs over the ground: from the lower side of every block there is ground close by.
    const lows = new Map();
    for (let i = 0; i < near.position.length; i += 3) {
      const [x, y, z] = [near.position[i], near.position[i + 1], near.position[i + 2]],
        key = `${x.toFixed(4)} ${z.toFixed(4)}`;
      lows.set(key, Math.min(lows.get(key) ?? Infinity, (y - ground(x)) / VERTICAL));
    }
    // The corners of the platform, whose slabs end 3.8 m before the wall.
    const edge = [...lows].filter(([key]) => Math.abs(Number(key.split(" ")[1]) * UNIT - 23.8) < 0.02 && [-17.6, 17.6].some((x) => Math.abs(Number(key.split(" ")[0]) * UNIT - x) < 0.02));
    assert.equal(edge.length > 0, count > 0);
    for (const [key, low] of edge) assert.ok(low < 0, `${key}: ${low}`);
    // Nor does the paving of the yard, which lies 0.23 m up, hide the platform.
    const above = [];
    for (let i = 0; i < near.index.length; i += 3) {
      const at = [0, 1, 2].map((k) => near.index[i + k] * 3).map((n) => [near.position[n], near.position[n + 1], near.position[n + 2]]);
      if (near.normal[near.index[i] * 3 + 1] > 0.9 && at.every(([x, y]) => (y - ground(x)) / VERTICAL < 0.5) &&
        // Whatever reaches into the ground of the platform, however large it is.
        Math.max(...at.map(([, , z]) => z)) * UNIT > 20.1 && Math.min(...at.map(([, , z]) => z)) * UNIT < 23.7 && Math.min(...at.map(([x]) => Math.abs(x))) * UNIT < 17) above.push(Math.min(...at.map(([x, y]) => (y - ground(x)) / VERTICAL)));
    }
    assert.equal(above.length > 0, count > 0);
    for (const low of above) assert.ok(low > 0.24, `${low}`);
  }
  // Without a second street, with a house or a pond in the yard, or with a street too close: no yard.
  for (const [roads, others, more] of [
    [[west], []], [[west, south], [house(lay(block(10, 8), 0, 12, 36), 9)]], [[west, road([[-300, 40], [300, 40]])], []],
    [[west, south], [], { areas: [box({ kind: "water", p: lay(block(8, 8), 0, -10, 40), rings: [lay(block(8, 8), 0, -10, 40)] })] }],
  ]) {
    const none = at(roads, [...hall(), ...others], more);
    assert.equal(none.known.gates([-9, 9, -9, 9]).length, 0);
    assert.ok(!none.known.covers(0, 35 / UNIT));
  }
});

test("a university is sound at any size, and its ivy hides no window", () => {
  for (const [wide, deep, high] of [[56, 20, 4.5], [40, 14, 6.5], [40, 14, 8.9], [40, 14, 9], [40, 14, 17], [20, 14, 17], [9, 14, 12], [56, 30, 20]])
    for (const compact of [false, true]) {
      const buildings = [house(lay(block(wide, deep)), high)],
        { far, near } = draw(mapOf(buildings, [placeOf("campus", buildings, [0])], [road([[-300, 40], [300, 40]])]), { compact });
      sound(far, `far ${wide} ${high}`);
      sound(near, `near ${wide} ${high}`);
      // Every pane is four corners in a row. The gables look east and west.
      const panes = (part, wanted) => Array.from({ length: part.position.length / 12 }, (_, q) => q * 4)
        .filter((n) => Math.abs(part.normal[n * 3]) > 0.99 && [0, 1, 2, 3].every((k) => part.normal[(n + k) * 3] === part.normal[n * 3]) && wanted(part.color[n]))
        .map((n) => [part.normal[n * 3], ...[2, 1].flatMap((k) => [Math.min, Math.max].map((f) => f(...[0, 1, 2, 3].map((q) => part.position[(n + q) * 3 + k] * (k === 2 ? UNIT : 1 / VERTICAL)))))]);
      const glass = panes(far, (c) => c === "6f8790"),
        ivy = panes(near, (c) => { const [r, g, b] = [0, 2, 4].map((k) => parseInt(c.slice(k, k + 2), 16)); return g > r * 1.15 && g > b * 1.15; });
      if (!compact && high === 17) assert.ok(glass.length && ivy.length, `${wide}: ${glass.length} ${ivy.length}`);
      for (const [n, z0, z1, y0, y1] of ivy) for (const [m, a, b, c, d] of glass)
        assert.ok(n !== m || Math.min(z1, b) - Math.max(z0, a) < 0.01 || Math.min(y1, d) - Math.max(y0, c) < 0.01, `ivy before a window of ${wide} x ${deep}`);
    }
});
test("a university has windows on every wall, and its round stairs keep off the street behind it", () => {
  // The round stairs are the only thing higher than the roof behind the wall at the back.
  const stairs = ({ far }) => {
    let most = 0;
    for (let i = 0; i < far.position.length; i += 3) if (far.position[i + 1] / VERTICAL > 21) most = Math.max(most, -10 - far.position[i + 2] * UNIT);
    return most;
  };
  for (const [behind, room, kind = "minor"] of [[-60, true], [-17, false], [-13, false, "path"], [-19, true, "path"]])
    for (const compact of [false, true]) {
      const buildings = [house(lay(block(56, 20)), 20)],
        drawn = draw(mapOf(buildings, [placeOf("campus", buildings, [0])], [road([[-300, 40], [300, 40]]), road([[-300, behind], [300, behind]], kind, kind === "path" ? 2 : 6)]), { compact });
      sound(drawn.far, "far");
      sound(drawn.near, "near");
      assert.ok(drawn.known.doors[0][1] > 0, "it looks at the wider street");
      assert.equal(stairs(drawn) > 2, room, `${kind} ${behind}: ${stairs(drawn)}`);
      const walls = new Set();
      for (let i = 0; i < drawn.far.index.length; i += 3) {
        const n = drawn.far.index[i],
          [x, y, z] = [0, 1, 2].map((k) => Math.round(drawn.far.normal[n * 3 + k])),
          glass = new Set(["6f8790"]).has(drawn.far.color[n]);
        if (glass && !y) walls.add(`${x} ${z}`);
      }
      for (const way of ["0 1", "0 -1", "1 0", "-1 0"]) assert.ok(walls.has(way), `no window looks ${way}`);
    }
});
