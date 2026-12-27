import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createFacades } from "#engine/region-facades.js";
import { ROOF_CAP, addRoofDetails, inset, liftRise, planRoof } from "#engine/roof-detail.js";
import { FINISH, HALL_SPAN, roofGrid, roofShader } from "#engine/roof-finish.js";

const UNIT = 150,
  VERTICAL = 1.65 / UNIT,
  TOP = 0.2;
const metre = { unit: UNIT, vertical: VERTICAL };

// Footprints in metres.
const plans = {
  house: [[0, 0], [14, 0], [14, 11], [0, 11]],
  shed: [[0, 0], [60, 0], [60, 35], [0, 35]],
  L: [[0, 0], [40, 0], [40, 14], [15, 14], [15, 36], [0, 36]],
  U: [[0, 0], [45, 0], [45, 30], [32, 30], [32, 13], [13, 13], [13, 30], [0, 30]],
  slanted: [[0, 0], [30, 4], [36, 19], [22, 28], [3, 21]],
  triangle: [[0, 0], [34, 0], [17, 30]],
  spike: [[0, 0], [40, 0], [0, 6]],
};
/** A building at (x, z) in units, turned by `angle`. */
function make(shape, type, { x = 0, z = 0, angle = 0, h = 9, style = 0, back = false } = {}) {
  const c = Math.cos(angle) / UNIT,
    s = Math.sin(angle) / UNIT;
  const p = shape.map(([u, v]) => [x + u * c - v * s, z + u * s + v * c]);
  return { p: back ? p.reverse() : p, type, h, style, shop: false };
}
const wall = new T.Color("#ecdfca"),
  plant = new T.Color("#eceee6");
const look = { top: TOP, wall, plant, shape: [1, 1, 1], rim: true, gear: true, shafts: false };

function newBatch() {
  return {
    position: [],
    normal: [],
    color: [],
    kind: [],
    index: [],
    push(x, y, z, nx, ny, nz, c, u, v, kind) {
      assert(c.isColor);
      this.position.push(x, y, z);
      this.normal.push(nx, ny, nz);
      this.color.push(c.getHex());
      this.kind.push(kind);
      return this.position.length / 3 - 1;
    },
  };
}
function dress(buildings, compact = false, own = look) {
  const batch = newBatch();
  const used = addRoofDetails(batch, buildings, () => own, { ...metre, compact });
  assert.equal(used, batch.position.length / 3, "The reported cost is wrong");
  return batch;
}
/** Finite values, unit normals, and triangles that face the way they are lit. */
function sound({ position, normal, index }, what) {
  assert([...position, ...normal].every(Number.isFinite), `${what}: a number is missing`);
  assert.equal(new Set(index).size, position.length / 3, `${what}: loose vertices`);
  const at = (list, n) => new T.Vector3().fromArray(list, n * 3);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(position, index[i + k])),
      face = b.sub(a).cross(c.sub(a)),
      n = at(normal, index[i]);
    assert(Math.abs(n.length() - 1) < 1e-6, `${what}: normal ${i / 3}`);
    assert(face.dot(n) > 0, `${what}: triangle ${i / 3} faces away`);
  }
}
/** Metres that a point lies outside of a footprint, 0 within it. */
function outside(p, x, z) {
  let inside = false,
    best = Infinity;
  p.forEach(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside;
    const t = T.MathUtils.clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
    best = Math.min(best, Math.hypot(x - a - t * (c - a), z - b - t * (d - b)));
  });
  return inside ? 0 : best * UNIT;
}

test("a parapet follows irregular plans and avoids impossible ones", () => {
  for (const name of ["house", "L", "U", "slanted", "triangle"])
    assert.equal(inset(plans[name], 0.35)?.length, plans[name].length, name);
  assert.deepEqual(
    inset(plans.house, 1).map((q) => q.map((v) => +v.toFixed(6))),
    [[1, 1], [13, 1], [13, 10], [1, 10]],
  );
  assert.equal(inset(plans.spike, 0.35), null, "spike");
  // Two blocks joined by a gap too narrow for two parapets.
  const neck = [[0, 0], [10, 0], [10, 4], [15, 4], [15, 0], [25, 0], [25, 10], [15, 10], [15, 4.3], [10, 4.3], [10, 10], [0, 10]];
  assert.equal(inset(neck, 0.35), null, "neck");
});

