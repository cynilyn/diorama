// npm test: writes the maps of the example towns and runs all tests on them, several files at once.
//   node tests/run.mjs [part of the path of a file …]
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { example, helpers, names } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { writeMap } from "../skills/town-diorama/tools/build.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  wanted = process.argv.slice(2),
  sets = [["tests", "setup"], ["tests/wide", "wide-town"], ["tests/large", "large-town"]].map(([folder, setup]) => ({
    setup,
    files: readdirSync(root + folder).filter((file) => file.endsWith(".test.js")).map((file) => `${folder}/${file}`),
  }));
// To run nothing must not look like success.
const unknown = wanted.filter((part) => !sets.some(({ files }) => files.some((file) => file.includes(part))));
if (unknown.length) {
  console.error(`No test is called ${unknown.join(", ")}.`);
  process.exit(1);
}
for (const name of [...names, ...helpers]) {
  registerTown(example(name));
  const { faults } = await writeMap(example(name));
  if (faults.length) console.log(`${name}:\n${faults.map((text) => `- ${text}`).join("\n")}`);
}
let failed = 0;
for (const { setup, files: all } of sets) {
  const files = all.filter((file) => !wanted.length || wanted.some((part) => file.includes(part)));
  if (!files.length) continue;
  const { status } = spawnSync(process.execPath, ["--import", `./tests/${setup}.mjs`, "--test", "--test-reporter=dot", ...files], { cwd: root, stdio: "inherit" });
  failed ||= status ?? 1; // null if it was stopped
}
process.exitCode = failed;
