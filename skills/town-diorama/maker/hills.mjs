// Woods that rise like hills. Whoever writes a plan draws a wood at the edge of the town and gives it a
// gentle swell, or none, and from above that is a flat patch of trees with straight sides. In this country
// a wood behind a town climbs from its first tree, so the ground below it is raised to that, and no more:
// a hill that the plan has shaped itself stays as it is, with its terraces and the paths laid around it.
// An old European town lies in open country, and its woods stay on the ground that the plan tells.
import { along, curve, inside, lengthOf, randomizer, toLine } from "./geometry.mjs";
import { barriersOf } from "./settle.mjs";

const STEP = 6, // metres of the grid
  FOOT = 3, // metres from the edge of the wood in which it stays level
  SLOPE = 0.62, // at its foot, 32 degrees
  HIGH = 105, // metres that it would come to in the end
  EASE = 14, // metres in which it begins
  STEEPEST = 1, // metres that it climbs on each metre at most, ridges and all: 45 degrees
  RIDGES = [[88, 0.42], [46, 0.2]]; // metres from one ridge to the next, and how much of the height they make
const GROVE = { rise: 4, deep: 45, sea: 70 }; // a wood that rises less, is less deep or lies beside the sea is a grove on level ground
const SHAPED = 0.37; // metres between the lowest and the highest place of a wood for each metre of its depth, from which on it is a hill
const FIRM = new Set(["wood", "grass", "cemetery"]); // areas that may lie on a slope
const PATH = { step: 6, steep: 0.38, cut: 7 }, // metres along a path, how steep graded() lets it become, and how much of the ground may be moved for that
  SHARES = [1, 0.85, 0.7, 0.55, 0.4, 0.25]; // of the hills, the first with which all paths can be climbed
const HILLED = Symbol("hilled"); // on a plan that has its hills already

/** Soft noise from -1 to 1 with a wave of so many metres. */
function noiseOf(seed, wave) {
  const cells = new Map(),
    at = (i, k) => {
      const key = `${i} ${k}`;
      if (!cells.has(key)) cells.set(key, 2 * randomizer(seed * 7919 + i * 104729 + k * 1299709)() - 1);
      return cells.get(key);
    };
  return ([x, z]) => {
    const [i, k] = [x, z].map((m) => Math.floor(m / wave)),
      [u, v] = [x / wave - i, z / wave - k].map((t) => t * t * (3 - 2 * t));
    return (at(i, k) * (1 - u) + at(i + 1, k) * u) * (1 - v) + (at(i, k + 1) * (1 - u) + at(i + 1, k + 1) * u) * v;
  };
}

/** Metres that a hill rises within so many from the edge of its wood. */
const risen = (metres) => HIGH * (1 - Math.exp((-SLOPE * Math.max(0, metres - FOOT)) / HIGH));

/** Whether a path can be laid over the ground of `height()` with a cutting or a dam of a few metres. */
function climbable(p, height) {
  const n = Math.max(1, Math.round(lengthOf(p) / PATH.step)),
    own = Array.from({ length: n + 1 }, (_, i) => height(along(p, (lengthOf(p) * i) / n)));
  return own.every((h, i) => own.every((o, k) => Math.abs(h - o) - PATH.steep * PATH.step * Math.abs(i - k) < 2 * PATH.cut));
}

/** The same plan, marked as one that has its hills, so that they do not grow once more if it is completed again. */
export const hilled = (plan) => (plan[HILLED] ? plan : { ...plan, [HILLED]: true });

