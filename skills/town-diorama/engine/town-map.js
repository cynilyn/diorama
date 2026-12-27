import { Color, Vector3 } from "three";
import config from "#town/config.json";
import data from "#town/region.json";
import { either, inWords, says, tell } from "./page-words.js";
import { createWalk, walkMarkup } from "./walk.js";
import "./walk.css";

const byId = (id) => document.getElementById(id);
const kilometres = (units) => ((units * data.metadata.metersPerUnit) / 1000).toFixed(1);
const [west, east, north, south] = data.bounds;
export const townSize = `${kilometres(east - west)} × ${kilometres(south - north)} km`;

const LIFT = 0.05, // units above the ground that a view of a place looks at
  LOOK = { az: 0.44, el: 0.68 };
/** The places that the menu leads to. `size` is how much of the town a view of one shows, in units, and `az` the degrees from which it is looked at. */
const places = data.sites.map(({ name, x, z, size = 3.4, az }, i) => ({ names: [name, config.english.places[i]], get name() { return either(this.names); }, x, z, size, look: { ...LOOK, ...(az === undefined ? {} : { az: (az * Math.PI) / 180 }) } }));

export const mapMarkup = `
  <div id="siteLabels" hidden><svg aria-hidden="true"></svg></div>
  <div id="landmarks" role="group" ${says({ name: "places" })} hidden>${places
    .map((_, i) => `<button data-landmark="${i}"></button>`)
    .join("")}</div>
  <section id="environment" ${says({ name: "settings" })} hidden></section>
  <section id="walker" ${says({ name: "walk" })} hidden>${walkMarkup}</section>`;

/**
 * The town with the names on it, the list of its places and walks through its streets.
 * `onMap()` tells that the map is there, `onDetail()` that more of it was built, and `onPending()` that
 * more is to come, for which update() has to be called again. `invalidate()` requests a repaint. Walks
 * sharpen the shadows of `sun` in `shadowMap`.
 */
