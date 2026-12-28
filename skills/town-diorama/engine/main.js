import config from "#town/config.json";
import data from "#town/region.json";
import { createView } from "./camera.js";
import { createEnvironment } from "./environment.js";
import { createGlow } from "./glow.js";
import { createMiniature } from "./miniature-focus.js";
import { either, inWords, LANGUAGES, languageNow, say, says, speak, tell, writeWords } from "./page-words.js";
import { createQuality, pixelRatio } from "./quality.js";
import { createScheduler, pauseUnseen, waitAfter } from "./scheduler.js";
import { createStage } from "./stage.js";
import { createSunFocus } from "./sun-focus.js";
import { guardTerrain } from "./terrain-guard.js";
import { createTownMap, mapMarkup, townSize } from "./town-map.js";
import { readView, writeLanguage, writeView } from "./view-address.js";
import { warmShaders } from "./warm-shaders.js";
import "./page.css";

const byId = (id) => document.getElementById(id);
const paths = {
  lens: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M14 3.3 8 13.7m11.8-6.2H8m12 9-6-10.4m-4 14.6 6-10.4m-11.8 6.2H16M4 7.5l6 10.4",
  night: "M20.9 14A9 9 0 0 1 10 3a9.1 9.1 0 1 0 10.9 11Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4",
  weather: "M7 19h10a4 4 0 0 0 .7-7.9A6 6 0 0 0 6.2 12.1 3.5 3.5 0 0 0 7 19M9 5.2A4 4 0 0 0 4 9.5M8 1v1M2 4l1 1",
  motion: "M8 5v14m8-14v14",
  play: "M6 4v16l13-8Z",
  markers: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  landmark: "M3 21h18M5 21V9l7-6 7 6v12M10 21v-6h4v6M9 11h6",
  walk: "M15 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0M12 8l-1 6 4 3 1 5M11 14l-2 4-3 4M12 8l-4 2-1 4M12 8l3 4 4 1",
  reset: "M3 10a9 9 0 1 1 2.3 8M3 4v6h6M12 8l4 4-4 4-4-4Z",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  north: "M12 2l7 19-7-4-7 4ZM12 2v15",
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
/** A button with the picture `id`, a name and, if there is room, a word. All of them are keys of page-words.js. */
const tool = (id, name = id, text) =>
  `<button type="button" id="${id}"${says({ name, tip: name })}>${icon(id)}${text ? `<span${says({ say: text })}></span>` : ""}</button>`;
byId("root").innerHTML = `
  <canvas id="world" tabindex="0"></canvas>
  <h1 id="title"></h1>
  <div id="time" class="bar">${tool("motion")}${tool("lens")}${tool("weather", "climate", "weather")}${tool("night", "nightLights", "night")}</div>
  <div id="tools" class="bar">${tool("reset")}${tool("markers")}${tool("landmark")}${tool("walk", "walkDown", "walk")}</div>
  <div id="zoom" class="bar">${tool("north")}${tool("minus")}${tool("plus")}</div>
  <div id="hint"${says({ say: "hint" })}></div>
  <aside id="credits"${says({ say: "credits" })}></aside>
  ${mapMarkup}
  <p id="notice" role="status"${says({ say: "loading" })}></p>`;
speak(languageNow());
inWords(() => {
  const title = either([config.title, config.english.title]);
  document.title = byId("title").textContent = title;
  byId("world").setAttribute("aria-label", say("map", { title, size: townSize }));
});
byId("weather").setAttribute("aria-expanded", "false");
byId("weather").setAttribute("aria-controls", "environment");

/** The choice of a language below the weather. The address keeps it, so that a link opens in the same one. */
function addLanguages(panel) {
  const choice = document.createElement("fieldset");
  choice.innerHTML = `<legend${says({ say: "language" })}></legend><div class="climate-options languages">${Object.entries(LANGUAGES)
    .map(([id, name]) => `<button type="button" lang="${id}" data-language="${id}">${name}</button>`)
    .join("")}</div>`;
  panel.append(choice);
  writeWords(choice);
  const buttons = [...choice.querySelectorAll("button")];
  for (const button of buttons)
    button.onclick = () => {
      speak(button.dataset.language);
      try {
        history.replaceState(history.state, "", writeLanguage(location.search, languageNow()) + location.hash);
      } catch {} // a browser may refuse this for a page opened as a file
    };
  inWords(() => {
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.language === languageNow()));
  });
}

