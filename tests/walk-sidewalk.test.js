// Kerbs under the feet of a walker, on made up streets and on the example town.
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
const { createWalkPath, deckLevels, METRES, VERTICAL } = await import("#engine/walk-path.js");
const { createWalk, EYE } = await import("#engine/walk.js");
const { default: streets } = await import("#town/streets.json");
await new Promise(setImmediate); // walk-path.js has taken in the crossings by now

const m = (metres) => metres / METRES;
const flat = () => 0;
const KERB = 0.15;
const street = (p, more = {}) => ({ kind: "secondary", w: 9, bridge: false, p, ...more });
const main = street([[-1, 0], [1, 0]]);
const pathOn = (roads, crossings = [], ground = flat) =>
  createWalkPath({ roads, buildings: [] }, ground, { crossings });
const close = (a, b, error = 0.002) =>
  assert.ok(Math.abs(a - b) < error, `${a} m is not close to ${b} m`);

test("a pavement lies 15 cm above its carriageway, whatever the ground", () => {
  const slope = (x, z) => 0.4 + x * 0.02 + z * 0.01;
  for (const ground of [flat, slope]) {
    const path = pathOn([main], [], ground);
    const height = (z) => (path.floorAt(0.3, m(z)) - ground(0.3, m(z))) / VERTICAL;
    close(height(0), 0);
    close(height(3), 0);
    for (const side of [-1, 1]) close(height(side * 5.5), KERB);
  }
});

test("a walk starts on top of the kerb and steps down and up again", () => {
  const path = pathOn([main]);
  const spot = path.start(0, 0);
  close(spot.floor / VERTICAL, KERB);
  const middle = path.move(spot, 0, -spot.z);
  close(middle.z * METRES, 0);
  close(middle.floor / VERTICAL, 0);
  const back = path.move(middle, 0, m(5.5));
  close(back.z * METRES, 5.5);
  close(back.floor / VERTICAL, KERB);
});

test("a crossing lowers the kerb, and the pavement goes on level elsewhere", () => {
  const path = pathOn([main], [[0, 0, 1]]);
  const height = (x, z) => path.floorAt(m(x), m(z)) / VERTICAL;
  for (const side of [-1, 1]) {
    assert.ok(height(0, side * 4.6) < KERB / 2, "the ramp starts low");
    close(height(60, side * 5.5), KERB);
  }
  // Along the pavement past the ramp nothing jumps between points 2 cm apart.
  let last = height(-15, 5);
  for (let x = -15; x <= 15; x += 0.02) {
    const next = height(x, 5);
    assert.ok(Math.abs(next - last) < 0.05, `A step at ${x.toFixed(2)} m`);
    last = next;
  }
});

test("a median stays level where its other carriageway is in the next cell", () => {
  // Cells end at 150 m. The profile needs the twin, whose axis lies 29 m away.
  const half = (z) => street([[-1, m(z)], [1, m(z)]], { kind: "primary", w: 14 });
  const path = pathOn([half(141), half(170)]);
  const height = (z) => path.floorAt(0.3, m(z)) / VERTICAL;
  close(height(149), 0);
  close(height(162), 0);
  close(height(133), KERB);
  close(height(178), KERB);
});

test("walking on reads neither the streets nor the crossings again", () => {
  let reads = 0;
  const watch = (list) =>
    new Proxy(list, { get: (own, k) => (reads++, Reflect.get(own, k)) });
  const path = pathOn(watch([street([[-3, 0], [3, 0]])]), watch([[0, 0, 1], [1.5, 0, 2]]));
  let at = path.start(-2.5, 0);
  assert.ok(reads > 0);
  reads = 0;
  at = path.move(at, 5, 0); // through several cells and both crossings
  assert.ok(at.x > 2);
  assert.equal(reads, 0);
});

test("a deck stays as high as it was", () => {
  const roads = [
    street([[-3, 0], [-1, 0]]),
    street([[-1, 0], [0, 0], [1, 0]], { bridge: true }),
    street([[1, 0], [3, 0]]),
  ];
  const path = pathOn(roads);
  const levels = deckLevels(roads[1], flat);
  assert.equal(path.floorAt(0, m(4.8), levels[1]), levels[1]);
  assert.equal(path.floorAt(0, 0, levels[1]), levels[1]);
  // From the pavement over the bridge and down to the pavement.
  const over = path.move({ x: -1.5, z: m(5), floor: path.floorAt(-1.5, m(5)) }, 3, 0);
  assert.ok(over.x > 1.4, "it gets across");
});

