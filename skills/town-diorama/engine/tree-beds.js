import * as T from "three";

// What a tree stands in where the ground is hard: a pit with a stone frame and an iron grate on the
// pavement, a low bed with a stone rim in a yard, a round one with a seat for a large tree, and the edged strips of the hedges between the
// trees of a street. All of it joins the mesh of a chunk. Lengths are in metres.

const SOLID = -1; // code of the `facade` attribute, see region.js
const color = (hex) => new T.Color(hex);
const STONE = color("#b9b2a3"),
  RIM = color("#c9c1b0"),
  GRATE = color("#5b5a55"),
  SLOT = color("#3a3733"),
  SOIL = color("#6d5640"),
  BOARD = color("#a57f55"),
  DARK = color("#57442f");
const PIT = { frame: 0.62, grate: 0.5, soil: 0.27 }, // halves
  BED = { out: 0.95, rim: 0.14, high: 0.2 },
  SEAT = { out: 1.5, wood: 1.12, soil: 1.05, high: 0.42, corners: 12, uneven: 0.35 }, // round, with boards to sit on
  STRIP = { half: 0.42, rim: 0.1, high: 0.14 };
const LIFT = 0.06; // of the frame above the paving, which bends a little
const SHRUB = { each: 0.52, radius: 0.4, tall: 0.92 };
const greens = ["#4a7a3a", "#557f38", "#3f6f3d"].map(color);

const part = (n) => n - Math.floor(n);
const hash = (x, z) => part(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);

/** Metres of ground that seat() takes around a tree. */
export const SEATING = SEAT.out;

