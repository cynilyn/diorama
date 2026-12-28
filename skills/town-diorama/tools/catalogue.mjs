// Puts a picture beside every line of docs/catalogue.md, as one page to leaf through:
//   node tools/catalogue.mjs [word …]
// With words, only the lines that have one of them in their name are taken again; the others keep the
// pictures of the last time. Builds the towns that the lines name, and writes shots/catalogue.html.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { complete, openBrowser, start } from "./browser.mjs";
import { groundOf } from "./shoot.mjs";
import { builtPage, isStarted, skill } from "./town-files.mjs";

const UNIT = 150,
  VIEWPORT = { width: 960, height: 600 },
  PAGES = 3; // that draw at once
/** What may follow a view, and the button of the page that does it. */
export const WORDS = {
  밤: "#night", 봄: "[data-season=spring]", 여름: "[data-season=summer]", 가을: "[data-season=autumn]", 겨울: "[data-season=winter]",
  흐림: "[data-weather=cloudy]", 비: "[data-weather=rain]", 눈: "[data-weather=snow]", 거리: "#walk",
};
const STREET = "거리"; // as someone in the street near x, z sees it who looks along az

/** Where a town lies that a line names: beside the examples, or among those that only try things out. */
export const folderOf = (town) =>
  [join(skill, "examples", town), join(skill, "../../tests/towns", town)].find((folder) => existsSync(join(folder, "plan.mjs")));

/** The view that a cell such as `noeulpo 45,-120 60 20 30 밤` tells, or null for an empty one. */
export function viewOf(cell) {
  if (!cell) return null;
  const [town, place = "", ...rest] = cell.split(/\s+/),
    numbers = [...place.split(","), ...rest.slice(0, 3)].map((text) => (text ? Number(text) : NaN)),
    words = rest.slice(3);
  if (numbers.length !== 5 || !numbers.every(Number.isFinite) || words.some((word) => !(word in WORDS)))
    throw new Error(`Not a view such as "noeulpo 45,-120 60 20 30": ${cell}`);
  const [x, z, wide, az, el] = numbers;
  return { town, x, z, wide, az, el, words };
}

/** The groups of the catalogue as { title, text, items: [{ name, how, look, view }] }. */
export function readCatalogue(text) {
  return text.split(/^## /m).slice(1).map((part) => {
    const [title, ...lines] = part.split(/\r?\n/),
      items = lines.filter((line) => line.startsWith("|")).slice(2).map((line) => {
        const [name, how, look, cell] = line.split("|").slice(1, -1).map((field) => field.trim());
        return { name, how, look, view: viewOf(cell) };
      });
    return { title, text: lines.filter((line) => line && !line.startsWith("|")).join(" "), items };
  });
}

const plain = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const marked = (text) => plain(text).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");

