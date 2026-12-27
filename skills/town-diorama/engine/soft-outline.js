// The outline of a patch of square cells as somebody would lay it out: the steps of the cells are
// gone, straight borders stay straight and corners are round. For patches that a rule finds cell
// by cell, such as the grass of works-yard.js. Lengths are in cells.

/** Rounds of evening out. One leaves the steps of a slanting border to be seen, three eat corners. */
const ROUNDS = 2;
const SIDES = [[0, -1, 0, 0, 1, 0], [1, 0, 1, 0, 1, 1], [0, 1, 1, 1, 0, 1], [-1, 0, 0, 1, 0, 0]];

/**
 * The loops around the cells for which `on(i, j)` holds within `range`, [i0, i1, j0, j1] with both
 * ends, as lists of points. Holes turn the other way than what is around them. Patches of fewer
 * than `least` cells are left out, holes never are.
 */
export function softOutlines(on, [i0, i1, j0, j1], least = 1) {
  const wide = i1 - i0 + 1,
    deep = j1 - j0 + 1,
    cells = new Uint8Array((wide + 2) * (deep + 2)), // with a free rim
    cell = (i, j) => (j + 1) * (wide + 2) + i + 1,
    starts = new Map(); // sides that begin at a corner, each with the patch on its right hand
  for (let j = 0; j < deep; j++) for (let i = 0; i < wide; i++) cells[cell(i, j)] = on(i + i0, j + j0) ? 1 : 0;
  const corner = (x, y) => y * (wide + 1) + x;
  for (let j = 0; j < deep; j++)
    for (let i = 0; i < wide; i++) {
      if (!cells[cell(i, j)]) continue;
      SIDES.forEach(([di, dj, ax, ay, bx, by], way) => {
        if (cells[cell(i + di, j + dj)]) return;
        const from = corner(i + ax, j + ay),
          side = { from, x: i + ax, y: j + ay, to: corner(i + bx, j + by), way, done: false };
        if (starts.has(from)) starts.get(from).push(side);
        else starts.set(from, [side]);
      });
    }
  const loops = [];
  for (const sides of starts.values())
    for (const first of sides) {
      if (first.done) continue;
      const ring = [];
      for (let side = first; !side.done; ) {
        side.done = true;
        ring.push([side.x, side.y]);
        const next = starts.get(side.to);
        // Where two cells touch at a corner, each keeps to itself.
        side = next.find(({ way }) => way === (side.way + 1) % 4) ?? next[0];
      }
      let area = 0; // in cells, below zero for a hole
      ring.forEach(([x, y], k) => {
        const [u, v] = ring[(k + 1) % ring.length];
        area += (x * v - u * y) / 2;
      });
      if (area > 0 && area < least) continue;
      loops.push(soften(ring).map(([x, y]) => [x + i0, y + j0]));
    }
  return loops;
}

/** A closed ring of steps, evened out. */
function soften(ring) {
  let line = ring.map(([x, y], k) => {
    const [u, v] = ring[(k + 1) % ring.length];
    return [(x + u) / 2, (y + v) / 2];
  });
  for (let round = 0; round < ROUNDS; round++)
    line = line.map(([x, y], k) => {
      const [a, b] = line[(k || line.length) - 1],
        [u, v] = line[(k + 1) % line.length];
      return [(a + 2 * x + u) / 4, (b + 2 * y + v) / 4];
    });
  // Points along a straight border tell nothing.
  return line.filter(([x, y], k) => {
    const [a, b] = line[(k || line.length) - 1],
      [u, v] = line[(k + 1) % line.length];
    return Math.abs((x - a) * (v - b) - (y - b) * (u - a)) > 1e-6;
  });
}
