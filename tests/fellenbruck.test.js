// The town with the theme "european": houses wall to wall, steep roofs, words for its shops, and that a
// Korean town knows nothing of it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import * as T from "three";
import { complete, layOut } from "#maker/town.mjs";
import { along, curve, gap, inside, toLine } from "#maker/geometry.mjs";
import { overlap } from "#maker/rows.mjs";
import { tramLine } from "#maker/tram-line.mjs";
import { pavedBeside } from "#maker/taken.mjs";
import { example, plain } from "./examples.mjs";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";

registerTown(example("fellenbruck")); // the last one wins
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      own = { canvas, drawImage: (...q) => void globalThis.drawn?.push(q), createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ width: 1, addColorStop() {} })) });
    return Object.assign(canvas, { getContext: () => context });
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };
const { addRegion, loadRegion, regionGround: ground } = await import("#engine/region.js");
const { createFacades } = await import("#engine/region-facades.js");
const { createTrades } = await import("#engine/shop-signs.js");
const { steepRoof } = await import("#engine/european-roofs.js");
const { planRoof } = await import("#engine/roof-detail.js");
const { iconOf } = await import("#engine/sign-icons.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { lightByLamps } = await import("#engine/lamp-light.js");
const { addQuays, moor, planQuays, quayGuests } = await import("#engine/quays.js");
const { quayLamps, wideOf } = await import("#engine/european-quays.js");
const { archesOf, bridgeDetails, survey, waterBridges } = await import("#engine/bridge-detail.js");
const { decksOf } = await import("#engine/walk-path.js");
const { LAMP_LIMIT, placeLamps, reserved } = await import("#engine/street-lamps.js");
const { glow, LAMP_STEP, paintNightStreets } = await import("#engine/night-streets.js");
const { CAR, carShape } = await import("#engine/car-fleet.js");
const { strollAt } = await import("#engine/strolls.js");
const western = await import("#engine/european-words.js");
const { plan } = await import(pathToFileURL(`${example("fellenbruck")}plan.mjs`).href);
const { landmarkSites } = await import("#engine/european-landmarks.js");
const { forEngine } = await import("#maker/landmarks.mjs");
/** A landmark of the town by its kind, as the maker placed it. */
const landmark = (kind) => forEngine(complete(plan).landmarks.find((o) => o.kind === kind));

const UNIT = 150,
  town = layOut(plan),
  rows = town.buildings.filter(({ zone }) => zone === "burgher" || zone === "row"),
  map = loadRegion(),
  facades = createFacades({ ground, unit: UNIT, vertical: 1.65 / UNIT });
facades.classify(map);

test("a theme is one of two, and a Korean town does not even name it", () => {
  assert.throws(() => complete(plain({ theme: "roman" })), /`theme` of a town is "korean" or "european", not "roman"/);
  const themeOf = (name) => JSON.parse(readFileSync(join(example(name), "map/config.json"), "utf8")).theme;
  assert.equal(themeOf("fellenbruck"), "european");
  for (const name of ["noeulpo", "deulmaru", "solyeoul", "moeum"]) assert.equal(themeOf(name), undefined, name);
});

test("houses stand wall to wall along the street, and none in another or on the pavement", () => {
  assert.ok(rows.length > 90, `${rows.length} houses`);
  rows.forEach(({ p }, i) => rows.slice(i + 1).forEach(({ p: q }) => assert.ok(!overlap(p, q, 0.03), `two houses share the ground at ${p[0]}`)));
  // The ends of a front lie at those of the next one, or an arm's length from them in a bend, unless a passage or a corner is between them.
  const joined = rows.filter(({ p }) => rows.some(({ p: q }) => q !== p && [0, 1].some((k) => gap(p[k], q[1 - k]) < 1.5)));
  assert.ok(joined.length > rows.length * 0.75, `${joined.length} of ${rows.length} have a neighbour`);
  for (const { p } of rows) {
    const roads = town.streets.filter(({ kind }) => kind !== "path"),
      front = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2];
    for (const q of [...p, front]) for (const road of roads) assert.ok(toLine(road.p, q).d > road.w / 2 + pavedBeside(road) - 0.02, `a house on the pavement at ${q}`);
    assert.ok(roads.some((road) => toLine(road.p, front).d < road.w / 2 + pavedBeside(road) + 1), `no street before the house at ${front}`);
  }
});

test("houses keep off the pavement as it is drawn, also where the plan tells a narrower street", () => {
  const street = { kind: "tertiary", w: 7, p: [[-150, 0], [150, 0]] },
    { buildings } = layOut(plain({ theme: "european", zoneAt: () => "burgher", grid: true, streets: [street, { kind: "minor", p: [[0, -150], [0, 150]] }] })),
    least = Math.min(...buildings.flatMap(({ p }) => p.map((q) => toLine(street.p, q).d)));
  assert.ok(buildings.length > 20 && least > 9 / 2 + 2.5 - 1e-6, `${buildings.length} houses, ${least} m from the middle of the street`);
});

test("a shop has its front at a street, also where the narrow end of the house is there", () => {
  const shops = map.buildings.filter(({ shop }) => shop);
  assert.ok(shops.length > 20, `${shops.length} shops`);
  let narrow = 0;
  for (const b of shops) {
    const { sides } = facades.sidesOf(b.p),
      fronts = sides.filter((side) => facades.shopWall(b, side));
    assert.ok(fronts.length, `a shop without a front at ${b.p[0].map((n) => Math.round(n * UNIT))}`);
    assert.ok(fronts.length < sides.length, "its back is that of a home");
    // The shader paints neither a front nor windows on a gable end, which has the role 2.
    for (const { role, l } of fronts) assert.ok(role < 2), (narrow += l < Math.max(...sides.map((o) => o.l)) * 0.55);
  }
  assert.ok(narrow > 0, "one of them is narrow");
});

test("signs say a trade in the words of the theme, and nothing in Korean", () => {
  const signs = facades.signsOf(map.buildings, [], createTrades(map, UNIT), false);
  assert.ok(signs.length > 25, `${signs.length} signs`);
  for (const { word, pole } of signs) assert.ok(pole || western.words.includes(word), word);
  for (const word of western.words) assert.match(word, /^[A-ZÄÖÜ][a-zäöüßé]{1,12}$/, "one plain word");
  for (const [word, looks] of Object.entries(western.usual)) assert.ok(western.words.includes(word) && looks.every((k) => western.boards[k]), word);
  for (const word of Object.keys(western.goodsOf)) assert.ok(western.words.includes(word), word);
  assert.ok(western.words.filter((word) => iconOf[word]).length > western.words.length * 0.6);
});

test("a roof covers its house, and each of its faces looks outward", () => {
  const color = new T.Color("#b8562f"),
    normal = (points) => {
      const n = [0, 0, 0];
      points.forEach((p, i) => {
        const q = points[(i + 1) % points.length];
        for (let k = 0; k < 3; k++) n[k] += p[(k + 1) % 3] * q[(k + 2) % 3] - p[(k + 2) % 3] * q[(k + 1) % 3];
      });
      return n;
    };
  for (const [wide, deep] of [[4.6, 9.5], [7, 10], [10.5, 9.5], [12.5, 7]])
    for (const timber of [false, true])
      for (const barn of [false, true])
        for (const compact of [false, true])
          for (const luck of [0.1, 0.5, 0.95]) {
            const faces = steepRoof({ s0: 0, s1: wide, t0: 0, t1: deep }, { wall: color, timber, color, barn, compact, n: () => luck }),
              all = faces.flatMap(({ points }) => points);
            assert.ok(faces.length > 6);
            for (const { points, out } of faces) {
              const n = normal(points);
              // region-facades.js turns a face by `out`, so it has to lie well to one side.
              assert.ok(Math.abs(n[0] * out[0] + n[1] * out[1] + n[2] * out[2]) > 0.25 * Math.hypot(...n) * Math.hypot(...out), `${wide} × ${deep}: ${JSON.stringify(points)}`);
              assert.ok(points.flat().every(Number.isFinite));
            }
            for (const [k, size] of [[0, wide], [1, deep]]) {
              assert.ok(Math.min(...all.map((p) => p[k])) < 0 && Math.max(...all.map((p) => p[k])) > size, "it reaches beyond the walls");
              assert.ok(Math.min(...all.map((p) => p[k])) > -0.7 && Math.max(...all.map((p) => p[k])) < size + 0.7, "and not far");
            }
          }
  assert.equal(steepRoof({ s0: 0, s1: 30, t0: 0, t1: 30 }, { wall: color, color, n: () => 0.5 }), null, "too large for one roof");
});

