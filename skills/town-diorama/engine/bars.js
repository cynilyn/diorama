// Slim things that stand in the open: poles, struts and legs. Each is a bar between two points. `batch` is a Prisms of region.js, points are [x, y, z] in map units.

/**
 * A bar of three or more `sides` from `a` to `b`, `wide` units across and `slim` times as much at its
 * end. Without `caps` its ends stay open, as they are hidden or too small to see. "end" closes the
 * last one only.
 */
export function addBar(batch, a, b, wide, tone, { slim = 1, caps = false, sides = 4 } = {}) {
  const d = [0, 1, 2].map((k) => b[k] - a[k]),
    l = Math.hypot(...d) || 1,
    [x, y, z] = d.map((n) => n / l);
  // Two directions across: level where there is one, and square to that.
  const flat = Math.hypot(x, z),
    p = flat > 1e-3 ? [-z / flat, 0, x / flat] : [1, 0, 0],
    q = [y * p[2] - z * p[1], z * p[0] - x * p[2], x * p[1] - y * p[0]];
  const corner = (at, half, [s, t]) => [0, 1, 2].map((k) => at[k] + (p[k] * s + q[k] * t) * half);
  const around = Array.from({ length: sides }, (_, i) => {
      const turn = ((2 * i - 1) * Math.PI) / sides - Math.PI / 2,
        r = 1 / Math.cos(Math.PI / sides);
      return [Math.cos(turn) * r, Math.sin(turn) * r];
    }),
    [low, high] = [around.map((o) => corner(a, wide / 2, o)), around.map((o) => corner(b, (wide * slim) / 2, o))];
  const face = (list, n) => {
    const k = list.map((v) => batch.push(...v, ...n, tone, 0, 0, -1))[0];
    for (let i = 2; i < list.length; i++) batch.index.push(k, k + i - 1, k + i);
  };
  around.forEach(([s, t], i) => {
    const [u, v] = around[(i + 1) % sides],
      m = [(s + u) / 2, (t + v) / 2],
      n = [0, 1, 2].map((k) => p[k] * m[0] + q[k] * m[1]);
    face([low[i], low[(i + 1) % sides], high[(i + 1) % sides], high[i]], n);
  });
  if (!caps) return;
  face([...high], [x, y, z]);
  if (caps !== "end") face([...low].reverse(), [-x, -y, -z]);
}

/** An upright pole of `sides` faces with a radius of its own at each of its `rings`, [y, radius, tone]. `code` is that of the facade, as of windows that shine at night. */
export function addTurned(batch, x, z, rings, sides, code = -1) {
  const ring = Array.from({ length: sides + 1 }, (_, i) => {
    const a = (i / sides) * 2 * Math.PI;
    return [Math.cos(a), Math.sin(a)];
  });
  for (let r = 1; r < rings.length; r++) {
    const [y0, r0] = rings[r - 1],
      [y1, r1, tone] = rings[r],
      l = Math.hypot(y1 - y0, r0 - r1) || 1,
      [out, up] = [(y1 - y0) / l, (r0 - r1) / l];
    const rows = ring.map(([c, s]) => [[y0, r0], [y1, r1]].map(([y, radius]) =>
      batch.push(x + c * radius, y, z + s * radius, c * out, up, s * out, tone, 0, 0, code)));
    for (let i = 0; i < sides; i++) {
      const [[a, b], [c, d]] = [rows[i], rows[i + 1]];
      batch.index.push(a, b, d, a, d, c);
    }
  }
}
