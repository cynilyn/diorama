// What the tools decide before a browser is there: which town, which views, which pictures compare.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { complete, filesOf } from "#maker/town.mjs";
import { readView } from "#engine/view-address.js";
import { writeMap } from "../skills/town-diorama/tools/build.mjs";
import { markOf, sameViews, thinOf } from "../skills/town-diorama/tools/make.mjs";
import { comparable, fileName, roundViews, usualViews } from "../skills/town-diorama/tools/shoot.mjs";
import { isStarted, skill, townFolder } from "../skills/town-diorama/tools/town-files.mjs";
import { example, plain } from "./examples.mjs";

test("a tool starts under its own name, also through a link to the folder of the skill", (t) => {
  const file = join(skill, "tools/build.mjs"),
    url = pathToFileURL(file).href,
    folder = mkdtempSync(join(tmpdir(), "linked-skill-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  symlinkSync(skill, join(folder, "skill"), "junction");
  assert.ok(isStarted(url, ["node", file]));
  assert.ok(isStarted(url, ["node", join(folder, "skill/tools/build.mjs")]));
  for (const other of [undefined, "noeulpo", join(skill, "tools/shoot.mjs")]) assert.ok(!isStarted(url, ["node", other]), other);
});

test("the map of a town is read also through a link to its folder", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "linked-town-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  symlinkSync(example("deulmaru"), join(folder, "town"), "junction");
  const { stdout, stderr } = spawnSync(process.execPath, ["--input-type=module", "-e", `
    const { registerTown } = await import(${JSON.stringify(pathToFileURL(join(skill, "tools/town-files.mjs")).href)});
    registerTown(${JSON.stringify(join(folder, "town"))});
    console.log((await import("#town/config.json")).default.title);`], { encoding: "utf8", cwd: skill });
  assert.equal(stdout.trim(), "들마루", stderr);
});

test("a folder without a plan, and a plan without a name, are told at once", async () => {
  assert.throws(() => townFolder(), /Which town/);
  assert.throws(() => townFolder(skill), /has no plan\.mjs/);
  const data = (code) => mkPlan(code).then(writeMap);
  await assert.rejects(data("export const town = {};"), /has no `export const plan`/);
  await assert.rejects(data('export const plan = { id: "3rd" };'), /begins with a small letter/);
});
/** A folder with this code as its plan. */
async function mkPlan(code) {
  const folder = mkdtempSync(join(tmpdir(), "a-plan-"));
  process.on("exit", () => rmSync(folder, { recursive: true, force: true }));
  writeFileSync(join(folder, "plan.mjs"), code);
  return folder;
}

test("the usual views are the whole town, its first four places and two from the street, all of them valid", () => {
  const sites3d = [["역 앞 / 광장", 0, 0, 1], ["시장", 60, 60, 1], ["시장", -60, 60, 1], ["언덕", 60, -60, 1], ["다섯째", -60, -60, 1]],
    views = usualViews(filesOf(complete(plain({ sites3d, height: ([x]) => 10 + x / 30 }))).region);
  assert.deepEqual(Object.keys(views), ["whole", ..."역 앞 _ 광장,시장,시장-2,언덕".split(",").flatMap((name) => [`${name}-town`, `${name}-street`]), "walk-1-역 앞 _ 광장", "walk-2-시장"]);
  const [x, , z] = views["walk-2-시장"], ground = views["시장-street"];
  assert.ok(x === ground[0] && z > ground[2] && views["walk-2-시장"][4] === 0, "from the south, looking north");
  for (const [name, view] of Object.entries(views)) assert.ok(readView(`?at=${view}`), name);
  const [, y] = views["언덕-street"];
  assert.ok(Math.abs(y - (12 * 1.65) / 150) < 0.06, "it aims just above the ground");
  assert.equal(fileName('a\\b/c:d*e?f"g<h>i|j=k'), "a_b_c_d_e_f_g_h_i_j_k");
});

test("only pictures of the same view are compared", () => {
  const drawn = (...keys) => Object.fromEntries(keys.map((key) => [key, {}])),
    before = { views: { whole: [0, 0, 0, 4, 20, 45], gate: [1, 0, 0, 1, 20, 45] }, drawn: drawn("whole-pc-day", "whole-pc-night", "gate-pc-day") },
    now = { views: { whole: [0, 0, 0, 4, 20, 45], gate: [2, 0, 0, 1, 20, 45] }, drawn: drawn("whole-pc-day", "whole-phone-day", "gate-pc-day") };
  assert.deepEqual(comparable(now, before), { keys: ["whole-pc-day"], alone: 2 });
  assert.deepEqual(comparable(before, before).alone, 0);
  assert.deepEqual(comparable(now, {}), { keys: [], alone: 3 });
});

test("pictures are taken from where they were before, unless the places have moved", () => {
  const views = { whole: [0, 0, 0, 4, 20, 45], gate: [1, 0.2, 0, 1, 20, 45] };
  assert.ok(!sameViews(undefined, views));
  assert.ok(sameViews(views, { ...views, gate: [1, 0.3, 0, 1, 20, 45] }), "the ground is a little higher");
  assert.ok(!sameViews(views, { ...views, gate: [2, 0.2, 0, 1, 20, 45] }));
  assert.ok(!sameViews(views, { whole: views.whole }));
});

/** make.mjs on a town, up to where it would need a browser. */
const making = (town) => spawnSync(process.execPath, [join(skill, "tools/make.mjs"), town], { encoding: "utf8", timeout: 60_000 });
const plan = (streets) => `export const plan = { id: "plain", title: "빈터", size: 300, seed: 1, height: () => 2, zoneAt: () => "villa", streets: ${JSON.stringify(streets)} };`;

test("make stops at a plan with faults, names them and makes no page", async () => {
  // Its station has no railway.
  const town = await mkPlan(plan(plain().streets).replace(/ };$/, ', stations: [{ name: "빈터", x: 60, z: 60 }] };')),
    { status, stdout, stderr } = making(town);
  assert.equal(status, 1, stderr);
  assert.match(stdout, /No page was made yet.*Mend all/);
  assert.ok(stdout.split("\n").some((line) => /^\s*- /.test(line)), stdout);
  assert.deepEqual(readdirSync(town).filter((file) => file.endsWith(".html")), []);
});

