// The benchmark counts whether a model names what is not so good yet, and whether a town has a name of its own.
import assert from "node:assert/strict";
import test from "node:test";
import { draftOf } from "../bench/drafts.mjs";
import { orders } from "../bench/orders.mjs";
import { FLAWS, REAL, RUNS } from "../bench/words.mjs";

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
  for (const name of ["해랑포", "Haerangpo", "Noeulpo Station", "느티골 과수원"]) assert.doesNotMatch(name, REAL);
});

test("only a command that runs the tool counts as a make", () => {
  for (const command of ["node .claude/skills/town-diorama/tools/make.mjs town", 'cd "C:/a b" && node "C:/a b/tools/make.mjs" town', "node.exe tools/make.mjs town 2>&1 | tail -5"]) assert.match(command, RUNS);
  for (const command of ["cat tools/make.mjs", "ls tools; node --version && head -60 tools/make.mjs", "grep -n sites tools/make.mjs | head"]) assert.doesNotMatch(command, RUNS);
});

test("the first plan of a run is the one before the first make, even if that make found faults", () => {
  const call = (id, name, input, content, is_error = false) => [
      { event: { message: { content: [{ type: "tool_use", id, name, input }] } } },
      { event: { message: { content: [{ type: "tool_result", tool_use_id: id, content, is_error }] } } },
    ],
    plan = "C:\\bench\\run\\desk\\town\\plan.mjs",
    make = { command: "node tools/make.mjs town" },
    before = [...call(1, "Write", { file_path: plan, content: "a b" }, "ok"), ...call(2, "Edit", { file_path: plan, old_string: "b", new_string: "c" }, "ok"), ...call(3, "Bash", { command: "cat tools/make.mjs" }, "...")],
    after = [...call(4, "Bash", make, "Exit code 1\n3 to look at in the plan", true), ...call(5, "Edit", { file_path: plan, old_string: "c", new_string: "d" }, "ok"), ...call(6, "Bash", make, "Done in 30 s")];
  assert.deepEqual([...draftOf([...before, ...after])], [["town/plan.mjs", "a c"]]);
  assert.equal(draftOf(before), null, "a town that was never made has none");
  assert.equal(draftOf([...before, ...call(4, "Bash", make, "Permission for this tool use was denied.", true)]), null);
});

test("an order counts all that it asks for", () => {
  const town = { keys: new Set(["trams", "island"]), streams: new Set(["river"]), landmarks: new Set(["square"]), zones: new Set(["burgher"]), known: new Set(), theme: "european", size: 800, high: 20, texts: [], bridges: 2, count: () => 1 },
    missing = (order, more) => Object.entries(orders[order].has).filter(([, test]) => !test({ ...town, ...more })).map(([name]) => name);
  assert.deepEqual(missing("eucity"), ["다리 셋", "광장 둘"]);
  assert.deepEqual(missing("eucity", { bridges: 3, count: () => 2 }), []);
  assert.ok(!missing("euisland").includes("바다"), "an island lies in the sea");
  assert.ok(missing("euwalls").includes("성벽") && !missing("euwalls", { places: true, walls: true, texts: ["대성당"] }).some((name) => /성벽|교회/.test(name)));
});
