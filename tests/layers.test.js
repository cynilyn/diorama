// What a plan lays over the ground of a zone is painted after it.
import assert from "node:assert/strict";
import test from "node:test";
import { filesOf } from "../skills/town-diorama/maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { folderWith, plain } from "./examples.mjs";

const square = [[30, 30], [120, 30], [120, 120], [30, 120]];
registerTown(folderWith(filesOf(plain({ zoneAt: () => "wood", areas: [{ kind: "grass", ring: square }], pitches: [[75, 75, "soccer", 40, 25, 0]] }))));
const { loadRegion } = await import("#engine/region.js");

test("a clearing is painted over its wood, and a pitch over the clearing", () => {
  const kinds = loadRegion().areas.map(({ kind }) => kind);
  assert.ok(kinds.lastIndexOf("wood") < kinds.lastIndexOf("grass") && kinds.lastIndexOf("grass") < kinds.lastIndexOf("pitch"), kinds.join());
});
