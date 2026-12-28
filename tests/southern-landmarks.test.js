// The churches, mills and towers of a warm coast, which once had the spires and pointed hats of the north.
import assert from "node:assert/strict";
import test from "node:test";
import { complete } from "#maker/town.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example, plain } from "./examples.mjs";

registerTown(example("portolume")); // the last one wins
const { landmarkSites } = await import("#engine/european-landmarks.js"),
  { LANDMARKS, outlineOf } = await import("#engine/landmark-kinds.js"),
  { gap, inside } = await import("#maker/geometry.mjs");
const SLATE = 0x484f57;
/** What a model draws, as { kind, args } in metres around its place. */
function drawn(site) {
  const list = [],
    pen = new Proxy({}, { get: (_, kind) => (...args) => list.push({ kind, args }) });
  site.draw(pen);
  return list;
}

test("models of the south stay on their ground, light it from lanterns that are there, and have no slate", () => {
  for (const kind of ["church", "chapel", "windmill", "ruin", "castle"]) for (const turn of [0, 90, 200]) {
    const landmark = { kind, x: 30, z: -20, turn, look: LANDMARKS[kind].south },
      [site] = landmarkSites([landmark]),
      list = drawn(site),
      outline = outlineOf(landmark, 0.6);
    assert.ok(list.length > 40, `${kind}: ${list.length}`);
    for (const { kind: part, args } of list) {
      assert.ok(args.flat(3).every((n) => typeof n !== "number" || Number.isFinite(n)), `${kind}: ${part} ${args}`);
      assert.ok(!args.includes(SLATE), `${kind}: ${part} of slate`);
      // To its corners, or as far as a round thing reaches.
      const [x, , z, w, h, d] = args,
        yaw = part === "roof" ? args[7]?.yaw ?? 0 : args[7] ?? 0,
        r = part === "cylinder" ? Math.max(w, h) : w,
        places = part === "ridge" ? args[0].map(([u, , v]) => [u, v])
          : ["box", "beam", "roof", "paving"].includes(part) ? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [x + (i * w * Math.cos(yaw) + k * d * Math.sin(yaw)) / 2, z + (k * d * Math.cos(yaw) - i * w * Math.sin(yaw)) / 2])
          : ["cylinder", "tree", "shrub"].includes(part) ? [[x - r, z], [x + r, z], [x, z - r], [x, z + r]] : [[x, z]];
      for (const [u, v] of places) assert.ok(inside(outline, [u + 30, v - 20]), `${kind} turned by ${turn}: ${part} at ${u}, ${v}`);
    }
    const heads = list.filter(({ kind: part, args: [, y, , w, , , , , , lit] }) => part === "box" && lit === true && w === 0.34 && Math.abs(y - 3.6) < 0.5);
    assert.equal(heads.length, site.lamps.length, kind);
    for (const q of site.lamps) assert.ok(heads.some(({ args: [x, , z] }) => gap([x, z], q) < 0.1), `${kind}: light without a lantern`);
  }
});

test("a church in the south has a bell tower, whatever look of the north the plan asked for, and none in the north has by chance", () => {
  const streets = [{ kind: "minor", straight: true, p: [[-150, 0], [150, 0]] }],
    lookOf = (look, more, x = 50) => complete(plain({ theme: "european", grid: true, zoneAt: () => "cottage", streets, landmarks: [{ kind: "church", x, z: 50, ...(look && { look }) }], ...more })).landmarks[0].look;
  for (const [told, is] of [[undefined, "campanile"], ["spire", "campanile"], ["onion", "campanile"], ["stone", "stone"], ["campanile", "campanile"]]) assert.equal(lookOf(told, { south: true }), is);
  for (const look of LANDMARKS.church.look) assert.equal(lookOf(look), look);
  assert.deepEqual([...new Set(Array.from({ length: 9 }, (_, i) => lookOf(undefined, {}, 40 + i)))].sort(), ["onion", "spire", "stone"]);
});
