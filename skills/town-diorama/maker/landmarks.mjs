// The `landmarks` of a plan: a square, a church or a castle in one line. Here each finds the way it faces, the
// square its size, the ground below them becomes level, and vines get their lines along the slope. What they look
// like is in engine/european-landmarks.js.
import { LANDMARKS, onMap, outlineOf, SQUARE } from "../engine/landmark-kinds.js";
import { ROAD_METRES } from "../engine/road-metres.js";
import { areaOf, between, boxAround, boxOf, curve, gap, grown, inside, lengthOf, along, meet, middleOf, rectangle, toLine } from "./geometry.mjs";
import { graded } from "./grade.mjs";
import { tramLine } from "./tram-line.mjs";
import { streamOf } from "./water.mjs";

const PAVEMENT = 2, // metres that a square leaves to the footways around it
  BLEND = { least: 14, most: 90, per: 15 }, // metres around level ground in which the slope takes over, and how many for each metre of difference, so that streets there get steeper by a tenth at most
  VINES = { apart: 2.7, step: 4, edge: 1.6, path: 2.4, hut: 5, most: 200 }, // metres, and the lines at most
  ARM = 6.5, // metres from the middle of a crane to the edge of the water that its arm reaches
  ASHORE = 30, // metres that a crane moves by itself to come there
  PLAY = 14, // metres that a playground takes
  AROUND = { off: 2.5, graze: 0.2, least: 8, step: 0.5, close: 4 }, // metres from a landmark to a path that is led around it, within its walls that such a path no longer comes anywhere, of a piece of it that stays, from one look to the next, and between the places it is led by
  SEARCH = { step: 4, reach: 60 }, // metres around a place in which another one is looked for
  NUDGE = 16; // metres that a landmark moves by itself rather than stand on a street
/** The ground of a plan as it was told, before places on it became level. */
const before = new WeakMap();
const at = (q) => `[${q.map(Math.round).join(", ")}]`;
const short = (value) => String(JSON.stringify(value)).slice(0, 60);
const smooth = (t) => t * t * (3 - 2 * t);
const degrees = (n) => (Math.round((((n % 360) + 360) % 360) * 10) / 10) % 360;
const crosses = (line, ring) => line.some((q) => inside(ring, q)) || line.some((b, i) => i && ring.some((d, k) => meet(line[i - 1], b, ring[(k || ring.length) - 1], d)));
const crossed = (line, other) => line.some((q, i) => i && other.some((o, k) => k && meet(line[i - 1], q, other[k - 1], o)));
const meets = (a, b) => crosses([...a, a[0]], b) || inside(a, b[0]);

/** What a landmark may not stand on, as { name, line, reach } or { name, ring }. `but` is the place of the landmark itself. */
export function obstacles(plan, but = -1) {
  const lines = (list, name) => list.map(({ line, reach }) => ({ name, line, reach, box: boxOf(line) }));
  return [
    ...plan.streets.map((street) => ({ name: `a street (${street.kind})`, line: street.straight ? street.p : curve(street.p), reach: (street.w ?? ROAD_METRES[street.kind]) / 2 })),
    ...lines(plan.streams.map(streamOf).map(({ p, w }) => ({ line: p, reach: w / 2 })), "the water"),
    ...lines(plan.rail.length ? [{ line: curve(plan.rail), reach: 4 }] : [], "the railway"),
    ...plan.landmarks.flatMap(({ kind, ring }, i) => (i !== but && ring && kind !== "vineyard" ? [{ name: `the ${kind}`, ring }] : [])),
    ...plan.sites.filter(({ landmark }) => landmark === undefined).map(({ keep }) => ({ name: plan.stations.some(({ ground }) => ground === keep) ? "the ground of a station" : "the `keep` of a site", ring: keep })),
    ...(plan.sea.length ? [{ name: "the sea", ring: plan.sea }] : []),
    ...plan.pitches.map(([x, z, , wide, deep, turn]) => ({ name: "a pitch", ring: rectangle(x, z, wide, deep, turn) })),
    ...plan.playgrounds.map((q) => ({ name: "a playground", ring: rectangle(...q, PLAY, PLAY) })),
    ...plan.parking.map((ring) => ({ name: "a car park", ring })),
    ...plan.fuel.map((q) => ({ name: "a petrol station", ring: rectangle(...q, 20, 20) })),
    ...plan.tall.map(([kind, x, z, wide]) => ({ name: `the ${kind}`, ring: rectangle(x, z, Math.max(wide, 4), Math.max(wide, 4)) })),
    ...lines(plan.flyovers.map((o) => ({ line: o.straight ? o.p : curve(o.p), reach: (o.w ?? ROAD_METRES[o.kind]) / 2 })), "a flyover"),
    ...lines(plan.underpasses.map(({ p, w = 8 }) => ({ line: p, reach: w / 2 })), "an underpass"),
    ...lines(plan.rows.map((line) => ({ line, reach: 1 })), "a row of trees"),
  ];
}
/** The first of them that comes into an outline, or null. */
export const hit = (ring, list, half, tolerance = 0.3) =>
  ring.some((q) => q.some((n) => Math.abs(n) > half - 1)) ? "the edge of the town" :
    (list.find((o) => (o.ring ? meets(ring, o.ring) : between(o.line, ring) < o.reach - tolerance))?.name ?? null);