test("only the tall houses of merchants have gables that rise in steps", async () => {
  const color = new T.Color("#b8562f"),
    faces = (h, more) => steepRoof({ s0: 0, s1: 7, t0: 0, t1: 10 }, { wall: color, color, h, n: () => 0.25, ...more }).length,
    { zones } = await import("#maker/themes/european.mjs");
  for (const zone of ["cottage", "row"]) for (let i = 0; i < 40; i++) {
    const rand = () => (i + 0.5) / 40,
      h = zone === "row" ? zones.row.high(rand) : zones.cottage.house(rand).h;
    assert.equal(faces(h), faces(3), `${zone}, ${h} m`);
  }
  assert.ok(faces(10) > faces(9) && faces(13) > faces(9), "a merchant's house has them");
  assert.equal(faces(10, { timber: true }), faces(9, { timber: true }), "but not above a timber frame");
  // The height comes from the building itself.
  const ring = [[0, 0], [7 / UNIT, 0], [7 / UNIT, 10 / UNIT], [0, 10 / UNIT]],
    plans = (h) => Array.from({ length: 40 }, (_, i) => JSON.stringify(planRoof({ p: ring.map(([x, z]) => [x + i * 0.137, z + i * 0.071]), h, type: 0 }, { pitched: true, wall: color }, { unit: UNIT })));
  assert.deepEqual(plans(6), plans(9), "below three storeys the height changes no roof");
  const other = plans(10).filter((roof, i) => roof !== plans(9)[i]).length;
  assert.ok(other > 4 && other < 20, `${other} of 40 with steps`);
});

test("no wall is right between two numbers of windows, where each pixel would decide for itself", async () => {
  const { familyGrid } = await import("#engine/european-walls.js"),
    sizes = [...familyGrid.matchAll(/size=vec2\(([^)]+)\)/g)].flatMap(([, own]) => own.match(/\d+\.\d*(?=[:,]|$)/g)).map(Number);
  assert.ok(sizes.length >= 8, `${sizes}`);
  for (const size of sizes)
    for (let dm = 20; dm <= 400; dm++) assert.ok(Math.abs(((dm / 10 / size) % 1) - 0.5) > 1e-4, `${dm / 10} m in bays of ${size} m`);
});

test("lanes have lanterns on the pavement, each above the light that is painted for it", () => {
  // Far from every place of the town.
  // Those that stand are handed over by a town, and there is no light but theirs.
  const p = [[20 * UNIT - 200, 20 * UNIT], [20 * UNIT + 200, 20 * UNIT]].map((q) => q.map((n) => n / UNIT)),
    // Houses along both sides, as nobody lights a road between fields.
    buildings = [-1, 1].map((side) => [[0, 10], [400, 10], [400, 20], [0, 20]].map(([x, z]) => [p[0][0] + x / UNIT, p[0][1] + (side * z) / UNIT])).map((ring) => ({ p: ring })),
    none = { stops: [], lights: [], nodes: { stops: [], crossings: [], signals: [] } };
  for (const [kind, w, wide] of [["minor", 6, 2], ["tertiary", 9, 2.5]])
    for (const compact of [false, true]) {
      const roads = [{ kind, w, bridge: false, p }],
        lit = (list) => placeLamps(createStreetIndex({ roads, buildings: list }, () => 0), { x: 18, z: 18, roads }, [4, 4], none, compact),
        lamps = lit(buildings),
        lights = [],
        context = () => ({ canvas: {}, createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
        ctx = { beginPath() {}, lineTo() {}, closePath() {}, stroke() {}, drawImage: (_, x, z, wide, deep) => lights.push([x + wide / 2, z + deep / 2]) };
      paintNightStreets(ctx, { roads, buildings: [] }, { posts: lamps, compact, context });
      assert.ok(lamps.length > 7 && lamps.length < LAMP_LIMIT.desktop, `${lamps.length} on a ${kind}`);
      assert.equal(lamps.length, lights.length);
      assert.equal(lit([]).length, 0, "lanterns between fields");
      const [end] = [[330, 10], [400, 10], [400, 20], [330, 20]].map(([x, z]) => [p[0][0] + x / UNIT, p[0][1] + z / UNIT]).reduce(([ring], q) => [[...ring, q]], [[]]),
        few = lit([{ p: end }]);
      assert.ok(few.length && few.every(({ x }) => (x - p[0][0]) * UNIT > 330 - 33), "lanterns far from the only house");
      lights.length = 0;
      const some = lamps.filter((_, i) => i % 3);
      paintNightStreets(ctx, { roads, buildings: [] }, { posts: some, compact, context });
      assert.ok(lights.length === some.length && some.every(({ head }, i) => gap(head, lights[i]) * UNIT < 0.01), "light where no lantern stands");
      lights.length = 0;
      paintNightStreets(ctx, { roads, buildings: [] }, { posts: lamps, compact, context });
      lamps.forEach((lamp, i) => {
        assert.ok(gap(lamp.head, lights[i]) * UNIT < 0.01, "its light is somewhere else");
        assert.deepEqual(lamp.head, [lamp.x, lamp.z], "the light is on top of the post");
        const out = Math.abs(lamp.z - 20) * UNIT - w / 2;
        assert.ok(out > 0.3 && wide - out > 1.4, `${out} m from the kerb of a ${wide} m pavement`);
      });
    }
});

/** What is seen of a shape in metres from all around and above: no face from behind, and every lamp has something close behind it. */
function lookAround(shape, name) {
  const mesh = new T.Mesh(shape, new T.MeshBasicMaterial({ side: T.DoubleSide })),
    { position, color } = shape.attributes,
    index = shape.index.array,
    ray = new T.Raycaster(),
    hits = (from, way) => (ray.set(from, way), ray.intersectObject(mesh));
  let seen = 0,
    wrong = 0;
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6 + 0.1,
      way = new T.Vector3(Math.cos(a), -0.4, Math.sin(a)).normalize(),
      side = new T.Vector3(-Math.sin(a), 0, Math.cos(a)),
      up = side.clone().cross(way);
    for (let u = -5; u <= 5; u += 0.21) for (let v = -2; v <= 3; v += 0.21) {
      const [hit] = hits(new T.Vector3(0, 0.6, 0).addScaledVector(side, u).addScaledVector(up, v).addScaledVector(way, -20), way);
      if (!hit) continue;
      seen++;
      if (hit.face.normal.dot(way) > 1e-6) wrong++;
    }
  }
  assert.ok(seen > 400 && wrong <= seen * 0.004, `${name}: ${wrong} of ${seen} looks fall on the back of a face`);
  for (let i = 0; i < index.length; i += 3) {
    const at = [0, 1, 2].map((k) => index[i + k]);
    if (![["#f2ead0"], ["#b3231c"]].some(([hex]) => Math.abs(new T.Color(hex).g - color.getY(at[0])) < 1e-4 && Math.abs(new T.Color(hex).r - color.getX(at[0])) < 1e-4)) continue;
    const [p, q, r] = at.map((n) => new T.Vector3().fromBufferAttribute(position, n)),
      back = q.clone().sub(p).cross(r.clone().sub(p)).normalize().negate(),
      middle = p.add(q).add(r).divideScalar(3);
    assert.ok(hits(middle, back).some(({ distance }) => distance > 0.015 && distance < (color.getY(at[0]) > 0.5 ? 0.45 : 0.1)), `${name}: a lamp in the air at ${middle.toArray()}`);
  }
}

for (const small of [false, true])
  test(`the ${small ? "plain" : "fine"} car is short, closed to the outside and stands on its wheels`, () => {
    const shape = carShape(small),
      { position, normal } = shape.attributes,
      index = shape.index.array;
    assert.ok(index.length / 3 <= (small ? 32 : 210), `${index.length / 3} triangles`);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(position, index[i + k])),
        n = new T.Vector3().fromBufferAttribute(normal, index[i]);
      assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).normalize().dot(n) > 0.9, `triangle ${i / 3} is seen from inside`);
    }
    lookAround(shape, small ? "plain car" : "car");
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox;
    assert.ok(min.y >= -0.01 && max.y < 1.6 && max.x < CAR.half && max.z < CAR.wide + 0.02, JSON.stringify(shape.boundingBox));
  });

test("every house of the town has such a roof, on phones too", () => {
  const wall = new T.Color("#eee");
  for (const b of map.buildings.filter(({ known }) => !known))
    for (const compact of [false, true]) {
      const { pitch } = planRoof(b, { wall, roof: wall, plant: wall, pitched: true }, { compact }),
        { sides } = facades.sidesOf(b.p),
        short = Math.min(...sides.map(({ l }) => l * UNIT)),
        high = Math.max(0, ...pitch.flatMap(({ points }) => points.map(([, , y]) => y)));
      assert.ok(high > short * 0.42, `a roof of ${high.toFixed(1)} m over ${short.toFixed(1)} m`);
    }
});

