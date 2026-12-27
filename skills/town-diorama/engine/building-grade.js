// Seats an ordinary building of the regional map on the triangles of the terrain. Its
// corners alone miss a dip below a long wall and a hilltop under a wide roof.
// Pure arithmetic without three.js, run once for each building that is drawn.

/** Units that a wall reaches into the ground, and that a roof stays above it. */
export const EMBED = 0.02;

// What a wall knows of the slope, packed for the shader of region-facades.js into 16 bits:
// role (2) + shop (1) + rise in decimetres (9) + bare in metres, for a shop in halves (4).
const RISE_MOST = 511,
  BARE_MOST = 15;
/** Metres per step of `bare`. The shader has the same two. */
const bareStep = (shop) => (shop ? 0.5 : 1);
/** `rise` is in metres from the foot to the lowest storey, `bare` see bareBelow(). */
export const packWall = ({ role = 0, shop = false, rise = 0, bare = 0 }) =>
  role +
  (shop ? 4 : 0) +
  8 * Math.max(0, Math.min(RISE_MOST, Math.round(rise * 10))) +
  4096 * Math.max(0, Math.min(BARE_MOST, Math.round(bare / bareStep(shop))));

/**
 * Metres that the wall from a to b stands clear below `crest`, the highest ground around
 * its building, on which the lowest storey of the building stands. The wall has room there
 * for more storeys, clear of the ground along all of its length. The `shop`s of a wall go
 * down to its own street instead, to less than a doorstep above or below it.
 */
export function bareBelow(a, b, crest, { ground, land, vertical, shop = false }) {
  const [from, to] = [ground(...a), ground(...b)],
    middle = (from + to) / 2;
  let high = Math.max(from, to);
  if (land) alongWall(a, b, land, (y) => (high = Math.max(high, y)));
  const step = bareStep(shop),
    clear = shop
      ? (crest - Math.max(middle, high - 0.5 * vertical)) / vertical + 0.25
      : (crest - high) / vertical - 0.3;
  return step * Math.max(0, Math.min(BARE_MOST, Math.floor(clear / step)));
}

/** Calls `visit` with the height of the ground at each of its bends below a wall. */
function alongWall([ax, az], [bx, bz], { x0, z0, spacing, ground }, visit) {
  const u = (ax - x0) / spacing,
    v = (az - z0) / spacing,
    du = (bx - x0) / spacing - u,
    dv = (bz - z0) / spacing - v;
  // The ground bends where a wall crosses a column, a row or a diagonal, and nowhere
  // else. Most walls are shorter than a cell and cross none of them.
  for (let line = 0; line < 3; line++) {
    const from = line === 0 ? u : line === 1 ? v : u + v,
      run = line === 0 ? du : line === 1 ? dv : du + dv;
    const last = Math.max(from, from + run);
    for (let k = Math.ceil(Math.min(from, from + run)); k <= last; k++) {
      const t = (k - from) / run;
      // Not a corner, nor a wall along the line.
      if (t > 0 && t < 1) visit(ground(ax + (bx - ax) * t, az + (bz - az) * t));
    }
  }
}

function inside(p, x, z) {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      odd = !odd;
  return odd;
}

/**
 * Foot and top of the walls around the outline `p`, all in map units. `low` and `high`
 * are the ground at its lowest and highest corner, and `height` that of the building.
 * The land is { x0, z0, spacing, ground }: a grid whose cells are split along the
 * diagonal on which column + row is whole, with ground(x, z) linear on each triangle.
 *
 * The foot is EMBED below the lowest corner and the top `height` above the highest, as
 * region-facades.js has them. They only move where the ground would show below a wall or
 * come through the roof. `sunk` is how far the foot went down for that, mostly 0, and
 * `crest` the highest ground along the walls, on which the lowest storey stands.
 */
export function seatBuilding(p, low, high, height, land) {
  const { x0, z0, spacing, ground } = land;
  const usual = low - EMBED;
  let dip = low,
    crest = high,
    top = high + height,
    west = Infinity,
    east = -Infinity,
    north = Infinity,
    south = -Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const u = (p[i][0] - x0) / spacing,
      v = (p[i][1] - z0) / spacing;
    west = Math.min(west, u);
    east = Math.max(east, u);
    north = Math.min(north, v);
    south = Math.max(south, v);
    alongWall(p[j], p[i], land, (y) => {
      dip = Math.min(dip, y);
      crest = Math.max(crest, y);
      top = Math.max(top, y + EMBED);
    });
  }
  // Within the walls the ground is highest at a point of the grid.
  for (let j = Math.ceil(north); j <= south; j++)
    for (let i = Math.ceil(west); i <= east; i++) {
      const x = x0 + i * spacing,
        z = z0 + j * spacing,
        y = ground(x, z) + EMBED;
      if (y > top && inside(p, x, z)) top = y;
    }
  const foot = dip < usual ? dip - EMBED : usual;
  return { foot, top, crest, sunk: usual - foot };
}
