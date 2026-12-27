// What makes the streets of the Hong Kong theme look lived in: walls, roofs, signs, market, harbour and railings.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { layOut } from "../skills/town-diorama/maker/town.mjs";
import { called } from "#maker/taken.mjs";
import { plan } from "../skills/town-diorama/examples/wanhoi/plan.mjs";

globalThis.__HONG_KONG__ = true; // as build.mjs defines it for these towns, before the engine is loaded
const { addWalls, planWalls } = await import("#engine/hong-kong/walls.js");
const { planRailings, addRailings } = await import("#engine/hong-kong/railings.js");
const { hongKongSigns, neonLighting } = await import("#engine/hong-kong/shops.js");
const { nightMarket } = await import("#engine/hong-kong/market.js");
const { ferry, ferryPier, junk } = await import("#engine/hong-kong/harbour.js");
const { planRoof } = await import("#engine/roof-detail.js");
const { drawVehicle, PAINTS, VEHICLES } = await import("#engine/lane-life.js");
const { clearOfSigns } = await import("#engine/wall-gear.js");
const { stationWord } = await import("#engine/subway-exits.js");
const { sites } = await import("../skills/town-diorama/examples/wanhoi/places.js");

const UNIT = 150;
function newBatch() {
  return {
    position: [], normal: [], color: [], kind: [], index: [],
    push(x, y, z, nx, ny, nz, c, u, v, kind = -1) {
      this.position.push(x, y, z);
      this.normal.push(nx, ny, nz);
      this.color.push(c.getHexString());
      this.kind.push(kind);
      return this.position.length / 3 - 1;
    },
  };
}
/** Triangles face the way they are lit, and no vertex is loose. */
function sound({ position, normal, index }, what) {
  assert.ok([...position, ...normal].every(Number.isFinite), what);
  assert.equal(new Set(index).size, position.length / 3, `${what}: loose vertices`);
  const at = (list, n) => new T.Vector3().fromArray(list, n * 3);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(position, index[i + k]));
    assert.ok(b.sub(a).cross(c.sub(a)).dot(at(normal, index[i])) > 0, `${what}: triangle ${i / 3} faces away`);
  }
}

// ------------------------------------------------------------------ Walls

const wall = (more) => ({ a: [0, 0], ux: 1, uz: 0, nx: 0, nz: -1, foot: 0, length: 14, street: true, shops: true, low: 0, free: () => true, ...more });
const house = (n, more) => ({ x: n * 0.37, z: n * 0.71, metres: 23, front: 4.2, floors: 5, glass: false, sides: [wall(), wall({ street: false, shops: false, low: 0.6 })], ...more });
const walls = (more, count = 150) => Array.from({ length: count }, (_, n) => ({ n, things: planWalls(house(n, more)) }));
const things = (more) => walls(more).flatMap((o) => o.things);

test("the walls of old blocks carry all that their tenants hang out, and stay below the roof", () => {
  const all = things(), kinds = new Set(all.map(({ kind }) => kind));
  for (const kind of ["cooler", "canopy", "washing", "cage", "room", "drain", "branch", "gate", "bills", "roller", "scaffold"]) assert.ok(kinds.has(kind), kind);
  for (const { kind, s, half, y1 } of all) {
    assert.ok(s - half >= 0 && s + half <= 14, `${kind} hangs over the corner`);
    if (kind !== "scaffold") assert.ok(y1 <= 23 - 0.2, `${kind} is higher than the wall`);
  }
  // A shed that is lower than a gate has no room for one.
  assert.ok(things({ metres: 2.9, front: 2.4, floors: 1, sides: [wall({ shops: false })] }).every(({ y1 }) => y1 <= 2.7));
});