for (const compact of [false, true]) {
  const device = compact ? "compact" : "desktop";

  test(`everything stands on its own roof (${device})`, () => {
    let equipped = 0;
    for (const [name, shape] of Object.entries(plans))
      for (const type of [0, 1, 2, 3])
        for (let i = 0; i < 12; i++) {
          const b = make(shape, type, {
            x: i * 1.37 - 5, z: 3 - i * 0.71, angle: i * 0.55, h: i % 3 ? 9 : 40, style: i * 85, back: i % 2 === 1,
          });
          const what = `${name}, type ${type}, site ${i}`,
            batch = dress([b], compact);
          if (batch.index.length) sound(batch, what);
          for (let k = 0; k < batch.position.length; k += 3) {
            const [x, y, z] = batch.position.slice(k, k + 3),
              up = (y - TOP) / VERTICAL;
            assert(outside(b.p, x, z) < 0.03, `${what} reaches over the edge`);
            // Only the lid of the lift room lies higher than the machines.
            const most = b.h < 24 ? 3.2 : Math.max(3.2, liftRise(b.h, 1) / VERTICAL + 0.3);
            assert(up > -1e-6 && up < most, `${what} is ${up} m tall`);
          }
          assert(batch.kind.every((k) => k === -1 || k === -3), `${what} would show windows of the facade`); // -3 is a lit pane of a rooftop room
          const { taken, gear } = planRoof(b, look, { compact });
          if (gear.length) equipped++;
          taken.forEach((p, m) =>
            taken.slice(m + 1).forEach((q) =>
              assert(
                p.s0 >= q.s1 || p.s1 <= q.s0 || p.t0 >= q.t1 || p.t1 <= q.t0,
                `${what}: two things overlap`,
              ),
            ),
          );
        }
    assert(equipped > 100, `Only ${equipped} roofs have equipment`);
  });

  test(`a crowded chunk stays within budget and comes out twice (${device})`, () => {
    const crowd = Array.from({ length: 1300 }, (_, i) =>
      make(plans.house, i % 4, { x: (i % 20) * 0.2, z: Math.floor(i / 20) * 0.2 }),
    );
    const batch = dress(crowd, compact),
      used = batch.position.length / 3;
    assert(used <= ROOF_CAP[device], `${used} vertices`);
    assert(used > ROOF_CAP[device] * 0.9, `Only ${used} vertices`);
    const again = dress(crowd, compact);
    for (const list of ["position", "normal", "color", "index"])
      assert.deepEqual(again[list], batch[list], `${list} changes`);
  });
}

test("the roof is darker next to a parapet and a stair house, and as before further in", () => {
  const roof = new T.Color("#a9c7bb"),
    own = { ...look, roof };
  const block = [[0, 0], [70, 0], [70, 15], [0, 15]];
  for (const [shape, h] of [[plans.L, 9], [block, 50]]) {
    const b = make(shape, 1, { h, angle: 0.4 }),
      plan = planRoof(b, own),
      shade = plan.extras().shade.filter(({ tones }) => tones);
    assert(shade.length > plan.outline.length, "none around the stair house");
    for (const { points, tones, out } of shade) {
      assert.deepEqual(out, [0, 0, 1]);
      assert(points.every((q) => q[2] > 0.01 && q[2] < 0.05), "lies on the roof");
      assert(tones[0].g < 0.6 * roof.g && tones[1].g < 0.6 * roof.g);
      for (const k of [2, 3]) assert(Math.abs(tones[k].g - roof.g) < 1e-6, "ends in the tone of the roof");
      const wide = Math.hypot(points[0][0] - points[3][0], points[0][1] - points[3][1]);
      assert(wide > 0.2 && wide < 2.6, `${wide} m wide`);
    }
    // Two bands across each other would show their borders.
    const middles = shade.map(({ points }) => [0, 1].map((k) => (points[2][k] + points[3][k]) / 2)),
      parapet = shade.slice(0, plan.outline.length).map(({ points }) => points.map((q) => q.slice(0, 2)));
    for (const [s, t] of middles.slice(plan.outline.length))
      for (const band of parapet) assert(outside(band.map((q) => q.map((v) => v / UNIT)), s / UNIT, t / UNIT) > -1e-9
        && !(outside(band.map((q) => q.map((v) => v / UNIT)), s / UNIT, t / UNIT) === 0), "lies on the shade of the parapet");
  }
  assert.equal(planRoof(make(block, 1, { h: 50 }), own, { compact: true }).extras().shade.length, 0);
  assert(!planRoof(make(block, 1, { h: 50 }), look).extras().shade.some(({ tones }) => tones), "without a tone to end in");
});

