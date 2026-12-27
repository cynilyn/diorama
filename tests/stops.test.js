// Where the maker lets buses stop, in small towns and in the examples.
import assert from "node:assert/strict";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { AFTER, BEFORE, lightsOf, settleStops } from "#maker/stops.mjs";
import { faultsOf } from "#maker/faults.mjs";
import { gap, toLine } from "#maker/geometry.mjs";
import { complete, layOut } from "#maker/town.mjs";
import { example, names } from "./examples.mjs";

const plain = (more) => complete({ id: "a", title: "가", size: 600, seed: 1, height: () => 1, zoneAt: () => null, ...more });
const main = { kind: "secondary", lanes: 2, w: 12 },
  east = { ...main, p: [[-300, 0], [300, 0]] },
  cross = (x) => ({ ...main, p: [[x, -300], [x, 300]] });
const settle = (plan) => settleStops(plan, layOut(plan).streets, lightsOf(plan).signals);

test("a stop right before the lights moves back, and one right behind them moves on, on its own side", () => {
  // South of a street that runs east, cars drive east.
  const [before, behind, north] = settle(plain({ streets: [east, cross(0)], stops: [[-22, 9], [22, 9], [22, -9]] }));
  assert.ok(before[0] < -BEFORE && before[0] > -BEFORE - 2 && Math.abs(before[1] - 7) < 1e-6, `${before}`);
  assert.ok(behind[0] > AFTER && behind[0] < AFTER + 2 && Math.abs(behind[1] - 7) < 1e-6, `${behind}`);
  assert.ok(north[0] > BEFORE && north[0] < BEFORE + 2 && Math.abs(north[1] + 7) < 1e-6, `${north}`);
});

test("a line drawn the other way makes no difference", () => {
  const turned = { ...east, p: east.p.toReversed() },
    stops = [[-22, 9], [22, 9], [22, -9]],
    [a, b] = [east, turned].map((street) => settle(plain({ streets: [street, cross(0)], stops })));
  a.forEach((q, i) => assert.ok(gap(q, b[i]) < 1.01, `${q} and ${b[i]}`));
});

test("a stop in a good place stays, and one at a lane, a stream or another stop steps aside", () => {
  const lane = { kind: "minor", p: [[-150, 0], [-150, 120]] },
    stream = { kind: "stream", p: [[150, -300], [150, 300]] },
    [good, atLane, atStream, second] = settle(plain({ streets: [east, cross(0), lane], streams: [stream], stops: [[-90, 9], [-148, 9], [150, 9], [-130, 9]] }));
  assert.deepEqual(good, [-90, 9]);
  assert.ok(Math.abs(atLane[0] + 150) > 11 && Math.abs(atLane[0] + 150) < 20, `${atLane}`);
  assert.ok(Math.abs(atStream[0] - 150) > 9 && Math.abs(atStream[0] - 150) < 30, `${atStream}`);
  assert.ok([good, atLane].every((q) => gap(q, second) >= 59), `${second}`);
});

test("where the lights are too close to each other a stop goes to the next stretch, or is a fault", () => {
  const near = plain({ streets: [east, cross(-30), cross(30)], stops: [[0, 9]] }),
    [moved] = settle(near);
  assert.ok(moved[0] > 30 + AFTER || moved[0] < -30 - BEFORE, `${moved}`);
  const row = plain({ streets: [east, ...[-240, -160, -80, 0, 80, 160, 240].map(cross)], stops: [[-10, 9]] });
  assert.deepEqual(settle(row), [null]);
  assert.match(faultsOf(row, layOut(row)).join("\n"), /bus stop at \[-10, 9\] finds no place/);
});

test("the stops of the examples keep their distance, and those who wait stand beside their own street", async () => {
  let count = 0;
  for (const name of names) {
    const plan = complete((await import(pathToFileURL(`${example(name)}plan.mjs`).href)).plan),
      { streets } = layOut(plan),
      { signals } = lightsOf(plan),
      settled = settleStops(plan, streets, signals);
    settled.forEach((q, i) => {
      assert.ok(q, `${name}: no place for ${plan.stops[i]}`);
      count++;
      for (const lit of signals) assert.ok(gap(q, lit) > AFTER, `${name}: ${q} is at the lights`);
      assert.ok(streets.some(({ p, w }) => Math.abs(toLine(p, q).d - w / 2) < 6), `${name}: ${q} is off the street`);
    });
  }
  assert.ok(count >= 11);
});
