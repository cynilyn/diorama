// Railway bridges. The map has a line for each track, a few metres from
// the next. All tracks that cross a place side by side share one deck here, a road of the
// kind "rail" like those that flyover-grade.js and flyovers.js raise, pier and wall off.
// Its `tracks` are the lines that lie on it. Lengths are in metres unless noted.
import { addApproaches, chainsOf, SHORTEST } from "./flyover-grade.js";
import { indexBoxes } from "./box-index.js";
import { odd } from "./plan-geometry.js";
import { GAUGE, SLEEPERS, tones as trackTones } from "./rail-tracks.js";
import { deckNormals, METRES } from "./walk-path.js";

const BESIDE = 12, // between two tracks of one deck
  JOINT = 1, // from the end of a street to the one that it meets
  TOGETHER = 60, // that a track keeps to a deck at least, unless it is no longer itself
  MOST = 0.5, // of a shorter one
  FINE = 10, // between the places where that is measured
  SCRAP = 3, // what is left of a track beyond its deck, if it is longer than this
  VERGE = 5.2, // of deck that a single track takes, without the parapets
  LEAST = 7, // width of a deck, see deckLevels() in walk-path.js
  DESCENT = 150, // of a track that leaves a deck, down to the ground
  STEP = 30,
  SAME = 1, // between the ends of two tracks that end together
  NIL = 1e-6; // map units
// A street below at least so many tracks, no two of them further than `gap` from each other
// but all of them this wide. Bridges that are longer than that are viaducts above the yard.
const YARD = { tracks: 4, gap: 70, width: 60, bridge: 160, margins: [18, 14, 11, 8] };

/** The nearest place of a line: how far to the right of `at`, and how much `past` its end that is. */
function sideways(p, [x, z], [nx, nz]) {
  let best = { d: Infinity };
  for (let i = 1; i < p.length; i++) {
    const [a, b] = p[i - 1],
      dx = p[i][0] - a,
      dz = p[i][1] - b,
      t = ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1),
      k = Math.max(0, Math.min(1, t)),
      [u, v] = [a + dx * k - x, b + dz * k - z],
      d = Math.hypot(u, v);
    if (d < best.d)
      best = { d, off: u * nx + v * nz, i, k, past: (i === 1 && t < 0) || (i === p.length - 1 && t > 1) ? Math.abs(t - k) * Math.hypot(dx, dz) : 0 };
  }
  return best;
}
/**
 * Where each of the `tracks` of a deck lies at each of its points, as { off, on, near }: in units
 * to one side, whether the track is there at all, and whether it is or ends just before.
 */
export function trackOffsets({ p, tracks = [], ...road }, across = deckNormals({ p, ...road })) {
  return tracks.map((line) => p.map((q, i) => {
    const { off, past } = sideways(line, q, across[i]);
    return { off, on: past * METRES < 1, near: past * METRES < FINE };
  }));
}

