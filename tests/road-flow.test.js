import test from "node:test";
import assert from "node:assert/strict";
import {
  alike, applyFlow, crossingDepth, decodeFlow, decodeWidths, encodeFlow, encodeWidths,
  isMajor, isRamp, isStreet, lanesEachWay, lanesOfOneWay, shouldered,
} from "#engine/road-flow.js";
test("what is known of a road survives its one letter", () => {
  const roads = [
    null,
    { oneway: 1, lanes: 0, bus: false },
    { oneway: -1, lanes: 1, bus: true },
    { oneway: 0, lanes: 8, bus: false },
  ];
  assert.deepEqual(decodeFlow(encodeFlow(roads)), roads);
  assert.equal(decodeFlow(encodeFlow([{ oneway: 1, lanes: 12, bus: true }]))[0].lanes, 8);
  const widths = [null, 2.4, 4.2, 5.6, 15.2, 15.4, 22, null, 40, 8.4, 14];
  assert.equal(decodeWidths(encodeWidths(widths)).length, widths.length, "none moves those after it");
  decodeWidths(encodeWidths(widths)).forEach((w, i) =>
    assert.ok(w === widths[i] || Math.abs(w - widths[i]) < 1e-9),
  );
});

test("traffic both ways has the lanes that are told, or as many as its width is made for", () => {
  const each = (w, lanes) => lanesEachWay({ w, flow: lanes === undefined ? undefined : { oneway: 0, lanes, bus: false } });
  assert.deepEqual([each(9), each(12), each(22)], [1, 2, 2], "nothing is told");
  assert.deepEqual([each(12, 0), each(9, 0)], [2, 1], "the number is not known");
  assert.deepEqual([each(12, 2), each(14, 4), each(22, 6), each(28, 8)], [1, 2, 3, 4]);
  assert.deepEqual([each(16.2, 6), each(14, 6), each(6, 4), each(4, 2)], [3, 2, 1, 1], "no lane is too narrow");
});

test("a road keeps its rank when its carriageway gets narrower", () => {
  const roads = [
    { kind: "secondary", w: 12 },
    { kind: "tertiary", w: 9 },
    { kind: "primary", w: 7 },
    { kind: "minor", w: 6 },
  ];
  const known = [
    { oneway: 1, lanes: 0, bus: false },
    { oneway: 1, lanes: 1, bus: true },
    { oneway: 1, lanes: 0, bus: false },
    null,
  ];
  const data = { count: 4, data: encodeFlow(known), widths: encodeWidths([8.4, 4.2, null, null]) };
  assert.equal(applyFlow(roads, { ...data, count: 5 }), false, "of another map");
  assert.equal(roads[0].w, 12);
  assert.equal(applyFlow(roads, data), true);
  const [street, bus, slip, minor] = roads;
  assert.ok(isMajor(street) && isMajor(bus) && isStreet(bus) && !isMajor(slip) && isRamp(slip));
  assert.ok(!isMajor(minor) && isStreet(minor) && !isRamp(minor));
  assert.deepEqual([lanesOfOneWay(street), lanesOfOneWay(bus)], [2, 1]);
  assert.ok(!alike(street, bus) && alike(street, { ...street, w: 9 }));
});

test("a street that narrows at its end is still the same street", () => {
  // The segments of a road carry it, and their own `w` is the one where they lie.
  const road = { kind: "tertiary", w: 9 },
    [whole, narrow] = [9, 4.6].map((w) => ({ kind: road.kind, w, road }));
  assert.ok(alike(whole, narrow) && isStreet(narrow) && isStreet({ ...narrow, major: false }));
  assert.equal(crossingDepth({ ...narrow, major: false }), crossingDepth({ ...whole, major: false }));
});

test("without data the width tells the class, as before", () => {
  assert.deepEqual([6, 7, 9, 12, 16].map((w) => isMajor({ w })), [false, false, true, true, true]);
  assert.deepEqual([6, 7, 9].map((w) => isRamp({ w })), [false, true, false]);
  const kinds = [["path", 2], ["minor", 6], ["tertiary", 9], ["secondary", 12], ["primary", 14]];
  assert.deepEqual(kinds.map(([kind, w]) => crossingDepth({ kind, w })), [2.6, 3.4, 4.2, 5, 5]);
  assert.deepEqual([12, 16].map((w) => lanesOfOneWay({ w })), [2, 3]);
});

test("motorways and their slip roads have shoulders, lanes of a yard have none", () => {
  const roads = [
    { kind: "motorway", w: 15 }, { kind: "motorway", w: 7, ramp: true }, { kind: "primary", w: 7, ramp: true },
    { kind: "primary", w: 14 }, { kind: "service", w: 4 }, { kind: "service", w: 7, ramp: true },
  ];
  assert.deepEqual(roads.map(shouldered), [true, true, true, false, false, false]);
});

test("a street may have a width of its own without marked lanes", () => {
  const roads = [{ kind: "minor", w: 6 }, { kind: "minor", w: 6 }];
  applyFlow(roads, { count: 2, data: encodeFlow([null, null]), widths: encodeWidths([7.2, null]) });
  assert.deepEqual(roads.map(({ w }) => w), [7.2, 6]);
  assert.ok(!isRamp(roads[0]) && !isMajor(roads[0]));
});
