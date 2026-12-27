import { Color } from "three";
import { addBar } from "./bars.js";
import { indexBoxes } from "./box-index.js";
import { CONTACT } from "./rail-tracks.js";
import { european } from "./theme.js";
import { measured, pointAt } from "./trains.js";

// The wires above a railway: masts of steel beside the tracks, with an arm over each of them that holds
// the wire for the trains and the one that carries it. Where a platform lies beside the track the mast
// stands behind it, with a beam over it. Lengths are in metres unless noted, points in map units.

const STEP = 40, // from mast to mast
  BOW = 0.3, // that a wire may be off the middle of its track, as in a bend it runs straight from mast to mast
  SHIFTS = [0, 3, -3, 6, -6, 9, -9, 12, -12], // along the track, where something is in the way
  ASIDE = [3, 2.35, 4.4, 6, 7.6, 9.2, 10.8, 12.4], // from the middle of the track, the nearest at the edge of a bridge
  NEXT = 8, // within which another track belongs to the same line
  EDGE = 3, // from the end of a track, where the map is cut
  MOST = 72; // of a span. Over a longer gap hangs nothing
const CARRY = 6.6, // above the rails: the wire that carries the one for the trains
  HIGH = 7.9, // and the top of a mast
  SAG = 0.00045, // for each square metre of a span
  BOXES = 4, // masts from one cabinet to the next
  BOX = 3.75, // metres from the middle of the track to a cabinet
  DROPS = 5; // between two masts
const C = { steel: new Color("#8b9794"), arm: new Color("#6f7b79"), cup: new Color("#7a4a3a"), foot: new Color("#b9b6ac"), box: new Color("#c3c8c2"), lid: new Color("#8f9893") };

/**
 * Pure. Returns { masts, spans, covers }. A mast is { x, z, y, ux, uz, nx, nz, reach, top }: u leads along the track and
 * n from the mast to it, `reach` metres away, and `top` is the height of the rails there. A span is { a, b, l } of
 * two masts, `low` where something leads over it and only the wire for the trains has room. `tracks` are those of joinTracks(), `level(x, z)` is the height of the rails or the ground in units, and
 * `free(x, z, metres)` tells where a mast can stand, and `roofed(x, z)` where a street or a house is above the track.
 */
export function planCatenary(tracks, { unit, level, free, roofed = () => false }) {
  if (european) return { masts: [], spans: [], covers: () => false }; // trains run under steam there
  const masts = [],
    spans = [];
  const foot = (x, z, p) => Math.min(...p.slice(1).map((q, i) => {
    const [[ax, az], [bx, bz]] = [p[i], q],
      t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    return Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) * unit;
  }));
  /** How far the track leaves the straight line between two of its places. */
  const bow = (line, s, t) => {
    const [a, b] = [s, t].map((q) => pointAt(line, q, unit)),
      [dx, dz] = [b.x - a.x, b.z - a.z],
      l = Math.hypot(dx, dz) || 1;
    return Math.max(...[0.25, 0.5, 0.75].map((k) => {
      const q = pointAt(line, s + (t - s) * k, unit);
      return (Math.abs(dx * (q.z - a.z) - dz * (q.x - a.x)) / l) * unit;
    }));
  };
  for (const track of tracks) {
    const line = measured(track.p, unit),
      others = tracks.filter((o) => o !== track),
      count = Math.max(1, Math.round((line.length - 2 * EDGE) / STEP));
    if (line.length < STEP + 2 * EDGE) continue;
    const wished = [EDGE];
    for (let i = 1; i <= count; i++) {
      const [from, to] = [i - 1, i].map((k) => EDGE + (k / count) * (line.length - 2 * EDGE)),
        parts = [1, 2, 3].find((n) => Array.from({ length: n }, (_, k) => [from + ((to - from) * k) / n, from + ((to - from) * (k + 1)) / n]).every(([s, t]) => bow(line, s, t) <= BOW)) ?? 4;
      for (let k = 1; k <= parts; k++) wished.push(from + ((to - from) * k) / parts);
    }
    let last = null;
    for (const [i, wish] of wished.entries()) {
      const room = Math.min(wish - (wished[i - 1] ?? -Infinity), (wished[i + 1] ?? Infinity) - wish) / 3,
        found = (() => {
        for (const aside of ASIDE)
          for (const by of SHIFTS) {
            if (Math.abs(by) > room) continue;
            const s = wish + by;
            if (s < EDGE - 0.01 || s > line.length - EDGE + 0.01) continue;
            const { x, z, ux, uz } = pointAt(line, s, unit);
            for (const side of [1, -1]) {
              const [nx, nz] = [uz * side, -ux * side], // from the mast to the track
                q = [x - (nx * aside) / unit, z - (nz * aside) / unit];
              // Never between two tracks, nor on the bed of another one.
              if (others.some(({ p }) => foot(...q, p) < Math.min(NEXT, aside + 1.5))) continue;
              if (free(...q, 0.35)) return { x: q[0], z: q[1], y: level(...q), ux, uz, nx, nz, reach: aside, top: level(x, z), s, on: [x, z] };
            }
          }
        return null;
      })();
      if (!found || (last && found.s - last.s < STEP / 8)) continue;
      // A cabinet with the switches of the line, here and there on the edge of the bed.
      const by = pointAt(line, found.s + 2.4, unit),
        box = [by.x - (found.nx * BOX) / unit, by.z - (found.nz * BOX) / unit];
      if (masts.length % BOXES === 1 && found.reach === ASIDE[0] && found.s + 4 < line.length && free(...box, 0.7)) found.box = box;
      masts.push(found);
      if (last && found.s - last.s <= MOST) {
        const l = found.s - last.s,
          steps = Math.ceil(l / 3),
          low = Array.from({ length: steps + 1 }, (_, k) => pointAt(line, last.s + (l * k) / steps, unit)).some(({ x, z }) => roofed(x, z));
        spans.push({ a: last, b: found, l, ...(low && { low }) });
      }
      last = found;
    }
  }
  // Each step of a way asks for them, so only those close by are looked at.
  const near = indexBoxes(masts.flatMap(({ x, z, box }) => [[x, z, 0.35], ...(box ? [[...box, 0.9]] : [])]).map(([x, z, wide]) => ({ x, z, wide, box: [x, x, z, z] })));
  return {
    masts, spans,
    /** Whether a mast or its cabinet stands within some metres of a place. */
    covers(x, z, metres = 0) {
      const r = (metres + 0.9) / unit;
      return near([x - r, x + r, z - r, z + r]).some((o) => Math.hypot(o.x - x, o.z - z) * unit < metres + o.wide);
    },
  };
}

