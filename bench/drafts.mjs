// Counts what is wrong with the first plan of each run, before any answer of the skill, by the rules of the skill as it is
// now and as it was at a commit:
//   node bench/drafts.mjs <folder of the runs>... [--before <commit>] [--all]
// again.mjs builds the last plans, which their models have mended until nothing was left to find. What the skill has learned
// to mend by itself is not seen there. `--all` names every fault.
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { RUNS } from "./words.mjs";

const self = fileURLToPath(import.meta.url),
  root = fileURLToPath(new URL("../", import.meta.url)),
  code = /\.(mjs|js)$/;

/** The files that a run had written into its desk when it made its town for the first time, by their path there, and null if it never did. */
export function draftOf(events) {
  const files = new Map(), calls = new Map();
  for (const { event } of events) for (const part of Array.isArray(event.message?.content) ? event.message.content : []) {
    if (part.type === "tool_use") calls.set(part.id, part);
    const { name, input } = (part.type === "tool_result" && calls.get(part.tool_use_id)) || {};
    if (!name || (part.is_error && !/Bash|PowerShell/.test(name))) continue;
    const answer = typeof part.content === "string" ? part.content : (part.content ?? []).map(({ text }) => text ?? "").join("\n");
    if (/Bash|PowerShell/.test(name)) {
      if (RUNS.test(input.command ?? "") && !answer.startsWith("Permission for this tool use was denied") && [...files.keys()].some((path) => /(^|\/)plan\.mjs$/.test(path))) return files;
      continue;
    }
    const path = input.file_path?.replaceAll("\\", "/").split("/desk/").at(-1);
    if (!path || path.startsWith(".")) continue; // the skill itself
    if (name === "Write") files.set(path, input.content);
    if (name === "Edit" && files.has(path)) files.set(path, input.replace_all ? files.get(path).split(input.old_string).join(input.new_string) : files.get(path).replace(input.old_string, () => input.new_string));
  }
  return null;
}

/** Writes the draft of a run to `to`, for the skill in `skill`. What the shell had copied comes from the finished town. */
function written(run, to) {
  const draft = draftOf(readFileSync(join(run, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)));
  if (!draft) return false;
  const town = dirname([...draft.keys()].find((path) => /(^|\/)plan\.mjs$/.test(path))),
    last = join(run, "desk", town);
  mkdirSync(to, { recursive: true });
  if (existsSync(last)) for (const file of readdirSync(last)) if (code.test(file) || file === "models") cpSync(join(last, file), join(to, file), { recursive: true });
  for (const [path, text] of draft) if (path.startsWith(`${town}/`)) {
    mkdirSync(dirname(join(to, path.slice(town.length + 1))), { recursive: true });
    writeFileSync(join(to, path.slice(town.length + 1)), text);
  }
  for (const file of readdirSync(to, { recursive: true }).map(String)) if (code.test(file)) {
    const text = readFileSync(join(to, file), "utf8");
    writeFileSync(join(to, file), text.replace(/"[^"]*skills\/(?:town-)?diorama\/(maker|engine)\//g, '"#$1/').replace(/"[^"]*\.(claude|agents)\/skills\/(?:town-)?diorama\//g, `"${pathToFileURL(join(root, "skills/town-diorama")).href}/`));
  }
  return true;
}

async function faultsIn(folder, skill) {
  const at = (file) => import(pathToFileURL(join(skill, file)).href),
    { registerTown } = await at("tools/town-files.mjs");
  registerTown(folder);
  const { plan } = await import(pathToFileURL(join(folder, "plan.mjs")).href),
    { complete, layOut } = await at("maker/town.mjs"),
    { faultsOf } = await at("maker/faults.mjs");
  return faultsOf(complete(plan), layOut(plan));
}

/** The answer of a process of its own, as a plan is code and the maker keeps the files of one town. */
const ask = (folder, skill) => new Promise((done) => {
  const child = spawn(process.execPath, [self, "--one", folder, skill]);
  let text = "", errors = "";
  child.stdout.setEncoding("utf8").on("data", (part) => (text += part));
  child.stderr.setEncoding("utf8").on("data", (part) => (errors += part));
  child.on("close", () => {
    const line = text.split("\n").find((one) => one.startsWith("FAULTS "));
    // Stopped by one mistake, it tells nothing of the others.
    done(line ? { faults: JSON.parse(line.slice(7)) } : { stopped: /Error: (.*)/.exec(errors)?.[1] ?? errors.slice(-200) });
  });
});

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { before: { type: "string" }, all: { type: "boolean", default: false } } }),
    out = mkdtempSync(join(tmpdir(), "drafts-")),
    now = join(root, "skills/town-diorama"),
    skills = { now };
  if (!positionals.length) throw new Error("node bench/drafts.mjs <folder of the runs>... [--before <commit>] [--all]");
  if (values.before) {
    const tar = execFileSync("git", ["archive", values.before, "skills/town-diorama"], { cwd: root, maxBuffer: 1e9 });
    execFileSync(process.platform === "win32" ? join(process.env.SystemRoot, "System32/tar.exe") : "tar", ["-xf", "-", "-C", out], { input: tar });
    symlinkSync(join(now, "node_modules"), join(out, "skills/town-diorama/node_modules"), "junction");
    skills.before = join(out, "skills/town-diorama");
  }
  const names = [], never = [];
  for (const folder of positionals.map((one) => resolve(one))) for (const run of readdirSync(folder).filter((name) => existsSync(join(folder, name, "events.jsonl")))) {
    const name = `${basename(folder)}-${run}`;
    if (written(join(folder, run), join(out, "drafts", name))) names.push(name);
    else never.push(name);
  }
  const found = {}, todo = names.flatMap((name) => Object.keys(skills).map((which) => [name, which]));
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() >> 1)) }, async () => {
    for (let one; (one = todo.shift()); ) (found[one[0]] ??= {})[one[1]] = await ask(join(out, "drafts", one[0]), skills[one[1]]);
  }));
  // Links go first, so that nothing beyond them is removed.
  if (skills.before) rmSync(join(skills.before, "node_modules"), { recursive: false, force: true });
  rmSync(out, { recursive: true, force: true });
  const told = ({ faults, stopped }) => (stopped ? "stopped" : String(faults.length));
  for (const name of names.sort()) {
    const { before, now: after } = found[name];
    console.log(`${name}: ${before ? `${told(before)} -> ` : ""}${told(after)}`);
    if (values.all) for (const [which, { faults, stopped }] of Object.entries(found[name])) for (const text of faults ?? [`stopped: ${stopped}`]) console.log(`  ${which}: ${text.slice(0, 200)}`);
  }
  if (never.length) console.log(`Never made a town: ${never.join(", ")}`);
  for (const which of Object.keys(skills).reverse()) {
    const list = names.map((name) => found[name][which]),
      read = list.filter(({ faults }) => faults);
    console.log(`${which.padEnd(6)} ${list.length} first plans: ${read.filter(({ faults }) => !faults.length).length} without a fault, ${read.reduce((sum, { faults }) => sum + faults.length, 0)} faults in ${read.length} that could be read, ${list.length - read.length} stopped`);
  }
}
if (process.argv[2] === "--one") console.log(`FAULTS ${JSON.stringify(await faultsIn(process.argv[3], process.argv[4]))}`);
else if (process.argv[1] && resolve(process.argv[1]) === self) await main();
