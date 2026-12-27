// Builds the towns of a measurement again, from the same plans and with the skill as it is now:
//   node bench/again.mjs <folder of the runs> <new folder>
// Then judge.mjs looks at the new folder. A model makes another town each time, so that marks sway by themselves;
// here only the skill is another one. score.mjs has to have counted the first folder.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const skill = fileURLToPath(new URL("../skills/town-diorama", import.meta.url)),
  [from, to] = process.argv.slice(2).map((folder) => resolve(folder)),
  code = /\.(mjs|js)$/,
  list = [];
if (!to || from === to) throw new Error("node bench/again.mjs <folder of the runs> <new folder>");
for (const { name, order, model, town: own, page, what } of JSON.parse(readFileSync(join(from, "scores.json"), "utf8"))) {
  if (!page) continue;
  const town = join(to, name);
  mkdirSync(town, { recursive: true });
  for (const file of readdirSync(own)) if (code.test(file) || file === "models") cpSync(join(own, file), join(town, file), { recursive: true });
  // They name the copy of the skill that they were made with, which was called diorama until 2026-12-27.
  for (const file of readdirSync(town)) if (code.test(file)) {
    const text = readFileSync(join(town, file), "utf8");
    writeFileSync(join(town, file), text.replace(/"[^"]*skills\/(?:town-)?diorama\/maker\//g, '"#maker/').replace(/"[^"]*\.(claude|agents)\/skills\/(?:town-)?diorama\//g, `"${skill.replaceAll("\\", "/")}/`));
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(skill, "tools/build.mjs"), town], { encoding: "utf8" });
  console.log(`${name}: ${(status ? stderr || stdout : stdout).trim().split("\n").slice(1).join(" ")}`);
  if (!status) list.push({ name, order, model, town, page: town, what });
}
writeFileSync(join(to, "scores.json"), JSON.stringify(list, null, 1));
