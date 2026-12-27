// All there is to do after a plan was written or changed, in one go:
//   node tools/make.mjs <folder with plan.mjs> [--fresh] [--anyway]
// Installs what the skill needs if it is not there yet, makes the map and names what is wrong with the
// plan. If nothing is, it makes the page, takes the usual pictures beside those of the last time and
// tries the page out. If the page is the same as last time, the pictures and the check still hold.
//   --fresh    takes pictures and checks also if nothing has changed
//   --anyway   goes on although something is wrong with the plan
// The last line is "Done in …" only if all of it is sound.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { isStarted, registerTown, skill, townFolder } from "./town-files.mjs";

/** What the pictures and the check of a page depend on. */
export const markOf = (html) =>
  ["shoot", "check", "browser"].reduce((hash, name) => hash.update(readFileSync(join(skill, `tools/${name}.mjs`))), createHash("sha256").update(html)).digest("hex");
const json = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);

/** Whether the views of the last time still show the places that they would show now. */
export const sameViews = (last, now) => {
  const places = (views) => JSON.stringify(Object.entries(views).map(([name, [x, , z, size]]) => [name, x, z, size]));
  return Boolean(last) && places(last) === places(now);
};

/** What to say of a town in which hardly a place has a name, or null. Small models leave it at one hall. */
export function thinOf({ size, theme, sites = [], island = [], landmarks = [] }) {
  const old = theme === "european",
    named = old ? landmarks.filter(({ quiet }) => !quiet).length : sites.filter(({ known }) => known).length,
    wide = island.length ? Math.max(...[0, 1].map((k) => Math.max(...island.map((q) => q[k])) - Math.min(...island.map((q) => q[k])))) : size,
    least = Math.round(wide / 100);
  return named >= least ? null : `Advice, not a fault: ${old ? `there are only ${named} \`landmarks\`` : `only ${named} of the places have a name (\`known\`)`}, and a town of ${Math.round(wide)} m looks alike everywhere with fewer than ${least}. Unless a lonely place was asked for, add some of different kinds near the middle, such as ${old ? "a square, a church, a townhall, a second chapel, or a windmill, a vineyard and a ruin around them" : "a market, a school, an office, a bathhouse, a church or an inn"}, see docs/catalogue.md.`;
}

/** Makes a town, see above. Returns whether it is sound, and tells about it with `say`. */
export async function make(given, { fresh = false, anyway = false } = {}, say = console.log) {
  const started = performance.now(),
    town = townFolder(given),
    seconds = () => `${((performance.now() - started) / 1000).toFixed(0)} s`;
  if (!existsSync(join(skill, "node_modules"))) {
    say("Installing what the skill needs, once.");
    const { status, stderr } = spawnSync("npm ci --no-audit --no-fund", { cwd: skill, shell: true, encoding: "utf8" });
    if (status) throw new Error(`npm ci failed in ${skill}\n${stderr.trim().split("\n").slice(-8).join("\n")}`);
  }
  registerTown(town);
  // They need what was just installed.
  const { listed, writeMap, writePage } = await import("./build.mjs"),
    { shoot, usualViews } = await import("./shoot.mjs"),
    { check, opening } = await import("./check.mjs");
  const made = await writeMap(town),
    thin = thinOf(made.plan);
  if (made.faults.length) {
    say(listed(made.faults));
    if (!anyway) {
      say(`No page was made yet, and the work is not finished. Mend all of the above in the plan now and run this again, as often as it takes, without asking or reporting in between. ${seconds()}`);
      if (thin) say(thin);
      return false;
    }
  }
  const { file, html, about } = await writePage(town, made),
    now = join(town, "shots/now"),
    mark = markOf(html);
  say(`${file}\n${about}`);
  if (!fresh && !made.faults.length && json(join(now, "made.json"))?.mark === mark && ["pc", "phone"].every((name) => existsSync(join(now, `sheet-${name}.jpg`)))) {
    say(`The page is the same as last time, so its pictures and its check still hold.\nDone in ${seconds()}`);
    return true;
  }
  const again = sameViews(json(join(now, "views.json"))?.views, usualViews(made.region)),
    wrong = [];
  await shoot([town, ...(again ? ["--again"] : [])], say).catch((error) => wrong.push(`Pictures: ${error.message}`));
  await check(town, () => {}).then((seconds) => say(`The page works on a PC and a phone, without a network. ${opening(seconds)}`), (error) => wrong.push(`Check: ${error.message}`));
  if (made.faults.length) wrong.push("The plan has the faults named above.");
  if (!wrong.length) writeFileSync(join(now, "made.json"), JSON.stringify({ mark }));
  if (thin) say(thin);
  // Said here as well, since whoever comes this far easily takes the town for finished.
  if (!wrong.length && !existsSync(join(town, "shots/round"))) say(`Nobody has seen this town from close by yet. Once the whole looks right, and before you call it finished:\n  node "${join(skill, "tools/shoot.mjs")}" "${town}" --round\nand look at every sheet of it. This belongs to the order, so go on without asking.`);
  say(wrong.length ? `${wrong.join("\n")}\nNot finished. ${seconds()}` : `Done in ${seconds()}`);
  return !wrong.length;
}

if (isStarted(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { fresh: { type: "boolean" }, anyway: { type: "boolean" } } });
    if (!(await make(positionals[0], values))) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
