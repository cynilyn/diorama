// Gullies and ribs in the steep sides of the Alps, which engine/crags.js paints as rock. A plan tells a mountain as
// one smooth swell, and as rock that is a cone from the lathe. Water has cut into it here. Nothing is ever raised,
// and nothing is cut close to streets, paths, brooks, houses, cable cars and pylons.
import { curve, inside, randomizer, toLine } from "./geometry.mjs";
import { barriersOf } from "./settle.mjs";

const STEP = 4, // metres of the grid
  STEEP = [0.75, 1.25], // metres up for each metre aside: from where on the ground is cut, and where it is cut most
  CUTS = [[54, 13], [23, 6], [11, 2.2]], // metres from one gully to the next, and how deep they are
  SUMMIT = { reach: 7, from: 0.16, all: 0.5 }, // steps around a place, and how far it stands above what is that far from it, for each metre: from where on it is a summit or a crest, which is cut as well
  MOST = 2.4, // times as deep on a wall, where a cut of some metres is hardly seen
  CALM = 14, // metres from a street, a brook, a house or the end of a wood in which they begin
  BESIDE = { rise: 0.3, far: 40, fall: 2 }, // the ground beside a brook or a path stays above it by so much for each metre aside, or the brook would run on a dam. From so many metres on that ends, by so much for each metre
  LOW = 2; // metres above the sea that stay
const CUT = Symbol("cut"); // on a plan that has its gullies already

/** Whether a plan lies in the high mountains, as it has chalets. */
export function isAlpine({ theme, size, zoneAt }) {
  if (theme !== "european") return false;
  for (let x = 6 - size / 2; x < size / 2; x += 12) for (let z = 6 - size / 2; z < size / 2; z += 12) if (zoneAt([x, z]) === "chalet") return true;
  return false;
}

const soft = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** From 0 to 1, with sharp crests at 0 and round beds at 1, by a net of so many metres. */
function gulliesOf(seed, wave) {
  const cells = new Map(),
    at = (i, k) => {
      const key = `${i} ${k}`;
      if (!cells.has(key)) cells.set(key, 2 * randomizer(seed * 6271 + i * 92821 + k * 689287)() - 1);
      return cells.get(key);
    };
  return ([x, z]) => {
    const [i, k] = [x, z].map((m) => Math.floor(m / wave)),
      [u, v] = [soft(x / wave - i), soft(z / wave - k)];
    return Math.min(1, 1.7 * Math.abs((at(i, k) * (1 - u) + at(i + 1, k) * u) * (1 - v) + (at(i, k + 1) * (1 - u) + at(i + 1, k + 1) * u) * v));
  };
}

/** Metres from each place of a grid to the closest one that is not `open`, no more than `most`. */
function apart(open, n, most) {
  const far = Float64Array.from(open, (is) => (is ? most : 0)),
    pass = (from, to, by) => {
      for (let k = from; k !== to; k += by) for (let i = from; i !== to; i += by) {
        const m = k * n + i;
        for (const [a, b] of [[-by, 0], [0, -by], [-by, -by], [by, -by]]) if (i + a >= 0 && i + a < n && k + b >= 0 && k + b < n) far[m] = Math.min(far[m], far[m + b * n + a] + STEP * Math.hypot(a, b));
      }
    };
  pass(0, n, 1);
  pass(n - 1, -1, -1);
  return far;
}

