// The towns that come with the skill, two that have all they leave out, and one that is made up for a test.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const names = ["noeulpo", "deulmaru", "solyeoul", "fellenbruck", "portolume", "moeum", "markenau"];
/** Small towns that a single test asks for. */
export const helpers = ["bridges", "islet", "gruenwyl", "dapgol", "klosterau", "muehlau"];
export const example = (name) => fileURLToPath(new URL(["moeum", "markenau", ...helpers].includes(name) ? `./towns/${name}/` : `../skills/town-diorama/examples/${name}/`, import.meta.url));
/** A small town on level ground with two streets that cross. */
export const plain = (more = {}) => ({
  id: "plain", title: "빈터", size: 300, seed: 1, height: () => 2, zoneAt: () => "villa",
  streets: [{ kind: "secondary", lanes: 4, w: 14, p: [[-150, 0], [150, 0]] }, { kind: "minor", p: [[0, -150], [0, 150]] }],
  ...more,
});
/** A folder with the map that filesOf() has made. It is gone when the test ends. */
export function folderWith(files) {
  const town = mkdtempSync(join(tmpdir(), "diorama-"));
  process.on("exit", () => rmSync(town, { recursive: true, force: true }));
  mkdirSync(join(town, "map"));
  for (const [name, value] of Object.entries(files)) writeFileSync(join(town, "map", `${name}.json`), JSON.stringify(value));
  return town;
}
