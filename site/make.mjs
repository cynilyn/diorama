// Makes the web site with the example towns, for GitHub Pages:
//   node site/make.mjs [--publish]
// Writes .site/ with a page for each example, its pictures, and from page.mjs index.html and en.html, which lead to them.
// Nothing of it belongs into main, which holds no pictures.
//   --publish   also puts it on the branch gh-pages of `origin` as its only commit, so that old pictures do not pile up
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { complete, openBrowser, start } from "../skills/town-diorama/tools/browser.mjs";
import { builtPage, isStarted, skill } from "../skills/town-diorama/tools/town-files.mjs";
import { indexPage, TEXTS, WIDTHS } from "./page.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  folder = join(root, ".site");
/** Where the site is, and the repository that it belongs to. */
export const REPOSITORY = "cynilyn/diorama",
  ADDRESS = `https://${REPOSITORY.replace("/", ".github.io/")}/`;
/** What somebody may ask for, as an example in each language. */
export const ASK = { ko: "뒤에 산이 있고 앞에 항구가 있는 도시", en: "a town with a mountain behind it and a harbour in front" };
/** The towns on it, the first one largest. */
export const TOWNS = [
  { id: "noeulpo", name: "노을포", about: "600m, 산과 철길과 항구", en: { name: "Noeulpo", about: "600 m, a mountain, a railway and a harbour" } },
  { id: "solyeoul", name: "솔여울", about: "600m, 강이 휘감은 산골", en: { name: "Solyeoul", about: "600 m, a mountain town in a river bend" } },
  { id: "deulmaru", name: "들마루", about: "400m, 들 가운데의 장터", en: { name: "Deulmaru", about: "400 m, a market village among rice fields" } },
  { id: "fellenbruck", name: "펠렌브루크", about: "600m, 광장과 운하가 있는 유럽풍 마을", en: { name: "Fellenbruck", about: "600 m, an old European town with a square and a canal" } },
  { id: "portolume", name: "포르톨루메", about: "480m, 비탈에 층층이 선 남유럽풍 항구", en: { name: "Portolume", about: "480 m, a harbour of the European south on a slope" } },
  { id: "wanhoi", name: "灣海 · 완호이", about: "480m, 산과 부두 사이의 홍콩풍 도심", en: { name: "Wanhoi", about: "480 m, a city centre in the style of Hong Kong" } },
];

/** Runs a program and returns what it tells. Throws with its own words if it fails, was stopped or is not there. */
function run(program, args, cwd = root, env = process.env) {
  const { status, stdout, stderr, error } = spawnSync(program, args, { cwd, env, encoding: "utf8" });
  if (status !== 0) throw new Error(`${basename(program)} ${basename(args[0])}: ${error?.message ?? (stderr.trim() || "it was stopped")}`);
  return stdout.trim();
}
/** Without what a hook or an alias of git sets: it would lead from the folder of the site back to this repository. */
const elsewhere = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|PREFIX)$/i.test(key)));
const git = (cwd, ...args) => run("git", args, cwd, elsewhere);
/** The name and the address that git would write into a commit here: a variable or `author.email` goes before `user.email`. */
const signed = (who) => /^(.*) <(.*)> \d+ [-+]\d+$/.exec(git(root, "var", `GIT_${who.toUpperCase()}_IDENT`)).slice(1);

