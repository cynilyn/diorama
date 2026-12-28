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
    const i0 = Math.floor(x0 / cell), i1 = Math.floor(x1 / cell),
      j0 = Math.floor(z0 / cell), j1 = Math.floor(z1 / cell),
      found = [];
    // Most ask for a place or little more. A cell has its items once and in their order.
    if (i0 === i1 && j0 === j1) {
      const known = cells.get(key(i0, j0));
      if (known)
        for (let k = 0; k < known.length; k++) {
          const item = list[known[k]],
            b = item.box;
          if (b[0] <= x1 && b[1] >= x0 && b[2] <= z1 && b[3] >= z0) found.push(item);
        }
      return found;
    }
    turn++;
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const known = cells.get(key(i, j));
        if (!known) continue;
        for (let k = 0; k < known.length; k++) {
          const n = known[k];
          if (seen[n] === turn) continue;
          seen[n] = turn;
          const b = list[n].box;
          if (b[0] <= x1 && b[1] >= x0 && b[2] <= z1 && b[3] >= z0) found.push(n);
        }
      }
    if (found.length > 1) found.sort((a, b) => a - b);
    for (let k = 0; k < found.length; k++) found[k] = list[found[k]];
    return found;
  };
}

const NONE = [];
/**
 * `around(x, z)` lists the items whose place, `at(item)` as [x, z], lies in the same square of `size` or in one of the
 * eight beside it: all that are closer than `size`, and some that are not. The list is the one of the index, so it is only to be read.
 */
export function indexPlaces(list, size, at) {
  const cells = new Map();
  for (const item of list) {
    const [x, z] = at(item),
      [i, j] = [Math.floor(x / size), Math.floor(z / size)];
    for (let u = i - 1; u <= i + 1; u++)
      for (let v = j - 1; v <= j + 1; v++) {
        const known = cells.get(key(u, v));
        if (known) known.push(item);
        else cells.set(key(u, v), [item]);
      }
  }
  return (x, z) => cells.get(key(Math.floor(x / size), Math.floor(z / size))) ?? NONE;
}
