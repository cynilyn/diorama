// Within the nets of a driving range lies turf, whatever the quarter around it is for.
import assert from "node:assert/strict";
import test from "node:test";
import { inside, rectangle } from "#maker/geometry.mjs";
import { filesOf } from "#maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { folderWith, plain } from "./examples.mjs";

const ring = rectangle(75, 75, 40, 90),
  metres = (p) => p.map(([x, z]) => [x * 150, z * 150]);
registerTown(folderWith(filesOf(plain({ zoneAt: ([x]) => (x > 0 ? "farm" : "villa"), ranges: [ring] }))));
const { loadRegion } = await import("#engine/region.js");

test("the turf of a range is laid over the fields that it stands in", () => {
  const { areas } = loadRegion(),
    at = (q) => areas.findLast(({ rings }) => inside(metres(rings[0]), q))?.kind;
  for (const q of [[75, 75], [60, 40], [90, 110]]) assert.equal(at(q), "grass", `${q}`);
  assert.equal(at([120, 75]), "farmland");
});
