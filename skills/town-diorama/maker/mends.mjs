// Puts right by a few metres what first plans get wrong again and again, whatever their theme: a street that ends within
// the bank of a stream, a building that reaches out of the ground of its site, a quay a little off its shore, a row of
// trees that goes on over a pitch or into the sea, and a playground on a lane. What is wrong by more than that may be meant otherwise, so it stays, and faultsOf() tells of it.
import { ROAD_METRES } from "../engine/road-metres.js";
import { along, between, crossesOf, curve, gap, inside, lengthOf, rectangle, toLine } from "./geometry.mjs";
import { JOIN } from "./streets.mjs";
import { PLAY as SPOT, thingsOf, WIDE } from "./taken.mjs";
import { streamOf } from "./water.mjs";

const SHORT = 20, // metres that a street keeps at least
  END = 30, // of the end of a street that are left out where a lighthouse stands on it
  CLEAR = 1.5, // from that to the street
  BRIDGE = 45, // and that one is led on at most
  OUT = 7, // metres that a building may reach out of its site
  ROOM = 0.5, // metres of the site beyond it
  TREES = { step: 1, least: 8, inland: 6, wall: 2.5, lost: 0.5 }, // metres from one look at a row of trees to the next, of the shortest one, and that one is moved away from the water, and that it keeps from a building then; the share that one may lose
  PLAY = { wide: 12, clear: 1, far: 20 }, // metres of a playground, to a street, and that it moves at most
  ASHORE = { off: 9, like: [0.7, 1.4] }; // metres from a quay to its shore, and how much shorter or longer the shore may be
const drawn = ({ straight, p }) => (straight ? p : curve(p));
/** What nothing may be moved onto, by its name in thingsOf(), as { kind, p, room } or { kind, ring }. Rows of trees give way themselves. */
const SOLID = new Set(["sea", "stream", "pond", "railway", "underpass", "flyover", "hole", "range", "exit", "site", "pitch", "parking", "playground", "fuel", "tall", "pylon", "ropeway", "apron"]);
const solidOf = (plan) => thingsOf(plan, plan.streets.map((street) => ({ ...street, p: drawn(street), w: street.w ?? ROAD_METRES[street.kind] })))
  .filter(({ kind }) => SOLID.has(kind)).map(({ kind, at, ring, p, w = 0, reach = w / 2 }) => (ring ? { kind, at, ring } : { kind, p, room: reach }));
const closed = (ring) => [...ring, ring[0]];

/** The plan with streets that end before the bank of a stream or beyond the other one, and not within them. Those that go on there, or meet another street, stay. */
export function offBanks(plan) {
  if (!plan.streams.length) return plan;
  // What is told to have no bed runs in a pipe.
  const streams = plan.streams.map(streamOf).filter(({ deep }) => deep),
    solid = solidOf(plan).filter(({ kind }) => kind !== "stream"),
    lines = plan.streets.map(drawn),
    wet = (q, less = 0) => streams.some(({ p, reach }) => toLine(p, q).d < reach - less);
  const told = [...lines],
    streets = plan.streets.map((street, n) => {
    if (street.kind === "path") return street;
    let p = lines[n];
    if (gap(p[0], p.at(-1)) < JOIN) return street; // a ring has no ends
    const met = (piece) => lines.some((line, k) => k !== n && (line.some((o) => toLine(piece, o).d < JOIN) || crossesOf(piece, line).length > 0));
    for (let end = 0; end < 2; end++) {
      p = [...p].reverse(); // the last one first, and both are turned back
      const q = p[0];
      if (!wet(q, 1) || q.some((v) => Math.abs(v) > plan.size / 2 - JOIN) || lines.some((line, k) => k !== n && toLine(line, q).d < JOIN)) continue;
      const long = lengthOf(p),
        before = along(p, Math.min(8, long)),
        l = gap(before, q),
        tail = (s) => [...Array.from({ length: Math.ceil(s) }, (_, i) => along(p, i)), along(p, s)];
      // One that has come over the middle of the water is a bridge, and goes on to the other bank.
      if (l > 1 && streams.some(({ p: water, reach }) => toLine(water, q).d < reach && crossesOf(water, tail(Math.min(long, 2 * reach))).length)) {
        const on = (s) => q.map((v, k) => v + ((v - before[k]) / l) * s);
        let s = 0;
        while (s < BRIDGE && wet(on(s))) s += 0.5;
        if (s < BRIDGE && on(s).every((v) => Math.abs(v) < plan.size / 2) && solid.every(({ ring, p: line, room }) => between([q, on(s)], ring ?? line) > (ring ? 1 : room) + ROAD_METRES[street.kind] / 2)) {
          p = [on(s), ...p];
          lines[n] = end ? p : [...p].reverse();
        }
        continue;
      }
      let s = 0;
      while (s < long && wet(along(p, s))) s += 0.5;
      if (long - s < SHORT || met(tail(s))) continue;
      p = [along(p, s), ...p.filter((_, i) => lengthOf(p.slice(0, i + 1)) > s + 0.5)];
      lines[n] = end ? p : [...p].reverse();
    }
    return p.length === told[n].length && p.every((q, i) => q === told[n][i]) ? street : { ...street, p, straight: true };
  });
  return streets.every((street, i) => street === plan.streets[i]) ? plan : { ...plan, streets };
}