test("houses line both sides of the canal, and its bridges have arches", () => {
  const water = curve(plan.streams.find(({ kind }) => kind === "river").p),
    bridges = waterBridges(map, ground).filter(({ road }) => road.kind !== "path"),
    levels = decksOf(map, ground);
  for (const side of [-1, 1]) {
    const facing = rows.filter(({ p }) => toLine(water, p[0]).d < 32 && Math.sign(p[0][0] - along(water, 300)[0]) === side);
    assert.ok(facing.length > 12, `${facing.length} houses on one side`);
  }
  const counts = bridges.map(({ road }) => {
    const { deep, arches } = archesOf(survey(road, levels.get(road)), ground);
    for (const { from, to } of arches) assert.ok(to - from > 2 && from > 0);
    arches.slice(1).forEach(({ from }, i) => assert.ok(from - arches[i].to > 1, "a pier between two arches"));
    assert.ok((deep * UNIT) / 1.65 < 4.5, `${(deep * UNIT) / 1.65} m`);
    return arches.length;
  });
  assert.equal(counts.filter((n) => n === 3).length, 3, `three bridges over the canal: ${counts}`);
  assert.ok(counts.filter((n) => n === 1).length >= 2, `and some over the brook: ${counts}`);
});

test("a slanted bridge has its arches over the water on both sides, and one over a street has no walls", () => {
  const m = (points) => points.map((q) => q.map((n) => n / UNIT)),
    UP = 1.65 / UNIT,
    slanted = { kind: "minor", w: 6, bridge: true, p: m([[-30, -30], [30, 30]]) },
    // A canal of 14 m from north to south, 2 m below the land.
    bed = (deep) => (x) => (Math.abs(x * UNIT) < 7 ? -deep * UP : 0),
    line = survey(slanted, [0, 0]);
  for (const side of [-1, 1]) {
    const { arches } = archesOf(line, bed(2), side);
    assert.equal(arches.length, 3);
    for (const { from, to } of arches) for (const s of [from + 1, to - 1]) {
      const f = line.frame(s);
      assert.ok(Math.abs(f.to(side * f.edge(side)[0])[0] * UNIT) < 7.5, `an arch in the bank at ${s} m`);
    }
  }
  // And so they are drawn.
  const drawn = [];
  slanted.box = [-1, 1, -1, 1];
  bridgeDetails({ roads: [slanted] }, bed(2), false, new Map([[slanted, [0, 0]]]), [{ road: slanted, levels: [0, 0] }]).add({ index: [], push: (...v) => drawn.push(v) - 1 });
  const dark = drawn.filter((v) => v.some((o) => o?.isColor && o.getHexString() === "46534f"));
  assert.ok(dark.length > 60, `${dark.length} corners of arches`);
  for (const [x] of dark) assert.ok(Math.abs(x * UNIT) < 7.6, `an arch in the bank, ${x * UNIT} m from the middle of the water`);
  const stones = (deep) => {
    const road = { kind: "secondary", w: 9, bridge: true, p: m([[-40, 0], [40, 0]]), box: [-1, 1, -1, 1] },
      batch = { list: [], index: [], push: (...v) => batch.list.push(v) - 1 };
    bridgeDetails({ roads: [road] }, bed(deep), false, new Map([[road, [0, 0]]]), [{ road, levels: [0, 0] }]).add(batch);
    return Math.min(...batch.list.filter(([x, , , , ny]) => Math.abs(x * UNIT) < 5 && Math.abs(ny) < 0.1).map(([, y]) => y)) / UP;
  };
  assert.ok(stones(2) < -2, "walls down to the water");
  assert.ok(stones(6) > -6, "a girder over what passes below");
});

test("boats lie on the water of the canal, and all that stands on its quays is on the slabs", () => {
  const boats = moor(map.quays, map.piers, map.wet, UNIT);
  assert.ok(boats.length > 15 && boats.some(({ long }) => long > 9) && boats.some(({ long }) => long < 7), `${boats.length} boats`);
  for (const { x, z, way: [u, v], long } of boats)
    for (const s of [-0.5, 0, 0.5]) for (const t of [-0.5, 0.5]) {
      const [a, b] = [s * long, t * wideOf(long)];
      assert.ok(map.wet(x + (u * a - v * b) / UNIT, z + (v * a + u * b) / UNIT), `a boat on land at ${x * UNIT},${z * UNIT}`);
    }
  const blocks = [],
    batch = { index: [], push: () => 0, add: (p, foot, top, metres, side, over, kind) => blocks.push({ p, foot, top, kind }) };
  addQuays(batch, map.quays, { ground, unit: UNIT, vertical: 1.65 / UNIT }, () => true, true);
  assert.ok(blocks.length > 260, `${blocks.length}`);
  const lamps = blocks.filter(({ kind }) => kind === -3).map(({ p }) => [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length)),
    lights = quayLamps(map.quays, UNIT);
  assert.ok(lamps.length > 10, `${lamps.length} lanterns`);
  assert.equal(lamps.length, lights.length);
  lamps.forEach((q, i) => assert.ok(gap(q, lights[i]) * UNIT < 0.01, "a lantern without its light"));
  for (const { p, kind } of blocks) {
    const middle = [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length);
    assert.ok(!map.wet(...middle), `something stands on the water at ${middle.map((n) => n * UNIT)}`);
    assert.ok(!reserved(...middle), "or in the crane");
  }
  // A quay straight through the square, on which nothing may stand but at its ends.
  const line = Array.from({ length: 9 }, (_, i) => [(i - 4) * 23, 0].map((n) => n / UNIT)),
    through = planQuays([{ p: line, wide: 12 }], (x, z) => z < 0, UNIT, (o) => o);
  blocks.length = 0;
  addQuays(batch, through, { ground: () => 0, unit: UNIT, vertical: 1.65 / UNIT }, () => true, true);
  assert.ok(blocks.length > 40);
  for (const { p } of blocks) assert.ok(!p.some((q) => reserved(...q)), `something of a quay at ${p[0].map((n) => n * UNIT)} in the square`);
});

test("bicycles stand on the quays and before shops, on their wheels and as large as real ones beside people", async () => {
  const { BIKE, drawBike } = await import("#engine/european-bikes.js"),
    { goodsOf, words } = await import("#engine/european-words.js"),
    vertical = 1.65 / UNIT;
  for (const word of Object.keys(goodsOf)) assert.ok(words.includes(word), word);
  /** Collects corners, and looks at each face from the side of its normal. */
  const collect = () => {
    const at = [],
      normals = [],
      tones = [];
    return { at, tones, index: { push(...tri) {
      for (let i = 0; i < tri.length; i += 3) {
        const [a, b, c] = tri.slice(i, i + 3).map((n) => new T.Vector3(...at[n]));
        assert.ok(b.sub(a).cross(c.sub(a)).dot(new T.Vector3(...normals[tri[i]])) > 0, "a face is seen from behind");
      }
    } }, push: (x, y, z, nx, ny, nz, color) => (normals.push([nx, ny, nz]), tones.push(color.getHexString()), at.push([x, y, z]) - 1), add() {} };
  };
  const tyres = ({ tones }) => tones.filter((hex) => hex === "2b2e30").length;
  let each;
  for (const n of [0.01, 0.03, 0.3, 0.62, 0.97]) {
    const batch = collect(),
      out = ([x, , z]) => [x * UNIT, -z * UNIT];
    drawBike(batch, { a: [0, 0], ux: 1, uz: 0, nx: 0, nz: -1, foot: 0 }, 5, 0.8, n, { unit: UNIT, vertical });
    each = tyres(batch);
    const high = Math.max(...batch.at.map(([, y]) => y / vertical));
    assert.ok(Math.min(...batch.at.map(([, y]) => y)) > -0.03 * vertical && high > 0.8 && high < 1);
    for (const [s, o] of batch.at.map(out)) assert.ok(Math.abs(s - 5) < BIKE[0] / 2 + 0.01 && Math.abs(o - 0.8) <= BIKE[1] / 2, `${s}, ${o}`);
  }
  const batch = collect();
  addQuays(batch, map.quays, { ground, unit: UNIT, vertical }, () => true, true);
  const own = map.quays.flatMap(({ pieces }) => pieces);
  assert.ok(each > 0 && tyres(batch) / each > 6, `${tyres(batch) / each} bicycles on the quays`);
  // Before the shops that have one, if the pavement has room.
  const { ROOM, planGoods } = await import("#engine/shop-goods.js"),
    owners = Object.keys(goodsOf).filter((word) => goodsOf[word][0] === "bike"),
    kinds = (free) => planGoods(Array.from({ length: 100 }, (_, i) => ({ a: [i * 0.0137, i * 0.21], ux: 1, uz: 0, nx: 0, nz: -1, s: 4, wide: 5, y: 3.9, word: owners[i % owners.length] })), { unit: UNIT, free }).map(({ kind }) => kind);
  assert.deepEqual(ROOM.bike, BIKE);
  assert.ok(owners.length > 5 && kinds(() => true).length > 60 && kinds(() => true).every((kind) => kind === "bike"));
  assert.equal(kinds(() => false).length, 0);
  for (const [x, , z] of batch.at) assert.ok(own.some((p) => inside(p, [x, z])) && !reserved(x, z), `a bicycle beside the quay at ${x * UNIT},${z * UNIT}`);
});

