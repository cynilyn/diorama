// Ordinary buildings meet the ground along their whole outline, see building-grade.js.
import test from "node:test";
import assert from "node:assert/strict";
import { EMBED, bareBelow, packWall, seatBuilding } from "#engine/building-grade.js";

const near = (a, b, what) => assert(Math.abs(a - b) < 1e-9, `${what}: ${a}, not ${b}`);

/** Land on a 1 unit grid with the given heights at some of its points, else 0. */
function landOf(points, spacing = 1) {
  const at = (i, j) => points[`${i},${j}`] ?? 0;
  const land = {
    x0: 0,
    z0: 0,
    spacing,
    reads: 0,
    ground(x, z) {
      land.reads++;
      const u = Math.floor(x / spacing),
        v = Math.floor(z / spacing),
        a = x / spacing - u,
        b = z / spacing - v;
      return a + b <= 1
        ? at(u, v) * (1 - a - b) + at(u + 1, v) * a + at(u, v + 1) * b
        : at(u + 1, v + 1) * (a + b - 1) + at(u + 1, v) * (1 - b) + at(u, v + 1) * (1 - a);
    },
  };
  return land;
}
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
function seat(p, height, land) {
  const corners = p.map(([x, z]) => land.ground(x, z));
  const low = Math.min(...corners),
    high = Math.max(...corners);
  land.reads = 0;
  return { low, high, ...seatBuilding(p, low, high, height, land) };
}

test("a house within one triangle keeps its walls and costs no look at the ground", () => {
  const land = landOf({ "0,0": 1, "1,0": 2 });
  const { low, high, foot, top, sunk } = seat(box(0.1, 0.4, 0.1, 0.4), 0.5, land);
  assert.equal(land.reads, 0);
  assert.equal(foot, low - EMBED);
  assert.equal(top, high + 0.5);
  assert.equal(sunk, 0);
});

test("walls on an even slope stay as they are, however many cells they cross", () => {
  const land = { x0: 0, z0: 0, spacing: 0.4, ground: (x, z) => 0.3 * x - 0.2 * z };
  const { low, high, foot, top, sunk } = seat(box(0.1, 5.3, 0.3, 3.9), 0.2, land);
  assert.equal(foot, low - EMBED);
  assert.equal(top, high + 0.2);
  assert.equal(sunk, 0);
});

test("a wall reaches down into a dip at a column, a row or a diagonal", () => {
  const cases = {
    column: [{ "1,0": -1, "1,1": -1 }, box(0.5, 1.5, 0.2, 0.8), -1],
    row: [{ "0,1": -1, "1,1": -1 }, box(0.2, 0.8, 0.5, 1.5), -1],
    // Both ends of the diagonal are low, and the corners of the triangle beside it.
    diagonal: [{ "1,0": -1, "0,1": -1 }, [[0.25, 0.25], [0.75, 0.75], [0.7, 0.8]], -1],
  };
  for (const [name, [points, p, dip]] of Object.entries(cases)) {
    const { low, foot, sunk } = seat(p, 1, landOf(points));
    assert(low > dip + EMBED, `${name}: the corners must miss the dip`);
    near(foot, dip - EMBED, name);
    near(sunk, low - dip, `${name}, sunk`);
  }
});

test("a dip that the usual foot covers changes nothing", () => {
  const { low, foot, sunk } = seat(box(0.5, 1.5, 0.2, 0.8), 1, landOf({ "1,0": -0.03, "1,1": -0.03 }));
  assert.equal(foot, low - EMBED);
  assert.equal(sunk, 0);
});

test("a roof only rises for ground that would come through it", () => {
  const p = box(0.4, 1.6, 0.4, 1.6),
    hill = landOf({ "1,1": 2 });
  const { high, foot, low, top } = seat(p, 0.3, hill);
  assert(high + 0.3 < 2);
  near(top, 2 + EMBED, "A low hall over a hilltop");
  assert.equal(foot, low - EMBED, "a hill leaves the foot alone");
  const tower = seat(p, 5, hill);
  assert.equal(tower.top, tower.high + 5);
});

test("a hilltop in the courtyard of an L stays outside", () => {
  const p = [[0.2, 0.2], [2.8, 0.2], [2.8, 0.8], [0.8, 0.8], [0.8, 2.8], [0.2, 2.8]];
  // At 2,2 the hill lies in the box around the outline, but outside of the walls.
  const { high, top } = seat(p, 0.1, landOf({ "2,2": 3 }));
  assert.equal(top, high + 0.1);
});

test("the lowest storey stands on the highest ground along the walls", () => {
  const even = { x0: 0, z0: 0, spacing: 1, ground: (x) => 0.3 * x };
  near(seat(box(0.1, 5.1, 0.2, 0.8), 1, even).crest, 1.53, "an even slope");
  // A crest between two corners counts as well, but not a hilltop inside the building.
  near(seat(box(0.5, 1.5, 0.2, 0.8), 1, landOf({ "1,0": 2, "1,1": 2 })).crest, 2, "a crest across the walls");
  const inside = seat(box(0.4, 1.6, 0.4, 1.6), 9, landOf({ "1,1": 2 }));
  assert(inside.crest < 2 && inside.crest >= inside.high);
});

