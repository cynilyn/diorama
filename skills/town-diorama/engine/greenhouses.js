// Tunnels of plastic film over steel hoops, which stand in rows on fields. The plan has no
// more than their outline: a long and narrow building with fields around it is one.

import { indexBoxes } from "./box-index.js";

const LEAST = 14, // metres long
  NARROW = 4.4,
  WIDE = 9.6,
  SLIM = 3.2, // times as long as wide
  FULL = 0.85; // share of its box that a straight one fills
const AROUND = [8, 20]; // metres from the walls where the fields are looked for
const FARMED = 0.5; // share of those places
const ROW = 14; // metres between the middle lines of two that stand side by side
const PIECE = 12; // metres between places where a tunnel takes the height of the ground
const HOOPS = 2.6; // metres between those that show
const RISE = 3.1; // metres
// The film from one side to the other: share of half the width, and of the height.
const ARCH = [[-1, -0.1], [-1, 0.4], [-0.74, 0.8], [0, 1], [0.74, 0.8], [1, 0.4], [1, -0.1]];
const FILM = ["#dfe7e2", "#d3dedb", "#e8ebe3"];

/** Middle, axis, length and width in metres of an outline, along its longest side. */
export function lengthwise(p, unit) {
  let most = 0,
    [u, v] = [1, 0];
  p.forEach(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length],
      l = Math.hypot(c - a, d - b);
    if (l > most) [most, u, v] = [l, (c - a) / l, (d - b) / l];
  });
  const along = p.map(([a, b]) => a * u + b * v),
    aside = p.map(([a, b]) => b * u - a * v),
    [s0, s1, t0, t1] = [Math.min(...along), Math.max(...along), Math.min(...aside), Math.max(...aside)],
    [s, t] = [(s0 + s1) / 2, (t0 + t1) / 2];
  // Always the longer way, also where a step in a wall is the longest straight piece.
  const turned = t1 - t0 > s1 - s0;
  return {
    x: s * u - t * v, z: s * v + t * u,
    u: turned ? -v : u, v: turned ? u : v,
    long: Math.max(s1 - s0, t1 - t0) * unit, wide: Math.min(s1 - s0, t1 - t0) * unit,
  };
}

/**
 * Marks the greenhouses among `buildings`: slim ones with fields around them, and others like
 * them right beside. `farmed(x, z)` tells whether a place is a field. Returns the buildings without
 * those that stand within one of them, which is another view of the same thing.
 */
export function tellGreenhouses(buildings, farmed, unit) {
  const slim = [],
    sure = [];
  const mark = (b, at) => {
    b.tunnel = at;
    b.h = RISE;
    sure.push(at);
  };
  for (const b of buildings) {
    // Whatever has storeys on record, or a height that none was guessed for, is no tunnel, nor is a row of homes beside a field.
    if (b.floors || b.known || b.brick || b.type === 1) continue;
    const [x0, x1, z0, z1] = b.box;
    // Boxes of buildings reach 0.2 units further than they do.
    if (Math.hypot(x1 - x0 - 0.4, z1 - z0 - 0.4) * unit < LEAST) continue;
    const at = lengthwise(b.p, unit);
    if (at.long < LEAST || at.wide < NARROW || at.wide > WIDE || at.long < SLIM * at.wide) continue;
    if (areaOf(b.p) * unit * unit < FULL * at.long * at.wide) continue;
    let fields = 0,
      all = 0;
    for (const far of AROUND)
      for (const [s, t] of [[0, 1], [0.35, 1], [-0.35, 1], [0, -1], [0.35, -1], [-0.35, -1]]) {
        const [a, c] = [(s * at.long) / unit, (t * (at.wide / 2 + far)) / unit];
        all++;
        if (farmed(at.x + a * at.u - c * at.v, at.z + a * at.v + c * at.u)) fields++;
      }
    if (fields >= FARMED * all) mark(b, at);
    else slim.push([b, at]);
  }
  // `sure` grows while it is gone through, so whole rows follow.
  for (const { x, z, u, v, long } of sure)
    for (const [b, at] of slim) {
      if (b.tunnel) continue;
      const [dx, dz] = [(at.x - x) * unit, (at.z - z) * unit];
      if (Math.abs(dz * u - dx * v) < ROW && Math.abs(dx * u + dz * v) < (long + at.long) / 4 && Math.abs(at.u * v - at.v * u) < 0.15) mark(b, at);
    }
  if (!sure.length) return buildings;
  const near = indexBoxes(buildings.filter((b) => b.tunnel));
  return buildings.filter((b) => b.tunnel || b.known || !near(b.box).some(({ tunnel: { x, z, u, v, long, wide } }) => {
    const [dx, dz] = [0, 1].map((k) => (b.p.reduce((sum, q) => sum + q[k], 0) / b.p.length - [x, z][k]) * unit);
    return Math.abs(dx * u + dz * v) < long / 2 + 1 && Math.abs(dz * u - dx * v) < wide / 2;
  }));
}
/** Of an outline, in square units. */
const areaOf = (p) => Math.abs(p.reduce((sum, [x, z], i) => {
  const [a, b] = p[(i + 1) % p.length];
  return sum + x * b - a * z;
}, 0)) / 2;

