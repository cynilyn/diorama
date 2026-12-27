// Draws every part of a town close up and prints which trees, cars and people of the engine lie on ground
// that maker/taken.mjs lists as taken. Run by added.test.js: node tests/added.mjs <name of an example> [phone]
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { example } from "./examples.mjs";
import { shared } from "./overlap.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

const town = example(process.argv[2]);
registerTown(town);
registerHooks({ load: (url, context, next) => (url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context)) });
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      own = { canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) });
    canvas.getContext = () => context;
    return canvas;
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
globalThis.window = { matchMedia: () => ({ matches: process.argv[3] === "phone" }), navigator: { userAgent: "" } };

const T = await import("three"),
  { addRegion, loadRegion, regionGround } = await import("#engine/region.js"),
  { bridgeDetails } = await import("#engine/bridge-detail.js"),
  { pavementOf } = await import("#engine/road-metres.js"),
  { VERTICAL } = await import("#engine/walk-path.js"),
  { drawParkGate } = await import("#engine/park-gates.js"),
  { pocketLamps } = await import("#engine/pocket-parks.js"),
  { noise } = await import("#engine/region-facades.js"),
  { outlineOf } = await import("#engine/court-beds.js"),
  { plannedLots } = await import("#engine/lot-surface.js"),
  { strollAt } = await import("#engine/strolls.js"),
  { sites } = await import("#engine/town-sites.js"),
  { inside, toLine } = await import("#maker/geometry.mjs"),
  { createTaken, streetThing, thingsOf } = await import("#maker/taken.mjs"),
  { complete, layOut } = await import("#maker/town.mjs"),
  { clearAt } = await import("#maker/ways-in.mjs"),
  { plan } = await import(pathToFileURL(`${town}plan.mjs`).href);
/** Below a home on columns cars stand within 5.3 m of the street, and nobody else. */
function partsOf({ p, stilts, site }) {
  // Cars are in all of a car park with storeys, and nobody else.
  if (plan.sites?.[site]?.known?.[1] === "parkingdeck") return [{ kind: "hall", ring: p }];
  if (!stilts) return [{ kind: "building", ring: p }];
  const [a, b, c] = p,
    l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    way = Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * (5.3 / l),
    into = ([x, z]) => [x - (b[1] - a[1]) * way, z + (b[0] - a[0]) * way];
  return [{ kind: "hall", ring: [a, b, into(b), into(a)] }, { kind: "building", ring: [into(a), into(b), ...p.slice(2)] }];
}
const laid = layOut(plan),
  taken = createTaken();
taken.add(...thingsOf(complete(plan), laid.streets), ...laid.streets.map(streetThing), ...laid.buildings.flatMap(partsOf));
// Nobody parks before a barrier, and nothing grows there.
taken.add(...laid.ways.filter(({ gate }) => gate).map(({ gate }) => ({ kind: "gate", ring: clearAt(gate) })));

// What people would walk into at a barrier: its island, the booth, the machines and the posts, but not the arm that is up.
const BODY = 0.2, // metres from the middle of somebody to their side
  stands = laid.ways.filter(({ gate }) => gate).flatMap(({ gate: { at: [x, z], u: [ux, uz], booth } }) => {
    const found = [];
    drawParkGate({ bar() {}, box(u, v, wide, deep, from) {
      if (from < 1.8) found.push({ x: x + u * uz + v * ux, z: z - u * ux + v * uz, ux, uz, long: deep / 2 + BODY, wide: wide / 2 + BODY });
    } }, { booth, foot: -0.3 }, false);
    return found;
  });
const { group, update, walkMap } = addRegion(new T.Scene()),
  fixed = new Set(group.children),
  half = plan.size / 300,
  seen = { tree: 0, car: 0, person: 0, way: 0 },
  found = {},
  matrix = new T.Matrix4();
