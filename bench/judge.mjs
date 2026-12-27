// Shows pictures of the towns of run.mjs to judges who are not told who made them, and puts their marks beside the counts.
//   node bench/judge.mjs <folder of the runs> [--judges fable,opus]
// score.mjs has to come first. The towns that ship with the skill are judged as well, as a mark to measure the others by.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ask as askModel, picturesOf } from "./ask.mjs";
import { orders } from "./orders.mjs";

const root = fileURLToPath(new URL("../", import.meta.url)),
  { values, positionals: [out] } = parseArgs({ allowPositionals: true, options: { judges: { type: "string", default: "fable,opus" } } }),
  scores = JSON.parse(readFileSync(join(out, "scores.json"), "utf8")),
  MARKS = { layout: "땅의 짜임: 산, 물, 길, 중심이 그럴듯하게 놓였나", real: "그 나라의 작은 도시로 믿기나", rich: "볼거리와 변화가 있나, 비거나 되풀이되지 않나", clean: "겹침, 뜬 것, 끊긴 길, 이유 없는 빈 땅 같은 흠이 없나", order: "부탁한 것이 눈에 띄게 들어 있나" };
const schema = {
  type: "object", required: [...Object.keys(MARKS), "flaws", "best"],
  properties: { ...Object.fromEntries(Object.keys(MARKS).map((key) => [key, { type: "integer", minimum: 1, maximum: 10 }])), flaws: { type: "array", maxItems: 6, items: { type: "string" } }, best: { type: "string" } },
};

/** Asks one judge about the pictures in `folder`. */
async function ask(judge, folder, text, theme) {
  const prompt = `이 폴더의 1.png부터 8.png까지 여덟 장을 모두 Read로 열어 본다. 한 가상의 ${theme === "european" ? "옛 유럽 소도시(1950년 무렵까지의 모습)" : "한국 소도시"} 디오라마를 찍은 것이다. 1은 전경, 2~5는 네 구역, 6~8은 가까이다.
주문은 "${text}"였다. 아래를 1~10으로 매긴다. 5가 "쓸 수는 있으나 눈에 띄게 어색하다", 7이 "좋다", 9가 "흠을 찾기 어렵다"이다. 점수를 아끼지도 후하게 주지도 않는다.
${Object.entries(MARKS).map(([key, what]) => `- ${key}: ${what}`).join("\n")}
flaws에는 눈에 보이는 흠을 사진 번호와 함께 심한 것부터 여섯 개까지, best에는 가장 좋은 점 하나를 한국어로 짧게 적는다.`;
  const found = await askModel(judge, folder, prompt, schema);
  return found.failed ? found : { ...found, mean: Object.keys(MARKS).reduce((sum, key) => sum + found[key], 0) / Object.keys(MARKS).length };
}

const list = [
  ...scores.filter(({ page }) => page).map((o) => ({ name: o.name, town: o.town, size: o.what?.size ?? 600, text: orders[o.order].text, theme: orders[o.order].theme })),
  ...[["deulmaru", 400, "논과 산 사이의 작은 장터 마을"], ["noeulpo", 600, "뒤에 산이 있고 앞에 항구가 있는 도시"], ["fellenbruck", 600, "운하와 트램이 있는 유럽풍 소도시", "european"]]
    .filter(([, , , theme]) => scores.some((o) => orders[o.order].theme === theme)).map(([id, size, text, theme]) => ({ theme, name: `example-${id}`, town: join(root, "skills/town-diorama/examples", id), size, text })),
];
const file = join(out, "marks.json"),
  marks = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
for (const [i, { name, town, size, text, theme }] of list.entries()) {
  const folder = join(out, "judge", String(i + 1).padStart(2, "0")); // no name of a model in it
  if (values.judges.split(",").every((judge) => marks[name]?.[judge]?.mean)) continue;
  rmSync(folder, { recursive: true, force: true });
  const files = picturesOf(town, size, name in marks); // those of a judge who has failed will do for the next try
  mkdirSync(folder, { recursive: true });
  files.forEach((picture, i) => copyFileSync(picture, join(folder, `${i + 1}.png`)));
  const own = values.judges.split(",");
  marks[name] = { ...marks[name], ...Object.fromEntries(await Promise.all(own.map(async (judge) => [judge, marks[name]?.[judge]?.mean ? marks[name][judge] : await ask(judge, folder, text, theme)]))) };
  writeFileSync(file, JSON.stringify(marks, null, 1));
  console.log(`${name}: ${own.map((judge) => `${judge} ${marks[name][judge].mean?.toFixed(1) ?? marks[name][judge].failed}`).join(", ")}`);
}
