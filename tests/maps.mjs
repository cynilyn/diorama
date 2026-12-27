// Lays towns with the rules of one copy of the skill and prints a mark of each map, for verify.mjs:
//   node tests/maps.mjs <folder of the skill> [part] [of how many parts]
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , folder, part = 0, parts = 1, age] = process.argv,
  skill = resolve(folder),
  load = (path) => import(pathToFileURL(join(skill, path)).href);
const { registerTown } = await load("tools/town-files.mjs");
registerTown(join(skill, "examples/noeulpo"));
const { complete, filesOf, layOut } = await load("maker/town.mjs"),
  { faultsOf } = await load("maker/faults.mjs"),
  { curve, randomizer, toLine } = await load("maker/geometry.mjs");

/** A sound plan made by chance: a river or a stream through two zones, streets along it and one across. */
function byChance(n) {
  const rand = randomizer(n * 7919),
    pick = (list) => list[Math.floor(rand() * list.length)],
    half = 200,
    wave = (at, by) => [-1, -0.5, 0, 0.5, 1].map((t) => [t * half, at + (rand() - 0.5) * by]);
  const kind = pick(["river", "stream", "drain"]),
    w = kind === "river" ? pick([15, 30, 45]) : undefined,
    p = wave((rand() - 0.5) * 100, 80),
    off = (w ?? 6) / 2 + 22 + 30 * rand(),
    line = curve(p),
    zones = [pick(["old", "villa", "centre", "yard"]), pick(["old", "hill", "farm", "village"])],
    main = { kind: "secondary", lanes: 2, w: 12 };
  return {
    id: "chance", title: "x", size: 2 * half, seed: n, height: () => 8, streams: [{ kind, p, ...(w && { w }) }],
    zoneAt: ([x, z]) => zones[toLine(line, [x, z]).at[1] > z ? 0 : 1],
    streets: [{ ...main, p: wave(0, 60).map(([x, z]) => [z, x]) }, ...[-off, off].map((by) => ({ ...main, p: p.map(([x, z]) => [x, z + by]) }))],
  };
}

/** A town made by chance may bend as it likes. The rules of before do not know that word. */
const free = (plan) => {
  try {
    complete({ ...plan, bends: true });
    return { ...plan, bends: true };
  } catch {
    return plan;
  }
};
const towns = {};
for (const name of ["noeulpo", "deulmaru", "solyeoul"]) {
  const { plan } = await load(`examples/${name}/plan.mjs`);
  for (const seed of [plan.seed, 5, 6]) towns[`${name}, seed ${seed}`] = { ...plan, seed };
}
// The other styles. The rules of before may not have them yet.
for (const name of ["fellenbruck", "portolume", "wanhoi"]) if (existsSync(join(skill, `examples/${name}/plan.mjs`))) towns[name] = (await load(`examples/${name}/plan.mjs`)).plan;
towns.moeum = (await import(new URL("./towns/moeum/plan.mjs", import.meta.url).href)).plan;
for (let n = 1; n <= 16; n++) towns[`by chance ${n}`] = free(byChance(n));

const told = {};
for (const [i, [name, plan]] of Object.entries(towns).entries()) {
  if (i % parts !== Number(part)) continue;
  let laid;
  try {
    laid = layOut(plan);
  } catch (error) {
    // The rules of before do not know the newest words of this town, which then counts as a new one.
    if (name !== "moeum" || age !== "before") throw error;
    continue;
  }
  told[name] = {
    mark: createHash("sha256").update(JSON.stringify(filesOf(plan, laid))).digest("hex"),
    about: `${laid.buildings.length} buildings, ${laid.streets.length} streets`,
    faults: faultsOf(complete(plan), laid),
  };
}
console.log(JSON.stringify(told));