/** The plan with a `height()` that makes hills of its woods. */
export function withHills(plan) {
  const { height, size, zoneAt } = plan,
    half = size / 2;
  if (plan[HILLED] || plan.theme === "european") return plan;
  const n = Math.ceil(size / STEP) + 1,
    at = (i, k) => [Math.min(half, i * STEP - half), Math.min(half, k * STEP - half)],
    wood = new Uint8Array(n * n),
    { lines, rings } = barriersOf(plan),
    firm = [...rings, ...plan.areas.filter(({ kind }) => !FIRM.has(kind)).map(({ ring }) => ring), ...plan.stations.flatMap(({ ground }) => (ground ? [ground] : []))];
  let any = false;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) if (zoneAt(at(i, k)) === "wood") wood[k * n + i] = 1, any = true;
  if (!any) return plan;
  // What people have built stays where it is, and the wood begins beside it.
  const clear = (test, [x0, x1, z0, z1]) => {
    const [a, b, c, d] = [x0, x1, z0, z1].map((m) => (m + half) / STEP);
    for (let k = Math.max(0, Math.floor(c)); k <= Math.min(n - 1, Math.ceil(d)); k++)
      for (let i = Math.max(0, Math.floor(a)); i <= Math.min(n - 1, Math.ceil(b)); i++) if (wood[k * n + i] && test(at(i, k))) wood[k * n + i] = 0;
  };
  const around = (p, by) => [0, 1].flatMap((k) => [Math.min(...p.map((q) => q[k])) - by, Math.max(...p.map((q) => q[k])) + by]);
  for (const { p, room } of lines) p.slice(1).forEach((b, i) => clear((q) => toLine([p[i], b], q).d < room + 1, around([p[i], b], room + 1)));
  for (const ring of firm) clear((q) => toLine(ring, q, true).d < 4 || inside(ring, q), around(ring, 4));

  // Metres from the edge of the wood, and how high the hill may rise from there. The edges of a wood lie at
  // different heights, so each place counts from the one that gives the lowest hill: counted from the closest,
  // there would be a cliff in the middle, where the closest changes.
  const own = new Float64Array(n * n).map((_, m) => height(at(m % n, Math.floor(m / n)))),
    far = new Float64Array(n * n).fill(Infinity),
    from = new Int32Array(n * n).fill(-1),
    top = new Float64Array(n * n).fill(Infinity),
    under = new Int32Array(n * n).fill(-1);
  if (!own.every(Number.isFinite)) return plan; // told as a mistake where the ground is made
  for (let m = 0; m < n * n; m++) if (!wood[m]) far[m] = 0, top[m] = own[m], from[m] = under[m] = m;
  const visit = (i, k) => {
    const m = k * n + i;
    if (!wood[m]) return;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const o = (k + b) * n + i + a;
      if (i + a < 0 || k + b < 0 || i + a >= n || k + b >= n || from[o] < 0) continue;
      const metres = (s) => Math.hypot((s % n) - i, Math.floor(s / n) - k) * STEP,
        [d, low] = [metres(from[o]), own[under[o]] + risen(metres(under[o]))];
      if (d < far[m]) far[m] = d, from[m] = from[o];
      if (low < top[m]) top[m] = low, under[m] = under[o];
    }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) visit(i, k);
    for (let k = n - 1; k >= 0; k--) for (let i = n - 1; i >= 0; i--) visit(i, k);
  }

  // Each wood on its own, as some are groves.
  const ridges = RIDGES.map(([wave, share], i) => [noiseOf(plan.seed + i, wave), share]),
    more = new Float64Array(n * n),
    seen = new Uint8Array(n * n);
  for (let first = 0; first < n * n; first++) {
    if (!wood[first] || seen[first] || from[first] < 0) continue;
    const patch = [first];
    seen[first] = 1;
    for (const m of patch) for (const o of [m % n ? m - 1 : -1, m % n < n - 1 ? m + 1 : -1, m - n, m + n]) if (o >= 0 && o < n * n && wood[o] && !seen[o]) seen[o] = 1, patch.push(o);
    const deep = Math.max(...patch.map((m) => far[m])),
      rise = Math.max(...patch.map((m) => own[m] - own[from[m]]));
    const relief = Math.max(...patch.map((m) => own[m])) - Math.min(...patch.map((m) => own[m]));
    if (relief > SHAPED * deep) continue;
    // The pylons of a cable car were set for the ground that the plan tells.
    if (plan.cableCars.some(({ p }) => patch.some((m) => toLine(p, at(m % n, Math.floor(m / n))).d < STEP))) continue;
    if (rise < GROVE.rise && (deep < GROVE.deep || (plan.sea.length && patch.some((m) => toLine(plan.sea, at(m % n, Math.floor(m / n)), true).d < GROVE.sea)))) continue;
    for (const m of patch) {
      const d = Math.max(0, far[m] - FOOT),
        q = at(m % n, Math.floor(m / n)),
        base = own[under[m]],
        wished = (top[m] - base) * ridges.reduce((sum, [noise, share]) => sum + share * (1 - 2.6 * Math.abs(noise(q))), 1),
        ease = Math.min(1, d / EASE);
      more[m] = Math.max(0, base + wished - own[m]) * ease * ease * (3 - 2 * ease);
    }
  }
  if (!more.some((m) => m > 0.3)) return plan;
  // Softer, or the lines along which two sides of a hill meet would be edges.
  let field = more;
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float64Array(n * n);
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      if (!wood[k * n + i]) continue;
      let [sum, all] = [0, 0];
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (i + a >= 0 && k + b >= 0 && i + a < n && k + b < n) sum += field[(k + b) * n + i + a], all++;
      next[k * n + i] = sum / all;
    }
    field = next;
  }
  // A side of a ridge on the side of a hill would be a cliff, so that no place lies much higher than those beside it.
  const calm = (i, k) => {
    const m = k * n + i;
    if (!field[m]) return;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (i + a < 0 || k + b < 0 || i + a >= n || k + b >= n) continue;
      const o = m + b * n + a;
      field[m] = Math.max(0, Math.min(field[m], own[o] + field[o] + STEEPEST * STEP * Math.hypot(a, b) - own[m]));
    }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) calm(i, k);
    for (let k = n - 1; k >= 0; k--) for (let i = n - 1; i >= 0; i--) calm(i, k);
  }
  const by = ([x, z]) => {
    const [i, k] = [x, z].map((m) => Math.max(0, Math.min(n - 1.001, (m + half) / STEP))),
      [a, b] = [Math.floor(i), Math.floor(k)],
      [u, v] = [i - a, k - b],
      m = b * n + a;
    return (field[m] * (1 - u) + field[m + 1] * u) * (1 - v) + (field[m + n] * (1 - u) + field[m + n + 1] * u) * v;
  };
  const paths = plan.paths.map((p) => curve(p)).filter((p) => climbable(p, height)),
    share = SHARES.find((share) => paths.every((p) => climbable(p, (q) => height(q) + share * by(q))));
  if (!share) return plan;
  const raised = (q) => height(q) + share * by(q);
  return { ...plan, height: raised };
}
