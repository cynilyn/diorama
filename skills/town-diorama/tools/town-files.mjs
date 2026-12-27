// How the engine reaches the files of one town, which lie anywhere on the disk. It imports
// "#town/region.json", "#town/places.js" and so on, and never names a town. Such a name means the
// file that maker/ wrote into map/, or else that of the town itself, or else the empty one of
// engine/blank. A town in turn finds the engine and the maker as "#engine/…" and "#maker/…", and
// Three.js as usual, though it has no node_modules of its own.
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const skill = fileURLToPath(new URL("../", import.meta.url));

/** Whether Node was started with the module at `url`, also through a link to its folder. */
export const isStarted = (url, [, given] = process.argv) =>
  Boolean(given) && existsSync(given) && realpathSync.native(given) === realpathSync.native(fileURLToPath(url));

/** The folder of a town as it was given on the command line. Throws if there is no plan in it. */
export function townFolder(given) {
  if (!given) throw new Error("Which town? Give the folder that holds its plan.mjs.");
  const folder = resolve(given);
  if (!existsSync(folder) || !statSync(folder).isDirectory() || !existsSync(join(folder, "plan.mjs")))
    throw new Error(`${folder} has no plan.mjs.`);
  return folder;
}

/** The page that build.mjs has made of the town in `folder`. */
export function builtPage(folder) {
  const config = join(folder, "map/config.json"),
    file = existsSync(config) && join(folder, `${JSON.parse(readFileSync(config, "utf8")).id}.html`);
  if (!file || !existsSync(file)) throw new Error(`${folder} has no page yet. Run node tools/build.mjs with it first.`);
  return file;
}

/** The file that a name such as "#town/region.json" stands for, or null for any other name. */
export function fileFor(name, town) {
  const [, where, path] = /^#(town|engine|maker)\/(.+)$/.exec(name) ?? [];
  if (!where) return null;
  if (where !== "town") return join(skill, where, path);
  const found = [join(town, "map", path), join(town, path), join(skill, "engine/blank", path)].find((file) => existsSync(file));
  if (!found) throw new Error(`The town has no ${path}. Build it with tools/build.mjs first.`);
  return found;
}
const ofThree = (name) => name === "three" || name.startsWith("three/");

/** For Vite. */
export const townPlugin = (town) => ({
  name: "town-files",
  enforce: "pre",
  resolveId(source, importer) {
    const file = fileFor(source, town);
    if (file) return file.replaceAll("\\", "/");
    return ofThree(source) ? this.resolve(source, join(skill, "engine/main.js"), { skipSelf: true }) : null;
  },
});

/** For Node. After this, `import("../engine/region.js")` loads the engine with the files of the town. */
export function registerTown(town) {
  const own = new Set(); // JSON of the town. That of packages is read by themselves.
  registerHooks({
    resolve(name, context, next) {
      const file = fileFor(name, town);
      if (file) {
        const found = next(pathToFileURL(file).href, context); // its address, also if the folder lies behind a link
        if (found.url.endsWith(".json")) own.add(found.url);
        return found;
      }
      return next(name, ofThree(name) ? { ...context, parentURL: pathToFileURL(join(skill, "engine/main.js")).href } : context);
    },
    load(url, context, next) {
      if (!own.has(url)) return next(url, context);
      return { format: "module", source: `export default ${readFileSync(fileURLToPath(url), "utf8")}`, shortCircuit: true };
    },
  });
}
