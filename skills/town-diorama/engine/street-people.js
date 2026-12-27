import * as T from "three";
import { dress, heightOf, topOf, wearsOf } from "./people-figures.js";
import { noise } from "./region-facades.js";
import { isMajor, isRamp } from "./road-flow.js";
import { reserved } from "./street-lamps.js";

// People on the pavements, footpaths and crossings of the regional close-up. Nobody was
// counted: where they are is invented, but always the same, with more of them where there
// are shops, station exits and stops. These stand and wait or talk. Who walks is in strolls.js and
// traffic.js.
// How they look is in people-figures.js. Wider views leave them out.

export { finePersonShape, peopleMaterial, personShape } from "./people-figures.js";

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES;

/** Most figures of a chunk, and the width of a view in units up to which they are drawn. */
export const PEOPLE_LIMIT = { desktop: 1500, compact: 260 };
export const PEOPLE_SEEN = { desktop: 5, compact: 2.5 };
/** The same for the finer figures, which phones do without, and how close they are to who walks there, in units. */
export const PEOPLE_FINE = { desktop: 1.1, compact: 0 };
export const FINE_NEAR = 50 / METRES;
const STEP = 8, // metres along a street between two places to try
  BORDER = 0.02, // units; everyone belongs to one chunk
  APART = 0.75, // metres between two people, at least
  COMPANY = 0.62; // part of those who have somebody to talk to
// How many of the places along a street are taken where nothing draws people, and where
// everything does.
const QUIET = { street: 0.008, lane: 0.006, path: 0.012 },
  CROWDED = 0.24;
// Metres around a place that draws people, and how strongly.
const DRAWS = { shop: [32, 0.22], exit: [70, 1.2], stop: [26, 0.4], crossing: [22, 0.25] };
/** How far the legs of who stands are apart, where 1 is a full stride. */
export const REST = 0.22;
const LANES = new Set(["minor", "service"]);
const CLOSED = new Set(["rail", "runway", "motorway", "trunk"]);

const part = (n) => n - Math.floor(n);

/** How much draws people at a point, from 0 to 1. `places` are [x, z, kind]. */
export function crowdOf(places) {
  const CELL = 80 / METRES,
    cells = new Map(),
    key = (x, z) => Math.floor(x / CELL) * 8192 + Math.floor(z / CELL);
  for (const place of places) {
    const k = key(place[0], place[1]);
    if (cells.has(k)) cells.get(k).push(place);
    else cells.set(k, [place]);
  }
  return (x, z) => {
    let sum = 0;
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1])
        for (const [u, v, kind] of cells.get(key(x + i * CELL, z + j * CELL)) ?? []) {
          const [reach, pull] = DRAWS[kind],
            d = Math.hypot(u - x, v - z) * METRES;
          if (d < reach) sum += pull * (1 - d / reach);
        }
    return Math.min(1, sum);
  };
}

/**
 * The people of a chunk as { x, z, y, ux, uz, look }, where ux, uz is the way
 * they face. `index` is that of regional-streets.js, `size` the chunk's in units.
 * `zebras` are its crossings { x, z, ux, uz, seg }, `posts` what stands on its pavements
 * and `places` what draws people. `visitors` are more of them, off the streets, as { x, z, ux,
 * uz, look }. `standing(x, z)` is the level of the pavement, and `blocked(x, z, metres)` tells what else is
 * in the way.
 */
