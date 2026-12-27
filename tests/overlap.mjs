/** The ground that an outline shares with a convex one, in the square of their unit. For tests: what meets() of the engine tells is held against it. */
export function shared(p, convex) {
  const area = (ring) => ring.reduce((sum, [x, z], i) => sum + (x * ring[(i + 1) % ring.length][1] - z * ring[(i + 1) % ring.length][0]) / 2, 0),
    way = Math.sign(area(convex));
  let left = p;
  convex.forEach((a, i) => {
    const b = convex[(i + 1) % convex.length],
      side = (q) => way * ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]));
    left = left.flatMap((q, k) => {
      const r = left[(k + 1) % left.length],
        [d, e] = [side(q), side(r)],
        t = d / (d - e);
      return [...(d >= 0 ? [q] : []), ...(d >= 0 !== e >= 0 ? [[q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]] : [])];
    });
  });
  return Math.abs(area(left));
}