/** Metres from a place to what stands closest, footways included. */
const roomAt = (q, list) => Math.min(...list.map((o) => (o.ring ? (inside(o.ring, q) ? 0 : toLine(o.ring, q, true).d) : toLine(o.line, q).d - o.reach) - PAVEMENT));

/** A square that fills the ground between the streets around it, or as much as it may. */
function fill(landmark, list, half) {
  const turn = landmark.turn ?? 0,
    a = (turn * Math.PI) / 180,
    // The ways west, east, north and south of a square that is turned.
    ways = [[-Math.cos(a), Math.sin(a)], [Math.cos(a), -Math.sin(a)], [-Math.sin(a), -Math.cos(a)], [Math.sin(a), Math.cos(a)]],
    on = (u, v) => [landmark.x + ways[1][0] * u + ways[3][0] * v, landmark.z + ways[1][1] * u + ways[3][1] * v],
    free = (q) => q.every((n) => Math.abs(n) < half - 2) && roomAt(q, list) >= 0,
    reach = ways.map(([u, v]) => {
      let s = 0;
      while (s < SQUARE.most && free([landmark.x + u * (s + 0.5), landmark.z + v * (s + 0.5)])) s += 0.5;
      return s;
    });
  let bound = reach.every((s) => s < SQUARE.most);
  /** The places along one side of it that are not free, as a share. */
  const blocked = (k, [w, e, n, s]) => {
    let count = 0;
    for (let i = 0; i <= 20; i++) {
      const t = i / 20,
        q = k < 2 ? on(k ? e : -w, -n + (n + s) * t) : on(-w + (w + e) * t, k === 2 ? -n : s);
      if (!free(q)) count++;
    }
    return count;
  };
  for (let round = 0; round < 400; round++) {
    const worst = [0, 1, 2, 3].map((k) => [blocked(k, reach), k]).sort((p, q) => q[0] - p[0] || reach[q[1]] - reach[p[1]])[0];
    if (!worst[0]) break;
    reach[worst[1]] = Math.max(0, reach[worst[1]] - 0.5);
  }
  const [w, e, n, s] = reach,
    [x, z] = on((e - w) / 2, (s - n) / 2);
  // Around one that is as large as it may be, much of the block is left for houses.
  if (Math.min(w + e, n + s) < SQUARE.least || Math.max(w + e, n + s) > SQUARE.most) bound = false;
  return { x, z, turn, wide: Math.min(SQUARE.most, w + e), deep: Math.min(SQUARE.most, n + s), bound };
}

/** The way along which the closest street runs, in degrees from the way of the map, up to 45 to both sides. */
function wayOf(q, streets) {
  const near = streets.map((o) => toLine(o.line, q)).sort((a, b) => a.d - b.d)[0];
  if (!near?.u) return 0;
  const turn = (-Math.atan2(near.u[1], near.u[0]) * 180) / Math.PI,
    rest = turn - 90 * Math.round(turn / 90);
  return Math.abs(rest) < 4 ? 0 : rest; // what is nearly straight looks better straight
}
/**
 * The ways that a landmark may face at a place, the best one first: one with room, then with its door to a `square` of
 * the plan, then with it close to a street. A crane looks at the water.
 */
function facings(landmark, list, half, squares) {
  const { kind, x, z } = landmark,
    { looks, wide, deep } = LANDMARKS[kind],
    long = (looks % 180 ? wide : deep) / 2,
    water = list.filter(({ name }) => name === "the water" || name === "the sea").map(({ line, ring }) => line ?? [...ring, ring[0]]),
    to = kind === "crane" && water.length ? water : list.filter(({ name }) => name.startsWith("a street")).map(({ line }) => line),
    // Straight at each street nearby, and the quarters from there, as a long church may find no room across its lane.
    straight = to.map((line) => toLine(line, [x, z])).filter(({ d, at: [u, v], u: [a, b] }) => d > 0.5 && d < 60 && Math.abs((u - x) * a + (v - z) * b) < d * 0.1).sort((p, q) => p.d - q.d).slice(0, 5)
      .map(({ at: [u, v] }) => (Math.atan2(u - x, v - z) * 180) / Math.PI).map((face) => (Math.abs(face - 90 * Math.round(face / 90)) < 4 ? 90 * Math.round(face / 90) : face));
  return [...new Set((straight.length ? straight : [0]).flatMap((face) => [0, 90, 180, 270].map((quarter) => degrees(face + quarter))))].map((face) => {
    const turn = degrees(face - looks),
      a = (face * Math.PI) / 180,
      ahead = (s) => [x + Math.sin(a) * (long + s), z + Math.cos(a) * (long + s)],
      door = ahead(0),
      onSquare = squares.some((o) => [6, 12, 18, 24].some((s) => gap(ahead(s), [o.x, o.z]) < gap(door, [o.x, o.z]) - s * 0.6 && gap(ahead(s), [o.x, o.z]) < 34));
    return { turn, met: hit(outlineOf({ ...landmark, turn }), list, half), far: Math.min(200, ...to.map((line) => toLine(line, door).d)) - (onSquare ? 12 : 0) };
  }).sort((p, q) => Boolean(p.met) - Boolean(q.met) || p.far - q.far);
}

