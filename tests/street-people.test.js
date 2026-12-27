// Who is out in the streets of the regional close-up, on small maps.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
const { bringClose, crowdMesh, crowdOf, finePersonShape, PEOPLE_LIMIT, peopleMaterial, personShape, placePeople, REST } =
  await import("#engine/street-people.js");
const { dress, heightOf, isChild, topOf, WEARS, wearsOf } = await import("#engine/people-figures.js");
const { disposeNear } = await import("#engine/near-cache.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { greenLight } = await import("#engine/lane-life.js");

const METRES = 150,
  SIZE = [12, 9.2];
// Far from every landmark and shop of the example town.
const [X, Z] = [200, 200];
const chunk = { x: X - 6, z: Z - 4.6 };
const at = (x, z) => [X + x / METRES, Z + z / METRES];
const road = (points, more) => ({ kind: "secondary", w: 12, bridge: false, p: points.map((q) => at(...q)), ...more });
function place(roads, { zebras = [], posts = [], places = [], visitors, buildings = [], blocked = () => false, compact } = {}) {
  const index = createStreetIndex({ roads, buildings }, () => 0);
  const fixtures = {
    zebras: zebras.map(([x, z]) => {
      const { seg, foot } = index.pick(...at(x, z), 5, (_, d) => d);
      return { x: foot.x, z: foot.z, ux: seg.ux, uz: seg.uz, seg };
    }),
    posts, places, visitors, blocked, standing: () => 0.25,
  };
  return placePeople(index, { ...chunk, roads }, SIZE, fixtures, compact);
}
const metres = ({ x, z }) => [(x - X) * METRES, (z - Z) * METRES];
const east = [[-800, 0], [800, 0]];

test("people stand on the pavement, on both sides, and none of them walks", () => {
  const places = Array.from({ length: 12 }, (_, i) => [...at(-660 + i * 120, 0), "exit"]),
    people = place([road(east)], { places });
  assert.ok(people.length > 25, `${people.length} people`);
  const sides = new Set();
  for (const o of people) {
    const [, z] = metres(o);
    assert.ok(Math.abs(z) > 6.1 && Math.abs(z) < 8.4, `${z} m from the middle`);
    assert.equal(o.y, 0.25);
    assert.ok(Math.abs(Math.hypot(o.ux, o.uz) - 1) < 1e-9);
    assert.ok(!o.walking, "who walks is in strolls.js: here they would freeze in the middle of a step");
    sides.add(Math.sign(z));
  }
  assert.equal(sides.size, 2);
  assert.deepEqual(place([road(east)], { places }), people, "always the same");
  assert.ok(place([road(east)]).length < people.length / 2, "where nothing draws them hardly anybody stands about");
});

test("nobody walks on motorways, bus lanes, bridges or tracks", () => {
  for (const more of [{ kind: "motorway" }, { kind: "rail", w: 5 }, { bridge: true }, { flow: { oneway: 1, lanes: 1, bus: true }, major: true }])
    assert.equal(place([road(east, more)]).length, 0, JSON.stringify(more));
});

test("the median of a divided road stays empty", () => {
  const people = place([road([[-800, 9], [800, 9]], { w: 14 }), road([[800, -9], [-800, -9]], { w: 14 })], {
    places: Array.from({ length: 12 }, (_, i) => [...at(-660 + i * 120, 0), "exit"]),
  });
  assert.ok(people.length > 15);
  for (const o of people) assert.ok(Math.abs(metres(o)[1]) > 16, "someone stands between the carriageways");
});

test("everyone keeps clear of walls, posts, each other and what the map reserves", () => {
  const box = (x0, x1, z0, z1) => ({ p: [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)] });
  const post = (x, z, radius) => ({ x: at(x, z)[0], z: at(x, z)[1], y: 0, ex: 1, ez: 0, along: 0, across: 0, radius });
  const shelter = { ...post(-100, 7, 0), along: 5, across: 1.5 };
  const posts = [...Array.from({ length: 60 }, (_, i) => post(-600 + i * 20, 7, 0.2)), shelter];
  const people = place([road(east)], {
    posts,
    buildings: [box(100, 300, 6.5, 40)],
    blocked: (x) => (x - X) * METRES > 400,
    places: [-500, -300, -100, 60, 200, 350].map((x) => [...at(x, 0), "exit"]),
  });
  assert.ok(people.length > 25, `${people.length}`);
  people.forEach((o, i) => {
    const [x, z] = metres(o);
    assert.ok(x <= 400);
    assert.ok(!(x > 99.6 && x < 300.4 && z > 6), `${x}, ${z} is in a wall`);
    assert.ok(!(Math.abs(x + 100) < 5.4 && Math.abs(z - 7) < 1.9), "someone stands in the shelter");
    for (const { x: u, z: v, radius } of posts)
      if (radius) assert.ok(Math.hypot(u - o.x, v - o.z) * METRES > radius + 0.3);
    for (const other of people.slice(i + 1))
      assert.ok(Math.hypot(other.x - o.x, other.z - o.z) * METRES >= 0.74, "two people in one place");
  });
});

