// The days of a market on a square, and the season in which a page opens.
import assert from "node:assert/strict";
import test from "node:test";
import { complete, filesOf } from "#maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example, plain } from "./examples.mjs";

registerTown(example("markenau")); // the last one wins
const { furnish } = await import("#engine/european-landmarks.js");
const streets = [[-40, -32, 40, 32]].map(([x0, z0, x1, z1]) => ({ kind: "minor", straight: true, p: [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]] })),
  town = (look, more) => plain({ theme: "european", grid: true, zoneAt: () => "burgher", streets, landmarks: [{ kind: "square", x: 0, z: 0, ...(look && { look }) }], ...more }),
  configOf = (...all) => filesOf(complete(town(...all))).config;

test("a market has more stalls than a square on other days, keeps the fountain and the tram free, and overlaps nothing", () => {
  const count = (o, kind) => furnish(o).filter((thing) => thing.kind === kind).length,
    tram = Array.from({ length: 60 }, (_, i) => [-45 + i * 1.5, 0.5]);
  for (const look of ["market", "harvest", "christmas"]) {
    assert.ok(count({ wide: 53, deep: 41, look }, "stall") >= 14, `${look}: ${count({ wide: 53, deep: 41, look }, "stall")}`);
    assert.equal(count({ wide: 53, deep: 41, look }, "cab"), 0, "no cab waits among stalls");
    for (const [wide, deep] of [[18, 18], [26, 20], [53, 41], [90, 90]]) for (const line of [[], tram]) {
      const things = furnish({ wide, deep, tram: line, look });
      for (const [i, { kind, at }] of things.entries()) {
        assert.ok(Math.abs(at[0]) < wide / 2 && Math.abs(at[1]) < deep / 2, `${kind} beyond the square`);
        assert.ok(kind === "lamps" || Math.hypot(...at) > 5, `${kind} in the fountain`);
        if (kind !== "lamps") assert.ok(line.every((q) => Math.hypot(q[0] - at[0], q[1] - at[1]) > 2.6), `${kind} on the rails`);
        if (kind === "stall") for (const other of things.slice(0, i)) if (other.kind === "stall") assert.ok(Math.hypot(at[0] - other.at[0], at[1] - other.at[1]) > 3.3, "a stall in another");
      }
    }
  }
  assert.ok(count({ wide: 53, deep: 41, look: "harvest" }, "heap") > 1 && count({ wide: 53, deep: 41, look: "harvest" }, "cider") > 1);
  assert.equal(count({ wide: 53, deep: 41, look: "christmas" }, "fir"), 1);
});

test("stalls look at a lane or at the fountain, and never away from all", () => {
  for (const look of ["market", "christmas"]) for (const [wide, deep] of [[30, 24], [40, 30], [53, 41], [60, 50], [90, 60]]) {
    const looks = furnish({ wide, deep, look }).filter(({ kind }) => kind === "stall").map(({ at, draw }) => {
      const yaws = [];
      draw(new Proxy({}, { get: (_, part) => (...args) => part === "person" && yaws.push(args[3]) }));
      return { z: at[1], out: Math.cos(yaws[0]) };
    });
    for (const side of [-1, 1]) {
      const far = Math.max(...looks.map(({ z }) => z * side));
      assert.ok(looks.filter(({ z }) => z * side > far - 1).every(({ out }) => out * side < 0), `${look} on ${wide} by ${deep} m: the last row in the ${side < 0 ? "north" : "south"}`);
    }
  }
});

test("a fir finds its place on a small square, and no cord hangs across a tram", () => {
  const across = Array.from({ length: 80 }, (_, i) => [-13, -60 + i * 1.5]),
    has = (o, kind) => furnish({ ...o, look: "christmas" }).filter((thing) => thing.kind === kind).length;
  for (const [wide, deep] of [[24, 20], [30, 24], [40, 30], [90, 90]]) assert.equal(has({ wide, deep }, "fir"), 1, `${wide} by ${deep}`);
  assert.equal(has({ wide: 53, deep: 41, tram: across }, "fir"), 1);
  assert.ok(has({ wide: 53, deep: 41 }, "lamps") > 1);
  assert.equal(has({ wide: 53, deep: 41, tram: across }, "lamps"), 0);
});

test("no square has a market by chance, and the page opens in the season of its market or of its plan", () => {
  for (const seed of [1, 2, 3, 4]) assert.equal(complete(town(undefined, { seed })).landmarks[0].look, undefined);
  assert.equal(configOf("harvest").landmarks[0].look, "harvest");
  for (const [look, season, is] of [[undefined, undefined, undefined], ["market", undefined, undefined], ["harvest", undefined, "autumn"], ["christmas", undefined, "winter"], ["christmas", "summer", undefined], [undefined, "spring", "spring"]])
    assert.equal(configOf(look, season && { season }).season, is, `${look} ${season}`);
  assert.deepEqual((({ season, weather }) => [season, weather])(configOf(undefined, { weather: "snow" })), ["winter", "snow"]);
  assert.ok(!("weather" in configOf(undefined, { weather: "clear" })));
  assert.throws(() => complete(town(undefined, { weather: "snow", season: "autumn" })), /Snow falls in winter alone.*"autumn"/);
  assert.throws(() => complete(town(undefined, { weather: "fog" })), /`weather`.*"snow".*"fog"/);
  assert.throws(() => complete(town(undefined, { season: "fall" })), /`season`.*"autumn".*"fall"/);
  assert.throws(() => complete(town("fair")), /"fair" is no look of a square.*"harvest"/);
});
