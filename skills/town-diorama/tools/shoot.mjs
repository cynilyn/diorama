// Pictures of a town that build.mjs has made, to look at and to compare before and after a change:
//   node tools/shoot.mjs <folder with plan.mjs> [--again] [name=x,y,z,size,az,el …]
// Takes the whole town and its first four `sites3d` from two distances, and the first two of them from
// the street, on a PC and an emulated phone, by day and at night. Own views are taken instead of these. Their numbers are those of the address of
// the page, ?at=x,y,z,size,az,el: x, y, z and size in units of 150 m, az and el in degrees. With az 0
// the camera looks north and with 90 west. The larger el is, up to 89, the more it looks from above.
// A view whose name begins with walk- is that of someone in the street near x, z who looks along az.
// Writes <folder>/shots/<tag>/ with a sheet of each device, and views.json with the draw calls and
// triangles of each picture.
//   --round         instead walks over the whole town close up, from two sides, on a PC by day. Writes sheets of
//                   eight pictures each into shots/round/, with the address of each picture below it
//   --again         keeps the last pictures as shots/before/, takes the same views and compares both
//   --tag=name      where to write, instead of now
//   --against=tag   also puts these pictures beside those of an earlier run, the most changed first
//   --device=pc     or phone, for half of the pictures
//   --time=day      or night
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { readView } from "../engine/view-address.js";
import { complete, DEVICES, difference, openBrowser, start } from "./browser.mjs";
import { builtPage, isStarted, townFolder } from "./town-files.mjs";

const VERTICAL = 1.65; // how much the engine raises the ground
const CHANGES = 12; // pairs of pictures on a sheet of changes
const WALK = "walk-"; // begins the names of the views from the street
const ROUND = { size: 0.5, wide: 130, deep: 115, tilt: 34, ways: [-20, 160], sheet: 8 }; // of --round: metres from one picture to the next, and how many share a sheet
const PAGES = 2; // of a device at once. More of them open so slowly that they save no time.