/**
 * The ground of a plan with level places below its landmarks. Around them it is as much higher or lower as at the edge
 * of the level place, and less and less so further out, so that a hill keeps its slope. Where
 * `water(q)` tells 0 metres to the bed of a stream or the sea, it stays as it was, or the water would flow uphill.
 */
function levelled(height, rings, water) {
  if (!rings.length) return height;
  const places = rings.map((ring) => {
    const floor = grown(ring, 1),
      box = boxOf(floor),
      spots = [middleOf(ring), ...ring, ...ring.map((q, i) => [0, 1].map((k) => (q[k] + ring[(i + 1) % ring.length][k]) / 2))].map(height),
      high = spots.reduce((sum, n) => sum + n, 0) / spots.length,
      apart = Math.max(...spots.map((n) => Math.abs(n - high)));
    return { floor, box, high, apart, blend: Math.min(BLEND.most, Math.max(BLEND.least, apart * BLEND.per)) };
  });
  // What stands on level ground anyway is held level, or a neighbour on a slope would tilt it.
  if (places.every(({ apart }) => apart <= 0.05)) return height;
  return (q) => {
    let [sum, all, most] = [0, 0, 0];
    for (const { floor, box: [x0, x1, z0, z1], high, blend } of places) {
      if (q[0] < x0 - blend || q[0] > x1 + blend || q[1] < z0 - blend || q[1] > z1 + blend) continue;
      if (inside(floor, q)) return high;
      const { d, at: edge } = toLine(floor, q, true);
      if (d >= blend) continue;
      const wet = water(q),
        share = smooth(1 - Math.max(d / blend, d / (d + wet + 1e-9))),
        weight = share / (1 - share + 1e-9);
      sum += (high - height(edge)) * weight;
      all += weight;
      most = Math.max(most, share);
    }
    return all ? height(q) + (sum / all) * most : height(q);
  };
}

/** Lines of vines within a ring, each at one height on a slope and along the longer side on level ground, and the place of a hut. */
export function vinesIn(ring, height, ways = [], closed = [], half = Infinity) {
  const rise = ([x, z]) => [height([x + 2, z]) - height([x - 2, z]), height([x, z + 2]) - height([x, z - 2])].map((n) => n / 4),
    middle = middleOf(ring),
    [x0, x1, z0, z1] = boxOf(ring),
    spots = [];
  for (let x = x0 + 3; x < x1; x += 6) for (let z = z0 + 3; z < z1; z += 6) if (inside(ring, [x, z]) && toLine(ring, [x, z], true).d > 4 && Math.max(Math.abs(x), Math.abs(z)) < half - 4 && !closed.some((o) => inside(o, [x, z]))) spots.push([x, z]);
  if (!spots.length) return { rows: [], hut: null };
  const slopes = spots.map(rise),
    mean = [0, 1].map((k) => slopes.reduce((sum, g) => sum + g[k], 0) / slopes.length),
    even = Math.hypot(...mean) < 0.02,
    { u: long } = boxAround(ring),
    /** The way of a line at a place, always to the same side of the slope. */
    along = (q) => {
      const g = even ? [0, 0] : rise(q),
        l = Math.hypot(...g);
      const way = l < 0.015 ? (even ? long : [-mean[1] / Math.hypot(...mean), mean[0] / Math.hypot(...mean)]) : [-g[1] / l, g[0] / l];
      return way;
    },
    clearOf = (q) => ways.every(({ line, reach }) => toLine(line, q).d > reach + VINES.path),
    hut = spots.filter((q) => toLine(ring, q, true).d > VINES.hut + 1 && ways.every(({ line, reach }) => toLine(line, q).d > reach + 5))
      .sort((p, q) => Math.hypot(...rise(p)) * 60 + height(p) - Math.hypot(...rise(q)) * 60 - height(q))[0] ?? null,
    ok = (q) => inside(ring, q) && q.every((n) => Math.abs(n) < half - 2) && toLine(ring, q, true).d > VINES.edge && !closed.some((o) => inside(o, q)) && clearOf(q) && !(hut && gap(q, hut) < VINES.hut);
  // Across the lines, from one end of the ring to the other.
  const [tx, tz] = along(middle),
    up = [tz, -tx],
    reach = Math.hypot(x1 - x0, z1 - z0) / 2 + 5,
    rows = [];
  const laid = [];
  for (let s = -reach; s <= reach && rows.length < VINES.most; s += VINES.apart) {
    const start = [middle[0] + up[0] * s, middle[1] + up[1] * s],
      walk = (side) => {
        const line = [];
        let q = start;
        for (let k = 0; k * VINES.step < 2 * reach; k++) {
          const [a, c] = along(q);
          q = [q[0] + a * side * VINES.step, q[1] + c * side * VINES.step];
          if (q[0] < x0 - 20 || q[0] > x1 + 20 || q[1] < z0 - 20 || q[1] > z1 + 20) break;
          line.push(q);
        }
        return line;
      },
      whole = [...walk(-1).reverse(), start, ...walk(1)];
    let row = [];
    const end = () => {
      if (row.length > 2) rows.push(row.map((q) => q.map((v) => Math.round(v * 10) / 10)));
      row = [];
    };
    for (const q of whole) {
      // Where lines run together, as on the nose of a hill, one of them ends.
      const mid = row.length ? [0, 1].map((k) => (row.at(-1)[k] + q[k]) / 2) : q;
      if (ok(q) && ok(mid) && !laid.some((line) => gap(line.box, q) < line.r && toLine(line.p, q).d < VINES.apart * 0.72)) row.push(q);
      else end();
    }
    end();
    for (const p of rows.slice(laid.length)) {
      const box = middleOf(p.length > 2 ? p : [...p, p[0]]).map((v, k) => (Number.isFinite(v) ? v : p[0][k]));
      laid.push({ p, box, r: Math.max(...p.map((q) => gap(q, box))) + VINES.apart });
    }
  }
  return { rows, hut: rows.length > 3 ? hut?.map((v) => Math.round(v * 10) / 10) ?? null : null };
}