export function placePeople(index, chunk, [wide, deep], { zebras, posts, places, visitors = [], standing, blocked }, compact = false) {
  const most = PEOPLE_LIMIT[compact ? "compact" : "desktop"],
    crowd = crowdOf(places),
    people = [];
  const taken = new Map(), // people and posts, in cells of 4 m
    cell = (n) => Math.floor((n * METRES) / 4),
    put = (x, z, item) => {
      const k = cell(x) * 65536 + cell(z);
      if (taken.has(k)) taken.get(k).push(item);
      else taken.set(k, [item]);
    };
  const inside = (x, z) =>
    x > chunk.x + BORDER && x < chunk.x + wide - BORDER && z > chunk.z + BORDER && z < chunk.z + deep - BORDER;
  const shelters = posts.filter((o) => !o.radius);
  for (const o of posts) if (o.radius) put(o.x, o.z, { ...o, room: o.radius + 0.35 });

  function crowded(x, z) {
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1])
        for (const o of taken.get((cell(x) + i) * 65536 + cell(z) + j) ?? [])
          if (Math.hypot(o.x - x, o.z - z) * METRES < o.room) return true;
    return shelters.some((o) => {
      const dx = (x - o.x) * METRES,
        dz = (z - o.z) * METRES;
      return (
        Math.abs(dx * o.ex + dz * o.ez) < o.along + 0.4 && Math.abs(dz * o.ex - dx * o.ez) < o.across + 0.4
      );
    });
  }
  /** Whether a carriageway other than `own`, a track or a bridge is there. */
  const onRoad = (x, z, own) =>
    index.near(x, z, index.across).some(({ seg, foot }) => {
      const d = foot.d * METRES;
      if (seg.deck) return d < seg.w / 2 + 2;
      if (seg.kind === "rail") return d < Math.max(4.5, seg.w / 2) + 2;
      if (seg.line === own) return false;
      return d < seg.w / 2 + 0.3;
    });
  const walled = (x, z) => {
    const r = 0.45 / METRES;
    return index.built(x, z, 0.5) || [[r, 0], [-r, 0], [0, r], [0, -r]].some(([u, v]) => index.built(x + u, z + v));
  };
  const barred = (x, z, own) =>
    !inside(x, z) || crowded(x, z) || reserved(x, z) || blocked(x, z, 0.4) || onRoad(x, z, own) || walled(x, z);
  function add(x, z, ux, uz, look, own) {
    if (people.length >= most || barred(x, z, own)) return null;
    const person = { x, z, y: standing(x, z), ux, uz, look, room: APART };
    people.push(person);
    put(x, z, person);
    return person;
  }
  // Crossings first, as they are few and in full view. Those over which nobody walks have some who wait.
  for (const { x, z, ux, uz, seg } of zebras) {
    if (seg.deck || people.length > most * 0.4) continue;
    const count = Math.floor(noise(x, z) * 1.6 + crowd(x, z) * 2.6);
    for (let k = 0; k < count; k++) {
      const m = noise(x + k, z - k),
        side = part(m * 7) < 0.5 ? -1 : 1,
        s = (part(m * 13) - 0.5) * 3,
        t = side * (seg.w / 2 + 0.6 + 1.1 * m);
      add(x + (ux * s - uz * t) / METRES, z + (uz * s + ux * t) / METRES, side * uz, -side * ux, m, seg.line);
    }
  }

  // Who comes to a well-known place, before its door.
  for (const { x, z, ux, uz, look } of visitors) if (people.length < most * 0.6) add(x, z, ux, uz, look);

  // Then the pavements. Every place draws a number once, and the most likely ones are
  // filled first, so that a limit thins the crowd evenly.
  const spots = [];
  function spot(x, z, seg, sides, base) {
    if (!inside(x, z)) return;
    const own = sides.map((side) => noise(x * 3 + side, z * 3));
    if (own.every((n) => n >= CROWDED)) return; // not even in the densest crowd
    const chance = base + (CROWDED - base) * crowd(x, z);
    sides.forEach((side, i) => {
      if (own[i] < chance) spots.push({ x, z, seg, side, rank: own[i] / chance });
    });
  }
  for (const road of chunk.roads ?? []) {
    if (CLOSED.has(road.kind) || road.bridge || road.flow?.bus) continue;
    if (road.kind === "path") {
      let next = STEP / 2; // goes on over the bends
      for (let i = 1; i < road.p.length; i++) {
        const [a, b] = [road.p[i - 1], road.p[i]],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) * METRES,
          seg = { a, length: l, ux: ((b[0] - a[0]) * METRES) / l, uz: ((b[1] - a[1]) * METRES) / l, w: 0, path: true };
        let s = next;
        for (; s < l; s += STEP)
          spot(a[0] + (seg.ux * s) / METRES, a[1] + (seg.uz * s) / METRES, seg, [1], QUIET.path);
        next = s - l;
      }
      continue;
    }
    if (isRamp(road) && isMajor(road)) continue;
    const base = LANES.has(road.kind) ? QUIET.lane : QUIET.street;
    for (const seg of index.segments(road)) {
      if (seg.deck) continue;
      const l = seg.l * METRES;
      // Counted from the start of the road, so that short pieces do not lose their share.
      for (let s = STEP - (seg.from % STEP); s < l; s += STEP)
        spot(seg.a[0] + (seg.ux * s) / METRES, seg.a[1] + (seg.uz * s) / METRES, seg, [-1, 1], base);
    }
  }
  spots.sort((p, q) => p.rank - q.rank || p.x - q.x || p.z - q.z);
  for (const { x, z, seg, side } of spots) {
    if (people.length >= most) break;
    const n = noise(z + side, x),
      twin = seg.path ? null : index.twin(seg, x, z);
    // No pavement on the median of a divided road.
    if (twin && !twin.alone && side === -twin.travel) continue;
    // On a lane without a pavement people keep to its edge.
    const raised = isMajor(seg) || !LANES.has(seg.kind),
      out = seg.path ? 1.2 + 0.5 * n : seg.w / 2 + (raised ? 0.55 + 1.9 * n : 0.1 + 0.6 * n),
      shift = (part(n * 23) - 0.5) * STEP * 0.8;
    const at = (s) => [
      x + (seg.ux * (shift + s) - seg.uz * side * out) / METRES,
      z + (seg.uz * (shift + s) + seg.ux * side * out) / METRES,
    ];
    // Two face each other, and who is alone looks at the street.
    if (part(n * 31) < COMPANY) {
      if (add(...at(0), seg.ux, seg.uz, n, seg.line)) add(...at(0.85), -seg.ux, -seg.uz, part(n * 41), seg.line);
    } else add(...at(0), seg.uz * side, -seg.ux * side, n, seg.line);
  }
  return people;
}

