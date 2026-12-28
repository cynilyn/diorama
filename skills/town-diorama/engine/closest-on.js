/** The point of a line that is closest to x, z. */
export function closestOn(p, x, z) {
  let best = p[0],
    least = Infinity;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1][0],
      b = p[i - 1][1],
      c = p[i][0],
      d = p[i][1],
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))),
      u = a + (c - a) * t,
      v = b + (d - b) * t;
    if (Math.abs(u - x) >= least || Math.abs(v - z) >= least) continue;
    const far = Math.hypot(u - x, v - z);
    if (far >= least) continue;
    best = [u, v];
    least = far;
  }
  return best;
}
