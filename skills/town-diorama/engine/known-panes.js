// A single upright face `out` metres before a wall, from `s0` to `s1` along it and `y0` to `y1` above the
// ground, which is what windows, their frames and curtains are made of. `t` is the tool of known-detail.js.
export function pane(t, side, s0, s1, y0, y1, out, color, kind = -1) {
  t.face([[s0, y0], [s1, y0], [s1, y1], [s0, y1]].map(([s, y]) => {
    const [x, z] = t.at(side, s, out);
    return [x, t.up(y), z];
  }), [side.nx, 0, side.nz], color, kind);
}