/** Throws if a landmark of the plan has no meaning. */
function check(landmark, theme) {
  const { kind, x, z, turn, look, wide, deep, ring, name } = landmark,
    kinds = Object.keys(LANDMARKS).map((one) => `"${one}"`).join(", ");
  if (theme !== "european") throw new Error("`landmarks` are those of an old European town. Write `theme: \"european\"`, or name buildings with the `known` of `sites`.");
  if (!Object.hasOwn(LANDMARKS, kind)) throw new Error(`The plan has a landmark of the kind "${kind}". Those that can be drawn are ${kinds}.`);
  if (name !== undefined && typeof name !== "string") throw new Error(`The \`name\` of a landmark is a text, not ${short(name)}.`);
  if (kind === "vineyard") {
    if (!Array.isArray(ring) || ring.length < 3 || !ring.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite))) throw new Error(`A vineyard takes a \`ring\`, a list of 3 or more points [x, z] around it, not ${short(ring)}.`);
    for (const key of ["x", "z", "turn", "look", "wide", "deep"]) if (landmark[key] !== undefined) throw new Error(`A vineyard has no \`${key}\`. It takes a \`ring\`, and its lines follow the slope.`);
    return;
  }
  if (ring !== undefined) throw new Error(`Only a vineyard has a \`ring\`. A ${kind} takes \`x\` and \`z\`, the middle of its place.`);
  if (![x, z].every(Number.isFinite)) throw new Error(`A ${kind} takes \`x\` and \`z\`, the middle of its place, not ${short(x)} and ${short(z)}.`);
  if (turn !== undefined && !Number.isFinite(turn)) throw new Error(`The \`turn\` of a ${kind} are the degrees where it looks: 0 south, 90 east, 180 north, 270 west. It is not ${short(turn)}.`);
  if (look !== undefined && !LANDMARKS[kind].look?.includes(look)) throw new Error(LANDMARKS[kind].look ? `"${look}" is no look of a ${kind}. There are ${LANDMARKS[kind].look.map((one) => `"${one}"`).join(", ")}.` : `A ${kind} has no \`look\`.`);
  for (const [key, n] of [["wide", wide], ["deep", deep]]) {
    if (n === undefined) continue;
    if (kind !== "square") throw new Error(`Only a square has a \`${key}\` of its own. A ${kind} takes ${LANDMARKS[kind].wide} by ${LANDMARKS[kind].deep} m.`);
    if (!(n >= SQUARE.least && n <= SQUARE.most)) throw new Error(`A square is ${SQUARE.least} to ${SQUARE.most} m \`${key}\`, not ${short(n)}.`);
  }
}

/**
 * Finds the place, the way and the size of each landmark of a plan whose other parts are complete, keeps that ground
 * free and level, and gives each a shortcut if nothing beside it has one.
 */