/** Throws unless the site may be published to `origin` under the addresses `emails`: all is committed, with no `changed` files, and `shown` tells that it is on main there. */
export function allow({ origin, emails, changed, shown }) {
  const [, path] = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)(.+?)(?:\.git)?$/.exec(origin) ?? [];
  if (path !== REPOSITORY) throw new Error(`origin is ${origin}, not ${REPOSITORY} on GitHub.`);
  // Anybody can read who wrote a commit and who made it.
  if (!emails.every((email) => email.endsWith("@users.noreply.github.com"))) throw new Error("The address of the author is not one of GitHub that hides the own. See git var GIT_AUTHOR_IDENT and git var GIT_COMMITTER_IDENT.");
  if (changed) throw new Error(`The site would show what is not committed:\n${changed}`);
  // Or the towns on it would come from other rules than those that people install.
  if (!shown) throw new Error("The site would show what is not on main of origin yet. Push that first.");
}
/** The last commit on main of origin. */
const published = () => git(root, "ls-remote", "origin", "refs/heads/main").split("\t")[0];
/** Whether that has the same files as this one. */
function isShown() {
  const commit = published();
  try {
    return git(root, "rev-parse", `${commit}^{tree}`) === git(root, "rev-parse", "HEAD^{tree}");
  } catch {
    throw new Error(`main of origin is at ${commit.slice(0, 7)}, which is not known here. Run git fetch origin first.`);
  }
}
function mayPublish() {
  allow({ origin: git(root, "remote", "get-url", "--push", "origin"), emails: ["author", "committer"].map((who) => signed(who)[1]), changed: git(root, "status", "--porcelain"), shown: isShown() });
}
/** Puts the site on gh-pages. It has a repository of its own for a moment, and the author of this one. */
function publish() {
  mayPublish(); // once more, as somebody may have changed a file while the towns were built
  const origin = git(root, "remote", "get-url", "--push", "origin"),
    who = ["author", "committer"].flatMap((who) => ["name", "email"].flatMap((key, i) => ["-c", `${who}.${key}=${signed(who)[i]}`]));
  git(folder, "init", "--quiet", "--initial-branch=gh-pages");
  try {
    git(folder, "add", "--all");
    git(folder, ...who, "commit", "--quiet", `--message=The example towns of ${published().slice(0, 7)}`);
    git(folder, "push", "--force", origin, "gh-pages");
  } finally {
    rmSync(join(folder, ".git"), { recursive: true, force: true });
  }
  console.log(`Published. ${ADDRESS} shows it in a minute or two.`);
}

/** The files beside a page that it leads to or shows, also for a link to it. */
export const filesOf = (html) => [...new Set([...html.matchAll(/\s(?:href|src|srcset|data-srcset|content)="([^"]+)"/g)].flatMap(([, list]) => list.split(", ").map((one) => one.replace(ADDRESS, "").split(/[ ?#]/)[0])).filter((file) => /^[\w-]+\.(html|webp|jpg)$/.test(file)))];
/** The page of a town with what a link to it shows in a chat, as the skill makes it for a file that has no address. */
export function linked(html, id) {
  const from = '<meta property="og:title"';
  if (html.split(from).length !== 2) throw new Error(`The page of ${id} has no title for a link.`);
  return html.replace(from, () => `<meta property="og:image" content="${ADDRESS}${id}.jpg">\n<meta property="og:url" content="${ADDRESS}${id}.html">\n<meta name="twitter:card" content="summary_large_image">\n${from}`);
}

const dataOf = (picture) => `data:image/png;base64,${picture.toString("base64")}`,
  HIDDEN = "#root > :not(#world) { opacity: 0 !important }",
  CLEAR = `${HIDDEN} html, body { background: none !important }`;
/** Runs in a page. The box of what is there in a picture, its soft shadow included, with some room above it, as x, y, width and height. */
async function boxOf(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const { width, height } = image,
    context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, width, height),
    rows = [],
    columns = [];
  for (let i = 0; i < width * height; i++) if (data[4 * i + 3] > 2) rows[Math.floor(i / width)] = columns[i % width] = true;
  const [x, y] = [columns.indexOf(true), Math.max(0, rows.indexOf(true) - 100)];
  return [x, y, columns.length - x, rows.length - y];
}
/** Runs in a page. The part `box` of a picture as WebP in base64, `wide` pixels wide. Its edges fade, as a shadow may go on there. */
async function webpOf({ source, box: [x, y, w, h], wide }) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = new OffscreenCanvas(wide, Math.round((wide * h) / w)),
    context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "destination-in";
  for (const [right, down] of [[canvas.width, 0], [0, canvas.height]]) {
    const fade = context.createLinearGradient(0, 0, right, down),
      edge = (0.035 * wide) / (right || down);
    for (const [at, color] of [[0, "#0000"], [edge, "#000"], [1 - edge, "#000"], [1, "#0000"]]) fade.addColorStop(at, color);
    context.fillStyle = fade;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.82 });
  return new Promise((done) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result.split(",")[1]);
    reader.readAsDataURL(blob);
  });
}

