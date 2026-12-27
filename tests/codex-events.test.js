// What the benchmark reads from a session of Codex, also from one that was stopped in the middle of a line.
import assert from "node:assert/strict";
import test from "node:test";
import { eventsOf } from "../bench/codex.mjs";

const line = (payload, timestamp = "2026-01-01T00:00:05.000Z") => JSON.stringify({ timestamp, type: "event_msg", payload }),
  started = Date.parse("2026-01-01T00:00:00.000Z"),
  item = (more, times) => line({ type: "item_completed", item: { id: "1", ...more }, ...times });

test("commands, pictures and answers become events with their times", () => {
  const told = eventsOf([
    item({ type: "CommandExecution", command: ["pwsh", "-c", "ls"], aggregated_output: "plan.mjs" }, { started_at_ms: started + 1000, completed_at_ms: started + 2000 }),
    line({ type: "token_count", info: { total_token_usage: { input_tokens: 3e6, cached_input_tokens: 1e6, output_tokens: 1e6 } } }),
    line({ type: "task_complete", last_agent_message: "done" }),
  ].join("\n"), started, [8, 0.4, 40]);
  assert.deepEqual(told.slice(0, 2).map(({ at }) => at), [1000, 2000]);
  assert.equal(told[0].event.message.content[0].input.command, "ls");
  const { event } = told.at(-1);
  assert.ok(event.subtype === "success" && event.result === "done" && Math.abs(event.total_cost_usd - 56.4) < 1e-9);
});

test("a session that was cut off, or tells less, is read as far as it goes", () => {
  const told = eventsOf([item({ type: "CommandExecution", command: "ls -la" }), item({ type: "FileChange" }), '{"timestamp":"2026-01-01T00:0'].join("\n"), started, [1, 1, 1]);
  assert.equal(told[0].event.message.content[0].input.command, "ls -la");
  assert.ok(told.every(({ at }) => at === 5000));
  assert.equal(told.at(-1).event.subtype, "none");
});
