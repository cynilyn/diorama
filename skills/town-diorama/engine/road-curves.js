// Rounds the corners that mapping left in the roads of the regional map. A mapped curve is a
// chain of straight pieces, which shows as kinks in kerbs and lane markings. Every bend
// becomes a short parabola between its two arms. Junctions stay exactly where they are
// mapped, so that all roads still meet, and no road moves by more than `drift` metres.

/**
 * By kind: the radius that a bend may get, and how far it may cut the corner, in metres.
 * What turns by less than `least` degrees looks straight, on narrow ways sooner than on wide,
 * and so does a curve whose pieces turn by about `step`.
 */
export const CURVES = {
  motorway: { radius: 220, drift: 2, least: 3, step: 12 },
  trunk: { radius: 160, drift: 2, least: 3, step: 12 },
  primary: { radius: 90, drift: 2, least: 3, step: 12 },
  secondary: { radius: 70, drift: 1.8, least: 3, step: 12 },
  tertiary: { radius: 45, drift: 1.6, least: 3, step: 12 },
  minor: { radius: 14, drift: 1.1, least: 8, step: 24 },
  service: { radius: 8, drift: 0.8, least: 10, step: 30 },
  path: { radius: 9, drift: 0.9, least: 10, step: 30 },
  rail: { radius: 400, drift: 2, least: 2, step: 6 },
};
const MOST = 100, // degrees; what turns more is a corner that is meant
  ARM = 0.46, // share of an arm that a bend may take, so that the next one has room
  SHORT = 0.6; // metres; a bend with shorter arms is left alone

const keyOf = ([x, z]) => `${x},${z}`;

/** Pieces of a bend that turns by `degrees`. */
export const piecesOf = (degrees, step) => Math.max(1, Math.min(4, Math.round(degrees / step)));

/** The points of a road with its bends rounded. `fixed(point)` keeps a point in its place. */
export function roundBends(p, { radius, drift, least, step }, unit, fixed = () => false) {
  if (p.length < 3) return p;
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const [x, z] = p[i],
      [ax, az] = [p[i - 1][0] - x, p[i - 1][1] - z],
      [cx, cz] = [p[i + 1][0] - x, p[i + 1][1] - z],
      a = Math.hypot(ax, az),
      c = Math.hypot(cx, cz),
      turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, (ax * cx + az * cz) / (a * c || 1)))),
      degrees = (turn * 180) / Math.PI;
    if (!(degrees >= least && degrees <= MOST) || fixed(p[i])) {
      out.push(p[i]);
      continue;
    }
    // From here to the ends of the bend, in units. The parabola passes the corner at
    // half of arm * sin(turn / 2).
    const arm = Math.min(
      ARM * a, ARM * c,
      (radius / unit) * Math.tan(turn / 2),
      (2 * drift) / unit / Math.sin(turn / 2),
    );
    if (arm * unit < SHORT) {
      out.push(p[i]);
      continue;
    }
    const from = [x + (ax / a) * arm, z + (az / a) * arm],
      to = [x + (cx / c) * arm, z + (cz / c) * arm],
      pieces = piecesOf(degrees, step);
    for (let k = 0; k <= pieces; k++) {
      const t = k / pieces,
        [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      out.push([u * from[0] + v * x + w * to[0], u * from[1] + v * z + w * to[1]]);
    }
  }
  out.push(p.at(-1));
  return out;
}

/**
 * Round all `roads` in place and hand each that changed to `bound(road)`, which has to renew
 * what depends on its points. A point that two roads share, or one road twice, is a junction.
 * Bends within `room` metres of one of the `places` stay as mapped, for what stands there.
 */
export function smoothRoads(roads, unit, { bound = () => {}, places = [], room = 30 } = {}) {
  const uses = new Map();
  for (const { p } of roads) for (const q of p) uses.set(keyOf(q), (uses.get(keyOf(q)) ?? 0) + 1);
  const fixed = (q) =>
    uses.get(keyOf(q)) > 1 ||
    places.some(([x, z]) => Math.hypot(q[0] - x, q[1] - z) * unit < room);
  for (const road of roads) {
    const curve = CURVES[road.kind];
    if (!curve || road.p.length < 3) continue;
    const p = roundBends(road.p, curve, unit, fixed);
    if (p.length === road.p.length) continue;
    road.p = p;
    bound(road);
  }
  return roads;
}
