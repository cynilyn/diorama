import test from "node:test";
import assert from "node:assert/strict";
import { addHomeWalls, enclosing, homePlots, paintHomePlots, plotTones } from "#engine/home-plots.js";
import { openness, planBeds, YARD_DENSITY } from "#engine/yard-beds.js";
import { PAVED } from "#engine/yard-cover.js";

globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };

const UNIT = 150,
  VERTICAL = 1.65 / UNIT;
const boxed = (o) => {
  const [xs, zs] = [0, 1].map((k) => o.p.map((q) => q[k]));
  return { ...o, box: [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2] };
};
const metres = (list) => list.map(([x, z]) => [x / UNIT, z / UNIT]);
const house = (x, z, w = 10, d = 8, h = 7, more = {}) => boxed({
  p: metres([[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]), h, type: 0, ...more,
});
const road = (list, w = 4, kind = "service") => boxed({ p: metres(list), w, kind });
const all = [-9, 9, -9, 9];
const inside = (p, [x, z]) => {
  let odd = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) odd = !odd;
  return odd;
};
const off = ([x, z], [ax, az], [bx, bz]) => {
  const dx = bx - ax,
    dz = bz - az,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t) * UNIT;
};
const offLine = (q, p) => p.slice(1).reduce((least, b, i) => Math.min(least, off(q, p[i], b)), Infinity);
const offHouse = (q, p) => (inside(p, q) ? 0 : offLine(q, [...p, p[0]]));
const along = ([a, b], parts = 6) => Array.from({ length: parts + 1 }, (_, i) => [0, 1].map((k) => a[k] + ((b[k] - a[k]) * i) / parts));

/** Rows of houses on both sides of a lane, 20 of them, so that some of every kind are there. */
const row = () => Array.from({ length: 20 }, (_, i) => house((i - 10) * 15 + (i % 3) * 0.7, i % 2 ? 10 : -10.5));

/** Enough houses further south for a quarter around the middle. */
const village = [[-20, 38], [-20, 55], [38, 38], [38, 55], [50, 20]].map(([x, z]) => house(x, z));

test("a wall runs along the lane with a gate in it, and once between two neighbours", () => {
  const lane = road([[-200, 0], [200, 0]]),
    buildings = row(),
    plots = homePlots({ buildings, roads: [lane] }, UNIT).near(all);
  assert.equal(plots.length, 20);
  const walled = plots.filter((o) => o.pieces.length);
  // Those at both ends have too few neighbours.
  assert.ok(walled.length >= 10, `${walled.length} have walls`);
  for (const { gate, pieces, outline } of walled) {
    assert.ok(gate, "a gate to the lane");
    for (const q of gate) assert.ok(offLine(q, lane.p) > 2 && offLine(q, lane.p) < 3, `${offLine(q, lane.p)} m from the middle of the lane`);
    // Nothing in the way of whoever comes home.
    for (const piece of pieces) for (const q of along(piece)) assert.ok(offLine(q, gate) > -1 && !(offLine(along(gate, 2)[1], piece) < 0.9), "a wall across the gate");
    for (const { p } of buildings) for (const piece of pieces) for (const q of along(piece)) assert.ok(offHouse(q, p) > 0.3);
    assert.ok(outline.every((q) => offLine(q, lane.p) > 2));
  }
  // Two houses 5 m apart, away from any lane: one line of walls between them.
  const pair = homePlots({ buildings: [house(0, 0), house(15, 0), ...village] }, UNIT).near(all),
    between = pair.filter(({ pieces }) => pieces.some((piece) => along(piece).every(([x]) => Math.abs(x * UNIT - 7.5) < 0.6)));
  assert.equal(between.length, 1);
});

test("a house on its own has a yard without walls, and what stands in works or barracks is no house", () => {
  const lane = { roads: [road([[-200, 0], [200, 0]])] },
    plot = (more, others = []) => homePlots({ buildings: [house(0, 10), ...others], ...lane, ...more }, UNIT).near(all).find(({ b }) => Math.abs(b.p[0][1] * UNIT - 6) < 0.1);
  const alone = plot({}),
    among = plot({}, village);
  assert.ok(alone.outline && !alone.pieces.length && !alone.gate && alone.cars.length <= 1);
  assert.ok(among.pieces.length && among.gate);
  const land = boxed({ p: metres([[-15, -5], [15, -5], [15, 25], [-15, 25]]) });
  for (const [kind, own] of [["industrial", false], ["military", false], ["residential", true]])
    assert.equal(Boolean(plot({ areas: [{ kind, box: land.box, rings: [land.p] }] }, village)), own, kind);
});

