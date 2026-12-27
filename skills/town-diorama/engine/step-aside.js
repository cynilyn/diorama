// Those who stroll along a street step aside for who comes from a crossing or waits there. Both ways are
// planned on their own, see strolls.js and moving-town.js, and meet where a crossing ends.

/** Metres between the middles of two people who pass each other, and from which one begins to step aside. */
export const APART = 0.66;
const AHEAD = 2.4,
  CELL = 3, // more than AHEAD
  HASTE = 3.5; // how fast somebody gives way, per second
const key = (i, j) => i * 65536 + j,
  cell = (n) => Math.floor(n / CELL);

/** Sorts people into cells. `others` are [x, z, ux, uz, metres per second] in metres of the map. */
export function gather(others) {
  const cells = new Map();
  for (const o of others) {
    const k = key(cell(o[0]), cell(o[1]));
    if (cells.has(k)) cells.get(k).push(o);
    else cells.set(k, [o]);
  }
  return cells;
}

/**
 * Pure. How far somebody at x, z should stand beside their way, as [dx, dz] in metres, who heads along ux, uz with `pace`.
 * They step across the line on which the two come closer, to the side on which they pass anyway. `room(right)`
 * tells from 0 to 1 whether there is room to their right or left.
 */
export function yieldTo(cells, x, z, ux, uz, pace, room) {
  let [dx, dz] = [0, 0];
  for (let i = cell(x) - 1; i <= cell(x) + 1; i++)
    for (let j = cell(z) - 1; j <= cell(z) + 1; j++)
      for (const [a, b, vx, vz, v] of cells.get(key(i, j)) ?? []) {
        const [px, pz] = [x - a, z - b];
        if (px * px + pz * pz > AHEAD * AHEAD) continue;
        let [rx, rz] = [ux * pace - vx * v, uz * pace - vz * v],
          l = Math.hypot(rx, rz);
        if (l < 0.2) [rx, rz, l] = [ux, uz, 1]; // side by side, as fast as each other
        rx /= l;
        rz /= l;
        const along = px * rx + pz * rz,
          miss = pz * rx - px * rz, // above 0 if this one passes on the right of the other
          near = 1 - (along / AHEAD) ** 2;
        if (Math.abs(miss) >= APART || near <= 0) continue;
        let way = miss >= 0 ? 1 : -1;
        // Whether that step leads to the right of where they are heading.
        const right = (rx * ux + rz * uz) * way > 0;
        let free = room(right);
        if (free < 0.3 && room(!right) > free) [way, free] = [-way, room(!right)];
        const step = (APART - miss * way) * near * near * Math.max(0.15, free);
        dx += -rz * way * step;
        dz += rx * way * step;
      }
  const l = Math.hypot(dx, dz);
  return l > APART ? [(dx / l) * APART, (dz / l) * APART] : [dx, dz];
}

/** Brings the step `now` of somebody, [dx, dz], closer to the one that they should take, after some seconds. */
export function easeAside(now, [dx, dz], seconds) {
  const k = seconds > 0 && seconds < 1 ? 1 - Math.exp(-HASTE * seconds) : seconds ? 1 : 0;
  now[0] += (dx - now[0]) * k;
  now[1] += (dz - now[1]) * k;
  return now;
}
