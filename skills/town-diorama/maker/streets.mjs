// The blocks between the streets of an invented town, and the lanes that divide the large ones.
import { along, areaOf, between, boxAround, cut, gap, lengthOf, meet, toLine } from "./geometry.mjs";

export const SAME = 0.05; // metres between two points that are one
const STUB = 40; // metres of a lane that ends at a railway or the water
/** Metres from which the end of a street belongs to what it nearly reaches. One that stops further away is a fault. */
export const JOIN = 5;

/** Moves the ends of `lines` that nearly reach another one onto it. */
export function join(lines, reach = 7) {
  for (const line of lines)
    for (const last of [false, true]) {
      const end = last ? line.p.at(-1) : line.p[0];
      let best = { d: reach };
      for (const other of lines) {
        if (other === line) continue;
        const near = toLine(other.p, end);
        if (near.d < best.d) best = { ...near, other };
      }
      if (best.other) line.p[last ? line.p.length - 1 : 0] = best.at;
    }
  return lines;
}

/** Adds the points to `lines` where they meet each other, so that all share them. */
export function knot(lines) {
  const extra = lines.map((line) => line.p.map(() => []));
  for (let m = 0; m < lines.length; m++)
    for (let n = m + 1; n < lines.length; n++)
      for (let i = 1; i < lines[m].p.length; i++)
        for (let j = 1; j < lines[n].p.length; j++) {
          const [a, b, c, d] = [lines[m].p[i - 1], lines[m].p[i], lines[n].p[j - 1], lines[n].p[j]];
          if (Math.min(a[0], b[0]) > Math.max(c[0], d[0]) + 1 || Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - 1 ||
            Math.min(a[1], b[1]) > Math.max(c[1], d[1]) + 1 || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - 1) continue;
          // An end that lies on the other line may miss it by a hair.
          const touch = [[a, 0], [b, 1]].map(([q, t]) => [toLine([c, d], q), t]).find(([o]) => o.d < SAME);
          const back = [[c, 0], [d, 1]].map(([q, t]) => [toLine([a, b], q), t]).find(([o]) => o.d < SAME);
          const at = touch ? [touch[1], touch[0].t] : back ? [back[0].t, back[1]] : meet(a, b, c, d);
          if (!at) continue;
          const q = touch ? (touch[1] ? b : a) : back ? (back[1] ? d : c) : [a[0] + (b[0] - a[0]) * at[0], a[1] + (b[1] - a[1]) * at[0]];
          extra[m][i].push([at[0], q]);
          extra[n][j].push([at[1], q]);
        }
  lines.forEach((line, m) => {
    const p = [line.p[0]];
    line.p.forEach((q, i) => {
      if (!i) return;
      for (const [, at] of extra[m][i].sort((a, b) => a[0] - b[0])) if (gap(p.at(-1), at) > SAME && gap(at, q) > SAME) p.push(at);
      p.push(q);
    });
    line.p = p;
  });
  return lines;
}

/**
 * Ties streets that meet no others to those around them, by a line where the two are closest. The ground
 * around them is one outline then, which goes there and back along that line. Without it the same ground
 * would lie in the block around them as well as in their own.
 */