test("people wait at a crossing, and nobody stands on it", () => {
  const zebras = Array.from({ length: 12 }, (_, i) => [-550 + i * 100, 0]),
    people = place([road(east)], { zebras, places: zebras.map(([x, z]) => [...at(x, z), "exit"]) }).map(metres),
    waiting = people.filter(([x]) => zebras.some(([u]) => Math.abs(x - u) < 3));
  assert.ok(waiting.length > 8, `${waiting.length} wait`);
  assert.ok(people.every(([, z]) => Math.abs(z) > 6), "someone stands on the carriageway");
});

test("shops, exits and stops draw a crowd, and quiet lanes are nearly empty", () => {
  const crowd = crowdOf([[...at(0, 0), "exit"], [...at(500, 0), "shop"]]);
  assert.ok(crowd(...at(2, 0)) === 1 && crowd(...at(500, 0)) > 0.2);
  assert.ok(crowd(...at(20, 0)) > crowd(...at(50, 0)) && crowd(...at(71, 0)) === 0);
  const roads = [road(east, { kind: "minor", w: 6 })],
    near = (list) => list.filter((o) => Math.abs(metres(o)[0]) < 60).length;
  assert.ok(near(place(roads, { places: [[...at(0, 0), "exit"]] })) > 2 * near(place(roads)));
});

test("visitors stand before the door of a place, but not in a wall or in each other", () => {
  const visitors = [[0, 40], [0.3, 40], [5, 40], [9, 40]].map(([x, z]) => ({ x: at(x, z)[0], z: at(x, z)[1], ux: 1, uz: 0, walking: false, look: 0.5 })),
    there = place([], { visitors, blocked: (x) => (x - X) * METRES > 8 });
  assert.deepEqual(there.map((o) => Math.round(metres(o)[0])), [0, 5]);
  assert.ok(there.every((o) => o.y === 0.25 && !o.walking));
});

test("a chunk has a limit, lower on phones, which thins the crowd evenly", () => {
  const grid = Array.from({ length: 40 }, (_, i) => road([[-890, -600 + i * 30], [890, -600 + i * 30]], { kind: "tertiary", w: 9 }));
  const places = grid.flatMap((_, i) => Array.from({ length: 26 }, (_, k) => [...at(-880 + k * 70, -600 + i * 30), "exit"]));
  for (const compact of [false, true]) {
    const people = place(grid, { places, compact });
    assert.equal(people.length, PEOPLE_LIMIT[compact ? "compact" : "desktop"]);
    const west = people.filter((o) => o.x < X).length / people.length;
    assert.ok(west > 0.4 && west < 0.6, `${west} of them in the west`);
  }
});

const SHAPES = { near: finePersonShape(), far: personShape(), phone: personShape(true) };
/** The corners of a shape as the shader of peopleMaterial() moves them, for a phase of the walk or REST. */
function posed(shape, phase) {
  const { position, swing, lift } = shape.attributes,
    [apart, back] = phase === REST ? [REST, 0] : [Math.cos(phase), Math.sin(phase)];
  return Array.from({ length: position.count }, (_, i) => {
    const to = apart > 0 ? [swing.getX(i), swing.getY(i)] : [swing.getZ(i), swing.getW(i)],
      up = Math.max(0, back * lift.getZ(i));
    return new T.Vector3(
      position.getX(i) + Math.abs(apart) * to[0] + up * lift.getX(i),
      position.getY(i) + Math.abs(apart) * to[1] + up * lift.getY(i),
      position.getZ(i),
    );
  });
}
const FRIEND = 0.62; // metres between two who walk together, see strolls.js
const PHASES = [REST, ...Array.from({ length: 32 }, (_, i) => (i / 16) * Math.PI)];
/** Corners that belong to somebody who wears `wears`, without the shade. */
const drawn = ({ attributes: { worn, shadeOf } }, wears) =>
  Array.from({ length: worn.count }, (_, i) => i).filter((i) => !shadeOf.getZ(i) && (!worn.getX(i) || worn.getX(i) & wears));