export function settleLandmarks(plan) {
  for (const landmark of plan.landmarks) check(landmark, plan.theme);
  if (!plan.landmarks.length) return;
  const half = plan.size / 2,
    given = plan.landmarks,
    // The largest know best where they stand, and a square takes what the others leave.
    order = given.map((_, i) => i).sort((a, b) => (given[a].kind === "square") - (given[b].kind === "square"));
  plan.landmarks = given.map((o) => ({ ...o, told: o }));
  for (const i of order) {
    const landmark = plan.landmarks[i],
      { kind } = landmark;
    if (kind === "vineyard") continue;
    // With the width of a square that the plan leaves open it is no obstacle to others.
    const list = obstacles(plan, i);
    const { south, north = [], look, asked } = LANDMARKS[kind];
    if (plan.south && (!landmark.look || north.includes(landmark.look))) landmark.look = south;
    const looks = asked ? undefined : look?.filter((one) => one !== south);
    landmark.look ??= looks?.[(((Math.round(landmark.x) * 7 + Math.round(landmark.z) * 13 + plan.seed) % 97) + 97) % looks.length];
    if (kind === "square") {
      landmark.turn = turnAt(landmark, list, half, given);
      const all = fill(landmark, list, half);
      if (landmark.wide === undefined && landmark.deep === undefined) Object.assign(landmark, all, all.wide < SQUARE.least || all.deep < SQUARE.least ? { small: [all.wide, all.deep], wide: SQUARE.least, deep: SQUARE.least, x: landmark.x, z: landmark.z } : {});
      else {
        Object.assign(landmark, sized(landmark, all));
        landmark.bound = all.bound && landmark.wide * landmark.deep > 0.55 * all.wide * all.deep;
      }
      // What was told larger than the block takes what there is.
      const [w, d] = [Math.min(landmark.wide, all.wide), Math.min(landmark.deep, all.deep)];
      if (!landmark.small && Math.min(w, d) >= SQUARE.least && hit(outlineOf(landmark), list, half)) Object.assign(landmark, { x: all.x, z: all.z, wide: w, deep: d });
    } else {
      landmark.turn = turnAt(landmark, list, half, given);
      // A crane that is told in the middle of its quay goes to the edge.
      const dry = kind === "crane" && shoreFrom(plan, [landmark.x, landmark.z]) >= ARM,
        near = (dry || hit(outlineOf(landmark), list, half)) && roomNear(plan, landmark, list, { step: 2, reach: dry ? ASHORE : NUDGE });
      if (near) Object.assign(landmark, near);
    }
    landmark.ring = outlineOf(landmark);
  }
  const solid = plan.landmarks.filter(({ kind }) => kind !== "vineyard");
  const streams = plan.streams.map(streamOf),
    told = plan.height,
    water = (q) => Math.max(0, Math.min(Infinity, ...streams.map(({ p, reach }) => toLine(p, q).d - reach), ...(plan.sea.length ? [inside(plan.sea, q) ? 0 : toLine(plan.sea, q, true).d] : [])));
  plan.height = levelled(told, solid.filter(({ kind }) => kind !== "crane").map(({ kind, x, z, ring }) => {
    const { round } = LANDMARKS[kind];
    return round ? Array.from({ length: 12 }, (_, k) => [x + round * Math.cos((k * Math.PI) / 6), z + round * Math.sin((k * Math.PI) / 6)]) : ring;
  }), water);
  before.set(plan.landmarks, told);
  // All of a block that a square fills is paved, up to the streets around it.
  const paved = solid.filter(({ bound }) => bound).map(({ ring }) => grown(ring, PAVEMENT + 3)),
    { zoneAt } = plan;
  if (paved.length) plan.zoneAt = (q) => (paved.some((ring) => inside(ring, q)) ? "station" : zoneAt(q));
  const ways = [
    ...plan.paths.map((p) => ({ line: curve(p), reach: 1 })),
    ...obstacles(plan).filter(({ line }) => line),
    ...solid.map(({ ring }) => ({ line: [...ring, ring[0]], reach: 1 })),
  ],
    closed = obstacles(plan).flatMap(({ ring }) => (ring ? [ring] : []));
  // Lines of vines follow the slope as it will be, and not as it was before streets and level grounds moved it.
  const slope = plan.landmarks.some(({ kind }) => kind === "vineyard") ? graded(plan).height : plan.height;
  for (const landmark of plan.landmarks) {
    if (landmark.kind !== "vineyard") {
      const lines = landmark.kind === "square" ? plan.trams.map(({ p }) => tramLine(p)) : [];
      landmark.tram = lines.flatMap((line) => Array.from({ length: Math.ceil(lengthOf(line) / 1.5) }, (_, k) => along(line, k * 1.5))).filter((q) => inside(grown(landmark.ring, 3), q)).map((q) => within(landmark, q));
      plan.sites.push({ name: landmark.name ?? LANDMARKS[landmark.kind].name, keep: landmark.ring, buildings: [], landmark: landmark.kind });
    } else {
      Object.assign(landmark, vinesIn(landmark.ring, slope, ways, closed, half));
      closed.push(landmark.ring);
      plan.areas = [...plan.areas, { kind: "grass", ring: landmark.ring }];
    }
    const { kind, ring } = landmark,
      [x, z] = landmark.x === undefined ? middleOf(ring) : [landmark.x, landmark.z];
    if (!landmark.quiet && Math.max(Math.abs(x), Math.abs(z)) < half && !plan.sites3d.some(([, u, v]) => gap([u, v], [x, z]) < 15))
      plan.sites3d = [...plan.sites3d, [landmark.name ?? LANDMARKS[kind].name, Math.round(x), Math.round(z), kind === "square" || kind === "castle" ? 0.8 : 0.6]];
  }
}
/** The place and the size of a square in a block that fill() has measured: along a side that the plan leaves open it lies in the middle of the block. */
function sized(square, all) {
  const { told: { wide, deep }, x, z } = square,
    by = within(square, [all.x, all.z]),
    [u, v] = onMap(square, [wide === undefined ? by[0] : 0, deep === undefined ? by[1] : 0]);
  return { x: x + u, z: z + v, wide: wide ?? Math.max(SQUARE.least, all.wide), deep: deep ?? Math.max(SQUARE.least, all.deep) };
}
/** The degrees by which the model of a landmark is turned at its place, as the plan tells or as suits the place. */
function turnAt(landmark, list, half, all) {
  const { kind, x, z, told } = landmark;
  if (kind === "square") return degrees(told.turn ?? wayOf([x, z], list.filter(({ name }) => name.startsWith("a street"))));
  if (told.turn !== undefined) return degrees(told.turn - LANDMARKS[kind].looks);
  return facings(landmark, list, half, all.filter((o) => o.kind === "square" && kind !== "crane"))[0].turn;
}
/** A point of the map in the metres of a landmark, the other way round of onMap(). */
function within({ x, z, turn }, [u, v]) {
  const a = (turn * Math.PI) / 180,
    [c, s] = [Math.cos(a), Math.sin(a)],
    [dx, dz] = [u - x, v - z];
  return [dx * c - dz * s, dx * s + dz * c].map((n) => Math.round(n * 10) / 10);
}

