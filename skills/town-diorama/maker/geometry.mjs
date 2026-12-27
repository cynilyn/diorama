// Plane geometry for towns that nobody has built: points are [x, z] in metres, +x east, +z south.
// A ring is an outline without its first point again at the end.

export const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The same numbers from 0 to 1 again for the same seed. */
export function randomizer(seed) {
  let n = (seed * 2654435761) >>> 0 || 1;
  return () => {
    n ^= n << 13;
    n >>>= 0;
    n ^= n >>> 17;
    n ^= n << 5;
    n >>>= 0;
    return n / 4294967296;
  };
}

/**
 * Such numbers for one place. A town that took them all from one row would have other houses everywhere
 * as soon as one place of its plan is changed.
 */
export function randomizerAt(seed, at) {
  let n = seed | 0;
  for (const m of at) {
    n = Math.imul(n ^ (Math.round(m * 2) | 0), 2654435761);
    n ^= n >>> 15;
  }
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return randomizer((n ^ (n >>> 16)) >>> 0);
}

/** Square metres of a ring, more than 0 if it runs clockwise as seen on a map with north up. */
export const areaOf = (p) =>
  p.reduce((sum, [x, z], i) => {
    const [u, v] = p[(i + 1) % p.length];
    return sum + x * v - u * z;
  }, 0) / 2;
