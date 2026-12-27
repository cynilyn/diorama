// Eases the ground below the built-up parts of the town, once, before anything is drawn or placed
// on it: where a street climbs too steeply between houses, its points move towards the middle
// between their neighbours. Pure arithmetic on the grid, which region.js shares with everything
// that stands on it.
import underpasses from "#town/underpasses.json";

const EXAGGERATION = 1.65; // of all heights, see region.js

/** Streets are left alone up to this slope, in metres per metre without the exaggeration. */
export const STEEP = 0.12;
/** Metres that any point may move. */
export const MOST = 6;

const EASING = 12; // sweeps over the streets

const STREETS = new Set(["service", "minor", "tertiary", "secondary", "primary"]);
const TOWN = new Set(["residential", "industrial", "commercial", "school", "hospital"]);
const EITHER = new Set(["playground", "pitch"]); // in towns and parks; all other land stays as it is

// What a cell of the grid holds.
const STREET = 1,
  BUILT = 2,
  KEEP = 4,
  CHANNEL = 8; // a stream or the deck of a bridge

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

/** Areas, roads and streams of region.json as they are, before region.js plans on them. */
export function readMap(data) {
  function read({ count, data: text }, item) {
    const raw = atob(text);
    let i = 0,
      x = 0,
      z = 0;
    const uint = () => {
      let value = 0,
        shift = 0,
        byte;
      do {
        byte = raw.charCodeAt(i++);
        value |= (byte & 127) << shift;
        shift += 7;
      } while (byte & 128);
      return value;
    };
    const signed = () => {
      const n = uint();
      return n & 1 ? -(n + 1) / 2 : n / 2;
    };
    const points = () =>
      Array.from({ length: uint() }, () => {
        x += signed();
        z += signed();
        return [x / data.precision, z / data.precision];
      });
    return Array.from({ length: count }, () => item(uint, points));
  }
  return {
    areas: read(data.areas, (uint, points) => {
      const kind = data.areaKinds[uint()];
      return { kind, rings: Array.from({ length: uint() }, points) };
    }),
    roads: read(data.roads, (uint, points) => {
      const code = uint();
      return { kind: data.roadKinds[code >> 2], bridge: Boolean(code & 2), p: points() };
    }),
    streams: read(data.streams, (uint, points) => ({ kind: data.waterKinds[uint()], p: points() })),
  };
}

/** The four cells that share a point of the grid. */
const around = (n, cols) => [n, n - 1, n - cols, n - cols - 1];

