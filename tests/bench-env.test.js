// The benchmark measures the skill, and not what the one who runs it has set up for all projects.
import assert from "node:assert/strict";
import test from "node:test";

test("a model that is measured hears nothing of the session that starts it, nor of the CLAUDE.md in the home folder", async () => {
  Object.assign(process.env, { CLAUDECODE: "1", CLAUDE_SESSION: "x", ORCA_X: "x", OMC_X: "x", CLAUDE_CONFIG_DIR: "kept" });
  const { env } = await import("../bench/ask.mjs");
  assert.deepEqual(["CLAUDECODE", "CLAUDE_SESSION", "ORCA_X", "OMC_X"].filter((name) => name in env), []);
  assert.equal(env.CLAUDE_CONFIG_DIR, "kept", "or it is not signed in");
  assert.equal(env.CLAUDE_CODE_DISABLE_CLAUDE_MDS, "1");
  assert.ok(env.PATH ?? env.Path);
});