export function middleOf(p) {
  const [ox, oz] = p[0];
  let area = 0,
    x = 0,
    z = 0;
  p.forEach(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length],
      turn = (a - ox) * (d - oz) - (c - ox) * (b - oz);
    area += turn;
    x += (a + c - 2 * ox) * turn;
    z += (b + d - 2 * oz) * turn;
  });
  return area ? [ox + x / area / 3, oz + z / area / 3] : [ox, oz];
}
export function inside(p, [x, z]) {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
  return odd;
}
/** The place of a line that is closest to a point: how far it is, where, on which piece, which way that runs. */
export function toLine(p, [x, z], closed = false) {
  let least = Infinity,
    piece = 0,
    share = 0;
  for (let i = closed ? 0 : 1; i < p.length; i++) {
    const a = p[(i || p.length) - 1],
      b = p[i],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
      [u, v] = [x - a[0] - dx * t, z - a[1] - dz * t],
      far = u * u + v * v;
    if (far < least) [least, piece, share] = [far, i, t];
  }
  if (least === Infinity) return { d: Infinity };
  const a = p[(piece || p.length) - 1],
    [dx, dz] = [p[piece][0] - a[0], p[piece][1] - a[1]],
    l = Math.sqrt(dx * dx + dz * dz || 1);
  return { d: Math.sqrt(least), at: [a[0] + dx * share, a[1] + dz * share], i: piece, t: share, u: [dx / l, dz / l] };
}
/** The places where two lines cross. */
export const crossesOf = (p, o) => p.slice(1).flatMap((b, i) => o.slice(1).flatMap((d, k) => {
  const met = meet(p[i], b, o[k], d);
  return met ? [[p[i][0] + (b[0] - p[i][0]) * met[0], p[i][1] + (b[1] - p[i][1]) * met[0]]] : [];
}));
export const lengthOf = (p) => p.reduce((sum, q, i) => (i ? sum + gap(p[i - 1], q) : 0), 0);
/** The place `s` metres along a line. */
export function along(p, s) {
  for (let i = 1; i < p.length; i++) {
    const l = gap(p[i - 1], p[i]);
    if (s <= l || i === p.length - 1) return mix(p[i - 1], p[i], l ? s / l : 0);
    s -= l;
  }
  return p[0];
}
/** The coast through the points of an outline, soft where they are far apart. It begins furthest west, and runs so that the land lies on one side whichever way it was told. */
export function coastOf(given) {
  // Some tell the first point again as the last.
  const island = given.filter((q, i) => gap(q, given[(i + given.length - 1) % given.length]) > 0.01),
    n = island.length,
    west = island.reduce((least, q, i) => (q[0] < island[least][0] ? i : least), 0),
    ring = Array.from({ length: n }, (_, i) => island[(west + i) % n]),
    told = areaOf(ring) > 0 ? ring : [ring[0], ...ring.slice(1).reverse()];
  if (told.every((q, i) => gap(q, told[(i + 1) % n]) < 14)) return told;
  // Once around with three points more on each side, so that it closes as softly as it runs.
  const soft = curve([...told.slice(-3), ...told, ...told.slice(0, 3)]),
    from = soft.findIndex((q) => gap(q, told[0]) < 1e-6),
    to = soft.findLastIndex((q) => gap(q, told[0]) < 1e-6);
  return soft.slice(from, to);
}
/** A soft line through the points, with one every `step` metres or so. */
export function curve(p, step = 9) {
  if (p.length < 3) return p;
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [a, b, c, d] = [p[i - 2] ?? p[0], p[i - 1], p[i], p[i + 1] ?? p[i]],
      n = Math.max(1, Math.round(gap(b, c) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push([0, 1].map((j) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
    }
  }
  return out;
}
/** The parts of a line that lie within `half` metres of the middle to all four sides, each of them from edge to edge. */
export function withinSquare(p, half) {
  const parts = [];
  let open = null;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]];
    let [from, to] = [0, 1];
    for (const k of [0, 1]) {
      const d = b[k] - a[k];
      if (!d) {
        if (Math.abs(a[k]) > half) to = -1;
        continue;
      }
      const [s, t] = [(-half - a[k]) / d, (half - a[k]) / d];
      [from, to] = [Math.max(from, Math.min(s, t)), Math.min(to, Math.max(s, t))];
    }
    if (to <= from) {
      open = null;
      continue;
    }
    const at = (t) => (t === 0 ? a : t === 1 ? b : [0, 1].map((k) => Math.max(-half, Math.min(half, a[k] + (b[k] - a[k]) * t))));
    if (!open || from > 0) parts.push((open = [at(from)]));
    open.push(at(to));
    if (to < 1) open = null;
  }
  return parts;
}
/** The points of an outline without those that the next one repeats, as the first does if it is told again at the end. */
export const ringOf = (outline) => outline.filter((q, i) => gap(q, outline[(i + 1) % outline.length]) > 0.01);
/** An outline that lies `by` metres further out on every side. A corner reaches three times as far at most. */
export function grown(ring, by) {
  const out = areaOf(ring) > 0 ? 1 : -1,
    sides = ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length],
        l = gap(a, b),
        [u, v] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      return { u, v, q: [a[0] + v * by * out, a[1] - u * by * out] };
    });
  return sides.flatMap((s, i) => {
    const r = sides.at(i - 1),
      a = ring[i],
      turn = r.u * s.v - r.v * s.u,
      ahead = r.u * s.u + r.v * s.v;
    if (ahead > 0 && Math.abs(turn) < 0.2) return [s.q];
    // From the corner to where both sides meet further out.
    const far = by * Math.sqrt(2 / Math.max(1e-9, 1 + ahead));
    if (far > 3 * by) {
      // A pointed corner is cut off `by` metres beyond its tip, and a narrow notch filled as far as that.
      if (turn * out > 0) return [[a[0] + (r.v * out + r.u) * by, a[1] + (r.v - r.u * out) * by], [s.q[0] - s.u * by, s.q[1] - s.v * by]];
      const [x, z] = [s.u - r.u, s.v - r.v],
        l = Math.hypot(x, z);
      return [[a[0] + (x / l) * 3 * by, a[1] + (z / l) * 3 * by]];
    }
    const t = ((s.q[0] - r.q[0]) * s.v - (s.q[1] - r.q[1]) * s.u) / turn;
    return [[r.q[0] + r.u * t, r.q[1] + r.v * t]];
  });
}
/** A rectangle around x, z, turned by `degrees`, `wide` along that direction. */
export function rectangle(x, z, wide, deep, degrees = 0) {
  const a = (degrees * Math.PI) / 180,
    [c, s] = [Math.cos(a), Math.sin(a)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) =>
    [x + (i * wide * c - j * deep * s) / 2, z + (i * wide * s + j * deep * c) / 2]);
}
/** The west, east, north and south end of a list of points. */
export const boxOf = (p) => [0, 1].flatMap((k) => [Math.min(...p.map((q) => q[k])), Math.max(...p.map((q) => q[k]))]);
/** The smallest box around a ring: its middle `at`, the way `u` of its long side, `long` and `short`. */
export function boxAround(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length],
      l = gap(a, b);
    if (l < 0.5) continue;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      s = p.map(([x, z]) => x * u[0] + z * u[1]),
      t = p.map(([x, z]) => -x * u[1] + z * u[0]),
      [s0, s1, t0, t1] = [Math.min(...s), Math.max(...s), Math.min(...t), Math.max(...t)],
      size = (s1 - s0) * (t1 - t0);
    if (best && size >= best.size) continue;
    const [m, n] = [(s0 + s1) / 2, (t0 + t1) / 2],
      at = [m * u[0] - n * u[1], m * u[1] + n * u[0]];
    best = s1 - s0 >= t1 - t0
      ? { size, at, u, long: s1 - s0, short: t1 - t0 }
      : { size, at, u: [-u[1], u[0]], long: t1 - t0, short: s1 - s0 };
  }
  return best;
}
/** Where ab meets cd, as shares of both, or null. */
export function meet(a, b, c, d) {
  const [rx, rz, sx, sz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]],
    turn = rx * sz - rz * sx;
  if (Math.abs(turn) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / turn,
    k = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / turn;
  return t >= -1e-9 && t <= 1 + 1e-9 && k >= -1e-9 && k <= 1 + 1e-9 ? [t, k] : null;
}
/**
 * Cuts a ring in two along the line through `at` in the direction `u`, which may `bend` sideways in
 * its middle by some metres, or run through the points that `bend(from, to)` tells. Of a ring that the line leaves and enters again, the longest chord is
 * taken. Answers with the two `rings` and the `chord`, or null.
 */
