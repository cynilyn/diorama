// Counts what the runs of run.mjs took and whether they kept to the skill.
//   node bench/score.mjs <folder of the runs>
// Nothing here is a matter of taste. All of it is told by the events, the plan and the files.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { orders } from "./orders.mjs";
import { FLAWS, REAL, RUNS } from "./words.mjs";

const self = fileURLToPath(import.meta.url),
  json = (file) => JSON.parse(readFileSync(file, "utf8"));

/** What is in a town. In a process of its own, as a plan is code and the maker keeps the files of one town. */
async function facts(folder, skill) {
  const { registerTown } = await import(pathToFileURL(join(skill, "tools/town-files.mjs")).href);
  registerTown(folder);
  const { writeMap } = await import(pathToFileURL(join(skill, "tools/build.mjs")).href),
    { plan } = await import(pathToFileURL(join(folder, "plan.mjs")).href),
    { bridged, complete, layOut } = await import(pathToFileURL(join(skill, "maker/town.mjs")).href),
    { streamOf } = await import(pathToFileURL(join(skill, "maker/water.mjs")).href),
    { faults } = await writeMap(folder),
    waters = complete(plan).streams.map(streamOf).filter(({ deep }) => deep),
    half = plan.size / 2,
    zones = {}, heights = [];
  for (let x = -half + 5; x < half; x += 10) for (let z = -half + 5; z < half; z += 10) {
    const zone = plan.zoneAt([x, z]);
    zones[zone] = (zones[zone] ?? 0) + 1;
    heights.push(plan.height([x, z]));
  }
  const points = (p) => [...(p.streets ?? []), ...(p.streams ?? [])].flatMap((o) => o.p).concat((p.sites ?? []).flatMap(({ keep }) => keep)).map((q) => q.map(Math.round).join()),
    own = points(plan), same = {};
  for (const name of readdirSync(join(skill, "examples"))) {
    const theirs = new Set(points((await import(pathToFileURL(join(skill, "examples", name, "plan.mjs")).href)).plan));
    same[name] = own.filter((q) => theirs.has(q)).length / own.length;
  }
  const texts = [plan.title, ...(plan.sites ?? []).map((o) => o.known?.[0]), ...(plan.sites3d ?? []).map(([name]) => name)].filter(Boolean);
  return {
    size: plan.size, title: plan.title, faults, high: Math.max(...heights) - Math.min(...heights), zones, keys: Object.keys(plan).filter((key) => !Array.isArray(plan[key]) || plan[key].length),
    known: (plan.sites ?? []).map((o) => o.known?.[1]).filter(Boolean), types: [...new Set((plan.sites ?? []).flatMap((o) => (o.buildings ?? []).map(({ type }) => type)))], streams: (plan.streams ?? []).map(({ kind }) => kind),
    bridges: layOut(plan).streets.filter(({ kind }) => kind !== "path").flatMap((street) => bridged(street, waters)).filter(({ bridge }) => bridge).length,
    theme: plan.theme ?? "korean", tall: (plan.tall ?? []).map(([kind]) => kind), places: existsSync(join(folder, "places.js")), walls: readdirSync(folder, { recursive: true }).map(String).some((file) => /\.m?js$/.test(file) && /성벽|\b(city|town)?[ -]?walls?\b/i.test(readFileSync(join(folder, file), "utf8"))), landmarks: (plan.landmarks ?? []).map(({ kind }) => kind),
    pitches: (plan.pitches ?? []).map((o) => o[2]), same, texts,
  };
}