/** The plan with a `height()` that is cut by gullies wherever it is steep, if it lies in the Alps. */
export function withCrags(plan) {
  if (plan[CUT] || !isAlpine(plan)) return plan;
  const { height, size, zoneAt } = plan,
    half = size / 2,
    n = Math.ceil(size / STEP) + 1,
    place = (i, k) => [i * STEP - half, k * STEP - half],
    own = Float64Array.from({ length: n * n }, (_, m) => height(place(m % n, Math.floor(m / n))));
  if (!own.every(Number.isFinite)) return plan; // told as a mistake where the ground is made
  const { lines, rings: closed } = barriersOf(plan),
    beside = [...lines, ...plan.paths.map((p) => ({ p: curve(p), room: 3 }))],
    firm = [...plan.cableCars, ...plan.powerLines].map(({ p }) => ({ p, room: 6 })),
    // Most lines of a large town are far from any one place, and their boxes tell so at once.
    boxes = new Map([...beside, ...firm].map(({ p }) => [p, [0, 1].flatMap((k) => [Math.min(...p.map((o) => o[k])), Math.max(...p.map((o) => o[k]))])])),
    near = (list, q, metres) => list.filter(({ p }) => { const [x0, x1, z0, z1] = boxes.get(p); return q[0] > x0 - metres && q[0] < x1 + metres && q[1] > z0 - metres && q[1] < z1 + metres; }),
    fromEnd = apart(own.map((_, m) => (["wood", "meadow"].includes(zoneAt(place(m % n, Math.floor(m / n)))) ? 1 : 0)), n, CALM),
    // Beyond the edge of the town the ground goes on as it comes, or a crest that runs there would end in a step before it.
    along = (m, i, by) => {
      const to = (j) => own[m + (j - i) * by],
        end = (j) => (j < 0 ? 2 * to(0) - to(-j) : j > n - 1 ? 2 * to(n - 1) - to(2 * n - 2 - j) : to(j));
      return end(i - SUMMIT.reach) + end(i + SUMMIT.reach);
    },
    cuts = CUTS.map(([wave, deep], i) => [gulliesOf(plan.seed + i, wave), deep]),
    less = new Float64Array(n * n);
  let any = false;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const m = k * n + i,
      [a, b, c, d] = [[Math.max(0, i - 2), k], [Math.min(n - 1, i + 2), k], [i, Math.max(0, k - 2)], [i, Math.min(n - 1, k + 2)]],
      steep = Math.hypot((own[b[1] * n + b[0]] - own[a[1] * n + a[0]]) / (b[0] - a[0]), (own[d[1] * n + d[0]] - own[c[1] * n + c[0]]) / (d[1] - c[1])) / STEP,
      q = place(i, k),
      above = (own[m] - (along(m, i, 1) + along(m, k, n)) / 4) / (SUMMIT.reach * STEP),
      share = Math.max(soft((steep - STEEP[0]) / (STEEP[1] - STEEP[0])), soft((above - SUMMIT.from) / (SUMMIT.all - SUMMIT.from)));
    if (share <= 0 || !fromEnd[m]) continue;
    // What is kept lies between the places of the grid, so that those right beside it are not cut either.
    const about = near(beside, q, 3 * BESIDE.far).map(({ p, room }) => ({ ...toLine(p, q), room })),
      clear = Math.min(CALM, ...about.map(({ d, room }) => d - room), ...near(firm, q, 2 * CALM).map(({ p, room }) => toLine(p, q).d - room), ...closed.map((ring) => (inside(ring, q) ? 0 : toLine(ring, q, true).d - STEP * Math.SQRT2)));
    if (clear <= 0) continue;
    const deep = cuts.reduce((sum, [gully, metres]) => sum + metres * gully(q), 0) * Math.min(MOST, Math.max(1, steep)) * share * soft(clear / CALM) * soft(fromEnd[m] / CALM);
    let floor = LOW;
    for (const { d, at } of about) if (d < 3 * BESIDE.far) floor = Math.max(floor, height(at) + BESIDE.rise * Math.min(d, BESIDE.far) - BESIDE.fall * Math.max(0, d - BESIDE.far));
    less[m] = Math.max(0, Math.min(deep, own[m] - floor));
    any ||= less[m] > 0.3;
  }
  if (!any) return plan;
  return {
    ...plan,
    [CUT]: true,
    height(q) {
      const [x, z] = q.map((m) => Math.min(n - 1.001, Math.max(0, (m + half) / STEP))),
        [i, k] = [x, z].map(Math.floor),
        [u, v] = [x - i, z - k],
        m = k * n + i;
      return height(q) - ((less[m] * (1 - u) + less[m + 1] * u) * (1 - v) + (less[m + n] * (1 - u) + less[m + n + 1] * u) * v);
    },
  };
}