test("who sits on a quay has a seat below, looks at the table or over the water, and is in nobody's way", () => {
  const kit = { ground, unit: UNIT, vertical: 1.65 / UNIT },
    blocks = [],
    guests = quayGuests(map.quays, kit, () => true);
  addQuays({ index: [], push: () => 0, add: (p, foot, top) => blocks.push({ p, foot, top }) }, map.quays, kit, () => true, true);
  assert.ok(guests.length > 25, `${guests.length} guests`);
  let [benches, tables] = [0, 0];
  for (const { x, z, y, ux, uz, sits } of guests) {
    assert.ok(sits && Math.abs(Math.hypot(ux, uz) - 1) < 1e-9);
    const below = blocks.filter(({ p, top }) => inside(p, [x, z]) && Math.abs(top - y - 0.46 * kit.vertical) < 0.02 * kit.vertical);
    assert.equal(below.length, 1, `no seat at ${x * UNIT},${z * UNIT}`);
    const ahead = (metres) => [x + (ux * metres) / UNIT, z + (uz * metres) / UNIT];
    const atTable = blocks.some(({ p, top }) => inside(p, ahead(0.95)) && Math.abs(top - y - 0.76 * kit.vertical) < 0.01 * kit.vertical);
    if (atTable) tables++;
    else benches++, assert.ok(map.wet(...ahead(9)), `who sits at ${x * UNIT},${z * UNIT} does not see the water`);
    for (const other of guests) assert.ok(other.x === x && other.z === z || gap([x, z], [other.x, other.z]) * UNIT > 0.6, "two on one seat");
  }
  assert.ok(benches > 5 && tables > 10, `${benches} on benches, ${tables} at tables`);
});

test("lanterns light pale paving warmly, and do not burn it out", () => {
  const linear = (n) => ((n / 255 + 0.055) / 1.055) ** 2.4,
    PALE = 0.8; // of the light that the palest paving throws back
  for (const [r, g, b] of [...glow.streets, ...glow.shops]) {
    // The factor is that of lamp-light.js, before what the moon adds.
    assert.ok(linear(r) * 2.6 * PALE < 0.73, `${r},${g},${b} is too bright`);
    assert.ok(b < r * 0.6 && g > r * 0.7 && g < r * 0.85, `${r},${g},${b} is not the light of a flame`);
  }
});

test("the fields have straw, vines, haycocks and herds, each on the plot that is painted for it", async () => {
  const { addStock, planStock, standsThere, stockCover } = await import("#engine/yard-stock.js"),
    { fieldAngle, fieldPlots, FIELD } = await import("#engine/land-detail.js"),
    { USES } = await import("#engine/european-fields.js"),
    kit = { unit: UNIT, vertical: 1.65 / UNIT, ground, angleOf: fieldAngle },
    streets = map.roads.filter(({ kind }) => kind !== "path"),
    free = (x, z, metres) => !map.wet(x, z) && streets.every((road) => toLine(road.p, [x, z]).d * UNIT > road.w / 2 + metres),
    stock = planStock(map.areas, streets, { ...kit, free }),
    of = (name) => stock.filter(({ kind }) => kind === name),
    scaled = (list) => list.map((q) => q.map((n) => n / UNIT)),
    fits = { scattered: "stubble", cocks: "meadow", herd: "meadow", vines: "vines" };
  assert.deepEqual(new Set(USES.flat()), new Set(["stubble", "meadow", "green", "vines", "ploughed"]));
  for (const [kind, least] of [["scattered", 12], ["cocks", 4], ["herd", 6], ["vines", 12], ["wagon", 2], ["logs", 2], ["bales", 2]]) assert.ok(of(kind).length >= least, `${of(kind).length} ${kind}`);
  assert.ok(!stock.some(({ kind }) => ["tiller", "scarecrow", "shelter"].includes(kind)), "nothing of a Korean field");
  const fields = map.areas.filter(({ kind }) => kind === "farmland"),
    plots = fieldPlots();
  for (const o of stock) {
    if (!fits[o.kind]) continue;
    const { x, z, u, v, half: [a, b] } = o,
      field = fields.find(({ rings }) => inside(rings[0], [x, z])),
      angle = fieldAngle(field.rings),
      ends = [-1, 0, 1].flatMap((s) => [-1, 1].map((t) => [x + (u * s * a - v * t * b) / UNIT, z + (v * s * a + u * t * b) / UNIT]));
    // Each corner is on one and the same plot of the painted tile.
    const on = ends.map(([p, q]) => {
      const [s, t] = [(p * Math.cos(angle) + q * Math.sin(angle)) * UNIT, (q * Math.cos(angle) - p * Math.sin(angle)) * UNIT].map((n) => ((n % FIELD) + FIELD) % FIELD);
      return plots.find((o2) => s > o2.x && s < o2.x + o2.w && t > o2.z && t < o2.z + o2.d);
    });
    assert.ok(on.every((plot) => plot && plot === on[0] && plot.use === fits[o.kind]), `${o.kind} at ${x * UNIT},${z * UNIT} on ${on.map((plot) => plot?.use)}`);
    for (const q of ends) assert.ok(!map.wet(...q) && streets.every((road) => toLine(road.p, q).d * UNIT > road.w / 2), `${o.kind} in the water or on a street`);
  }
  // Something narrow may pass between the corners of a large one, and is noticed all the same.
  const lines = Array.from({ length: 11 }, (_, i) => -290 + i * 58),
    off = (x) => Math.min(...lines.map((n) => Math.abs(x * UNIT - n))),
    beside = planStock(map.areas, [], { ...kit, free: (x, z, metres) => free(x, z, metres) && off(x) > 2.6 });
  assert.ok(beside.length > 5, `${beside.length} between the lines`);
  for (const { kind, x, u, v, half: [a, b] } of beside)
    for (let s = -a; s <= a; s += 1) for (let t = -b; t <= b; t += 1) assert.ok(off(x + (u * s - v * t) / UNIT) > 0.5, `${kind} over a line`);
  // Trees of the plan and the feet of silos stay clear, also in the town itself.
  const there = standsThere({ planted: [[0, 0]], footings: [{ p: scaled([[20, 0], [30, 0], [30, 10], [20, 10]]) }] }, UNIT),
    near = (x, z, metres) => there(x / UNIT, z / UNIT, metres);
  assert.ok(near(1.5, 0, 0.8) && !near(1.7, 0, 0.8) && near(25, 5, 0) && near(18.5, 5, 2) && !near(17.5, 5, 2));
  const { planted, stock: own } = addRegion(new T.Scene()).walkMap,
    within = stockCover(own.filter(({ kind }) => fits[kind]), UNIT);
  assert.ok(planted.length > 20 && own.length > 40);
  for (const [x, z] of planted) assert.ok(!within(x, z, 0.5), `a tree in the crops at ${x * UNIT},${z * UNIT}`);
  // On a slope the vines go up in steps, on phones as well.
  const slope = (x, z) => 0.2 + (z * UNIT * 0.2 * 1.65) / UNIT,
    hangs = [];
  addStock({ index: [], push: () => 0, add: (p, foot) => hangs.push(foot - Math.min(...p.map(([x, z]) => slope(x, z)))) }, [{ kind: "vines", x: 0, z: 0, u: 0, v: 1, half: [5.9, 12], seed: 0.5 }], { ...kit, ground: slope, compact: true, here: () => true });
  assert.ok(hangs.length > 20 && Math.max(...hangs) * UNIT / 1.65 < 0.85, `${(Math.max(...hangs) * UNIT) / 1.65} m above the ground`);
  // What is drawn stays where it was planned, and phones get less.
  for (const kind of ["cocks", "herd", "vines", "wagon", "logs", "bales", "scattered"]) for (const o of of(kind).slice(0, 6)) {
    const [full, phone] = [false, true].map((compact) => {
      const points = [];
      addStock({ index: [], push: (x, y, z) => points.push([x, z]) - 1, add: (p) => points.push(...p, ...p) }, [o], { ...kit, compact, here: () => true });
      return points;
    });
    assert.ok(full.length > 20 && phone.length < full.length, `${kind}: ${full.length} and ${phone.length}`);
    for (const [x, z] of full) {
      const [dx, dz] = [(x - o.x) * UNIT, (z - o.z) * UNIT];
      assert.ok(Math.abs(dx * o.u + dz * o.v) < o.half[0] + 0.5 && Math.abs(dz * o.u - dx * o.v) < o.half[1] + 0.5, `${kind} reaches ${dx}, ${dz}`);
    }
  }
});