/** The ground that streets may not be led on into, for the `landmarks` as a plan tells them. */
export const groundsOf = (landmarks) => landmarks.flatMap(({ kind, x, z, turn = 0, wide = SQUARE.least, deep = SQUARE.least }) => {
  if (kind === "vineyard" || !LANDMARKS[kind] || ![x, z].every(Number.isFinite)) return [];
  if (kind === "square") return [rectangle(x, z, wide, deep, -turn)];
  const r = Math.max(LANDMARKS[kind].wide, LANDMARKS[kind].deep) / 2; // whichever way it will face
  return [Array.from({ length: 12 }, (_, k) => [x + r * Math.cos((k * Math.PI) / 6), z + r * Math.sin((k * Math.PI) / 6)])];
});

/** What the engine needs of a landmark. */
export function forEngine({ kind, x, z, turn, look, wide, deep, tram, rows, hut }) {
  const fine = (n) => Math.round(n * 100) / 100;
  if (kind === "vineyard") return { kind, ...(([a, b]) => ({ x: fine(a), z: fine(b) }))(rows.length ? middleOf(rows.flat().length > 2 ? [rows[0][0], rows[0].at(-1), rows.at(-1).at(-1), rows.at(-1)[0]] : rows[0]).map((n, k) => (Number.isFinite(n) ? n : rows[0][0][k])) : [0, 0]), rows, ...(hut ? { hut } : {}) };
  return { kind, x: fine(x), z: fine(z), ...(turn ? { turn } : {}), ...(look ? { look } : {}), ...(kind === "square" ? { wide: fine(wide), deep: fine(deep) } : {}), ...(tram?.length ? { tram } : {}) };
}

const closestOf = (q, list) => list.map((o) => ({ name: o.name, d: o.ring ? (inside(o.ring, q) ? -1 : toLine(o.ring, q, true).d) : toLine(o.line, q).d - o.reach })).sort((a, b) => a.d - b.d)[0].name;

/**
 * Why a street is too steep that would not be on the ground as the plan tells it: as a landmark near `place` needs level
 * ground. Null if it is as steep there.
 */
export function levelledFor(plan, place, isSteep) {
  const height = before.get(plan.landmarks);
  // Without the landmark the ground below the streets would have been cut and filled just as well.
  if (!height || isSteep(graded({ ...plan, landmarks: [], height }).height)) return null;
  // Only what stands on a slope has changed the ground.
  const uneven = ({ ring }) => [middleOf(ring), ...ring].some((q) => Math.abs(plan.height(q) - height(q)) > 0.05);
  const near = plan.landmarks.filter((o) => o.kind !== "vineyard" && o.kind !== "crane" && uneven(o)).map(({ kind, ring, told }) => ({ kind, told, d: toLine(ring, place, true).d })).sort((a, b) => a.d - b.d)[0];
  if (!near) return null;
  return `The ground there was made level for the ${near.kind} at ${at([near.told.x, near.told.z])}. Move that to gentler ground, or let \`height\` rise by less than 15% around it: a broader hill, not one at the edge of the town.`;
}
/** What a European town would show as in Korea: buildings and graves. */
export function foreignFaults(plan) {
  if (plan.theme !== "european") return [];
  return [
    ...plan.sites.flatMap(({ known, keep }) => (known ? [`"${known[0]}" at ${at(middleOf(keep))} is \`known\`, and would be a Korean building. Take one of the \`landmarks\` instead: a "square" has the stalls of a market, and a "townhall", "church" or "chapel" stands for other public buildings.`] : [])),
    ...plan.areas.flatMap(({ kind, ring }) => (kind === "cemetery" ? [`The cemetery at ${at(middleOf(ring))} would have the mounds of Korean graves. A \`church\` of the \`landmarks\` has a churchyard. Leave the cemetery out.`] : [])),
  ];
}