/** How many metres a place lies within a thing. */
const depthIn = ({ ring, kind, p, w }, q) => (ring && kind !== "stream" ? (inside(ring, q) ? toLine(ring, q, true).d : 0) : w / 2 - toLine(p, q).d);
const small = new Map(), // trunks, hedges and cars by cells of 4 m, as { kind, x, z, ux, uz, long, wide }
  cellOf = (x, z) => `${Math.floor(x / 4)} ${Math.floor(z / 4)}`;
function keep(kind, mesh, long, wide) {
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const e = matrix.elements,
      size = Math.hypot(e[0], e[2]) * 150,
      o = { kind, x: e[12] * 150, z: e[14] * 150, ux: (e[0] * 150) / size, uz: (e[2] * 150) / size, long: long * (kind === "car" ? size : 1), wide: wide * (kind === "car" ? size : 1) },
      k = cellOf(o.x, o.z);
    if (!small.has(k)) small.set(k, []);
    small.get(k).push(o);
  }
}
const modelled = (x, z) => sites.some(({ box: [x0, x1, z0, z1] }) => x / 150 > x0 && x / 150 < x1 && z / 150 > z0 && z / 150 < z1);
// Metres that somebody may walk into a place: an apron is paved, and what is tall has a metre around it.
const LEAST = { building: 0, hall: 0, tall: 1, apron: Infinity };
const postsBy = new Map(), // lamps and lights by the same cells
  touched = new Set(); // those that somebody walks into
/** Everybody who walks, where they really are, all the way there and back. */
function follow(strolls) {
  const at = [];
  for (const o of strolls) {
    const { path, pace } = o,
      cycle = (path.length * (path.closed ? 1 : 2)) / pace;
    for (let t = 0; t < cycle; t += 0.4 / pace) {
      const [x, z] = strollAt(o, t, at);
      seen.way++;
      if (modelled(x, z)) continue;
      const under = taken.near([x, x, z, z], 1).filter((thing) => thing.kind !== "site" && thing.kind !== "gate" && depthIn(thing, [x, z]) > (LEAST[thing.kind] ?? 0.3)).map(({ kind }) => kind),
        // The pavement of a bridge leads over the water beside its carriageway.
        paved = laid.streets.some(({ p, w, kind }) => toLine(p, [x, z]).d < w / 2 + pavementOf({ kind })),
        hits = new Set(under.includes("street") ? under.filter((kind) => kind === "building") : under.filter((kind) => kind !== "stream" || !paved));
      for (const i of [-4, 0, 4])
        for (const j of [-4, 0, 4])
          for (const { kind, x: u, z: v, ux, uz, long, wide } of small.get(cellOf(x + i, z + j)) ?? []) {
            const [dx, dz] = [x - u, z - v];
            if (Math.abs(dx * ux + dz * uz) < long && Math.abs(dz * ux - dx * uz) < wide) hits.add(kind);
          }
      for (const i of [-4, 0, 4])
        for (const j of [-4, 0, 4])
          for (const { x: u, z: v } of postsBy.get(cellOf(x + i, z + j)) ?? []) if (Math.hypot(x - u, z - v) < 0.35) touched.add(`${Math.round(u)},${Math.round(v)}`);
      if (stands.some(({ x: a, z: b, ux, uz, long, wide }) => Math.abs((x - a) * ux + (z - b) * uz) < long && Math.abs((z - b) * ux - (x - a) * uz) < wide)) hits.add("barrier");
      for (const kind of hits) (found[`${o.friend ? "friend" : "walker"} on ${kind}`] ??= []).push([x, z].map(Math.round));
    }
  }
}
function look(what, mesh) {
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const [x, z] = [matrix.elements[12], matrix.elements[14]],
      q = [x * 150, z * 150];
    seen[what]++;
    // What a model of the town brings along stands where its author wants it.
    if (sites.some(({ box: [x0, x1, z0, z1] }) => x > x0 && x < x1 && z > z0 && z < z1)) continue;
    const under = taken.near([q[0], q[0], q[1], q[1]], 1).filter((thing) => thing.kind !== "site" && depthIn(thing, q) > 0.3).map(({ kind }) => kind);
    // Cars and people are on the streets, and with these on bridges.
    if (what !== "tree" && under.includes("street") && !(what === "car" && under.includes("gate"))) continue;
    if (what === "person" && under.includes("gate")) continue;
    if (what === "car" && under.every((kind) => kind === "hall")) continue;
    // Who stands on a golf course plays there.
    if (what === "person" && under.every((kind) => kind === "hole")) continue;
    for (const kind of under) (found[`${what} on ${kind}`] ??= []).push(q.map(Math.round));
  }
}
/** Notes every shape with a corner that is nowhere, which three.js draws without a word until it asks for its size. */
function sound(part) {
  part.traverse(({ geometry, name, type }) => {
    for (const [what, { array, itemSize }] of Object.entries(geometry?.attributes ?? {}))
      if (array?.some(Number.isNaN)) (found[`${what} of a ${name || type} without a number`] ??= []).push(Math.floor(array.findIndex(Number.isNaN) / itemSize));
  });
}
sound(group);
const done = new Set(),
  pocketsDrawn = [], // the middles of the pocket parks and the vertices of each
  cornersDrawn = [], // the same of the green corners
  posts = []; // lamps, lights, poles, shelters and the goods of shops, as in `small`