test("a long block has a stair house for every core, unless shafts rise there already", () => {
  const long = [[0, 0], [70, 0], [70, 14], [0, 14]],
    houses = (own, shape = long) => {
      const plan = planRoof(make(shape, 1, { h: 50 }), { ...look, ...own }),
        { fine } = plan.extras();
      // Each has a lid, which is the only thing at that height.
      return { fine, more: fine.filter(({ points, out }) => out[2] === 1 && points.every((q) => Math.abs(q[2] - 2.94) < 1e-9)) };
    };
  assert.equal(houses({}).more.length, 2);
  assert.equal(houses({ shafts: true }).more.length, 0);
  assert.equal(houses({}, [[0, 0], [40, 0], [40, 14], [0, 14]]).more.length, 0);
  assert(houses({ shafts: true }).fine.length > 10, "shafts for the air of kitchens");
});

test("what is only for spare budget waits for all else", () => {
  const roof = new T.Color("#a9c7bb"),
    crowd = (length) => Array.from({ length }, (_, i) =>
      make(plans.house, i % 3, { x: (i % 40) * 0.2, z: Math.floor(i / 40) * 0.2, h: 9 }));
  const sizes = [400, 3000].map((n) => [look, { ...look, roof }].map((own) => dress(crowd(n), false, own).position));
  assert(sizes[0][1].length > sizes[0][0].length, "room to spare");
  const [without, along] = sizes[1];
  assert(without.length / 3 > ROOF_CAP.desktop * 0.97);
  assert(without.every((v, i) => v === along[i]), "a full chunk keeps its parapets and machines");
});

test("neighbours differ and some houses stay plain", () => {
  const counts = Array.from({ length: 60 }, (_, i) =>
    planRoof(make(plans.house, 0, { x: i * 0.31, z: i * 0.17 }), look).gear.length,
  );
  assert(counts.includes(0), "Every house has equipment");
  assert(new Set(counts).size >= 4, `Only ${new Set(counts).size} kinds of roof`);
});

test("no large shop or public building has a bare roof", () => {
  const hall = [[0, 0], [70, 0], [70, 45], [0, 45]];
  for (let i = 0; i < 60; i++) {
    const at = { x: i * 0.31, z: i * 0.17, h: 14 };
    const large = planRoof(make(hall, 0, at), look),
      phone = planRoof(make(hall, 0, at), look, { compact: true });
    assert(large.taken.length >= 5, `Site ${i} has only ${large.taken.length} things on 3150 m2`);
    assert(phone.gear.length > 0 && phone.gear.length < large.gear.length);
  }
});

test("solar panels look south", () => {
  let panels = 0;
  for (let i = 0; i < 40; i++) {
    const { normal } = dress([make(plans.shed, 3, { x: i * 0.9, angle: i * 0.4 })]);
    // Nothing else on a roof slopes.
    for (let k = 0; k < normal.length; k += 3)
      if (normal[k + 1] > 0.1 && normal[k + 1] < 0.99) {
        panels++;
        assert(normal[k + 2] > 0, `Site ${i} has panels facing north`);
      }
  }
  assert(panels > 0, "No shed has panels");
});

test("roofs without a look stay plain", () => {
  assert.equal(dress([make(plans.shed, 3)], false, null).position.length, 0);
});

test("the ventilators of a hall stand on the ridges that the shader draws", () => {
  for (const [w, d] of [[120, 70], [70, 120], [90, 50]]) {
    const b = make([[0, 0], [w, 0], [w, d], [0, d]], 3, { x: 1, z: 2, angle: 0.4 }),
      long = Math.max(w, d), deep = Math.min(w, d);
    const { p } = b,
      // The first of the longest walls, as in roofGrid().
      { at } = roofGrid(createFacades({ ground: () => 0, ...metre }).sidesOf(p).sides, 3, UNIT);
    const { cx, cz, ux, uz, taken } = planRoof(b, look),
      onRidge = taken.filter(({ s0, s1, t0, t1 }) => {
        const [s, t] = [(s0 + s1) / 2, (t0 + t1) / 2],
          [u, v] = at({ x: cx + (s * ux - t * uz) / UNIT, y: cz + (s * uz + t * ux) / UNIT });
        assert.ok(u > -1e-6 && u < long + 1e-6 && v > -1e-6 && v < deep + 1e-6, `${u}, ${v}`);
        return Math.abs((v % HALL_SPAN) - HALL_SPAN / 2) < 0.01;
      });
    assert.ok(onRidge.length >= 6, `${onRidge.length} on ${w} x ${d}`);
  }
});