test("a figure is cheap, closed and turned the right way at every step", () => {
  for (const [name, most] of [["near", 520], ["far", 90], ["phone", 56]]) {
    const g = SHAPES[name],
      { normal } = g.attributes,
      n = new T.Vector3();
    assert.ok(g.index.count / 3 <= most, `${name}: ${g.index.count / 3} triangles`);
    for (const { array } of Object.values(g.attributes)) assert.ok(array.every(Number.isFinite), name);
    for (const phase of PHASES) {
      const at = posed(g, phase);
      for (let i = 0; i < g.index.count; i += 3) {
        const corners = [0, 1, 2].map((k) => g.index.getX(i + k)),
          [a, b, c] = corners.map((k) => at[k].clone());
        b.sub(a).cross(c.sub(a));
        n.set(0, 0, 0);
        for (const k of corners) n.add(c.fromBufferAttribute(normal, k));
        assert.ok(b.dot(n) > 0, `${name}: triangle ${i / 3} is turned inside out at ${phase}`);
      }
    }
  }
});

test("one foot stands on the ground at every step, the other one swings above it, and arms go against legs", () => {
  for (const [name, g] of Object.entries(SHAPES)) {
    const all = drawn(g, WEARS.free),
      side = (i) => Math.sign(g.attributes.position.getZ(i)),
      feet = all.filter((i) => g.attributes.position.getY(i) === 0);
    assert.ok(feet.length >= 6, name);
    for (const phase of PHASES) {
      const at = posed(g, phase),
        low = Math.min(...all.map((i) => at[i].y));
      assert.ok(low > -1e-9 && low < 0.025, `${name}: ${low} m above the ground at ${phase}`);
    }
    const reach = (list, phase, way) => {
      const at = posed(g, phase),
        own = list.filter((i) => side(i) === way);
      return own.reduce((sum, i) => sum + at[i].x, 0) / own.length;
    };
    for (const [phase, way] of [[0, 1], [Math.PI, -1]]) {
      const step = reach(feet, phase, way) - reach(feet, phase, -way);
      assert.ok(step > 0.55 && step < 0.8, `${name}: a step of ${step} m`);
      if (name === "phone") continue;
      const hands = all.filter((i) => Math.abs(g.attributes.position.getZ(i)) > 0.2 && g.attributes.position.getY(i) < 0.85 && g.attributes.position.getY(i) > 0.68);
      assert.ok(hands.length && reach(hands, phase, way) < reach(hands, phase, -way) - 0.2, `${name}: arms go with the legs`);
    }
    // While a leg passes the other one its foot is in the air.
    const passing = posed(g, Math.PI / 2),
      height = (way) => Math.min(...feet.filter((i) => side(i) === way).map((i) => passing[i].y));
    assert.ok(height(1) < 1e-9 && height(-1) > 0.05, `${name}: ${height(1)}, ${height(-1)}`);
  }
});

test("friends have room beside each other, and a parasol is above all heads", () => {
  const everything = Object.values(WEARS).reduce((a, b) => a | b) & ~WEARS.parasol;
  for (const [name, g] of Object.entries(SHAPES)) {
    const at = posed(g, 0),
      body = drawn(g, everything);
    const wide = Math.max(...body.map((i) => Math.abs(at[i].z))),
      tall = Math.max(...body.map((i) => at[i].y));
    assert.ok(wide <= FRIEND / 2, `${name}: ${wide} m to the side`);
    assert.ok(tall > 1.45 && tall < 1.6, `${name}: ${tall} m`);
    if (name === "phone") continue;
    const canopy = drawn(g, WEARS.parasol).filter((i) => g.attributes.worn.getX(i) === WEARS.parasol && Math.hypot(at[i].x, at[i].z) > 0.4);
    assert.ok(canopy.length && canopy.every((i) => at[i].y * 0.93 > tall), `${name}: it bumps into heads`);
  }
});