for (let x = -half + 0.5; x < half + 0.4; x++)
  for (let z = -half + 0.5; z < half + 0.4; z++) {
    const camera = new T.OrthographicCamera(-0.8, 0.8, 0.8, -0.8, -70, 220),
      at = new T.Vector3(x, 0.05, z);
    camera.position.setFromSphericalCoords(58, 0.5, 0.4).add(at);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    for (let n = 0; update(camera, 0); n++) if (n > 3000) throw new Error("The view does not settle.");
    for (const near of group.children) {
      if (fixed.has(near) || done.has(near)) continue;
      done.add(near);
      sound(near);
      const { crowds, fleet, thickets, pockets } = near.userData;
      for (const { kind, x, z, vertices } of pockets) (kind === "pocket" ? pocketsDrawn : cornersDrawn).push([x * 150, z * 150, vertices]);
      for (const { x, z, ex, ez, along, across, radius } of near.userData.posts) posts.push({ kind: along ? (across > 1 ? "stairs" : "shelter") : radius > 0.25 ? "goods" : "post", x: x * 150, z: z * 150, ux: ex, uz: ez, long: along + radius, wide: across + radius });
      for (const mesh of near.children) if (mesh.userData.grove) {
        look("tree", mesh);
        keep("trunk", mesh, 0.3, 0.3);
      }
      for (const mesh of thickets) keep("shrub", mesh, 0.35, 0.35);
      for (const mesh of crowds) look("person", mesh);
      for (const mesh of fleet.whole ? [fleet.whole] : fleet.cells) {
        look("car", mesh);
        keep("car", mesh, 2.1, 0.85);
      }
    }
  }
for (const { kind, x, z } of [...small.values()].flat())
  if (kind === "trunk") for (const i of [-4, 0, 4]) for (const j of [-4, 0, 4]) for (const o of small.get(cellOf(x + i, z + j)) ?? []) {
    const [dx, dz] = [x - o.x, z - o.z];
    if (o.kind === "car" && Math.abs(dx * o.ux + dz * o.uz) < o.long && Math.abs(dz * o.ux - dx * o.uz) < o.wide) (found["tree on car"] ??= []).push([x, z].map(Math.round));
  }