test("relief gives plain roofs a parapet and shops, which have one, only machines", () => {
  const facades = createFacades({ ground: () => 0, ...metre });
  /** Vertices that roof-detail.js puts above the roof line: at the walls and further in. */
  function above(b) {
    const batch = newBatch();
    batch.add = () => {}; // older relief stands on roofs as whole blocks
    facades.addRelief(batch, [b], false);
    const count = { walls: 0, middle: 0 };
    for (let i = 0; i < batch.position.length; i += 3) {
      const [x, y, z] = batch.position.slice(i, i + 3);
      if (y <= b.h * VERTICAL + 1e-6) continue;
      const near = b.p.some((q, k) => {
        const r = b.p[(k + 1) % b.p.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]);
        return Math.abs((x - q[0]) * (r[1] - q[1]) - (z - q[1]) * (r[0] - q[0])) / l < 0.5 / UNIT;
      });
      count[near ? "walls" : "middle"]++;
    }
    return count;
  }
  const b = make(plans.shed, 0, { h: 12 }),
    [plain, shop] = [above(b), above({ ...b, shop: true })];
  assert(plain.walls > 0 && plain.middle > 0, "A plain roof stays bare");
  assert.equal(shop.walls, 0, "A shop has two parapets");
  assert(shop.middle > 0, "A large shop has no machines");
});

