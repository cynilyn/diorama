// Whether region.js really uses what other modules offer: each of these had a test of its own and
// could still be left out of the town without a failure. On the example town, seen from outside.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { indexBoxes } from "#engine/box-index.js";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
/** What was painted, if a test wants to know. */
let painted = null;
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const own = {
      canvas,
      createImageData: pixels,
      getImageData: (x, y, w, h) => pixels(w, h),
      createPattern: () => ({ setTransform() {} }),
    };
    const context = new Proxy(own, {
      get: (o, key) => o[key] ?? ((...args) => {
        painted?.(key, args, o);
        return { addColorStop() {} };
      }),
    });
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
let phone = false;
globalThis.window = { matchMedia: () => ({ matches: phone }), navigator: { userAgent: "" } };

const UNIT = 150,
  METRE = 1.65 / UNIT;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * UNIT;
const say = (q) => q.map((n) => n.toFixed(2)).join();

const { addRegion, loadRegion, regionGround: ground } = await import("#engine/region.js"),
  { cuttings } = await import("#engine/underpasses.js"),
  { carParksOf, tellAisles } = await import("#engine/grounds.js"),
  { inside } = await import("#engine/block-paving.js"),
  { default: grounds } = await import("#town/grounds.json");
const map = loadRegion(),
  { partsOf } = await import("#engine/chunk-size.js"),
  { default: region } = await import("#town/region.json");

test("the map has everything that is planned for it", (t) => {
  const count = {
    passages: map.roads.filter((r) => r.passage).length,
    yards: map.areas.filter((a) => a.kind === "pitch" && a.invented).length,
    open: map.buildings.filter((b) => b.known?.open).length,
    towers: map.buildings.filter((b) => b.known?.tower).length,
    flat: map.roads.filter((r) => r.lowered).length,
  };
  t.diagnostic(JSON.stringify(count));
  // What has been told already leaves next to nothing to do.
  const aisles = tellAisles(map.roads.map((r) => ({ ...r })), carParksOf(grounds), 4);
  assert.ok(aisles <= 2, `${aisles} aisles are streets`);
  // Playgrounds with nothing but a place on the map have a ground there, wherever there is room.
  const plays = map.areas.filter((a) => a.kind === "playground").map((a) => a.rings[0]);
  const told = grounds.playgrounds.filter((q) => plays.some((ring) => inside([ring], q) || ring.some((o) => apart(o, q) < 45)));
  assert.ok(told.length >= grounds.playgrounds.length - 3 && told.length > 0, `${told.length} of ${grounds.playgrounds.length}`);
});

test("apartments have windows on all their long sides", async (t) => {
  const { createFacades } = await import("#engine/region-facades.js"),
    { sidesOf } = createFacades({ ground, unit: UNIT, vertical: METRE });
  const homes = map.buildings.filter((b) => b.type === 1);
  const blank = homes.filter(({ p }) => {
    const { sides } = sidesOf(p),
      length = (list) => list.reduce((sum, { l }) => sum + l, 0);
    return length(sides.filter(({ role }) => role === 2)) > 0.4 * length(sides);
  });
  t.diagnostic(`${blank.length} of ${homes.length} without windows on 40% of their walls`);
  assert.ok(blank.length < 0.04 * homes.length, `${blank.length} of ${homes.length}, as at ${blank.slice(0, 3).map(({ p }) => say(p[0])).join("  ")}`);
});

test("a way down has the lanes and the traffic of its street", (t) => {
  const roads = map.roads.filter((r) => r.kind !== "path"),
    way = (r, back) => (r.flow?.oneway ?? 0) * (back ? -1 : 1);
  let known = 0;
  const odd = [];
  for (const r of roads) {
    if (!(r.sunk || r.longer) || !r.flow) continue; // the way to a tunnel may be a new one
    for (const back of [false, true]) {
      const [q, next] = back ? [r.p.at(-1), r.p.at(-2)] : r.p;
      for (const o of roads) {
        if (o === r || o.kind !== r.kind || !o.flow || Boolean(o.ramp) !== Boolean(r.ramp)) continue;
        const end = [o.p[0], o.p.at(-1)].findIndex((e) => apart(e, q) < 0.1);
        if (end < 0) continue;
        const [a, b] = end ? [o.p.at(-1), o.p.at(-2)] : o.p,
          straight = -((next[0] - q[0]) * (b[0] - a[0]) + (next[1] - q[1]) * (b[1] - a[1])) / (Math.hypot(next[0] - q[0], next[1] - q[1]) * Math.hypot(b[0] - a[0], b[1] - a[1]));
        if (straight < 0.97) continue;
        known++;
        // One of them ends where the other begins, for the traffic as well.
        if (Math.abs(way(r, back) + way(o, Boolean(end))) > 0 || Math.abs(r.w - o.w) > 1) odd.push(`${r.kind} ${say(q)}: ${r.w} and ${o.w} m`);
      }
    }
  }
  t.diagnostic(`${known} joints, ${odd.length} odd: ${odd.slice(0, 6).join("; ")}`);
  assert.ok(known > 0 && !odd.length, `${known}: ${odd.join("; ")}`);
  // What was found to have room for a mouth still has.
  const sites = map.underpasses.length;
  assert.ok(sites >= 1, `${sites} ways down`);
  assert.equal(map.roads.filter((r) => r.bridge && r.lowered).length, 0, "what goes up is not laid flat");
});

