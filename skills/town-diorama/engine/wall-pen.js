// Draws small boxes beside a wall, in metres along it, before it and up.
const SOLID = -1; // code of the `facade` attribute, see buildingMaterial()

/**
 * `wall` has its start `a` in map units, the directions ux, uz along it and nx, nz out of it, and
 * `foot`, the height in units that the pen counts from. Whoever looks at the wall has u to the left.
 */
export function wallPen(batch, { a, ux, uz, nx, nz, foot }, { unit, vertical }) {
  const at = (along, out, y) => [a[0] + (along * ux + out * nx) / unit, foot + y * vertical, a[1] + (along * uz + out * nz) / unit];
  /** Four corners anticlockwise as seen from outside, as [along, out, y]. */
  function quad(corners, n, color, kind = SOLID) {
    const [first] = corners.map((q) => batch.push(...at(...q), ...n, color, 0, 0, kind));
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const out = [nx, 0, nz], up = [0, 1, 0], left = [ux, 0, uz], right = [-ux, 0, -uz];
  /** A box without a floor or a back. `lean` moves its top away from the wall. */
  function box(s0, s1, o0, o1, y0, y1, color, lid = color, { kind, lean = 0, back = false } = {}) {
    quad([[s1, o1, y0], [s0, o1, y0], [s0, o1 + lean, y1], [s1, o1 + lean, y1]], out, color, kind);
    quad([[s1, o0, y0], [s1, o1, y0], [s1, o1 + lean, y1], [s1, o0 + lean, y1]], left, color, kind);
    quad([[s0, o1, y0], [s0, o0, y0], [s0, o0 + lean, y1], [s0, o1 + lean, y1]], right, color, kind);
    quad([[s1, o1 + lean, y1], [s0, o1 + lean, y1], [s0, o0 + lean, y1], [s1, o0 + lean, y1]], up, lid, kind);
    if (back) quad([[s0, o0, y0], [s1, o0, y0], [s1, o0 + lean, y1], [s0, o0 + lean, y1]], [-nx, 0, -nz], color, kind);
  }
  return { box, quad, at };
}
