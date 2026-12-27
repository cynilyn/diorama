// The trees of woods and parks, which grow by chance, keep off what the engine laid there before.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

test("no tree of a wood stands in a yard, on a way or in a pole, and no lorry on the green shore", async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [fileURLToPath(new URL("woods.mjs", import.meta.url)), "noeulpo"]),
    { trees, strolls, wrong } = JSON.parse(stdout);
  assert.ok(trees > 300 && strolls > 100, `${trees} trees, ${strolls} places of ways`);
  assert.deepEqual(wrong, { yard: [], pole: [], stroll: [], goods: [] });
});
