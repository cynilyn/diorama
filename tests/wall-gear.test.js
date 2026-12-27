// Outdoor units and pipes on the walls of houses.
import test from "node:test";
import assert from "node:assert/strict";
import { FAMILY, withFamily } from "#engine/building-types.js";
import { addGear, clearOfSigns, planGear } from "#engine/wall-gear.js";
import { planSigns } from "#engine/shop-signs.js";

const wall = (more) => ({ a: [0, 0], ux: 1, uz: 0, nx: 0, nz: -1, foot: 0, length: 12, street: false, free: () => true, ...more });
const house = (n, more = {}) => ({ x: n * 0.37, z: n * 0.71, style: withFamily(0, FAMILY.villa), metres: 11.6, front: 0, floors: 4, sides: [wall(), wall({ street: true })], ...more });
const all = (more) => Array.from({ length: 200 }, (_, n) => planGear(house(n, more))).flat();

test("units hang between the windows of every kind of house that has room for them", () => {
  const units = all().filter(({ kind }) => kind === "unit");
  assert(units.length > 100, `${units.length}`);
  for (const { s, y0, y1 } of units) {
    // Three bays of four metres: windows end 0.14 of a bay from its border.
    assert(Math.abs(s - 4) < 0.01 || Math.abs(s - 8) < 0.01);
    assert(y0 >= 0.3 && y1 < 11.6);
  }
  assert.equal(all({ style: withFamily(0, FAMILY.glazed) }).length, 0, "none on a wall of glass");
});

test("most are on the walls away from the street, which has no gas pipe", () => {
  const gear = all(),
    on = (side, kind) => gear.filter((o) => o.side === side && o.kind === kind).length;
  assert(on(0, "unit") > 2 * on(1, "unit") && on(1, "unit") > 0);
  assert(on(0, "gas") > 20 && on(1, "gas") === 0);
  assert(on(0, "rain") > on(1, "rain"));
});

test("nothing hangs where something is in the way, or in front of a shop", () => {
  assert.equal(all({ sides: [wall({ free: () => false })] }).length, 0);
  const above = all({ front: 4.2, floors: 2 }).filter(({ kind }) => kind === "unit");
  assert(above.length > 20 && above.every(({ y0 }) => y0 > 4.4));
});

test("no unit hangs behind a sign: not behind a round lamp, nor a board upstairs", () => {
  let met = 0, kept = 0;
  for (let n = 0; n < 400; n++) {
    const length = 6 + (n % 26),
      [metres, front, floors] = [14, 4.2, 3],
      at = { x: n * 0.37, z: n * 0.71 },
      signs = planSigns({ ...at, metres, ground: front, storey: (metres - front) / floors, floors, sides: [{ length, faces: true, units: Math.max(1, Math.round(length / 5)) }] }, "market"),
      units = (free) => planGear({ ...at, style: withFamily(0, FAMILY.stone), metres, front, floors, sides: [wall({ length, street: true, free })] }).filter(({ kind }) => kind === "unit"),
      // A lamp is 0.26 m wide along its wall, a unit 0.84 m.
      hit = ({ s, y0, y1 }) => signs.some((o) => Math.abs(o.s - s) < 0.42 + (o.upright ? 0.13 : o.wide / 2) && y0 < o.y + o.tall / 2 && y1 > o.y - o.tall / 2);
    met += units(() => true).filter(hit).length;
    const own = units((s, half, out, y0, y1) => clearOfSigns(signs, s, half, y0, y1));
    kept += own.length;
    assert(!own.some(hit), `${n}`);
  }
  const board = [{ s: 5, y: 3, wide: 2, tall: 1 }];
  assert(!clearOfSigns(board, 5, 0.5, 3, 3.7) && clearOfSigns(board, 5, 0.5, 3, 3.7, 0.6) && clearOfSigns(board, 7, 0.5, 3, 3.7), "a wall that counts from higher up");
  assert(met > 10 && kept > 100, `${met} would, ${kept} are left`);
});

test("a unit is a closed box that stands out from its wall", () => {
  const batch = { position: [], index: [], push(...v) { this.position.push(v[0], v[1], v[2]); return this.position.length / 3 - 1; } },
    own = house(1),
    count = addGear(batch, own, [{ side: 0, kind: "unit", s: 4, y0: 1, y1: 1.7 }], { unit: 1, vertical: 1 });
  assert.equal(count, batch.position.length / 3);
  assert(count <= 72, "no more than the budget counts for one");
  for (let i = 0; i < batch.position.length; i += 3) {
    const [x, y, z] = batch.position.slice(i, i + 3);
    assert(x > 3.4 && x < 4.6 && y > 0.9 && y < 2.6 && z <= 0 && z > -0.6);
  }
});
