// Where street lamps stand, on made up roads.
import test from "node:test";
import assert from "node:assert/strict";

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
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { LAMP_LIMIT, placeLamps } = await import("#engine/street-lamps.js");
const METRES = 150;
const none = { stops: [], lights: [], nodes: { stops: [], crossings: [], signals: [] } };
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) * METRES;

/** Lamps on roads given in metres, in a chunk of 600 m around 0, 0. */
function lampsOn(roads, { compact = false, ...fixtures } = {}) {
  const own = roads.map(([kind, w, points, bridge = false]) => ({
    kind, w, bridge, p: points.map((q) => q.map((n) => n / METRES)),
  }));
  const flat = createStreetIndex({ roads: own, buildings: [] }, () => 0);
  return placeLamps(flat, { x: -2, z: -2, roads: own }, [4, 4], { ...none, ...fixtures }, compact)
    .map((o) => ({ ...o, mx: o.x * METRES, mz: o.z * METRES }));
}
const straight = [[-280, 0], [280, 0]];

test("lamps stand on alternate sides of a main road and reach over it", () => {
  const lamps = lampsOn([["secondary", 12, straight]]);
  assert.ok(lamps.length >= 15 && lamps.length <= 18, `${lamps.length} lamps`);
  lamps.forEach((o, i) => {
    assert.ok(Math.abs(Math.abs(o.mz) - 6.8) < 1e-6, "in line with the trees at the kerb");
    assert.equal(Math.sign(o.fz), -Math.sign(o.mz), "faces the road");
    const head = o.head[1] * METRES;
    assert.ok(Math.abs(head) < 6 && Math.abs(head) > 3, "the head hangs over the edge of the road");
    if (i) {
      assert.ok(Math.abs(o.mx - lamps[i - 1].mx - 32) < 1e-6);
      assert.notEqual(Math.sign(o.mz), Math.sign(lamps[i - 1].mz));
    }
  });
  const few = lampsOn([["secondary", 12, straight]], { compact: true });
  assert.ok(few.length > 0 && few.length <= Math.ceil(lamps.length / 2));
});

test("only main roads on the ground get lamps", () => {
  for (const [kind, w] of [["motorway", 16], ["primary", 7], ["minor", 6], ["service", 4], ["rail", 5], ["path", 2]])
    assert.equal(lampsOn([[kind, w, straight]]).length, 0, `${kind} ${w}`);
  assert.equal(lampsOn([["primary", 14, straight, true]]).length, 0, "bridge");
});

test("the median of a divided road stays free", () => {
  const lamps = lampsOn([
    ["primary", 14, [[-280, 10], [280, 10]]],
    ["primary", 14, [[280, -10], [-280, -10]]],
  ]);
  assert.ok(lamps.length > 20);
  for (const { mz } of lamps) assert.ok(Math.abs(mz) > 17, `a lamp at ${mz}`);
});

test("lamps step aside for crossings, stops, lights, side streets and paths", () => {
  const road = ["secondary", 12, straight],
    plain = lampsOn([road]),
    { mx, mz, x, z } = plain[8];
  const nodes = (own) => ({ ...none.nodes, ...own });
  const crossing = lampsOn([road], { nodes: nodes({ crossings: [[x, 0]] }) });
  assert.ok(crossing.every((o) => Math.abs(o.mx - mx) >= 5));
  const stop = { x, z, ex: 1, ez: 0, fx: 0, fz: 1, size: { along: 4.2, across: 1.35 } };
  const beside = lampsOn([road], { stops: [stop] });
  assert.ok(beside.every((o) => Math.sign(o.mz) !== Math.sign(mz) || Math.abs(o.mx - mx) >= 6.7));
  assert.ok(lampsOn([road], { lights: [{ x, z }] }).every((o) => apart(o, { x, z }) >= 4));
  const drives = (u, v, metres) => Math.abs(u - x) * METRES < 3 + metres && v * z > 0; // over the pavement
  assert.ok(lampsOn([road], { drives }).every((o) => o.mz * mz < 0 || Math.abs(o.mx - mx) >= 3.5));
  for (const [kind, w, room] of [["tertiary", 9, 7.5], ["service", 4, 2.7], ["path", 2, 1.5]]) {
    const cut = lampsOn([road, [kind, w, [[mx, -100], [mx, 100]]]]);
    for (const o of cut)
      if (Math.abs(o.mz) < 8) assert.ok(Math.abs(o.mx - mx) >= room - 1e-6, `${kind} at ${o.mx - mx}`);
  }
});

test("a crowded chunk gets longer gaps everywhere", () => {
  const roads = Array.from({ length: 14 }, (_, i) => ["tertiary", 9, [[-280, i * 40 - 260], [280, i * 40 - 260]]]);
  for (const compact of [false, true]) {
    const lamps = lampsOn(roads, { compact });
    const most = LAMP_LIMIT[compact ? "compact" : "desktop"];
    assert.ok(lamps.length <= most && lamps.length > most * 0.6, `${lamps.length} of ${most}`);
    for (const half of [lamps.filter((o) => o.mz < 0), lamps.filter((o) => o.mz > 0)])
      assert.ok(half.length > lamps.length * 0.3, "one half stays dark");
  }
});
