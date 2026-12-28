// Measures how long the pages of towns take to open, as PERFORMANCE.md describes it:
//   node bench/speed.mjs <page.html or folder of pages>... [--on phone,laptop] [--runs 5] [--slow 6] [--profile <folder>] [--json <file>]
// "phone" is the phone of tools/browser.mjs with a processor that is `slow` times slower, "laptop" the pc with
// one that is half as fast. Both draw with the graphics card that saves power, if there are two. That is an
// emulation: it compares two versions of a page, and does not tell what a certain device takes.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { chromium } from "../skills/town-diorama/node_modules/playwright-core/index.mjs";
import { DEVICES } from "../skills/town-diorama/tools/browser.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { on: { type: "string", default: "phone,laptop" }, runs: { type: "string", default: "5" }, slow: { type: "string", default: "6" }, profile: { type: "string" }, json: { type: "string" } },
});
const pages = positionals.flatMap((path) => (statSync(path).isDirectory() ? readdirSync(path).filter((name) => name.endsWith(".html")).map((name) => join(path, name)) : [path])),
  runs = Number(values.runs),
  slowness = { phone: Number(values.slow), laptop: 2 },
  devices = values.on.split(",");
if (!pages.length || !(runs > 0) || devices.some((name) => !slowness[name])) throw new Error("Tell the pages, and phone or laptop.");

/** Runs in the page before all else. Notes when each picture was finished by the graphics card. */
function watch() {
  const speed = (window.speed = { first: 0, frames: [], long: [], input: 0, answered: 0 });
  new PerformanceObserver((list) => {
    for (const { startTime, duration } of list.getEntries()) speed.long.push([startTime, duration]);
  }).observe({ type: "longtask", buffered: true });
  let noted = false;
  function drew(gl) {
    if (noted || !document.body?.classList.contains("region") || gl.canvas.id !== "world") return;
    noted = true;
    const began = performance.now();
    speed.frames.push(began);
    queueMicrotask(() => {
      noted = false;
      if (speed.first && (!speed.input || speed.answered)) return;
      const answers = speed.input && began > speed.input,
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0),
        { port1, port2 } = new MessageChannel();
      gl.flush();
      port1.onmessage = () => {
        if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return void port2.postMessage(0);
        speed.first ||= performance.now();
        if (answers) speed.answered ||= performance.now();
      };
      port2.postMessage(0);
    });
  }
  for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
    const draw = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      drew(this);
      return draw.apply(this, args);
    };
  }
  addEventListener("pointermove", ({ buttons, timeStamp }) => {
    if (buttons) speed.input ||= timeStamp;
  }, true);
}
const sorted = (list) => [...list].sort((a, b) => a - b),
  at = (list, share) => sorted(list)[Math.min(list.length - 1, Math.floor(list.length * share))] ?? NaN,
  median = (list) => at(list, 0.5);

const files = new Map(pages.map((path) => [`/${encodeURIComponent(path)}`, gzipSync(readFileSync(path))])),
  server = createServer((request, response) => {
    const body = files.get(request.url.split("?")[0]);
    response.writeHead(body ? 200 : 404, { "content-type": "text/html; charset=utf-8", "content-encoding": body ? "gzip" : "identity" }).end(body);
  });
await new Promise((done) => server.listen(0, "127.0.0.1", done));