const keyOf = ([x, z]) => Math.round(x * 1000) + "," + Math.round(z * 1000);
/** Where ab crosses cd, from 0 to 1 along ab, or null. */
function crossing([ax, az], [bx, bz], [cx, cz], [dx, dz]) {
  const [rx, rz, sx, sz] = [bx - ax, bz - az, dx - cx, dz - cz],
    turn = rx * sz - rz * sx,
    t = ((cx - ax) * sz - (cz - az) * sx) / turn,
    u = ((cx - ax) * rz - (cz - az) * rx) / turn;
  return turn && t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
/**
 * The yard of a station lies on the ground, however many tracks have short bridges
 * over a street that dives below all of them. Cut such streets in place, and take what lies
 * below the tracks to `map.tunnels`, whose mouths underpasses.js draws. `mouths(map)` tells of
 * each of `map.tunnels` whether both ends find room for one. Where there is none, the street
 * stays, and the tracks are only painted over it: they are bridges, but `flat`.
 */
export function sinkStreets(map, unit, bound = (road) => road, mouths = ({ tunnels }) => tunnels.map(() => [true, true])) {
  const short = new Set();
  for (const { pieces, length } of chainsOf(map.roads.filter((r) => r.kind === "rail" && r.bridge && r.p.length > 1)))
    if (length * unit <= YARD.bridge) for (const { road } of pieces) short.add(road);
  const near = indexBoxes([...short]),
    all = map.roads.filter((r) => !r.bridge && r.w >= 4 && !["rail", "path", "runway"].includes(r.kind)),
    streets = all.filter(({ box }) => near(box).length),
    beside = indexBoxes(streets),
    passing = new Map(); // the kinds of the streets that have a point of the map
  // Few of all streets come near such a track, and only the junctions of those count.
  const joining = all.filter(({ box }) => beside(box).length);
  for (const { p, kind } of joining)
    for (const k of new Set(p.map(keyOf))) passing.set(k, [...(passing.get(k) ?? []), kind]);
  const [margin] = YARD.margins,
    closest = YARD.margins.at(-1);
  // All tracks over a street that follow each other without a junction in between.
  const groups = streets.flatMap((road, order) => {
    const at = [0],
      hits = [];
    road.p.slice(1).forEach((q, i) => {
      const from = road.p[i],
        l = Math.hypot(q[0] - from[0], q[1] - from[1]) * unit;
      for (const track of near(road.box))
        track.p.slice(1).forEach((b, k) => {
          const t = crossing(from, q, track.p[k], b);
          if (t !== null) hits.push({ s: at[i] + t * l, track });
        });
      at.push(at[i] + l);
    });
    if (!hits.length) return [];
    hits.sort((a, b) => a.s - b.s);
    // Streets may also end on it between two of its points.
    const ending = joining.flatMap(({ p, kind }) => (p === road.p ? [] : [p[0], p.at(-1)]).flatMap((q) => {
      const { d, i, k } = sideways(road.p, q, [0, 0]);
      return d * unit < JOINT ? [{ s: at[i - 1] + (at[i] - at[i - 1]) * k, kinds: [road.kind, kind] }] : [];
    }));
    const found = [],
      // A track that has a point right on the street crosses it once.
      once = hits.filter(({ s, track }, i) => !hits.slice(0, i).some((o) => o.track === track && s - o.s < 1)),
      meeting = [...at.map((s, i) => ({ s, kinds: passing.get(keyOf(road.p[i])) })).filter(({ kinds }) => kinds.length > 1), ...ending],
      junctions = meeting.map(({ s }) => s),
      // The ways of the yard itself lie on the ground between its tracks. They end above.
      real = meeting.filter(({ kinds }) => kinds.filter((kind) => kind !== "service").length > 1).map(({ s }) => s);
    once.forEach(({ s, track }) => {
      const last = found.at(-1),
        apart = !last || s - last.to > YARD.gap || real.some((o) => o > last.to && o < s);
      if (apart) found.push({ road, order, at, junctions, from: s, to: s, tracks: [track], tried: [0, 0] });
      else {
        last.to = s;
        last.tracks.push(track);
      }
    });
    return found.filter(({ from, to }) => from > 2 * closest && to < at.at(-1) - 2 * closest);
  });
  map.tunnels ??= [];
  const part = ({ road: { p }, at }, a, b) => {
    const place = (s) => {
      const k = Math.max(1, at.findIndex((d) => d >= s)),
        t = (s - at[k - 1]) / (at[k] - at[k - 1] || 1);
      return [0, 1].map((m) => p[k - 1][m] + (p[k][m] - p[k - 1][m]) * t);
    };
    return [place(a), ...p.filter((_, k) => at[k] > a + 0.01 && at[k] < b - 0.01), place(b)];
  };
  const lands = map.areas.filter((area) => map.railways?.has(area));
  const isYard = ({ road, at, from, to, tracks }) => {
    if (tracks.length >= YARD.tracks && to - from + 2 * margin >= YARD.width) return true;
    const [q] = part({ road, at }, (from + to) / 2, to);
    return lands.some(({ rings }) => odd(rings[0], ...q));
  };
  // How far each end of a cut may lie from the tracks: the choices, in the order they are tried.
  // Always before the next junction, or the streets that meet there would end above the tunnel.
  for (const o of groups)
    o.ends = [o.junctions.filter((s) => s < o.from).map((s) => o.from - s), o.junctions.filter((s) => s > o.to).map((s) => s - o.to)]
      .map((far) => YARD.margins.filter((m) => m + 1 < Math.min(...far)));
  const endsOf = (o) => [o.from - o.ends[0][o.tried[0]], o.to + o.ends[1][o.tried[1]]];
  const possible = (o) => o.tried.every((k, end) => k < o.ends[end].length) && endsOf(o)[0] > closest && endsOf(o)[1] < o.at.at(-1) - closest;
  let cuts = [],
    more = groups.filter(isYard);
  /** The map with these cuts: which streets are left of each road, and the tunnels. */
  const cut = () => {
    const left = new Map(),
      tunnels = [];
    cuts.forEach((o, i) => {
      const [from, to] = endsOf(o),
        before = cuts[i - 1]?.road === o.road ? cuts[i - 1].end : 0;
      o.end = to;
      if (!left.has(o.road)) left.set(o.road, []);
      left.get(o.road).push(part(o, before, from));
      if (cuts[i + 1]?.road !== o.road) left.get(o.road).push(part(o, to, o.at.at(-1)));
      // The metres of the street before each mouth where no other one joins it.
      const free = [from - Math.max(...o.junctions.filter((s) => s < from)), Math.min(...o.junctions.filter((s) => s > to)) - to];
      tunnels.push({ p: part(o, from, to), w: o.road.w, kind: o.road.kind, open: [true, true], free });
    });
    return { left, tunnels };
  };
  // Where a mouth finds no room, it may come nearer to the tracks. All other streets below a
  // track that lies on the ground now have to dive as well.
  while (more.length) {
    more.forEach((o) => (o.seen = true));
    cuts = [...cuts, ...more].filter(possible).sort((a, b) => a.order - b.order || a.from - b.from);
    for (;;) {
      const { left, tunnels } = cut(),
        roads = map.roads.flatMap((r) => left.get(r)?.map((p) => bound({ ...r, p }, p)) ?? [r]),
        found = cuts.length ? mouths({ ...map, roads, tunnels }) : [];
      const failed = cuts.filter((o, i) => [0, 1].filter((k) => !found[i][k] && ++o.tried[k]).length);
      if (!failed.length) break;
      cuts = cuts.filter(possible);
    }
    const lowered = new Set(cuts.flatMap(({ tracks }) => tracks));
    more = groups.filter((o) => !o.seen && o.tracks.some((track) => lowered.has(track)));
  }
  const { left, tunnels } = cut();
  map.tunnels.push(...tunnels);
  for (const { tracks } of cuts) for (const track of tracks) track.bridge = false;
  for (const o of groups) if (o.seen && !cuts.includes(o)) for (const track of o.tracks) Object.assign(track, { bridge: true, flat: true });
  for (const [road, [first, ...others]] of left) {
    map.roads.push(...others.map((p) => bound({ ...road, p }, p)));
    road.p = first;
    bound(road, first);
  }
  return map.tunnels;
}

const lengthOf = (p) => p.slice(1).reduce((sum, q, i) => sum + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
/** The same line with a point at least every `step`. */
function finer(p, unit, step = STEP) {
  return p.flatMap((q, i) => {
    if (!i) return [q];
    const from = p[i - 1],
      n = Math.max(1, Math.ceil((Math.hypot(q[0] - from[0], q[1] - from[1]) * unit) / step));
    return Array.from({ length: n }, (_, k) =>
      k === n - 1 ? q : [0, 1].map((m) => from[m] + ((q[m] - from[m]) * (k + 1)) / n));
  });
}

/**
 * The tracks on the ground by their ends. `take(p, keep)` goes on along the one that continues
 * the line `p` for as long as `keep(q)` holds, and returns the line with what it took off it.
 */
function groundTracks(roads, unit, bound) {
  const ends = new Map();
  const at = (q) => ends.get(keyOf(q)) ?? [];
  const put = (road) => {
    for (const q of [road.p[0], road.p.at(-1)]) ends.set(keyOf(q), [...at(q), road]);
  };
  for (const road of roads) if (road.kind === "rail" && !road.bridge && road.p.length > 1) put(road);
  const gone = new Set();
  function take(p, keep) {
    for (let line = p; ; ) {
      const q = line.at(-1),
        [dx, dz] = [q[0] - line.at(-2)[0], q[1] - line.at(-2)[1]];
      let best = null;
      for (const road of at(q)) {
        if (gone.has(road)) continue;
        const back = keyOf(road.p[0]) !== keyOf(q),
          on = back ? [...road.p].reverse() : road.p,
          [u, v] = [on[1][0] - on[0][0], on[1][1] - on[0][1]],
          along = (u * dx + v * dz) / (Math.hypot(u, v) * Math.hypot(dx, dz) || 1);
        if (along > (best?.along ?? 0.7)) best = { road, along, on: finer(on, unit, FINE) };
      }
      if (!best) return line;
      const { road, on } = best,
        end = on.findIndex((o, i) => i && !keep(o)),
        kept = end < 0 ? on.length : end;
      if (kept < 2) return line;
      line = [...line, ...on.slice(1, kept)];
      if (end < 0) {
        gone.add(road);
        continue;
      }
      ends.set(keyOf(q), at(q).filter((o) => o !== road));
      road.p = on.slice(kept - 1);
      bound(road, road.p);
      return line;
    }
  }
  return { take, gone };
}

/** Whether a place lies beside one of `tracks`, or just beyond the end of one. */
const isBeside = (q, tracks, unit) => tracks.some((line) => {
  const { d, past } = sideways(line, q, [0, 0]);
  return past * unit <= STEP && Math.sqrt(d * d - past * past) * unit <= BESIDE;
});

/** The longest part of a line that lies beside some of `tracks` and between the ends of `spine`, or a hair beyond. */
function runBeside(p, spine, tracks, unit) {
  const beside = p.map((q) => sideways(spine, q, [0, 0]).past * unit < SAME && isBeside(q, tracks, unit));
  let best = null;
  for (let from = 0; from < p.length; from++) {
    if (!beside[from]) continue;
    let to = from;
    while (beside[to + 1]) to++;
    const length = lengthOf(p.slice(from, to + 1)) * unit;
    if (!best || length > best.length) best = { from, to, length };
    from = to;
  }
  return best && best.length >= Math.min(TOGETHER, MOST * lengthOf(p) * unit) ? best : null;
}

/**
 * Lines that run side by side, as { spine, tracks, joins }: the longest one of each bundle, all
 * that lie on its deck for as long as they keep to it, and the ends of what leaves it for a deck
 * of its own. What reaches further than the spine stays on the ground, in `rest`.
 */
function bundles(lines, ground, unit) {
  const pool = [...lines],
    found = [],
    rest = [];
  while (pool.length) {
    pool.sort((a, b) => lengthOf(b) - lengthOf(a));
    const spine = pool.shift(),
      tracks = [spine],
      joins = [];
    const inReach = (q) => sideways(spine, q, [0, 0]).past <= NIL;
    /** What is left of a line beyond the part on this deck, from there on. */
    const leave = (p) => {
      const out = p.findIndex((q) => !inReach(q)),
        long = lengthOf(p) * unit > DESCENT;
      // Past the end of the deck, which is on the ground. It may still lead over something else.
      if (out >= 0 && lengthOf(p.slice(0, out + 1)) * unit < DESCENT) return (long ? pool : rest).push(p);
      const last = p.at(-1),
        more = DESCENT / unit - lengthOf(p);
      joins.push(p[0]);
      pool.push(more <= 0 ? p : ground.take(p, (q) => Math.hypot(q[0] - last[0], q[1] - last[1]) < more));
    };
    for (let grown = true; grown; ) {
      grown = false;
      for (const line of [...pool]) {
        const run = runBeside(line, spine, tracks, unit);
        if (!run) continue;
        pool.splice(pool.indexOf(line), 1);
        grown = true;
        let part = line.slice(run.from, run.to + 1);
        // On from its first point, and then from its last one.
        for (const over of [line.slice(0, run.from + 1).reverse(), line.slice(run.to)]) {
          part = [...part].reverse();
          if (over.length > 1 && lengthOf(over) * unit > SCRAP) leave(over);
          else {
            // It would come down in the middle of the deck. Its track goes on beside the others.
            const on = ground.take(part, (q) => inReach(q) && isBeside(q, tracks, unit));
            const tail = on.at(-1);
            if (on.length > part.length && !nearEnd(spine, tail, unit)) {
              const next = ground.take(on.slice(-2), (q) => Math.hypot(q[0] - tail[0], q[1] - tail[1]) * unit < DESCENT);
              if (next.length > 2) leave(next.slice(1));
            }
            part = on;
          }
        }
        tracks.push(part);
      }
    }
    found.push({ spine, tracks, joins });
  }
  return { found, rest };
}
const nearEnd = (p, q, unit) =>
  [p[0], p.at(-1)].some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) * unit < 2 * STEP);

