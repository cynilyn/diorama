// Runs a model with Codex instead of Claude Code, and tells what it did in the words of Claude Code, so that score.mjs counts both alike.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * What `codex` is started with. The page is made by programs that start others, which its sandbox on Windows
 * does not allow, so there is none. That is why the desk of the model holds nothing but the skill.
 */
export const argsOf = (model) => ["exec", "--json", "--ignore-user-config", "--disable", "hooks", "--no-subagents", "-m", model, "-s", "danger-full-access", "-c", "approval_policy=never", "-"];

/** The file in which Codex keeps a session, with the times and the pictures that its output leaves out. */
export function sessionOf(output) {
  const id = /"thread_id":"([\w-]+)"/.exec(output)?.[1],
    folder = join(process.env.CODEX_HOME ?? join(homedir(), ".codex"), "sessions");
  const file = id && existsSync(folder) && readdirSync(folder, { recursive: true }).map(String).find((path) => path.endsWith(`${id}.jsonl`));
  return file ? readFileSync(join(folder, file), "utf8") : "";
}

/** The text of a session as the events of Claude Code, { at, event } each. `prices` are dollars for a million tokens: fresh, cached, written. */
export function eventsOf(session, started, prices) {
  const events = [], path = (url) => (url.startsWith("file:") ? fileURLToPath(url) : url);
  let used = {}, said = "", ended = "none", turns = 0;
  const call = (id, name, input, from, to, answer, failed) => events.push(
    { at: from - started, event: { type: "assistant", message: { content: [{ type: "tool_use", id, name, input }] } } },
    { at: to - started, event: { type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: failed, content: answer }] } } },
  );
  for (const line of session.split("\n").filter(Boolean)) {
    let told;
    try {
      told = JSON.parse(line);
    } catch {
      continue; // cut off, as it was stopped while it wrote
    }
    const { timestamp, type, payload } = told;
    if (type !== "event_msg") continue;
    if (payload.type === "token_count" && payload.info) [used, turns] = [payload.info.total_token_usage, turns + 1];
    if (payload.type === "task_complete") [said, ended] = [payload.last_agent_message ?? said, "success"];
    if (payload.type !== "item_completed") continue;
    const { item } = payload,
      to = payload.completed_at_ms ?? Date.parse(timestamp),
      from = payload.started_at_ms ?? to,
      failed = item.status === "failed";
    if (item.type === "CommandExecution") call(item.id, "PowerShell", { command: [item.command].flat().at(-1) }, from, to, item.aggregated_output ?? item.stdout ?? "", failed);
    if (item.type === "ImageView") call(item.id, "Read", { file_path: path(item.path) }, from, to, "", failed);
    if (item.type === "FileChange") Object.keys(item.changes ?? {}).forEach((file, i) => call(`${item.id}-${i}`, "Edit", { file_path: path(file) }, from, to, "", failed));
    if (item.type === "AgentMessage") events.push({ at: to - started, event: { type: "assistant", message: { content: [{ type: "text", text: (item.content ?? []).map((o) => o.text ?? "").join("\n") }] } } });
  }
  const cached = used.cached_input_tokens ?? 0,
    fresh = (used.input_tokens ?? 0) - cached,
    out = used.output_tokens ?? 0;
  events.sort((a, b) => a.at - b.at);
  events.push({ at: events.at(-1)?.at ?? 0, event: { type: "assistant", message: { content: [{ type: "text", text: said }] } } });
  events.push({ at: events.at(-1).at, event: { type: "result", subtype: ended, num_turns: turns, result: said, total_cost_usd: (fresh * prices[0] + cached * prices[1] + out * prices[2]) / 1e6, usage: { input_tokens: fresh, cache_read_input_tokens: cached, output_tokens: out } } });
  return events;
}