test("nothing hangs where something is in the way, and a wall of glass has no coolers", () => {
  assert.equal(things({ sides: [wall({ free: () => false })] }).length, 0);
  assert.equal(things({ metres: 60, floors: 17, glass: true, sides: [wall()] }).length, 0);
  const tower = things({ metres: 60, floors: 17, sides: [wall()] });
  assert.ok(tower.some(({ kind }) => kind === "cooler"));
  assert.ok(tower.every(({ kind }) => ["cooler", "washing", "drain"].includes(kind)), "nobody builds out a tower");
});

test("gates, bills and shutters stand on the pavement of walls without shops", () => {
  const low = things().filter(({ kind }) => ["gate", "bills", "roller"].includes(kind));
  assert.ok(low.length > 50);
  for (const { side, kind, y0, y1 } of low) {
    assert.equal(side, 1, "the other wall has shops");
    if (kind !== "bills") assert.ok(Math.abs(y0 + 0.6) < 0.1, `${kind} floats`);
    assert.ok(y1 < 4.2);
  }
});

test("a scaffold begins above the signs, alone on its wall", () => {
  const signs = [{ s: 2, y: 9, wide: 2, tall: 3, upright: true }],
    free = (s, half, out, y0, y1) => clearOfSigns(signs, s, half, y0, y1);
  let met = 0;
  for (const { things: list } of walls({ sides: [wall({ free })] }, 400)) {
    const poles = list.filter(({ kind }) => kind === "scaffold");
    if (!poles.length) continue;
    met++;
    assert.equal(list.length, 1, "something hangs behind the net");
    assert.ok(poles[0].y0 > 10.5 && poles[0].y0 < 15, `it begins at ${poles[0].y0}`);
    assert.ok(poles[0].y1 > 23, "it ends below the roof");
  }
  assert.ok(met > 10 && met < 80, `${met} of 400 are under repair`);
});

test("the budget of the walls holds, whatever hangs there", () => {
  const list = things(), kinds = new Set(list.map(({ kind }) => kind)), sides = house(0).sides;
  for (const kind of kinds) {
    const batch = newBatch(), some = list.filter((o) => o.kind === kind).slice(0, 20);
    addWalls(batch, sides, some, { unit: UNIT, vertical: 0.011 });
    sound(batch, kind);
    for (const o of some) {
      // One vertex short of what it takes, it has to stay away.
      const cost = addWalls(newBatch(), sides, [o], { unit: UNIT, vertical: 0.011 });
      for (const most of [cost - 1, cost, cost + 40]) assert.ok(addWalls(newBatch(), sides, [o], { unit: UNIT, vertical: 0.011, most }) <= most, `${kind} breaks its budget`);
    }
  }
  assert.ok(addWalls(newBatch(), sides, list, { unit: UNIT, vertical: 0.011, most: 5000 }) <= 5000);
});

// ------------------------------------------------------------------ Signs

test("stacked signs keep clear of each other, of buses and of the roof", () => {
  const noise = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); };
  let stacks = 0;
  for (let n = 0; n < 200; n++) {
    const metres = 14 + (n % 5) * 5,
      signs = hongKongSigns({ x: n * 0.31, z: n * 0.77, metres, ground: 4.2, sides: [{ faces: true, length: 20, units: 5 }] }, "common", false, noise, (words, seed) => words[Math.floor(noise(seed, 3) * words.length)]),
      out = signs.filter((o) => o.upright);
    for (const [i, a] of out.entries()) {
      assert.ok(a.y - a.tall / 2 >= 5.4 - 1e-9, "a bus would hit it");
      assert.ok(a.y + a.tall / 2 <= metres, "it stands above the roof");
      for (const b of out.slice(i + 1)) {
        if (Math.abs(a.s - b.s) < 0.1) stacks++, assert.ok(Math.abs(a.y - b.y) >= (a.tall + b.tall) / 2 + 0.25, "two signs overlap");
        else assert.ok(Math.abs(a.s - b.s) > 4, "neighbours are too close to read");
      }
    }
  }
  assert.ok(stacks > 20, `${stacks}`);
});