test("large roofs carry their own metres and mark, small ones none", () => {
  const { sidesOf } = createFacades({ ground: () => 0, ...metre });
  const grid = (shape, type, more) => roofGrid(sidesOf(make(shape, type, more).p).sides, type, UNIT);
  assert.equal(grid([[0, 0], [9, 0], [9, 8], [0, 8]], 0), null);
  assert.equal(grid(plans.shed, 3).span[3], FINISH.hall);
  assert.equal(grid(plans.shed, 2).span[3], FINISH.deck);
  for (const back of [false, true]) {
    const b = make(plans.shed, 3, { x: 4, z: -3, angle: 1.1, back }),
      { at } = roofGrid(sidesOf(b.p).sides, 3, UNIT);
    const all = b.p.map(([x, y]) => at({ x, y }).map((v) => Math.round(v)));
    assert.deepEqual(all.map(String).sort(), ["0,0", "0,35", "60,0", "60,35"]);
  }
  // The marks of the shader: fans and panels first, then the two finishes of whole roofs.
  assert.match(roofShader, /if\(vSpan\.w>2\.5\)\{[^]*if\(vSpan\.w<3\.5\)\{[^]*\}else if\(vSpan\.w>1\.5\)\{/);
});

test("low houses have hipped roofs, small sheds gables, and only over plans close to a rectangle", () => {
  const pitched = { ...look, pitched: true };
  for (const [name, type, faces] of [["house", 0, 9], ["house", 3, 7]])
    for (let i = 0; i < 8; i++) {
      const b = make(plans[name], type, { x: i * 2.1, z: -i, angle: i * 0.7, back: i % 2 === 1 }),
        { pitch, rim, gear } = planRoof(b, pitched);
      assert.equal(pitch.length, faces);
      assert.equal(rim.length + gear.length, 0, "nothing else stands on it");
      const batch = dress([b], false, pitched);
      sound(batch, `${name} ${i}`);
      let ridge = 0;
      for (let k = 0; k < batch.position.length; k += 3) {
        const [x, y, z] = batch.position.slice(k, k + 3);
        assert.ok(outside(b.p, x, z) < 0.65, "eaves reach a little beyond the walls");
        ridge = Math.max(ridge, (y - TOP) / VERTICAL);
      }
      assert.ok(batch.normal.some((n, k) => k % 3 === 1 && n < -0.99), "eaves seen from the street");
      assert.ok(ridge > 0.9 && ridge < 3, `a ridge ${ridge} m up`);
    }
  for (const name of ["L", "U", "slanted", "triangle", "shed"])
    assert.equal(planRoof(make(plans[name], 0), pitched).pitch.length, 0, name);
});

test("the shrubs of a roof garden stand in their box on that roof, and phones have none", () => {
  const houses = Array.from({ length: 60 }, (_, i) =>
    make(plans.house, i % 2 ? 0 : 2, { x: i * 0.37, z: i * 0.23, h: 9, angle: i * 0.4 }));
  const plant = (compact) => {
    const shrubs = [];
    addRoofDetails(newBatch(), houses, () => look, { ...metre, compact, shrubs });
    return shrubs;
  };
  const shrubs = plant(false);
  assert(shrubs.length > 20, `${shrubs.length} shrubs`);
  for (const [x, y, z, r, color] of shrubs) {
    assert(houses.some((b) => outside(b.p, x, z) === 0), "beside the roof");
    assert(y > TOP && (y - TOP) / VERTICAL < 0.6 && r * UNIT < 1 && color.isColor);
  }
  assert.equal(plant(true).length, 0);
});

test("the boxes of vegetables stand on low old houses alone", () => {
  // They are planted lower than any shrub.
  const boxes = (type, h) => Array.from({ length: 120 }, (_, i) => make(plans.house, type, { x: i * 0.37, z: i * 0.23, h }))
    .filter((b) => planRoof(b, look, metre).shrubs.some(([, , y]) => y === 0.28)).length;
  assert(boxes(0, 9) > 10, `${boxes(0, 9)}`);
  for (const [type, h] of [[0, 25], [1, 9], [2, 9], [3, 9]]) assert.equal(boxes(type, h), 0, `${type}`);
});

test("offices have a green corner on some roofs, and small houses boxes of vegetables", () => {
  const share = (type) => {
    const all = Array.from({ length: 120 }, (_, i) => make(plans.house, type, { x: i * 0.37, z: i * 0.23, h: type === 2 ? 21 : 9 }));
    return all.filter((b) => planRoof(b, look, metre).shrubs.length).length / all.length;
  };
  assert(share(2) > 0.2 && share(2) < 0.75, `${share(2)}`);
  assert(share(0) > 0.25 && share(0) < 0.9, `${share(0)}`);
});

test("a roof without its boxes, once the budget is used up, has no shrubs either", () => {
  const houses = Array.from({ length: 3000 }, (_, i) =>
    make(plans.house, i % 2 ? 0 : 2, { x: (i % 60) * 0.3, z: Math.floor(i / 60) * 0.3, h: 9, angle: i * 0.4 }));
  const batch = newBatch(),
    shrubs = [];
  addRoofDetails(batch, houses, () => look, { ...metre, compact: false, shrubs });
  // The kerb of a box stands within 1.5 m of its shrubs.
  const cell = (x, z) => `${Math.floor((x * UNIT) / 2)},${Math.floor((z * UNIT) / 2)}`,
    drawn = new Set(),
    p = batch.position;
  for (let i = 0; i < p.length; i += 3) drawn.add(cell(p[i], p[i + 2]));
  const near = ([x, , z]) => [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => drawn.has(cell(x + (2 * a) / UNIT, z + (2 * b) / UNIT))));
  assert(shrubs.length > 100);
  assert.equal(shrubs.filter((o) => !near(o)).length, 0);
});

test("some low old houses have a room on the roof, and washing on a line", () => {
  const roofs = (type, h, compact) => Array.from({ length: 120 }, (_, i) => planRoof(make(plans.house, type, { x: i * 0.31, z: i * 0.17, h }), look, { ...metre, compact }).gear),
    rooms = (list) => list.filter((gear) => gear.some(({ code }) => code === -3)).length,
    washing = (list) => list.filter((gear) => gear.some(({ points }) => points.every(([, , y]) => y >= 0.6 && y <= 1.66) && Math.abs(points[0][0] - points[1][0]) > 0.67 && Math.abs(points[0][0] - points[1][0]) < 0.69)).length;
  const old = roofs(0, 9);
  assert(rooms(old) > 20 && rooms(old) < 60, `${rooms(old)} of 120`);
  assert(washing(old) > 20, `${washing(old)} of 120 with washing`);
  for (const other of [roofs(0, 30), roofs(2, 9), roofs(0, 9, true)]) assert.equal(rooms(other), 0);
});