/**
 * One mesh for `people` of placePeople(), or null if there are none. `fine` is their shape from close by, see
 * bringClose().
 */
export function crowdMesh(people, figure, material, fine = null) {
  if (!people.length) return null;
  const clothes = dress(people),
    mesh = new T.InstancedMesh(figure.clone(), material, people.length), // whose shape gets numbers for each of them
    dummy = new T.Object3D();
  people.forEach((person, i) => {
    const { x, z, y, ux, uz } = person,
      tall = heightOf(person);
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, Math.atan2(-uz, ux), 0);
    dummy.scale.set(tall / METRES, tall * VERTICAL, tall / METRES);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, topOf(clothes[i]));
  });
  mesh.geometry.setAttribute("stride", new T.InstancedBufferAttribute(new Float32Array(people.flatMap(({ sits }) => [sits ? 0 : REST, 0])), 2));
  mesh.geometry.setAttribute("wears", new T.InstancedBufferAttribute(new Float32Array(clothes.flatMap(wearsOf)), 4));
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  Object.assign(mesh.userData, { people: true, fine });
  return mesh;
}
/** Shows a crowd in its shape for close by, or in the plain one. The other waits as `spare`, see near-cache.js. */
export function bringClose(mesh, close) {
  const { userData, geometry } = mesh;
  if (!userData.fine || Boolean(userData.close) === close) return;
  userData.close = close;
  if (!userData.spare) {
    userData.spare = userData.fine.clone();
    for (const name of ["stride", "wears"]) userData.spare.setAttribute(name, geometry.attributes[name]);
  }
  [mesh.geometry, userData.spare] = [userData.spare, geometry];
}