/** A name that may be part of that of a file, on Windows as well. */
export const fileName = (name) => name.replace(/[\\/:*?"<>|=\x00-\x1f]/g, "_");

/** The height at which to aim at a place x, z of a region.json: just above the nearest corner of its terrain. */
export function groundOf(map) {
  const { cols, rows, spacing, steps = 100, data } = map.terrain,
    [west, , north] = map.bounds,
    heights = Buffer.from(data, "base64");
  return (x, z) => {
    const at = (n, start, count) => Math.min(count - 1, Math.max(0, Math.round((n - start) / spacing)));
    const metres = heights.readUInt16LE(2 * (at(z, north, rows) * cols + at(x, west, cols))) / steps;
    return +((metres * VERTICAL) / map.metadata.metersPerUnit + 0.05).toFixed(3);
  };
}

/**
 * The whole town from above. The summit of a high mountain stands far above its middle, so that the view goes up, and
 * then back as well, until it is in the picture. All but `ground` are units on the screen, from its middle.
 */
function wholeView(map) {
  const [west, east, north, south] = map.bounds,
    size = (east - west) * 1.1,
    [az, el] = [20, 45],
    [s, c] = [Math.sin((el * Math.PI) / 180), Math.cos((el * Math.PI) / 180)],
    SHOWN = 0.53, // of the size of a view lie above its middle, and as much below
    EDGE = 0.4, // the earth that shows below the southern edge, with a little air
    corner = (((east - west) / 2) * Math.sin((az * Math.PI) / 180) + ((south - north) / 2) * Math.cos((az * Math.PI) / 180)) * s,
    high = (((map.terrain.high ?? 0) * 1.65) / map.metadata.metersPerUnit) * c,
    over = corner + high - SHOWN * size;
  if (over <= 0) return [0, 0, 0, +size.toFixed(2), az, el];
  const up = Math.max(0, Math.min(over, (high - EDGE) / 2));
  return [0, +(up / c).toFixed(2), 0, +Math.max(size, (corner + Math.max(EDGE + up, high - up)) / SHOWN).toFixed(2), az, el];
}

/** The usual views of a town as { name: [x, y, z, size, azimuth, elevation] }, by its region.json. */
export function usualViews(map) {
  const [west, east] = map.bounds,
    ground = groundOf(map);
  const taken = new Map();
  /** Two places may have the same name. */
  const named = (name) => {
    const n = (taken.get(name) ?? 0) + 1;
    taken.set(name, n);
    return n > 1 ? `${name}-${n}` : name;
  };
  return Object.fromEntries([
    ["whole", wholeView(map)],
    ...map.sites.slice(0, 4).map((site) => ({ ...site, name: named(fileName(site.name)) })).flatMap(({ name, x, z, az }) => [
      [`${name}-town`, [x, ground(x, z), z, 1.6, 25, 42]],
      [`${name}-street`, [x, ground(x, z), z, 0.6, az ?? 30, 38]],
    ]),
    // Someone 50 m south of a place looks at it. What floats or has no lower side shows only from there.
    ...map.sites.slice(0, 2).map(({ name, x, z }, i) => [`${WALK}${i + 1}-${fileName(name)}`, [x, ground(x, z), +(z + 0.33).toFixed(3), 0.6, 0, 38]]),
  ]);
}

/** Close-ups that leave out nothing of a town, by its region.json: rows from north to south, seen from the south and then from the north. */
export function roundViews(map) {
  const [west, east, north, south] = map.bounds,
    { metersPerUnit: unit } = map.metadata,
    ground = groundOf(map),
    steps = (from, to, metres) => {
      const n = Math.max(1, Math.round(((to - from) * unit) / metres));
      return Array.from({ length: n }, (_, i) => +(from + ((i + 0.5) / n) * (to - from)).toFixed(3));
    };
  return Object.fromEntries(ROUND.ways.flatMap((az, k) => steps(north, south, ROUND.deep).flatMap((z, row) => steps(west, east, ROUND.wide).map((x, column) =>
    [`${"SN"[k]}${row + 1}-${column + 1}`, [x, ground(x, z), z, ROUND.size, az, ROUND.tilt]]))));
}

/**
 * Which pictures can be compared with those of an earlier run, by the views.json of both: the names
 * of those that show the same view, and how many have nothing to be compared with.
 */
export function comparable(now, before) {
  const same = ([name, view]) => JSON.stringify(before.views?.[name]) === JSON.stringify(view);
  const views = Object.entries(now.views).filter(same).map(([name]) => name);
  const keys = Object.keys(now.drawn).filter((key) =>
    key in (before.drawn ?? {}) && views.some((name) => key.replace(/-(pc|phone)-(day|night)$/, "") === name));
  return { keys, alone: Object.keys(now.drawn).length - keys.length };
}

/** Counts what a frame draws. Runs in the page, before its own code. */
function count() {
  const drawn = (window.drawn = { calls: 0, triangles: 0, last: [0, 0], lost: 0 });
  addEventListener("webglcontextlost", () => drawn.lost++, true);
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
    const draw = gl[name],
      size = name.includes("Arrays") ? 2 : 1;
    gl[name] = function (...args) {
      drawn.calls++;
      if (args[0] === this.TRIANGLES)
        drawn.triangles += (args[size] * (name.endsWith("Instanced") ? args.at(-1) : 1)) / 3;
      return draw.apply(this, args);
    };
  }
  const request = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (run) =>
    request((time) => {
      const { calls, triangles } = drawn;
      run(time);
      if (drawn.calls > calls) drawn.last = [drawn.calls - calls, Math.round(drawn.triangles - triangles)];
    });
}

/** Takes the pictures that the arguments `args` ask for, see above, and tells about them with `say`. */
export async function shoot(args, say = console.log) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      round: { type: "boolean", default: false },
      tag: { type: "string" }, against: { type: "string" },
      device: { type: "string" }, time: { type: "string" }, again: { type: "boolean", default: false },
    },
  });
  if (values.round) {
    if (values.again || values.against || positionals.length > 1) throw new Error("--round takes its own views and compares nothing.");
    values.device ??= "pc";
    values.time ??= "day";
  }
  values.tag ??= values.round ? "round" : "now";
  const town = townFolder(positionals.shift()),
    file = builtPage(town);
  const own = positionals.map((text) => {
    const [, name, numbers] = /^([^=/\\]+)=([-\d.,]+)$/.exec(text) ?? [];
    const view = numbers?.split(",").map(Number);
    if (!view || !readView(`?at=${numbers}`)) throw new Error(`Not a view that the page can show: ${text}`);
    return [fileName(name), view];
  });
  const devices = Object.keys(DEVICES).filter((device) => device === (values.device ?? device));
  if (!devices.length) throw new Error("--device= takes pc or phone.");
  const times = ["day", "night"].filter((time) => time === (values.time ?? time));
  if (!times.length) throw new Error("--time= takes day or night.");
  for (const tag of [values.tag, values.against ?? "now"])
    if (!/^[\w-]+$/.test(tag)) throw new Error("A tag has letters, digits, - and _.");
  const folderOf = (tag) => join(town, "shots", tag),
    read = (path) => JSON.parse(readFileSync(path, "utf8"));
  if (values.again) {
    if (values.against || values.tag !== "now") throw new Error("--again goes with neither --tag= nor --against=.");
    if (!existsSync(join(folderOf("now"), "views.json"))) throw new Error(`${folderOf("now")} has no finished pictures yet.`);
    rmSync(folderOf("before"), { recursive: true, force: true });
    renameSync(folderOf("now"), folderOf("before"));
    values.against = "before";
  }
  const folder = folderOf(values.tag),
    earlier = values.against && folderOf(values.against);
  if (earlier === folder) throw new Error("--against= takes another tag than that of these pictures.");
  if (earlier && !existsSync(join(earlier, "views.json"))) throw new Error(`${earlier} has no finished pictures.`);
  // The views of the earlier run, as the usual ones move with the ground and the places.
  const views = own.length ? own : Object.entries(earlier ? read(join(earlier, "views.json")).views : (values.round ? roundViews : usualViews)(read(join(town, "map/region.json"))));
  mkdirSync(folder, { recursive: true });
  // Nothing of an earlier run may be taken for a picture of this one.
  for (const name of readdirSync(folder)) if (/\.(png|jpg)$|^(views|made)\.json$/.test(name)) rmSync(join(folder, name));

  const taken = {},
    problems = [];
  const browser = await openBrowser();
  /** Takes views from `jobs` with one page. */
  async function take(device, jobs) {
    let page, name;
    const wrong = (text) => problems.push(`${name}, ${device}: ${text.slice(0, 300)}`);
    async function open() {
      page = await browser.newPage({ ...DEVICES[device], reducedMotion: "reduce" });
      page.on("pageerror", (error) => wrong(error.message));
      page.on("console", (message) => message.type() === "error" && wrong(message.text()));
      await page.addInitScript(count);
      await start(page, pathToFileURL(file).href);
      await page.addStyleTag({ content: "#root > :not(#world) { opacity: 0 !important }" });
    }
    /** Has the page do something, and waits until the town is complete again. */
    async function rest(change, value) {
      await page.evaluate(() => {
        document.querySelector("canvas[data-still]").dataset.still = "false";
      });
      await page.evaluate(change, value);
      if (!(await page.evaluate(complete))) wrong("still drawing after a long time");
    }
    const redraw = () => dispatchEvent(new Event("resize"));
    try {
      for (let job; (job = jobs.shift()); ) {
        const [, view] = job;
        [name] = job;
        if (!page) await open();
        else if (await page.evaluate(() => document.body.classList.contains("night")))
          await rest(() => document.getElementById("night").click());
        await rest((detail) => dispatchEvent(new CustomEvent("diorama:view", { detail })), `?at=${view.join(",")}`);
        for (const time of times) {
          if (time === "night") await rest(() => document.getElementById("night").click());
          if (name.startsWith(WALK)) await rest(() => document.getElementById("walk").click());
          if (name.startsWith(WALK) && !(await page.evaluate(() => document.body.classList.contains("walking")))) wrong("no street to walk in");
          const key = `${name}-${device}-${time}`;
          writeFileSync(join(folder, `${key}.png`), await page.screenshot());
          // One more frame with nothing left to prepare, so that the numbers can be compared.
          await rest(redraw);
          const { last: [calls, triangles], lost } = await page.evaluate(() => window.drawn);
          taken[key] = { calls, triangles };
          if (lost) wrong("lost its WebGL context");
          if (name.startsWith(WALK)) await rest(() => document.querySelector(".walk-exit").click());
        }
      }
    } finally {
      await page?.close();
    }
  }
  const data = (from, key) => `data:image/png;base64,${readFileSync(join(from, `${key}.png`)).toString("base64")}`;
  async function sheet(device, name, cells) {
    const width = device === "pc" ? 760 : 230;
    const page = await browser.newPage({ viewport: { width: device === "pc" ? 1560 : 1440, height: 600 } });
    await page.setContent(`<style>body{margin:8px;display:flex;flex-wrap:wrap;gap:8px;font:14px sans-serif}
      p{margin:0;width:100%;color:#555}figure{margin:0}img{display:block;width:${width}px}</style><p>${values.round ? "Round" : "Pictures"} of the town that you made, taken by tools/shoot.mjs. Nobody sent them: look for what is wrong and go on.</p>${cells.map(([source, text]) =>
      `<figure><img src="${source}"><figcaption>${text}</figcaption></figure>`).join("")}`);
    await page.screenshot({ path: join(folder, `${name}-${device}.jpg`), type: "jpeg", quality: 80, fullPage: true });
    await page.close();
  }
  const changes = {};
  let alone = 0;
  try {
    await Promise.all(devices.flatMap((device) => {
      const jobs = [...views];
      return Array.from({ length: Math.min(PAGES, jobs.length) }, () => take(device, jobs));
    }));
    if (values.round)
      for (const device of devices)
        for (let i = 0; i < views.length; i += ROUND.sheet)
          await sheet(device, `round-${i / ROUND.sheet + 1}`, views.slice(i, i + ROUND.sheet).flatMap(([name, view]) =>
            times.map((time) => [data(folder, `${name}-${device}-${time}`), `${name} ${time === "night" ? "night " : ""}?at=${view.join(",")}`])));
    // One picture of all, day beside night, as the first thing to look at.
    else for (const device of devices)
      await sheet(device, "sheet", views.flatMap(([name]) =>
        times.map((time) => [data(folder, `${name}-${device}-${time}`), `${name} ${time}`])));
    if (earlier) {
      const page = await browser.newPage(),
        pairs = comparable({ views: Object.fromEntries(views), drawn: taken }, read(join(earlier, "views.json")));
      ({ alone } = pairs);
      for (const key of pairs.keys)
        changes[key] = await page.evaluate(difference, [data(earlier, key), data(folder, key)]);
      await page.close();
      const most = Object.entries(changes).filter(([, share]) => share > 0).sort(([, a], [, b]) => b - a);
      for (const device of devices) {
        const own = most.filter(([key]) => key.includes(`-${device}-`)).slice(0, CHANGES);
        if (own.length)
          await sheet(device, "changes", own.flatMap(([key, share]) => [
            [data(earlier, key), `${key}, ${values.against}`], [data(folder, key), `${(100 * share).toFixed(1)}% changed`],
          ]));
      }
    }
  } finally {
    await browser.close();
  }
  const sorted = Object.fromEntries(Object.entries(taken).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(join(folder, "views.json"), JSON.stringify({ views: Object.fromEntries(views), drawn: sorted, ...(earlier && { against: values.against, changes }) }, null, 1));
  say(`${Object.keys(taken).length} pictures in ${folder}\nLook at ${devices.map((device) => `sheet-${device}.jpg`).join(" and ")} first.`.replace(/Look at .*/, (text) => (values.round ? `Look at all of round-1 to round-${Math.ceil(views.length / ROUND.sheet)}.` : text)));
  if (earlier) {
    const shares = Object.values(changes);
    const changed = shares.filter((share) => share > 0),
      most = 100 * Math.max(0, ...changed);
    say(changed.length
      ? `${changed.length} of ${shares.length} differ from ${values.against}, by ${most < 0.1 ? "less than 0.1" : most.toFixed(1)}% of the picture at most. See changes-*.jpg, with up to ${CHANGES} of a device.`
      : `None of ${shares.length} differs from ${values.against}.`);
    if (alone) say(`${alone} have no picture of the same view in ${values.against}.`);
    if (!shares.length) problems.push(`Nothing to compare with in ${earlier}`);
  }
  if (problems.length) throw new Error(problems.join("\n"));
}

if (isStarted(import.meta.url))
  await shoot(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
