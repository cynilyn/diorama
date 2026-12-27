// Petrol stations: beside a made-up street, and on the example town.
import test from "node:test";
import assert from "node:assert/strict";
import { inside } from "#engine/block-paving.js";
import {
  addStations, corners, islandsOf, meetsStation, planStations, stationCover, stationPosts,
} from "#engine/fuel-stations.js";
import { crosses } from "#engine/plan-geometry.js";
globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const m = (points) => points.map(([x, z]) => [x / UNIT, z / UNIT]);
const shape = (points, more = {}) => {
  const p = m(points),
    [xs, zs] = [0, 1].map((k) => p.map((q) => q[k]));
  return { ...more, p, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const house = (x0, x1, z0, z1, more = {}) => shape([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], { h: 7, type: 3, ...more });
/** A street along z = 0, 20 m wide, so that its kerbs are at 10 m. */
const street = shape([[-300, 0], [300, 0]], { kind: "primary", w: 20 });
const plan = (at, buildings = [], roads = [street], wet) => planStations(m([].concat(at.length && at[0].length ? at : [at])), { roads, buildings, wet }, UNIT);
/** The ends of a rectangle on the map, in metres. */
const ends = (plot) => {
  const p = corners(plot);
  return [0, 1].flatMap((k) => [Math.min(...p.map((q) => q[k] * UNIT)), Math.max(...p.map((q) => q[k] * UNIT))]).map((n) => Math.round(n * 10) / 10);
};

test("on free ground the roof lies along the street, with the shop behind and concrete up to the kerb", () => {
  const { stations: [o], gone, shops } = plan([5, 30]);
  assert.deepEqual(ends(o.roof), [-4, 14, 25, 35]);
  assert.equal(gone.size, 0);
  assert.equal(shops.length, 1);
  assert.deepEqual(ends(o.shop), [0, 10, 36, 41.5], "on the side away from the street");
  assert.deepEqual(shops[0].p, corners(o.shop));
  const [x0, x1, z0, z1] = ends(o.apron);
  assert.ok(x0 === -9 && x1 === 19 && Math.abs(z0 - 11) < 0.1 && z1 > 41.5, `${[x0, x1, z0, z1]}`);
  // The second direction of the roof is that to the street.
  assert.ok(o.roof.c < -0.99 || o.roof.c > 0.99);
  assert.ok(-o.roof.s === 0 || Math.abs(o.roof.s) < 1e-9);
  assert.ok((Math.abs(o.sign[1] * UNIT - 13.4) < 0.1) && Math.abs(o.sign[0] * UNIT - 5) > 9, "the board is beside the roof, close to the pavement");
  assert.equal(o.gates.length, 2);
  for (const { ends: [a, b], out } of o.gates) {
    assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) * UNIT - 6) < 0.01 && out[1] < -0.99);
    assert.ok(Math.abs(a[1] * UNIT - 14.5) < 0.01 && a[0] * UNIT > x0 && a[0] * UNIT < x1);
  }
});

test("a building there tells how large the roof is and which way it lies", () => {
  // A wide one is both: the roof over the half before the street, the shop in the other half.
  const both = house(0, 20, 20, 40),
    a = plan([10, 28], [both]);
  assert.ok(a.gone.has(both) && a.shops.length === 1);
  const [u0, u1, v0, v1] = ends(a.stations[0].roof);
  assert.ok(u0 === 0 && u1 === 20 && v0 === 20 && v1 > 30 && v1 < 34, `${[u0, u1, v0, v1]}`);
  const shop = ends(a.stations[0].shop);
  assert.ok(shop[3] === 40 && shop[2] >= v1 - 1.1 && shop[0] >= 0 && shop[1] <= 20, `${shop}`);
  // A narrow one is the roof itself, and turned with it.
  const turned = shape([[0, 30], [20, 40], [16, 48], [-4, 38]], { h: 5, type: 3 }),
    b = plan([8, 39], [turned]);
  assert.ok(b.gone.has(turned));
  assert.ok(Math.abs(Math.abs(b.stations[0].roof.c) - Math.cos(Math.atan2(10, 20))) < 0.01);
  assert.ok(Math.abs(b.stations[0].roof.a * 2 * UNIT - Math.hypot(20, 10)) < 0.1);
  // A small one stays as the shop, and the roof stands before it.
  const kiosk = house(0, 9, 36, 43),
    c = plan([4, 34], [kiosk]);
  assert.equal(c.gone.size + c.shops.length, 0);
  assert.ok(ends(c.stations[0].roof)[3] < 36 && ends(c.stations[0].roof)[2] > 10.8, `${ends(c.stations[0].roof)}`);
  // One across a yard has nothing to do with it.
  const far = house(-20, 20, 60, 80);
  assert.equal(plan([5, 30], [far]).gone.size, 0);
});