test("buses and vans are old ones with a bonnet, closed all around, and cost what they say", async () => {
  const { drawVehicle, VEHICLES } = await import("#engine/lane-life.js"),
    { vehicleShape } = await import("#engine/moving-town.js"),
    costs = {};
  for (const type of ["van", "bus", "minibus"]) {
    const { half, wide, triangles, vertices } = VEHICLES[type],
      position = [],
      normal = [],
      batch = { index: [], push: (x, y, z, nx, ny, nz, tone, u, v, kind) => (assert.ok(tone.isColor && (kind === -1 || (kind === -3 && type !== "van"))), normal.push([nx, ny, nz]), position.push([x, y, z]) - 1) },
      slope = (x, z) => 0.08 * x + 0.05 * z;
    drawVehicle(batch, (_, x, z) => slope(x, z), { x: 0, z: 0, ux: Math.cos(2.5), uz: Math.sin(2.5), half, wide, type, seg: null });
    const heights = position.map(([x, y, z]) => ((y - slope(x, z)) * UNIT) / 1.65);
    assert.ok(Math.abs(Math.min(...heights)) < 1e-6 && Math.max(...heights) < 3.3, `${type} from ${Math.min(...heights)} to ${Math.max(...heights)}`);
    for (let i = 0; i < batch.index.length; i += 3) {
      const [a, b, c] = batch.index.slice(i, i + 3),
        [p, q] = [b, c].map((n) => new T.Vector3(...position[n]).sub(new T.Vector3(...position[a])));
      assert.ok(p.cross(q).dot(new T.Vector3(...normal[a])) > 0, `triangle ${i / 3} of a ${type} faces away`);
    }
    costs[type] = [batch.index.length / 3, position.length, triangles, vertices];
    // Low in front of the windscreen and high behind it, in the lane that is kept for it.
    lookAround(vehicleShape(type), type);
    const g = vehicleShape(type),
      { position: at, coat, shine } = g.attributes,
      points = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)]);
    assert.ok(Math.max(...points.filter(([x]) => x > half - 0.9).map(([, y]) => y)) < 1.4, "a bonnet");
    assert.ok(Math.max(...points.map(([, y]) => y)) > 2.2);
    // By night the panes of a bus are lit behind its guests, less so the windscreen, and the board is read. A van stays dark.
    const lit = (test) => points.filter((q, i) => test(shine.getX(i), g.attributes.normal.getX(i), q)).length;
    if (type === "van") assert.equal(lit((s) => s < 0 || s === 0.5), 0);
    else {
      assert.ok(lit((s, _, [, y]) => s === -1 && y > 1.2) >= 16 && lit((s, _, [, y]) => s < 0 && y < 1.2) === 0, "windows");
      assert.ok(lit((s, nx) => nx > 0.95 && s === -0.25) >= 4 && lit((s, nx) => nx > 0.95 && s === -1) === 0, "the windscreen");
      assert.equal(lit((s, nx) => s === 0.5 && nx > 0.95), 4);
    }
    assert.ok(points.every(([x, , z]) => Math.abs(x) < half + 0.15 && Math.abs(z) < wide + 0.12), `${type} is larger than its lane`);
    assert.deepEqual([...new Set(coat.array.map((n) => Math.round(n * 100)))].sort((a, b) => a - b), [0, 72, 100]);
    if (type !== "van") assert.ok(points.every(([, y], i) => y < 1.5 || !coat.getX(i)), "pillars, roof and trunks keep their own colours");
    const lamps = points.filter((_, i) => shine.getX(i));
    assert.ok(lamps.some(([x]) => x > half - 0.2) && lamps.some(([x]) => x < 0.2 - half));
  }
  for (const [type, [a, b, c, d]] of Object.entries(costs)) assert.deepEqual([a, b], [c, d], `${type} costs { triangles: ${a}, vertices: ${b} }`);
});

test("cars and a bus go along the country road, a few of them, and its stops are huts with a round sign", () => {
  const { group, update } = addRegion(new T.Scene()),
    { traffic } = group.children.find(({ userData }) => userData.traffic).userData,
    { cars } = traffic;
  assert.ok(cars.length >= 6 && cars.length <= 16, `${cars.length} cars`);
  const driven = new Map();
  for (let n = 0; n < 6000; n++) {
    traffic.step();
    for (const car of cars) driven.set(car, (driven.get(car) ?? 0) + car.v);
  }
  assert.ok(cars.some(({ type, called }) => type === "bus" && called > 1), "a bus calls at the stops");
  assert.ok(cars.every((car) => driven.get(car) / 6000 > 2), "they drive");
  // Its roof has two slopes that look up, which a flat one of glass and steel has not.
  const camera = new T.OrthographicCamera(-0.3, 0.3, 0.3, -0.3, -70, 220);
  camera.position.set(0.27, 60, 0.9);
  camera.lookAt(0.27, 0, 0.88);
  camera.updateMatrixWorld();
  const before = new Set(group.children);
  for (let n = 0; update(camera, 0); n++) assert.ok(n < 3000);
  // Colours are kept in few bits.
  const alike = (hex) => (c) => { const d = new T.Color(hex); return Math.hypot(c.r - d.r, c.g - d.g, c.b - d.b) < 0.008; },
    [slope, round, electric] = ["#5f7f70", "#f0c419", "#7fe3c0"].map(alike),
    ups = [];
  let [signs, boards] = [0, 0];
  for (const near of group.children.filter((o) => !before.has(o))) near.traverse(({ geometry }) => {
    const { color, normal } = geometry?.attributes ?? {};
    for (let i = 0; color && normal && i < color.count; i++) {
      const c = new T.Color(color.getX(i), color.getY(i), color.getZ(i));
      if (slope(c)) ups.push(normal.getY(i));
      if (round(c)) signs++;
      if (electric(c)) boards++;
    }
  });
  assert.ok(ups.length >= 16 && ups.length % 8 === 0 && ups.every((y) => y > 0.5), `${ups.length} corners of roofs`);
  assert.ok(signs >= 20 && !boards, `${signs} corners of round signs and ${boards} of electric boards`);
});

test("the people wear hats, long skirts and jackets, and only children carry something on their back", async () => {
  const { dress, finePersonShape, isChild, personShape, topOf, WEARS: W, wearsOf } = await import("#engine/people-figures.js"),
    people = Array.from({ length: 3000 }, (_, i) => ({ look: (i * 0.6180339887) % 1, sunny: i % 2 === 0, sits: i % 9 === 0 })),
    all = dress(people).map((o, i) => ({ ...o, person: people[i], has: (...bits) => bits.some((bit) => (o.wears & bit) !== 0) })),
    share = (list, test) => list.filter(test).length / list.length,
    [children, adults] = [all.filter(({ person }) => isChild(person)), all.filter(({ person }) => !isChild(person))],
    [men, women] = ["man", "woman"].map((who) => adults.filter(({ kind }) => kind.who === who));
  assert.equal(new Set(Object.values(W)).size, Object.keys(W).length);
  for (const o of all) {
    assert.ok(topOf(o)?.isColor && wearsOf(o).every((n) => n >= 0), `a colour that is not known: ${o.top}, ${o.low}, ${o.hair}, ${o.extra}`);
    assert.ok([W.hat, W.cap, W.scarf, W.parasol].filter((bit) => o.has(bit)).length <= 1, "two things on one head");
    assert.ok(o.has(W.parasol) !== o.has(W.free), "one right arm");
    assert.equal(o.has(W.sits), Boolean(o.person.sits));
  }
  assert.ok(children.length > 50 && share(children, (o) => o.has(W.pack)) > 0.3 && !adults.some((o) => o.has(W.pack)));
  assert.ok(share(men, (o) => o.has(W.hat, W.cap)) > 0.6 && share(women, (o) => o.has(W.hat, W.scarf)) > 0.35);
  assert.ok(!men.some((o) => o.has(W.bob, W.long, W.tail, W.scarf, W.bare)) && women.every((o) => o.has(W.hem) && o.has(W.bare)));
  assert.ok(women.some((o) => o.has(W.scarf)) && !women.some((o) => o.has(W.scarf) && o.has(W.tail, W.long)), "a tail through a scarf");
  // The hair that is worn below a scarf is inside it.
  {
    const fine = finePersonShape(),
      { position, worn, seat } = fine.attributes,
      part = (bit) => { const g = fine.clone(), ids = [...fine.index.array]; g.setIndex(ids.filter((_, k) => worn.getX(ids[k - (k % 3)]) === bit)); return new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); },
      scarf = part(W.scarf);
    let hair = 0;
    for (let i = 0; i < position.count; i++) {
      if (worn.getX(i) !== (W.bob | W.long)) continue;
      const q = new T.Vector3().fromBufferAttribute(position, i),
        from = new T.Vector3(-0.04, q.y, 0),
        [hit] = new T.Raycaster(from, q.clone().sub(from).normalize()).intersectObject(scarf);
      assert.ok(hit && hit.distance > from.distanceTo(q), `hair outside of a scarf at ${q.toArray()}`);
      hair++;
    }
    assert.ok(hair >= 12);
    // Who sits has the skirt over the knees and down the shins.
    const seated = Array.from({ length: position.count }, (_, i) => i).filter((i) => worn.getX(i) === W.hem).map((i) => [position.getX(i) + seat.getX(i), position.getY(i) + seat.getY(i)]);
    assert.ok(Math.min(...seated.map(([, y]) => y)) < 0.36 * (1.42 / 1.65) && seated.some(([x, y]) => x > 0.55 && y > 0.5), "a skirt that ends at the knees of who sits");
  }
  // Skirts end below the knee, and what is on a head lies around it.
  for (const shape of [finePersonShape(), personShape(), personShape(true)]) {
    const { position, worn } = shape.attributes,
      of = (bit) => Array.from({ length: position.count }, (_, i) => i).filter((i) => (worn.getX(i) & bit) !== 0).map((i) => [position.getX(i), position.getY(i), position.getZ(i)]),
      tall = 1.42 / 1.65;
    assert.ok(Math.min(...of(W.hem).map(([, y]) => y)) < 0.36 * tall, "a long skirt");
    const hat = of(W.hat);
    assert.ok(hat.length > 8 && hat.every(([x, y, z]) => y > 1.6 * tall && y < 1.9 * tall && Math.hypot(x, z) < 0.3));
  }
});