test("yards of schools keep off mapped car parks,", () => {
  const yards = map.areas.filter((a) => a.kind === "pitch" && a.invented),
    parked = carParksOf(grounds).filter(({ ring }) => yards.some(({ rings }) => ring.some((q) => inside(rings, q)) || rings[0].some((q) => inside([ring], q))));
  assert.deepEqual(parked.map(({ ring }) => say(ring[0])), []);
});

test("a way down begins where its street ends", () => {
  const roads = map.roads.filter((r) => r.kind !== "path");
  const lost = roads.filter((r) => r.sunk && ![r.p[0], r.p.at(-1)].some((q) =>
    roads.some((o) => o !== r && [o.p[0], o.p.at(-1)].some((e) => apart(e, q) < 1.5))));
  assert.ok(lost.length <= 5, lost.map((r) => `${r.kind} ${say(r.p[0])}`).join("; "));
  // And in its lane, although others make room beside it.
  for (const r of roads) {
    if (!r.sunk) continue;
    const own = map.underpasses.flatMap((site) => {
      const tips = [r.p[0], r.p.at(-1)].map(site.frame.from);
      if (!tips.every(([s, t]) => s > site.start - 2 && s < site.at + 3 && t > site.left - 3 && t < site.right + 3)) return [];
      const [[, t]] = tips.sort((a, b) => a[0] - b[0]);
      return [Math.min(...site.lanes.map((lane) => Math.abs(lane.t - t)))];
    });
    if (own.length) assert.ok(Math.min(...own) < 2.5, `${r.kind} at ${say(r.p[0])} lies ${Math.min(...own).toFixed(1)} m beside its lane`);
  }
});
/** The scene of the region with all close-ups around some places. */
function open(places, { compact = false, half = 3, scene = new T.Scene() } = {}) {
  phone = compact;
  const region = addRegion(scene),
    fixed = new Set(region.group.children),
    camera = new T.OrthographicCamera(-half, half, half, -half, -70, 220);
  for (const [x, z] of places) {
    const at = new T.Vector3(x, 0.8, z);
    camera.position.setFromSphericalCoords(58, 0.6, 0.4).add(at);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    for (let n = 0; region.update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  }
  phone = false;
  return {
    again: () => region.update(camera, 0),
    far: [...fixed].filter((o) => o.isMesh),
    nears: region.group.children.filter((o) => !fixed.has(o)),
    others: [...fixed],
  };
}
/** The middles of all instances of some meshes, on the map. */
const spots = (meshes) => meshes.flatMap((mesh) => {
  const at = new T.Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, at);
    return [at.elements[12], at.elements[14]];
  });
});