/** Strips and points of the film of a greenhouse, see addGreenhouse(). */
function sheet(batch, { x, z, u, v, wide }, { ground, unit, metre }) {
  const half = wide / 2 / unit;
  const spot = (s, share, rise) => {
    const [a, c] = [s / unit, share * half],
      [px, pz] = [x + a * u - c * v, z + a * v + c * u];
    return [px, ground(px, pz) + rise * metre, pz];
  };
  const normals = ARCH.map((_, k) => {
    const [a, b] = [ARCH[Math.max(0, k - 1)], ARCH[Math.min(ARCH.length - 1, k + 1)]],
      [dt, dy] = [((b[0] - a[0]) * wide) / 2, (b[1] - a[1]) * RISE],
      l = Math.hypot(dt, dy);
    return [-dy / l, dt / l]; // aside and up
  });
  const strip = (s, e, colour, lift = 0) => {
    const row = [s, e].map((at) => ARCH.map(([share, rise], k) => {
      const [aside, up] = normals[k];
      return batch.push(...spot(at, share + (lift * aside * 2) / wide, rise * RISE + lift * up), -aside * v, up, aside * u, colour, 0, 0, -1);
    }));
    for (let k = 1; k < ARCH.length; k++) {
      const [a, b, c, d] = [row[0][k - 1], row[0][k], row[1][k], row[1][k - 1]];
      batch.index.push(a, b, c, a, c, d);
    }
  };
  return { spot, strip };
}

/**
 * Adds a greenhouse to a batch. `ground` is the height of a place in units, `metre` that of one
 * metre, and `tone` makes a colour of a text.
 */
export function addGreenhouse(batch, { tunnel }, kit) {
  const { x, z, u, v, long } = tunnel,
    { spot, strip } = sheet(batch, tunnel, kit),
    parts = Math.max(1, Math.round(long / PIECE)),
    film = kit.tone(FILM[Math.abs(Math.round(x * 40 + z * 70)) % FILM.length]);
  for (let n = 0; n < parts; n++) strip(long * (n / parts - 0.5), long * ((n + 1) / parts - 0.5), film);
  for (const end of [-1, 1]) {
    const face = ARCH.map(([share, rise]) => batch.push(...spot((end * long) / 2, share, rise * RISE), end * u, 0, end * v, film, 0, 0, -1));
    for (let k = 1; k + 1 < ARCH.length; k++) batch.index.push(face[0], ...(end > 0 ? [face[k], face[k + 1]] : [face[k + 1], face[k]]));
  }
}
/** Adds the hoops of steel that show through the film, for the close-up. */
export function addHoops(batch, { tunnel }, kit) {
  const { long } = tunnel,
    { strip } = sheet(batch, tunnel, kit),
    steel = kit.tone("#a9b6b4"),
    count = Math.round(long / HOOPS);
  for (let n = 0; n <= count; n++) {
    const s = long * (n / count - 0.5) * 0.996;
    strip(s - 0.07, s + 0.07, steel, 0.04);
  }
  // A door of film in a frame of steel at each end.
  const { x, z, u, v } = tunnel,
    shade = kit.tone("#b9c6c1");
  const put = (end, t0, t1, y0, y1, out, colour) => {
    const s = (end * (long / 2 + out)) / kit.unit,
      [first] = [[t0, y0], [t1, y0], [t1, y1], [t0, y1]].map(([t, y]) => {
        const [px, pz] = [x + s * u - ((end * t) / kit.unit) * v, z + s * v + ((end * t) / kit.unit) * u];
        return batch.push(px, kit.ground(x + s * u, z + s * v) + y * kit.metre, pz, end * u, 0, end * v, colour, 0, 0, -1);
      });
    batch.index.push(first, first + 2, first + 1, first, first + 3, first + 2);
  };
  for (const end of [-1, 1]) {
    put(end, -1.1, 1.1, -0.2, 2.1, 0.04, steel);
    for (const t of [-1, 0.05]) put(end, t, t + 0.95, -0.2, 2, 0.07, shade);
  }
}

