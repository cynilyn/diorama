// The car parks in the open that the plan of the town has, see grounds.js. It only tells their
// outlines: the bays in them, which way they run and the ways in from the street follow from rules. Where a lane
// runs through a car park, that is its aisle. They come in the form of aisle-parks.js, which
// paints them and finds those that the map shows by their aisles alone. Lengths are in metres.

import { boxOf, closer, createIndex, createKerbs, inside, meets, signedArea } from "./block-paving.js";
import { createKeepOff } from "./car-park-rules.js";

const STALL = 5, // the depth of a bay
  AISLE = 6,
  MODULE = 2 * STALL + AISLE,
  PAIR = 5, // the width of two bays
  EDGE = 0.4, // from the kerb to the first row
  SLIM = STALL + AISLE - 0.5, // less than this has one row, whose aisle is the street
  SHALLOW = 4.2, // less than this has no bays across it
  TURN = 6, // free at both ends of the rows in the middle, where cars turn into the next aisle
  LANE = 12, // of a lane inside a car park that tell how its rows run
  NEAR = 12, // to a street that a way leads to
  DRIVE = 3, // half of the width of that way
  ENOUGH = 0.6, // share of the bays of a plan that have to find room, or another one is tried
  SPARSE = 0.6, // the same of those that its size has room for
  APART = 0.1, // between rows along two kerbs, as those that merely cross have no gap
  PAST = 3.5, // from the kerb to a row behind a street that runs along it
  COVERED = 0.2; // share of a car park below water, a pitch or a playground that is a mistake
const solid = new Set(["water", "pitch", "playground"]);

/** The stretches of [a, b] pairs that two sorted lists share. */
function shared(p, q) {
  const found = [];
  for (const [a, b] of p) for (const [c, d] of q) if (Math.min(b, d) > Math.max(a, c)) found.push([Math.max(a, c), Math.min(b, d)]);
  return found;
}
/** Where the line at `v` runs through an outline, as [from, to] along u. */
function spansAt(ring, v) {
  const cuts = [];
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length];
    if (b > v !== d > v) cuts.push(((c - a) * (v - b)) / (d - b) + a);
  });
  cuts.sort((a, b) => a - b);
  return cuts.flatMap((u, i) => (i % 2 ? [] : [[u, cuts[i + 1]]])).filter(([a, b]) => b > a);
}
/** The same for all lines between `v0` and `v1`, by three of them. */
const band = (ring, v0, v1) =>
  [v0 + 0.05, (v0 + v1) / 2, v1 - 0.05].map((v) => spansAt(ring, v)).reduce(shared);

/**
 * The rows of bays in an outline whose rows run along u, as { v, way, spans }: their front is at
 * `v` and they reach STALL to the side `way`. `aisle` is where an aisle runs, if that is known.
 * Without it the first row lies along the lower kerb, or along the upper one if `flip` is set.
 */
function rowsIn(ring, { aisle = null, flip = false }) {
  const [, , low, high] = boxOf(ring),
    deep = high - low;
  if (deep < SHALLOW) return [];
  if (deep < SLIM && aisle === null) {
    const reach = Math.min(STALL, deep - 0.2),
      v = (low + high - reach) / 2;
    return [{ v, way: 1, deep: reach, spans: band(ring, v, v + reach) }];
  }
  const rows = [],
    first = aisle ?? (flip ? high - EDGE - STALL - AISLE / 2 : low + EDGE + STALL + AISLE / 2),
    from = first - Math.ceil((first - low) / MODULE) * MODULE;
  for (let middle = from; middle < high + MODULE; middle += MODULE) {
    const lane = band(ring, middle - AISLE / 2, middle + AISLE / 2);
    if (!lane.length) continue;
    for (const way of [-1, 1]) {
      const v = middle + (way * AISLE) / 2,
        bays = shared(band(ring, ...[v, v + way * STALL].sort((a, b) => a - b)), lane);
      // Rows back to back in the middle of a car park end before its kerb does.
      const back = band(ring, ...[v + way * STALL, v + way * (2 * STALL + AISLE)].sort((a, b) => a - b));
      const spans = bays.map(([a, b]) => (back.some(([c, d]) => Math.min(b, d) - Math.max(a, c) > (b - a) / 2) ? [a + TURN, b - TURN] : [a + EDGE, b - EDGE]));
      rows.push({ v, way, deep: STALL, spans: spans.filter(([a, b]) => b - a >= PAIR) });
    }
  }
  return rows;
}
const pairsOf = (rows) => rows.reduce((n, { spans }) => n + spans.reduce((k, [a, b]) => k + Math.floor((b - a) / PAIR), 0), 0);