/** Opens a town, and calls `take(time)` once it is complete by day and once more by night. */
async function byDayAndNight(page, address, style, take) {
  await start(page, address);
  await page.addStyleTag({ content: style });
  for (const time of ["day", "night"]) {
    if (time === "night")
      await page.evaluate(() => {
        document.querySelector("canvas[data-still]").dataset.still = "false";
        document.getElementById("night").click();
      });
    if (!(await page.evaluate(complete))) throw new Error(`${address} is still drawing after a long time.`);
    await take(time);
  }
}
/** Writes the pictures of a town: the one that a link shows, and it alone as a piece of ground. Resolves to the size of that. */
async function pictures(browser, id, address) {
  const pages = await Promise.all([{ width: 1600, height: 850 }, { width: 1200, height: 1100 }].map((viewport) => browser.newPage({ viewport, deviceScaleFactor: 2, reducedMotion: "reduce" }))),
    [whole, alone] = pages,
    [w] = WIDTHS.slice(-1);
  let box;
  await start(whole, address);
  if (!(await whole.evaluate(complete))) throw new Error(`${id} is still drawing after a long time.`);
  await whole.screenshot({ path: join(folder, `${id}.jpg`), type: "jpeg", quality: 88, scale: "css", style: HIDDEN });
  await byDayAndNight(alone, address, CLEAR, async (time) => {
    const source = dataOf(await alone.screenshot({ omitBackground: true }));
    box ??= await alone.evaluate(boxOf, source);
    for (const wide of WIDTHS) writeFileSync(join(folder, `${id}-${time}-${wide}.webp`), await alone.evaluate(webpOf, { source, box, wide }), "base64");
  });
  await Promise.all(pages.map((page) => page.close()));
  return [w, Math.round((w * box[3]) / box[2])];
}

async function main() {
  const publishing = process.argv.includes("--publish");
  if (publishing) mayPublish(); // before the work, not after it
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  // Each needs a process of its own, as it registers the files of one town.
  for (const { id } of TOWNS) {
    const told = run(process.execPath, [join(skill, "tools/build.mjs"), join(skill, "examples", id)]);
    if (/ to look at in the plan:/.test(told)) throw new Error(`${id}: ${told}`);
  }
  const browser = await openBrowser(),
    sizes = {};
  try {
    // One after the other, as each keeps the graphics card busy with two pages.
    for (const { id } of TOWNS) {
      const file = builtPage(join(skill, "examples", id)),
        address = pathToFileURL(file).href;
      writeFileSync(join(folder, `${id}.html`), linked(readFileSync(file, "utf8"), id));
      sizes[id] = await pictures(browser, id, address);
    }
  } finally {
    await browser.close();
  }
  const bytes = TOWNS.map(({ id }) => statSync(join(folder, `${id}.html`)).size),
    megabytes = (bytes.reduce((sum, n) => sum + n, 0) / bytes.length / 1e6).toFixed(1),
    pages = Object.entries(TEXTS).map(([language, { file }]) => [file, indexPage(TOWNS, sizes, { repository: REPOSITORY, address: ADDRESS, ask: ASK, megabytes }, language)]);
  for (const [file, page] of pages) writeFileSync(join(folder, file), page);
  const lost = pages.flatMap(([, page]) => filesOf(page)).filter((file) => !existsSync(join(folder, file)));
  if (lost.length) throw new Error(`A first page leads to ${lost.join(", ")}, which nobody has made.`);
  writeFileSync(join(folder, ".nojekyll"), ""); // the pages are complete as they are
  console.log(`${join(folder, "index.html")}\n${TOWNS.length} towns`);
  if (publishing) publish();
}
if (isStarted(import.meta.url))
  await main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
