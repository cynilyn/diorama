// Makes the web site with the example towns, for GitHub Pages:
//   node site/make.mjs [--publish]
// Writes .site/ with a page for each example, a picture of it, and index.html, which leads to them.
// Nothing of it belongs into main, which holds no pictures.
//   --publish   also puts it on the branch gh-pages of `origin` as its only commit, so that old pictures do not pile up
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { complete, openBrowser, start } from "../skills/town-diorama/tools/browser.mjs";
import { builtPage, isStarted, skill } from "../skills/town-diorama/tools/town-files.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  folder = join(root, ".site");
/** Where the site is, and the repository that it belongs to. */
export const REPOSITORY = "cynilyn/diorama",
  ADDRESS = `https://${REPOSITORY.replace("/", ".github.io/")}/`;
/** The towns on it, the first one largest, with the words that would ask for such a town. */
export const TOWNS = [
  { id: "noeulpo", name: "노을포", about: "600m, 산과 철길과 항구", ask: "뒤에 산이 있고 앞에 항구가 있는 도시" },
  { id: "solyeoul", name: "솔여울", about: "600m, 강이 휘감은 산골", ask: "강이 휘감아 도는 산골 읍내" },
  { id: "deulmaru", name: "들마루", about: "400m, 들 가운데의 장터", ask: "논 한가운데 장터 마을" },
  { id: "wanhoi", name: "灣海 · 완호이", about: "480m, 산과 부두 사이의 홍콩풍 도심", ask: "야시장과 부두가 있는 홍콩풍 도심" },
];

const card = ({ id, name, about, ask }) => `
  <a href="${id}.html">
    <img src="${id}.jpg" alt="${name}, 비스듬히 내려다본 모습" width="1600" height="850">
    <h2>${name}</h2>
    <p>${about}</p>
    <p class="ask">“${ask}”</p>
  </a>`;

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

/** What keeps the site from being published to `origin` under the addresses `emails` while `changed` files are not committed, or null. */
export function refusal({ origin, emails, changed }) {
  const [, path] = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)(.+?)(?:\.git)?$/.exec(origin) ?? [];
  if (path !== REPOSITORY) return `origin is ${origin}, not ${REPOSITORY} on GitHub.`;
  // Anybody can read who wrote a commit and who made it.
  if (!emails.every((email) => email.endsWith("@users.noreply.github.com"))) return "The address of the author is not one of GitHub that hides the own. See git var GIT_AUTHOR_IDENT and git var GIT_COMMITTER_IDENT.";
  if (changed) return `The site would show what is not committed:\n${changed}`;
  return null;
}
function mayPublish() {
  const why = refusal({ origin: git(root, "remote", "get-url", "--push", "origin"), emails: ["author", "committer"].map((who) => signed(who)[1]), changed: git(root, "status", "--porcelain") });
  if (why) throw new Error(why);
}
/** Puts the site on gh-pages. It has a repository of its own for a moment, and the author of this one. */
function publish() {
  mayPublish(); // once more, as somebody may have changed a file while the towns were built
  const origin = git(root, "remote", "get-url", "--push", "origin"),
    who = ["author", "committer"].flatMap((who) => ["name", "email"].flatMap((key, i) => ["-c", `${who}.${key}=${signed(who)[i]}`]));
  git(folder, "init", "--quiet", "--initial-branch=gh-pages");
  try {
    git(folder, "add", "--all");
    git(folder, ...who, "commit", "--quiet", `--message=The example towns of ${git(root, "rev-parse", "--short", "HEAD")}`);
    git(folder, "push", "--force", origin, "gh-pages");
  } finally {
    rmSync(join(folder, ".git"), { recursive: true, force: true });
  }
  console.log(`Published. ${ADDRESS} shows it in a minute or two.`);
}

