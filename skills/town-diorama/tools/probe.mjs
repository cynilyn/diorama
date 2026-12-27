// What a plan tells about places, to see why something looks as it does:
//   node tools/probe.mjs <folder with plan.mjs> x,z [x,z …]
// Prints the height of the ground, with and without the beds of streams, the zone, and the closest
// street and building. Places are in metres from the middle of the town, as in the plan.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { registerTown, townFolder } from "./town-files.mjs";

async function main() {
  const [folder, ...places] = process.argv.slice(2),
    town = townFolder(folder);
  const at = places.map((text) => {
    const q = text.split(",").map(Number);
    if (q.length !== 2 || !q.every(Number.isFinite)) throw new Error(`Not a place such as 12,-40: ${text}`);
    return q;
  });
  if (!at.length) throw new Error("Tell at least one place, such as 12,-40.");
  registerTown(town);
  const { plan } = await import(pathToFileURL(join(town, "plan.mjs")).href),
    { complete, heightOf, layOut } = await import("../maker/town.mjs"),
    { inside, toLine } = await import("../maker/geometry.mjs"),
    { streamOf } = await import("../maker/water.mjs");
  const all = complete(plan),
    { streets, buildings, areas } = layOut(plan),
    streams = all.streams.map(streamOf),
    ground = heightOf(all);
  for (const q of at) {
    const [h, dug] = [all.height(q), ground(q)],
      zone = all.zoneAt(q),
      water = inside(all.sea, q) ? "in the sea" : streams.some(({ p, w }) => toLine(p, q).d < w / 2) ? "in a stream" : "",
      blocks = [...new Set(areas.filter(({ ring, zone: own }) => own && (inside(ring, q) || toLine(ring, q, true).d < 0.5)).map((area) => area.zone))],
      street = streets.map(({ kind, p }) => ({ kind, d: toLine(p, q).d })).sort((a, b) => a.d - b.d)[0],
      house = buildings.map(({ p, h }) => ({ h, d: inside(p, q) ? 0 : toLine(p, q, true).d })).sort((a, b) => a.d - b.d)[0];
    console.log([
      `[${q.join(", ")}]`,
      `${h.toFixed(1)} m high${dug < h - 0.05 ? `, ${dug.toFixed(1)} m in the bed of a stream` : ""}`,
      water || `${zone ? `zone "${zone}"` : "no zone"}${blocks.length > 1 ? `, on the line between "${blocks.join('" and "')}"` : blocks.length && blocks[0] !== zone ? `, but its block is "${blocks[0]}"` : ""}`,
      street && `${street.d.toFixed(1)} m to the middle of a street (${street.kind})`,
      house && (house.d ? `${house.d.toFixed(1)} m to a building` : `in a building ${house.h} m high`),
    ].filter(Boolean).join("; "));
  }
}
await main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