/** The plan with streets that end before a lighthouse or another thing of `tall`, if it stood on the last metres of them. */
export function offTall(plan) {
  if (!plan.tall.length) return plan;
  const lines = plan.streets.map(drawn),
    things = plan.tall.map(([kind, x, z, wide]) => {
      const across = wide || WIDE[kind];
      return { q: [x, z], ring: rectangle(x, z, across, across), reach: across / Math.SQRT2 + CLEAR };
    }),
    streets = plan.streets.map((street, n) => {
      let p = lines[n];
      if (gap(p[0], p.at(-1)) < JOIN) return street;
      const half = (street.w ?? ROAD_METRES[street.kind]) / 2,
        met = (piece) => lines.some((line, k) => k !== n && (line.some((o) => toLine(piece, o).d < JOIN) || crossesOf(piece, line).length > 0));
      let cut = false;
      for (let end = 0; end < 2; end++) {
        p = [...p].reverse(); // the last one first, and both are turned back
        const long = lengthOf(p),
          last = Array.from({ length: Math.floor(Math.min(END, long)) + 1 }, (_, i) => along(p, i)),
          // Beside a street it may stand as close as it likes.
          hit = things.filter(({ ring }) => between(last, ring) < half);
        let s = 0;
        for (let to = 0; to <= Math.min(END, long); to += 0.5) if (hit.some(({ q, reach }) => gap(along(p, to), q) < reach + half)) s = to + 0.5;
        if (!s || long - s < SHORT || p[0].some((v) => Math.abs(v) > plan.size / 2 - JOIN) || met([...Array.from({ length: Math.ceil(s) }, (_, i) => along(p, i)), along(p, s)])) continue;
        p = [along(p, s), ...p.filter((_, i) => lengthOf(p.slice(0, i + 1)) > s + 0.5)];
        cut = true;
      }
      return cut ? { ...street, p, straight: true } : street;
    });
  return streets.every((street, i) => street === plan.streets[i]) ? plan : { ...plan, streets };
}

/** The outline around points without a dent, anticlockwise on the map. */
function hull(points) {
  const list = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    half = (all) => all.reduce((out, q) => {
      while (out.length > 1 && (out.at(-1)[0] - out.at(-2)[0]) * (q[1] - out.at(-2)[1]) - (out.at(-1)[1] - out.at(-2)[1]) * (q[0] - out.at(-2)[0]) <= 0) out.pop();
      return [...out, q];
    }, []).slice(0, -1);
  return [...half(list), ...half([...list].reverse())];
}
/** The plan with sites that reach around all of their buildings, but on no street that they kept off before. */
export function sitesAround(plan) {
  const streets = plan.streets.map((street) => ({ p: drawn(street), half: (street.w ?? ROAD_METRES[street.kind]) / 2 }));
  const solid = solidOf(plan),
    /** Whether a site would take ground of something else that it had left to it. */
    takes = (wide, keep) => solid.some(({ kind, ring, p, room }) => (ring
      ? ring !== keep && [...(kind === "sea" ? plan.shore : closed(ring))].some((_, i, all) => i && Array.from({ length: Math.ceil(gap(all[i - 1], all[i])) + 1 }, (_, s) => along([all[i - 1], all[i]], s)).some((q) => inside(wide, q) && toLine(wide, q, true).d > 0.3 && !inside(keep, q) && toLine(keep, q, true).d > 0.3))
      : between(p, wide) < room && between(p, keep) >= room));
  let same = true;
  const sites = plan.sites.map((site) => {
    const { keep, buildings } = site,
      out = buildings.flatMap(({ p }) => p).filter((q) => !inside(keep, q));
    if (!out.length || out.some((q) => toLine(keep, q, true).d > OUT)) return site;
    const wide = hull([...keep, ...out.flatMap(([x, z]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * ROOM, z + b * ROOM]))]);
    if (takes(wide, keep) || streets.some(({ p, half }) => between(p, wide) < half && between(p, keep) >= half)) return site;
    same = false;
    return { ...site, keep: wide };
  });
  return same ? plan : { ...plan, sites };
}

