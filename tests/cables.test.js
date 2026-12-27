// A cable car over a quarter: the rules leave out the houses that its cabins would hit.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf } from "../skills/town-diorama/maker/faults.mjs";
import { between, rectangle } from "../skills/town-diorama/maker/geometry.mjs";
import { complete, layOut } from "../skills/town-diorama/maker/town.mjs";
import { plain } from "./examples.mjs";

const cable = [[-120, 75], [-60, 75], [60, 75], [120, 75]],
  told = (plan) => faultsOf(complete(plan), layOut(plan)).filter((text) => /cable car/.test(text));

test("no house of the rules stands where the cabins come down", () => {
  const plan = plain({ cableCars: [{ p: cable }] }),
    houses = (town) => layOut(town).buildings.filter(({ p }) => between(cable, p) < 4).length;
  assert.deepEqual(told(plan), []);
  assert.ok(houses(plan) > 0, "those below the high part stay");
  assert.ok(houses(plain()) > houses(plan));
});

test("its stations may stand on ground that a site keeps free, but not on that of a hall", () => {
  const at = rectangle(-120, 75, 30, 24),
    site = (buildings) => plain({ cableCars: [{ p: cable }], sites: [{ keep: at, buildings }] });
  assert.deepEqual(told(site([])), []);
  assert.match(told(site([{ p: rectangle(-128, 82, 8, 6), h: 4, type: 0 }])).join(), /station of a cable car .* lies on the `keep`/);
});
