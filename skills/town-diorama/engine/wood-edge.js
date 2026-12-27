// How the floor of a wood ends. A plan has it as an outline with straight sides, up to hundreds
// of metres long, and bushes do not grow along a ruler. So the outline is bent by some metres.
// Every place moves by itself, whatever outline it belongs to: two woods that touch, such as
// those that a map tile cuts, still do.

const UNIT = 150, // metres
  STEP = 3.5; // metres between two points of an outline
/** Waves of an edge: metres across, and how far they push it at most. */
export const WAVES = [[27, 4.6], [9, 2.2]];
/** Bushes along the edge: metres across, metres from one to the next, and how dense. */
const FRINGE = [[10.5, 17.3, 0.34], [7, 9.7, 0.42], [4.4, 5.9, 0.5], [2.6, 7.1, 0.6]];

const hash = (i, j, k) => {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
};
const ease = (t) => t * t * (3 - 2 * t);
/** Smooth noise from -1 to 1 with one value for every whole number. */
function wave(x, z, k) {
  const [i, j] = [Math.floor(x), Math.floor(z)],
    [u, v] = [ease(x - i), ease(z - j)];
  const row = (n) => hash(i, n, k) + (hash(i + 1, n, k) - hash(i, n, k)) * u;
  return row(j) + (row(j + 1) - row(j)) * v;
}
const BAYS = { across: 30, deep: 21, share: 0.06, step: 4 }; // metres from one to the next, how far they reach into the wood, how much more than half of its edge has one, and metres between two looks at it
/**
 * The bays in the tree line of a wood as { x, z, r }, circles around places on its outline in units. Trees do not
 * stand in line at the border of a parcel: they come out to it here and there, and between them are bushes and young ones.
 */
export function baysOf(rings) {
  return rings.flatMap((ring) => ring.flatMap((a, i) => {
    const b = ring[(i + 1) % ring.length],
      n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT) / BAYS.step));
    return Array.from({ length: n }, (_, k) => {
      const [x, z] = [0, 1].map((m) => a[m] + ((b[m] - a[m]) * k) / n);
      return { x, z, r: (Math.max(0, wave((x * UNIT) / BAYS.across, (z * UNIT) / BAYS.across, 7) + BAYS.share) * BAYS.deep) / UNIT };
    }).filter(({ r }) => r * UNIT > 2);
  }));
}
/** Where a place on the outline of a wood is drawn, in units. */
export function strayed([x, z]) {
  let [u, v] = [x, z];
  WAVES.forEach(([across, most], k) => {
    const [a, b] = [(x * UNIT) / across, (z * UNIT) / across];
    u += (wave(a, b, 2 * k) * most) / UNIT;
    v += (wave(a, b, 2 * k + 1) * most) / UNIT;
  });
  return [u, v];
}

const PIECE = 40; // points of an outline that are painted or left out together
const known = new WeakMap(),
  cut = new WeakMap();
/** The `rings` of a wood as they are painted. */
export function roughEdge(rings) {
  if (!known.has(rings))
    known.set(rings, rings.map((ring) => ring.flatMap((a, i) => {
      const b = ring[(i + 1) % ring.length],
        n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT) / STEP));
      return Array.from({ length: n }, (_, k) => strayed([0, 1].map((m) => a[m] + ((b[m] - a[m]) * k) / n)));
    })));
  return known.get(rings);
}

/** The outlines as { p, box }. Wherever a painting ends, the bushes stand in the same places. */
function piecesOf(rings) {
  if (!cut.has(rings))
    cut.set(rings, roughEdge(rings).flatMap((ring) =>
      Array.from({ length: Math.ceil(ring.length / PIECE) }, (_, i) => {
        const p = ring.slice(i * PIECE, (i + 1) * PIECE + 1);
        if (p.length <= PIECE) p.push(ring[0]);
        const [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
        return { p, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
      })));
  return cut.get(rings);
}

/**
 * Bushes along the edges of `woods` in a `rect` of the map, half of each beyond the edge. They
 * come before any of the woods is painted, and stay off the `built` areas: a bush that reaches over
 * a street lay on the paving there, cut off by the kerb.
 */
export function paintFringe(ctx, woods, tone, [x, z, w, d], built = []) {
  const far = FRINGE[0][0] / UNIT;
  const pieces = woods.flatMap(({ rings }) => piecesOf(rings)).filter(({ box: b }) =>
    b[0] < x + w + far && b[1] > x - far && b[2] < z + d + far && b[3] > z - far);
  if (!pieces.length) return;
  ctx.save();
  for (const { rings } of built) {
    ctx.beginPath();
    ctx.rect(x - far, z - far, w + 2 * far, d + 2 * far);
    for (const ring of rings) {
      ring.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
      ctx.closePath();
    }
    ctx.clip("evenodd");
  }
  ctx.lineCap = "round"; // dashes without a length are dots
  ctx.strokeStyle = tone;
  for (const [metres, apart, alpha] of FRINGE) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = metres / UNIT;
    ctx.setLineDash([0, apart / UNIT]);
    ctx.beginPath();
    for (const { p } of pieces) p.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
    ctx.stroke();
  }
  ctx.restore();
}