/** The decks of a bundle: one after the other, each as wide as the tracks on it need. */
function decksOf({ spine, tracks, joins }, unit, bound) {
  // A point of the spine where any track begins or ends, so that it is drawn just as far.
  const stops = tracks.slice(1).flatMap((line) => [line[0], line.at(-1)]).map((q) => {
    const { i, k } = sideways(spine, q, [0, 0]);
    return { s: i + k, q: [0, 1].map((m) => spine[i - 1][m] + (spine[i][m] - spine[i - 1][m]) * k) };
  });
  const base = [...spine.map((q, i) => ({ s: i + 1, q })), ...stops].sort((a, b) => a.s - b.s)
    .filter(({ q }, i, all) => !i || Math.hypot(q[0] - all[i - 1].q[0], q[1] - all[i - 1].q[1]) * unit > 0.5);
  const p = finer(base.map(({ q }) => q), unit),
    across = deckNormals({ p }),
    offsets = trackOffsets({ p, tracks }, across),
    n = p.length - 1;
  const span = p.map((_, i) => {
    // At its end a deck does not swerve for the last metres that one track is shorter.
    const last = [p.slice(0, i + 1), p.slice(i)].some((o) => lengthOf(o) * unit < FINE),
      there = offsets.filter((list, k) => !k || list[i].on || (last && list[i].near)).map((list) => list[i].off);
    return [Math.min(...there), Math.max(...there)];
  });
  const middle = p.map(([x, z], i) => [0, 1].map((m) => [x, z][m] + (across[i][m] * (span[i][0] + span[i][1])) / 2));
  // A new deck where the tracks change, but none that is shorter than it takes to see it.
  const cuts = [0];
  const far = (i, j) => lengthOf(p.slice(Math.min(i, j), Math.max(i, j) + 1)) * unit >= TOGETHER;
  const changes = offsets.slice(1).flatMap((list) => {
    const first = list.findIndex(({ on }) => on),
      last = list.findLastIndex(({ on }) => on);
    return first < 0 ? [] : [first - 1, last + 1];
  });
  for (const i of [...new Set(changes)].sort((a, b) => a - b))
    if (i > 0 && i < n && far(cuts.at(-1), i) && far(i, n)) cuts.push(i);
  const decks = cuts.map((from, k) => {
    const to = cuts[k + 1] ?? n,
      line = middle.slice(from, to + 1),
      spread = Math.max(...span.slice(from, to + 1).map(([low, high]) => high - low)) * unit,
      here = tracks.filter((_, t) => !t || offsets[t].slice(from, to + 1).some(({ on }) => on));
    return bound({ kind: "rail", bridge: true, w: Math.max(LEAST, spread + VERGE), p: line, tracks: here }, line);
  });
  // What branches off begins as high as the nearest point of these decks.
  for (const q of joins) {
    let best = { d: STEP / unit };
    for (const deck of decks)
      for (const at of deck.p) {
        const d = Math.hypot(at[0] - q[0], at[1] - q[1]);
        if (d < best.d) best = { d, deck, at: keyOf(at) };
      }
    if (!best.deck) continue;
    const branches = (best.deck.branches ??= new Map());
    branches.set(best.at, [...(branches.get(best.at) ?? []), q]);
  }
  return decks;
}