function tie(nodes) {
  const link = (a, b) => (nodes[a].to.add(b), nodes[b].to.add(a)),
    open = new Set(nodes.keys().filter((n) => nodes[n].to.size));
  if (!open.size) return;
  /** Moves all that hangs together with a node out of `open`. */
  const take = (from) => {
    const found = [from];
    open.delete(from);
    for (const n of found) for (const m of nodes[n].to) if (open.delete(m)) found.push(m);
    return found;
  };
  const sidesOf = (list) => list.flatMap((a) => [...nodes[a].to].filter((b) => a < b).map((b) => [a, b]));
  // The edge of the town is around all others.
  const inner = take([...open].reduce((far, n) => (Math.hypot(...nodes[n].at) > Math.hypot(...nodes[far].at) ? n : far)));
  while (open.size) {
    let least = { d: Infinity };
    const look = (list, sides, flip) => {
      for (const [a, b] of sides) for (const n of list) {
        const foot = toLine([nodes[a].at, nodes[b].at], nodes[n].at);
        if (foot.d < least.d) least = { ...foot, n, a, b, flip };
      }
    };
    const others = [...open];
    look(others, sidesOf(inner), false);
    look(inner, sidesOf(others), true);
    const { n, a, b, at, flip } = least;
    let end = [a, b].find((m) => gap(nodes[m].at, at) < 2 * SAME);
    if (end === undefined) {
      end = nodes.push({ at, to: new Set() }) - 1;
      nodes[a].to.delete(b);
      nodes[b].to.delete(a);
      link(a, end);
      link(end, b);
      if (flip) open.add(end);
      else inner.push(end);
    }
    link(n, end);
    inner.push(...take(flip ? end : n));
  }
}
/** The rings of ground that the `lines` of knot() enclose, without the one around all of them. */
export function blocksOf(lines) {
  const nodes = [],
    idOf = (q) => {
      let n = nodes.findIndex(({ at }) => gap(at, q) < 2 * SAME);
      if (n < 0) n = nodes.push({ at: q, to: new Set() }) - 1;
      return n;
    };
  for (const { p } of lines) {
    const ids = p.map(idOf);
    for (let i = 1; i < ids.length; i++)
      if (ids[i] !== ids[i - 1]) {
        nodes[ids[i]].to.add(ids[i - 1]);
        nodes[ids[i - 1]].to.add(ids[i]);
      }
  }
  // A line that ends in the open divides nothing.
  for (let gone = true; gone; ) {
    gone = false;
    for (const [n, { to }] of nodes.entries())
      if (to.size === 1) {
        for (const m of to) nodes[m].to.delete(n);
        to.clear();
        gone = true;
      }
  }
  tie(nodes);
  const angle = (a, b) => Math.atan2(nodes[b].at[1] - nodes[a].at[1], nodes[b].at[0] - nodes[a].at[0]);
  for (const [n, node] of nodes.entries()) node.round = [...node.to].sort((a, b) => angle(n, a) - angle(n, b));
  const done = new Set(),
    rings = [];
  for (const [n, { round }] of nodes.entries())
    for (const first of round) {
      if (done.has(`${n} ${first}`)) continue;
      const ring = [];
      let [a, b] = [n, first];
      while (!done.has(`${a} ${b}`)) {
        done.add(`${a} ${b}`);
        ring.push(nodes[a].at);
        const next = nodes[b].round,
          i = next.indexOf(a);
        [a, b] = [b, next[(i + next.length - 1) % next.length]];
      }
      if (areaOf(ring) > 1) rings.push(ring);
    }
  return rings;
}

/** The first `s` metres of a line. */
function upTo(line, s) {
  const out = [line[0]];
  let at = 0;
  for (let i = 1; i < line.length; i++) {
    at += gap(line[i - 1], line[i]);
    if (at >= s - 0.01) break;
    out.push(line[i]);
  }
  return [...out, along(line, s)];
}

/**
 * Divides a block by lanes until each part is about `size` m². The widest parts are divided by
 * streets of the class `wide`, the others by `narrow` ones. A lane ends `stop` metres before a line of
 * `walls` as { p, stop, bank }, such as a shore or a railway, or also where another lane ends on the `bank`, and now and then before the next street. None runs through
 * the outlines `keeps`, and none is `unfit(line)`. Both parts stay `least` metres deep, for a row of houses.
 * A lane that would end at a wall after less than STUB metres is left out, and so is a blind end at the `edge`.
 * `dear(q)` tells how bad it is for a lane to come out at q, against 14 for a block that is halved evenly. A block without room for a lane stays whole.
 * New lanes are added to `lanes` as { kind, p }. Returns the parts.
 */