export function cut(ring, at, u, bend = 0) {
  const hits = [],
    way = areaOf(ring) > 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length],
      [da, db] = [a, b].map((q) => -(q[0] - at[0]) * u[1] + (q[1] - at[1]) * u[0]);
    if (da >= 0 === db >= 0) return;
    const q = mix(a, b, da / (da - db));
    hits.push({ i, q, s: (q[0] - at[0]) * u[0] + (q[1] - at[1]) * u[1], leaves: da >= 0 !== way });
  });
  // A street that leads through a block to other ground within is two sides of it at the same place: the line leaves
  // the block at one and comes back at the other. Mixed up, both parts would have the same ground.
  hits.sort((a, b) => (Math.abs(a.s - b.s) > 1e-6 ? a.s - b.s : b.leaves - a.leaves));
  let longest = null;
  for (let k = 0; k + 1 < hits.length; k++)
    if (hits[k].leaves || !hits[k + 1].leaves) continue;
    else if (!longest || hits[k + 1].s - hits[k].s > longest[1].s - longest[0].s) longest = [hits[k], hits[k + 1]];
  if (longest) {
    const [from, to] = longest;
    const m = mix(from.q, to.q, 0.5),
      chord = [from.q, ...(typeof bend === "function" ? bend(from.q, to.q) : bend ? [[m[0] - u[1] * bend, m[1] + u[0] * bend]] : []), to.q];
    /** The points of the ring from after one hit to the other one. */
    const between = (p, q) => {
      const out = [];
      for (let i = (p.i + 1) % ring.length; ; i = (i + 1) % ring.length) {
        out.push(ring[i]);
        if (i === q.i) break;
      }
      return out;
    };
    const tidy = (list) => list.filter((q, i) => gap(q, list[(i + 1) % list.length]) > 0.05);
    return {
      chord,
      rings: [tidy([...between(from, to), ...[...chord].reverse()]), tidy([...between(to, from), ...chord])],
    };
  }
  return null;
}
/** Metres between a line and an outline, 0 where the line runs through it. */
export function between(line, ring) {
  const closed = [...ring, ring[0]];
  if (line.some((q) => inside(ring, q))) return 0;
  for (let i = 1; i < line.length; i++) for (let k = 1; k < closed.length; k++) if (meet(line[i - 1], line[i], closed[k - 1], closed[k])) return 0;
  return Math.min(...ring.map((q) => toLine(line, q).d), ...line.map((q) => toLine(closed, q).d));
}