/** The plan with quays along the edge of the sea, if they lie a little beside it. */
export function alongShore(plan) {
  if (!plan.sea.length) return plan;
  const ring = [...plan.sea, plan.sea[0]],
    round = lengthOf(ring),
    /** Metres along the edge of the sea to the place closest to q. */
    whereOf = (q) => {
      const { i, at } = toLine(ring, q);
      return lengthOf(ring.slice(0, i)) + gap(ring[i - 1], at);
    },
    /** The edge of the sea from one place on it to another, onwards. */
    piece = (from, to) => {
      const l = (to - from + round) % round,
        corners = ring.slice(1).map((q, i) => [q, (lengthOf(ring.slice(0, i + 2)) - from + round) % round]).filter(([, s]) => s > 0.5 && s < l - 0.5).sort((a, b) => a[1] - b[1]);
      return [along(ring, from), ...corners.map(([q]) => q), along(ring, to)];
    };
  let same = true;
  const quays = plan.quays.map((quay) => {
    const [wide, line, ...more] = quay,
      off = line.map((q) => toLine(ring, q).d);
    if (line.length < 2 || Math.max(...off) < 2.5 || Math.max(...off) > ASHORE.off) return quay;
    const [a, b] = [line[0], line.at(-1)].map(whereOf),
      way = [piece(a, b), piece(b, a).reverse()].sort((m, n) => lengthOf(m) - lengthOf(n))[0],
      like = lengthOf(way) / lengthOf(line);
    if (!(like > ASHORE.like[0] && like < ASHORE.like[1]) || line.some((q) => toLine(way, q).d > ASHORE.off + 1)) return quay;
    same = false;
    return [wide, way, ...more];
  });
  return same ? plan : { ...plan, quays };
}