const FRONT = { from: 6, to: 34, step: 4 }; // metres from the edge of a square to the houses on it
/** A square of a complete() plan needs houses on two of its sides, or it lies in the fields. */
export function bareSquares(plan, buildings) {
  const solid = [...buildings.map(({ p }) => p), ...plan.landmarks.flatMap(({ kind, ring }) => (ring && kind !== "square" && kind !== "vineyard" && kind !== "farmstead" ? [ring] : []))];
  return plan.landmarks.flatMap((square) => {
    if (square.kind !== "square" || square.small) return [];
    const { x, z, wide, deep, told } = square,
      built = (u, v) => {
        const [dx, dz] = onMap(square, [u, v]);
        for (let d = 0; d <= FRONT.to - FRONT.from; d += FRONT.step) {
          const far = 1 + (FRONT.from + d) / Math.max(Math.abs(u), Math.abs(v));
          if (solid.some((ring) => inside(ring, [x + dx * far, z + dz * far]))) return true;
        }
        return false;
      },
      // Five places on each side, straight out from it or a little fanned.
      count = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([a, b]) =>
        [-0.8, -0.4, 0, 0.4, 0.8].filter((k) => built(((a || k) * wide) / 2, ((b || k) * deep) / 2)).length >= 2).length;
    return count >= 2 ? [] : [`The square at ${at([told.x, told.z])} has houses on ${count ? "only one side" : "none of its sides"}, and lies in the open. Let zoneAt() tell "burgher" on the far side of the streets around it, and close those blocks with streets behind the houses, 40 to 60 m away.`];
  });
}

/** Which path leads right through an outline. Through its gate one may come in, but not go out again on another side. */
const through = (plan, outline) => plan.paths.find((p) => ![p[0], p.at(-1)].some((q) => inside(outline, q)) && crosses(curve(p), grown(outline, -3)));
/** A path that leads through a landmark, led around it where it first does so, or in the pieces before and behind it. Null if it has to stay. */
function detour(p, ring, list, half) {
  const { off, least, step, close } = AROUND,
    line = curve(p),
    long = lengthOf(line),
    wall = grown(ring, off),
    core = grown(ring, -AROUND.graze),
    n = wall.length;
  const runs = [];
  for (let k = 0; k <= Math.ceil(long / step); k++) {
    const s = Math.min(long, k * step);
    if (!inside(wall, along(line, s))) continue;
    if (runs.length && s - runs.at(-1)[1] < step + 1e-6) runs.at(-1)[1] = s;
    else runs.push([s, s]);
  }
  /** What stays of it, in places so close that it runs as it did before. */
  const part = (a, b) => {
      const pieces = Math.ceil((b - a) / (2 * close));
      return Array.from({ length: pieces + 1 }, (_, k) => along(line, a + ((b - a) * k) / pieces));
    },
    run = runs.map(([a, b]) => [Math.max(0, a - step), Math.min(long, b + step)]).find(([a, b]) => crosses(Array.from({ length: Math.ceil((b - a) / step) + 1 }, (_, k) => along(line, Math.min(b, a + k * step))), core));
  if (!run) return null;
  const [from, to] = run,
    [q, o] = [along(line, from), along(line, to)],
    // toLine() counts a side by the corner at its end.
    [a, b] = [q, o].map((e) => toLine(wall, e, true).i % n),
    corners = (first, last) => {
      const all = [];
      for (let k = first; k !== last; k = (k + 1) % n) all.push(wall[k]);
      return all;
    },
    ways = [[q, ...corners(a, b), o], [q, ...corners(b, a).reverse(), o]].filter((way) =>
      way.every((e) => e.every((v) => Math.abs(v) < half)) && !crosses(way, core) &&
      list.every((e) => (e.ring ? !crosses(way, e.ring) : way.slice(1, -1).every((c) => toLine(e.line, c).d > e.reach) && (e.name !== "the water" || !crossed(way, e.line)))),
    ).sort((x, y) => lengthOf(x) - lengthOf(y));
  if (!ways.length) {
    // It may begin beside the wall, and then no piece is left there.
    const rest = [[0, from], [to, long]].filter(([x, y]) => y - x > least);
    return rest.length ? rest.map(([x, y]) => part(x, y)) : null;
  }
  // Places a few metres apart, or the curve through them would swing into the walls between far ones.
  const [start, end] = [from > close + 1 ? from - close : 0, to < long - close - 1 ? to + close : long],
    way = [along(line, start), ...ways[0], along(line, end)],
    round = way.flatMap((e, k) => {
      const pieces = k ? Math.ceil(gap(way[k - 1], e) / close) : 1;
      return Array.from({ length: pieces }, (_, m) => (m === pieces - 1 ? e : [0, 1].map((v) => way[k - 1][v] + ((e[v] - way[k - 1][v]) * (m + 1)) / pieces)));
    });
  return [[...(start ? part(0, start).slice(0, -1) : []), ...round, ...(end < long ? part(end, long).slice(1) : [])]];
}
/** The plan with paths that go around a landmark that they were led through, on the shorter side that is free, or else end before its walls. */
export function aroundLandmarks(plan) {
  if (!plan.landmarks.some(({ kind }) => kind !== "square")) return plan;
  const ponds = plan.ponds.map(({ p }) => ({ name: "a pond", ring: grown(p, AROUND.off) }));
  let paths = plan.paths;
  plan.landmarks.forEach(({ kind, ring }, i) => {
    if (kind === "square" || kind === "vineyard") return;
    const list = [...obstacles(plan, i), ...ponds],
      led = (p, left, again) => {
        const next = left && (again || through({ paths: [p] }, ring)) ? detour(p, ring, list, plan.size / 2) : null;
        return next ? next.flatMap((piece) => led(piece, left - 1, true)) : [p];
      };
    // One may lead through it more than once.
    paths = paths.flatMap((p) => led(p, 6));
  });
  return paths.length === plan.paths.length && paths.every((p, i) => p === plan.paths[i]) ? plan : { ...plan, paths };
}
/** The plan with more landmarks that are settled already. The ground from before its own ones is remembered for these as well. */
export function withMore(plan, more) {
  const landmarks = [...plan.landmarks, ...more];
  if (before.has(plan.landmarks)) before.set(landmarks, before.get(plan.landmarks));
  return { ...plan, landmarks };
}
/** Metres from a place to the water. */
const shoreFrom = (plan, q) => Math.min(Infinity, ...plan.streams.map(streamOf).map(({ p, w }) => toLine(p, q).d - w / 2), ...(plan.sea.length ? [toLine(plan.sea, q, true).d] : []));
/** The closest place around a landmark where it meets nothing, as { x, z, turn } and the size of a square, or null. */
function roomNear(plan, landmark, list, { step, reach }) {
  const { kind, x, z, told } = landmark,
    half = plan.size / 2,
    trams = kind === "square" ? [] : plan.trams.map(({ p }) => tramLine(p));
  for (let r = step; r <= reach; r += step)
    for (let k = 0; k < 16; k++) {
      const q = [x + r * Math.sin((k * Math.PI) / 8), z + r * Math.cos((k * Math.PI) / 8)].map(Math.round);
      if (kind === "crane" && shoreFrom(plan, q) >= ARM) continue;
      // There it may look another way.
      const moved = { ...landmark, x: q[0], z: q[1] };
      moved.turn = turnAt(moved, list, half, plan.landmarks);
      // A square of which one side was left open is measured anew.
      if (kind === "square" && (told.wide === undefined || told.deep === undefined)) {
        const all = fill(moved, list, half);
        if ((told.wide === undefined && all.wide < SQUARE.least) || (told.deep === undefined && all.deep < SQUARE.least)) continue;
        Object.assign(moved, sized(moved, all));
      }
      const there = outlineOf(moved);
      if (!hit(there, list, half) && !(kind !== "square" && through(plan, there)) && !trams.some((line) => between(line, there) < 2.6)) return { x: moved.x, z: moved.z, turn: moved.turn };
    }
  return null;
}