test("petrol stations are drawn on their concrete, with free ways in", async (t) => {
  const { corners, islandsOf, stationCover } = await import("#engine/fuel-stations.js"),
    { planRetailDriveways } = await import("#engine/retail-driveways.js");
  const views = map.fuel,
    ink = new Set(),
    key = (q) => q.map((n) => n.toFixed(3)).join();
  let line = [];
  painted = (name, args, ctx) => {
    if (name === "beginPath") line = [];
    if (name === "moveTo" || name === "lineTo") line.push(key(args));
    if (name === "fill") for (const o of views) if (line.length === 4 && line[0] === key(corners(o.apron)[0])) ink.add(`${key([o.x, o.z])} ${ctx.fillStyle}`);
  };
  const { nears } = open(views.map(({ x, z }) => [x, z]), { half: 0.8 });
  painted = null;
  const seen = nears.map((near) => near.userData),
    covers = stationCover(map.fuel, UNIT),
    crowns = spots(nears.flatMap((near) => near.children.filter((o) => o.userData.grove))),
    people = spots(seen.flatMap(({ crowds }) => crowds)),
    cars = spots(seen.flatMap(({ fleet }) => (fleet.whole ? [fleet.whole] : fleet.cells))),
    places = seen.flatMap(({ houses }) => {
      const { position } = houses.whole.geometry.attributes;
      return Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i), position.getZ(i)]);
    });
  let [ways, parked, due] = [0, 0, 0];
  for (const o of views) {
    const at = say([o.x, o.z]),
      roof = corners(o.roof);
    const lids = places.filter(([x, , z]) => roof.some((q) => apart(q, [x, z]) < 0.05)).map(([x, y, z]) => (y - ground(x, z)) / METRE);
    assert.ok(Math.max(0, ...lids) > 5, `a roof at ${at}`);
    assert.ok(ink.has(`${key([o.x, o.z])} #c9c6bc`), `concrete at ${at}`);
    assert.ok(seen.some(({ posts }) => posts.some((q) => q.along === 2 && apart([q.x, q.z], [o.x, o.z]) < 15)), `pumps are in the way of walks at ${at}`);
    const { length } = cars.filter((q) => inside([corners(o.apron)], q)),
      own = islandsOf(o, UNIT).cars.length;
    assert.ok(length <= own, `${length} cars at ${at}, not ${own}`);
    parked += length;
    due += own;
    const plans = planRetailDriveways(map.roads, ground, o.gates);
    ways += plans.length;
    for (const { rows } of plans) for (const [x, y, z] of [rows[0][1], rows.at(-1)[2]]) {
      assert.ok(places.some((q) => Math.abs(q[0] - x) + Math.abs(q[1] - y) + Math.abs(q[2] - z) < 1e-5), `a way in at ${at}`);
      assert.ok(!crowns.some((q) => apart(q, [x, z]) < 1.2), `a tree in the way in at ${at}`);
    }
  }
  t.diagnostic(`${views.length} stations, ${ways} ways in, ${crowns.filter((q) => covers(...q)).length} trees and ${people.filter((q) => covers(...q)).length} people on them`);
  assert.ok(ways >= views.length, "ways in");
  assert.ok(parked > 0.7 * due && due > 0, `${parked} of ${due} cars at the pumps`);
  assert.equal(crowns.filter((q) => covers(...q)).length, 0, "trees");
  assert.equal(people.filter((q) => covers(...q)).length, 0, "people");
});

test("what stands in the open is drawn where it is", (t) => {
  const tunnels = map.buildings.filter((b) => b.tunnel).map((b) => b.tunnel),
    [first] = map.planted;
  for (const list of [tunnels, map.planted, map.tall]) assert.ok(list.length > 2, "the town has some of each");
  const { far, nears } = open([[tunnels[0].x, tunnels[0].z], first], { half: 1.5 });
  /** The highest point within `metres` of a place, in metres above the ground. */
  const heights = (meshes) => {
    const cells = new Map(),
      cell = (n) => Math.floor(n * 10);
    for (const { geometry: { attributes: { position } } } of meshes)
      for (let i = 0; i < position.count; i++) {
        const key = `${cell(position.getX(i))} ${cell(position.getZ(i))}`;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push([position.getX(i), position.getY(i), position.getZ(i)]);
      }
    return ({ x, z }, metres) => {
      let top = 0;
      for (let i = -1; i < 2; i++)
        for (let k = -1; k < 2; k++)
          for (const [a, y, b] of cells.get(`${cell(x) + i} ${cell(z) + k}`) ?? [])
            if (apart([a, b], [x, z]) < metres) top = Math.max(top, (y - ground(x, z)) / METRE);
      return top;
    };
  };
  const solid = far.filter((o) => o.geometry.attributes.facade && o.geometry.index),
    stands = heights(solid);
  t.diagnostic(`${map.tall.length} tall things, ${tunnels.length} greenhouses`);
  for (const o of map.tall) assert.ok(stands(o, o.wide / 2 + 0.5) > o.high * 0.9, `a ${o.kind} at ${say([o.x, o.z])}`);
  for (const o of tunnels) assert.ok(stands(o, o.long / 2) > 2 && stands(o, 2) < 6, `a greenhouse at ${say([o.x, o.z])}`);
  // Close up they get hoops, and the trees of their rows.
  const close = heights(nears.map(({ userData }) => userData.houses.whole).filter(Boolean));
  assert.ok(close(tunnels[0], tunnels[0].long / 2) > 2, "hoops");
  const crowns = spots(nears.flatMap((near) => near.children.filter((o) => o.userData.grove)));
  const row = map.planted.filter((q) => q[2] === first[2] && apart(q, first) < 80);
  const grown = row.filter((q) => crowns.some((o) => apart(o, q) < 0.1));
  assert.ok(grown.length >= row.length * 0.5, `${grown.length} of ${row.length} trees of a row`);
  // Nothing grows through a mast. The woods are not there: they grow where the ground is
  // painted green, and here nobody paints it. So it also has to be told what stands on the ground.
  for (const o of map.tall) {
    assert.ok(!crowns.some((q) => apart(q, [o.x, o.z]) < 2.5), `a tree in what stands at ${say([o.x, o.z])}`);
    assert.ok(map.footings.some(({ box: b }) => o.x > b[0] && o.x < b[1] && o.z > b[2] && o.z < b[3]), `no footing at ${say([o.x, o.z])}`);
  }
});