const canvas = byId("world");
const frameGap = 1000 / 30; // between frames of a moving town
const clockGap = 1000; // between steps of the automatic clock in a still town
function start() {
  const quality = createQuality(),
    stage = createStage(canvas, quality),
    { scene, camera, renderer } = stage;
  let changed = true;
  let scheduler;
  function invalidate() {
    changed = true;
    scheduler?.wake();
  }
  guardTerrain(renderer, canvas, invalidate);
  const view = createView(canvas, camera, () => scheduler?.wake()),
    miniature = createMiniature(canvas, quality),
    glow = quality.mobile ? null : createGlow(renderer); // it would cost a phone too much

  let town;
  byId("reset").onclick = () => {
    town.reset();
    view.reset();
  };
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "Home") town.reset();
  });
  byId("north").onclick = () => view.north();
  byId("plus").onclick = () => view.zoomBy(1.25);
  byId("minus").onclick = () => view.zoomBy(0.8);
  function toggle(id, initial, apply) {
    const button = byId(id);
    function set(value) {
      button.setAttribute("aria-pressed", String(value));
      apply(value, button);
      invalidate();
    }
    button.onclick = () => set(button.getAttribute("aria-pressed") !== "true");
    set(initial);
    return set;
  }
  toggle("lens", false, (on, b) => {
    miniature.set(on);
    tell(b, { tip: on ? "lensOff" : "lensOn" });
  });
  let environment;
  // The automatic clock was started by hand while the town stands still.
  let clockAlone = false,
    clockDue = 0;
  // Phones start with a still town.
  let running;
  toggle("motion", !quality.mobile && !matchMedia("(prefers-reduced-motion: reduce)").matches, (on, b) => {
    running = on;
    clockAlone = false;
    // Pausing stops the clock as well. Setting the hour turns it off.
    if (!on && environment?.auto) environment.setHour(environment.hour);
    b.innerHTML = icon(on ? "motion" : "play");
    tell(b, { tip: on ? "pause" : "play" });
  });
  // The environment also calls this when the clock passes dusk or dawn.
  const applyNight = toggle("night", false, (on, b) => {
    document.body.classList.toggle("night", on);
    b.innerHTML = `${icon(on ? "sun" : "night")}<span></span>`;
    tell(b.lastElementChild, { say: on ? "day" : "night" });
    tell(b, { tip: on ? "toDay" : "toNight" });
    renderer.shadowMap.needsUpdate = true;
    town?.setNight(on);
  });
  environment = createEnvironment({
    scene, renderer, camera,
    sky: stage.sky, sun: stage.sun, fill: stage.fill,
    setNight: applyNight,
    container: byId("environment"),
    invalidate,
  });
  if (config.season) environment.setSeason(config.season);
  if (config.weather) environment.setWeather(config.weather);
  addLanguages(byId("environment").firstElementChild);
  byId("night").onclick = () => {
    environment.setHour(environment.night ? 14 : 21);
    invalidate();
  };
  byId("environment").querySelector(".climate-auto").addEventListener("click", () => {
    clockAlone = !running && environment.auto;
    clockDue = performance.now() + clockGap;
    invalidate();
  });
  // Heights are exaggerated as in region.js. The margin holds towers and hilltops.
  const sunFocus = createSunFocus({
    sun: stage.sun,
    shadowMap: renderer.shadowMap,
    low: 0,
    high: (data.terrain.high * 1.65) / data.metadata.metersPerUnit + 0.4,
  });
  town = createTownMap({
    scene, camera, view, environment, invalidate,
    sun: stage.sun,
    shadowMap: renderer.shadowMap,
    mobile: quality.mobile,
    isNight: () => environment.night,
    onDetail() {
      environment.dress();
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    onPending() {
      building = true;
    },
    onMap() {
      environment.dress();
      sunFocus.release();
      renderer.shadowMap.needsUpdate = true;
      scheduler.block("map", false);
      invalidate();
    },
  });
  // The map starts without names on it.
  toggle("markers", false, (on) => town.setLabels(on));
  // A walk frames the shadows itself, starting from the framing of the overview.
  function releaseSun() {
    if (sunFocus.release()) invalidate();
  }
  document.addEventListener("click", ({ target }) => {
    if (target.closest?.("#walk")) releaseSun();
  }, true);

  let elapsed = 0,
    pending = 0,
    building = false, // more of the town is on its way, and nothing of it to be seen yet
    lastDraw = -Infinity,
    drawn = 0, // `elapsed` in the last picture
    w = 0,
    h = 0;
  function resize() {
    const { clientWidth, clientHeight } = canvas,
      ratio = pixelRatio(quality, clientWidth, clientHeight, devicePixelRatio);
    if (w === clientWidth && h === clientHeight && ratio === renderer.getPixelRatio()) return;
    w = clientWidth;
    h = clientHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    changed = true;
  }
  // The address follows the view, so that a link, a reload or a screenshot with the address
  // bar leads back to the same spot.
  let noted = 0,
    noting = 0;
  function noteView() {
    if (!town.ready || town.walk || view.touches === noted) return;
    noted = view.touches;
    clearTimeout(noting);
    noting = setTimeout(() => {
      const next = writeView(location.search, view.describe());
      if (next === location.search) return;
      try {
        history.replaceState(history.state, "", next + location.hash);
      } catch {} // a browser may refuse this for a page opened as a file
    }, 400);
  }
  let warm = false;
  /** Draw if needed. Returns the wait for the next frame, or nothing to sleep. */
  function frame(now, dt) {
    // The resize observer reports when there is something to draw on again.
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    if (running) {
      elapsed += dt;
      pending += dt;
    } else pending = 0;
    resize();
    // A walk has a camera of its own and leaves the view of the map untouched.
    const { walk } = town,
      moved = walk ? walk.update(dt, w, h) : view.update(dt);
    // While the town moves, the regular update moves the clock along.
    const clock = clockAlone && !running && environment.auto,
      ticked = clock && now >= clockDue - 1;
    if (ticked) {
      clockDue = now + clockGap;
      // The environment takes half a second at most. Its regular update below
      // passes no time, so later choices still apply at once.
      for (let i = 0; i < 2; i++) environment.update(clockGap / 2000);
    }
    // The scheduler may make up for a late frame, so allow a shorter gap.
    if (moved || changed || ticked || (running && now - lastDraw >= frameGap - 9)) {
      const layout = moved || changed;
      // Clear first so a module can request the next frame while updating.
      changed = building = false;
      environment.update(pending);
      town.update((drawn = elapsed));
      if (town.ready && !walk) sunFocus.update(camera);
      pending = 0;
      if (layout && !walk) {
        town.project(w, h);
        const { elements } = camera.matrixWorld;
        byId("north").firstElementChild.style.transform = `rotate(${-Math.atan2(elements[2], -elements[6])}rad)`;
      }
      if (town.ready && !warm) {
        warm = true;
        warmShaders(renderer, scene, camera);
      }
      renderer.render(scene, walk ? walk.camera : camera);
      if (environment.night) glow?.draw();
      else glow?.release();
      lastDraw = now;
    } else if (building) {
      // A picture for each step would take a phone longer than the steps.
      building = false;
      town.update(drawn, false);
    }
    miniature.setMoving(view.moving);
    noteView();
    return waitAfter({
      moving: changed || (walk ?? view).moving,
      building, // for a phone in motion this takes longer, as every frame draws
      drew: lastDraw === now,
      rest: running ? frameGap : clock ? Math.max(0, clockDue - now) : undefined,
    });
  }
  // Tells tools/shoot.mjs that the view is complete and nothing more will be drawn.
  canvas.dataset.still = "false";
  scheduler = createScheduler((now, dt) => {
    const gap = frame(now, dt);
    canvas.dataset.still = String(gap === undefined && !town.waiting());
    // And tools/check.mjs which view that is, as a page opened as a file may not write its address.
    if (canvas.dataset.still === "true") canvas.dataset.view = writeView("", view.describe());
    return gap;
    // Without this it would look still from a press of a button to the next frame.
  }, { interval: quality.interval, asked: () => (canvas.dataset.still = "false") });
  pauseUnseen(canvas, scheduler, () => {
    // The browser may have dropped the picture or the whole graphics context.
    renderer.shadowMap.needsUpdate = true;
    changed = true;
  });
  new ResizeObserver(scheduler.wake).observe(canvas);
  // Browser zoom or another monitor can change only the pixel density.
  addEventListener("resize", scheduler.wake);
  (function watchDensity() {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener("change", () => {
      scheduler.wake();
      watchDensity();
    }, { once: true });
  })();
  scheduler.block("map", true); // until there is something to show
  scheduler.start();
  return {
    town,
    /** The same as if the page had been opened with this view. */
    openView(place) {
      canvas.dataset.still = "false";
      releaseSun();
      town.forget();
      return town.showView(place);
    },
    walk() {
      releaseSun();
      return town.startWalk();
    },
  };
}

/** Opens the town with the view of the address. */
async function open() {
  const { town, openView, walk } = start();
  if (!(await town.show())) return;
  const query = new URLSearchParams(location.search);
  if (!town.showView(readView(location.search))) town.showPlace(query.get("scene"));
  // Many pictures from one page, see tools/shoot.mjs.
  addEventListener("diorama:view", ({ detail }) => openView(readView(detail)));
  // ?walk starts on the street, beside the place of ?scene= if there is one.
  if (query.has("walk")) walk();
}
open().catch((error) => {
  console.error(error);
  tell(byId("notice"), { say: "noGraphics" });
});