test("a wall below the crest has room for storeys only where all of it stands clear", () => {
  const slope = { vertical: 0.01, ground: (x) => 0.01 * x }; // 1 m up for each unit
  const crest = 0.01 * 10;
  assert.equal(bareBelow([10, 0], [10, 5], crest, slope), 0, "the uphill wall");
  assert.equal(bareBelow([0, 0], [10, 0], crest, slope), 0, "a wall that climbs to the crest");
  assert.equal(bareBelow([0, 0], [4, 0], crest, slope), 5, "6 m clear without the last 30 cm");
  assert.equal(bareBelow([0, 5], [0, 0], crest, slope), 9, "the downhill wall");
  assert.equal(bareBelow([0, 0], [0, 5], 0.9, slope), 15, "as much as fits the bits");
  // A shop follows the middle of its wall, in half metres.
  const shop = { ...slope, shop: true };
  assert.equal(bareBelow([10, 0], [10, 5], crest, shop), 0);
  assert.equal(bareBelow([0, 0], [0, 5], crest, shop), 7.5);
  assert.equal(bareBelow([4, 0], [4.8, 0], crest, shop), 5.5);
});

test("what a wall knows of its slope fits 16 bits and comes back as the shader reads it", () => {
  const read = (code) => {
    const shop = Math.floor((code * 0.25 + 0.01) % 2);
    return {
      role: Math.floor((code + 0.25) % 4),
      shop: shop > 0,
      rise: Math.floor((code * 0.125 + 0.01) % 512) / 10,
      bare: Math.floor(code / 4096 + 0.0001) * (shop ? 0.5 : 1),
    };
  };
  for (const role of [0, 1, 2, 3])
    for (const shop of [false, true])
      for (const rise of [0, 1.8, 25.6, 51.1])
        for (const bare of shop ? [0, 0.5, 7.5] : [0, 1, 15]) {
          const code = packWall({ role, shop, rise, bare });
          assert(Number.isInteger(code) && code < 65536);
          assert.deepEqual(read(code), { role, shop, rise, bare });
        }
  assert.deepEqual(read(packWall({ rise: 80, bare: 40 })), { role: 0, shop: false, rise: 51.1, bare: 15 });
});

test("either direction of an outline gives the same", () => {
  const land = landOf({ "1,0": -1, "1,1": 2, "2,1": -0.5 });
  const p = box(0.4, 2.3, 0.4, 1.7);
  const a = seat(p, 0.2, land),
    b = seat([...p].reverse(), 0.2, land);
  near(a.foot, b.foot, "Foot");
  near(a.top, b.top, "Top");
});

test("no building of the map floats or lets the ground through its roof", async (t) => {
  globalThis.document = {
    createElement() {
      const canvas = { width: 0, height: 0 };
      const context = new Proxy(
        { canvas },
        { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
      );
      canvas.getContext = () => context;
      return canvas;
    },
  };
  const { loadRegion, regionGround: ground } = await import("#engine/region.js");
  const { default: data } = await import("#town/region.json");
  const VERTICAL = 1.65 / data.metadata.metersPerUnit;
  const land = { x0: data.bounds[0], z0: data.bounds[2], spacing: data.terrain.spacing, ground };
  const STEPS = 64;
  const buried = [];
  let feet = 0,
    roofs = 0;
  const buildings = loadRegion().buildings;
  for (const { p, h } of buildings) {
    const { low, high, foot, top, crest } = seat(p, h * VERTICAL, land);
    if (foot !== low - EMBED) feet++;
    if (top !== high + h * VERTICAL) roofs++;
    // Points along the walls, found without the grid.
    p.forEach(([ax, az], i) => {
      const [bx, bz] = p[(i + 1) % p.length];
      // The lowest windows that this wall can have, and the pavement of its shops.
      const step = { ground, land, vertical: VERTICAL },
        sill = crest - bareBelow([ax, az], [bx, bz], crest, step) * VERTICAL,
        shop = crest - bareBelow([ax, az], [bx, bz], crest, { ...step, shop: true }) * VERTICAL;
      const [from, to] = [ground(ax, az), ground(bx, bz)],
        doorstep = (shop - (from + to) / 2) / VERTICAL;
      const straight = Math.abs(ground((ax + bx) / 2, (az + bz) / 2) - (from + to) / 2) < 1e-6;
      if (straight && Math.abs(from - to) < VERTICAL && crest - shop < 7 * VERTICAL)
        assert(doorstep > -0.3 && doorstep < 0.6, `A shop ${doorstep} m above its street`);
      for (let k = 0; k < STEPS; k++) {
        const x = ax + ((bx - ax) * k) / STEPS,
          z = az + ((bz - az) * k) / STEPS,
          y = ground(x, z);
        if (foot > y || top < y) assert.fail(`Ground at ${y}, walls ${foot} to ${top}, at ${x}, ${z}`);
        if (sill < y + 0.29 * VERTICAL && sill < crest) buried.push((y - sill) / VERTICAL);
      }
    });
  }
  assert(buildings.length > 100);
  assert.deepEqual(buried, [], "The ground cuts windows");
  t.diagnostic(`${feet} deeper feet and ${roofs} higher roofs of ${buildings.length}`);
  assert(feet + roofs < buildings.length / 100, "Few buildings differ from their corners");
});
