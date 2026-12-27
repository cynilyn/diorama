import { addBar } from "./bars.js";
import { within } from "./known-places.js";

// A building site: the outline of the "building" is its fence, and its height that of the frame which
// grows inside. Behind the fence a yard with cabins and an excavator lies along the street, then the
// bare storeys with nets on three sides, and a tower crane over all of it. known-small.js draws it as
// it does the other smaller places. Lengths are in metres, along the front and before it, so that what
// lies behind the front is below 0.

/** What hangs on every site: safety first. */
export const SITE_WORD = "안전제일";
const SOLID = -1,
  LIT = -3;
const FENCE = 2.4,
  STOREY = 3.3,
  EDGE = 1.6; // from the fence to the nets
export const SITE_GATE = 4.6; // from the end of the front to the middle of the gate
const GATE = 2.7; // half of its width
const KEPT = 6.4; // the room between the fence and the frame that the yard wants

/**
 * Pure. Where the parts of a site lie on a plot `length` metres wide and `deep` metres deep, for a frame
 * up to `tall` metres. Nothing where the plot is too small. `u` counts from the end with the gate.
 */
export function planSite(length, deep, tall) {
  const yard = Math.min(KEPT + EDGE, deep * 0.42),
    frame = { u0: EDGE + 0.6, u1: length - EDGE - 0.6, o0: -deep + EDGE + 0.6, o1: -yard };
  if (length < 16 || frame.o1 - frame.o0 < 6) return null;
  const across = frame.u1 - frame.u0,
    back = frame.o1 - frame.o0,
    floors = Math.max(2, Math.round(tall / STOREY)),
    columns = [Math.max(2, Math.round(across / 5.5)), Math.max(1, Math.round(back / 5.5))];
  return {
    frame, floors, columns, yard,
    // The storey on top is half done, on the side away from the gate.
    half: frame.u0 + Math.round(columns[0] * 0.45) * (across / columns[0]),
    core: { u0: frame.u0 + across * 0.56, u1: frame.u0 + across * 0.56 + Math.min(5, across * 0.22), o0: frame.o0 + 0.8, o1: frame.o0 + Math.min(5.4, back * 0.6) },
    crane: { u: length - 3, o: -Math.min(3.2, yard / 2), high: (floors + 1) * STOREY + 9 },
  };
}

