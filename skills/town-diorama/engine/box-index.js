// Finds what lies near a place without a look at everything on the map.

/** Whether a place lies further than `reach` from a box, and so from all that the box holds. */
export const beyond = ([x0, x1, z0, z1], [x, z], reach) =>
  x < x0 - reach || x > x1 + reach || z < z0 - reach || z > z1 + reach;

const key = (i, j) => (i + 2048) * 8192 + j + 2048;

/**
 * `near(box)` lists the items of `list` whose own `box` meets it, in the order of the list. Boxes are
 * x0, x1, z0, z1 in map units, and `cell` is about the size of a common one. An item may shrink afterwards.
 * Whoever asks looks at each of them closely, and some ask a million times while a town opens. So nothing
 * else from the same cell is among them.
 */
export function indexBoxes(list, cell = 1) {
  const cells = new Map(),
    seen = new Uint32Array(list.length);
  let turn = 0;
  list.forEach(({ box: [x0, x1, z0, z1] }, n) => {
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++)
      for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
        const k = key(i, j),
          known = cells.get(k);
        if (known) known.push(n);
        else cells.set(k, [n]);
      }
  });
  return function near([x0, x1, z0, z1]) {
    const found = [];
    turn++;
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++)
      for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) {
        const known = cells.get(key(i, j));
        if (!known) continue;
        for (const n of known)
          if (seen[n] !== turn) {
            seen[n] = turn;
            const b = list[n].box;
            if (b[0] <= x1 && b[1] >= x0 && b[2] <= z1 && b[3] >= z0) found.push(n);
          }
      }
    return found.length > 1 ? found.sort((a, b) => a - b).map((n) => list[n]) : found.map((n) => list[n]);
  };
}
