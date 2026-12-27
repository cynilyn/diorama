// docs/catalogue.md, where somebody looks up what can be asked for: that nothing is missing in it, and
// that each line tells a view that can be photographed.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { KINDS, ZONES } from "#maker/town.mjs";
import { folderOf, pageOf, readCatalogue, viewOf } from "../skills/town-diorama/tools/catalogue.mjs";
import { skill } from "../skills/town-diorama/tools/town-files.mjs";

const text = readFileSync(join(skill, "docs/catalogue.md"), "utf8"),
  groups = readCatalogue(text),
  items = groups.flatMap((group) => group.items);

test("whatever a plan can name has a line in the catalogue", () => {
  const told = new Set([...text.matchAll(/`"?([a-z0-9]+)"?`/gi)].map(([, word]) => word));
  const { known, look, tall, sport, water, landmark } = KINDS,
    all = [...known, ...Object.values(look).flat(), ...tall, ...landmark, ...sport.filter(Boolean), ...water,
      ...Object.keys(ZONES).filter((zone) => !["sea", "station", "school", "jetty", "seaside"].includes(zone))];
  assert.ok(all.length > 40);
  assert.deepEqual(all.filter((word) => !told.has(word)), [], "add a line to docs/catalogue.md");
});

test("each line has a name of its own, words and a view within its town", async () => {
  assert.equal(new Set(items.map(({ name }) => name)).size, items.length);
  assert.ok(items.length > 80 && groups.every(({ title, items: own }) => title && own.length));
  const sizes = new Map();
  for (const { name, how, look, view } of items) {
    assert.ok(name && how && look && view, name);
    const folder = folderOf(view.town);
    assert.ok(folder, `${name}: no town ${view.town}`);
    if (!sizes.has(folder)) sizes.set(folder, (await import(pathToFileURL(join(folder, "plan.mjs")).href)).plan.size);
    assert.ok(Math.max(Math.abs(view.x), Math.abs(view.z)) <= sizes.get(folder) / 2, `${name} is outside ${view.town}`);
  }
  // All of them at once, as each run of the whole check takes minutes.
  const odd = items.filter(({ view: { wide, el } }) => !(wide >= 20 && wide <= 400 && el >= 15 && el <= 60));
  assert.deepEqual(odd.map(({ name }) => name), [], "a view is 20 to 400 m wide, seen from 15 to 60 degrees");
});

test("a view that means nothing is refused", () => {
  assert.equal(viewOf(""), null);
  assert.deepEqual(viewOf("noeulpo 4,-5 60 20 30 겨울 눈"), { town: "noeulpo", x: 4, z: -5, wide: 60, az: 20, el: 30, words: ["겨울", "눈"] });
  assert.deepEqual(viewOf("noeulpo 4,-5 60 20 30 밤 거리").words, ["밤", "거리"]);
  for (const cell of ["noeulpo", "noeulpo 4 60 20 30", "noeulpo 4,5 60 20", "noeulpo 4,5 60 20 30 낮"]) assert.throws(() => viewOf(cell), /Not a view/, cell);
});

test("the page shows every line, and lets no text of the file become part of it", () => {
  const page = pageOf([{ title: "가 <b>", text: "`x` [여기](a.md)", items: [{ name: "나", how: "`y`", look: "<i>" }, { name: "다", how: "", look: "" }] }], { 나: "data:," });
  assert.match(page, /가 &lt;b>/);
  assert.match(page, /<code>x<\/code> 여기/);
  assert.match(page, /<img loading="lazy" src="data:," alt="나"><h3>나<\/h3><figcaption>&lt;i>/);
  assert.equal(page.match(/class="none"/g).length, 1);
});

test("the files that the documents point to are there", () => {
  for (const file of ["SKILL.md", "docs/plan.md", "docs/catalogue.md", "docs/checklist.md", "docs/lessons.md"]) {
    const own = readFileSync(join(skill, file), "utf8");
    for (const [, to] of own.matchAll(/\]\(([^)#]+)\)/g))
      if (!/^https?:/.test(to)) assert.ok(existsSync(join(skill, file, "..", to)), `${file}: ${to}`);
  }
});
