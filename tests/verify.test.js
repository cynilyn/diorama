// Which tests verify.mjs picks for a change, and how mutants.mjs changes a file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { changed, tryAll } from "./mutants.mjs";
import { named, testsFor } from "./verify.mjs";

test("the files that a module names are found from the root of the repository", () => {
  const text = `// such as "#engine/not-this.js"
    /** or "#engine/nor-this.js"
     * or "#engine/this.js" */
    import { a } from "#engine/walk.js"; import b from "../skills/town-diorama/tools/build.mjs"; import "./examples.mjs";
    import region from "#town/region.json"; import three from "three"; new URL("../skills/town-diorama/engine/style.css", import.meta.url); new URL("added.mjs", import.meta.url); run("tests/maps.mjs"); tone("road-paint.js");`;
  const found = named("tests/x.test.js", text);
  for (const file of ["#town", "skills/town-diorama/engine/style.css", "skills/town-diorama/engine/walk.js", "skills/town-diorama/tools/build.mjs", "tests/examples.mjs", "tests/added.mjs", "tests/maps.mjs", "skills/town-diorama/engine/road-paint.js"]) assert.ok(found.includes(file), file);
  assert.ok(!found.some((file) => /this\.js$/.test(file)), "a comment");
  assert.deepEqual(named("skills/town-diorama/engine/a/b.js", 'import "./c.js"; import "../d.js";'), ["skills/town-diorama/engine/a/c.js", "skills/town-diorama/engine/d.js"]);
});

test("a change is tested by what reaches it, at any distance", () => {
  const files = {
      "tests/a.test.js": ["engine/a.js"], "tests/b.test.js": ["engine/b.js"], "tests/wide/c.test.js": [], "tests/clean.test.js": [],
      "engine/a.js": ["engine/deep.js"], "engine/deep.js": ["engine/a.js"], "engine/b.js": ["#town"], "tests/wide-town.mjs": ["maker/town.mjs"],
    },
    tests = Object.keys(files).filter((file) => file.endsWith(".test.js")),
    forChange = (...paths) => testsFor(paths, tests, (file) => files[file] ?? []).filter((file) => file !== "tests/clean.test.js");
  assert.deepEqual(forChange("engine/deep.js"), ["tests/a.test.js"]);
  assert.deepEqual(forChange("#town"), ["tests/b.test.js"]);
  assert.deepEqual(forChange("maker/town.mjs"), ["tests/wide/c.test.js"], "through what is loaded before the test");
  assert.deepEqual(forChange("tests/b.test.js"), ["tests/b.test.js"]);
  assert.deepEqual(forChange("README.md"), []);
  for (const file of ["package.json", "tests/run.mjs", "skills/town-diorama/examples/noeulpo/places.js", "skills/town-diorama/engine/blank/places.js"]) assert.equal(forChange(file).length, 3, file);
  assert.deepEqual(testsFor(["README.md"], tests, () => []), ["tests/clean.test.js"]);
});

test("a rule is broken only where it is meant to be", () => {
  assert.equal(changed("a < 1 && b", "a < 1", "$&"), "$& && b");
  assert.throws(() => changed("a a", "a", "b"), /2 times/);
  assert.throws(() => changed("a", "c", "b"), /0 times/);
});

test("a list without rules to break is no success", () => assert.rejects(tryAll([]), /no mutants/));

test("a name that no test has is a failure, not a run of nothing", () => {
  const { status, stderr } = spawnSync(process.execPath, [fileURLToPath(new URL("./run.mjs", import.meta.url)), "tests/camera.test.js", "tests/gone.test.js"], { encoding: "utf8" });
  assert.equal(status, 1);
  assert.match(stderr, /tests\/gone\.test\.js/);
});