/** The wires of the spans whose middle lies in `rect`, as wireMesh() of lane-poles.js wants them: { wire, pieces } each. */
export function catenaryWires({ spans }, [x, z, w, d], { vertical, compact = false }) {
  return spans.filter(({ a, b }) => {
    const [u, v] = [(a.on[0] + b.on[0]) / 2, (a.on[1] + b.on[1]) / 2];
    return u >= x && u < x + w && v >= z && v < z + d;
  }).flatMap(({ a, b, l, low }) => {
    const over = (o, h) => [o.on[0], o.top + h * vertical, o.on[1]],
      sag = SAG * l * l,
      carry = [over(a, CARRY), over(b, CARRY), sag, 0.05],
      contact = [over(a, CONTACT), over(b, CONTACT), 0, 0.05],
      list = [{ wire: carry, pieces: 6 }, { wire: contact, pieces: 1 }];
    if (low) return [list[1]];
    if (compact) return list;
    const post = ({ x: u, z: v, top }) => [u, top + (HIGH - 0.25) * vertical, v];
    list.push({ wire: [post(a), post(b), sag, 0.045], pieces: 6 });
    for (let i = 1; i <= DROPS; i++) {
      const t = i / (DROPS + 1),
        [p, q] = [carry, contact].map(([m, n, by]) => [0, 1, 2].map((k) => m[k] + (n[k] - m[k]) * t - (k === 1 ? 4 * t * (1 - t) * by * vertical : 0)));
      list.push({ wire: [p, q, 0, 0.03], pieces: 1 });
    }
    return list;
  });
}

/** Draws a mast with its arm into a `batch` of region.js. */
export function addMast(batch, { x, z, y, ux, uz, nx, nz, reach, top, box }, { unit, vertical, compact = false }) {
  const /** `o` metres from the mast towards the track, `s` along it and `h` above the rails. */
    at = (o, h, s = 0) => [x + (nx * o + ux * s) / unit, top + h * vertical, z + (nz * o + uz * s) / unit],
    bar = (a, b, wide, tone, more) => addBar(batch, a, b, wide / unit, tone, more);
  bar([x, y - 0.5 * vertical, z], [x, y + 0.45 * vertical, z], 0.62, C.foot, { caps: "end" });
  bar([x, y + 0.4 * vertical, z], at(0, HIGH), 0.26, C.steel, { caps: "end", slim: 0.85 });
  // Behind a platform a beam comes first, and the arm hangs from a short post at its end.
  const from = Math.max(0, reach - 2.6);
  if (from) {
    for (const h of [HIGH - 0.15, HIGH - 0.85]) bar(at(0, h), at(from, h), 0.12, C.steel, { caps: "end" });
    const n = compact ? 0 : Math.round(from / 0.9);
    for (let i = 0; i < n; i++) bar(at((from * i) / n, i % 2 ? HIGH - 0.15 : HIGH - 0.85), at((from * (i + 1)) / n, i % 2 ? HIGH - 0.85 : HIGH - 0.15), 0.06, C.steel);
    bar(at(from, HIGH), at(from, 5.5), 0.14, C.steel, { caps: true });
  }
  bar(at(from, 7.1), at(reach, CARRY + 0.05), 0.07, C.arm);
  bar(at(from, 5.8), at(reach, CARRY), 0.09, C.arm);
  if (box) {
    const seat = (s, h) => [box[0] + (ux * s) / unit, y + h * vertical, box[1] + (uz * s) / unit];
    for (const s of [-0.38, 0.38]) {
      bar(seat(s, -0.4), seat(s, 0.18), 0.86, C.foot, { caps: "end" });
      bar(seat(s, 0.18), seat(s, 1.45 - s * 0.5), 0.7, C.box, { caps: "end" });
      bar(seat(s, 1.45 - s * 0.5), seat(s, 1.53 - s * 0.5), 0.8, C.lid, { caps: true });
    }
  }
  if (compact) return;
  // The rod that holds the wire for the trains, and the insulators at the mast.
  bar(at(from + 0.9, 6.02), at(reach + 0.35, 5.75), 0.06, C.arm);
  bar(at(reach + 0.35, 5.75), at(reach, CONTACT + 0.03), 0.05, C.arm);
  for (const h of [7.09, 5.86]) bar(at(from + 0.22, h), at(from + 0.55, h + (h > 6 ? -0.03 : 0.1)), 0.17, C.cup, { sides: 6, caps: true });
}
