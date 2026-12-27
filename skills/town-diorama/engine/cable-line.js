// Where a cable car runs: its stands, its cable and its cabins. Pure, as the maker of the plan measures with it too, see
// maker/faults.mjs. cable-cars.js draws it.

export const HIGH = 21, // metres of a pylon, up to its cable, if its line tells no others
  DOCK = 6.5, // of the cable above the floor of a station
  APART = 2.7, // from the middle to the cable of each cabin
  /** A cabin: metres from the cable to its roof, from there to its floor, and half of its length and width. */
  CABIN = { hang: 3.4, tall: 2.7, long: 2, wide: 1.35 },
  ROOM = { long: 13, wide: 11 }, // of a station
  LEVEL = 10; // metres from the middle of a station in which the cable lies level, so that no cabin meets its roof or floor
/** Metres above what lies below it that the cable needs at least, a little beside the line, on a way of its own between two stands. */
export const cableRoom = { aside: APART, level: LEVEL, hang: CABIN.hang + CABIN.tall, need: (s) => Math.min(3, 0.1 + 0.12 * Math.max(0, s - LEVEL)) };
/** How far from the line trees stay away. */
export const SWATH = APART + CABIN.wide + 1;
const SAG = 0.00022, // metres for each square metre of a span
  TIGHT = 0.03, // share of the span that it sags at most
  TURN = 8, // metres around a pylon in which a cabin turns
  SPEED = 5, // metres in a second
  STOP = 14; // seconds that the cabins stay at the ends
/** Metres from the middle of a station at which a cabin stops, in the open hall. */
export const HALT = 3.6;

/**
 * The lines `ropes` of outdoors.js, { p, high } each, `high` being the metres of its pylons, as { stands, long, at, way, marks }. `stands` have x, z, the way u, v uphill, `high`
 * and `end`, -1 for the first station, 1 for the last and 0 for a pylon. at(s, side) is the place of a cable s metres
 * from the first station, in map units, and way(s) the angle of the line there, from +x towards +z.
 */
export function planRopes(ropes, { ground, unit, vertical }) {
  return ropes.map(({ p, high = HIGH }) => {
    const total = [0],
      turns = [];
    for (let i = 1; i < p.length; i++) {
      const d = [p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]];
      total.push(total[i - 1] + Math.hypot(...d) * unit);
      let turn = Math.atan2(d[1], d[0]);
      // The short way around from the last one.
      if (i > 1) turn = turns[i - 2] + Math.atan2(Math.sin(turn - turns[i - 2]), Math.cos(turn - turns[i - 2]));
      turns.push(turn);
    }
    const last = p.length - 1,
      long = total[last];
    const stands = p.map(([x, z], i) => {
      const end = i === 0 ? -1 : i === last ? 1 : 0,
        turn = end ? turns[i ? last - 1 : 0] : (turns[i - 1] + turns[i]) / 2,
        [u, v] = [Math.cos(turn), Math.sin(turn)];
      // The floor of a station lies above the highest corner of its ground.
      const floor = end
        ? Math.max(...[-1, 1].flatMap((s) => [-1, 1].map((t) => ground(x + (u * s * ROOM.long - v * t * ROOM.wide) / 2 / unit, z + (v * s * ROOM.long + u * t * ROOM.wide) / 2 / unit)))) + 0.3 * vertical
        : ground(x, z);
      return { x, z, u, v, end, floor, high: end ? DOCK : high };
    });
    const spanAt = (s) => {
      const i = total.findIndex((n, k) => k && n >= s);
      return i < 0 ? last : i;
    };
    const at = (s, side) => {
      const i = spanAt(s),
        [a, b] = [stands[i - 1], stands[i]],
        t = Math.max(0, Math.min(1, (s - total[i - 1]) / (total[i] - total[i - 1]))),
        mix = (m, n) => m + (n - m) * t,
        [ya, yb] = [a, b].map((o) => o.floor + o.high * vertical),
        // It hangs between the ends of the level parts.
        [from, to] = [total[i - 1] + (a.end ? LEVEL : 0), total[i] - (b.end ? LEVEL : 0)],
        span = to - from,
        k = Math.max(0, Math.min(1, (s - from) / span));
      return [
        mix(a.x - (a.v * side * APART) / unit, b.x - (b.v * side * APART) / unit),
        ya + (yb - ya) * k - 4 * k * (1 - k) * Math.min(SAG * span * span, TIGHT * span) * vertical,
        mix(a.z + (a.u * side * APART) / unit, b.z + (b.u * side * APART) / unit),
      ];
    };
    const way = (s) => {
      const i = spanAt(s);
      for (const [k, near] of [[i - 1, s - total[i - 1]], [i, total[i] - s]])
        if (k > 0 && k < last && near < TURN) {
          const t = (s - total[k] + TURN) / (2 * TURN);
          return turns[k - 1] + (turns[k] - turns[k - 1]) * t;
        }
      return turns[i - 1];
    };
    // Where the cable bends, besides its own sag.
    const marks = total.flatMap((n, i) => (stands[i].end < 0 ? [n, n + LEVEL] : stands[i].end ? [n - LEVEL, n] : [n]));
    return { stands, long, at, way, marks };
  });
}

/** Where the cabins are after so many seconds, as a share of the way: the first goes up while the other comes down. */
export function cabinAt(seconds, long) {
  const ride = long / SPEED,
    round = 2 * (ride + STOP),
    now = ((seconds % round) + round) % round,
    ease = (t) => t * t * (3 - 2 * t),
    way = now < STOP ? 0 : now < STOP + ride ? ease((now - STOP) / ride) : now < 2 * STOP + ride ? 1 : 1 - ease((now - 2 * STOP - ride) / ride);
  return [way, 1 - way];
}

/**
 * Where a cabin comes too low, as { x, z, metres } in map units with the metres that are missing, or null. `top(x, z)` is the
 * height of what stands or lies there. Beyond the stations it takes `least` metres, but less right before them.
 */
export function tooLow({ long, at }, top, { unit, vertical }, least = 3) {
  let worst = null;
  for (const side of [-1, 1])
    // From where the back of a cabin leaves the floor of a station.
    for (let s = ROOM.long / 2 + CABIN.long; s <= long - ROOM.long / 2 - CABIN.long; s++) {
      const [x, y, z] = at(s, side),
        need = Math.min(least, cableRoom.need(Math.min(s, long - s))),
        [ahead] = [at(Math.min(long, s + 1), side)],
        l = Math.hypot(ahead[0] - x, ahead[2] - z) || 1,
        [u, v] = [(ahead[0] - x) / l, (ahead[2] - z) / l];
      // A narrow wall or bank counts as well.
      for (const a of [-1, -0.5, 0, 0.5, 1].map((n) => n * CABIN.long))
        for (const b of [-1, -1 / 3, 1 / 3, 1].map((n) => n * CABIN.wide)) {
          const q = [x + (u * a - v * b) / unit, z + (v * a + u * b) / unit],
            metres = need - ((y - top(...q)) / vertical - CABIN.hang - CABIN.tall);
          if (metres > 0 && !(worst?.metres > metres)) worst = { x: q[0], z: q[1], metres };
        }
    }
  return worst;
}
