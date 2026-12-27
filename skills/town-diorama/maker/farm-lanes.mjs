// Between fields and through woods a minor street is a farm track: narrow, without pavements, lamps or a
// row of parked cars. Plans tell all lesser streets as `minor`, and those looked like a town without houses.
import { ROAD_METRES } from "../engine/road-metres.js";
import { gap, inside, lengthOf, toLine } from "./geometry.mjs";

const RURAL = new Set(["farm", "wood", "meadow"]),
  STEP = 5, // metres between two places that are looked at
  BESIDE = 14, // metres to each side that have to be fields as well, a row of lots
  LEAST = 45, // metres of a track. Shorter ones would only look like a gap in the pavement
  CORNER = 26, // metres to a junction at which the pavement ends rather, as a short piece beyond it looks torn off
  WIDE = 7; // metres of a street that is told so wide on purpose

/** The part of a line from `s0` to `s1` metres along it, with all its own points in between. */
function pieceOf(p, s0, s1) {
  const list = [];
  let done = 0;
  const add = (q) => { if (!list.length || gap(list.at(-1), q) > 0.01) list.push(q); };
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]],
      l = gap(a, b),
      at = (s) => a.map((n, k) => n + ((b[k] - n) * (s - done)) / l);
    if (l && done + l >= s0 && done <= s1) {
      add(s0 > done ? at(s0) : a);
      add(s1 < done + l ? at(s1) : b);
    }
    done += l;
  }
  return list;
}

/** Whether a street at `q` that runs along `u` has nothing but fields and woods beside it. */
function amongFields(q, u, zoneAt, built, half) {
  return [-BESIDE, -BESIDE / 2, BESIDE / 2, BESIDE].every((d) => {
    const at = [q[0] - u[1] * d, q[1] + u[0] * d];
    return at.some((n) => Math.abs(n) > half) || (RURAL.has(zoneAt(at)) && !built.some((ring) => inside(ring, at) || toLine(ring, at, true).d < BESIDE / 2));
  });
}

/**
 * The `streets` of a town, with each minor one cut where it leaves the houses. What lies among fields is a `service`
 * street from there on. `built` are the outlines that hold buildings.
 */
export function farmLanes(streets, { zoneAt, built, size }) {
  return streets.flatMap((street) => {
    const { kind, w = ROAD_METRES[kind], p, over, inner, lanes } = street;
    if (kind !== "minor" || w >= WIDE || over || inner || lanes) return [street];
    const length = lengthOf(p),
      n = Math.max(1, Math.round(length / STEP)),
      open = Array.from({ length: n }, (_, i) => {
        const part = pieceOf(p, (i * length) / n, ((i + 1) * length) / n),
          [a, b] = [part[0], part.at(-1)],
          l = gap(a, b) || 1;
        return amongFields([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [(b[0] - a[0]) / l, (b[1] - a[1]) / l], zoneAt, built, size / 2);
      });
    const runs = [];
    for (const is of open) if (runs.at(-1)?.is === is) runs.at(-1).n++;
      else runs.push({ is, n: 1 });
    // A house or two between fields stand at the track, and so does a short gap in a row of them.
    const lone = (run) => (run.n * length) / n < (run.is ? LEAST : 2 * STEP);
    const joined = [];
    for (const run of runs) {
      const is = lone(run) && runs.length > 1 ? !run.is : run.is;
      if (joined.at(-1)?.is === is) joined.at(-1).n += run.n;
      else joined.push({ is, n: run.n });
    }
    if (!joined.some((run) => run.is && (run.n * length) / n >= LEAST)) return [street];
    // Where other streets meet this one, in metres along it.
    const corners = p.map((q, i) => ({ q, s: lengthOf(p.slice(0, i + 1)) })).filter(({ q }) => streets.some((other) => other !== street && other.p.some((o) => gap(o, q) < 0.05))).map(({ s }) => s),
      /** The end of a track at `s`, moved away from its fields, `way` being 1 if these come after it. */
      endOf = (s, way) => (s < 0.01 || s > length - 0.01 ? s : corners.filter((c) => (s - c) * way >= 0 && (s - c) * way < CORNER).sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0] ?? s);
    let from = 0,
      done = 0;
    const cuts = joined.map((run, i) => {
      done += run.n;
      const s = (done * length) / n;
      return i === joined.length - 1 ? length : endOf(s, run.is ? -1 : 1);
    });
    return joined.flatMap((run, i) => {
      const part = pieceOf(p, from, cuts[i]);
      if (cuts[i] - from < 0.5) return [];
      from = cuts[i];
      return run.is ? { ...street, kind: "service", w: ROAD_METRES.service, p: part, track: true } : { ...street, p: part };
    });
  });
}