export function createTownMap({
  scene, camera, view, environment, sun, shadowMap, mobile, isNight, onMap, onDetail, onPending, invalidate,
}) {
  const overlay = byId("siteLabels"),
    svg = overlay.querySelector("svg"),
    notice = byId("notice");
  let town, loading;
  let walk = null; // First-person walks, made for the first one.
  let labels = [];
  let ready = false,
    showLabels = false,
    closeUp = false; // A place fills the view, so the names step aside.
  let selected = -1;
  let dirty = true,
    obstacles = [];

  let noticeTimer;
  /** Shows a text of page-words.js, or none. */
  function notify(key, ms) {
    clearTimeout(noticeTimer);
    if (key) tell(notice, { say: key });
    notice.hidden = !key;
    if (ms) noticeTimer = setTimeout(() => (notice.hidden = true), ms);
  }
  function touch() {
    dirty = true;
    invalidate();
  }
  function updateOverlay() {
    overlay.hidden = !ready || !showLabels || closeUp;
    dirty = true; // Hidden names have no size, so measure them again.
  }
  function setCloseUp(on) {
    if (closeUp === on) return;
    closeUp = on;
    updateOverlay();
  }

  // The map
  function load() {
    loading ??= (async () => {
      const module = await import("./region.js");
      // Let the loading message paint before the geometry is built.
      await new Promise((done) => setTimeout(done, 40));
      town = module.addRegion(scene, invalidate);
      town.group.visible = false;
      town.setNight(isNight());
      labels = places.map(addLabel);
      writeNames();
      refresh();
    })();
    return loading;
  }
  /** Shows the map, building it first. Resolves to whether it is there. */
  async function show() {
    if (ready) return true;
    notify("loading");
    try {
      await load();
    } catch (error) {
      console.error(error);
      notify("failed");
      return false;
    }
    notify();
    if (ready) return true; // another caller waited for the same map
    ready = true;
    town.group.visible = true;
    document.body.classList.add("region");
    updateOverlay();
    onMap();
    view.setRegion(true);
    refresh();
    fit();
    return true;
  }

  // The names on it
  function addLabel({ x, z }, index) {
    const button = document.createElement("button");
    button.dataset.site = index;
    button.innerHTML = "<i></i><span></span>";
    button.onclick = () => {
      selected = index;
      refresh();
      setCloseUp(false);
      const { x, y, z } = labels[index].point;
      view.visit([x, y, z], 2.2);
      invalidate();
    };
    overlay.append(button);
    const lead = document.createElementNS("http://www.w3.org/2000/svg", "g");
    lead.innerHTML = '<path/><circle r="4"/>';
    svg.append(lead);
    return { button, lead, point: new Vector3(x, town.ground(x, z) + 0.12, z), width: 0, height: 0, slot: 0 };
  }
  function writeNames() {
    list.childNodes.forEach((button, i) => (button.textContent = places[i].name));
    labels.forEach(({ button }, i) => {
      const { name } = places[i];
      button.querySelector("span").textContent = button.title = name;
      button.setAttribute("aria-label", name);
    });
    touch();
  }
  function refresh() {
    labels.forEach(({ button }, i) => button.setAttribute("aria-pressed", String(i === selected)));
    touch();
  }
  function measure() {
    dirty = false;
    obstacles = [...document.querySelectorAll("#title, #time, #tools, #zoom, #landmarks, #environment")]
      .map((node) => node.getBoundingClientRect())
      .filter((r) => r.width && r.height)
      .map((r) => [r.left - 5, r.top - 5, r.right + 5, r.bottom + 5]);
    for (const { button } of labels) {
      button.hidden = false;
      button.classList.remove("mini", "edge");
    }
    for (const label of labels) {
      label.width = label.button.offsetWidth;
      label.height = label.button.offsetHeight;
    }
  }
  const overlaps = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const at = (x, y, w, h) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  const freeIn = (w, h) => (box) =>
    box[0] > 4 && box[1] > 4 && box[2] < w - 4 && box[3] < h - 18 && !obstacles.some((o) => overlaps(box, o));
  const projected = new Vector3();
  function onScreen(point, w, h) {
    const p = projected.copy(point).project(camera);
    return [((1 + p.x) * w) / 2, ((1 - p.y) * h) / 2];
  }
  /** Puts the names where there is room for them. Call it whenever the view has changed. */
  function project(w, h) {
    if (walk?.active) return;
    // Moving the view by hand ends the close look at a place.
    if (closeUp && !view.framed) setCloseUp(false);
    if (!ready || closeUp || !showLabels) return;
    if (dirty) measure();
    const free = freeIn(w, h),
      used = [],
      spots = labels.map(({ point }) => onScreen(point, w, h));
    const order = labels.map((_, i) => i).sort((a, b) => Number(b === selected) - Number(a === selected));
    const covered = [];
    for (const i of order) {
      const label = labels[i],
        { button, lead, width, height } = label,
        [x, y] = spots[i];
      const visible = free(at(x, y, 8, 8));
      button.hidden = !visible;
      button.classList.remove("edge");
      lead.style.display = visible ? "" : "none";
      if (!visible) {
        covered.push(i);
        continue;
      }
      const side = width / 2 + 17;
      const slots = [
        [0, 31], [0, -34], [side, 0], [-side, 0], [side, 27], [-side, 27], [side, -27], [-side, -27], [0, 60], [0, -64],
      ];
      const box = (slot) => at(x + slots[slot][0], y + slots[slot][1], width + 6, height + 5);
      const open = (slot) => {
        const b = box(slot);
        return free(b) && !used.some((u) => overlaps(b, u)) &&
          !spots.some(([a, c], j) => j !== i && overlaps(b, at(a, c, 12, 12)));
      };
      // Trying the previous slot first keeps the names still while the map turns.
      const slot = [label.slot, ...slots.keys()].find(open),
        mini = slot === undefined;
      button.classList.toggle("mini", mini);
      const [dx, dy] = mini ? [0, 0] : slots[slot];
      if (!mini) label.slot = slot;
      used.push(mini ? at(x, y, 30, 26) : box(slot));
      button.style.left = `${x + dx}px`;
      button.style.top = `${y + dy}px`;
      lead.style.display = mini ? "none" : "";
      lead.children[0].setAttribute("d", `M${x} ${y} L${x + dx} ${y + dy}`);
      lead.children[1].setAttribute("cx", x);
      lead.children[1].setAttribute("cy", y);
    }
    for (const i of covered) pinToEdge(i, spots[i], w, h, free, used);
  }
  /** The free place of this size closest to a point, as [x, y, box] or null. */
  function nearestFree(x, y, bw, bh, w, h, free, used, reach) {
    let best = null,
      nearest = Infinity;
    for (let cy = bh / 2 + 5; cy < h - bh / 2 - 18; cy += 12)
      for (let cx = bw / 2 + 5; cx < w - bw / 2 - 4; cx += 12) {
        const distance = Math.hypot(cx - x, cy - y);
        if (distance >= nearest || distance > reach) continue;
        const box = at(cx, cy, bw, bh);
        if (!free(box) || used.some((u) => overlaps(box, u))) continue;
        best = [cx, cy, box];
        nearest = distance;
      }
    return best;
  }
  /** A place under the buttons or just past the border has its name at the nearest free spot, pointing to it. */
  function pinToEdge(i, [x, y], w, h, free, used) {
    const reach = 220;
    if (x < -reach || y < -reach || x > w + reach || y > h + reach) return;
    const { button, width, height } = labels[i];
    for (const mini of [false, true]) {
      const best = nearestFree(x, y, mini ? 46 : width + 20, mini ? 28 : height + 5, w, h, free, used, 2 * reach);
      if (!best) continue;
      const [cx, cy, box] = best;
      used.push(box);
      button.hidden = false;
      button.classList.add("edge");
      button.classList.toggle("mini", mini);
      button.style.left = `${cx}px`;
      button.style.top = `${cy}px`;
      button.style.setProperty("--turn", `${Math.atan2(y - cy, x - cx)}rad`);
      return;
    }
  }

  /** Keeps the town centred below the buttons along the top. */
  function fit() {
    // They are hidden during a walk, and the map must not move meanwhile.
    if (walk?.active) return;
    const { height, top, bottom } = byId("time").getBoundingClientRect(),
      covered = ready && height && top < innerHeight / 2 ? bottom : 0;
    view.setInset(0, 0, Math.round(Math.min(innerHeight * 0.2, covered)));
    touch();
  }
  addEventListener("resize", fit);

  // The list of places
  const list = byId("landmarks"),
    listOpener = byId("landmark");
  inWords(writeNames);
  listOpener.setAttribute("aria-controls", "landmarks");
  listOpener.setAttribute("aria-expanded", "false");
  function toggleList(on) {
    if (list.hidden === !on) return;
    list.hidden = !on;
    listOpener.setAttribute("aria-expanded", String(on));
    touch();
  }
  listOpener.onclick = () => toggleList(list.hidden);
  /** Takes a close look at a place. Returns whether there is one. */
  function visitPlace(place) {
    if (!place || !ready) return false;
    const { x, z, size, look } = place;
    toggleList(false);
    return visitView({ point: [x, town.ground(x, z) + LIFT, z], size, ...look });
  }
  /** Takes the view that view.describe() gave. Returns whether the map could show it. */
  function visitView(place) {
    if (!place || !ready) return false;
    selected = -1;
    setCloseUp(true);
    refresh();
    view.inspect({ ...place, close: true });
    return true;
  }
  list.onclick = ({ target }) => {
    if (visitPlace(places[target.closest("button")?.dataset.landmark])) listOpener.focus();
  };
  // The names are still switched on during a close look, so the first press of their button
  // brings them back instead of switching them off.
  byId("markers").addEventListener(
    "click",
    (event) => {
      if (!closeUp || !showLabels) return;
      event.stopImmediatePropagation();
      setCloseUp(false);
      touch();
    },
    true,
  );

  // Walks
  const walkOpener = byId("walk");
  const air = new Color(),
    clearAir = new Color(0xa9cbe0);
  /** Colour of the horizon, from the backdrop that the environment paints. */
  function airColor() {
    const backdrop = document.body.style.getPropertyValue("--sky-mid").trim();
    air.set(backdrop || "#e8eeee");
    const { hour, weather } = environment;
    if (weather === "clear" && !isNight()) air.lerp(clearAir, hour >= 8 && hour <= 17 ? 0.7 : 0.15);
    return air;
  }
  /** Walks near the middle of the view. Returns whether a walk is under way. */
  function startWalk() {
    if (!ready) return false;
    if (walk?.active) return true;
    toggleList(false);
    if (!popover.hidden) toggleEnvironment(false);
    walk ??= createWalk({
      element: byId("walker"),
      scene,
      group: town.group,
      map: town.walkMap,
      ground: town.ground,
      sites: places,
      sun,
      shadowMap,
      sky: airColor,
      mobile,
      wake: invalidate,
      onExit() {
        document.body.classList.remove("walking");
        view.setLocked(false);
        fit();
        walkOpener.focus({ preventScroll: true });
      },
    });
    const { x, z, az } = view.target;
    if (!walk.enter({ x, z, yaw: az })) {
      notify("noStreet", 4000);
      return false;
    }
    view.setLocked(true);
    document.body.classList.add("walking");
    // The walk brings paving of its own, which needs weather before the first frame
    // even where every close-up is cached and town.update() reports nothing new.
    onDetail();
    return true;
  }
  walkOpener.onclick = startWalk;

  // Season, weather and hour
  const popover = byId("environment"),
    opener = byId("weather");
  function toggleEnvironment(on) {
    popover.hidden = !on;
    opener.setAttribute("aria-expanded", String(on));
    touch();
  }
  opener.onclick = () => toggleEnvironment(popover.hidden);

  addEventListener("keydown", ({ key }) => {
    if (key !== "Escape") return;
    if (!list.hidden) {
      toggleList(false);
      listOpener.focus();
    } else if (!popover.hidden) {
      toggleEnvironment(false);
      opener.focus();
    }
  });
  addEventListener("pointerdown", ({ target }) => {
    if (!target.closest("#landmarks, #landmark")) toggleList(false);
    if (!popover.hidden && !target.closest("#environment, #weather, #night")) toggleEnvironment(false);
  });

  return {
    show,
    /** Shows a place by its name in either language, if there is one. */
    showPlace: (name) => visitPlace(places.find(({ names }) => names.includes(name))),
    showView: visitView,
    startWalk,
    project,
    /** Builds all close-ups anew, so that a view looks as it does on a page just opened. */
    forget: () => town?.forget(),
    /** Whether the map will still change by itself, though nothing moves. */
    waiting: () => Boolean(town?.waiting()),
    get ready() {
      return ready;
    },
    /** The walk while one is under way, else null. Its camera shows the scene. */
    get walk() {
      return walk?.active ? walk : null;
    },
    /** Not `drawn` if no picture follows. */
    update(elapsed, drawn = true) {
      if (!ready) return;
      // Closer views stream in detail that needs weather, shadows and a redraw.
      const detail = town.update(walk?.active ? walk.camera : camera, elapsed, drawn);
      if (detail === "pending") onPending(); // nothing to dress or to draw yet
      else if (detail) onDetail();
    },
    setNight(on) {
      town?.setNight(on);
      touch();
    },
    setLabels(on) {
      showLabels = on;
      if (on) closeUp = false;
      updateOverlay();
      touch();
    },
    reset() {
      selected = -1;
      setCloseUp(false);
      refresh();
    },
  };
}