/** `level(x, z)` is the height of the ground there, `vertical` a metre of height in units. */
export function createTreeBeds(batch, { unit, vertical, level }) {
  /** A place `s` metres along and `t` across. */
  const at = ({ x, z, ux, uz }, s, t) => [x + (ux * s - uz * t) / unit, z + (uz * s + ux * t) / unit];
  /** A flat face over `outline`, places that go around it either way, `high` metres above the ground. */
  function flat(outline, high, tone) {
    let twice = 0;
    outline.forEach(([a, b], i) => {
      const [c, d] = outline[(i + 1) % outline.length];
      twice += a * d - c * b;
    });
    const ring = (twice > 0 ? outline.toReversed() : outline).map(([u, v]) =>
      batch.push(u, level(u, v) + high * vertical, v, 0, 1, 0, tone, 0, 0, SOLID));
    for (let i = 2; i < ring.length; i++) batch.index.push(ring[0], ring[i - 1], ring[i]);
  }
  /** The outer sides of a block over `outline`, four places with the middle `mid`. */
  function sides(outline, [x, z], high, tone) {
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let [nx, nz] = [(b[1] - a[1]) / l, (a[0] - b[0]) / l],
        [p, q] = [a, b];
      if (nx * (a[0] - x) + nz * (a[1] - z) < 0) [nx, nz, p, q] = [-nx, -nz, b, a];
      const put = ([u, v], h) => batch.push(u, level(u, v) + h * vertical, v, nx, 0, nz, tone, 0, 0, SOLID),
        first = put(p, -0.2);
      put(p, high);
      put(q, high);
      put(q, -0.2);
      batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
  }
  const box = (o, half, wide = half) => [[-half, -wide], [half, -wide], [half, wide], [-half, wide]].map(([s, t]) => at(o, s, t));

  return {
    /** The pit of a tree on a pavement, which runs along ux, uz. */
    pit(tree, simple = false) {
      flat(box(tree, PIT.frame), LIFT, STONE);
      if (simple) return flat(box(tree, PIT.grate), LIFT * 1.7, SOIL);
      flat(box(tree, PIT.grate), LIFT * 1.7, GRATE);
      for (const s of [-1, 1])
        for (const t of [0.2, 0.38]) {
          flat([[-0.44, t - 0.045], [0.44, t - 0.045], [0.44, t + 0.045], [-0.44, t + 0.045]].map(([a, b]) => at(tree, a, s * b)), LIFT * 2.3, SLOT);
        }
      flat(Array.from({ length: 6 }, (_, i) => at(tree, PIT.soil * Math.cos((i * Math.PI) / 3), PIT.soil * Math.sin((i * Math.PI) / 3))), LIFT * 3, DARK);
    },
    /** The low bed of a tree in a yard. */
    bed(tree) {
      const outer = box(tree, BED.out);
      sides(outer, [tree.x, tree.z], BED.high, STONE);
      flat(outer, BED.high, RIM);
      flat(box(tree, BED.out - BED.rim), BED.high + LIFT * 0.7, SOIL);
    },
    /**
     * The round bed of a large tree, with boards on its rim to sit on and low plants for `shrubs`. Returns
     * its radius in metres, or 0 where the ground is too uneven for it.
     */
    seat(tree, shrubs) {
      const round = (r) => Array.from({ length: SEAT.corners }, (_, i) => at(tree, r * Math.cos((2 * Math.PI * i) / SEAT.corners), r * Math.sin((2 * Math.PI * i) / SEAT.corners))),
        outer = round(SEAT.out),
        heights = outer.map(([x, z]) => level(x, z)),
        top = Math.max(...heights) + SEAT.high * vertical,
        n = SEAT.corners;
      if (Math.max(...heights) - Math.min(...heights) > SEAT.uneven * vertical) return 0;
      const put = ([x, z], y, normal, tone) => batch.push(x, y, z, ...normal, tone, 0, 0, SOLID),
        /** A band between two rings of places, seen from above. */
        band = (far, near, y, tone) => {
          const first = [...far, ...near].map((p) => put(p, y, [0, 1, 0], tone))[0];
          for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            batch.index.push(first + i, first + n + i, first + j, first + j, first + n + i, first + n + j);
          }
        };
      outer.forEach((a, i) => {
        const b = outer[(i + 1) % n],
          [nx, nz] = [(a[0] + b[0]) / 2 - tree.x, (a[1] + b[1]) / 2 - tree.z],
          l = Math.hypot(nx, nz),
          normal = [nx / l, 0, nz / l],
          first = put(a, heights[i] - 0.2 * vertical, normal, STONE);
        put(a, top, normal, STONE);
        put(b, top, normal, STONE);
        put(b, heights[(i + 1) % n] - 0.2 * vertical, normal, STONE);
        batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      });
      band(outer, round(SEAT.wood), top, BOARD);
      const soil = round(SEAT.wood).map((p) => put(p, top - 0.03 * vertical, [0, 1, 0], SOIL));
      for (let i = 2; i < n; i++) batch.index.push(soil[0], soil[i], soil[i - 1]);
      const tone = greens[Math.floor(hash(tree.x, tree.z) * greens.length)];
      for (let i = 0; i < 6; i++) {
        const [x, z] = at(tree, 0.72 * Math.cos(i * 1.047 + 0.3), 0.72 * Math.sin(i * 1.047 + 0.3)),
          own = hash(x, z);
        shrubs.push([x, top - 0.05 * vertical, z, (0.26 + 0.12 * own) / unit, tone, own * 6.28, 0.8]);
      }
      return SEAT.out;
    },
    /** A strip with a clipped hedge, whose plants are added to `shrubs` of thicket() in mini-bush.js. */
    strip({ from, to }, shrubs) {
      const l = Math.hypot(to[0] - from[0], to[1] - from[1]),
        o = { x: (from[0] + to[0]) / 2, z: (from[1] + to[1]) / 2, ux: (to[0] - from[0]) / l, uz: (to[1] - from[1]) / l },
        half = (l * unit) / 2,
        outer = box(o, half, STRIP.half);
      sides(outer, [o.x, o.z], STRIP.high, STONE);
      flat(outer, STRIP.high, RIM);
      flat(box(o, half - STRIP.rim, STRIP.half - STRIP.rim), STRIP.high + LIFT * 0.7, SOIL);
      const room = half - STRIP.rim - SHRUB.radius,
        count = Math.floor((2 * room) / SHRUB.each),
        tone = greens[Math.floor(hash(from[0], to[1]) * greens.length)];
      for (let i = 0; i <= count; i++) {
        const [x, z] = at(o, -room + (2 * room * i) / count, 0),
          own = hash(x, z);
        shrubs.push([x, level(x, z) + STRIP.high * vertical, z, (SHRUB.radius * (0.94 + 0.12 * own)) / unit, tone, own * 6.28, SHRUB.tall]);
      }
    },
  };
}
