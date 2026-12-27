// Makes a town from its plan, as one HTML file that opens without a server or a network:
//   node tools/build.mjs <folder with plan.mjs>
// Writes what the engine reads to <folder>/map/, and the page to <folder>/<id>.html. Names all that
// is wrong with the plan before that, see maker/faults.mjs.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";
import { englishNames } from "../maker/english-names.mjs";
import { faultsOf } from "../maker/faults.mjs";
import { complete, filesOf, layOut } from "../maker/town.mjs";
import { isStarted, registerTown, skill, townFolder, townPlugin } from "./town-files.mjs";

const escaped = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
// A small piece of ground: a field, a stream and one plain block.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="#b59f7f" d="M3 14l13 7v5L3 19z"/><path fill="#9a8567" d="M29 14l-13 7v5l13-7z"/><path fill="#8fa97c" d="M16 7l13 7-13 7-13-7z"/><path fill="none" stroke="#7fa9bd" stroke-width="2" d="M9.5 10.5c4 1 3 3.4 6.5 4.2s3 2.4 6.5 2.8"/><path fill="#d9d2c4" d="M18 8.5l2.5 1.3v4L18 12.5z"/><path fill="#b9b1a2" d="M23 8.5l-2.5 1.3v4l2.5-1.3z"/><path fill="#f0ece3" d="M20.5 7.2L23 8.5l-2.5 1.3L18 8.5z"/></svg>`;

/** Writes map/ of a town and returns its plan, what is in the map and what is wrong with it. */
export async function writeMap(town) {
  const { plan } = await import(pathToFileURL(join(town, "plan.mjs")).href);
  if (!plan) throw new Error(`${join(town, "plan.mjs")} has no \`export const plan\`.`);
  if (!/^[a-z][a-z0-9-]*$/.test(plan.id ?? "")) throw new Error('The plan needs an `id` that begins with a small letter and goes on with small letters, digits and "-".');
  const laid = layOut(plan),
    files = filesOf(plan, laid),
    folder = join(town, "map");
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  for (const [name, value] of Object.entries(files)) writeFileSync(join(folder, `${name}.json`), JSON.stringify(value) + "\n");
  return { plan, region: files.region, faults: faultsOf(complete(plan), laid) };
}

/** The page of a town whose map/ is there. */
export async function pageOf(town, title, english = title) {
  const [{ output }] = await build({
    configFile: false,
    define: { __HONG_KONG__: JSON.stringify(JSON.parse(readFileSync(join(town, "map/config.json"), "utf8")).cityStyle === "hong-kong") },
    root: skill,
    logLevel: "warn",
    plugins: [townPlugin(town)],
    build: { write: false, lib: { entry: join(skill, "engine/main.js"), formats: ["iife"], name: "Town" } },
  });
  const chunks = output.filter(({ type }) => type === "chunk"),
    css = output.find(({ fileName }) => fileName.endsWith(".css")).source;
  // It is a single file, so nothing may be left for a request.
  if (chunks.length !== 1 || chunks[0].imports.length || chunks[0].dynamicImports.length) throw new Error("The page must be a single script.");
  const license = readFileSync(join(skill, "node_modules/three/LICENSE"), "utf8"),
    name = escaped(title),
    // What a chat shows of a link is there before the page knows who reads it.
    both = english === title ? name : `${name} · ${escaped(english)}`;
  return `<!doctype html>
<!-- Three.js
${license} -->
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}</title>
<meta name="description" content="${name}, 가상의 도시 · ${escaped(english)}, an imaginary town">
<meta property="og:title" content="${both}">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(icon)}">
<style>${css}</style></head><body><div id="root"></div>
<script>${chunks[0].code.replaceAll(/<\/script/gi, "<\\/script")}</script></body></html>`;
}

/** Writes the page of a town whose map writeMap() has just made. Tells its file, its text and what is in it. */
export async function writePage(town, { plan, region: { buildings, roads, areas, terrain } }) {
  const file = join(town, `${plan.id}.html`),
    html = await pageOf(town, plan.title, englishNames(plan).title);
  writeFileSync(file, html);
  return { file, html, about: `${plan.size} m, ${buildings.count} buildings, ${roads.count} streets, ${areas.count} areas, ${terrain.high} m high, ${(html.length / 1e6).toFixed(2)} MB` };
}
/** The faults of a plan as a list to read. */
export const listed = (faults) => `${faults.length} to look at in the plan:\n${faults.map((text) => `- ${text}`).join("\n")}`;

async function main() {
  const started = performance.now(),
    town = townFolder(process.argv[2]);
  registerTown(town);
  const made = await writeMap(town),
    { file, about } = await writePage(town, made);
  console.log(`${file}\n${about}, ${((performance.now() - started) / 1000).toFixed(1)} s`);
  if (made.faults.length) console.log(listed(made.faults));
}

if (isStarted(import.meta.url))
  await main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