test("the light on a bridge has the rhythm of its lamps", () => {
  const { group } = addRegion(new T.Scene()),
    { vertexShader, fragmentShader } = T.ShaderLib.lambert,
    shader = { uniforms: {}, vertexShader, fragmentShader };
  group.children.find(({ name }) => name === "decks").material.onBeforeCompile(shader);
  const [, period, again] = shader.fragmentShader.match(/float lamp=\(fract\(vFacade\.x\/([\d.]+)\+\.5\)-\.5\)\*([\d.]+);/);
  assert.deepEqual([period, again].map(Number), [LAMP_STEP.desktop, LAMP_STEP.desktop]);
});

test("all of it is drawn, and no tree stands in a house", () => {
  const { group, update } = addRegion(new T.Scene()),
    camera = new T.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, -70, 220),
    fixed = new Set(group.children),
    at = new T.Vector3(0, 0.05, 0);
  camera.position.setFromSphericalCoords(58, 0.6, 0.4).add(at);
  camera.lookAt(at);
  camera.updateMatrixWorld();
  for (let n = 0; update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
  const nears = group.children.filter((o) => !fixed.has(o));
  assert.equal(nears.length, 16, "a close-up of each part");
  const trees = nears.flatMap((near) => near.children.filter((o) => o.userData.grove)).flatMap((mesh) => {
    const m = new T.Matrix4();
    return Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, m), [m.elements[12], m.elements[14]]));
  });
  assert.ok(trees.length > 20, `${trees.length}`);
  // Lanterns: off the trunks and off each other.
  const { lanterns } = group.userData,
    posts = [];
  for (const near of nears) near.traverse(({ geometry }) => {
    const { color, position } = geometry?.attributes ?? {},
      iron = new T.Color("#2b3134");
    for (let i = 0; color && i < position.count; i++)
      if (Math.abs(color.getX(i) - iron.r) + Math.abs(color.getY(i) - iron.g) + Math.abs(color.getZ(i) - iron.b) < 0.008) posts.push([position.getX(i), position.getZ(i)]);
  });
  assert.ok(lanterns.length > 150, `${lanterns.length} lanterns`);
  lanterns.forEach(({ x, z }, i) => {
    assert.ok(posts.filter((q) => gap(q, [x, z]) * UNIT < 0.5).length >= 16, `light without a lantern at ${x * UNIT}, ${z * UNIT}`);
    assert.ok(trees.every((q) => gap(q, [x, z]) * UNIT > 1.5), `a lantern in a tree at ${x * UNIT}, ${z * UNIT}`);
    for (const o of lanterns.slice(0, i)) assert.ok(gap([o.x, o.z], [x, z]) * UNIT > 10, `two lanterns at ${x * UNIT}, ${z * UNIT}`);
  });
  const bikes = nears.flatMap(({ userData }) => userData.goods).filter(({ kind }) => kind === "bike");
  assert.ok(bikes.length, "no bicycle before the shops");
  for (const q of trees) assert.ok(!map.buildings.some(({ p }) => inside(p, q)), `a tree in the house at ${q}`);

  // Nothing stands or walks where the trams pass, but for those who wait on a platform.
  const { plan: tram } = group.children.find(({ name }) => name === "trams").userData,
    lively = group.children.find(({ userData }) => userData.strolls).userData;
  for (const q of trees) assert.ok(!tram.inWay(q[0] * UNIT, q[1] * UNIT, 0.3), `a trunk beside the rails at ${q.map((n) => n * UNIT)}`);
  let stood = 0;
  for (const mesh of nears.flatMap((near) => near.children).filter((o) => o.isInstancedMesh && !o.userData.grove)) {
    const m = new T.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const [x, z] = [m.elements[12] * UNIT, m.elements[14] * UNIT];
      stood++;
      assert.ok(!tram.inWay(x, z, 0.2), `something on the rails at ${x}, ${z}`);
    }
  }
  assert.ok(stood > 120, `${stood}`);
  const spot = [];
  for (const o of lively.strolls) {
    const { path, pace } = o;
    for (let t = 0; t < ((path.closed ? 1 : 2) * path.length) / pace; t += 0.4 / pace) {
      const [x, z] = strollAt(o, t, spot);
      assert.ok(!tram.inWay(x, z, 0.2, -0.2), `somebody walks over the rails at ${x}, ${z}`);
    }
  }
  assert.ok(tram.posts.length > 20 && tram.lines[0].platforms.length === 8, `${tram.posts.length} posts`);
  // The tram has the street that it needs all along, and climbs no step onto the bridge.
  for (const { pts } of tram.lines[0].tracks)
    pts.slice(1).forEach(([x, z, y], i) => assert.ok(Math.abs(y - pts[i][2]) * UNIT / 1.65 < 0.12, `a step of ${((y - pts[i][2]) * UNIT) / 1.65} m at ${x}, ${z}`));
});

test("the tram has its way over the square, between the fountain, the stalls and the tables", async () => {
  const place = landmark("square"),
    line = tramLine(plan.trams[0].p),
    [x0, z0] = [place.x, place.z],
    [guests, seats, drivers, folk, boxes, bars, all] = [[], [], [], [], [], [], []];
  let things = 0;
  /** What is drawn at a place reaches `reach` metres around it. */
  const note = (x, y, z, reach, high) => {
    if (y + high / 2 < 0.2) return; // paving
    things++;
    all.push([x, z, reach]);
    const d = toLine(line, [x + x0, z + z0]).d;
    assert.ok(d - reach > 2.6, `something ${(d - reach).toFixed(1)} m from the middle of the line at ${x}, ${z}`);
  };
  landmarkSites([place])[0].draw({
    paving() {},
    person: (x, y, z) => (folk.push([x, z]), note(x, 1, z, 0.3, 1.7)),
    seated: (x, y, z, turn) => {
      if (y > 0.3) drivers.push([x, y, z, turn]);
      else guests.push([x, z, turn]);
      note(x, 1, z, 0.3, 1.2);
    },
    tree: (x, y, z, r) => note(x, 1, z, r * 0.8, 3),
    box: (x, y, z, w, h, d, tone, yaw, detail, lit) => {
      if (Math.abs(y + h / 2 - 0.45) < 0.02 && w === 0.42 && d === 0.42) seats.push([x, z]);
      boxes.push({ x, y, z, w, h, d, lit });
      note(x, y, z, Math.hypot(w, d) / 2, h);
    },
    roof: (x, y, z, w, h, d) => note(x, y, z, Math.hypot(w, d) / 2, h),
    cylinder: (x, y, z, r0, r1, h) => note(x, y, z, Math.max(r0, r1), h),
    ridge: (points, wide, h) => (bars.push([points, h]), points.forEach(([x, y, z]) => note(x, y, z, wide / 2, h))),
  });
  assert.ok(things > 300, `${things}`);
  // Each coachman sits on the box of his cab and looks over the horse, to the west.
  assert.equal(drivers.length, 3);
  for (const [x, y, z, turn] of drivers) {
    assert.ok(boxes.some((o) => gap([o.x, o.z], [x, z]) < 0.1 && Math.abs(o.y + o.h / 2 - y - 0.46) < 0.05), `no box below him at ${x}`);
    assert.ok(Math.sin(turn) < -0.99 && boxes.some((o) => o.y + o.h / 2 > 1.7 && Math.abs(o.z - z) < 0.2 && x - o.x > 2.5 && x - o.x < 3.2), "the ears of a horse before him");
    // His feet are on a level board, and his lamps hang on something.
    assert.ok(bars.some(([[p, q], h]) => [p, q].every((o) => Math.abs(o[1] + h - y) < 0.01 && Math.abs(o[2] - z) < 0.01) && Math.min(p[0], q[0]) < x - 0.55 && Math.max(p[0], q[0]) > x - 0.35), `no board below his feet at ${x}`);
    const lamps = boxes.filter((o) => o.lit && gap([o.x, o.z], [x, z]) < 1);
    assert.equal(lamps.length, 2);
    for (const o of lamps) assert.ok(boxes.some((q) => q !== o && ["xw", "yh", "zd"].every(([at, size]) => Math.abs(q[at] - o[at]) < (q[size] + o[size]) / 2)), `a lamp in the air at ${o.x}, ${o.z}`);
  }
  // The cabs are alike, so that whatever else stood in one of them would make it more than the others.
  const parts = drivers.map(([x, , z]) => all.filter(([a, b, reach]) => a + reach > x - 3.5 && a - reach < x + 2.9 && Math.abs(b - z) - reach < 0.9).length);
  assert.ok(parts[0] > 60 && parts.every((n) => n === parts[0]), `${parts} things at the cabs`);
  for (const [x, z] of folk) assert.ok(drivers.every((q) => x > q[0] + 2.9 || x < q[0] - 3.6 || Math.abs(z - q[2]) > 1), `somebody stands in a cab at ${x}, ${z}`);
  // The guests of its cafés sit on the chairs and look at their tables.
  assert.ok(guests.length > 10, `${guests.length} guests`);
  for (const [x, z, turn] of guests) {
    assert.ok(seats.some((q) => gap(q, [x, z]) < 0.01), `no chair at ${x}, ${z}`);
    const table = [x + Math.sin(turn) * 0.85, z + Math.cos(turn) * 0.85];
    assert.ok(seats.filter((q) => Math.abs(gap(q, table) - 0.85) < 0.01).length >= 3, `who sits at ${x}, ${z} looks away from the table`);
  }
});