test("what the models plant and who is there is drawn with everything else", async (t) => {
  const { createRegionalModels } = await import("#engine/regional-models.js"),
    scene = new T.Scene();
  const kinds = ["trees", "shrubs", "people", "cars"],
    place = (key, o) => (key === "trees" ? [o[0], o[1]] : key === "shrubs" ? [o[0], o[2]] : [o.x, o.z]);
  const lives = [createRegionalModels(ground, new T.MeshLambertMaterial()).life]
    .map((all) => Object.fromEntries(kinds.map((key) => [key, all[key].map((o) => place(key, o))])));
  // One of each kind. Only cars may be missing: this town leaves all of them to its streets and car parks.
  const views = lives.flatMap((all) => kinds.map((key) => all[key][all[key].length >> 1])).filter(Boolean);
  assert.ok(lives.every((all) => ["trees", "shrubs", "people"].every((key) => all[key].length)), "the town has some of each");
  const { others, nears } = open(views, { half: 1, scene }),
    seen = nears.map(({ userData }) => userData);
  const drawn = {
    trees: spots(nears.flatMap((near) => near.children.filter((o) => o.userData.grove))),
    shrubs: spots(seen.flatMap(({ thickets }) => thickets)),
    people: spots(seen.flatMap(({ crowds }) => crowds)),
    cars: spots(seen.flatMap(({ fleet }) => (fleet.whole ? [fleet.whole] : fleet.cells))),
  };
  const there = (list, q) => list.some((o) => apart(o, q) < 0.1);
  const count = {};
  lives.forEach((all) => {
    for (const key of kinds) {
      if (!all[key].length) continue;
      const q = all[key][all[key].length >> 1];
      assert.ok(there(drawn[key], q), `${key} at ${say(q)}`);
      count[key] = all[key].length;
    }
  });
  // From afar only the trees are there.
  const groves = spots(others.filter((o) => o.isInstancedMesh));
  for (const { trees } of lives) for (const q of trees.slice(0, 3)) assert.ok(there(groves, q), `a tree from afar at ${say(q)}`);
  t.diagnostic(JSON.stringify(count));
});

test("trees in rows and breakwaters are where they can be", () => {
  const near = indexBoxes(map.roads);
  const off = ([x, z], p) => Math.min(...p.slice(1).map((b, i) => {
    const [a, [dx, dz]] = [p[i], [b[0] - p[i][0], b[1] - p[i][1]]],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return apart([x, z], [a[0] + dx * t, a[1] + dz * t]);
  }));
  for (const [x, z] of map.planted)
    for (const { p, w, kind, bridge, sunk } of near([x - 0.1, x + 0.1, z - 0.1, z + 0.1])) {
      if (kind === "path" || bridge || sunk) continue;
      assert.ok(off([x, z], p) > w / 2 + 0.3, `a tree on a lane at ${say([x, z])}`);
    }
  // A lake between two paths is no harbour.
  const lights = map.tall.filter(({ kind }) => kind === "lighthouse").map(({ x, z }) => [x, z]);
  for (const { p } of map.breakwaters) assert.ok(p.some((q) => lights.some((o) => apart(o, q) < 450)), `a breakwater at ${say(p[0])}`);
  assert.equal(map.breakwaters.length, 2);
});

