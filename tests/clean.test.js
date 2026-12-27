// The skill may be given to anybody. This looks for what can be found by its words and its files:
// pictures and data, names of cities, brands and map services, requests to the network, and people.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url)),
  made = new Set(["node_modules", "map", "shots"]),
  texts = new Set([".js", ".mjs", ".json", ".md", ".css", ".html", ""]);
function* files(folder) {
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (made.has(entry.name)) continue; // node_modules may be a link to those of another working tree
    if (entry.isDirectory()) {
      if (!entry.name.startsWith(".")) yield* files(path);
    } else if (entry.name !== ".git") yield path; // a file, not a folder, in a second working tree
  }
}
const all = [...files(".")],
  own = all.filter((path) => !/clean\.test\.js$/.test(path) && !(/examples|towns/.test(path) && path.endsWith(".html")));
const without = (found, why) => assert.deepEqual(found, [], why);
const lines = (paths, pattern) => paths.flatMap((path) =>
  readFileSync(join(root, path), "utf8").split("\n").flatMap((line, i) => (pattern.test(line) ? [`${path}:${i + 1} ${line.trim().slice(0, 120)}`] : [])));

test("there are no pictures, fonts or data beside the code", () => {
  without(own.filter((path) => !texts.has(extname(path))), "files of another kind");
});

test("no large city, brand or map service is named in the code", () => {
  const names = /seoul|busan|incheon|daejeon|서울|부산|인천|대전|대구|광주|starbucks|스타벅스|lotte|롯데|이마트|삼성|samsung|openstreetmap|\bosm\b|vworld|naver|네이버|kakao|카카오|google|구글|국토|국가기본도/i;
  // bench/ looks for them in what the models make. It does not come along with the skill.
  without(lines(own.filter((path) => !/^bench[\\/]/.test(path) && !path.endsWith(".md") && !path.endsWith("package-lock.json")), names));
});

test("nobody and no computer is named", () => {
  without(lines(own.filter((path) => !path.endsWith("package-lock.json")), /[\w.+-]+@[\w-]+\.[a-z]{2,}|[A-Z]:[\\/]+Users|\/home\/\w|\/Users\/\w/));
});

test("the engine asks the network for nothing", () => {
  const code = own.filter((path) => /engine|maker|examples/.test(path));
  without(lines(code, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource/));
  // Addresses are names of formats, not of places to ask.
  without(lines(code, /https?:\/\//).filter((line) => !/www\.w3\.org/.test(line)));
});

test("only the licence of what is used comes along", () => {
  const { dependencies } = JSON.parse(readFileSync(join(root, "skills/town-diorama/package.json"), "utf8"));
  assert.deepEqual(Object.keys(dependencies).sort(), ["playwright-core", "three", "vite"]);
  assert.ok(existsSync(join(root, "THIRD-PARTY.md")));
});