/**
 * Put the tracks of all railway bridges of `map.roads` on decks, in place. Low bridges get
 * approaches first, so that trains need not jump. Tracks share a deck for as long as they run
 * side by side. One that leaves it goes on along a deck of its own. Returns the decks.
 */
export function planRailDecks(map, unit, bound = (road) => road) {
  const bridges = () => map.roads.filter((r) => r.kind === "rail" && r.bridge && !r.flat && r.p.length > 1);
  addApproaches(map, bridges());
  const chains = chainsOf(bridges()).filter(({ length }) => length >= SHORTEST),
    ground = groundTracks(map.roads, unit, bound);
  const lines = chains.map(({ pieces }) => finer(
    pieces.flatMap(({ road, back }, i) => (back ? [...road.p].reverse() : road.p).slice(i ? 1 : 0)), unit, FINE));
  const { found, rest } = bundles(lines, ground, unit),
    decks = found.flatMap((bundle) => decksOf(bundle, unit, bound));
  const gone = new Set([...ground.gone, ...chains.flatMap(({ pieces }) => pieces.map(({ road }) => road))]);
  const like = chains[0]?.pieces[0].road;
  map.roads.splice(0, map.roads.length, ...map.roads.filter((r) => !gone.has(r)),
    ...rest.map((p) => bound({ kind: "rail", w: like.w, bridge: false, p }, p)), ...decks);
  return decks;
}

