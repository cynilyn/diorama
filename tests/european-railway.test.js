// The railway of an old European town: an engine under steam, carriages, a station of brick and no wires.
import assert from "node:assert/strict";
import test from "node:test";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example } from "./examples.mjs";

registerTown(example("markenau")); // the last one wins
const { planCatenary } = await import("#engine/catenary.js"),
  { drawCarriage, drawEngine } = await import("#engine/european-trains.js"),
  { station } = await import("#engine/small-station.js");

/** What a train draws: its points as [along, up, across] and its triangles. */
function drawn(draw) {
  const points = [], normals = [], index = [];
  draw({ index, push: (s, h, t, nx, ny, nz) => (normals.push([nx, ny, nz]), points.push([s, h, t]) - 1) });
  return { points, normals, index };
}
const cars = { engine: drawEngine, carriage: (b) => drawCarriage(b, 0, false), last: (b) => drawCarriage(b, 1, true) };

test("every face of a train looks outwards and has a size", () => {
  for (const [name, draw] of Object.entries(cars)) {
    const { points, normals, index } = drawn(draw);
    assert.ok(index.length > 600, name);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.slice(i, i + 3).map((k) => points[k]),
        [u, v] = [b, c].map((p) => p.map((x, k) => x - a[k])),
        across = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        n = normals[index[i]];
      assert.ok(Math.hypot(...across) > 1e-7, `${name}: no size at ${a}`);
      assert.ok(across.reduce((sum, x, k) => sum + x * n[k], 0) > 0, `${name}: turned inwards at ${a}`);
    }
  }
});

test("a car keeps within its length, beside the platform and above the rails", () => {
  for (const [name, draw] of Object.entries(cars))
    for (const [s, h, t] of drawn(draw).points) {
      assert.ok(Math.abs(s) <= 9.5, `${name}: ${s} m along it`);
      assert.ok(h >= -0.01 && h < 5.1, `${name}: ${h} m high`);
      assert.ok(Math.abs(t) < 1.7 || h > 3.5, `${name}: ${t} m across`);
    }
});

test("the last carriage alone has lamps at its end", () => {
  assert.ok(drawn(cars.last).points.length > drawn(cars.carriage).points.length);
});

test("trains under steam need no wires", () => {
  const { masts, spans, covers } = planCatenary([{ p: [[0, 0], [2, 0]] }], { unit: 150, level: () => 0, free: () => true });
  assert.deepEqual([masts, spans, covers(1, 0.02, 5)], [[], [], false]);
});

/** All that the station draws, turned, as [kind, ...what it is given]. */
const drawnAt = (turn) => {
  const list = [];
  station("치겔아우", [0, 0], turn).draw(new Proxy({}, { get: (_, kind) => (...rest) => list.push([kind, ...rest]) }));
  return list;
};

test("the old station stays on its ground, keeps the tracks free and is called by its name", () => {
  const list = drawnAt(0);
  assert.ok(list.filter(([kind]) => kind === "sign").some((o) => String(o[6]).startsWith("치겔아우")));
  assert.ok(!list.some(([kind]) => kind === "car"), "cabs with horses, no cars");
  for (const [kind, ...rest] of list) {
    const places = kind === "ridge" ? rest[0] : [rest];
    for (const [x, y, z] of places) {
      assert.ok(Math.abs(x) <= 69 && z >= -12 && z <= 56, `${kind} at ${x}, ${z}`);
      const half = kind === "box" ? rest[5] / 2 : 0;
      assert.ok(Math.abs(z) - half > 3.4 || y > 5, `${kind} on the tracks at ${x}, ${y}, ${z}`);
    }
  }
});

test("a turned station is the same one, with those who sit in it", () => {
  const [a, b] = [drawnAt(0), drawnAt(Math.PI / 2)];
  assert.equal(a.length, b.length);
  assert.ok(a.some(([kind]) => kind === "seated"));
  a.forEach(([kind, x, y, z], i) => {
    if (kind === "ridge") return;
    assert.ok(Math.abs(b[i][1] - z) < 1e-9 && Math.abs(b[i][3] + x) < 1e-9 && b[i][2] === y, `${kind} ${i}`);
  });
});

test("tables stand on a floor, as what is low and stands on none is drawn down to the ground", () => {
  const list = drawnAt(0),
    floors = list.filter(([kind]) => kind === "paving");
  for (const [, x, , z] of list.filter(([kind]) => kind === "seated"))
    assert.ok(floors.some(([, a, , c, wide, , deep]) => Math.abs(x - a) < wide / 2 && Math.abs(z - c) < deep / 2), `a guest at ${x}, ${z}`);
});

test("each lantern of the old station lights the ground below it, also in a turned one", () => {
  for (const turn of [0, 1.1]) {
    const bulbs = drawnAt(turn).filter(([kind, , y, , wide, , , , , , lit]) => kind === "box" && lit && wide < 0.5 && y > 3).map(([, x, , z]) => [x, z]),
      { lamps } = station("치겔아우", [0, 0], turn);
    assert.equal(lamps.length, 16);
    for (const [x, z] of lamps) assert.ok(bulbs.some(([a, b]) => Math.hypot(a - x, b - z) < 0.01), `no lantern at ${x}, ${z}`);
  }
});