test("only low houses have plots, and only the lowest of them walls", () => {
  // Among others, as one on its own has no walls anyway.
  const near = (b, more = {}) => homePlots({ buildings: [b, ...village], ...more }, UNIT).near(all).filter((o) => !village.includes(o.b));
  assert.ok(near(house(0, 0))[0].pieces.length);
  for (const b of [house(0, 0, 10, 8, 7, { type: 2 }), house(0, 0, 40, 30), house(0, 0, 10, 8, 30), house(0, 0, 3, 3), house(0, 0, 10, 8, 7, { known: { kind: "hanok" } })])
    assert.equal(near(b).length, 0);
  const [flats] = near(house(0, 0, 10, 8, 12), { roads: [road([[-50, -13], [50, -13]])] });
  assert.equal(flats.pieces.length, 0);
  // Water, parks and mapped car parks keep their ground.
  const lake = boxed({ p: metres([[-50, 5], [50, 5], [50, 60], [-50, 60]]) }),
    free = near(house(0, 0))[0],
    [shore] = near(house(0, 0), { areas: [{ kind: "water", box: lake.box, rings: [lake.p] }] }),
    [lot] = near(house(0, 0), { parks: [{ box: lake.box, ground: [lake.p] }] });
  const far = ({ outline }) => Math.max(...outline.map(([, z]) => z * UNIT));
  assert.ok(far(free) > 6 && far(shore) < 5 && far(lot) < 5, `${far(free)}, ${far(shore)}, ${far(lot)}`);
  const [bank] = near(house(0, 0), { streams: [boxed({ p: metres([[-50, 9], [50, 9]]), w: 4 })] });
  assert.ok(far(bank) < 6.1 && !bank.gate);
});

test("tenants park on their own ground", () => {
  const lane = road([[-200, 0], [200, 0]]),
    buildings = row().map((b) => ({ ...b, h: 12 })),
    plots = homePlots({ buildings, roads: [lane] }, UNIT).near(all),
    cars = plots.flatMap((o) => o.cars.map((car) => ({ ...car, own: o })));
  assert.ok(cars.length > 5, `${cars.length} cars`);
  for (const { x, z, ux, uz, own } of cars) {
    assert.ok(Math.abs(Math.hypot(ux, uz) - 1) < 1e-6);
    for (const s of [-2.2, 0, 2.2]) for (const t of [-0.9, 0.9]) {
      const q = [x + (ux * s - uz * t) / UNIT, z + (uz * s + ux * t) / UNIT];
      assert.ok(inside(own.outline, q), "beyond the plot");
      assert.ok(buildings.every(({ p }) => offHouse(q, p) > 0.3) && offLine(q, lane.p) > 2, "in a house or on the lane");
    }
  }
});

test("walls are closed slabs on sloping ground, and give way to what stands there", () => {
  const batch = () => ({
    position: [], normal: [], index: [], kinds: new Set(),
    push(x, y, z, nx, ny, nz, c, u, v, kind) {
      assert.ok(c.isColor);
      this.position.push([x, y, z]);
      this.normal.push([nx, ny, nz]);
      this.kinds.add(kind);
      return this.position.length - 1;
    },
  });
  const lane = road([[-200, 0], [200, 0]]),
    plots = homePlots({ buildings: row(), roads: [lane] }, UNIT),
    ground = (x, z) => 0.05 * x - 0.03 * z,
    look = (more = {}) => {
      const to = batch(),
        { trees } = addHomeWalls(to, plots, [-9, -9, 18, 18], { ground, unit: UNIT, vertical: VERTICAL, ...more });
      return { ...to, trees };
    };
  const { position, normal, index, trees, kinds } = look();
  assert.ok(index.length > 1000 && trees.length > 0);
  assert.deepEqual([...kinds], [-1]);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => position[index[i + k]]),
      [p, q] = [b, c].map((o) => o.map((v, k) => v - a[k])),
      n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      own = normal[index[i]];
    assert.ok(n.reduce((sum, v, k) => sum + v * own[k], 0) > 0, "a face that looks inwards");
  }
  const heights = position.map(([x, y, z]) => (y - ground(x, z)) / VERTICAL);
  assert.ok(Math.min(...heights) > -0.7 && Math.max(...heights) < 2.6, `${Math.min(...heights)} to ${Math.max(...heights)} m`);
  assert.equal(look({ free: () => false }).position.length, 0);
  // Each house belongs to one chunk.
  const halves = [[-9, -9, 9, 18], [0, -9, 9, 18]].map((rect) => {
    const to = batch();
    addHomeWalls(to, plots, rect, { ground, unit: UNIT, vertical: VERTICAL });
    return to.position.length;
  });
  assert.equal(halves[0] + halves[1], position.length);
});