const APART = 7, // metres between two of them that share a yard
  YARD = [1.6, 4]; // metres of trodden earth beside them, and before their ends
const RIM = 0.9; // metres of grass between them and the plots
const earth = { rim: "#a3a662", yard: "#b9a983", worn: "#a99a75", weeds: "#8f9a58" };
/**
 * The ground that greenhouses stand on, one for those that are side by side: { x, z, u, v, s, t } with
 * the reach along the tunnels and across them in units. The tracks and furrows of the fields end there.
 */
export function greenhouseYards(buildings, unit) {
  const groups = [];
  for (const { tunnel } of buildings) {
    if (!tunnel) continue;
    const { x, z, u, v, long, wide } = tunnel,
      near = groups.find(([o]) => {
        const [dx, dz] = [x - o.x, z - o.z],
          across = (q) => (q.z - o.z) * o.u - (q.x - o.x) * o.v,
          own = groups.find(([first]) => first === o);
        return Math.abs(o.u * v - o.v * u) < 0.1 && Math.abs(dx * o.u + dz * o.v) * unit < (long + o.long) / 2 &&
          own.some((q) => (Math.abs(across(q) - across(tunnel)) * unit) - (q.wide + wide) / 2 < APART);
      });
    if (near) near.push(tunnel);
    else groups.push([tunnel]);
  }
  return groups.map((list) => {
    const [{ x, z, u, v }] = list,
      along = list.map((o) => [(o.x - x) * u + (o.z - z) * v, o.long / 2 / unit]),
      across = list.map((o) => [(o.z - z) * u - (o.x - x) * v, o.wide / 2 / unit]),
      span = (pairs, more) => [Math.min(...pairs.map(([m, r]) => m - r)) - more / unit, Math.max(...pairs.map(([m, r]) => m + r)) + more / unit];
    return { x, z, u, v, s: span(along, YARD[1]), t: span(across, YARD[0]), rows: across.map(([m]) => m) };
  });
}
/** Paints it in a rectangle, on top of the `fields` ({ rings }), within which it stays, and below the streets. */
export function paintGreenhouseYards(ctx, yards, [x, z, w, d], { unit, detailed, fields }) {
  const trace = (ring) => {
    ring.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
    ctx.closePath();
  };
  for (const yard of yards) {
    const { s, t, u, v } = yard,
      at = (a, c) => [yard.x + a * u - c * v, yard.z + a * v + c * u],
      shape = (s0, s1, t0, t1, tone) => {
        ctx.beginPath();
        trace([at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)]);
        ctx.fillStyle = tone;
        ctx.fill();
      },
      ring = [at(s[0], t[0]), at(s[1], t[0]), at(s[1], t[1]), at(s[0], t[1])],
      [x0, x1, z0, z1] = [0, 1].flatMap((k) => [Math.min(...ring.map((q) => q[k])), Math.max(...ring.map((q) => q[k]))]);
    if (x1 < x || x0 > x + w || z1 < z || z0 > z + d) continue;
    for (const { rings } of fields([x0, x1, z0, z1])) {
      ctx.save();
      ctx.beginPath();
      rings.forEach(trace);
      ctx.clip("evenodd");
      const rim = RIM / unit;
      shape(s[0], s[1] + rim, t[0] - rim, t[1] + rim, earth.rim);
      shape(...s, ...t, earth.yard);
      if (detailed) {
        // Barrows go up and down before the ends, and weeds grow where nobody walks between two of them.
        const m = 1 / unit,
          rows = yard.rows.toSorted((a, c) => a - c);
        for (const [a, c] of [[s[0] + 0.9 * m, s[0] + 2.9 * m], [s[1] - 2.9 * m, s[1] - 0.9 * m]]) shape(a, c, t[0] + 0.4 * m, t[1] - 0.4 * m, earth.worn);
        for (let i = 1; i < rows.length; i++) shape(s[0] + 4.6 * m, s[1] - 4.6 * m, (rows[i - 1] + rows[i]) / 2 - 0.35 * m, (rows[i - 1] + rows[i]) / 2 + 0.35 * m, earth.weeds);
      }
      ctx.restore();
    }
  }
}
