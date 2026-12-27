// Puts the same towns before and after a change of the skill side by side, and asks judges which is the better one.
//   node bench/compare.mjs <folder before> <folder after> [--judges fable,opus] [--only middle] [--out <file>]
// Both folders come from again.mjs or run.mjs, and towns of the same name belong together. Marks from 1 to 10 hardly
// move, as a judge takes 7 for whatever is good. Which of two pictures is the better one is told far more surely.
// Nobody is told which one is new: one judge sees it as "a" and the other as "b", and that changes from town to town.
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ask, picturesOf, VIEWS } from "./ask.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { judges: { type: "string", default: "fable,opus" }, only: { type: "string", default: "" }, out: { type: "string" } } }),
  [before, after] = positionals.map((folder) => resolve(folder)),
  ASPECTS = { whole: "전체로 보아 어느 쪽이 더 잘 만든 디오라마인가", layout: "땅의 짜임(산, 물, 길, 중심)", real: "어딘가에 있을 법한 작은 도시로 믿기는 정도", rich: "볼거리와 변화", clean: "흠이 적은 정도" },
  CHECKS = {
    grey: "집들 사이의 쓰임 없는 회색 포장이나 맨바닥", alleys: "골목이나 길이 이어지지 않고 뚝 끊긴 끝", woods: "숲의 가장자리가 자로 자른 듯 곧은 것", hills: "산이 산으로 보이지 않고 낮고 평평한 것",
    station: "부탁한 지하철역을 찾기 어려운 것", copies: "똑같은 건물이 줄지어 되풀이되는 것", wires: "허공에서 끊긴 전선", water: "강이나 물 위의 부자연스러운 얼룩과 경계",
  },
  AT_ONCE = 4; // questions
if (!after) throw new Error("node bench/compare.mjs <folder before> <folder after>");
const enumOf = { type: "string", enum: ["a", "same", "b"] },
  grade = { type: "integer", minimum: 0, maximum: 3 },
  shapeOf = (keys, type) => ({ type: "object", required: Object.keys(keys), properties: Object.fromEntries(Object.keys(keys).map((key) => [key, type])) }),
  schema = { type: "object", required: ["better", "a", "b", "why"], properties: { better: shapeOf(ASPECTS, enumOf), a: shapeOf(CHECKS, grade), b: shapeOf(CHECKS, grade), why: { type: "string" } } },
  prompt = `이 폴더의 a1.png부터 a${VIEWS}.png, b1.png부터 b${VIEWS}.png까지 열여섯 장을 모두 Read로 열어 본다. 같은 설계도로 지은 가상의 소도시 디오라마의 두 판이다. 번호가 같으면 같은 자리에서 찍은 것이다. 1은 전경, 2~5는 네 구역, 6~8은 가까이다.
better에는 항목마다 나은 쪽을 a, b로 적고, 견주어 보아도 차이가 없으면 same이라고 적는다.
${Object.entries(ASPECTS).map(([key, what]) => `- ${key}: ${what}`).join("\n")}
a와 b에는 판마다 아래의 흠이 얼마나 있는지를 따로 센다. 0은 없다, 1은 한 곳, 2는 두세 곳, 3은 여러 곳이다.
${Object.entries(CHECKS).map(([key, what]) => `- ${key}: ${what}`).join("\n")}
why에는 가장 크게 달라 보인 것을 사진 번호와 함께 한국어 한두 문장으로 적는다.`;

const read = (folder) => new Map(JSON.parse(readFileSync(join(folder, "scores.json"), "utf8")).filter(({ page }) => page).map((o) => [o.name, o])),
  [old, now] = [before, after].map(read),
  names = [...now.keys()].filter((name) => old.has(name) && name.startsWith(values.only)),
  judges = values.judges.split(","),
  file = resolve(values.out ?? join(after, "compared.json")),
  told = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {},
  todo = [];
for (const [i, name] of names.entries()) {
  const [first, second] = [old, now].map((list) => picturesOf(list.get(name).town, list.get(name).what?.size ?? 600, true));
  for (const [j, judge] of judges.entries()) {
    const key = `${name} ${judge}`;
    if (told[key]?.better) continue;
    todo.push({ key, judge, swap: (i + j) % 2 === 1, first, second });
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let one; (one = todo.shift()); ) {
    const { key, judge, swap, first, second } = one,
      folder = mkdtempSync(join(tmpdir(), "pictures-")); // far from the answers of the others, which a judge could read
    (swap ? [second, first] : [first, second]).forEach((list, k) => list.forEach((picture, n) => copyFileSync(picture, join(folder, `${"ab"[k]}${n + 1}.png`))));
    const { better, a, b, ...rest } = await ask(judge, folder, prompt, schema),
      side = { a: swap ? "after" : "before", b: swap ? "before" : "after", same: "same" };
    told[key] = better ? { better: Object.fromEntries(Object.entries(better).map(([what, which]) => [what, side[which]])), [side.a]: a, [side.b]: b, swap, ...rest } : rest;
    rmSync(folder, { recursive: true, force: true });
    writeFileSync(file, JSON.stringify(told, null, 1));
    console.log(`${key}: ${better ? told[key].better.whole : rest.failed}`);
  }
}));

/** How likely so clear a result is if both are equally good: the chance of at least `most` of `n` throws of a coin on one of its sides. */
function chanceOf(most, n) {
  let sum = 0;
  for (let k = most, c = 1; k <= n; k++) {
    c = 1;
    for (let i = 0; i < k; i++) c = (c * (n - i)) / (i + 1);
    sum += c / 2 ** n;
  }
  return Math.min(1, 2 * sum);
}
const towns = names.map((name) => Object.entries(told).filter(([key, o]) => o.better && key.startsWith(`${name} `)).map(([, o]) => o)).filter((list) => list.length),
  all = towns.flat();
console.log(`\n${all.length} answers on ${towns.length} towns`);
for (const what of Object.keys(ASPECTS)) {
  const [won, lost] = ["after", "before"].map((which) => all.filter(({ better }) => better[what] === which).length),
    // Two judges of one town see the same pictures, so that chance is reckoned with one vote for each town, and none where they disagree.
    votes = towns.map((list) => Math.sign(list.reduce((sum, { better }) => sum + (better[what] === "after") - (better[what] === "before"), 0))),
    [up, down] = [1, -1].map((sign) => votes.filter((vote) => vote === sign).length);
  console.log(`${what.padEnd(8)} after ${won}, before ${lost}, same ${all.length - won - lost}; towns ${up} : ${down}, chance ${chanceOf(Math.max(up, down), up + down).toFixed(3)}`);
}
const mean = (list) => list.reduce((sum, n) => sum + n, 0) / (list.length || 1);
for (const what of Object.keys(CHECKS)) console.log(`${what.padEnd(8)} ${mean(all.map(({ before }) => before[what])).toFixed(2)} -> ${mean(all.map(({ after }) => after[what])).toFixed(2)}`);
