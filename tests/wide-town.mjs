// Loaded before the tests in wide/, see run.mjs: "#town/…" is an empty map of 12 x 12 km in
// chunks of 1.5 km. Their courts, parks and schools lie far apart in one chunk, which those of
// a town of the maker, 150 m wide at most, have no room for.
import { folderWith } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { filesOf } from "../skills/town-diorama/maker/town.mjs";

const files = filesOf({
  id: "wide", title: "넓은 들", size: 300, seed: 1, height: () => 0, zoneAt: () => "farm",
  streets: [{ kind: "minor", p: [[-150, 0], [150, 0]] }],
});
const nothing = { count: 0, data: "" },
  [cols, rows] = [81, 81];
Object.assign(files.region, {
  bounds: [-40, 40, -40, 40],
  chunks: [8, 8],
  areas: nothing, roads: nothing, streams: nothing, buildings: nothing,
  terrain: { cols, rows, spacing: 1, low: 0, high: 0, data: Buffer.alloc(cols * rows * 2).toString("base64") },
});
files["road-flow"] = { count: 0, data: "", widths: "" };
files.streets = { stops: [], crossings: [], signals: [] };

registerTown(folderWith(files));