// The engine draws every pocket park that the maker has found, each of them has its light and no other place has one, and no car stands there.
const pockets = laid.areas.filter(({ pocket }) => pocket).map(({ ring }) => ring),
  lights = pocketLamps(loadRegion(), 150, noise).map((q) => q.map((n) => n * 150)),
  // What stands beside the markets and in the yards.
  goods = walkMap.stock.map(({ x, z }) => [x * 150, z * 150]),
  within = (ring, list) => list.filter((q) => inside(ring, q)).length;
// A bed that neighbours share bars no way to a door or a car park, and nothing beside a wall stands on the carriageway.
const waysIn = (plannedLots(walkMap) ?? []).flatMap(({ paving }) => (paving ? [...paving.fronts.map(({ p }) => p), ...paving.drives, ...paving.entries] : [])),
  beds = walkMap.stock.filter(({ half, tree }) => half && tree);
for (const bed of beds) if (outlineOf(bed, 150, 32).some((q) => waysIn.some((ring) => inside(ring, q)))) (found["bed on a way in"] ??= []).push([bed.x, bed.z].map((n) => Math.round(n * 150)));
for (const { kind, x, z, long } of posts) if (kind === "goods")
  for (const { ring, p, w } of taken.near([x, x, z, z], 1).filter((thing) => thing.kind === "street")) if (!ring && toLine(p, [x, z]).d - long < w / 2) (found["goods on a carriageway"] ??= []).push([x, z].map((n) => Math.round(n * 10) / 10));
// The shrubs at the walls stay within what each part of the town may have.
for (const [part, list] of Map.groupBy(walkMap.wallGreens.shrubs, ([x, , z]) => `${Math.floor(x)},${Math.floor(z)}`))
  if (list.length > (process.argv[3] === "phone" ? 260 : 900)) (found["too many shrubs at the walls"] ??= []).push([part, list.length]);
// Whoever walks goes around the posts of a tram.
for (const { x, z } of walkMap.tramPosts)
  if (!posts.some((o) => Math.hypot(o.x - x * 150, o.z - z * 150) < 0.1)) (found["tram post that nobody knows"] ??= []).push([x * 150, z * 150].map(Math.round));
// None of the masts hangs in the air: its foot is on the ground or on the deck of a bridge.
for (const { x, z, y } of walkMap.masts.masts) {
  const over = (y - regionGround(x, z)) / VERTICAL,
    deck = walkMap.roads.some((road) => road.kind === "rail" && road.bridge && toLine(road.p, [x, z]).d * 150 < road.w / 2 + 0.1);
  if (Math.abs(over) > 0.3 && !deck) (found["mast in the air"] ??= []).push([x * 150, z * 150, over].map((n) => Math.round(n * 10) / 10));
}
// The masts of a railway and its cabinets stand in no street, house or car park. On a bridge they are over the water.
for (const { x, z, box } of walkMap.masts.masts)
  for (const q of [[x, z], box].filter(Boolean).map((o) => o.map((n) => n * 150)))
    for (const thing of taken.near([q[0], q[0], q[1], q[1]], 1))
      if (["street", "building", "hall", "parking", "gate"].includes(thing.kind) && depthIn(thing, q) > 0) (found[`mast on ${thing.kind}`] ??= []).push(q.map(Math.round));