test("make says when hardly a place of a town has a name", async () => {
  const site = { keep: [], buildings: [] },
    named = (n) => Array.from({ length: n }, (_, i) => ({ ...site, known: [`${i}`, "hall"] }));
  assert.match(thinOf({ size: 500, sites: [...named(1), site, site, site, site] }), /only 1 .* 500 m .* fewer than 5\./);
  assert.match(thinOf({ size: 400 }), /only 0 /);
  assert.equal(thinOf({ size: 600, island: [[-100, 0], [100, 0], [0, 90]], sites: named(2) }), null, "by the land of an island");
  assert.equal(thinOf({ size: 500, sites: named(5) }), null);
  const old = (count) => thinOf({ size: 400, theme: "european", landmarks: Array.from({ length: count }, () => ({ kind: "church" })) });
  assert.match(old(3), /only 3 `landmarks`.*a townhall/);
  assert.equal(old(4), null, "a European town has landmarks instead");
  // Farms that the rules have added are none that the plan tells.
  assert.match(thinOf({ size: 400, theme: "european", landmarks: Array.from({ length: 9 }, () => ({ kind: "farmstead", quiet: true })) }), /only 0 /);
  for (const name of ["noeulpo", "deulmaru", "solyeoul"]) assert.equal(thinOf((await import(pathToFileURL(join(example(name), "plan.mjs")).href)).plan), null, name);
});

test("whoever reads the skill in the wrong encoding is told so in letters that survive it", () => {
  const text = readFileSync(join(skill, "SKILL.md"), "utf8"),
    [, head, body] = text.split(/^---$/m),
    hint = body.trim().split("\n")[0];
  assert.match(head, /Get-Content -Encoding utf8/);
  assert.match(hint, /UTF-8.*Get-Content -Encoding utf8/);
  assert.match(hint, /^[\x20-\x7e]+$/);
});

test("make leaves out pictures and check only if the page is the same to the last byte", async () => {
  const town = await mkPlan(plan(plain().streets)),
    now = join(town, "shots/now"),
    html = join(town, "plain.html"),
    { status, stderr } = spawnSync(process.execPath, [join(skill, "tools/build.mjs"), town], { encoding: "utf8" });
  assert.equal(status, 0, stderr);
  const mark = markOf(readFileSync(html));
  assert.notEqual(mark, markOf(`${readFileSync(html, "utf8")} `));
  mkdirSync(now, { recursive: true });
  writeFileSync(join(now, "made.json"), JSON.stringify({ mark }));
  for (const name of ["pc", "phone"]) writeFileSync(join(now, `sheet-${name}.jpg`), "");
  rmSync(html);
  const again = making(town);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /same as last time[^]*\nDone in \d+ s\s*$/);
  assert.ok(existsSync(html));
  assert.equal(readdirSync(now).length, 3, "no picture was taken");
});

test("the round leaves out no part of a town, from two sides, and each of its views can be opened", () => {
  const { region } = filesOf(complete(plain({ height: ([x]) => 10 + x / 30 }))),
    views = roundViews(region),
    [west, east, north, south] = region.bounds,
    list = Object.entries(views);
  assert.equal(list.filter(([name]) => name.startsWith("S")).length, list.length / 2);
  for (const [name, view] of list) assert.ok(readView(`?at=${view}`) && fileName(name) === name, name);
  // A picture of 0.5 units shows a good half of one to all sides of its middle, on the ground.
  for (const letter of ["S", "N"])
    for (let i = 0; i <= 20; i++)
      for (let j = 0; j <= 20; j++) {
        const [x, z] = [west + ((east - west) * i) / 20, north + ((south - north) * j) / 20];
        assert.ok(list.some(([name, [a, , b]]) => name.startsWith(letter) && Math.abs(a - x) < 0.51 && Math.abs(b - z) < 0.51), `${letter}: nothing shows ${x}, ${z}`);
      }
});