/** The page that leads to the towns. */
export const indexPage = () => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>가상의 도시</title>
<meta name="description" content="세상에 없는 한국 소도시를 한 문장으로 만드는 AI 코딩 도구용 스킬">
<meta property="og:title" content="가상의 도시">
<meta property="og:description" content="세상에 없는 한국 소도시를 한 문장으로 만드는 AI 코딩 도구용 스킬">
<meta property="og:image" content="${ADDRESS}${TOWNS[0].id}.jpg">
<meta name="twitter:card" content="summary_large_image">
<style>
:root { --ink: #1c423e; --muted: #546f69; --edge: #1a423b22; font: 17px/1.6 "Malgun Gothic", "Apple SD Gothic Neo", sans-serif; }
body { margin: 0; color: var(--ink); background: #f8f8f3; }
main { max-width: 1120px; margin: auto; padding: 56px 24px 72px; }
h1 { margin: 0; font-size: 44px; line-height: 1.25; letter-spacing: -0.02em; }
header p { max-width: 620px; margin: 10px 0 36px; color: var(--muted); }
.towns { display: grid; grid-template-columns: repeat(3, 1fr); gap: 36px 28px; }
.towns a { color: inherit; text-decoration: none; }
.towns a:first-child { grid-column: 1 / -1; }
.towns a:focus-visible { outline: 3px solid #d3823e; outline-offset: 6px; }
img { display: block; width: 100%; height: auto; border-radius: 12px; }
.towns a:hover h2 { text-decoration: underline; text-underline-offset: 5px; }
h2 { margin: 14px 0 0; font-size: 24px; line-height: 1.3; }
.towns p { margin: 2px 0 0; color: var(--muted); }
.towns .ask { color: var(--ink); }
section { margin-top: 56px; }
pre { margin: 12px 0; padding: 14px 18px; overflow-x: auto; border: 1px solid var(--edge); border-radius: 10px; background: #fffefa; font: 15px/1.6 Consolas, Menlo, "Malgun Gothic", monospace; }
section a { color: #216b60; }
@media (max-width: 640px) { main { padding-top: 32px; } h1 { font-size: 34px; } .towns { grid-template-columns: 1fr; } }
</style></head><body><main>
<header><h1>가상의 도시</h1>
<p>세상에 없는 한국 소도시를 한 문장으로 만드는 AI 코딩 도구용 스킬입니다. 아래 도시는 모두 지어낸 곳입니다. 누르면 3D로 열립니다.</p></header>
<div class="towns">${TOWNS.map(card).join("")}
</div>
<section><h2>직접 만들기</h2>
<pre>npx skills add ${REPOSITORY}</pre>
<p>설치한 뒤 만들고 싶은 도시를 말합니다. 결과는 HTML 파일 하나이고, 인터넷 없이도 열립니다.</p>
<pre>/town-diorama 뒤에 산이 있고 앞에 항구가 있는 도시</pre>
<p><a href="https://github.com/${REPOSITORY}">GitHub에서 자세히 보기</a></p></section>
</main></body></html>
`;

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
  const browser = await openBrowser();
  try {
    await Promise.all(TOWNS.map(async ({ id }) => {
      const file = builtPage(join(skill, "examples", id)),
        page = await browser.newPage({ viewport: { width: 1600, height: 850 }, reducedMotion: "reduce" });
      await start(page, pathToFileURL(file).href);
      if (!(await page.evaluate(complete))) throw new Error(`${id} is still drawing after a long time.`);
      await page.screenshot({ path: join(folder, `${id}.jpg`), type: "jpeg", quality: 88, style: "#root > :not(#world) { opacity: 0 !important }" });
      writeFileSync(join(folder, `${id}.html`), readFileSync(file));
    }));
  } finally {
    await browser.close();
  }
  writeFileSync(join(folder, "index.html"), indexPage());
  writeFileSync(join(folder, ".nojekyll"), ""); // the pages are complete as they are
  console.log(`${join(folder, "index.html")}\n${TOWNS.length} towns`);
  if (publishing) publish();
}
if (isStarted(import.meta.url))
  await main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