test("letters stay dark on a pale board that shines itself", () => {
  const signs = Array.from({ length: 300 }, (_, n) => hongKongSigns({ x: n, z: n * 3, metres: 20, ground: 4.2, sides: [{ faces: true, length: 8, units: 2 }] }, "common", false, (x, z) => (Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 437.5) % 1, (words) => words[0])).flat();
  const light = (hex) => { const { r, g, b } = new T.Color(hex); return 0.21 * r + 0.72 * g + 0.07 * b; };
  let pale = 0;
  for (const { look: { board, ink, shine } } of signs) {
    if (light(board) > light(ink)) pale++, assert.ok(shine[1] < shine[0] / 4, `${ink} on ${board}`);
    else assert.ok(shine[1] > shine[0], `${ink} on ${board}`);
  }
  assert.ok(pale > 50);
  // The neon tube adds no light of its own to such letters.
  assert.match(neonLighting, /float ink=!cool&&vColor\.g>\.35\?0\.:1\.;/);
  assert.match(neonLighting, /tube\*\(letter\*1\.62\+halo\*\.21\)\*ink/);
});

// ------------------------------------------------------------------ Roofs

const roofLook = { top: 0.2, wall: new T.Color("#ecdfca"), plant: new T.Color("#eceee6"), shape: [1, 1, 1], rim: true, gear: true, shafts: false };
const roof = (n, h, w = 22, d = 17) => {
  const [x, z] = [n * 0.37, n * 0.71];
  return planRoof({ p: [[x, z], [x + w / UNIT, z], [x + w / UNIT, z + d / UNIT], [x, z + d / UNIT]], type: 0, h, style: n }, roofLook);
};

test("huts, tanks and aerials gather on old roofs, all within the parapet", () => {
  const door = new T.Color("#5b7568").getHexString(), huts = [];
  for (let n = 0; n < 80; n++) {
    const { gear, outline } = roof(n, 20), [s, t] = [0, 1].map((k) => outline.map((q) => q[k]));
    assert.ok(gear.length > 30, `roof ${n} is empty`);
    huts.push(gear.filter(({ color }) => color.getHexString() === door).length / 2); // one to the front and one to the back
    for (const { points } of gear) for (const [a, b, y] of points) {
      assert.ok(a > Math.min(...s) && a < Math.max(...s) && b > Math.min(...t) && b < Math.max(...t), `roof ${n}: something hangs over the edge`);
      assert.ok(y >= -1 && y < 9);
    }
  }
  const [none, many] = [huts.filter((n) => n === 0).length, huts.filter((n) => n > 1).length];
  assert.ok(none > 5 && many > 20, `${none} roofs without a hut, ${many} with several`);
});

test("every tower ends in a mast with a warning light, with or without a stair head", () => {
  const lamp = new T.Color("#ff5a3c").getHexString(),
    towers = layOut(plan).buildings.filter(({ h, type }) => h >= 40 && (type === 0 || type === 2));
  assert.ok(towers.length > 10, `${towers.length} towers`);
  let low = 0;
  for (const { p, h, type, style = 0 } of towers) {
    const { gear, room } = planRoof({ p: p.map(([x, z]) => [x / UNIT, z / UNIT]), h, type, style }, roofLook),
      top = gear.filter(({ color }) => color.getHexString() === lamp).flatMap(({ points }) => points.map((q) => q[2]));
    if (!room) low++;
    assert.ok(Math.max(...top) > 6, `the tower at ${p[0]} has none`);
  }
  assert.ok(low, "no tower without a lift room was looked at");
});

// ------------------------------------------------------------------ Models

