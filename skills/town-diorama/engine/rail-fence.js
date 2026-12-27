import * as T from "three";

// The low fence that keeps a town off its railway: posts and wires, which one sees the trains through.
// It stands only where people live, work or walk beside the tracks. Along woods and fields a line
// lies open, and at platforms, bridges and streets there is something else in its place.

const PIECE = 3, // metres from post to post
  OFF = 4.9, // from the middle of a track, at the edge of its bed
  NEXT = 8, // metres within which another track runs on the same bed
  TOWN = 24, // metres from the fence to the street or house that it is there for
  LEAST = 4, // pieces of the shortest run
  HIGH = 1.45;
const tone = (hex) => new T.Color(hex),
  C = { post: tone("#6f8178"), wire: tone("#8a9b91") },
  SOLID = -1; // code of the `facade` attribute, see region.js

const foot = (x, z, [ax, az], [bx, bz]) => {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
  return [ax + (bx - ax) * t, az + (bz - az) * t];
};

/**
 * Pure. The pieces of all fences as { a, b, nx, nz }, the direction being that away from the track. `tracks` are those of
 * joinTracks(). `town(x, z)` lists the ways and walls around a place as { p, half (of a street, in metres) }, and
 * `free(x, z, metres)` tells where nothing else stands or passes.
 */
export function planRailFence(tracks, { unit, town, free }) {
  const pieces = [];
  for (const track of tracks)
    for (const side of [-1, 1]) {
      const posts = [];
      let left = 0;
      for (let i = 1; i < track.p.length; i++) {
        const [a, b] = [track.p[i - 1], track.p[i]],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit,
          [ux, uz] = [((b[0] - a[0]) * unit) / l, ((b[1] - a[1]) * unit) / l],
          [nx, nz] = [-uz * side, ux * side];
        for (; left < l; left += PIECE) {
          const [x, z] = [a[0] + (ux * left + nx * OFF) / unit, a[1] + (uz * left + nz * OFF) / unit];
          posts.push({ x, z, nx, nz });
        }
        left -= l;
      }
      const stands = posts.map(({ x, z, nx, nz }) =>
        free(x, z, 0.6) &&
        // The other track of a line has the fence on its own far side.
        tracks.every((o) => o === track || o.p.slice(1).every((q, i) => {
          const [u, v] = foot(x, z, o.p[i], q);
          return Math.hypot(u - x, v - z) * unit > NEXT;
        })) &&
        town(x, z).some(({ p, half = 0 }) => p.slice(1).some((q, i) => {
          const [u, v] = foot(x, z, p[i], q),
            metres = Math.hypot(u - x, v - z) * unit;
          return metres < TOWN + half && metres > half + 0.8 && (u - x) * nx + (v - z) * nz > 0;
        })));
      for (let i = 0; i < posts.length;) {
        let j = i;
        while (j < posts.length && stands[j]) j++;
        if (j - i > LEAST)
          for (let k = i + 1; k < j; k++) pieces.push({ a: [posts[k - 1].x, posts[k - 1].z], b: [posts[k].x, posts[k].z], nx: posts[k].nx, nz: posts[k].nz, last: k === j - 1 });
        i = j + 1;
      }
    }
  return pieces;
}

/** Draws those of the `pieces` that `here(x, z)` accepts into a `batch` of region.js. Returns how many. */
export function addRailFence(batch, pieces, { ground, unit, vertical, compact, here }) {
  const quad = (corners, n, color) => {
    const [first] = corners.map((q) => batch.push(...q, ...n, color, 0, 0, SOLID));
    batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  let count = 0;
  for (const { a, b, nx, nz, last } of pieces) {
    if (!here((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
    count++;
    const at = ([x, z], s, o, y) => [x + (s * -nz + o * nx) / unit, ground(x, z) + y * vertical, z + (s * nx + o * nz) / unit],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      way = Math.sign((b[0] - a[0]) * -nz + (b[1] - a[1]) * nx) || 1,
      along = [((b[0] - a[0]) / l) * way, 0, ((b[1] - a[1]) / l) * way];
    for (const q of last ? [a, b] : [a]) {
      const w = 0.045,
        up = [HIGH + 0.05, HIGH + 0.05];
      quad([at(q, w, w, -0.3), at(q, -w, w, -0.3), at(q, -w, w, up[0]), at(q, w, w, up[0])], [nx, 0, nz], C.post);
      quad([at(q, -w, -w, -0.3), at(q, w, -w, -0.3), at(q, w, -w, up[0]), at(q, -w, -w, up[0])], [-nx, 0, -nz], C.post);
      quad([at(q, w, -w, -0.3), at(q, w, w, -0.3), at(q, w, w, up[0]), at(q, w, -w, up[0])], along, C.post);
      quad([at(q, -w, w, -0.3), at(q, -w, -w, -0.3), at(q, -w, -w, up[0]), at(q, -w, w, up[0])], along.map((v) => -v), C.post);
      quad([at(q, w, w, up[0]), at(q, -w, w, up[0]), at(q, -w, -w, up[0]), at(q, w, -w, up[0])], [0, 1, 0], C.post);
    }
    const [p, q] = way > 0 ? [b, a] : [a, b]; // from right to left for whoever stands before it
    for (const y of compact ? [0.75, HIGH - 0.04] : [0.3, 0.68, 1.06, HIGH - 0.04]) {
      const [low, high] = [y - 0.018, y + 0.018];
      quad([at(p, 0, 0, low), at(q, 0, 0, low), at(q, 0, 0, high), at(p, 0, 0, high)], [nx, 0, nz], C.wire);
      quad([at(q, 0, 0, low), at(p, 0, 0, low), at(p, 0, 0, high), at(q, 0, 0, high)], [-nx, 0, -nz], C.wire);
    }
  }
  return count;
}