/** What is wrong with the landmarks of a complete() plan. Where one finds no room, a place nearby that has it is told. */
export function landmarkFaults(plan) {
  const half = plan.size / 2,
    faults = [];
  plan.landmarks.forEach((landmark, i) => {
    const { kind, ring, x, z } = landmark;
    if (kind === "vineyard") {
      if (ring.some((q) => q.some((n) => Math.abs(n) > half + 1))) faults.push(`The vineyard around ${at(middleOf(ring))} reaches beyond the town, which ends ${half} m from its middle. Keep its \`ring\` within.`);
      else if (!landmark.rows.length) faults.push(`The vineyard around ${at(middleOf(ring))} has no room for a line of vines. Its \`ring\` holds ${Math.round(Math.abs(areaOf(ring)))} m², less what water, streets and other places take. Give it 800 m² or more of free ground.`);
      return;
    }
    const list = obstacles(plan, i),
      { told } = landmark,
      called = `The ${kind} at ${at([told.x, told.z])}`,
      trams = kind === "square" ? [] : plan.trams.map(({ p }) => tramLine(p)),
      beside = (q) => kind !== "crane" || shoreFrom(plan, q) < ARM,
      { wide, deep } = { ...LANDMARKS[kind], ...landmark },
      met = hit(ring, list, half);
    if (landmark.small) {
      if (Math.max(Math.abs(told.x), Math.abs(told.z)) >= half) faults.push(`${called} lies beyond the town, which ends ${half} m from its middle.`);
      else if (roomAt([told.x, told.z], list) < -PAVEMENT || !Math.min(...landmark.small)) faults.push(`${called} has its middle on ${closestOf([told.x, told.z], list)}. Put it into the middle of a block of 60 by 50 m or so, with streets on all sides.`);
      else faults.push(`${called} has only ${landmark.small.map(Math.round).join(" by ")} m between the streets. It takes ${SQUARE.least} by ${SQUARE.least} m, and 50 by 40 m look best. Put its middle into a larger block, or move the streets apart.`);
      return;
    }
    if (met) {
      const near = roomNear(plan, landmark, list, SEARCH),
        place = near && [near.x, near.z];
      faults.push(`${called} takes ${Math.round(wide)} by ${Math.round(deep)} m, but meets ${met}. ${place ? `It fits at ${at(place)}.` : `There is no room for it within ${SEARCH.reach} m. Leave a larger block free${kind === "crane" ? " beside the water" : " of streets"}.`}`);
    }
    for (const line of trams) if (between(line, ring) < 2.6) faults.push(`The tram from ${at(line[0])} runs into the ${kind} at ${at([told.x, told.z])}.`);
    const crossing = kind === "square" ? undefined : through(plan, ring);
    if (crossing) faults.push(`The path from ${at(crossing[0])} runs through the ${kind} at ${at([told.x, told.z])}. End it before its door, or lead it around.`);
    if (!met && !beside([x, z])) faults.push(`${called} has no water below its arm. Put it 4 to 6 m from the edge of a river or the sea, on a quay.`);
  });
  return faults;
}