test("no tree stands in a house", async (t) => {
  const { createRegionalModels } = await import("#engine/regional-models.js"),
    models = createRegionalModels(ground, new T.MeshLambertMaterial()),
    housesNear = indexBoxes(map.buildings.filter((b) => !models.replaces(b))),
    { nears } = open(region.sites.slice(0, 3).map(({ x, z }) => [x, z]), { half: 1.5 }),
    trees = spots(nears.flatMap((near) => near.children.filter((o) => o.userData.grove))),
    stuck = trees.filter((q) => housesNear([q[0], q[0], q[1], q[1]]).some(({ p }) => inside([p], q)));
  t.diagnostic(`${stuck.length} of ${trees.length} trees`);
  assert.ok(trees.length > 150, `${trees.length} trees`);
  assert.equal(stuck.length, 0, `${stuck.slice(0, 5).map(say)}`);
});

test("woods have a soft edge on the sharp ground of a close view", async () => {
  const [wood] = map.areas.filter((a) => a.kind === "wood").sort((a, b) => area(b.rings[0]) - area(a.rings[0]));
  let dots = 0;
  painted = (name, [dash]) => name === "setLineDash" && dash[0] === 0 && dash[1] > 0 && dots++;
  const { again } = open([wood.rings[0][0]], { half: 0.4 });
  // It is painted once the view has stood still for a moment, see focus-ground.js.
  for (let n = 0; n < 20 && !dots; n++) {
    await new Promise((done) => setTimeout(done, 100));
    again();
  }
  painted = null;
  assert.ok(dots > 0);
});