class Node extends EventTarget {
  style = { setProperty() {} };
  hidden = true;
  textContent = "";
  getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 });
}
test("the camera glides over a kerb and comes to rest", () => {
  const parts = {},
    element = new Node(),
    host = new EventTarget(),
    scene = new T.Scene(),
    group = new T.Group();
  element.querySelector = (name) => (parts[name] ??= new Node());
  scene.add(group);
  const AWAY = 900; // units, far from the crossings of the example town
  const walk = createWalk({
    element, host, scene, group, ground: flat,
    map: { roads: [street([[AWAY - 1, AWAY], [AWAY + 1, AWAY]])], buildings: [] },
  });
  assert.ok(walk.enter({ x: AWAY, z: AWAY }));
  const frame = () => {
    walk.update(1 / 60, 800, 600);
    return (walk.camera.position.y - EYE) / VERTICAL;
  };
  close(frame(), KERB);
  const key = (type, code) => host.dispatchEvent(Object.assign(new Event(type), { code }));
  // The carriageway is to the left of someone who starts on the right-hand pavement.
  key("keydown", "KeyA");
  let last = KERB,
    fastest = 0;
  for (let i = 0; i < 50; i++) {
    const y = frame();
    fastest = Math.max(fastest, Math.abs(y - last));
    last = y;
  }
  key("keyup", "KeyA");
  for (let i = 0; i < 120 && walk.moving; i++) frame();
  assert.equal(walk.moving, false);
  close(frame(), 0, 0.005);
  assert.ok(fastest > 0 && fastest < KERB / 3, `${fastest.toFixed(3)} m in a frame`);
  walk.exit();
});

test("kerbs of the example town stay within 15 cm and open at its crossings", async (t) => {
  const { regionGround: ground, loadRegion } = await import("#engine/region.js");
  const map = loadRegion();
  const path = createWalkPath(map, ground); // with the crossings it finds by itself
  const without = createWalkPath(map, ground, { crossings: [] });
  /** Metres above the ground, `out` metres beside a place on a street along ux, uz. */
  function height(on, [x, z], [ux, uz], out) {
    const u = x - uz * m(out),
      v = z + ux * m(out);
    const floor = on.floorAt(u, v);
    assert.notEqual(floor, null);
    const h = (floor - ground(u, v)) / VERTICAL;
    assert.ok(h > -1e-9 && h < KERB + 1e-9, `A pavement ${h} m high`);
    return h;
  }
  let raised = 0,
    count = 0;
  for (const { p, w, kind, bridge, sunk } of map.roads) {
    if (bridge || sunk || w < 9 || kind === "motorway" || kind === "rail" || kind === "runway") continue;
    for (let i = 1; i < p.length && count < 4000; i++) {
      const [a, b] = [p[i - 1], p[i]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!l) continue;
      const way = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      count++;
      height(path, middle, way, 0);
      if (height(path, middle, way, w / 2 + 1) > KERB * 0.9) raised++;
    }
  }
  // Crossings are nodes of another extract than the simplified streets, so they lie
  // near a street, not on its points. The one they are painted on counts.
  const open = map.roads.filter(
    (road) => !["rail", "runway", "path"].includes(road.kind) && !deckLevels(road, ground),
  );
  let ramps = 0,
    low = 0,
    opened = 0; // sides with a full kerb, were it not for the crossing
  for (const [x, z] of streets.crossings) {
    let best = null;
    for (const { p, w, kind, box } of open) {
      if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) continue;
      for (let i = 1; i < p.length; i++) {
        const [ax, az] = p[i - 1],
          [bx, bz] = p[i];
        const l = Math.hypot(bx - ax, bz - az);
        if (!l) continue;
        const way = [(bx - ax) / l, (bz - az) / l];
        const s = Math.max(0, Math.min(l, (x - ax) * way[0] + (z - az) * way[1]));
        const foot = [ax + way[0] * s, az + way[1] * s];
        const d = Math.hypot(x - foot[0], z - foot[1]) * METRES,
          score = d - w * 0.1;
        if (d < w / 2 + 2 && !(best?.score <= score)) best = { foot, way, w, kind, score };
      }
    }
    if (!best || best.kind === "motorway") continue;
    for (const side of [-1, 1]) {
      const out = side * (best.w / 2 + 0.1);
      ramps++;
      const h = height(path, best.foot, best.way, out);
      if (h >= KERB / 2) continue;
      low++;
      if (height(without, best.foot, best.way, out) > KERB * 0.9) opened++;
    }
  }
  t.diagnostic(
    `${raised} of ${count} pavements raised, ${low} of ${ramps} ramps low, ${opened} by a crossing`,
  );
  assert.ok(raised > count / 4);
  assert.ok(ramps > 20 && low >= ramps * 0.9);
  assert.ok(opened > 20);
});