test("without room it is smaller or not there, as in the ground floor of a tower or far from any street", () => {
  const walls = [house(-60, -3, 12, 60), house(13, 70, 12, 60)],
    [tight] = plan([5, 30], walls).stations;
  assert.ok(tight.roof.a * 2 * UNIT < 16.1);
  for (const { p } of walls) assert.ok(!crosses(tight.roof, p));
  assert.equal(plan([5, 30], [house(-30, 2, 12, 60), house(8, 40, 12, 60)]).stations.length, 0);
  for (const more of [{ h: 40 }, { type: 1 }, { known: {} }]) assert.equal(plan([5, 30], [house(-5, 15, 20, 40, more)]).stations.length, 0, JSON.stringify(more));
  assert.equal(plan([5, 90]).stations.length, 0);
  assert.equal(plan([5, 30], [], [street], (x, z) => z * UNIT > 26).stations.length, 0, "in water");
  assert.equal(plan([[5, 30], [9, 31]]).stations.length, 1, "the other one is the same");
  // Another street on the side leaves no concrete, board or way in upon it.
  const side = shape([[28, -200], [28, 200]], { kind: "tertiary", w: 10 }),
    [corner] = plan([5, 30], [], [street, side]).stations;
  assert.ok(ends(corner.roof)[1] < 22.3 && corner.sign[0] * UNIT < 22);
});

test("a place is taken but for the pavement along the street, and so is an outline", () => {
  const { stations } = plan([5, 30]),
    cover = stationCover(stations, UNIT),
    at = (x, z, r = 0) => cover(x / UNIT, z / UNIT, r / UNIT);
  for (const [x, z, r, there] of [[5, 30, 0, true], [-7, 20, 0, true], [5, 12, 0, false], [5, 13, 2, true], [40, 30, 0, false], [22, 20, 0, false], [22, 20, 4, true]])
    assert.equal(at(x, z, r), there, `${x}, ${z}, ${r}`);
  assert.equal(meetsStation(stations, m([[16, 20], [60, 20], [60, 40], [16, 40]])), true);
  assert.equal(meetsStation(stations, m([[-90, -90], [90, -90], [90, 90], [-90, 90]])), true, "all around it");
  assert.equal(meetsStation(stations, m([[26, 20], [60, 20], [60, 40], [26, 40]])), false);
  // Nobody walks through a pump or the board.
  const posts = stationPosts(stations, () => 0, UNIT);
  assert.equal(posts.length, islandsOf(stations[0], UNIT).islands.length + 1);
  assert.ok(posts.every((o) => at(o.x * UNIT, o.z * UNIT) || Math.abs(o.z * UNIT - 13.4) < 0.1));
});

test("the roof is above the pumps and the cars, on slopes, too, and phones get less of it", () => {
  const { stations } = plan([5, 30]),
    ground = (x) => 1 + x * UNIT * 0.04 * VERTICAL;
  const batch = () => ({
    points: [], index: [],
    push(x, y, z) {
      return this.points.push([x, y, z]) - 1;
    },
    add(p, foot, top, high, wall, roof, kind) {
      assert.ok(top > foot && wall.isColor && roof.isColor && kind < 0);
      for (const [x, z] of p) this.points.push([x, foot, z], [x, top, z]);
      this.index.push(...Array(30).fill(0));
    },
  });
  const [full, small, none] = [batch(), batch(), batch()],
    kit = { ground, unit: UNIT, vertical: VERTICAL };
  const cars = addStations(full, stations, [-1, -1, 2, 2], kit);
  addStations(small, stations, [-1, -1, 2, 2], { ...kit, compact: true });
  assert.equal(addStations(none, stations, [2, 2, 1, 1], kit).length + none.points.length, 0, "the next part of the map draws it");
  const up = full.points.map(([x, y]) => (y - ground(x)) / VERTICAL);
  assert.ok(Math.max(...up) > 5.5 && Math.max(...up) < 7.5, `${Math.max(...up)}`);
  assert.ok(small.points.length < 0.5 * full.points.length, `${small.points.length} of ${full.points.length}`);
  assert.ok(full.index.length / 3 < 900, `${full.index.length / 3} triangles`);
  // Nothing hangs between the pumps and the roof but the columns.
  const { roof } = stations[0],
    lowest = Math.min(...full.points.filter(([x, y, z]) => inside([corners(roof)], [x, z]) && (y - ground(x)) / VERTICAL > 2.4).map(([x, y]) => (y - ground(x)) / VERTICAL));
  assert.ok(lowest > 3.9, `${lowest}`);
  const { islands } = islandsOf(stations[0], UNIT);
  for (const { x, z, y, ux, uz } of cars) {
    assert.ok(Math.abs(y - ground(x)) < 1e-9 && Math.abs(Math.hypot(ux, uz) - 1) < 1e-9);
    assert.ok(islands.every(([u, t]) => {
      const [a, b] = [roof.x + (u * roof.c - t * roof.s) / UNIT, roof.z + (u * roof.s + t * roof.c) / UNIT];
      return Math.abs((x - a) * -roof.s + (z - b) * roof.c) * UNIT > 1.4;
    }), "beside the islands, not on them");
  }
});