export function createSite({ C, unit, vertical, compact, noise, levelOf, name, pane }) {
  /** Metres along the front that lie `u` from the end with the gate, and points and blocks by them. */
  function pen(t, front) {
    const { side, start, length } = front,
      along = (u) => start + (t.seed < 0.5 ? u : length - u),
      point = (u, o, y, base = t.crest) => {
        const [x, z] = t.at(side, along(u), o);
        return [x, t.up(y, base), z];
      };
    return {
      along, point,
      block(u0, u1, o0, o1, y0, y1, color, look) {
        const [s0, s1] = [along(u0), along(u1)].sort((a, b) => a - b);
        t.block(side, s0, s1, o0, o1, y0, y1, color, look);
      },
      bar: (a, b, wide, color, look = {}) => addBar(t.batch, point(...a), point(...b), wide / unit, color, { sides: 3, ...look }),
    };
  }
  const deepOf = (t, front) => {
    // The plot need not be a rectangle, so its depth is that of the shortest way through it.
    let deep = 60;
    for (const share of [0.06, 0.5, 0.94]) {
      let d = 1;
      while (d < deep && within(t.b.p, ...t.at(front.side, front.start + share * front.length, -d))) d += 0.5;
      deep = Math.min(deep, d);
    }
    return deep;
  };
  const plans = new WeakMap();
  function planOf(t, front) {
    if (!plans.has(t.b)) plans.set(t.b, planSite(front.length, deepOf(t, front), t.tall));
    return plans.get(t.b);
  }

  function shape(t, front) {
    const { parts, wall, mark } = t.b.tones,
      { along, block, point } = pen(t, front),
      plan = planOf(t, front),
      [g0, g1] = [along(SITE_GATE - GATE), along(SITE_GATE + GATE)].sort((a, b) => a - b);
    t.batch.add(t.b.p, t.foot, t.up(0.08), (t.up(0.08) - t.foot) / vertical, C.soil, parts.soil, SOLID);
    for (const o of t.sides) {
      const l = o.l * unit,
        // Without a street before it there is no gate, and so no gap either.
        pieces = t.b.front && o.a.x === front.side.a.x && o.a.y === front.side.a.y ? [[0, g0], [g1, l]] : [[0, l]],
        // Down to the lowest ground around it, as a plot may lie on a slope.
        root = Math.min(-2, (t.foot - t.crest) / vertical - 0.5);
      for (const [s0, s1] of pieces) {
        if (s1 - s0 < 0.2) continue;
        t.block(o, s0, s1, -0.14, 0, root, FENCE, wall);
        t.block(o, s0, s1, -0.16, 0.03, FENCE - 0.62, FENCE - 0.22, mark);
      }
    }
    if (!plan) return true;
    const { frame, floors, columns, half, core, crane } = plan,
      steps = [0, 1].map((k) => (k ? frame.o1 - frame.o0 : frame.u1 - frame.u0) / columns[k]),
      top = floors * STOREY;
    for (let k = 1; k <= floors; k++) {
      const u1 = k === floors ? half : frame.u1;
      block(frame.u0, u1, frame.o0, frame.o1, k * STOREY - 0.36, k * STOREY, parts.slab, { top: parts.slab2 });
      // A block has no lower side, which everybody in the street sees here.
      t.face([[frame.u0, frame.o0], [u1, frame.o0], [u1, frame.o1], [frame.u0, frame.o1]].map(([u, o]) => point(u, o, k * STOREY - 0.36)), [0, -1, 0], parts.slab);
    }
    // One post through all storeys, as nobody sees where they end.
    for (let i = 0; i <= columns[0]; i++)
      for (let j = 0; j <= columns[1]; j++) {
        if (i % columns[0] && j % columns[1] && compact) continue;
        const u = Math.max(frame.u0 + 0.35, Math.min(frame.u1 - 0.35, frame.u0 + i * steps[0])),
          o = Math.max(frame.o0 + 0.35, Math.min(frame.o1 - 0.35, frame.o0 + j * steps[1]));
        block(u - 0.3, u + 0.3, o - 0.3, o + 0.3, 0, top - (u > half + 0.5 ? STOREY * 0.35 : 0), parts.slab2);
      }
    block(core.u0, core.u1, core.o0, core.o1, 0, top + STOREY * 0.8, parts.core, { top: C.dark });
    nets(t, front, plan);
    cabins(t, front, plan);
    raise(t, front, crane, plan);
    return true;
  }
  /** Nets on the scaffolds at the back and at both ends. Each piece has seen another year of sun. */
  function nets(t, front, { frame, floors, half }) {
    const { point } = pen(t, front),
      { nets: tints } = t.b.tones.parts,
      [a, b, c, d] = [[frame.u0 - 0.9, frame.o1 + 0.5], [frame.u0 - 0.9, frame.o0 - 0.9], [frame.u1 + 0.9, frame.o0 - 0.9], [frame.u1 + 0.9, frame.o1 + 0.5]],
      middle = [(frame.u0 + frame.u1) / 2, (frame.o0 + frame.o1) / 2];
    for (const [p, q] of [[a, b], [b, c], [c, d]]) {
      const count = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5.4));
      for (let i = 0; i < count; i++) {
        const on = (f) => [p[0] + ((q[0] - p[0]) * f) / count, p[1] + ((q[1] - p[1]) * f) / count],
          [e, f] = [on(i), on(i + 1)],
          // It follows the storeys as they are finished.
          high = floors - ((e[0] + f[0]) / 2 > half ? 1 : 0);
        for (let k = 0; k < high; k++) {
          const [y0, y1] = [k * STOREY + (k ? 0 : 0.4), (k + 1) * STOREY + (k === high - 1 ? 0.9 : 0)],
            tint = tints[Math.floor(noise(e[0] + k * 3.1, e[1] + t.seed) * tints.length)],
            corners = [point(...e, y0), point(...f, y0), point(...f, y1), point(...e, y1)],
            [m, n] = [(e[0] + f[0]) / 2 - middle[0], (e[1] + f[1]) / 2 - middle[1]],
            from = point(...middle, 0), to = point(middle[0] + m, middle[1] + n, 0),
            out = [to[0] - from[0], 0, to[2] - from[2]];
          t.face(corners, out, tint);
          t.face(corners, out.map((v) => -v), tint);
        }
      }
    }
  }
  function seams(t, front, { frame, floors, half }) {
    const { bar } = pen(t, front),
      { pipe } = t.b.tones.parts,
      [u0, u1, o0, o1] = [frame.u0 - 0.98, frame.u1 + 0.98, frame.o0 - 0.98, frame.o1 + 0.5],
      top = (k) => (floors - k) * STOREY + 0.9;
    for (const [p, q, low] of [[[u0, o1], [u0, o0], 0], [[u0, o0], [half, o0], 0], [[half, o0], [u1, o0], 1], [[u1, o0], [u1, o1], 1]]) {
      const count = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.7));
      for (let k = 1; k <= floors - low; k++) bar([...p, k * STOREY], [...q, k * STOREY], 0.07, pipe);
      for (let i = 0; i <= count; i++) {
        const at = [0, 1].map((n) => p[n] + ((q[n] - p[n]) * i) / count);
        bar([...at, 0], [...at, top(low) + 0.4], 0.07, pipe);
      }
    }
  }
  /** Two cabins for the office, one on the other, beside the crane. */
  function cabins(t, front, { crane, yard }) {
    const { parts } = t.b.tones,
      { block } = pen(t, front),
      u1 = crane.u - 2.4,
      u0 = u1 - 6;
    if (u0 < SITE_GATE + GATE + 1 || yard < 5) return;
    for (const [k, tint] of [parts.cabin, parts.cabin2].entries()) {
      block(u0 + k * 0.3, u1, -3.2, -0.8, 0.1 + k * 2.5, 2.45 + k * 2.5, tint, { top: C.pale });
      if (compact) continue;
      for (const m of [0.24, 0.62]) block(u0 + m * 6, u0 + m * 6 + 1.3, -0.82, -0.72, 1.1 + k * 2.5, 2 + k * 2.5, C.dark, { kind: k ? LIT : SOLID });
    }
  }
  /** The crane: a mast of lattice, a long jib over the frame, and a short one with weights. */
  function raise(t, front, { u, o, high }, { frame }) {
    const { bar, block, point } = pen(t, front),
      { crane: paint, weight, lamp, rust, slab2: concrete } = t.b.tones.parts,
      r = 0.75,
      step = compact ? 5 : 2.5,
      count = Math.ceil(high / step),
      ring = [[-r, -r], [r, -r], [r, r], [-r, r]];
    block(u - 1.7, u + 1.7, o - 1.6, o + 1.6, 0, 0.7, concrete);
    for (const [a, b] of ring) bar([u + a, o + b, 0.3], [u + a, o + b, high], 0.24, paint);
    for (let i = 0; i < count; i++)
      ring.forEach(([a, b], k) => {
        const [c, d] = ring[(k + 1) % 4],
          [low, up] = [(i / count) * high, ((i + 1) / count) * high];
        if (!compact || k % 2 === 0) bar((i + k) % 2 ? [u + a, o + b, low] : [u + c, o + d, low], (i + k) % 2 ? [u + c, o + d, up] : [u + a, o + b, up], 0.13, paint);
      });
    // The jib points to the far corner of the frame, so that its loads hang over the site and not over
    // the street. Only the short arm behind it reaches a few metres beyond the fence, high above everybody.
    const [e, f] = [frame.u0 + (frame.u1 - frame.u0) * 0.2 - u, (frame.o0 + frame.o1) / 2 - o],
      l = Math.hypot(e, f),
      [p, q] = [e / l, f / l],
      on = (far, aside, y) => [u + p * far - q * aside, o + q * far + p * aside, high + y],
      long = Math.min(34, l + 4),
      pieces = Math.round(long / (compact ? 5 : 2.6));
    block(u - 1.1, u + 1.1, o - 1.1, o + 1.1, high, high + 0.6, paint);
    for (const aside of [-0.6, 0.6]) {
      bar(on(-8.5, aside, 0.8), on(long, aside, 0.8), 0.2, paint);
      bar(on(0, aside, 0.6), on(0, 0, 5), 0.2, paint);
    }
    bar(on(0.8, 0, 1.7), on(long - 0.6, 0, 1.7), 0.18, paint);
    for (let i = 0; i < pieces; i++) {
      const [a, b] = [0.8 + (i / pieces) * (long - 1.4), 0.8 + ((i + 0.5) / pieces) * (long - 1.4)],
        c = 0.8 + ((i + 1) / pieces) * (long - 1.4);
      for (const aside of compact ? [0.6] : [-0.6, 0.6]) {
        bar(on(a, aside, 0.8), on(b, 0, 1.7), 0.11, paint);
        bar(on(b, 0, 1.7), on(c, aside, 0.8), 0.11, paint);
      }
    }
    // Stays from the peak to both arms.
    for (const far of [long * 0.62, -7.6]) bar(on(0, 0, 5), on(far, 0, far > 0 ? 1.7 : 0.9), 0.1, C.dark);
    const slab = (from, to, w, y0, y1, color, kind) => {
      const ends = [[from, -w], [to, -w], [to, w], [from, w]].map(([far, aside]) => point(...on(far, aside, 0)));
      t.batch.add(ends.map(([x, , z]) => [x, z]), t.up(high + y0), t.up(high + y1), y1 - y0, color, color, kind ?? SOLID);
    };
    for (let i = 0; i < 3; i++) slab(-8.3 + i * 0.9, -7.6 + i * 0.9, 0.75, -0.9, 1.1, weight);
    slab(-6, -1, 0.7, 0.75, 0.85, C.steel);
    slab(1.2, 2.6, 0.6, -1.1, 0.6, C.glass); // the driver sits here
    slab(1.2, 2.6, 0.65, 0.6, 0.75, C.white);
    slab(-0.15, 0.15, 0.15, 5, 5.3, lamp, LIT);
    slab(long - 0.3, long, 0.15, 1, 1.25, lamp, LIT);
    // What hangs from it: a bundle over the storey that is being built.
    const far = Math.min(long - 3, l * 0.8),
      low = -Math.max(4, high - (Math.round(t.tall / STOREY) + 1) * STOREY - 1.2);
    slab(far - 0.6, far + 0.6, 0.6, 0.5, 0.8, C.dark);
    for (const aside of [-0.25, 0.25]) bar(on(far, aside, 0.6), on(far, aside, low), 0.06, C.dark);
    slab(far - 0.25, far + 0.25, 0.3, low - 0.4, low + 0.1, paint);
    for (const k of [-1.6, 1.6]) bar(on(far, 0, low - 0.3), on(far + k, 0, low - 1.5), 0.05, C.dark);
    slab(far - 2.6, far + 2.6, 0.35, low - 1.85, low - 1.5, rust);
  }

  function near(t, front) {
    const { parts } = t.b.tones,
      { side } = front,
      { along, block, bar, point } = pen(t, front),
      plan = planOf(t, front),
      m = along(SITE_GATE),
      base = levelOf(t, side, m, GATE);
    // Ribs of the sheets, on every wall of the fence.
    if (!compact) for (const o of t.sides) {
      const l = o.l * unit;
      for (let s = 1; s < l - 0.5; s += 2) {
        if (o === side && Math.abs(s - m) < GATE + 0.2) continue;
        pane(t, o, s - 0.05, s + 0.05, -0.5, FENCE - 0.62, 0.02, parts.rib);
      }
    }
    // Two leaves of the gate, one ajar, between posts.
    for (const way of [-1, 1]) {
      t.block(side, m + way * GATE - 0.18, m + way * GATE + 0.18, -0.3, 0.06, -1, FENCE + 0.9, parts.crane, { base });
      const [s0, s1] = [m + way * 0.08, m + way * (GATE - 0.2)].sort((a, b) => a - b);
      t.block(side, s0, s1, -0.2, -0.1, 0.12, FENCE, parts.gate, { base });
      if (!compact) for (let i = 1; i < 5; i++) t.block(side, s0 + ((s1 - s0) * i) / 5 - 0.03, s0 + ((s1 - s0) * i) / 5 + 0.03, -0.1, -0.05, 0.12, FENCE, parts.rib, { base });
    }
    // Stripes of warning along the foot of the gate, and its lamp.
    for (let i = 0; i < 10; i++) t.block(side, m - GATE + 0.2 + i * 0.5, m - GATE + 0.7 + i * 0.5, -0.1, -0.03, 0.12, 0.42, i % 2 ? C.dark : parts.crane, { base });
    t.block(side, m - 0.2, m + 0.2, -0.2, 0.1, FENCE + 0.05, FENCE + 0.35, C.warm, { base, kind: LIT });
    // Two boards on the fence: what is built, and the word that hangs on every site.
    const room = front.length - SITE_GATE - GATE - 1.2,
      wide = Math.min(7, room * 0.46);
    if (wide > 2.5) {
      const first = SITE_GATE + GATE + 0.7 + wide / 2;
      name(t, side, along(first), wide, 1.05, 1.15, 0.08, { board: "#f3f1ea", ink: "#2b4a63", shine: [0.3, 0.05] });
      name(t, side, along(first + wide + 0.5), wide * 0.72, 1.05, 1.15, 0.08, { board: "#d9b04a", ink: "#2f3437", shine: [0.3, 0.05] }, SITE_WORD);
    }
    if (!plan) return;
    const { frame, floors, columns, half, yard } = plan,
      top = floors * STOREY;
    // The scaffold before the open side: uprights, ledgers and a brace in every other bay.
    const bays = Math.round((frame.u1 - frame.u0) / (compact ? 5.4 : 2.7)),
      step = (frame.u1 - frame.u0) / bays,
      out = frame.o1 + 1.1;
    for (let i = 0; i <= bays; i++) {
      const u = frame.u0 + i * step,
        high = u > half + 0.1 ? top - STOREY + 1 : top + 1;
      bar([u, out, 0], [u, out, high], 0.09, parts.pipe);
      if (i === bays) continue;
      const own = u + step > half + 0.1 ? floors - 1 : floors;
      for (let k = 1; k <= own; k++) {
        bar([u, out, k * STOREY], [u + step, out, k * STOREY], 0.08, parts.pipe);
        if (compact) continue;
        bar([u, out, k * STOREY + 0.95], [u + step, out, k * STOREY + 0.95], 0.06, parts.pipe);
        if ((i + k) % 3 === 0) bar([u, out, (k - 1) * STOREY], [u + step, out, k * STOREY], 0.06, parts.pipe);
      }
    }
    // The boards on it, one row for each storey, seen from below as well.
    for (let k = 1; k <= floors && !compact; k++) {
      const [u1, o0, o1, y] = [k === floors ? half : frame.u1, frame.o1 + 0.25, out - 0.05, k * STOREY];
      block(frame.u0, u1, o0, o1, y - 0.08, y, parts.board);
      t.face([[frame.u0, o0], [u1, o0], [u1, o1], [frame.u0, o1]].map(([u, o]) => point(u, o, y - 0.08)), [0, -1, 0], parts.board);
    }
    // The scaffold shows through the nets as seams, along the storeys and between the pieces.
    if (!compact) seams(t, front, plan);
    // Steel sticks out of the posts where the next storey goes on.
    for (let i = 0; i <= columns[0]; i++)
      for (let j = 0; j <= columns[1]; j++) {
        const u = Math.max(frame.u0 + 0.35, Math.min(frame.u1 - 0.35, frame.u0 + (i * (frame.u1 - frame.u0)) / columns[0])),
          o = Math.max(frame.o0 + 0.35, Math.min(frame.o1 - 0.35, frame.o0 + (j * (frame.o1 - frame.o0)) / columns[1])),
          y = top - (u > half + 0.5 ? STOREY * 0.35 : 0);
        for (const [a, b] of compact ? [[0, 0]] : [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]]) bar([u + a, o + b, y - 0.1], [u + a, o + b, y + 1.1], 0.06, parts.rust);
      }
    // Bulbs below the slabs, which burn all night.
    for (let k = 1; k < floors; k++)
      for (let i = 0; i < columns[0]; i += compact ? 2 : 1) {
        const u = frame.u0 + ((i + 0.5) * (frame.u1 - frame.u0)) / columns[0];
        if (k + 1 < floors || u < half) block(u - 0.22, u + 0.22, frame.o1 - 0.7, frame.o1 - 0.3, (k + 1) * STOREY - 0.8, (k + 1) * STOREY - 0.36, C.warm, { kind: LIT });
      }
    // A board across the front, high up on the scaffold.
    if (floors > 2) {
      const [a, b] = [frame.u0 + step, frame.u0 + step * (bays > 7 ? 4 : 3)];
      name(t, side, along((a + b) / 2), b - a, (floors - 1) * STOREY - 0.6 * STOREY, 1.7, out + 0.1, { board: "#f3f1ea", ink: "#2b4a63", shine: [0.2, 0.2] }, SITE_WORD);
    }
    if (yard < 5) return;
    // On the ground: steel in bundles, boards on trestles, and an excavator.
    const u = SITE_GATE + GATE + 1.6;
    for (let i = 0; i < (compact ? 2 : 4); i++) bar([u, -1 - i * 0.28, 0.3], [u + 4.6, -1 - i * 0.28, 0.3], 0.2, parts.rust);
    for (let i = 0; i < 3; i++) block(u + 0.2 * i, u + 2.6 + 0.2 * i, -4.2, -2.8, 0.1 + i * 0.22, 0.28 + i * 0.22, parts.board);
    digger(t, front, SITE_GATE, -Math.min(yard - 2.2, 4.6));
  }
  function digger(t, front, u, o) {
    const { block, bar } = pen(t, front),
      { crane: paint } = t.b.tones.parts;
    for (const k of [-1, 1]) block(u - 1.7, u + 1.7, o + k * 0.95 - 0.28, o + k * 0.95 + 0.28, 0.08, 0.62, C.tyre);
    block(u - 1.5, u + 1.1, o - 1.05, o + 1.05, 0.68, 1.3, paint);
    block(u - 1.6, u - 0.9, o - 1, o + 1, 0.68, 1.5, C.dark);
    block(u - 0.2, u + 1.05, o + 0.1, o + 1, 1.3, 2.25, C.glass, { top: paint });
    bar([u + 0.9, o - 0.3, 1.1], [u + 2.9, o - 0.3, 2.6], 0.36, paint);
    bar([u + 2.9, o - 0.3, 2.6], [u + 4, o - 0.3, 1.1], 0.28, paint);
    block(u + 3.6, u + 4.3, o - 0.7, o + 0.1, 0.4, 1.1, C.dark);
  }

  return { shape, near };
}
