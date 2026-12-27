// Has models make towns with the skill, each in an empty folder of its own, and writes down all that they do.
//   node bench/run.mjs [--models haiku,sonnet,opus,fable] [--orders easy,middle] [--times 1] [--budget 6] [--out folder]
// One after the other, as they would slow each other down. Then score.mjs counts and judge.mjs looks at the pictures.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { argsOf, eventsOf, sessionOf } from "./codex.mjs";
import { codex, models, orders } from "./orders.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  { values } = parseArgs({ options: {
    models: { type: "string", default: Object.keys(models).join() }, orders: { type: "string", default: "easy,middle" }, times: { type: "string", default: "1" },
    budget: { type: "string", default: "6" }, minutes: { type: "string", default: "25" }, out: { type: "string" },
  } }),
  stamp = new Date().toISOString().slice(0, 16).replace(/\D/g, ""),
  out = values.out ?? join(tmpdir(), "diorama-bench", stamp),
  names = (list, known) => list.split(",").map((name) => {
    if (!known[name]) throw new Error(`There is no "${name}". Take of ${Object.keys(known).join(", ")}.`);
    return name;
  }),
  git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

// Only what is committed, as somebody who installs the skill gets it.
const pristine = join(out, "skill");
const mark = join(out, "skill.txt"); // the commit that all of them get, whatever is committed meanwhile
if (!existsSync(pristine)) {
  mkdirSync(out, { recursive: true });
  writeFileSync(mark, git("rev-parse", "--short", "HEAD"));
  mkdirSync(pristine, { recursive: true });
  const tar = execFileSync("git", ["archive", "HEAD", "skills/town-diorama"], { cwd: root, maxBuffer: 1e9 });
  // Named, as the tar of Git Bash takes C: for a computer.
  const { status, stderr } = spawnSync(process.platform === "win32" ? join(process.env.SystemRoot, "System32/tar.exe") : "tar", ["-xf", "-", "-C", pristine], { input: tar });
  if (status) throw new Error(String(stderr));
}
const allowed = ["Skill", "Read", "Write", "Edit", "Glob", "Grep", ...["Bash", "PowerShell"].flatMap((shell) => ["node", "npm", "ls", "cat", "head", "tail", "wc", "find", "grep", "sed -n", "echo", "pwd", "which", "where", "cd", "mkdir", "cp", "test", "sleep", "Set-Location", "New-Item", "Copy-Item", "Test-Path", "Join-Path", "Resolve-Path", "Get-ChildItem", "Get-Content", "Get-Item", "Get-Command", "Select-Object", "Select-String", "Where-Object", "ForEach-Object", "Sort-Object", "Measure-Object", "Format-Table", "Out-Null", "Out-String", "Write-Output"].map((what) => `${shell}(${what}:*)`))];
/** Nothing of the session that starts this may reach the one that is measured. */
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CLAUDECODE$|CLAUDE_(?!CONFIG_DIR|CODE_OAUTH)|ORCA_|OMC_)/.test(name)));
/** How busy the computer is by itself, from 0 to 1. */
async function load() {
  const sum = () => cpus().reduce(([idle, all], { times }) => [idle + times.idle, all + Object.values(times).reduce((a, b) => a + b)], [0, 0]),
    [idle, all] = sum();
  await new Promise((done) => setTimeout(done, 3000));
  const [later, total] = sum();
  return 1 - (later - idle) / (total - all);
}

for (let time = 1; time <= Number(values.times); time++)
  for (const order of names(values.orders, orders))
    for (const model of names(values.models, { ...models, ...codex })) {
      const name = `${order}-${model}-${time}`,
        folder = join(out, name),
        desk = join(folder, "desk"),
        other = codex[model], // each looks for skills in a folder of its own
        home = join(desk, other ? ".agents" : ".claude", "skills/town-diorama");
      if (existsSync(join(folder, "run.json"))) continue; // goes on where it was stopped
      rmSync(folder, { recursive: true, force: true });
      mkdirSync(join(home, ".."), { recursive: true });
      cpSync(join(pristine, "skills/town-diorama"), home, { recursive: true });
      // The first installation is the same for all of them, and takes as long as the network does.
      symlinkSync(join(root, "skills/town-diorama/node_modules"), join(home, "node_modules"), "junction");
      spawnSync("git", ["init", "-q"], { cwd: desk });
      const busy = await load(),
        started = Date.now(),
        log = createWriteStream(join(folder, "events.jsonl")),
        child = other ? spawn("codex", argsOf(other.model), { cwd: desk, env, shell: true, stdio: ["pipe", "pipe", "pipe"] }) : spawn("claude", ["-p", "--model", models[model], "--output-format", "stream-json", "--verbose", "--setting-sources", "project", "--strict-mcp-config", "--permission-mode", "acceptEdits",
          "--permission-prompts", "none", "--max-budget-usd", values.budget, "--allowedTools", `"${allowed.join(",")}"`], { cwd: desk, env, shell: true, stdio: ["pipe", "pipe", "pipe"] });
      child.stdin.end(`${other ? "$" : "/"}town-diorama ${orders[order].text}`);
      let output = "", rest = "", errors = "", late = false;
      const limit = setTimeout(() => {
        late = true;
        if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
        else child.kill();
      }, Number(values.minutes) * 60000);
      child.stdout.setEncoding("utf8").on("data", (text) => {
        if (other) return void (output += text);
        const lines = (rest + text).split("\n");
        rest = lines.pop();
        for (const line of lines) if (line.trim()) log.write(`{"at":${Date.now() - started},"event":${line.trim()}}\n`);
      });
      child.stderr.setEncoding("utf8").on("data", (text) => (errors += text));
      const code = await new Promise((done) => child.on("close", done));
      clearTimeout(limit);
      if (other) for (const event of eventsOf(sessionOf(output), started, other.prices)) log.write(`${JSON.stringify(event)}\n`);
      await new Promise((done) => log.end(done));
      writeFileSync(join(folder, "run.json"), JSON.stringify({ name, order, model, time, code, late, busy, seconds: (Date.now() - started) / 1000, skill: existsSync(mark) ? readFileSync(mark, "utf8") : "", errors: errors.slice(-2000) }, null, 1));
      console.log(`${name}: ${((Date.now() - started) / 60000).toFixed(1)} min${late ? ", stopped as it took too long" : ""}${code ? `, code ${code} ${errors.trim().slice(-200)}` : ""}`);
    }
console.log(out);