test("the yards are of cement: no flagstones, no beds, half as much lawn as elsewhere between the houses", () => {
  for (const tone of plotTones.yard) {
    const [r, , b] = [1, 3, 5].map((i) => parseInt(tone.slice(i, i + 2), 16));
    assert.ok(Math.abs(r - b) < 4, `${tone} is warm or blue`);
  }
  const fills = [],
    ctx = new Proxy({}, {
      get: (own, key) => own[key] ?? ((...a) => key === "fill" && fills.push(own.fillStyle)),
      set: (own, key, value) => ((own[key] = value), true),
    }),
    plots = homePlots({ buildings: row() }, UNIT);
  paintHomePlots(ctx, plots, [-9, -9, 18, 18], { unit: UNIT, bare: "#888888" });
  assert.deepEqual([...new Set(fills)], ["#888888"]);
  assert.equal(plots.quarter(0, 0), 1);
  assert.equal(plots.quarter(8, 8), 0);
  const yard = () => {
    const wide = 4 * YARD_DENSITY;
    return { codes: new Uint8Array(wide * wide).fill(PAVED), wide, deep: wide, density: YARD_DENSITY, rect: [0, 0, 4, 4] };
  };
  const green = (quarter) => {
    const own = yard();
    planBeds(own, quarter);
    return own.codes.filter((code) => code !== PAVED).length / own.codes.length;
  };
  const [open, old] = [green(), green(() => 1)];
  assert.ok(open > 0.25 && old < open / 2 + 0.01, `${open} and ${old}`);
  assert.ok(openness(yard().codes, 240, 240).some(Boolean));
});

test("no wall stands on a lane, nor on the pavement of a street, where these bend or lie at a slant", () => {
  for (const [w, kind, room] of [[4, "service", 0], [6, "minor", 2]]) {
    const lane = road([[-200, -30], [-60, 5], [0, 0], [70, 14], [200, -20]], w, kind),
      buildings = Array.from({ length: 20 }, (_, i) => house((i - 10) * 15, i % 2 ? 24 : -16)).filter(({ p }) => along([p[0], p[2]], 8).concat(along([p[1], p[3]], 8)).every((q) => offLine(q, lane.p) > w / 2 + room + 0.3)),
      walls = homePlots({ buildings, roads: [lane] }, UNIT).near(all).flatMap(({ pieces }) => pieces);
    assert.ok(walls.length > 10, `${walls.length} walls`);
    for (const piece of walls) for (const q of along(piece)) assert.ok(offLine(q, lane.p) >= w / 2 + room - 0.01, `${offLine(q, lane.p)} m from the middle of a ${kind} of ${w} m`);
  }
});

test("the paving of a yard reaches the pavement of a street at a slant", () => {
  const street = road([[-200, -22], [200, 22]], 8, "minor"),
    buildings = Array.from({ length: 12 }, (_, i) => house((i - 6) * 16, (i - 6) * 16 * 0.11 + 14)),
    [plain, extended] = ["outline", "floor"].map((key) => {
      let bare = 0;
      for (const o of homePlots({ buildings, roads: [street] }, UNIT).near(all)) {
        // From the middle of the house to the street, all along its width.
        const [[x0], [x1]] = o.b.p.map((q) => q.map((n) => n * UNIT));
        for (let x = x0 + 0.5; x < x1; x += 0.5) for (let z = 40; z > -20; z -= 0.2) {
          const q = [x / UNIT, z / UNIT],
            far = offLine(q, street.p);
          if (z > 0.11 * x && far > 6.05 && far < 9 && q[1] < o.b.p[0][1] && !inside(o[key], q)) bare++;
        }
      }
      return bare;
    });
  assert.ok(plain > 50, `${plain} bare places before the outlines`);
  assert.equal(extended, 0);
});