test("the wall of the churchyard stands on the lawn, its benches on legs, and all of it within its box", async () => {
  const [site] = landmarkSites([{ kind: "church", x: 0, z: 0 }]),
    list = [],
    note = (kind) => (x, y, z, w, h, d, tone, yaw = 0) => list.push({ kind, x, z, w, d, low: y - h / 2, high: y + h / 2, tone, yaw }),
    people = [];
  site.draw({ box: note("box"), beam: note("beam"), roof: (...q) => note("roof")(...q.slice(0, 7)), cylinder() {}, tree() {}, seated: (x, y, z) => people.push([x, y, z, true]), person: (x, y, z) => people.push([x, y, z, false]) });
  // A person on paving is at 0 of the model, and on the lawn below it, so there must be next to nothing between them.
  assert.ok(site.clearance * UNIT / 1.65 < 0.1);
  const slabs = list.filter(({ tone }) => tone === 0xa89d8a),
    wall = list.filter(({ w, high, low }) => w > 9 && high < 1 && high - low > 1),
    seats = list.filter(({ kind, low, high }) => kind === "beam" && Math.abs(low - 0.4) < 0.01 && Math.abs(high - 0.5) < 0.01);
  assert.ok(slabs.length > 5 && slabs.every(({ high }) => Math.abs(high) < 0.03));
  assert.ok(wall.length === 5 && wall.every(({ kind, low }) => kind === "box" && low < 0), `${wall.length} walls`);
  assert.equal(seats.length, 2);
  // A box that starts lower than a metre is drawn down to the ground, so it must be meant to stand there, or be the top of
  // something wider.
  for (const { kind, low, tone, x, z, w } of list) assert.ok(kind !== "box" || low <= 0.2 || low >= 1 || list.some((o) => o.x === x && o.z === z && o.w > w && o.low <= 0.2), `a box from ${low} on in ${tone.toString(16)}`);
  for (const [x, y, z, sits] of people) {
    assert.equal(y, 0);
    if (sits) assert.ok(seats.some((s) => Math.abs(s.x - x) < 0.1 && Math.abs(s.z - z) < s.d / 2));
  }
  const [x0, x1, z0, z1] = site.box.map((n) => n * UNIT);
  for (const { x, z, w, d, yaw } of list) {
    const [c, s] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))],
      [hx, hz] = [(w * c + d * s) / 2, (w * s + d * c) / 2];
    assert.ok(x - hx > x0 && x + hx < x1 && z - hz > z0 && z + hz < z1, `something at ${x}, ${z} beyond the box`);
  }
});

test("there is light below each lantern and nowhere else, also on phones, all streets have some, and nobody walks into one", () => {
  for (const phone of [false, true]) {
    globalThis.window = { matchMedia: () => ({ matches: phone }), navigator: { userAgent: "" } };
    globalThis.drawn = [];
    let far = 0; // streets with houses all along
    try {
      const { group, update } = addRegion(new T.Scene()),
        { lanterns } = group.userData,
        index = createStreetIndex(map, ground),
        // As paintNightStreets() lays them, in units: 13 m around a lantern of a main street and 11 m around one of a lane.
        pools = globalThis.drawn.filter((q) => q.length === 5).map(([, x, z, wide]) => ({ q: [x + wide / 2, z + wide / 2], reach: (wide / 2) * UNIT }));
      globalThis.drawn = null;
      const reachOf = ({ seg }) => (seg.kind === "minor" ? 11 : 13) * (phone ? 1.25 : 1);
      for (const o of lanterns) assert.ok(pools.some(({ q, reach }) => gap(q, [o.x, o.z]) * UNIT < 0.01 && Math.abs(reach - reachOf(o)) < 0.01), `no light at ${o.x * UNIT}, ${o.z * UNIT}`);
      // Nothing else in the town has a light as wide as these. On a desktop those of lanes are like many.
      const own = phone ? [13.75, 16.25] : [13];
      for (const { q, reach } of pools) if (own.some((n) => Math.abs(n - reach) < 0.01) && Math.abs(q[0]) < 3) assert.ok(lanterns.some((o) => gap(q, [o.x, o.z]) * UNIT < 0.01), `light of nothing at ${q.map((n) => n * UNIT)}`);
      // Along each street that is long enough, wherever the tram goes or a chunk ends.
      for (const road of map.roads.filter(({ kind, bridge }) => !bridge && (kind === "minor" || kind === "tertiary"))) {
        const length = road.p.slice(1).reduce((sum, q, i) => sum + gap(q, road.p[i]) * UNIT, 0),
          own = lanterns.filter(({ seg }) => String(seg.road.p) === String(road.p)).length;
        const lived = road.p.slice(1).every((q, i) => [0, 0.5, 1].every((t) => index.settled(q[0] + (road.p[i][0] - q[0]) * t, q[1] + (road.p[i][1] - q[1]) * t, 20)));
        if (length > 100 && lived) far++, assert.ok(own > (length / (phone ? 44 : 22)) * 0.6, `${own} on ${Math.round(length)} m of a ${road.kind} from ${road.p[0].map((n) => Math.round(n * UNIT))}`);
      }
      assert.ok(far > 3, `${far} streets were asked`);
      const camera = new T.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, -70, 220),
        fixed = new Set(group.children),
        at = new T.Vector3(0, 0.05, 0);
      camera.position.setFromSphericalCoords(58, 0.6, 0.4).add(at);
      camera.lookAt(at);
      camera.updateMatrixWorld();
      for (let n = 0; update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
      const nameOf = ({ x, z }) => `${(x * UNIT).toFixed(3)} ${(z * UNIT).toFixed(3)}`,
        part = ({ x, z }) => `${Math.floor(x)} ${Math.floor(z)}`,
        stand = group.children.filter((o) => !fixed.has(o)).flatMap(({ userData }) => userData.lanterns ?? []),
        parts = new Set(stand.map(part));
      assert.ok(stand.length > (phone ? 30 : 150), `${stand.length} stand`);
      assert.deepEqual(stand.map(nameOf).sort(), lanterns.filter((o) => parts.has(part(o))).map(nameOf).sort());
      const { strolls } = group.children.find(({ userData }) => userData.strolls).userData,
        spot = [],
        feet = lanterns.map(({ x, z }) => [x * UNIT, z * UNIT]);
      assert.ok(strolls.length > 20);
      for (const o of strolls)
        for (let t = 0; t < ((o.path.closed ? 1 : 2) * o.path.length) / o.pace; t += 0.3 / o.pace) {
          const [x, z] = strollAt(o, t, spot);
          for (const [a, b] of feet) if ((a - x) * (a - x) + (b - z) * (b - z) < 0.09) assert.fail(`somebody walks into the lantern at ${a}, ${b}`);
        }
    } finally {
      globalThis.drawn = null;
      globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };
    }
  }
});

test("the windows of the buses are lit by the shader", () => {
  const { group } = addRegion(new T.Scene()),
    lively = group.children.find(({ userData }) => userData.traffic);
  let seen = 0;
  lively.traverse(({ isInstancedMesh, geometry, material }) => {
    if (!isInstancedMesh || !geometry.attributes.shine) return;
    const { vertexShader, fragmentShader } = T.ShaderLib.lambert,
      shader = { uniforms: {}, vertexShader, fragmentShader };
    const body = [material].flat().find((o) => o.customProgramCacheKey() === "moving-vehicle");
    if (!body) return;
    body.onBeforeCompile(shader);
    assert.match(shader.fragmentShader, /\+vec3\([\d.,]+\)\*\(max\(-vShine,0\.\)\*lampsOn\)/);
    seen++;
  });
  assert.ok(seen);
});

