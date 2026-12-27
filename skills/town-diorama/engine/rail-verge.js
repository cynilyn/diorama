// The strip beside a railway that nobody tends: weeds from the edge of the crushed stone up to the first wall,
// street or yard. It has no straight edge, and some gaps. Lengths are in metres unless noted, points in map units.

import { beside } from "./rail-tracks.js";

const FROM = 3.4, // from the middle of a track, below the bed that is painted over it
  EDGE = 4.6, // where it shows
  WIDE = [1.3, 8.6], // of what shows
  STEP = 2.5, // along the track
  PROBE = 1.3, // of ground that has to be free around each point, half of what lies between two of them
  LEAST = 4, // steps of the shortest strip
  NEXT = 9; // within which another track runs on the same bed
export const vergeTone = "#a3a873",
  bedTone = "#84895a"; // of the shaded ground at the foot of a wall, see wall-greens.js

/** Smooth from 0 to 1 and without a visible period, the same for a place whatever is asked. */
const wave = (s) => 0.5 + 0.22 * Math.sin(s / 7.3) + 0.16 * Math.sin(s / 3.1 + 1.7) + 0.12 * Math.sin(s / 17.9 + 4);

/**
 * Pure. { rings, plants }: closed rings to fill, shrubs as [x, z, radius] in units and tufts of grass as [x, z, radius, tone]. `tracks` are those of joinTracks(), and
 * `free(x, z, metres)` tells where the ground belongs to nobody.
 */
export function planVerge(tracks, { unit, free }) {
  const rings = [],
    plants = [];
  const lines = tracks.map(({ p }) => p.slice(1).flatMap((b, i) => {
    const a = p[i],
      n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) * unit) / STEP));
    return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }).concat([p.at(-1)]));
  lines.forEach((line, which) => {
    if (line.length <= LEAST) return;
    const others = lines.filter((o) => o !== line),
      close = (NEXT - 2) / unit;
    for (const side of [-1, 1]) {
      const at = (metres) => beside(line, (side * metres) / unit),
        inner = at(FROM),
        steps = Array.from({ length: 9 }, (_, i) => EDGE + 0.4 + i),
        out = steps.map(at);
      const probed = line.map((_, i) => {
        if (i % 2 && i < line.length - 1) return null; // asked for every other point, as asking takes time
        const [x, z] = out[0][i];
        if (others.some((o) => o.some(([u, v]) => Math.abs(u - x) < close && Math.hypot(u - x, v - z) < close))) return 0;
        const want = EDGE + WIDE[0] + (WIDE[1] - WIDE[0]) * wave(i * STEP + which * 131 + side * 57);
        let k = 0;
        while (k < steps.length && steps[k] <= want + 1 && free(...out[k][i], PROBE)) k++;
        return k && Math.min(want, steps[k - 1]);
      });
      const reach = probed.map((metres, i) => metres ?? (probed[i - 1] && probed[i + 1] ? (probed[i - 1] + probed[i + 1]) / 2 : 0));
      for (let i = 0; i < line.length;) {
        let j = i;
        while (j < line.length && reach[j]) j++;
        if (j - i > LEAST) {
          const outer = [];
          for (let k = i; k < j; k++) {
            // Towards its ends a strip gets narrow, instead of stopping at a straight cut.
            const metres = Math.min(reach[k], EDGE + 0.9 * Math.min(k - i, j - 1 - k));
            const t = (metres - FROM) / (steps[0] - FROM);
            outer.push([0, 1].map((n) => inner[k][n] + (out[0][k][n] - inner[k][n]) * t));
            const chance = (n) => Math.abs((Math.sin(k * 12.9898 + which * 78.233 + side * 37.7 + n * 5.31) * 43758.5453) % 1),
              grow = (off, r, tone) => {
                const s = (off - FROM) / (steps[0] - FROM);
                plants.push([...[0, 1].map((n) => inner[k][n] + (out[0][k][n] - inner[k][n]) * s), r / unit, ...(tone === undefined ? [] : [tone])]);
              };
            const shrub = 0.4 + 0.45 * chance(1),
              room = metres - (EDGE + 0.6); // beyond the fence
            if (room > 2 * shrub && chance(0) < 0.34) grow(EDGE + 0.6 + shrub + (room - 2 * shrub) * chance(2), shrub);
            for (let n = 0; n < 2; n++) if (room > 0.5 && chance(3 + n) < 0.7) grow(EDGE + 0.5 + room * chance(5 + n), 0.3 + 0.3 * chance(7 + n), Math.floor(4 * chance(9 + n)));
          }
          rings.push([...inner.slice(i, j), ...outer.reverse()]);
        }
        i = j + 1;
      }
    }
  });
  return { rings, plants };
}

/** Fills the strips on the ground. `grain(kind)` of land-detail.js works the weeds into them. */
export function paintVerge(ctx, { rings }, grain, tone = vergeTone) {
  if (!rings.length) return;
  ctx.beginPath();
  for (const ring of rings) {
    ring.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.closePath();
  }
  ctx.fillStyle = tone;
  ctx.fill();
  grain("open");
}
