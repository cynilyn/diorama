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
import { orders } from "./orders.mjs";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { judges: { type: "string", default: "fable,opus" }, only: { type: "string", default: "" }, out: { type: "string" } } }),
  [before, after] = positionals.map((folder) => resolve(folder)),
  ASPECTS = { whole: "전체로 보아 어느 쪽이 더 잘 만든 디오라마인가", layout: "땅의 짜임(산, 물, 길, 중심)", real: "어딘가에 있을 법한 작은 도시로 믿기는 정도", rich: "볼거리와 변화", clean: "흠이 적은 정도" },
  // What is looked for in every town, what in those of one theme only, and what if the order asks for it. A judge who is
  // asked for a subway in an old European town looks for it in vain, and marks it as a flaw or not as he likes.
  CHECKS = {
    grey: "집들 사이의 쓰임 없는 회색 포장이나 맨바닥", alleys: "골목이나 길이 이어지지 않고 뚝 끊긴 끝", woods: "숲의 가장자리가 자로 자른 듯 곧은 것",
    copies: "똑같은 건물이 줄지어 되풀이되는 것", water: "강이나 물 위의 부자연스러운 얼룩과 경계", merged: "집이나 지붕이 서로 파고들거나 길을 밟은 것",
  },
  THEMES = {
    korean: { hills: "산이 산으로 보이지 않고 낮고 평평한 것", wires: "허공에서 끊긴 전선" },
    european: { ruler: "길이나 물이 자로 그은 듯 곧거나 바둑판인 것", hollow: "길가에만 집이 한 줄 서고 그 안쪽이 크게 빈 블록", tilted: "광장, 교회 같은 명소가 기울거나 뜨거나 묻힌 것" },
  },
  checksOf = (order) => {
    const { theme = "korean", has = {} } = orders[order] ?? {};
    return { ...CHECKS, ...THEMES[theme], ...("지하철역" in has ? { station: "부탁한 지하철역을 찾기 어려운 것" } : {}) };
  },
  AT_ONCE = 4; // questions
if (!after) throw new Error("node bench/compare.mjs <folder before> <folder after>");
const enumOf = { type: "string", enum: ["a", "same", "b"] },
  grade = { type: "integer", minimum: 0, maximum: 3 },
  shapeOf = (keys, type) => ({ type: "object", required: Object.keys(keys), properties: Object.fromEntries(Object.keys(keys).map((key) => [key, type])) }),
  schemaOf = (checks) => ({ type: "object", required: ["better", "a", "b", "why"], properties: { better: shapeOf(ASPECTS, enumOf), a: shapeOf(checks, grade), b: shapeOf(checks, grade), why: { type: "string" } } }),
  promptOf = (order, checks) => `이 폴더의 a1.png부터 a${VIEWS}.png, b1.png부터 b${VIEWS}.png까지 열여섯 장을 모두 Read로 열어 본다. ${orders[order]?.theme === "european" ? "옛 유럽 소도시(1950년 무렵까지의 모습)" : "한국 도시"}를 지어낸 디오라마의 두 판이다. 주문은 "${orders[order]?.text ?? ""}"였다. 번호가 같으면 같은 자리에서 찍은 것이다. 1은 전경, 2~5는 네 구역, 6~8은 가까이다.
better에는 항목마다 나은 쪽을 a, b로 적고, 견주어 보아도 차이가 없으면 same이라고 적는다.
${Object.entries(ASPECTS).map(([key, what]) => `- ${key}: ${what}`).join("\n")}
화면에 처음부터 없는 것(산, 물, 역 따위)은 부탁한 것이 아니면 흠이 아니다.
a와 b에는 판마다 아래의 흠이 얼마나 있는지를 따로 센다. 0은 없다, 1은 한 곳, 2는 두세 곳, 3은 여러 곳이다.
${Object.entries(checks).map(([key, what]) => `- ${key}: ${what}`).join("\n")}
why에는 가장 크게 달라 보인 것을 사진 번호와 함께 한국어 한두 문장으로 적는다.`;

const read = (folder) => new Map(JSON.parse(readFileSync(join(folder, "scores.json"), "utf8")).filter(({ page }) => page).map((o) => [o.name, o])),
  [old, now] = [before, after].map(read),
  unmade = [old, now].map((list, i) => [...[now, old][i].keys()].filter((name) => !list.has(name) && name.startsWith(values.only))),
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
    todo.push({ key, judge, swap: (i + j) % 2 === 1, first, second, checks: checksOf(now.get(name).order), order: now.get(name).order });
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let one; (one = todo.shift()); ) {
    const { key, judge, swap, first, second, checks, order } = one,
      folder = mkdtempSync(join(tmpdir(), "pictures-")); // far from the answers of the others, which a judge could read
    (swap ? [second, first] : [first, second]).forEach((list, k) => list.forEach((picture, n) => copyFileSync(picture, join(folder, `${"ab"[k]}${n + 1}.png`))));
    const { better, a, b, ...rest } = await ask(judge, folder, promptOf(order, checks), schemaOf(checks)),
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
const towns = names.map((name) => judges.map((judge) => told[`${name} ${judge}`]).filter((o) => o?.better)).filter((list) => list.length),
  all = towns.flat();
console.log(`\n${all.length} answers on ${towns.length} towns`);
// Only towns with a page on both sides can be compared, so that one which is finished at last would not be seen.
for (const [i, list] of unmade.entries()) if (list.length) console.log(`No page ${["before", "after"][i]}: ${list.join(", ")}`);
for (const what of Object.keys(ASPECTS)) {
  const [won, lost] = ["after", "before"].map((which) => all.filter(({ better }) => better[what] === which).length),
    // Two judges of one town see the same pictures, so that chance is reckoned with one vote for each town, and none where they disagree.
    votes = towns.map((list) => Math.sign(list.reduce((sum, { better }) => sum + (better[what] === "after") - (better[what] === "before"), 0))),
    both = towns.filter((list) => list.length > 1),
    agreed = both.filter((list) => list.every(({ better }) => better[what] === list[0].better[what])).length,
    [up, down] = [1, -1].map((sign) => votes.filter((vote) => vote === sign).length);
  console.log(`${what.padEnd(8)} after ${won}, before ${lost}, same ${all.length - won - lost}; towns ${up} : ${down}, chance ${chanceOf(Math.max(up, down), up + down).toFixed(3)}; judges agree on ${agreed} of ${both.length}${both.length > 3 && agreed < both.length / 2 ? ": too few to tell anything" : ""}`);
}
const mean = (list) => list.reduce((sum, n) => sum + n, 0) / (list.length || 1);
for (const what of new Set(all.flatMap(({ after }) => Object.keys(after)))) {
  const list = all.filter(({ after }) => what in after);
  console.log(`${what.padEnd(8)} ${mean(list.map(({ before }) => before[what])).toFixed(2)} -> ${mean(list.map(({ after }) => after[what])).toFixed(2)}${list.length < all.length ? ` (${list.length} answers)` : ""}`);
}
// Which of the two a judge sees first should not matter.
const first = all.filter(({ better, swap }) => better.whole === (swap ? "after" : "before")).length,
  second = all.filter(({ better, swap }) => better.whole === (swap ? "before" : "after")).length;
console.log(`The better one was shown as a ${first} times and as b ${second} times`);
