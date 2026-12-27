// Piers, girders, abutments and railings of all bridges of the regional map. From far away a
// deck is all that shows, and the whole map has too many bridges to hold the rest of each of
// them at once. So they are kept by cells of the map: a cell is planned and drawn when a
// view first comes close to it, and hidden again from further away.
import { bridgeDetails, waterBridges } from "./bridge-detail.js";
import { CHUNK as CELL } from "./chunk-size.js";
import { flyoverDetails } from "./flyovers.js";
import { decksOf } from "./walk-path.js";

const BELOW = 0.05, // units that a pier may reach into the ground
  WIDER = 0.2; // and that the parts of a bridge may lie beside its line

/** The cells of the map with their decks. `bounds` is [x0, x1, y0, y1, z0, z1]. */
export function deckCells(decks, ground) {
  const cells = new Map();
  for (const [road, levels] of decks) {
    const xs = road.p.map(([x]) => x),
      zs = road.p.map(([, z]) => z),
      [x0, x1] = [Math.min(...xs), Math.max(...xs)],
      [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    const key = [(x0 + x1) / 2 / CELL[0], (z0 + z1) / 2 / CELL[1]].map(Math.floor).join();
    if (!cells.has(key))
      cells.set(key, { roads: new Set(), bounds: [1, -1, 1, -1, 1, -1].map((s) => s * Infinity) });
    const { roads, bounds: b } = cells.get(key);
    roads.add(road);
    const low = Math.min(...road.p.map((q) => ground(...q))) - BELOW,
      wide = WIDER + road.w / 300;
    [x0 - wide, x1 + wide, low, Math.max(...levels) + BELOW, z0 - wide, z1 + wide].forEach((v, i) => {
      b[i] = i % 2 ? Math.max(b[i], v) : Math.min(b[i], v);
    });
  }
  return [...cells.values()];
}

/**
 * `cells` of all bridges and `steps(batch, cell)`, which adds the parts of one of them and
 * yields after each bridge, as a cell of many takes longer than a frame may. `draw` does so at
 * once. The same view always shows the same, as no cell depends on which others came before.
 */
export function createDeckDetails(map, ground, compact = false) {
  const decks = decksOf(map, ground);
  let builders = null;
  function plan() {
    const over = waterBridges(map, ground);
    return [
      [flyoverDetails(map, ground, compact, decks, over), "flyovers"],
      [bridgeDetails(map, ground, compact, decks, over), "bridges"],
    ];
  }
  function* steps(batch, { roads }) {
    if (!builders) {
      builders = plan();
      yield;
    }
    const counts = [];
    for (const [all, name] of builders) {
      const count = { [name]: 0, structures: 0, furnished: 0 },
        placed = [];
      counts.push(count);
      for (const o of all[name].filter(({ road }) => roads.has(road))) {
        const added = all.add(batch, [o], placed);
        for (const key in count) count[key] += added[key];
        yield;
      }
    }
    return counts;
  }
  return {
    cells: deckCells(decks, ground),
    steps,
    draw(batch, cell) {
      const all = steps(batch, cell);
      for (;;) {
        const { done, value } = all.next();
        if (done) return value;
      }
    },
  };
}
