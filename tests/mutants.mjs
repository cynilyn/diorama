// Breaks rules on purpose to see whether a test notices, several at once and each in a copy of its own:
//   node tests/mutants.mjs <list.mjs>
// The list exports `mutants` as [file, text, instead, test], where the file is one of the skill, the
// text is in it exactly once, and the test is the name of the one that should notice, such as
// ["maker/taken.mjs", "room: 20", "room: 4", "taken"]. No file of this repository is changed.
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isStarted } from "../skills/town-diorama/tools/town-files.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  skill = "skills/town-diorama",
  left = new Set(["node_modules", ".git", "shots", "map", ".omc"]);

/**
 * Runs one test in a copy with `change` made to it, by run.mjs, which writes the maps once more: a test
 * that reads them would otherwise see those of the sound rules. Resolves
 * to "caught", "SURVIVED" or "TOO LONG", and what the test told.
 */
async function tried(test, change = () => {}) {
  const copy = mkdtempSync(join(tmpdir(), "mutant-")),
    modules = join(copy, skill, "node_modules");
  try {
    cpSync(root, copy, { recursive: true, filter: (from) => !left.has(basename(from)) && !from.endsWith(".html") });
    symlinkSync(join(root, skill, "node_modules"), modules, "junction");
    change(copy);
    const folder = ["tests", "tests/wide", "tests/large"].find((path) => existsIn(copy, `${path}/${test}.test.js`));
    if (!folder) throw new Error(`There is no test ${test}.test.js.`);
    return await new Promise((done) => {
      const child = spawn(process.execPath, ["tests/run.mjs", `${folder}/${test}.test.js`], { cwd: copy, timeout: 120_000 });
      let out = "";
      child.stdout.on("data", (text) => (out += text));
      child.stderr.on("data", (text) => (out += text));
      child.on("close", (status, signal) => done({ how: signal ? "TOO LONG" : status ? "caught" : "SURVIVED", out }));
    });
  } finally {
    // First the link, so that nothing behind it is touched.
    try {
      unlinkSync(modules);
    } catch {}
    rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
  }
}
const existsIn = (copy, path) => {
  try {
    return Boolean(readFileSync(join(copy, path)));
  } catch {
    return false;
  }
};
/** The text of a file with one place changed. Throws if the place is not there exactly once. */
export function changed(text, from, to) {
  const n = text.split(from).length - 1;
  if (n !== 1) throw new Error(`"${from.slice(0, 60)}" is there ${n} times.`);
  return text.replace(from, () => to);
}

/** Tries all mutants. Resolves to whether every one was caught. */
export async function tryAll(mutants, say = console.log) {
  if (!mutants?.length) throw new Error("The list has no mutants.");
  // A test that fails anyway would catch everything.
  const tests = [...new Set(mutants.map(([, , , test]) => test))],
    texts = mutants.map(([file, from, to]) => changed(readFileSync(join(root, skill, file), "utf8"), from, to));
  const jobs = [
    ...tests.map((test) => async () => {
      const { how, out } = await tried(test);
      if (how !== "SURVIVED") throw new Error(`${test}.test.js fails without any change:\n${out.slice(0, 1500)}`);
    }),
    ...mutants.map(([file, from, , test], i) => async () => {
      const { how } = await tried(test, (copy) => writeFileSync(join(copy, skill, file), texts[i]));
      say(`${how.padEnd(9)} ${file}: ${from.replaceAll(/\s+/g, " ").slice(0, 60)} [${test}]`);
      return how === "caught";
    }),
  ];
  const results = [];
  let next = 0,
    broken = null;
  await Promise.all(Array.from({ length: Math.min(6, Math.max(1, availableParallelism() >> 1)) }, async () => {
    while (next < jobs.length && !broken) {
      try {
        results.push(await jobs[next++]());
      } catch (error) {
        broken ??= error;
      }
    }
  }));
  // Only now, when every copy has been removed.
  if (broken) throw broken;
  return !results.includes(false);
}

if (isStarted(import.meta.url)) {
  const started = performance.now(),
    { mutants } = await import(pathToFileURL(resolve(process.argv[2])).href);
  const sound = await tryAll(mutants);
  console.log(`${sound ? "All were caught" : "Not all were caught"}. ${((performance.now() - started) / 1000).toFixed(0)} s`);
  process.exitCode = sound ? 0 : 1;
}