/** The angle of the lanes inside an outline and a point of the longest, or null without any. */
function lanesIn(ring, lanes, unit) {
  let best = null;
  for (const { a, b } of lanes) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit;
    // As far as it lies inside, to a tenth.
    let n = 0;
    for (let i = 0.05; i < 1; i += 0.1) if (inside([ring], [a[0] + (b[0] - a[0]) * i, a[1] + (b[1] - a[1]) * i])) n++;
    if ((l * n) / 10 >= LANE && !(best?.l >= (l * n) / 10)) best = { l: (l * n) / 10, a, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  return best;
}
function longestSide(ring) {
  let best = 0,
    angle = 0;
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length],
      l = Math.hypot(c - a, d - b);
    if (l > best) [best, angle] = [l, Math.atan2(d - b, c - a)];
  });
  return angle;
}

/**
 * The car parks `list` of carParksOf() on a map as { box, ground, marks, islands, plots, mapped },
 * see planAisleParks(), whose own `parks` keep their bays. `taken(box, outline)` tells what else
 * keeps bays away. A car park keeps off nothing itself, as it is mapped like all the rest, but
 * one that lies on water or a sports ground is left out.
 */
export function planMappedParks(list, { areas, roads, streams, buildings }, unit, { parks = [], taken = () => false } = {}) {
  if (!list.length) return [];
  const blocked = createKeepOff({ roads, streams, buildings }, unit),
    crossed = createKeepOff({ roads: roads.filter(({ kind }) => kind === "rail"), streams, buildings }, unit),
    { facing } = createKerbs(roads, [], unit),
    solids = createIndex(),
    laid = createIndex(),
    lanes = createIndex();
  for (const { kind, rings } of areas) if (solid.has(kind)) solids.add(boxOf(rings[0]), rings);
  for (const { marks } of parks)
    for (const row of marks) {
      const ring = [row[0][0], row.at(-1)[0], row.at(-1)[1], row[0][1]];
      laid.add(boxOf(ring), ring);
    }
  for (const { p, kind, bridge, w } of roads) {
    if (bridge || kind === "path" || kind === "rail") continue;
    for (let i = 1; i < p.length; i++) lanes.add(boxOf([p[i - 1], p[i]], w / 2 / unit), { a: p[i - 1], b: p[i], w, kind });
  }

  /** The share of an outline, by a grid of points, that lies on something solid. */
  function covered(ring, box) {
    const near = [...solids.near(box)];
    if (!near.length) return 0;
    let all = 0,
      hit = 0;
    for (let i = 0.05; i < 1; i += 0.1)
      for (let j = 0.05; j < 1; j += 0.1) {
        const q = [box[0] + (box[1] - box[0]) * i, box[2] + (box[3] - box[2]) * j];
        if (!inside([ring], q)) continue;
        all++;
        if (near.some((rings) => inside(rings, q))) hit++;
      }
    return all ? hit / all : 0;
  }
  /** The way from a car park that no street touches to one close by, or null. */
  function wayIn(ring, box) {
    const touches = [...lanes.near(box)].some(({ a, b, w }) =>
      inside([ring], a) || inside([ring], b) || ring.some((c, i) => closer(c, ring[(i + 1) % ring.length], a, b, (w / 2 + 1.5) / unit)));
    if (touches) return null;
    let best = null;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l * unit < 2 * DRIVE + 1) return;
      const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
        n = [u[1], -u[0]]; // out of an outline that runs as all of them do here
      for (const share of [0.5, 0.2, 0.8]) {
        const s = Math.min(l - DRIVE / unit, Math.max(DRIVE / unit, l * share)),
          o = [a[0] + u[0] * s, a[1] + u[1] * s],
          d = facing(o, n, NEAR + 12);
        if (d === null || d > NEAR || (best && best.d <= d)) continue;
        const at = (side, out) => [0, 1].map((k) => o[k] + (u[k] * side * DRIVE + n[k] * out) / unit),
          outline = [at(-1, d), at(1, d), at(1, -0.5), at(-1, -0.5)];
        if (crossed(outline, { wall: 0.5 }) || [...solids.near(boxOf(outline))].some((rings) => meets(outline, rings[0], 0))) continue;
        best = { d, outline };
      }
    });
    return best?.outline ?? null;
  }

  /** Whether nothing is in the way of two bays with this outline, nor one of the car parks `before`. */
  function open(outline, before) {
    const near = boxOf(outline);
    return !blocked(outline, { wall: 0.6, way: 0.4 }) && !taken(near, outline) &&
      ![...laid.near(near)].some((o) => meets(outline, o, 0.2 / unit)) &&
      ![...solids.near(near)].some((rings) => meets(outline, rings[0], 0.6 / unit)) &&
      !before.some((ring) => meets(outline, ring, APART / unit));
  }
  /** The lines between the bays of a plan that find room, one list for each unbroken row. */
  function lay({ rows, from }, before) {
    const marks = [];
    for (const { v, way, deep, spans } of rows)
      for (const [start, end] of spans) {
        const n = Math.floor((end - start) / PAIR),
          first = (start + end - n * PAIR) / 2;
        let row = null;
        for (let i = 0; i < n; i++) {
          const [u0, u1] = [first + i * PAIR, first + (i + 1) * PAIR],
            outline = [from(u0, v), from(u1, v), from(u1, v + way * deep), from(u0, v + way * deep)];
          if (!open(outline, before)) row = null;
          else {
            if (!row) marks.push((row = [[outline[0], outline[3]]]));
            row.push([outline[1], outline[2]]);
          }
        }
      }
    return marks;
  }
  /**
   * The same for rows along the kerbs, the longest first. That is how cars stand where a car park
   * bends, or where lanes run around in it or past it.
   */
  function layAlong(ring, before) {
    const marks = [],
      aisles = []; // in front of the rows so far, and those themselves
    const sides = ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length] }))
      .map(({ a, b }) => ({ a, b, l: Math.hypot(b[0] - a[0], b[1] - a[1]) * unit }))
      .filter(({ l }) => l >= 2 * PAIR)
      .sort((p, q) => q.l - p.l);
    for (const { a, b, l } of sides) {
      const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], // units for a metre
        at = (along, into) => [a[0] + u[0] * along - u[1] * into, a[1] + u[1] * along + u[0] * into],
        box4 = (u0, u1, v0, v1) => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)],
        n = Math.floor((l - 2 * EDGE) / PAIR),
        first = (l - n * PAIR) / 2;
      let best = { count: 0 };
      for (const from of [EDGE, PAST])
        for (const deep of [STALL, SHALLOW]) {
          const rows = [];
          let row = null,
            count = 0;
          for (let i = 0; i < n; i++) {
            const [u0, u1] = [first + i * PAIR, first + (i + 1) * PAIR],
              outline = box4(u0, u1, from, from + deep),
              ahead = at((u0 + u1) / 2, from + deep + 2);
            const fits = outline.every((q) => inside([ring], q)) &&
              (inside([ring], ahead) || [...lanes.near(boxOf([ahead]))].some((o) => closer(ahead, ahead, o.a, o.b, o.w / 2 / unit))) &&
              !aisles.some((o) => meets(outline, o, APART / unit)) && open(outline, before);
            if (!fits) {
              row = null;
              continue;
            }
            if (!row) rows.push((row = { from: u0, line: [[at(u0, from + deep), at(u0, from)]] }));
            row.to = u1;
            row.line.push([at(u1, from + deep), at(u1, from)]);
            count++;
          }
          if (count > best.count) best = { count, rows, from, deep };
        }
      for (const o of best.rows ?? []) {
        marks.push(o.line);
        aisles.push(box4(o.from, o.to, best.from, best.from + best.deep + AISLE - 0.5));
      }
    }
    return marks;
  }
  /** Whether a street runs a little ahead of a line between two bays, seen from its back. */
  const onStreet = ([front, back]) => {
    const l = Math.hypot(front[0] - back[0], front[1] - back[1]) * unit,
      ahead = front.map((v, k) => v + ((v - back[k]) / l) * 2);
    return [...lanes.near(boxOf([ahead]))].some(({ a, b, w }) => closer(ahead, ahead, a, b, (w / 2 + 1) / unit));
  };
  const laidIn = (marks) => marks.reduce((n, row) => n + row.length - 1, 0);

  /** The bays of a car park and rectangles that cover it all but for its slanted ends. */
  function fill(ring, box, before) {
    const lane = lanesIn(ring, lanes.near(box), unit);
    /** Rows along an angle, with what turns their metres back into the map. */
    function layout(angle, options) {
      const [c, s] = [Math.cos(angle), Math.sin(angle)],
        [x, z] = ring[0],
        to = ([p, q]) => [((p - x) * c + (q - z) * s) * unit, ((q - z) * c - (p - x) * s) * unit],
        from = (u, v) => [x + (u * c - v * s) / unit, z + (u * s + v * c) / unit],
        own = ring.map(to),
        rows = rowsIn(own, options.along ? { aisle: to(options.along)[1] } : options);
      return { own, from, rows, c, s, pairs: pairsOf(rows) };
    }
    const angle = longestSide(ring),
      free = () => [0, Math.PI / 2].flatMap((turn) => [false, true].map((flip) => layout(angle + turn, { flip })));
    let plan = null,
      marks = [];
    // Along a lane inside, and else the way that has the most bays, unless too many of them are
    // in the way of something. The first of equals, so that rows run along the longest side.
    for (const plans of [() => (lane ? [layout(lane.angle, { along: lane.a })] : []), free]) {
      for (const o of plans().sort((p, q) => q.pairs - p.pairs)) {
        if (plan && o.pairs <= laidIn(marks)) continue;
        const some = lay(o, before);
        if (!plan || laidIn(some) > laidIn(marks)) [plan, marks] = [o, some];
        if (laidIn(marks) >= ENOUGH * o.pairs) break;
      }
      if (plan?.pairs && laidIn(marks) >= ENOUGH * plan.pairs) break;
    }
    if (laidIn(marks) < (SPARSE * Math.abs(signedArea(ring)) * unit * unit * 2) / (MODULE * PAIR)) {
      const others = layAlong(ring, before);
      if (laidIn(others) > laidIn(marks)) marks = others;
    }
    // A single row beside a street opens towards it, whichever side that is.
    marks = marks.map((row) => {
      const turned = row.map(([front, back]) => [back, front]),
        ahead = (lines) => lines.filter(onStreet).length;
      return marks.length === 1 && ahead(turned) > ahead(row) ? turned : row;
    });
    const { own, from, c, s } = plan,
      [, , low, high] = boxOf(own),
      strips = Math.max(1, Math.round((high - low) / MODULE)),
      half = (high - low) / strips / 2,
      plots = [];
    for (let i = 0; i < strips; i++) {
      const v = low + half * (2 * i + 1);
      for (const [a, b] of spansAt(own, v)) {
        const [x, z] = from((a + b) / 2, v);
        plots.push({ x, z, c, s, a: (b - a) / 2 / unit, b: half / unit });
      }
    }
    return { marks, plots };
  }

  const outlines = createIndex();
  return list.flatMap(({ form, ring: told }) => {
    const ring = signedArea(told) < 0 ? [...told].reverse() : told,
      box = boxOf(ring);
    if (covered(ring, box) > COVERED) return [];
    const before = [...outlines.near(box)],
      drive = wayIn(ring, box);
    outlines.add(box, ring);
    // Most of a large map is never seen from close up, so its bays wait until somebody asks.
    let inner = null;
    const filled = () => (inner ??= fill(ring, box, before));
    return [{
      box: boxOf([...ring, ...(drive ?? [])]), ground: drive ? [ring, drive] : [ring], islands: [], mapped: true, form,
      get marks() {
        return filled().marks;
      },
      get plots() {
        return filled().plots;
      },
    }];
  });
}

/** Tells whether a mapped car park of `parks` lies within `metres` of an outline. */
export function createParkedNearby(parks, unit) {
  const index = createIndex();
  for (const { mapped, ground } of parks) if (mapped) index.add(boxOf(ground[0]), ground[0]);
  return (outline, metres) => [...index.near(boxOf(outline, metres / unit))].some((ring) => meets(outline, ring, metres / unit));
}