for (const ring of pockets) {
  if (within(ring, pocketsDrawn) !== 1) (found["pocket park that is not drawn"] ??= []).push(ring[0].map(Math.round));
  if (within(ring, lights) !== 1) (found["pocket park without light"] ??= []).push(ring[0].map(Math.round));
  for (const { kind, x, z } of [...small.values()].flat()) if (kind === "car" && inside(ring, [x, z])) (found["car on pocket park"] ??= []).push([x, z].map(Math.round));
}
for (const { ring } of laid.areas.filter(({ corner }) => corner)) {
  if (within(ring, cornersDrawn) !== 1) (found["green corner that is not drawn"] ??= []).push(ring[0].map(Math.round));
  // A car from its nose to its tail, whichever part of the town it belongs to.
  for (const { kind, x, z, ux, uz } of [...small.values()].flat())
    if (kind === "car" && [-1.9, 0, 1.9].some((s) => inside(ring, [x + ux * s, z + uz * s]))) (found["car in a green corner"] ??= []).push([x, z].map(Math.round));
  if (within(ring, goods)) (found["goods in a green corner"] ??= []).push(ring[0].map(Math.round));
  if (within(ring, lights)) (found["green corner with a light"] ??= []).push(ring[0].map(Math.round));
  for (const { kind, x, z } of [...small.values()].flat()) if (kind === "person" && inside(ring, [x, z])) (found["person in a green corner"] ??= []).push([x, z].map(Math.round));
  for (const { x, z, kind } of posts) if (inside(ring, [x, z])) (found[`${kind} in a green corner`] ??= []).push([x, z].map(Math.round));
}
if (lights.length !== pocketsDrawn.length) found["lights and pocket parks"] = [[lights.length, pocketsDrawn.length]];
// The bays of the car parks keep off the ground before their barriers, all of them, whether a car stands there or not.
let bays = 0;
const { parks, gates } = loadRegion();
for (const { marks } of parks) for (const row of marks) row.slice(1).forEach(([a, b], i) => {
  bays++;
  for (const { clear } of gates) if (shared([row[i][0], a, b, row[i][1]], clear) * 150 ** 2 > 0.01) (found["bay on gate"] ??= []).push(a.map((n) => Math.round(n * 150)));
});
for (const o of posts) if (o.kind === "post") postsBy.set(cellOf(o.x, o.z), [...(postsBy.get(cellOf(o.x, o.z)) ?? []), o]);
group.traverse(({ userData }) => userData.strolls && follow(userData.strolls));

// How close everybody comes to what is drawn on a bridge: the walls, the railings and the posts, by their triangles.
const map = loadRegion(),
  bridges = map.roads.filter(({ bridge, kind }) => bridge && kind !== "rail" && kind !== "path"),
  masonry = { position: [], index: [], push: (...q) => masonry.position.push(...q.slice(0, 3)) / 3 - 1 };
bridgeDetails(map, regionGround).add(masonry);
const solid = new Map(), // triangles by cells of 2 m
  spot = (n) => Math.floor(n / 2);
for (const { position, index } of [masonry, ...group.children.filter(({ name }) => name === "decks").map(({ geometry: { attributes, index } }) => ({ position: attributes.position.array, index: index.array }))]) {
  for (let i = 0; i < index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => [150, 1 / VERTICAL, 150].map((size, n) => position[3 * index[i + k] + n] * size)),
      [xs, zs] = [0, 2].map((k) => corners.map((q) => q[k]));
    for (let u = spot(Math.min(...xs) - 2); u <= spot(Math.max(...xs) + 2); u++)
      for (let v = spot(Math.min(...zs) - 2); v <= spot(Math.max(...zs) + 2); v++) {
        const key = `${u} ${v}`;
        if (!solid.has(key)) solid.set(key, []);
        solid.get(key).push(corners);
      }
  }
}
/** Metres from the middle of somebody at x, z, whose feet are `y` up, to what stands between their ankles and their head. */
function toSolid(x, z, y) {
  let least = Infinity;
  for (const corners of solid.get(`${spot(x)} ${spot(z)}`) ?? []) {
    let ring = corners;
    for (const [at, way] of [[y + 0.25, 1], [y + 1.6, -1]])
      ring = ring.flatMap((a, i) => {
        const b = ring[(i + 1) % ring.length],
          [p, q] = [a, b].map((o) => (o[1] - at) * way);
        return [...(p >= 0 ? [a] : []), ...(p * q < 0 ? [a.map((n, k) => n + ((b[k] - n) * p) / (p - q))] : [])];
      });
    if (ring.length < 2) continue;
    const flat = ring.map(([a, , b]) => [a, b]);
    least = Math.min(least, inside(flat, [x, z]) ? 0 : toLine(flat, [x, z], true).d);
  }
  return least;
}
const beside = { walkers: 0, friends: 0, crossing: 0, least: Infinity, where: null };
function pass(who, [x, z, up]) {
  if (!solid.has(`${spot(x)} ${spot(z)}`)) return;
  const d = toSolid(x, z, up / VERTICAL);
  if (d > 4) return;
  beside[who]++;
  if (d < beside.least) Object.assign(beside, { least: d, where: [who, +x.toFixed(1), +z.toFixed(1)] });
}
group.traverse(({ userData }) => {
  const at = [];
  for (const o of userData.strolls ?? [])
    for (let t = 0; t < (o.path.length * (o.path.closed ? 1 : 2) + 6) / o.pace; t += 0.2 / o.pace) pass(o.friend ? "friends" : "walkers", strollAt(o, t, at));
  // Who goes over a crossing is somewhere on one of these ways.
  for (const { pts, home } of userData.routes ?? []) for (const list of [pts, home.pts]) list.forEach((q, i) => i && [0, 0.25, 0.5, 0.75].forEach((k) => pass("crossing", q.map((n, j) => list[i - 1][j] + (n - list[i - 1][j]) * k))));
});