async function measure(path, device, run) {
  // A browser of its own for each run, as it keeps the shaders of the last one.
  const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--force_low_power_gpu", "--disable-gpu-shader-disk-cache", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])] });
  try {
    const page = await browser.newPage({ ...(device === "phone" ? DEVICES.phone : { ...DEVICES.pc, viewport: { width: 1440, height: 810 } }), reducedMotion: "reduce" }),
      cdp = await page.context().newCDPSession(page);
    await page.addInitScript(watch);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: slowness[device] });
    if (values.profile && !run) {
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 500 });
      await cdp.send("Profiler.start");
    }
    const keep = async (name) => {
      if (!values.profile || run) return;
      const { profile } = await cdp.send("Profiler.stop");
      mkdirSync(values.profile, { recursive: true });
      writeFileSync(join(values.profile, `${basename(path, ".html")}-${device}-${name}.cpuprofile`), JSON.stringify(profile));
      await cdp.send("Profiler.start");
    };
    const still = () => page.evaluate(async () => {
      const map = document.querySelector("canvas[data-still]");
      for (let count = 0, since = 0; ; ) {
        await new Promise((done) => requestAnimationFrame(done));
        if (map.dataset.still !== "true") count = 0;
        else if (!count++) since = performance.now();
        if (count === 4) return since;
      }
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/${encodeURIComponent(path)}`, { waitUntil: "commit" });
    await page.waitForFunction(() => window.speed?.first, null, { timeout: 180_000 });
    // As soon as the town is there, somebody drags it.
    const { width, height } = page.viewportSize();
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await page.mouse.move(width / 2 + 40, height / 2, { steps: 2 });
    await page.waitForFunction(() => window.speed.answered, null, { timeout: 60_000 });
    await page.mouse.up();
    const overview = await still(),
      opened = await page.evaluate(() => {
        const { responseEnd } = performance.getEntriesByType("navigation")[0],
          { first, input, answered, long } = window.speed;
        return { received: responseEnd, first, answer: answered - input, blocked: Math.max(0, ...long.filter(([from]) => from > first).map(([, ms]) => ms)) };
      });
    await keep("open");
    // The first place of the list, from close by.
    const from = await page.evaluate(() => {
      document.getElementById("landmark").click();
      const now = performance.now();
      document.querySelector("[data-landmark]").click();
      return now;
    });
    const close = (await still()) - from,
      jam = await page.evaluate((from) => Math.max(0, ...window.speed.long.filter(([at]) => at >= from).map(([, ms]) => ms)), from);
    await keep("close");
    const walk = async (key) => {
      const start = await page.evaluate(() => {
        document.getElementById("world").focus();
        return performance.now();
      });
      await page.keyboard.down(key);
      await page.waitForTimeout(8000);
      await page.keyboard.up(key);
      return page.evaluate((from) => {
        const { frames } = window.speed;
        return frames.slice(1).map((time, i) => time - frames[i]).filter((_, i) => frames[i] > from);
      }, start);
    };
    await page.evaluate(() => document.getElementById("walk").click());
    await still();
    const day = await walk("ArrowUp");
    await keep("walk");
    await page.evaluate(() => document.getElementById("night").click());
    await still();
    const night = await walk("ArrowDown"); // back, as there may be a wall ahead
    const card = await page.evaluate(() => {
      const gl = new OffscreenCanvas(1, 1).getContext("webgl2", { powerPreference: "low-power" });
      return gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL);
    });
    return { card, ...opened, overview, close, jam, day: median(day), day95: at(day, 0.95), night: median(night), night95: at(night, 0.95), steps: day.length };
  } finally {
    await browser.close();
  }
}

const all = [];
for (const device of devices) {
  // By turns, so that whatever else the computer does falls on all of them.
  const told = new Map(pages.map((path) => [path, []]));
  for (let run = 0; run < runs; run++) for (const path of pages) told.get(path).push(await measure(path, device, run));
  for (const [path, results] of told) {
    const { card } = results[0],
      middle = Object.fromEntries(Object.keys(results[0]).filter((key) => key !== "card").map((key) => [key, median(results.map((o) => o[key]))]));
    all.push({ path, device, card, bytes: files.get(`/${encodeURIComponent(path)}`).length, middle, results });
    console.log([device, path, ...Object.entries(middle).map(([key, value]) => `${key} ${value.toFixed(0)}`)].join("  "));
  }
}
console.log(all[0].card);
if (values.json) writeFileSync(values.json, JSON.stringify(all, null, 1));
server.close();
