// Tries out the page of a town that build.mjs has made, on a desktop and a phone, opened as a file:
// it asks for nothing on the network, and its place names, dragging, landmarks and walk work.
//   node tools/check.mjs <folder with plan.mjs>
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { complete, DEVICES, difference, openBrowser } from "./browser.mjs";
import { builtPage, isStarted, townFolder } from "./town-files.mjs";

/** Share of the pixels from which a picture shows something else. */
const MOVED = 0.01;
/** Milliseconds in which a page may open while other programs keep the computer busy, and seconds after which that is told. */
const OPENS = 90_000,
  SLOW = 15;

/** Tries out the page of the town in the folder `given`. Throws if something does not work, and resolves to the seconds that it takes to open on a PC, while a phone opens it as well. */
export async function check(given, say = console.log) {
  const town = townFolder(given),
    file = builtPage(town),
    address = pathToFileURL(file).href,
    config = JSON.parse(await readFile(join(town, "map/config.json"), "utf8")),
    names = {
      ko: { title: config.title, places: JSON.parse(await readFile(join(town, "map/region.json"), "utf8")).sites.map(({ name }) => name) },
      en: config.english,
    };
  if (!names.en) throw new Error(`${file} was made by an older version. Run node tools/build.mjs with the town first.`);
  const browser = await openBrowser(),
    opened = {};

  async function tryOut(name, options) {
    const phone = Boolean(options.isMobile),
      own = options.locale.slice(0, 2), // the language of this browser
      other = own === "ko" ? "en" : "ko",
      { title, places } = names[own];
    const errors = [];
    const context = await browser.newContext({ ...options, reducedMotion: "reduce" });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url === address || /^(data|blob):/.test(url)) return route.continue();
      errors.push(`Requested ${url}`);
      return route.abort();
    });
    const tab = await context.newPage();
    tab.setDefaultTimeout(30_000);
    tab.on("pageerror", (error) => errors.push(String(error.stack || error)));
    tab.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    // The frames until the town is complete, and those of them with a new picture.
    await tab.addInitScript(() => {
      const frames = (globalThis.builtIn = { all: 0, drawn: 0 }),
        { drawElements } = WebGL2RenderingContext.prototype;
      let drawn = false;
      WebGL2RenderingContext.prototype.drawElements = function (...args) {
        drawn = true;
        return drawElements.apply(this, args);
      };
      (function next() {
        const open = document.body?.classList.contains("region");
        if (open && document.querySelector("canvas[data-still]").dataset.still === "true") return;
        if (open) {
          frames.all++;
          if (drawn) frames.drawn++;
        }
        drawn = false;
        requestAnimationFrame(next);
      })();
    });

    const done = (text) => {
      assert.deepEqual(errors, [], `${name}: ${text}`);
      say(`${name}: ${text}`);
    };
    const press = (selector) =>
      phone ? tab.locator(selector).tap() : tab.locator(selector).click();
    const pressed = (id) => tab.locator(id).getAttribute("aria-pressed");
    const labels = tab.locator("#siteLabels button[data-site]:visible");

    /** Motion is reduced, so the town comes to rest. Resolves to its picture, without the controls, as these look different once they were used. */
    async function settle() {
      assert(await tab.evaluate(complete), `${name}: still drawing after a long time`);
      return tab.screenshot({ style: "#root > :not(#world) { opacity: 0 !important }" });
    }
    /** The view of the map as in ?at=, once the town has come to rest. Trees may look a little different after a close-up, but this is the same. */
    async function viewNow() {
      assert(await tab.evaluate(complete), `${name}: still drawing after a long time`);
      const at = await tab.locator("canvas[data-still]").getAttribute("data-view");
      assert.match(at ?? "", /^\?at=/, `${name}: the page tells no view`);
      return at;
    }
    /** Whether two pictures of settle() show something else, which a page that draws nothing new does not. Also for a walk, whose view is no ?at=. */
    const moved = async (a, b) => (await tab.evaluate(difference, [a, b].map((o) => `data:image/png;base64,${o.toString("base64")}`))) > MOVED;
    /** The page fits the screen. */
    async function fits(where) {
      const over = await tab.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]),
        { width, height } = tab.viewportSize();
      assert(over[0] <= width + 1 && over[1] <= height + 1, `${name}, ${where}: overflows`);
    }

    /** The buttons, their hints and the names are in this language. */
    async function reads(language) {
      const { lang, night, name, korean } = await tab.evaluate(() => ({
        lang: document.documentElement.lang,
        night: document.getElementById("night").textContent,
        name: document.getElementById("title").textContent,
        // The word for the other language is written in that one.
        korean: [...document.querySelectorAll("body *:not(script, style, .languages button)")]
          .flatMap((node) => [...node.childNodes].filter(({ nodeType }) => nodeType === 3).map((text) => text.data).concat(node.title || [], node.getAttribute("aria-label") || [], node.getAttribute("aria-valuetext") || []))
          .filter((text) => /[가-힣]/.test(text)),
      }));
      assert.deepEqual([lang, night, name, await tab.title()], [language, language === "ko" ? "밤" : "Night", names[language].title, names[language].title], `${options.locale}: the page is not in its language`);
      if (language === "en") assert.deepEqual(korean, [], `${options.locale}: the English page has Korean on it`);
    }

    try {
      const began = performance.now();
      await tab.goto(address, { timeout: OPENS });
      await tab.locator("body.region").waitFor({ timeout: OPENS }).catch((error) => {
        assert.deepEqual(errors, [], `${name}: the town did not open`);
        if (error.name !== "TimeoutError") throw error;
        throw new Error(`${name}: the town did not open within ${OPENS / 1000} s. The plan is sound, but the engine or the computer is too slow for it.`);
      });
      opened[name] = (performance.now() - began) / 1000;
      await tab.locator("#notice").waitFor({ state: "hidden", timeout: OPENS });
      assert.equal(await tab.title(), title);
      await fits("town");
      done("the page opens without a network");
      await reads(own);

      // A phone rests after each picture, so that there are always some without.
      if (!phone) {
        await viewNow();
        const { all, drawn } = await tab.evaluate(() => globalThis.builtIn);
        // A fast computer is through with a very small town after a few frames, which tell nothing.
        assert(all < 30 || all - drawn > 3, `${name}: ${drawn} of ${all} frames drew a picture while the town was built, also where nothing new was to be seen`);
        done("the town is built without a picture for each step");
      }

      assert.equal(await tab.locator("#title").innerText(), title, `${name}: the page does not show the name of the town`);
      // However long the name is, it leaves the buttons free, and with them the map below it. Each size has rules of its own in page.css.
      const usual = tab.viewportSize();
      await press("#weather");
      for (const language of [other, own]) {
        await press(`[data-language=${language}]`);
        await reads(language);
        await fits(language);
        for (const [width, height] of [[usual.width, usual.height], ...(phone ? [[360, 740], [844, 390], [667, 375]] : [[1000, 700], [700, 900]])]) {
          await tab.setViewportSize({ width, height });
          const gap = await tab.evaluate(() => {
            const heading = document.getElementById("title"),
              shown = heading.textContent;
            heading.textContent = "가".repeat(120);
            const [a, b] = [heading, document.getElementById("time")].map((node) => node.getBoundingClientRect());
            heading.textContent = shown;
            return getComputedStyle(heading).pointerEvents === "none" ? b.left - a.right : -1;
          });
          assert(gap >= 0 && gap < 80, `${name}, ${width} × ${height}: the name of the town ends ${gap.toFixed()} px before the buttons`);
        }
        await tab.setViewportSize(usual);
      }
      done("the name of the town is on the page");
      await press("#weather");
      await tab.locator("#environment").waitFor({ state: "hidden" });
      done("the page speaks Korean and English");

      assert.equal(await pressed("#markers"), "false", `${name}: markers start on`);
      assert.equal(await labels.count(), 0, `${name}: place names show at first`);
      await press("#markers");
      if (places.length) await labels.first().waitFor();
      assert.equal(await pressed("#markers"), "true");
      await press("#markers");
      await tab.locator("#siteLabels").waitFor({ state: "hidden" });
      assert.equal(await pressed("#markers"), "false");
      done("place names start off and can be switched");

      const first = await viewNow();
      if (!phone) {
        const picture = await settle();
        const start = await tab.evaluate(() => {
          const free = [];
          for (let y = 150; y < innerHeight - 150; y += 15)
            for (let x = 200; x < innerWidth - 200; x += 15)
              if (document.elementFromPoint(x, y)?.id === "world")
                free.push({ x, y, away: Math.hypot(x - innerWidth / 2, y - innerHeight / 2) });
          return free.sort((a, b) => a.away - b.away)[0];
        });
        assert(start, "No free canvas area to drag");
        await tab.mouse.move(start.x, start.y);
        await tab.mouse.down();
        await tab.mouse.move(start.x + 130, start.y + 60, { steps: 8 });
        await tab.mouse.up();
        assert.notEqual(await viewNow(), first, "Dragging did not move the town");
        assert(await moved(picture, await settle()), "The town that was dragged looks the same");
        done("dragging moves the town");
      }

      for (const [i, place] of places.slice(0, phone ? 1 : undefined).entries()) {
        const before = await viewNow();
        await press("#landmark");
        const button = tab.locator("#landmarks button").nth(i);
        assert.equal(await button.textContent(), place);
        await (phone ? button.tap() : button.click());
        await tab.locator("#landmarks").waitFor({ state: "hidden" });
        assert.notEqual(await viewNow(), before, `${name}: ${place} did not move the view`);
        await fits(place);
      }
      await press("#reset");
      assert.equal(await viewNow(), first, `${name}: reset does not lead back to the first view`);
      done("landmarks and reset work");

      await press("#walk");
      await tab.locator("body.walking #walker").waitFor();
      assert(!(await tab.locator("#title").isVisible()), `${name}: the name of the town stays during a walk`);
      if (places.length) assert.match(await tab.locator(".walk-place").textContent(), own === "ko" ? /근처$/ : /^Near: ./);
      const street = await settle();
      let stepped = false;
      if (phone) {
        // Drag to look around. Edge gives a mouse on the page the same pointer events.
        const { width, height } = tab.viewportSize();
        await tab.mouse.move(width * 0.6, height * 0.4);
        await tab.mouse.down();
        await tab.mouse.move(width * 0.3, height * 0.4, { steps: 5 });
        await tab.mouse.up();
        stepped = await moved(street, await settle());
      } else
        // A wall may be close ahead, but not behind as well.
        for (const key of ["KeyW", "KeyS"]) {
          if (stepped) break;
          await tab.keyboard.down(key);
          await tab.waitForTimeout(1500);
          await tab.keyboard.up(key);
          stepped = await moved(street, await settle());
        }
      assert(stepped, `${name}: the walk does not move`);
      await fits("walk");
      const free = await tab.evaluate(() => {
        const place = document.querySelector(".walk-place"),
          shown = place.textContent;
        place.textContent = "W".repeat(80);
        const gap = place.getBoundingClientRect().left - document.querySelector(".walk-exit").getBoundingClientRect().right;
        place.textContent = shown;
        return gap;
      });
      assert(free > 0, `${name}: a long name of a place covers the button that ends the walk by ${(-free).toFixed()} px`);
      if (phone) await press(".walk-exit");
      else await tab.keyboard.press("Escape");
      await tab.locator("#walker").waitFor({ state: "hidden" });
      assert.equal(await tab.locator("body.walking").count(), 0);
      await tab.locator("#walk").waitFor();
      await settle();
      await fits("after the walk");
      done("walking and leaving the walk work");
    } finally {
      await context.close();
    }
  }

  try {
    await Promise.all([tryOut("desktop", DEVICES.pc), tryOut("phone", DEVICES.phone)]);
  } finally {
    await browser.close();
  }
  say(`${file} works.`);
  return opened.desktop;
}

/** Tells how fast a page opens. */
export const opening = (seconds) => `It opens in ${seconds.toFixed(1)} s${seconds > SLOW ? ", which is slow. Look whether other programs keep the computer busy" : ""}.`;

if (isStarted(import.meta.url))
  await check(process.argv[2]).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