// Nor does who goes over a crossing walk into a tub, a trunk or what a shop puts out.
group.traverse(({ userData }) => {
  const solids = [...posts.filter(({ kind }) => kind === "goods"), ...[...small.values()].flat().filter(({ kind }) => kind === "trunk")];
  for (const { pts, home } of userData.routes ?? []) for (const list of [pts, home.pts]) for (const [x, z] of list) {
    const hit = solids.find((o) => Math.hypot(o.x - x, o.z - z) < o.wide + BODY);
    if (hit) (found[`crossing on ${hit.kind}`] ??= []).push([x, z].map(Math.round));
  }
});

// The pavements: what stands on one leaves so many metres on its wider side, and no house reaches onto it.
const clear = {}, // the least metres beside things of a sort, by the kind of the street
  pit = { long: 0.62, wide: 0.62 };
let houses = Infinity; // metres from the closest house to the back of a pavement
const streets = map.roads.filter((road) => pavementOf(road) && !road.bridge && !road.sunk).map((road) => ({ ...road, p: road.p.map((q) => q.map((n) => n * 150)) }));
for (const o of [...posts, ...[...small.values()].flat().filter(({ kind }) => kind === "trunk").map((o) => ({ ...o, ...pit }))])
  for (const road of streets) {
    const { d, u } = toLine(road.p, [o.x, o.z]),
      out = d - road.w / 2,
      reach = Math.abs(u[0] * o.ux + u[1] * o.uz) > 0.7 ? o.wide : o.long,
      wide = pavementOf(road);
    if (out < 0 || out - reach > wide) continue;
    const left = Math.max(out - reach, wide - out - reach),
      own = (clear[road.kind] ??= {});
    if (!(own[o.kind]?.[0] <= left)) own[o.kind] = [+left.toFixed(2), Math.round(o.x), Math.round(o.z), +out.toFixed(2)];
  }
for (const { p } of map.buildings) for (const [x, z] of p.flatMap((q, i) => [0, 0.25, 0.5, 0.75].map((k) => q.map((n, j) => (n + (p[(i + 1) % p.length][j] - n) * k) * 150))))
  for (const road of streets) houses = Math.min(houses, toLine(road.p, [x, z]).d - road.w / 2 - pavementOf(road));
console.log(JSON.stringify({ touched: [...touched], bridges: bridges.length, beside, clear, houses, bays, stands: stands.length, parts: done.size, all: Math.ceil(plan.size / 150) ** 2, seen, beds: beds.length, waysIn: waysIn.length, pocket: Math.max(0, ...pocketsDrawn.map(([, , n]) => n)), found }));
