// The bridges of walks in a European town, as the engine draws them: over a brook, and over a drain, which has no others.
import assert from "node:assert/strict";
import test from "node:test";
import { filesOf } from "#maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { folderWith } from "./examples.mjs";
import { plan } from "./towns/klosterau/plan.mjs";

// Another drain, and a lane between it and the brook.
const more = {
  ...plan,
  streams: [...plan.streams, { kind: "drain", p: [[-175, -110], [-175, 200]], straight: true }],
  streets: [...plan.streets, { kind: "minor", p: [[-163.5, 20], [-163.5, 150]] }],
};
registerTown(folderWith(filesOf(more)));
const { loadRegion, regionGround } = await import("#engine/region.js"),
  { deckLevels } = await import("#engine/walk-path.js");

test("bridges of walks come down to the ground at both ends", () => {
  const over = loadRegion().roads.filter(({ kind, bridge }) => kind === "path" && bridge);
  assert.equal(over.length, 3, "one over the brook and one over each drain");
  for (const road of over) {
    const levels = deckLevels(road, regionGround);
    assert.ok(levels, "it has a deck");
    for (const i of [0, levels.length - 1]) {
      const high = ((levels[i] - regionGround(...road.p[i])) * 150) / 1.65;
      assert.ok(high > -0.05 && high < 0.2, `${high.toFixed(2)} m above the ground at ${road.p[i].map((n) => Math.round(n * 150))}`);
    }
  }
});