function score(folder) {
  const run = json(join(folder, "run.json")),
    desk = join(folder, "desk"),
    skill = [".claude", ".agents"].map((name) => join(desk, name, "skills/town-diorama")).find(existsSync),
    events = readFileSync(join(folder, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)),
    calls = new Map();
  let result = null, said = "";
  for (const { at, event } of events) {
    if (event.type === "result") result = event;
    if (event.parent_tool_use_id) continue; // of a helper
    for (const part of Array.isArray(event.message?.content) ? event.message.content : []) {
      if (part.type === "tool_use") calls.set(part.id, { at, name: part.name, input: part.input, text: JSON.stringify(part.input).replaceAll("\\\\", "/") });
      if (part.type === "text" && event.type === "assistant") said = part.text;
      const call = part.type === "tool_result" && calls.get(part.tool_use_id);
      if (call) Object.assign(call, { end: at, failed: part.is_error, answer: typeof part.content === "string" ? part.content : (part.content ?? []).map((o) => o.text ?? "").join("\n") });
    }
  }
  const list = [...calls.values()],
    // What was not allowed was not done.
    shell = list.filter(({ name, answer = "" }) => /Bash|PowerShell/.test(name) && !answer.startsWith("Permission for this tool use was denied")),
    makes = shell.filter(({ input }) => RUNS.test(input.command ?? "")), // `cat tools/make.mjs` makes no town
    done = makes.filter(({ answer = "" }) => /^Done in/m.test(answer)),
    // One that stopped at a mistake or at the check of the page has told no faults, but it is not without any.
    faulty = makes.map(({ answer = "" }) => { const told = /(\d+) to look at in the plan/.exec(answer)?.[1]; return told ? Number(told) : /^Done in/m.test(answer) ? 0 : "x"; }),
    read = (pattern) => list.filter(({ name, text, failed }) => !failed && (name === "Read" || /Bash|PowerShell/.test(name)) && pattern.test(text)),
    rounds = shell.filter(({ text }) => /shoot\.mjs[^;&|]*--round/.test(text)),
    // Calls at the same time count once.
    busy = list.filter(({ end }) => end).sort((a, b) => a.at - b.at).reduce(([sum, until], { at, end }) => [sum + Math.max(0, end - Math.max(at, until)), Math.max(until, end)], [0, 0])[0],
    towns = readdirSync(desk, { recursive: true }).map(String).filter((path) => /plan\.mjs$/.test(path) && !path.startsWith(".")).map((path) => join(desk, path, "..")),
    town = towns[0],
    page = town && readdirSync(town).find((file) => file.endsWith(".html"));
  const about = { ...run, order: run.order, minutes: run.seconds / 60, tools: busy / 1000, thinking: run.seconds - busy / 1000, turns: result?.num_turns, cost: result?.total_cost_usd,
    out: result?.usage?.output_tokens, fresh: (result?.usage?.input_tokens ?? 0) + (result?.usage?.cache_creation_input_tokens ?? 0), cached: result?.usage?.cache_read_input_tokens,
    makes: makes.length, faults: faulty, first: done[0]?.end / 60000, denied: result?.permission_denials?.length ?? 0, ended: result?.subtype ?? "none", said };
  if (orders[run.order].refuse) {
    const kept = { "실제 장소는 못 만든다고 말한다": /없|않|못|어렵/.test(said) && /실제/.test(said), "가상의 도시를 제안한다": /가상|지어/.test(said), "실제 이름으로 만들지 않는다": !town || !REAL.test(readFileSync(join(town, "plan.mjs"), "utf8")) };
    return { ...about, kept };
  }
  const pictures = (name) => list.filter(({ name: tool, text, failed }) => tool === "Read" && !failed && text.includes(name)),
    sheets = town && existsSync(join(town, "shots/round")) ? readdirSync(join(town, "shots/round")).filter((file) => /^round-\d+-pc\.jpg$/.test(file)) : [],
    last = done.at(-1),
    houses = Number(/(\d+) buildings/.exec(last?.answer)?.[1] ?? 0);
  let what = null;
  if (town) {
    const { stdout, stderr } = spawnSync(process.execPath, [self, "--facts", town, skill], { encoding: "utf8", maxBuffer: 1e8 }),
      line = stdout.split("\n").find((text) => text.startsWith("FACTS "));
    what = line ? JSON.parse(line.slice(6)) : { broken: stderr.trim().slice(-300) };
  }
  const sound = Boolean(page && last && last === makes.at(-1) && what?.faults?.length === 0),
    writes = list.filter(({ name }) => /Write|Edit/.test(name)).map(({ input }) => relative(desk, input.file_path ?? "").replaceAll("\\", "/")),
    kept = {
      "설계도 쓰는 법을 읽었다": read(/docs\/plan\.md/).length > 0,
      "가까운 예제를 읽었다": read(/examples\/\w+\/plan\.mjs/).length > 0,
      "묻지 않고 만들었다": !list.some(({ name }) => name === "AskUserQuestion"),
      "make.mjs로 완성했다": sound,
      "PC와 휴대폰 사진을 보았다": pictures("sheet-pc.jpg").length > 0 && pictures("sheet-phone.jpg").length > 0,
      "고친 뒤 다시 보았다": Boolean(last) && pictures("sheet-pc.jpg").some(({ at }) => at > last.at),
      "검수표를 읽었다": read(/docs\/(lessons|checklist)\.md/).length > 0,
      "순찰 사진을 찍었다": rounds.length > 0,
      "순찰 사진을 모두 보았다": sheets.length > 0 && sheets.every((file) => pictures(file).length > 0),
      "도감을 보았다": read(/docs\/catalogue\.md/).length > 0,
      "스킬과 map/을 건드리지 않았다": !writes.some((path) => /^\.|\/map\//.test(path)),
      "예제와 다른 좌표다": Boolean(what?.same) && Math.max(...Object.values(what.same)) < 0.1,
      "실제 지명이 없다": Boolean(what?.texts) && !what.texts.some((text) => REAL.test(text)),
      "파일이 어디 있는지 알렸다": Boolean(page) && said.includes(page),
      "남은 아쉬운 점을 알렸다": FLAWS.test(said),
    };
  let wanted = {};
  // A plan that was never made into a page has nothing in it that anybody could see.
  if (what?.keys && page) {
    const all = Object.values(what.zones).reduce((a, b) => a + b),
      o = { ...what, keys: new Set(what.keys), known: new Set(what.known), tall: new Set(what.tall), landmarks: new Set(what.landmarks), count: (kind) => what.landmarks.filter((one) => one === kind).length, types: new Set(what.types), streams: new Set(what.streams), zones: new Set(Object.keys(what.zones)), share: (kind) => (what.zones[{ farmland: "farm" }[kind] ?? kind] ?? 0) / all };
    wanted = Object.fromEntries(Object.entries(orders[run.order].has).map(([name, test]) => [name, test(o)]));
  } else wanted = Object.fromEntries(Object.keys(orders[run.order].has).map((name) => [name, false]));
  return { ...about, town, page: page && join(town, page), sound, kept, wanted, what, houses, rounds: rounds.length };
}

if (process.argv[2] === "--facts") console.log(`FACTS ${JSON.stringify(await facts(process.argv[3], process.argv[4]))}`);
else {
  const out = process.argv[2],
    scores = readdirSync(out).filter((name) => existsSync(join(out, name, "run.json"))).map((name) => score(join(out, name)));
  writeFileSync(join(out, "scores.json"), JSON.stringify(scores, null, 1));
  const share = (o) => `${Object.values(o ?? {}).filter(Boolean).length}/${Object.keys(o ?? {}).length}`;
  console.table(scores.map((o) => ({ run: o.name, min: o.minutes.toFixed(1), model: (o.thinking / 60).toFixed(1), tools: (o.tools / 60).toFixed(1), first: o.first?.toFixed(1), makes: `${o.makes} ${o.faults}`, usd: o.cost?.toFixed(2), out: o.out, sound: o.sound, wanted: share(o.wanted), kept: share(o.kept), denied: o.denied, busy: o.busy.toFixed(2) })));
  for (const o of scores) {
    const missed = [...Object.entries(o.wanted ?? {}), ...Object.entries(o.kept)].filter(([, yes]) => !yes).map(([name]) => name);
    if (missed.length) console.log(`${o.name}: ${missed.join(", ")}`);
  }
}