test("a wall that encloses nothing is left out", () => {
  const line = (...n) => [[n[0], n[1]], [n[2], n[3]]].map((q) => q.map((v) => v / 150)),
    count = (pieces, gates = []) => enclosing(pieces, gates, 150).size;
  assert.equal(count([line(0, 0, 2, 0)]), 0, "a stub");
  assert.equal(count([line(0, 0, 11, 0), line(11, 0, 20, 0)]), 0, "a long one, but in the open");
  assert.equal(count([line(0, 0, 2, 0), line(2, 0, 2, 3)]), 0, "a small corner");
  assert.equal(count([line(0, 0, 6, 0), line(6, 0.4, 6, 5)]), 2, "a corner of a yard");
  // It ends beside a gate, and what stands elsewhere has no part in it.
  assert.equal(count([line(0, 0, 11, 0), line(30, 0, 41, 0)], [line(11, 0, 13.4, 0)]), 2, "the wall and its gate");
  // The wall of a neighbour may meet it halfway.
  assert.equal(count([line(0, 0, 11, 0), line(5, 0, 5, 4)]), 2);
});

test("no yard, wall or gate goes on beyond the edge of the map", () => {
  const row = [house(0, 0), house(15, 0), ...village],
    edge = Math.max(...row[0].p.map(([, z]) => z)) + 2 / UNIT, // two metres behind the house
    bounds = [-9, 9, -9, edge],
    list = homePlots({ buildings: row, bounds }, UNIT).near(all).filter(({ b }) => b === row[0] || b === row[1]);
  assert.equal(list.length, 2);
  for (const { outline, pieces, gate } of list)
    for (const [, z] of [...outline, ...pieces.flat(), ...(gate ?? [])]) assert.ok(z < edge, `${(z - edge) * UNIT} m beyond`);
  const far = homePlots({ buildings: row }, UNIT).near(all).find(({ b }) => b === row[0]);
  assert.ok(far.outline.some(([, z]) => z > edge), "without an edge it is deeper");
});

test("walls stand only where they close a yard", () => {
  const lane = road([[-200, 0], [200, 0]]),
    buildings = row(),
    plots = homePlots({ buildings, roads: [lane] }, UNIT),
    batch = () => ({ points: [], index: [], push(...q) { return this.points.push(q) - 1; }, add(p) { this.points.push(...p.map(([x, z]) => [x, 0, z])); } }),
    kit = { ground: () => 0, unit: UNIT, vertical: VERTICAL, compact: true },
    draw = (free) => {
      const out = batch();
      addHomeWalls(out, plots, [-9, -9, 18, 18], { ...kit, free });
      return out.points;
    };
  const closed = plots.near(all).filter((plot) => plot.pieces.length && plots.shut(plot, () => true)),
    [one] = closed;
  assert.ok(closed.length >= 5, `${closed.length} closed yards`);
  assert.ok(!plots.shut(one, ({ b, wall }) => !wall || b !== one.b) || one.pieces.length < 2, "without its walls it is open");
  // Where nothing may stand along the lane, the walls at the back close nothing either, and there is no gate.
  const whole = draw(() => true).length,
    bare = draw((x, z) => Math.abs(z * UNIT) > 9).length;
  assert.ok(whole > 200 && bare < whole * 0.35, `${bare} of ${whole} corners`);
});

test("a yard before a house is closed at its sides too, where the next house stands right beside that one", () => {
  // The neighbour is as high as a block of flats, so the wall is that of the low house, whose yard reaches 5 m further to the lane.
  let seen = 0;
  for (let i = 0; i < 12; i++) {
    const x = i * 0.7,
      low = house(x, 0),
      buildings = [low, house(x + 10.4, 1, 10, 6, 13), ...village],
      plots = homePlots({ buildings, roads: [road([[-200, -11.5], [200, -11.5]])] }, UNIT),
      plot = plots.near(all).find(({ b }) => b === low);
    if (!plot.pieces.length) continue; // a few have lost their walls to a car
    seen++;
    const [corner, wall] = [[x + 5.2, -9], [x + 5.2, -4.6]].map(([a, c]) => [a / UNIT, c / UNIT]);
    for (const q of along([corner, wall]))
      assert.ok(plot.pieces.some(([a, b]) => off(q, a, b) < 0.9) || offHouse(q, low.p) < 0.9, `open at ${q.map((n) => (n * UNIT).toFixed(1))}`);
    assert.ok(plots.shut(plot, () => true));
    assert.ok(!plots.shut(plot, ({ line: [a, b] }) => Math.abs(a[0] - b[0]) * UNIT > 1), "without the walls at the sides it is open");
  }
  assert.ok(seen >= 6, `${seen} with walls`);
});
