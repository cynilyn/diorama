// A lesser street between fields is a farm track without pavements, and one before houses stays a street.
import assert from "node:assert/strict";
import test from "node:test";
import { farmLanes } from "#maker/farm-lanes.mjs";
import { gap, lengthOf, rectangle, toLine } from "#maker/geometry.mjs";
import { layOut } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

const town = { zoneAt: ([x]) => (x > 0 ? "farm" : "villa"), built: [], size: 400 },
  lane = { kind: "minor", w: 6, name: "들길", p: [[-200, 0], [0, 0], [200, 0]] },
  kinds = (streets) => streets.map(({ kind }) => kind);

test("a street is cut where it leaves the houses, and none of it is lost", () => {
  const cut = farmLanes([lane], town);
  assert.deepEqual(kinds(cut), ["minor", "service"]);
  assert.ok(cut[1].w < 5 && cut[1].name === "들길");
  assert.deepEqual(cut[0].p.at(-1), cut[1].p[0]);
  assert.ok(Math.abs(cut.reduce((sum, { p }) => sum + lengthOf(p), 0) - 400) < 0.01);
  assert.ok(cut[1].p[0][0] >= -5 && cut[1].p[0][0] < 25, `${cut[1].p[0]}`);
  // The other way round, and with fields at both ends.
  assert.deepEqual(kinds(farmLanes([{ ...lane, p: lane.p.toReversed() }], town)), ["service", "minor"]);
  assert.deepEqual(kinds(farmLanes([lane], { ...town, zoneAt: ([x]) => (Math.abs(x) < 60 ? "old" : "wood") })), ["service", "minor", "service"]);
  assert.deepEqual(kinds(farmLanes([lane], { ...town, zoneAt: () => "farm" })), ["service"]);
});

test("main streets, bridges, wide ones and those of estates stay what they are", () => {
  for (const more of [{ kind: "tertiary", w: 9 }, { w: 8 }, { over: true }, { inner: true }, { lanes: 2 }]) {
    const street = { ...lane, ...more };
    assert.deepEqual(farmLanes([street], { ...town, zoneAt: () => "farm" }), [street]);
  }
});

test("houses on one side are enough for a pavement, and a short gap between them is no track", () => {
  assert.deepEqual(kinds(farmLanes([lane], { ...town, zoneAt: ([, z]) => (z > 0 ? "farm" : "villa") })), ["minor"]);
  assert.deepEqual(kinds(farmLanes([lane], { ...town, zoneAt: ([x]) => (Math.abs(x) < 15 ? "farm" : "villa") })), ["minor"]);
  // A school among the fields.
  assert.deepEqual(kinds(farmLanes([lane], { ...town, zoneAt: () => "farm", built: [rectangle(0, 40, 80, 60)] })), ["service", "minor", "service"]);
});

test("the pavement ends at a junction, if one is close", () => {
  const across = { kind: "tertiary", w: 9, p: [[-6, -100], [-6, 0], [-6, 100]] },
    met = { ...lane, p: [[-200, 0], [-6, 0], [200, 0]] },
    [, first, track] = farmLanes([across, met], town);
  assert.deepEqual([first.kind, track.kind], ["minor", "service"]);
  assert.ok(gap(track.p[0], [-6, 0]) < 0.01, `${track.p[0]}`);
});

test("a town has them by itself", () => {
  const { streets } = layOut(plain({ size: 500, zoneAt: ([x]) => (x > 40 ? "farm" : "villa"), streets: [{ kind: "secondary", lanes: 4, w: 14, p: [[-250, 0], [250, 0]] }, { kind: "minor", p: [[-250, 90], [250, 90]] }] })),
    tracks = streets.filter(({ track }) => track);
  assert.equal(tracks.length, 1);
  assert.ok(tracks[0].p.every(([x]) => x > 30) && tracks[0].kind === "service");
});

test("a street with the stairs of a station or a petrol station stays one", () => {
  const given = { size: 500, zoneAt: ([x, z]) => (Math.max(Math.abs(x), Math.abs(z)) < 80 ? "village" : "farm"), streets: [{ kind: "tertiary", p: [[-250, 0], [250, 0]] }, { kind: "minor", p: [[0, -250], [0, 250]] }] },
    at = (more, q) => layOut(plain({ ...given, ...more })).streets.filter(({ p }) => p.some((a, i) => i && toLine([p[i - 1], a], q).d < 0.5)).map(({ kind }) => kind);
  assert.deepEqual(at({}, [0, 170]), ["service"]);
  assert.deepEqual(at({ subways: [{ name: "들판", x: 12, z: 170 }] }, [0, 170]), ["minor"]);
  assert.deepEqual(at({ fuel: [[24, 170]] }, [0, 170]), ["minor"]);
  assert.deepEqual(at({ subways: [{ name: "들판", x: 12, z: 170 }] }, [0, -170]), ["service"]);
});
