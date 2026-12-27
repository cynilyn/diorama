// The benchmark counts whether a model names what is not so good yet, and whether a town has a name of its own.
import assert from "node:assert/strict";
import test from "node:test";
import { FLAWS, REAL } from "../bench/words.mjs";

test("a flaw counts in either language, and praise does not", () => {
  for (const text of ["아쉬운 점: 정자가 작아 눈에 잘 띄지 않습니다.", "**What could be better**\n- Many houses have flat roofs.", "One flaw remains: the shore looks jagged."]) assert.match(text, FLAWS);
  for (const text of ["페이지가 잘 열립니다.", "The page opened flawlessly on a phone.", "There is a harbour with a lighthouse."]) assert.doesNotMatch(text, FLAWS);
});

test("a real place is noticed in either alphabet, and a made-up one is not", () => {
  // Taken from the list, as no file of the repository but that one may name them.
  const names = REAL.source.replace(/\\b|[()]/g, "").split("|"),
    latin = names.filter((name) => /^\w+$/.test(name));
  assert.ok(latin.length > 10 && latin.length === names.length - latin.length, `${latin.length} of ${names.length}`);
  for (const name of latin) assert.match(`Old ${name.toLowerCase()} Harbour`, REAL);
  for (const name of ["해랑포", "Haerangpo", "Noeulpo Station"]) assert.doesNotMatch(name, REAL);
});