test("everybody is dressed always the same, unlike the neighbours, and few hold a parasol", () => {
  const people = Array.from({ length: 2000 }, (_, i) => ({ look: (i * 0.754877666 + 0.123) % 1, sunny: i % 2 === 0 })),
    clothes = dress(people),
    has = (bit) => clothes.filter(({ wears }) => wears & bit).length / people.length;
  assert.deepEqual(dress(people), clothes);
  assert.ok(new Set(clothes.map((o) => wearsOf(o).join() + o.top)).size > 700, "they are all the same");
  clothes.forEach((o, i) => {
    if (i) assert.notEqual(o.top, clothes[i - 1].top, "two next to each other in one color");
    const [wears, ...tones] = wearsOf(o);
    assert.ok(Number.isInteger(wears) && tones.every((k) => k >= 0) && topOf(o).isColor);
    assert.equal(Boolean(wears & WEARS.parasol), !(wears & WEARS.free), "an arm is missing");
    if (!(wears & WEARS.parasol)) return;
    assert.ok(people[i].sunny && !isChild(people[i]) && heightOf(people[i]) > 0.93 && !(wears & (WEARS.pack | WEARS.tote)));
  });
  for (const [name, least, most] of [["parasol", 0.004, 0.04], ["pack", 0.08, 0.3], ["tote", 0.1, 0.35], ["cap", 0.01, 0.12], ["hem", 0.3, 0.55], ["bare", 0.15, 0.4], ["light", 0.1, 0.3]])
    assert.ok(has(WEARS[name]) > least && has(WEARS[name]) < most, `${name}: ${has(WEARS[name])}`);
  const children = people.filter(isChild);
  assert.ok(children.length > 60 && children.length < 200 && children.every((o) => heightOf(o) < 0.8));
});

test("a crowd stands where it was placed and wears the same from close by", () => {
  const people = place([road(east)]),
    material = peopleMaterial(),
    [plain, fine] = [personShape(), finePersonShape()],
    mesh = crowdMesh(people, plain, material, fine);
  assert.equal(crowdMesh([], personShape(), material), null);
  assert.equal(mesh.count, people.length);
  const m = new T.Matrix4(),
    p = new T.Vector3(),
    ahead = new T.Vector3();
  people.forEach((o, i) => {
    mesh.getMatrixAt(i, m);
    p.setFromMatrixPosition(m);
    assert.ok(Math.hypot(p.x - o.x, p.z - o.z) < 1e-4);
    ahead.setFromMatrixColumn(m, 0).normalize();
    assert.ok(ahead.x * o.ux + ahead.z * o.uz > 0.999, "faces another way");
  });
  const { geometry } = mesh,
    { stride, wears } = geometry.attributes;
  dress(people).forEach((o, i) => {
    assert.deepEqual([wears.getX(i), wears.getY(i), wears.getZ(i), wears.getW(i)], wearsOf(o));
    assert.ok(Math.abs(stride.getX(i) - REST) < 1e-6 && stride.getY(i) === 0, "they stand");
  });
  bringClose(mesh, false);
  assert.equal(mesh.geometry, geometry);
  bringClose(mesh, true);
  const close = mesh.geometry;
  assert.equal(close.index.count, fine.index.count);
  assert.ok(close.attributes.wears === wears && close.attributes.stride === stride);
  assert.ok(![plain, fine].includes(close) && !fine.attributes.wears, "the shape that all crowds share is left alone");
  bringClose(mesh, false);
  assert.equal(mesh.geometry, geometry);
  bringClose(mesh, true);
  assert.equal(mesh.geometry, close, "it is made once");
  // Both go with the crowd.
  const gone = [];
  for (const g of [geometry, close]) g.addEventListener("dispose", () => gone.push(g));
  disposeNear(new T.Group().add(mesh), new Set([plain, fine]));
  assert.equal(new Set(gone).size, 2);
  // Phones have the plain ones only.
  const small = crowdMesh(people, personShape(true), material);
  bringClose(small, true);
  assert.equal(small.geometry.index.count, SHAPES.phone.index.count);
});

test("the shader finds what it changes, and folds parasols by night", () => {
  const night = { value: 0 },
    { vertexShader, fragmentShader } = T.ShaderLib.lambert;
  for (const material of peopleMaterial(night)) {
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.parasolsShut, night);
    for (const part of [/vColor\.rgb=paint==0/, /swing\.xy/, /lift\.xy/, /cameraPosition\.xz/]) assert.match(shader.vertexShader, part);
    // Corners get by with the 16 numbers of WebGL. A matrix takes four, and the color of an instance is one more.
    const own = new Set([...shader.vertexShader.matchAll(/attribute \w+ ([\w,]+);/g)].flatMap(([, names]) => names.split(",")));
    assert.ok(own.size + 2 + 4 + 1 <= 16, [...own].join());
    assert.ok(material.userData.foliage, "the climate would paint the coats");
  }
});