test("what is drawn follows the known places and the ways down", async (t) => {
  const known = map.buildings.filter((b) => b.known),
    middle = ({ box }) => [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2],
    leads = known.filter((b) => b.known.lead && !b.known.tower && b.known.kind !== "hanok");
  const old = known.filter((b) => b.known.kind === "hanok"),
    large = [...old].sort((a, b) => area(b.p) - area(a.p))[0];
  // Where chunks were painted and what stood in the way of their beds.
  const traced = new Set();
  painted = (name, args) => name === "lineTo" && traced.add(args.map((n) => n.toFixed(4)).join());
  const shown = [...leads.filter((b) => b.known.kind === "bigbox"), ...leads].slice(0, 9),
    scene = open([...shown, ...(large ? [large] : [])].map(middle));
  painted = null;
  // The land is open above every ramp.
  const lands = scene.far.filter((o) => o.material?.emissiveMap && o.geometry.attributes.uv);
  assert.equal(lands.length, partsOf(region).reduce((a, b) => a * b));
  let open_ = 0;
  const pits = cuttings(map.underpasses).length;
  assert.ok(pits > 0);
  for (const { geometry: { attributes: { position }, index } } of lands) {
    for (let i = 0; i < index.count; i += 3) {
      const q = [0, 2].map((k) => [0, 1, 2].reduce((sum, j) => sum + position.array[3 * index.getX(i + j) + k], 0) / 3);
      if (map.underpasses.some(({ frame, pits: own, start, at }) => {
        const [s, side] = frame.from(q);
        return s > start + 0.05 && s < at - 0.05 && own.some((pit) => side > pit.left + 0.05 && side < pit.right - 0.05);
      })) open_++;
    }
  }
  assert.equal(open_, 0, `${open_} triangles of land above ramps`);
  t.diagnostic(`${pits} pits, ${leads.length} places, ${old.length} old houses`);
  // An old house has no walls of an ordinary one, however large it is.
  const key = (q) => q.map((n) => n.toFixed(3)).join(),
    others = new Set(map.buildings.filter((b) => b.known?.kind !== "hanok").flatMap((b) => b.p.map(key)));
  const corners = new Map(old.flatMap((b) => b.p.map((q) => [key(q), b])).filter(([q]) => !others.has(q))),
    boxes = new Set();
  const look = (mesh, tell) => {
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const b = corners.get(key([position.getX(i), position.getZ(i)]));
      if (b && tell(position.getY(i), b)) boxes.add(b);
    }
  };
  // But for the plain houses, which stand in for all of them until the close-up is there.
  for (const mesh of scene.far) if (mesh.geometry.attributes.position && !lands.includes(mesh) && mesh.name !== "homes") look(mesh, (y, b) => y > ground(...b.p[0]) + 2 * METRE);
  assert.equal(boxes.size, 0, `${boxes.size} old houses are drawn as blocks, too: ${[...boxes].slice(0, 3).map((b) => say(b.p[0]))}`);
  // The close-ups keep the forecourts free, and people come and go there.
  const { createFacades } = await import("#engine/region-facades.js"),
    { createKnown } = await import("#engine/known-detail.js");
  const facades = createFacades({ ground, unit: UNIT, vertical: METRE }),
    plan = createKnown(map, { ground, unit: UNIT, vertical: METRE, seat: facades.seat, sidesOf: facades.sidesOf }),
    seen = scene.nears.map((near) => near.userData),
    trees = spots(scene.nears.flatMap((near) => near.children.filter((o) => o.userData.grove))),
    cars = spots(seen.flatMap(({ fleet }) => (fleet.whole ? [fleet.whole] : fleet.cells))),
    people = spots(seen.flatMap(({ crowds }) => crowds));
  const on = (list) => list.filter(([x, z]) => plan.covers(x, z)),
    // One car may stand on the disc before a parking tower.
    lifted = leads.filter((b) => b.known.kind === "parkingtower").reduce((n, b) => n + Math.min(1, on(cars).filter((q) => plan.drives(...q) && apart(middle(b), q) < 20).length), 0);
  const cut = plan.courts.filter((ring) => ring.slice(1).every((q) => traced.has(q.map((n) => n.toFixed(4)).join())));
  const roofs = cars.filter((q) => leads.some((b) => inside([b.p], q)));
  const doors = people.filter((q) => !plan.covers(...q) && plan.doors.some((o) => apart(o, q) < 32));
  let twice = 0;
  const triangles = new Set(),
    walls = new Set(leads.flatMap((b) => b.p.map(key)));
  for (const mesh of [...scene.far, ...scene.nears.map((near) => near.userData.houses.whole).filter(Boolean)]) {
    const { index, attributes: { position } } = mesh.geometry;
    if (!index || lands.includes(mesh)) continue;
    for (let i = 0; i < index.count; i += 3) {
      const three = [0, 1, 2].map((k) => index.getX(i + k));
      if (!three.every((n) => walls.has(key([position.getX(n), position.getZ(n)])))) continue;
      const name = three.map((n) => [position.getX(n), position.getY(n), position.getZ(n)].map((v) => v.toFixed(3)).join()).sort().join(" ");
      if (triangles.has(name)) twice++;
      triangles.add(name);
    }
  }
  // What stands on the corners of old houses close up ends below their roofs.
  let tall = 0;
  for (const { houses } of seen) {
    const { position } = houses.whole.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const b = corners.get(key([position.getX(i), position.getZ(i)]));
      if (b && position.getY(i) > facades.seat(b).top - 0.2 * METRE) tall++;
    }
  }
  t.diagnostic(`${cut.length} of ${plan.courts.length} courts cut, ${roofs.length} cars on roofs, ${twice} of ${triangles.size} walls twice, ${tall} tall`);
  t.diagnostic(`on forecourts: ${on(trees).length} of ${trees.length} trees, ${on(cars).length} of ${cars.length} cars, ${on(people).length} of ${people.length} people`);
  assert.ok(cut.length >= Math.min(6, plan.courts.length), "beds may grow on forecourts");
  assert.equal(on(trees).length + on(cars).length, lifted, "forecourts are free");
  assert.ok(on(people).length >= 5 * shown.length, "and somebody is there");
  assert.equal(twice, 0, "known buildings are drawn once");
  assert.equal(tall, 0, "and old houses not as blocks, either");
});

/** Of an outline, in square units. */
function area(p) {
  return Math.abs(p.reduce((sum, [x, z], i) => {
    const [u, v] = p[(i + 1) % p.length];
    return sum + x * v - u * z;
  }, 0)) / 2;
}