/** The page. `pictures` has the address of the picture of an item by its name. */
export const pageOf = (groups, pictures) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>도감</title><style>
:root{color-scheme:light dark}
body{margin:0 auto;max-width:1400px;padding:24px;font:15px/1.55 system-ui,"Malgun Gothic",sans-serif}
nav{display:flex;flex-wrap:wrap;gap:6px 16px;margin:12px 0 28px}h2{margin:40px 0 4px;font-size:21px}p{margin:0 0 14px;max-width:70ch}
.items{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:22px 16px}
figure{margin:0}img,.none{display:block;width:100%;aspect-ratio:8/5;object-fit:cover;border-radius:8px;background:#8882}
h3{margin:8px 0 0;font-size:16px}figcaption{font-size:14px}code{font-size:.92em;background:#8882;border-radius:4px;padding:0 4px}
</style></head><body><h1>도감</h1>
<nav>${groups.map(({ title }, i) => `<a href="#g${i}">${plain(title)}</a>`).join("")}</nav>
${groups.map(({ title, text, items }, i) => `<h2 id="g${i}">${plain(title)}</h2><p>${marked(text)}</p><div class="items">
${items.map(({ name, how, look }) => `<figure>${pictures[name] ? `<img loading="lazy" src="${pictures[name]}" alt="${plain(name)}">` : '<div class="none"></div>'}<h3>${plain(name)}</h3><figcaption>${marked(look)}<br>쓰는 법: ${marked(how)}</figcaption></figure>`).join("\n")}
</div>`).join("\n")}</body></html>
`;

async function main(only) {
  const groups = readCatalogue(readFileSync(join(skill, "docs/catalogue.md"), "utf8")),
    items = groups.flatMap((group) => group.items),
    shots = join(skill, "shots/catalogue"),
    wanted = items.filter(({ name, view }) => view && folderOf(view.town) && (!only.length || only.some((word) => name.includes(word))));
  if (!wanted.length) throw new Error("No line of the catalogue has that name and a view.");
  mkdirSync(shots, { recursive: true });
  const fileOf = (name) => join(shots, `${name.replace(/[^\p{L}\p{N}]+/gu, "_")}.jpg`),
    towns = [...new Set(wanted.map(({ view }) => view.town))];
  for (const town of towns) {
    const made = spawnSync(process.execPath, [join(skill, "tools/build.mjs"), folderOf(town)], { encoding: "utf8" });
    if (made.status) throw new Error(made.stdout + made.stderr);
  }
  const browser = await openBrowser(),
    jobs = towns.map((town) => ({ town, items: wanted.filter(({ view }) => view.town === town) }));
  const wrong = [];
  /** Takes the pictures of one town, each in the light and the weather that its line asks for. */
  async function take({ town, items: own }) {
    const page = await browser.newPage({ viewport: VIEWPORT, reducedMotion: "reduce" });
    page.on("pageerror", (error) => wrong.push(`${town}: ${error.message}`));
    await start(page, pathToFileURL(builtPage(folderOf(town))).href);
    await page.addStyleTag({ content: "#root > :not(#world) { opacity: 0 !important }" });
    const ground = groundOf(JSON.parse(readFileSync(join(folderOf(town), "map/region.json"), "utf8")));
    const rest = async (change, value) => {
      await page.evaluate(() => { document.querySelector("canvas[data-still]").dataset.still = "false"; });
      await page.evaluate(change, value);
      if (!(await page.evaluate(complete))) wrong.push(`${town} is still drawing after a long time`);
    };
    const press = (button) => rest((selector) => document.querySelector(selector).click(), button);
    const clear = async () => { for (const word of ["season=summer", "weather=clear"]) await press(`[data-${word}]`); };
    await clear(); // a plan may open its page in another season
    for (const { name, view: { x, z, wide, az, el, words } } of own) {
      const at = [x / UNIT, ground(x / UNIT, z / UNIT), z / UNIT, wide / UNIT, az, el].join(",");
      await rest((detail) => dispatchEvent(new CustomEvent("diorama:view", { detail })), `?at=${at}`);
      for (const word of words) if (word !== STREET) await press(WORDS[word]);
      if (words.includes(STREET)) {
        await press(WORDS[STREET]);
        if (!(await page.evaluate(() => document.body.classList.contains("walking")))) wrong.push(`${name}: no street to walk in`);
      }
      await page.screenshot({ path: fileOf(name), type: "jpeg", quality: 82 });
      if (words.includes(STREET)) await press(".walk-exit");
      if (words.includes("밤")) await press(WORDS.밤);
      if (words.some((word) => word !== "밤" && word !== STREET)) await clear();
    }
    await page.close();
  }
  try {
    await Promise.all(Array.from({ length: PAGES }, async () => { for (let job; (job = jobs.shift()); ) await take(job); }));
  } finally {
    await browser.close();
  }
  if (wrong.length) throw new Error(wrong.join("\n"));
  const pictures = Object.fromEntries(items.filter(({ name }) => existsSync(fileOf(name))).map(({ name }) =>
    [name, `data:image/jpeg;base64,${readFileSync(fileOf(name)).toString("base64")}`]));
  const file = join(skill, "shots/catalogue.html");
  writeFileSync(file, pageOf(groups, pictures));
  const without = items.filter(({ name }) => !pictures[name]).map(({ name }) => name);
  console.log(`${wanted.length} pictures taken. ${file} shows ${Object.keys(pictures).length} of ${items.length}.${without.length ? ` No picture: ${without.join(", ")}.` : ""}`);
}

if (isStarted(import.meta.url))
  await main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