/** What a site draws, as boxes in metres on the map: { x, z, low, high, hx, hz, lit }, and its people and signs. */
function drawn(site) {
  const parts = [], people = [], signs = [];
  const at = (px, pz) => {
    const [ox, oz] = [px * UNIT, pz * UNIT];
    const add = (x, y, z, w, h, d, yaw = 0, lit = false) => {
      assert.ok([x, y, z, w, h, d, yaw].every(Number.isFinite) && w > 0 && h > 0 && d > 0, site.key);
      const [c, s] = [Math.abs(Math.cos(yaw)), Math.abs(Math.sin(yaw))];
      parts.push({ x: ox + x, z: oz + z, low: y - h / 2, high: y + h / 2, hx: (w * c + d * s) / 2, hz: (w * s + d * c) / 2, lit });
    };
    return {
      at,
      box: (x, y, z, w, h, d, color, yaw, detail, lit) => add(x, y, z, w, h, d, yaw, lit),
      beam: (x, y, z, w, h, d, color, yaw) => add(x, y, z, w, h, d, yaw),
      roof: (x, y, z, w, h, d) => add(x, y, z, w, h, d),
      cylinder: (x, y, z, a, b, h, color, segments, detail, lit) => add(x, y, z, 2 * Math.max(a, b), h, 2 * Math.max(a, b), 0, lit),
      ridge: (points, w, h) => points.slice(1).forEach((q, i) => add((points[i][0] + q[0]) / 2, (points[i][1] + q[1]) / 2, (points[i][2] + q[2]) / 2, Math.abs(q[0] - points[i][0]) || w, h + Math.abs(q[1] - points[i][1]), Math.abs(q[2] - points[i][2]) || w)),
      sign: (x, y, z, w, h, text, yaw = 0) => signs.push({ x: ox + x, y, z: oz + z, text, yaw }),
      person: (x, y, z) => people.push({ x: ox + x, y, z: oz + z }),
    };
  };
  site.draw(at(site.x, site.z));
  return { parts, people, signs };
}

test("people walk through the night market, between its stalls and below its lanterns", () => {
  const site = nightMarket("m", -62, -33, 9, "青榕夜市"), { parts, people, signs } = drawn(site);
  assert.equal(site.preserve, true, "the houses beside it stay");
  const low = parts.filter((o) => o.low < 2.3);
  for (const { x, hx, low: y } of low) assert.ok(Math.abs(x + 62) - hx > 0.55, `something stands in the aisle, ${y} m up`);
  // The shops behind the stalls can be reached: only the posts of the gates and lamps stand beyond the kerb.
  for (const { x, hx } of low) assert.ok(Math.abs(x + 62) + hx < 3.6 || hx < 0.45, "a stall blocks the pavement");
  assert.ok(parts.filter(({ lit }) => lit).length > 40, "it is dark at night");
  assert.ok(people.length > 20);
  assert.equal(signs.length, 4);
  assert.deepEqual([...new Set(signs.map(({ yaw }) => yaw))].sort(), [0, Math.PI], "the name is read from both ends");
});