test("homes on columns are open below, in the skyline and close up, and nothing stands before them", async (t) => {
  const { createFacades } = await import("#engine/region-facades.js"),
    { createStilts } = await import("#engine/stilts.js"),
    metre = { ground, unit: UNIT, vertical: METRE };
  // Those that are too high for the close-up alone, and lower ones.
  const views = map.buildings.filter((b) => b.stilts).sort((a, b) => b.h - a.h),
    middle = ({ box }) => [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2],
    { far, nears } = open(views.map(middle), { half: 0.8 }),
    walls = [...far.filter((o) => o.geometry.index && o.geometry.attributes.facade), ...nears.map((near) => near.userData.houses.whole)],
    crowns = spots(nears.flatMap((near) => near.children.filter((o) => o.userData.grove))),
    cars = spots(nears.flatMap(({ userData: { fleet } }) => (fleet.whole ? [fleet.whole] : fleet.cells))),
    posts = nears.flatMap((near) => near.userData.posts.map(({ x, z }) => [x, z]));
  createStilts({ ...metre, seat: createFacades(metre).seat }).settle(views);
  const homes = views.filter((b) => b.stilts); // the others are too small or stand on a slope
  assert.ok(homes.length > 5);
  let [parked, before] = [0, 0];
  for (const { p, stilts: { at, bays, under, crest, ix, iz, wide } } of homes) {
    for (let i = 1; i < bays.length; i++) {
      const [x, z] = at((bays[i - 1] + bays[i]) / 2, -0.4),
        look = (y) => Math.min(...new T.Raycaster(new T.Vector3(x, y, z), new T.Vector3(ix, 0, iz)).intersectObjects(walls, false).map(({ distance }) => distance * UNIT));
      assert.ok(Math.abs(look(crest + 1.4 * METRE) - 5.7) < 0.1, `a bay at ${say([x, z])}: ${look(crest + 1.4 * METRE)} m`);
      assert.ok(Math.abs(look(under + 0.5 * METRE) - 0.4) < 0.05, `rooms above it at ${say([x, z])}`);
    }
    parked += cars.filter((q) => inside([p], q)).length;
    const lane = (out) => [at(bays[0], -0.2), at(bays.at(-1), -0.2), at(bays.at(-1), -out), at(bays[0], -out)];
    before += crowns.filter((q) => inside([lane(4)], q)).length + cars.filter((q) => inside([lane(2.8)], q)).length + posts.filter((q) => inside([lane(4)], q)).length;
    assert.ok(wide > 7);
  }
  t.diagnostic(`${homes.length} of ${views.length} homes, ${parked} cars below them`);
  assert.ok(parked > homes.length * 0.7, `${parked} cars`);
  assert.equal(before, 0, "a tree, a car or a post in the way");
});

test("a building stays while any of it is in view, although its part of the town is not", (t) => {
  const { bounds: [west, east, north, south], chunks: [across, down] } = region,
    [wide, deep] = [(east - west) / across, (south - north) / down];
  // How far each reaches beyond the part of its middle, and the place of that end.
  const over = map.buildings.filter((b) => !b.known).flatMap((b) => {
    const [x0, x1, z0, z1] = b.box,
      [i, j] = [Math.floor(((x0 + x1) / 2 - west) / wide), Math.floor(((z0 + z1) / 2 - north) / deep)];
    return b.p.map(([x, z]) => ({ b, end: [x, z], out: Math.max(west + i * wide - x, x - west - (i + 1) * wide, north + j * deep - z, z - north - (j + 1) * deep) }));
  }).sort((a, b) => b.out - a.out);
  const [{ b, end, out }] = over;
  assert.ok(out * UNIT > 5, "there is one to look at");
  t.diagnostic(`${new Set(over.filter((o) => o.out > 0).map((o) => o.b)).size} of ${map.buildings.length} buildings reach over an edge, up to ${(out * UNIT).toFixed(1)} m`);
  // From right above, as a tilted view passes over or below the part next to it.
  const scene = new T.Scene(),
    town = addRegion(scene),
    camera = new T.OrthographicCamera(-0.02, 0.02, 0.02, -0.02, 0.1, 90),
    at = [0, 1].map((k) => end[k] + ((b.box[2 * k] + b.box[2 * k + 1]) / 2 - end[k]) * 0.1),
    before = new Set(town.group.children);
  camera.up.set(0, 0, -1);
  camera.position.set(at[0], 60, at[1]);
  camera.lookAt(at[0], 0, at[1]);
  for (let n = 0; town.update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  const nears = town.group.children.filter((o) => !before.has(o) && o.visible && o.userData.houses?.whole),
    [hit] = new T.Raycaster(new T.Vector3(at[0], 9, at[1]), new T.Vector3(0, -1, 0)).intersectObjects(nears.map((near) => near.userData.houses.whole), false);
  assert.ok(hit?.point.y > ground(...at) + 0.8 * b.h * METRE, "its roof is there");
});
