// The page around a town in Korean and in English, and the English names of its places.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { englishNames, romanised } from "#maker/english-names.mjs";
import { complete, filesOf } from "#maker/town.mjs";
import { LANGUAGES, languageOf, WORDS } from "../skills/town-diorama/engine/page-words.js";
import { LANDMARKS } from "../skills/town-diorama/engine/landmark-kinds.js";
import { readView, writeLanguage, writeView } from "../skills/town-diorama/engine/view-address.js";
import { plain } from "./examples.mjs";

const HANGUL = /[가-힣]/;
const named = (title, id, names, english) => englishNames({ title, id, english, sites3d: names.map((name) => [name, 0, 0, 1]) });

test("whose browser is Korean reads Korean, everybody else English, and the address goes before that", () => {
  assert.equal(languageOf("", ["ko-KR", "en"]), "ko");
  for (const preferred of [["en-US", "ko"], ["de"], ["kok-IN"], [], undefined]) assert.equal(languageOf("", preferred), "en");
  assert.equal(languageOf("?lang=en", ["ko"]), "en");
  assert.equal(languageOf("?at=0,0,0,1,0,30&lang=ko-KR", ["en"]), "ko");
  for (const search of ["?lang=fr", "?lang=", "?lang=constructor"]) assert.equal(languageOf(search, ["ko"]), "ko", "an unknown language changes nothing");
});

test("each text is there in both languages, with the same places to fill in", () => {
  assert.deepEqual(Object.keys(LANGUAGES), ["ko", "en"]);
  const holes = (text) => [...text.matchAll(/\{\w+\}/g)].map(([hole]) => hole).sort();
  for (const [key, pair] of Object.entries(WORDS)) {
    const [korean, english] = pair;
    assert.equal(pair.length, 2, key);
    assert.match(korean, HANGUL, key);
    assert.ok(english.trim() && !HANGUL.test(english), key);
    assert.deepEqual(holes(korean), holes(english), key);
  }
});

test("no other module of the page writes Korean words of its own", () => {
  for (const file of ["main.js", "town-map.js", "environment.js", "walk.js"]) {
    const code = readFileSync(new URL(`../skills/town-diorama/engine/${file}`, import.meta.url), "utf8").replaceAll(/^\s*(\/\/|\/?\*).*$/gm, "");
    assert.doesNotMatch(code, HANGUL, file);
  }
});

test("the address keeps the language and the view beside each other", () => {
  const both = writeLanguage("?at=0.4,0.3,-0.6,0.9,26,30&lang=ko", "en");
  assert.equal(both, "?at=0.4,0.3,-0.6,0.9,26,30&lang=en");
  assert.equal(languageOf(writeView(both, readView(both)), ["ko"]), "en");
  assert.equal(writeLanguage("", "ko"), "?lang=ko");
});

test("places have English names without a word in the plan", () => {
  const places = { 광장: "Square", "시장 광장": "Market square", 남문: "South gate", "영주의 성": "Lord's castle", "역 앞 광장": "Station square", "학교 앞": "By the school", 강다리: "River bridge", 은행나무길: "Ginkgo tree road", 금산사: "Geumsansa", 산사: "Mountain temple", 우체국: "Post office", 파출소: "Police box", 소나무: "Pine tree", 국제공항: "International airport", "성 니콜라스 성당": "St Nikollaseu church", "교회와 여관": "Church and inn", "언덕 위 교회": "Church above the hill", "역 뒤": "Behind the station", "학교 옆": "Beside the school", 회의: "Hoeui", 한마음아파트: "Hanmaeum apartments" };
  assert.deepEqual(named("가", "a", Object.keys(places)).places, Object.values(places));
  for (const { name } of Object.values(LANDMARKS)) assert.doesNotMatch(named("가", "a", [name]).places[0], /Gwang|Yebae|Pung/, name);
});

test("a town is called after its id, and what has its name likewise", () => {
  assert.deepEqual(named("솔여울", "solyeoul", ["솔여울역", "솔여울초등학교", "솔여울"]), { title: "Solyeoul", places: ["Solyeoul Station", "Solyeoul Primary School", "Solyeoul"] });
  assert.equal(named("灣海", "old-harbour", []).title, "Old Harbour");
  assert.deepEqual(named("Fellenbruck", "f", ["Market square", "Café"]), { title: "Fellenbruck", places: ["Market square", "Café"] }, "what is in Latin letters stays");
  assert.deepEqual(named("Stein", "stein", ["Steiner Tor", "Steinbrücke", "Stein's mill"]).places, ["Steiner Tor", "Steinbrücke", "Stein's mill"]);
});

test("the plan may tell better names", () => {
  assert.deepEqual(named("솔여울", "solyeoul", ["오일장", "솔여울역"], { 솔여울: "Pine Rapids", 오일장: "Market day" }), { title: "Pine Rapids", places: ["Market day", "Pine Rapids Station"] });
  for (const english of ["Fellenbruck", ["a"], { 광장: "" }, { 광장: 3 }, { 광장: "광장" }, null]) assert.throws(() => complete(plain({ english })), /`english` gives names/);
  // Models name the school and the shops as well, which stand on no list. Nothing is wrong with that.
  assert.deepEqual(filesOf(plain({ english: { 장터: "Market" } })).config.english, { title: "Plain", places: [] });
  complete(plain({ rail: [[-150, 80], [150, 80]], stations: [{ name: "치겔아우역", x: 0, z: 80 }], english: { 치겔아우역: "Ziegelau Station" } }));
  assert.equal(named("가", "a", [], { 가: " Pine " }).title, "Pine");
  const { config, region } = filesOf(complete(plain({ sites3d: [["시장", 0, 40, 1], ["빈터", 40, 0, 1]], english: { 시장: "Fish market" } })));
  assert.deepEqual(config.english, { title: "Plain", places: ["Fish market", "Plain"] });
  assert.deepEqual(region.sites.map(({ name }) => name), ["시장", "빈터"], "the Korean page keeps its own");
  assert.deepEqual(filesOf(plain()).config.english, { title: "Plain", places: [] });
});

test("an unknown word is written as it sounds", () => {
  for (const [korean, latin] of [["노을", "noeul"], ["벚꽃", "beotkkot"], ["신라", "silla"], ["국어", "gugeo"], ["달래", "dallae"], ["A1 밭", "A1 bat"]]) assert.equal(romanised(korean), latin);
});
