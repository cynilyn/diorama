// What the scripts here share: what a model may know of this computer, the views of a town, and a question to a model about a folder of pictures.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { models } from "./orders.mjs";

const shoot = fileURLToPath(new URL("../skills/town-diorama/tools/shoot.mjs", import.meta.url));
/** Nothing of the session that starts a model here may reach it, nor what the user has told all of them in a CLAUDE.md. */
export const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CLAUDECODE$|CLAUDE_(?!CONFIG_DIR|CODE_OAUTH)|ORCA_|OMC_)/.test(name))),
  CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", // `--setting-sources project` alone lets the one in the home folder through
};
export const VIEWS = 8;

/** The same views of every town, whatever its places are. */
const viewsOf = (size) => {
  const s = size / 150, q = +(s / 4).toFixed(2);
  return [["1", 0, 0, s * 1.1, 20, 45], ...[[-q, -q], [q, -q], [-q, q], [q, q]].map(([x, z], i) => [String(i + 2), x, z, s * 0.42, 25, 45]), ["6", 0, 0, 0.6, 25, 40], ["7", q, q / 2, 0.6, 205, 40], ["8", -q, -q / 2, 0.6, 115, 40]]
    .map(([name, x, z, wide, az, el]) => `${name}=${x},0.1,${z},${wide.toFixed(2)},${az},${el}`);
};
/** The files of these pictures. With `kept` those of an earlier time will do. */
export function picturesOf(town, size, kept = false) {
  const files = Array.from({ length: VIEWS }, (_, i) => join(town, `shots/bench/${i + 1}-pc-day.png`));
  if (kept && files.every((file) => existsSync(file))) return files;
  const { status, stderr } = spawnSync(process.execPath, [shoot, town, "--tag=bench", "--device=pc", "--time=day", ...viewsOf(size)], { encoding: "utf8" });
  if (status) throw new Error(stderr.slice(-400));
  return files;
}
/** Asks a model about the pictures in `folder`, and answers with what it says in the form of `schema` and its price as `usd`, or with why it `failed`. */
export async function ask(judge, folder, prompt, schema) {
  const shape = JSON.stringify(schema),
    child = spawn("claude", ["-p", "--model", models[judge], "--output-format", "json", "--setting-sources", "project", "--strict-mcp-config", "--tools", "Read", "--allowedTools", "Read", "--permission-prompts", "none", "--max-budget-usd", "2",
      "--json-schema", process.platform === "win32" ? `"${shape.replaceAll('"', '\\"')}"` : `'${shape}'`], { cwd: folder, env, shell: true });
  child.stdin.end(prompt);
  let text = "", errors = "";
  child.stdout.setEncoding("utf8").on("data", (part) => (text += part));
  child.stderr.setEncoding("utf8").on("data", (part) => (errors += part));
  await new Promise((done) => child.on("close", done));
  try {
    const all = JSON.parse(text);
    if (!all.structured_output) throw new Error(all.result);
    return { ...all.structured_output, usd: all.total_cost_usd };
  } catch (error) {
    return { failed: `${error.message} ${errors}`.slice(0, 400) };
  }
}