const SLAB = 2.5, // widths of the concrete that carries both rails, and of a rail as drawn
  RAIL = 0.3,
  BALLAST = 4.6,
  SLEEPER = 2.6,
  LIFT = [0.0012, 0.0021, 0.003]; // units from the deck up to the concrete, the sleepers and the rails
export const deckTones = { bed: "#92908c", slab: "#aba9a3", rail: "#575c5a", ballast: trackTones.ballast, sleeper: "#716a60" };
/**
 * The tracks on a deck as flat quads of map units, each { points, tone } and in the order in
 * which addBridges() in region.js draws the deck itself. On a low bridge, which has a `seat`, the
 * sleepers go on as they lie before it. A viaduct has slabs of concrete.
 */
export function trackStrips(road, levels) {
  const { p } = road,
    across = deckNormals(road);
  return trackOffsets(road, across).flatMap((offsets) => {
    const strip = (from, to, lift, tone) =>
      p.slice(1).flatMap((_, n) => {
        if (!offsets[n].on || !offsets[n + 1].on) return [];
        const at = (i, metres) => {
          const off = offsets[i].off + metres / METRES;
          return [p[i][0] + across[i][0] * off, levels[i] + lift, p[i][1] + across[i][1] * off];
        };
        return { points: [at(n, to), at(n + 1, to), at(n + 1, from), at(n, from)], tone };
      });
    /** Sleepers across the track, all at the same distance along the middle of the deck. */
    const sleepers = () => {
      const quads = [],
        step = (SLEEPERS.long + SLEEPERS.gap) / METRES;
      let next = step / 2;
      for (let n = 1, from = 0; n < p.length; n++) {
        const l = Math.hypot(p[n][0] - p[n - 1][0], p[n][1] - p[n - 1][1]);
        for (; next < from + l; next += step) {
          if (!offsets[n - 1].on || !offsets[n].on) continue;
          const spot = (s, side) => {
            const t = Math.max(0, Math.min(1, (s - from) / l)),
              mix = (a, b) => a + (b - a) * t,
              off = mix(offsets[n - 1].off, offsets[n].off) + (side * SLEEPER) / 2 / METRES;
            return [mix(p[n - 1][0], p[n][0]) + mix(across[n - 1][0], across[n][0]) * off, mix(levels[n - 1], levels[n]) + LIFT[1], mix(p[n - 1][1], p[n][1]) + mix(across[n - 1][1], across[n][1]) * off];
          };
          const [a, b] = [next - SLEEPERS.long / 2 / METRES, next + SLEEPERS.long / 2 / METRES];
          quads.push({ points: [spot(a, 1), spot(b, 1), spot(b, -1), spot(a, -1)], tone: "sleeper" });
        }
        from += l;
      }
      return quads;
    };
    return [
      ...(road.seat ? [...strip(-BALLAST / 2, BALLAST / 2, LIFT[0], "ballast"), ...sleepers()] : strip(-SLAB / 2, SLAB / 2, LIFT[0], "slab")),
      ...[-1, 1].flatMap((side) => {
        const middle = (side * GAUGE) / 2;
        return strip(middle - RAIL / 2, middle + RAIL / 2, LIFT[2], "rail");
      }),
    ];
  });
}
