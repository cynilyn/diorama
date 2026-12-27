// npm run verify: all that a change of the skill has to be held against, with a few lines to read.
//   node tests/verify.mjs [--all] [--no-pages] [--since=main]
// 1. Maps: lays the examples and some towns made by chance with the rules of now and of the last commit,
//    and names those that differ. A change that only moves code around leaves all of them the same.
// 2. Tests: those that reach a changed file through what they import, or all of them.
// 3. Pages: tools/make.mjs for each example, which takes pictures and checks only pages that changed.
//   --all        does all of it whatever has changed, as before a commit
//   --no-pages   leaves the pages out, while a change is still under way
//   --since=ref  compares with another commit than the last one
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { example, names } from "./examples.mjs";
import { isStarted } from "../skills/town-diorama/tools/town-files.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  skill = "skills/town-diorama";
const slashed = (path) => path.replaceAll("\\", "/");

/** The files that a module names in its imports, or as a file beside it, as paths from the root of the repository; "#town" is any map of a town. */
export function named(file, text) {
  // A comment may give a name as an example.
  text = text.replaceAll(/^\s*(?:\/\/|\/?\*).*$/gm, "");
  const found = /["'`]#town\//.test(text) ? ["#town"] : [];
  for (const [, name] of text.matchAll(/["'`(]([#\w./-]+?\.(?:m?js|css))\b/g)) {
    const [, where, path] = /^#(engine|maker)\/(.+)$/.exec(name) ?? [];
    if (where) found.push(`${skill}/${where}/${path}`);
    // "a.mjs" may lie beside the file or be put together with a folder of the skill, and "tests/a.mjs" lies below the root. A name too many does no harm.
    else if (!name.startsWith("#")) found.push(slashed(relative(root, resolve(root, dirname(file), name))), ...(/^\w/.test(name) ? [name, `${skill}/engine/${name}`, `${skill}/maker/${name}`] : []));
  }
  return found;
}
/** The module that run.mjs loads before a test. */
const setupOf = (test) => `tests/${{ "tests/wide": "wide-town", "tests/large": "large-town" }[dirname(test)] ?? "setup"}.mjs`;
/**
 * The tests that reach one of the `changed` files, or "#town" if maps have changed. What is neither a
 * module nor a text, such as a package.json, may matter to any of them, and so may what starts them
 * and the files of a town, which are found by their folder.
 */
export function testsFor(changed, tests, namedBy) {
  const wanted = new Set(changed.filter((file) => !file.endsWith(".md")));
  if ([...wanted].some((file) => file !== "#town" && (!/\.(m?js|css)$/.test(file) || file === "tests/run.mjs" || [`${skill}/examples/`, `${skill}/engine/blank/`, "tests/towns/"].some((folder) => file.startsWith(folder))))) return tests;
  return tests.filter((test) => {
    // It looks at all files, whatever they are.
    if (test === "tests/clean.test.js") return true;
    const seen = new Set([test, setupOf(test)]);
    for (const file of seen) {
      if (wanted.has(file)) return true;
      for (const next of namedBy(file)) seen.add(next);
    }
    return false;
  });
}

function main() {
  const { values } = parseArgs({ options: { all: { type: "boolean" }, "no-pages": { type: "boolean" }, since: { type: "string", default: "HEAD" } } });
  const git = (...args) => {
    const { status, stdout, stderr } = spawnSync("git", ["-c", "core.quotePath=false", ...args], { cwd: root, encoding: "utf8", maxBuffer: 1e9 });
    if (status) throw new Error(stderr.trim());
    return stdout;
  };
  const lines = (text) => text.split("\n").filter(Boolean),
    changed = [...new Set([...lines(git("diff", "--name-only", values.since)), ...lines(git("ls-files", "--others", "--exclude-standard"))])],
    rules = values.all || changed.some((file) => [`${skill}/`, "tests/towns/"].some((folder) => file.startsWith(folder)) && !file.endsWith(".md"));
  if (!changed.length && !values.all) {
    console.log(`Nothing has changed since ${values.since}.`);
    return Promise.resolve(true);
  }
  const started = performance.now(),
    since = (from) => `${((performance.now() - from) / 1000).toFixed(0)} s`;
  /** Runs a script of Node and resolves to how it ended. */
  const run = (...args) => new Promise((done) => {
    const from = performance.now(),
      child = spawn(process.execPath, args, { cwd: root });
    let out = "";
    child.stdout.on("data", (text) => (out += text));
    child.stderr.on("data", (text) => (out += text));
    child.on("close", (status) => done({ status, out, took: since(from) }));
  });

  // The tests read the maps that build.mjs writes. Until the maps are known to be the same, they are not.
  let mapsDiffer = true;
  async function maps() {
    if (!rules) {
      mapsDiffer = false;
      return true;
    }
    const before = mkdtempSync(join(tmpdir(), "rules-before-"));
    try {
      // Only the rules, and what they take from the engine.
      const paths = lines(git("ls-tree", "-r", "--name-only", values.since, "--", `${skill}/maker`, `${skill}/engine`, `${skill}/tools`, `${skill}/examples`, `${skill}/package.json`));
      for (const path of paths) {
        mkdirSync(join(before, dirname(path)), { recursive: true });
        writeFileSync(join(before, path), git("show", `${values.since}:${path}`));
      }
      // Each in two halves at once.
      const [old, now] = await Promise.all([join(before, skill), join(root, skill)].map(async (folder) => {
        const halves = await Promise.all(["0", "1"].map((part) => run("tests/maps.mjs", folder, part, "2", folder.startsWith(before) ? "before" : "now")));
        return halves.find(({ status }) => status) ?? { ...halves[1], told: Object.assign({}, ...halves.map(({ out }) => JSON.parse(out))) };
      }));
      if (now.status) {
        console.log(`Maps: FAILED\n${now.out.trim().slice(-1500)}`);
        return false;
      }
      if (old.status) {
        console.log(`Maps: ${values.since} cannot be laid any more, so nothing is compared.\n${old.out.trim().slice(-300)}`);
        return true;
      }
      const [a, b] = [old.told, now.told],
        other = Object.keys(b).filter((name) => a[name]?.mark !== b[name].mark),
        faulty = Object.entries(b).filter(([, { faults }]) => faults.length);
      mapsDiffer = other.length > 0 || changed.includes(`${skill}/tools/build.mjs`);
      console.log(`Maps: ${other.length ? `${other.length} of ${Object.keys(b).length} towns differ from ${values.since}` : `all ${Object.keys(b).length} towns are the same as in ${values.since}`}. ${now.took}`);
      for (const name of other.slice(0, 6)) console.log(`  ${name}: ${a[name]?.about ?? "new"} -> ${b[name].about}`);
      for (const [name, { faults }] of faulty.slice(0, 6)) console.log(`  FAULT in ${name}: ${faults[0]}`);
      return !faulty.length;
    } finally {
      rmSync(before, { recursive: true, force: true });
    }
  }

  async function tests() {
    const all = ["tests", "tests/wide", "tests/large"].flatMap((folder) => readdirSync(join(root, folder)).filter((file) => file.endsWith(".test.js")).map((file) => `${folder}/${file}`)),
      read = new Map();
    const namedBy = (file) => {
      if (!read.has(file)) read.set(file, existsSync(join(root, file)) ? named(file, readFileSync(join(root, file), "utf8")) : []);
      return read.get(file);
    };
    const wanted = values.all ? all : testsFor([...changed, ...(mapsDiffer ? ["#town"] : [])], all, namedBy);
    if (!wanted.length) {
      console.log("Tests: none reaches what has changed.");
      return true;
    }
    const { status, out, took } = await run("tests/run.mjs", ...(wanted.length < all.length ? wanted : []));
    console.log(`Tests: ${wanted.length} of ${all.length} files ${status ? "FAILED" : "pass"}. ${took}`);
    if (status) console.log(out.slice(Math.max(0, out.indexOf("✖"))).split("\n").filter((line) => !/^\s+at |node:internal/.test(line)).slice(0, 40).join("\n"));
    return !status;
  }

  async function pages() {
    if (values["no-pages"] || !rules) return true;
    // Three browsers at once draw the same pictures as one after the other, in less than half the time.
    const results = await Promise.all(names.map(async (name) => {
      const { status, out, took } = await run(`${skill}/tools/make.mjs`, example(name));
      const told = out.split("\n").filter((line) => (status ? line : /differ|same as last time|no picture/.test(line)));
      console.log(`Page of ${name}: ${status ? "FAILED" : "works"}. ${took}\n${told.map((line) => `  ${line}`).join("\n")}`);
      return !status;
    }));
    return results.every(Boolean);
  }

  return (async () => {
    // If all tests are wanted, they need not wait for what the maps tell. Pictures of what is wrong anyway would only take time.
    const laid = values.all ? (await Promise.all([maps(), tests()])).every(Boolean) : (await maps()) && (await tests()),
      sound = laid && (await pages());
    console.log(sound ? `All right. ${since(started)}` : `Not finished. ${since(started)}`);
    return sound;
  })();
}

if (isStarted(import.meta.url)) process.exitCode = (await main()) ? 0 : 1;