test("each model stays within the box that it reserves, turned or not", () => {
  for (const site of [...sites.slice(1), ferry("a", 0, 0), ferry("b", 0, 0, 1), junk("j", 0, 0)]) {
    const [a, b, c, d] = site.box.map((v) => v * UNIT), { parts, people } = drawn(site);
    // The gangways of the pier reach over to the quay, and a gate over the pavement.
    const [mx, mz] = site.key === "ferry-pier" ? [0, 5.5] : site.preserve ? [0.6, 0.5] : [0, 0];
    for (const { x, z, hx, hz } of [...parts, ...people.map((o) => ({ ...o, hx: 0, hz: 0 }))])
      assert.ok(x - hx >= a - mx && x + hx <= b + mx && z - hz >= c - mz && z + hz <= d + mz, `${site.key} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});

test("the ferries, their pier and the junk are afloat and apart from each other", () => {
  const boats = sites.filter(({ key }) => /^(ferry|red)/.test(key));
  assert.equal(boats.length, 4);
  for (const site of boats) {
    const z = site.box[2] * UNIT;
    assert.ok(z >= 140, `${site.key} lies ashore`);
    assert.ok(Math.min(...drawn(site).parts.map(({ low }) => low)) < 0.2, `${site.key} floats in the air`);
    for (const other of boats) if (other !== site) assert.ok(site.box[0] >= other.box[1] || site.box[1] <= other.box[0] || site.box[2] >= other.box[3] || site.box[3] <= other.box[2], `${site.key} touches ${other.key}`);
  }
  assert.ok(drawn(ferryPier("p", 0, 0, "碼頭")).signs.length === 2);
});

test("the markets of Wan Hoi keep to their lane, clear of houses and crossings", () => {
  const { buildings } = layOut(plan), markets = sites.filter(({ key }) => key.startsWith("banyan"));
  assert.equal(markets.length, 2);
  for (const { box, key } of markets) {
    const [a, b, c, d] = box.map((v) => v * UNIT);
    for (const { p } of buildings) for (const [x, z] of p) assert.ok(!(x > a && x < b && z > c && z < d), `${key} runs into a house`);
    for (const { p: [[, z0], [, z1]], w = 6 } of plan.streets.filter(({ p }) => p[0][1] === p.at(-1)[1])) assert.ok(z0 !== z1 || d < z0 - w / 2 || c > z0 + w / 2, `${key} blocks a street`);
  }
});

test("a station keeps the word of its own language", () => {
  for (const word of [called, (name) => stationWord({ name })]) assert.deepEqual(["灣海站", "모음역", "모음"].map(word), ["灣海站", "모음역", "모음역"]);
});

// ------------------------------------------------------------------ Streets

const street = (more) => ({ kind: "secondary", w: 13, major: true, p: [[0, 0], [1, 0]], ...more });

test("railings follow the kerbs of main streets and leave the ways across open", () => {
  const gap = (x) => Math.abs(x * UNIT - 75) < 4,
    panels = planRailings([street()], { unit: UNIT, free: (x) => !gap(x) });
  assert.ok(panels.length > 60 && panels.length < 150, `${panels.length}`);
  for (const [a, b] of panels) {
    for (const [x, z] of [a, b]) {
      assert.ok(Math.abs(Math.abs(z) * UNIT - 6.5 - 0.32) < 1e-6, "it stands off the kerb");
      assert.ok(!gap(x), "it closes the crossing");
    }
    assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) * UNIT - 2) < 1e-6);
  }
  assert.equal(new Set(panels.map(([[, z]]) => Math.sign(z))).size, 2, "on both sides");
  for (const other of [{ bridge: true }, { sunk: true }, { kind: "minor", major: false, w: 6 }]) assert.equal(planRailings([street(other)], { unit: UNIT, free: () => true }).length, 0, JSON.stringify(other));
});

test("railings follow the slope of their street", () => {
  const batch = newBatch(), level = (x) => 0.1 * x;
  addRailings(batch, planRailings([street()], { unit: UNIT, free: () => true }).slice(0, 5), { level, unit: UNIT, vertical: 0.011 });
  sound(batch, "railing");
  for (let i = 0; i < batch.position.length; i += 3) {
    const high = (batch.position[i + 1] - level(batch.position[i])) / 0.011;
    assert.ok(high > -0.2 && high < 1.1, `${high}`);
  }
});

test("a minibus is cream below a green or red roof, and costs what it says", () => {
  const batch = newBatch(), { half, wide, vertices, triangles } = VEHICLES.minibus, paint = PAINTS.minibus[0];
  drawVehicle(batch, () => 0, { x: 0, z: 0, ux: 1, uz: 0, half, wide, type: "minibus", paint });
  assert.equal(batch.position.length / 3, vertices);
  assert.equal(batch.index.length / 3, triangles);
  sound(batch, "minibus");
  const heights = (hex) => batch.color.flatMap((c, i) => (c === hex ? [batch.position[3 * i + 1]] : [])),
    [body, lid] = [heights("efe6cd"), heights(paint.getHexString())];
  assert.ok(body.length && lid.length);
  assert.ok(Math.min(...lid) > Math.min(...body) && Math.max(...lid) >= Math.max(...body), "the roof is not in the color of its line");
});
