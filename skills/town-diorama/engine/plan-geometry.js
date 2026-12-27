// Outlines and turned rectangles in the plan, in map units: a plot has its centre x and z, the
// direction (c, s) of its long side, and half extents a and b.

export function odd(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (
      ring[i][1] > z !== ring[j][1] > z &&
      x <
        ((ring[j][0] - ring[i][0]) * (z - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]
    )
      inside = !inside;
  return inside;
}
export function sizeOf(ring) {
  let sum = 0;
  const [ox, oz] = ring[0];
  ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length];
    sum += (x - ox) * (v - oz) - (u - ox) * (z - oz);
  });
  return Math.abs(sum / 2);
}
/** Whether a segment comes within `margin` of a plot. */
export function meets(plot, x0, z0, x1, z1, margin) {
  const { x, z, c, s } = plot,
    a = plot.a + margin,
    b = plot.b + margin;
  const u = (x0 - x) * c + (z0 - z) * s,
    v = (z0 - z) * c - (x0 - x) * s;
  const du = (x1 - x) * c + (z1 - z) * s - u,
    dv = (z1 - z) * c - (x1 - x) * s - v;
  let from = 0,
    to = 1;
  for (let side = 0; side < 4; side++) {
    const d = side === 0 ? -du : side === 1 ? du : side === 2 ? -dv : dv;
    const room = side === 0 ? u + a : side === 1 ? a - u : side === 2 ? v + b : b - v;
    if (d === 0) {
      if (room < 0) return false;
    } else if (d < 0) from = Math.max(from, room / d);
    else to = Math.min(to, room / d);
    if (from > to) return false;
  }
  return true;
}
export function crosses(plot, ring, margin = 0) {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (meets(plot, ring[j][0], ring[j][1], ring[i][0], ring[i][1], margin)) return true;
  return false;
}
/** Smallest turned rectangle around an outline, with its long side first. */
export function wrap(ring) {
  let best = null,
    least = Infinity;
  ring.forEach(([x, z], i) => {
    const [p, q] = ring[(i + 1) % ring.length],
      l = Math.hypot(p - x, q - z);
    if (l < 1e-6) return;
    const c = (p - x) / l,
      s = (q - z) / l;
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const [g, h] of ring) {
      const u = g * c + h * s,
        v = h * c - g * s;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const a = (u1 - u0) / 2,
      b = (v1 - v0) / 2;
    if (a * b >= least) return;
    least = a * b;
    const u = (u0 + u1) / 2,
      v = (v0 + v1) / 2;
    const at = { x: u * c - v * s, z: u * s + v * c };
    best = a >= b ? { ...at, c, s, a, b } : { ...at, c: -s, s: c, a: b, b: a };
  });
  return best;
}
const shrink = (plot, k) => ({ ...plot, a: plot.a * k, b: plot.b * k });
export function inscribe(plot, ring) {
  for (let k = 0.98; k > 0.6; k -= 0.06) {
    const smaller = shrink(plot, k);
    if (odd(ring, plot.x, plot.z) && !crosses(smaller, ring)) return smaller;
  }
  return null;
}

export const arc = (u, v, r, from, to, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / n;
    return [u + Math.cos(t) * r, v + Math.sin(t) * r];
  });
/** The outline of a running track. */
export const stadium = (length, width, n) => {
  const r = width / 2,
    h = Math.max(0.01, length / 2 - r);
  return [
    ...arc(h, 0, r, -Math.PI / 2, Math.PI / 2, n),
    ...arc(-h, 0, r, Math.PI / 2, (3 * Math.PI) / 2, n),
  ];
};