export function divide(ring, { size, wide = Infinity, kinds = ["minor", "service"], bend = 2.5, blind = 0, least = 0 }, { rand, lanes, walls = [], keeps = [], unfit = () => false, dear = () => 0, edge = null }) {
  const area = Math.abs(areaOf(ring));
  if (area < size * (1.25 + 0.5 * rand())) return [ring];
  const { at, u, long, short } = boxAround(ring);
  if (long < 34) return [ring];
  const across = [-u[1], u[0]];
  let best = null;
  const attempt = (share, lean) => {
    const s = (share - 0.5) * long,
      way = [across[0] + u[0] * lean, across[1] + u[1] * lean],
      l = Math.hypot(...way),
      made = cut(ring, [at[0] + u[0] * s, at[1] + u[1] * s], way.map((n) => n / l), (rand() - 0.5) * 2 * bend);
    if (!made) return;
    const [a, b] = made.rings.map((p) => Math.abs(areaOf(p)));
    if (Math.min(a, b) < 0.25 * area || keeps.some((keep) => between(made.chord, keep) < 3.2) || unfit(made.chord) || made.rings.some((p) => boxAround(p).short < least)) return;
    // Not right beside a corner of the block, as two mouths so close make no junction.
    const corner = Math.min(...[made.chord[0], made.chord.at(-1)].map((q) => Math.min(...ring.map((o) => gap(o, q)))));
    const worth = Math.min(corner, 16) + 14 * Math.min(a, b) / area + 3 * rand() - dear(made.chord[0]) - dear(made.chord.at(-1)) - Math.max(0, lengthOf(made.chord) - 1.2 * short) * 0.2;
    if (!best || worth > best.worth) best = { ...made, worth };
  };
  for (const share of [0.5, 0.42, 0.58, 0.35, 0.65]) for (const lean of [0, 0.07, -0.07]) attempt(share, lean);
  // Beside a place that is kept free, or on a slope, only an odd lane may be left.
  if (!best) for (const share of [0.5, 0.4, 0.6, 0.3, 0.7]) for (const lean of [0.2, -0.2, 0.4, -0.4]) attempt(share, lean);
  if (!best) return [ring];
  const kind = kinds[area > wide ? 0 : 1];
  let p = [...best.chord];
  const LEAST = 12; // metres of a lane
  /** The lane without its last metres. */
  const stop = (line, metres) => {
    const l = lengthOf(line);
    return l < metres + LEAST ? null : upTo(line, l - metres);
  };
  /** The lane up to where it is `far` metres from a wall. It may come there at a slant. */
  const stopBefore = (line, { p: wall, stop: far }) => {
    let s = lengthOf(line);
    while (s >= LEAST && toLine(wall, along(line, s)).d < far) s -= 0.5;
    return s < LEAST ? null : upTo(line, s);
  };
  for (let k = 0; k < 2 && p; k++) {
    // It may also end on another lane, there where that one has stopped before the water.
    for (const wall of walls) if (p && toLine(wall.p, p.at(-1)).d < (wall.bank ?? 1)) {
      p = stopBefore(p, wall);
      if (p && lengthOf(p) < STUB) p = null; // the houses there stand at the street already
    }
    p?.reverse();
  }
  if (p && kind === kinds[1] && rand() < blind) {
    const turned = rand() < 0.5 ? p : [...p].reverse(),
      atEdge = (q) => edge && toLine(edge, q).d < 1,
      short = stop(atEdge(turned.at(-1)) ? [...turned].reverse() : turned, 9 + 5 * rand());
    // One that crosses a drain goes on to the next street, rather than end on its other bank.
    if (!short || !walls.some((wall) => wall.bank && toLine(wall.p, short.at(-1)).d < wall.bank)) p = short;
  }
  if (p) lanes.push({ kind, p });
  return best.rings.flatMap((part) => divide(part, { size, wide, kinds, bend, blind, least }, { rand, lanes, walls, keeps, unfit, dear, edge }));
}
