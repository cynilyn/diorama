/** The point of a line that is closest to x, z. */
export function closestOn(p, x, z) {
  let [best, least] = [p[0], Infinity];
  for (let i = 1; i < p.length; i++) {
    const [[a, b], [c, d]] = [p[i - 1], p[i]],
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))),
      q = [a + (c - a) * t, b + (d - b) * t],
      far = Math.hypot(q[0] - x, q[1] - z);
    if (far < least) [best, least] = [q, far];
  }
  return best;
}