/** Marks what lies in each cell of the grid. */
function survey(data, lots) {
  const { cols, rows, spacing } = data.terrain,
    [X0, , Z0] = data.bounds;
  const cells = new Uint8Array(cols * rows);
  /** The cell at a point, and all others up to `margin` cells away. */
  function put([x, z], flag, margin = 0) {
    const i = Math.floor((x - X0) / spacing),
      j = Math.floor((z - Z0) / spacing);
    for (let v = Math.max(0, j - margin); v <= Math.min(rows - 2, j + margin); v++)
      for (let u = Math.max(0, i - margin); u <= Math.min(cols - 2, i + margin); u++)
        cells[v * cols + u] |= flag;
  }
  /** Every cell that a line passes through, however short. */
  function line(p, flag, margin) {
    for (let i = 1; i < p.length; i++) {
      const [a, b] = p[i - 1],
        [c, d] = p[i];
      const cuts = [0, 1]; // where it crosses from one cell to the next
      for (const [from, to] of [[(a - X0) / spacing, (c - X0) / spacing], [(b - Z0) / spacing, (d - Z0) / spacing]])
        for (let g = Math.ceil(Math.min(from, to)); g < Math.max(from, to); g++)
          cuts.push((g - from) / (to - from));
      cuts.sort((s, t) => s - t);
      for (let k = 1; k < cuts.length; k++) {
        const t = (cuts[k - 1] + cuts[k]) / 2;
        put([a + (c - a) * t, b + (d - b) * t], flag, margin);
      }
    }
  }
  /** An area with its holes: all cells on an outline or with their middle inside. */
  function fill(rings, flag) {
    const crossed = new Map(); // row -> where outlines cross its middle
    for (const ring of rings) {
      line([...ring, ring[0]], flag);
      ring.forEach(([a, b], i) => {
        const [c, d] = ring[(i + 1) % ring.length];
        const last = (Math.max(b, d) - Z0) / spacing - 0.5;
        for (let j = Math.ceil((Math.min(b, d) - Z0) / spacing - 0.5); j < last; j++) {
          const z = Z0 + (j + 0.5) * spacing,
            x = a + ((c - a) * (z - b)) / (d - b);
          if (crossed.has(j)) crossed.get(j).push(x);
          else crossed.set(j, [x]);
        }
      });
    }
    for (const [j, xs] of crossed) {
      xs.sort((a, b) => a - b);
      for (let k = 1; k < xs.length; k += 2)
        for (let i = Math.ceil((xs[k - 1] - X0) / spacing - 0.5); i < (xs[k] - X0) / spacing - 0.5; i++)
          put([X0 + (i + 0.5) * spacing, Z0 + (j + 0.5) * spacing], flag);
    }
  }

  const { areas, roads, streams } = readMap(data);
  for (const { kind, rings } of areas) {
    if (TOWN.has(kind)) fill(rings, BUILT);
    else if (!EITHER.has(kind)) fill(rings, KEEP);
  }
  for (const { p } of streams) line(p, KEEP | CHANNEL);
  for (const { kind, bridge, p } of roads) {
    if (bridge) {
      // flyover-grade.js may turn up to 110 m of the road before a bridge into a deck.
      line(p, KEEP, 2);
      if (kind !== "path") line(p, CHANNEL);
    } else if (STREETS.has(kind)) line(p, STREET);
    // Expressways and tracks have cuttings and banks of their own.
    else if (kind !== "path") line(p, KEEP);
  }
  // The approach to a mouth is up to 57 m long.
  for (const { p, open } of underpasses.roads)
    [p[0], p.at(-1)].forEach((q, k) => open[k] && put(q, KEEP, 1));
  // region.js levels these by itself, from the heights of the data.
  for (const lot of lots) line([...lot, lot[0]], KEEP, 3);
  return cells;
}

/**
 * Streets that climb by more than STEEP: their points move towards the middle between
 * the neighbours. No line of the grid gets steeper than both that limit and the data.
 */
function easeStreets(grid, data, cells) {
  const { cols, rows, spacing } = data.terrain;
  const limit = STEEP * spacing * EXAGGERATION,
    most = (MOST * EXAGGERATION) / data.metadata.metersPerUnit;
  const before = Float32Array.from(grid),
    sides = [-1, 1, -cols, cols];
  const points = [];
  // The cut edge continues the border of the map.
  for (let j = 2; j < rows - 2; j++)
    for (let i = 2; i < cols - 2; i++) {
      const n = j * cols + i,
        near = around(n, cols).map((c) => cells[c]);
      if (near.some((c) => c & KEEP)) continue;
      if (near.some((c) => c & STREET && c & BUILT)) points.push(n);
    }
  for (let k = 0; k < EASING; k++)
    for (const n of points) {
      let top = -Infinity,
        bottom = Infinity,
        low = before[n] - most,
        high = before[n] + most;
      for (const side of sides) {
        const next = grid[n + side],
          room = Math.max(limit, Math.abs(before[n] - before[n + side]));
        top = Math.max(top, next);
        bottom = Math.min(bottom, next);
        low = Math.max(low, next - room);
        high = Math.min(high, next + room);
      }
      const y = grid[n];
      if (Math.max(top - y, y - bottom) <= limit || low > high) continue;
      grid[n] = clamp((y + (top + bottom) / 2) / 2, low, high);
    }
}

/**
 * Corrects `grid`, the heights of region.json in map units, in place. `lots` are the
 * outlines that region.js levels afterwards; the ground around them stays as it is.
 */
export function gradeUrban(grid, data, lots = []) {
  easeStreets(grid, data, survey(data, lots));
  return grid;
}