test("the hill has a clearing with vines along its slope, and people walk up to the gate of the castle", async () => {
  const at = (file) => pathToFileURL(`${example("fellenbruck")}${file}`).href,
    { climb, glade, tower, vineyard } = await import(at("models/land.js")),
    { height } = complete(plan),
    { hut } = landmark("vineyard"),
    metres = ({ rings }) => rings.map((ring) => ring.map((q) => q.map((n) => n * UNIT))),
    lies = (kind, q) => map.areas.some((o) => o.kind === kind && metres(o).some((ring) => inside(ring, q)));
  // A clearing that is an island in the wood would be painted over by it.
  for (const q of [[-40, -130], [-60, -156], [0, -140], [-46, -192]]) assert.ok(lies("grass", q) && !lies("wood", q) && inside(glade, q), `wood at ${q}`);
  assert.ok(lies("wood", [-150, -180]) && lies("wood", [80, -200]));
  const vines = [],
    boxes = [],
    part = (x, z) => ({ roof() {}, person() {}, box: (u, y, v, wide, high, deep, tone, yaw = 0) => boxes.push({ x: x * UNIT + u, z: z * UNIT + v, wide, low: y - high / 2, high: y + high / 2 }), beam: (u, y, v, long, high, deep, tone, yaw) => vines.push({ x: x * UNIT + u, z: z * UNIT + v, long, yaw }) });
  landmarkSites([landmark("vineyard")])[0].draw({ at: part });
  assert.ok(vines.length > 100, `${vines.length} vines`);
  for (const { x, z, long, yaw } of vines) {
    const [a, b] = [-1, 1].map((s) => [x + (s * Math.cos(yaw) * long) / 2, z - (s * Math.sin(yaw) * long) / 2]);
    assert.ok(Math.abs(height(a) - height(b)) < 0.35, `a line that climbs at ${x}, ${z}`);
    assert.ok(toLine(climb, [x, z]).d > 3 && inside(vineyard, [x, z]) && lies("grass", [x, z]), `a vine in the way at ${x}, ${z}`);
  }
  // Walls and stakes go down to the ground on the lower side of the slope, and the door of the hut is not above it.
  assert.ok(boxes.length > 150 && boxes.every(({ low, x, z }) => low <= -0.1 || Math.hypot(x - hut[0], z - hut[1]) < 3));
  for (const { x, z, wide } of boxes.filter((o) => o.high < 1)) assert.ok(toLine(climb, [x, z]).d > 3 && Math.hypot(x - hut[0], z - hut[1]) > wide / 2 + 2);
  const under = [-1.7, 0, 1.7].flatMap((u) => [-1.5, 0, 1.5].map((v) => height([hut[0] + u, hut[1] + v])));
  assert.ok(Math.max(...under) - Math.min(...under) < 1, `the hut stands on a slope of ${Math.max(...under) - Math.min(...under)} m`);
  assert.ok(toLine(climb, hut).d > 5 && vines.every((o) => Math.hypot(o.x - hut[0], o.z - hut[1]) > o.long / 2 + 2));
  // The way ends before the gap in the ring wall, between its piers.
  const [x, z] = climb.at(-1),
    solid = [],
    seats = [],
    guests = [];
  landmarkSites([landmark("ruin")])[0].draw(new Proxy({}, { get: (_, kind) => (u, y, v, wide, high, deep) => {
    if (kind === "box" && y + high / 2 > 0.6) solid.push([u, v, Math.max(wide, deep) / 2]);
    if (kind === "beam" && Math.abs(y - 0.45) < 0.01) seats.push([u, v, wide / 2]);
    if (kind === "seated") guests.push([u, v, wide]);
    if (kind !== "cylinder" && kind !== "tree" && kind !== "shrub" && Math.hypot(u, v) < 17) assert.ok(Math.abs(height([tower[0] + u, tower[1] + v]) - height(tower)) < 0.05, `the castle is not level at ${u}, ${v}`);
  } }));
  assert.ok(guests.length === 3 && guests.every(([u, v, turn]) => turn === 0 && seats.some(([a, b, half]) => Math.abs(u - a) < half - 0.2 && Math.abs(v - b) < 0.1)), "they sit on the benches and look south over the town");
  assert.ok(Math.abs(x - tower[0]) < 1.5 && z - tower[1] > 14 && z - tower[1] < 18);
  for (let v = 4.9; v < 16; v += 0.5) assert.ok(solid.every(([a, b, r]) => Math.hypot(a, b - v) > r + 0.6 || b < 5), `something in the gate at ${v}`);
  const { group, update } = addRegion(new T.Scene()),
    walkers = () => group.children.find(({ userData }) => userData.strolls),
    aside = new T.OrthographicCamera(-0.01, 0.01, 0.01, -0.01, -70, 220);
  // It is planned after the first picture where people walk. Beside the town there is nothing else to wait for.
  aside.position.set(90, 60, 90);
  aside.lookAt(90, 0, 89.9);
  aside.updateMatrixWorld();
  for (let n = 0; !walkers(); n++) assert.ok(n < 3000 && (update(aside, 0) || walkers()), "people come");
  const { strolls } = walkers().userData,
    up = strolls.filter((o) => { const [a, b] = strollAt(o, 0, []); return toLine(climb, [a, b]).d < 2 && b < -122; });
  assert.ok(up.length > 5, `${up.length} on the way up`);
});

test("phones draw the lanterns and guests of the quays as well", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }), navigator: { userAgent: "iPhone" } };
  try {
    const { group, update } = addRegion(new T.Scene()),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, -70, 220),
      fixed = new Set(group.children),
      at = new T.Vector3(1.38, 0.05, 0.3);
    camera.position.setFromSphericalCoords(58, 0.6, 0.4).add(at);
    camera.lookAt(at);
    camera.updateMatrixWorld();
    for (let n = 0; update(camera, 0); n++) assert.ok(n < 3000, "the view settles");
    const guests = quayGuests(map.quays, { ground, unit: UNIT, vertical: 1.65 / UNIT }, () => true),
      m = new T.Matrix4(),
      drawn = group.children.filter((o) => !fixed.has(o)).flatMap((near) => near.userData.crowds ?? []).flatMap((mesh) =>
        Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, m), [m.elements[12], m.elements[14]])));
    const seen = guests.filter(({ x, z }) => drawn.some((q) => gap(q, [x, z]) * UNIT < 0.05));
    assert.ok(seen.length > 15, `${seen.length} of ${guests.length} guests`);
    // The light of lamps rises from the slabs, and not from the slope below them.
    const given = { uniforms: {}, vertexShader: "", fragmentShader: "" };
    lightByLamps(given);
    const { uniforms } = given,
      [land, { x: ox, y: oy, z: sx, w: sy }] = [uniforms.lampsGround.value.image, uniforms.lampsGroundFrame.value];
    for (const [x, z] of quayLamps(map.quays, UNIT)) {
      const height = T.DataUtils.fromHalfFloat(land.data[Math.round((z * sy + oy) * land.height - 0.5) * land.width + Math.round((x * sx + ox) * land.width - 0.5)]);
      assert.ok(height > ground(x, z) + 0.05 * (1.65 / UNIT), `dark at ${x * UNIT}, ${z * UNIT}`);
    }
    // The bulbs of the lanterns, which the shader knows by the code -3.
    const bulbs = [];
    group.traverse(({ geometry }) => {
      const { facade, position } = geometry?.attributes ?? {};
      for (let i = 0; i < (facade?.count ?? 0); i++) if (facade.getZ(i) === -3) bulbs.push([position.getX(i), position.getZ(i)]);
    });
    const lit = quayLamps(map.quays, UNIT).filter((q) => bulbs.some((o) => gap(o, q) * UNIT < 0.4));
    assert.ok(lit.length > 8, `${lit.length} lanterns`);
  } finally {
    globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };
  }
});

test("nothing from a Korean yard stands between the houses, and their lawns have no beds for paved courts", async () => {
  const [{ COURT }, { BACKS }, { TILLED }] = await Promise.all([import("#engine/court-life.js"), import("#engine/shop-backs.js"), import("#maker/slopes.mjs")]);
  assert.deepEqual(Object.keys(COURT).sort(), ["bench", "bicycles", "tubs", "washing"]);
  assert.deepEqual(Object.keys(BACKS).sort(), ["barrow", "bottles", "kegs"]);
  // The knoll of the mill is steeper than a paddy may be, and is ploughed all the same.
  const { x, z } = landmark("windmill"),
    slope = Math.max(...Array.from({ length: 60 }, (_, i) => Math.abs(plan.height([x + i + 1, z]) - plan.height([x + i, z]))));
  assert.ok(slope > TILLED.korean && slope < TILLED.european, `${slope}`);
});