/** The plan with rows of trees that stand ashore, and leave out the courts, car parks and playgrounds on their way. One that would lose half of its trees stays, for faultsOf() to tell of. */
export function rowsBeside(plan) {
  const rings = [...plan.pitches.map(([x, z, , wide, deep, turn]) => rectangle(x, z, wide, deep, turn)), ...plan.playgrounds.map((q) => rectangle(...q, PLAY.wide, PLAY.wide)), ...plan.ranges, ...plan.parking],
    drowned = (q) => plan.sea.length > 0 && inside(plan.sea, q),
    met = (q) => drowned(q) || rings.some((ring) => inside(ring, q) && toLine(ring, q, true).d > 0.3);
  // Trees may stand in the open ground of a site and on an apron, but not in a building.
  // The yard of an old house has a wall, and a building site a fence, so theirs stay closed.
  const solid = plan.sea.length ? [...solidOf(plan).filter(({ kind }) => !["sea", "site", "apron"].includes(kind)), ...plan.sites.filter(({ known }) => ["hanok", "construction"].includes(known?.[1])).map(({ keep }) => ({ ring: keep }))] : [],
    walls = plan.sea.length ? plan.sites.flatMap(({ buildings }) => buildings.map(({ p }) => p)) : [],
    streets = plan.streets.map((street) => ({ p: drawn(street), half: (street.w ?? ROAD_METRES[street.kind]) / 2 })),
    /** Whether a row would run along a street or through something for several metres. */
    blocked = (list) => list.some((q) => walls.some((ring) => inside(ring, q) || toLine(ring, q, true).d < TREES.wall)) || list.filter((q) => solid.some(({ ring, p, room }) => (ring ? inside(ring, q) : toLine(p, q).d < room)) || streets.some(({ p, half }) => toLine(p, q).d < half + 0.5)).length > list.length / 10;
  /** The row a few metres further inland, if it stands along the water. */
  const ashore = (row) => {
    const places = (by) => Array.from({ length: Math.ceil(lengthOf(row) / 3) + 1 }, (_, i) => along(row, i * 3).map((v, k) => v + by[k])),
      wet = (by) => places(by).filter((q) => inside(plan.sea, q) || toLine(plan.shore, q).d < 0.5).length / places(by).length;
    if (!plan.sea.length || wet([0, 0]) < TREES.lost) return row;
    for (let far = 1; far <= TREES.inland; far++) for (let i = 0; i < 16; i++) {
      const by = [far * Math.cos((i * Math.PI) / 8), far * Math.sin((i * Math.PI) / 8)];
      if (!wet(by) && !blocked(places(by))) return row.map((q) => q.map((v, k) => Math.round((v + by[k]) * 10) / 10));
    }
    return row;
  };
  const rows = plan.rows.flatMap((told) => {
    const row = ashore(told),
      long = lengthOf(row),
      n = Math.ceil(long / TREES.step),
      wrong = Array.from({ length: n + 1 }, (_, i) => met(along(row, (long * i) / n)));
    if (!wrong.includes(true)) return [row];
    const parts = [];
    for (let i = 0, from = null; i <= n + 1; i++) {
      if (i <= n && !wrong[i]) from ??= i;
      else if (from !== null) {
        // The corners between its ends stay.
        const [a, b] = [from, i - 1].map((k) => (long * k) / n),
          corners = row.filter((_, k) => k && lengthOf(row.slice(0, k + 1)) > a + 0.5 && lengthOf(row.slice(0, k + 1)) < b - 0.5);
        if (b - a >= TREES.least) parts.push([along(row, a), ...corners, along(row, b)]);
        from = null;
      }
    }
    return parts.reduce((sum, p) => sum + lengthOf(p), 0) < long * (1 - TREES.lost) ? [told] : parts;
  });
  return rows.length === plan.rows.length && rows.every((row, i) => row === plan.rows[i]) ? plan : { ...plan, rows };
}

/** The plan with playgrounds beside the streets that ran across them, on the closest ground of the same zone that is free. */
export function playgroundsBeside(plan) {
  const lines = plan.streets.map((street) => ({ p: drawn(street), half: (street.w ?? ROAD_METRES[street.kind]) / 2 })),
    ringAt = (q) => rectangle(...q, PLAY.wide, PLAY.wide),
    onStreet = (ring, room) => lines.some(({ p, half }) => between(p, ring) < half + room),
    solid = solidOf(plan);
  let same = true;
  const playgrounds = plan.playgrounds.map((q, n) => {
    if (!onStreet(rectangle(...q, SPOT.least, SPOT.least), 0)) return q; // as faultsOf() sees it
    const zone = plan.zoneAt(q),
      others = [...solid.filter(({ kind }) => kind !== "playground"), ...plan.playgrounds.filter((_, i) => i !== n).map((o) => ({ ring: ringAt(o) }))];
    for (let far = 2; far <= PLAY.far; far += 2) for (let i = 0; i < 16; i++) {
      const o = [q[0] + far * Math.cos((i * Math.PI) / 8), q[1] + far * Math.sin((i * Math.PI) / 8)].map((v) => Math.round(v * 10) / 10),
        ring = ringAt(o);
      if (ring.some((e) => e.some((v) => Math.abs(v) > plan.size / 2 - 2)) || plan.zoneAt(o) !== zone || onStreet(ring, PLAY.clear)) continue;
      if (others.some(({ ring: other, p, room }) => (other ? inside(ring, other[0]) || between(closed(ring), other) < PLAY.clear : between(p, ring) < room + PLAY.clear))) continue;
      same = false;
      return o;
    }
    return q;
  });
  return same ? plan : { ...plan, playgrounds };
}
