// Korean towns, those like Hong Kong and old European ones are made by the same rules from zones of their own.
import test from "node:test";
import assert from "node:assert/strict";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

const all = (zone, more = {}) => plain({ zoneAt: () => zone, ...more });

test("a town has one style, and it is a Korean one if the plan does not tell", () => {
  for (const theme of ["korean", "european"]) assert.throws(() => complete(all("villa", { theme, cityStyle: "hong-kong" })), /`cityStyle` or a `theme`, not both/);
  assert.throws(() => complete(all("villa", { theme: "roman" })), /"korean" or "european", not "roman"/);
  const { config: { theme, ...config }, ...files } = filesOf(all("villa", { theme: "korean" })),
    { config: usual, ...others } = filesOf(all("villa"));
  assert.equal(theme, "korean");
  assert.deepEqual([JSON.stringify(config), files], [JSON.stringify(usual), others]);
});

test("the houses of a European town are for a European town, and whoever takes them elsewhere is told what there is", () => {
  for (const zone of ["burgher", "row", "cottage"]) {
    assert.ok(layOut(all(zone, { theme: "european" })).buildings.length > 10, zone);
    for (const more of [{}, { theme: "korean" }, { cityStyle: "hong-kong" }])
      assert.throws(() => layOut(all(zone, more)), ({ message }) => message.includes(`"${zone}"`) && message.includes("villa") && !/burgher|cottage/.test(message.split("The zones are")[1]), zone);
  }
  for (const more of [{}, { theme: "european" }, { cityStyle: "hong-kong" }]) assert.ok(layOut(all("meadow", more)).areas.every(({ kind }) => kind === "grass"), "grass grows everywhere");
});

test("a cottage has four walls below its steep roof, while a Korean house may have a corner cut out", () => {
  const corners = (zone, more) => layOut(all(zone, more)).buildings.map(({ p }) => p.length);
  assert.ok(corners("cottage", { theme: "european" }).every((n) => n === 4));
  assert.ok(corners("villa").some((n) => n > 4));
});
