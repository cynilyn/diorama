import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  bankPlants,
  bankLayers, depthLayers, paintWater, rim, surveyWater, waterDetail, waterTones,
} from "#engine/riverbanks.js";

const unit = 150;
const bounds = [-10, 10, -10, 10];
const boxOf = (p) => {
  const xs = p.map(([x]) => x),
    zs = p.map(([, z]) => z);
  return [Math.min(...xs) - 0.2, Math.max(...xs) + 0.2, Math.min(...zs) - 0.2, Math.max(...zs) + 0.2];
};
const area = (kind, ...rings) => ({ kind, rings, box: boxOf(rings[0]) });
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const stream = (w, p) => ({ w, p, box: boxOf(p) });
const mapOf = (areas, streams = []) => ({ areas, streams });

/** Records what is painted: the path, the style and whether it is clipped. */
function recorder() {
  const calls = [],
    saved = [];
  let path = [],
    state = { globalAlpha: 1, clipped: false };
  const add = (...step) => {
    assert.ok(step.slice(1).every(Number.isFinite), step.join());
    path.push(step);
  };
  const paint = (type) => calls.push({ type, path, ...state });
  const ctx = {
    calls,
    depth: () => saved.length,
    save: () => saved.push({ ...state }),
    restore: () => (state = saved.pop()),
    beginPath: () => (path = []),
    closePath: () => path.push(["close"]),
    moveTo: (x, z) => add("move", x, z),
    lineTo: (x, z) => add("line", x, z),
    rect: (x, z, w, d) => add("rect", x, z, w, d),
    arc: (...a) => add("arc", ...a),
    ellipse: (...a) => add("ellipse", ...a),
    stroke: () => paint("stroke"),
    fill: () => paint("fill"),
    clip() {
      paint("clip");
      state.clipped = true;
    },
  };
  for (const key of ["globalAlpha", "strokeStyle", "fillStyle", "lineWidth"])
    Object.defineProperty(ctx, key, { get: () => state[key], set: (v) => (state[key] = v) });
  return ctx;
}
function draw(map, options = {}) {
  const ctx = recorder();
  paintWater(ctx, map, {
    areas: map.areas.filter((a) => a.kind === "water"),
    streams: map.streams,
    rect: [-10, -10, 20, 20], scale: 127, unit, bounds, detailed: true, ...options,
  });
  assert.equal(ctx.depth(), 0);
  return ctx.calls;
}
const pointsOf = ({ path }) => path.filter(([k]) => k === "move" || k === "line").map(([, x, z]) => [x, z]);
const key = ([x, z]) => x.toFixed(6) + "," + z.toFixed(6);
const waterFill = (calls) => calls.findIndex((c) => c.type === "fill" && c.fillStyle === waterTones.deep);

const linear = (hex) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

test("water keeps its mapped outline, islands included", () => {
  const rings = [box(-2, 2, -1, 1), box(-0.3, 0.3, -0.2, 0.2)];
  const calls = draw(mapOf([area("water", ...rings)]));
  const fill = calls[waterFill(calls)];
  assert.deepEqual(new Set(pointsOf(fill).map(key)), new Set(rings.flat().map(key)));
  // The clip repeats the filled outline, and all shading comes after it.
  const clip = calls.find((c) => c.type === "clip");
  assert.equal(clip.path, fill.path);
  const after = calls.slice(waterFill(calls) + 2);
  const tones = new Set(depthLayers.map(([, , , tone]) => tone));
  assert.equal(after.filter((c) => tones.has(c.strokeStyle) && c.type === "stroke").length, depthLayers.length);
  const [sand, ...shades] = after.toReversed();
  assert.ok(shades.every((c) => c.clipped));
  assert.ok(sand.strokeStyle === rim[1] && !sand.clipped, "the sand of the shore comes last");
});

test("no sand bars the mouth of a stream", () => {
  const lake = area("water", box(-3, 3, -1, 1));
  const sandOf = (...streams) => {
    const calls = draw(mapOf([lake], streams)),
      { path } = calls.findLast((c) => c.strokeStyle === rim[1]);
    let at,
      all = 0;
    const gaps = (x, z) => {
      let from;
      return Math.min(...path.map(([kind, ...q]) => {
        if (kind === "move") return (from = q), Infinity;
        if (kind === "close") return Infinity;
        const [a, b] = from,
          [u, v] = [q[0] - a, q[1] - b],
          t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
        from = q;
        return Math.hypot(x - a - t * u, z - b - t * v) * unit;
      }));
    };
    for (const [kind, ...q] of path) {
      if (kind === "line") all += Math.hypot(q[0] - at[0], q[1] - at[1]) * unit;
      if (kind !== "close") at = q;
    }
    return { gaps, all };
  };
  const { gaps, all } = sandOf(stream(15, [[1, -4], [1, 0]]), stream(6, [[-3.5, 1.5], [-2.5, 0.5]]));
  assert.ok(gaps(1, -1) > 7 && gaps(1, -1) < 7.6, `${gaps(1, -1)} m of 7.5`);
  assert.ok(gaps(1 + 8 / unit, -1) < 0.1 && gaps(1 - 8 / unit, -1) < 0.1, "sand beside the mouth");
  assert.ok(gaps(-3, 1) > 3 && gaps(3, 0) < 0.1);
  // A slanting stream takes more than its width, here around the corner that it meets.
  const out = 2 * (6 + 2) * unit - all;
  assert.ok(out > 15 + 8 && out < 15 + 9, `${out} m left out`);
  assert.ok(sandOf(stream(3, [[1, -4], [1, 0]])).gaps(1, -1) < 0.1, "a ditch ends at the sand");
});

test("banks and plants lie below the water", () => {
  const calls = draw(mapOf([area("water", box(-3, 3, -1, 1))]));
  const first = waterFill(calls);
  const plants = calls.flatMap((c, i) => (c.path.some(([k]) => k === "arc") ? [i] : []));
  const banks = calls.flatMap((c, i) => (bankLayers.some(([, , tone]) => tone === c.strokeStyle) && c.type === "stroke" ? [i] : []));
  assert.ok(plants.length && banks.length === bankLayers.length);
  assert.ok([...plants, ...banks].every((i) => i < first));
});

test("a beach has damp sand at the water and nothing green on it", () => {
  const sea = area("water", box(-3, 3, 0, 1)),
    beach = area("sand", box(-3, 0, -0.5, 0)),
    calls = draw(mapOf([sea, beach])),
    greens = calls.filter((c) => c.type === "stroke" && bankLayers.some(([, , tone]) => tone === c.strokeStyle));
  const plain = draw(mapOf([sea]));
  assert.equal(greens.length, bankLayers.length);
  assert.ok(greens.every(({ clipped }) => clipped), "the green margin ends where the sand begins");
  // The first clip keeps the damp tones to the sand, the second one the green to all but the sand.
  const [inner, outer] = calls.filter((c) => c.type === "clip");
  assert.ok(!inner.path.some(([k]) => k === "rect") && outer.path.some(([k]) => k === "rect"));
  assert.ok(!plain.slice(0, waterFill(plain)).some(({ type }) => type === "clip"), "other shores are painted as before");
  // Where two areas of sand overlap, both stay sand.
  const both = draw(mapOf([sea, beach, area("sand", box(-1, 1, -0.5, 0))])),
    twice = both.slice(0, waterFill(both)).filter((c) => c.type === "clip");
  assert.equal(twice.length, 3, "all sand at once, then the rest without each of them");
  assert.ok(twice.slice(1).every(({ path }) => path.filter(([k]) => k === "close").length === 1));
  const clumps = bankPlants(mapOf([sea, beach]), { unit, bounds, rect: [-4, -2, 8, 4] });
  assert.ok(clumps.length > 5 && clumps.every(([x, z]) => !(x < 0 && x > -3 && z < 0 && z > -0.5)), "reeds on the beach");
});

test("the water is on the same side whatever the direction of a ring", () => {
  const ring = box(-2, 2, -1, 1),
    island = box(-0.3, 0.3, -0.2, 0.2);
  for (const outer of [ring, [...ring].reverse()])
    for (const inner of [island, [...island].reverse()]) {
      const water = area("water", outer, inner);
      const { shores } = surveyWater(mapOf([water]), unit, bounds).areas.get(water);
      const wet = (x, z) =>
        Math.abs(x) < 2 && Math.abs(z) < 1 && !(Math.abs(x) < 0.3 && Math.abs(z) < 0.2);
      for (const { points, closed } of shores) {
        assert.ok(closed);
        for (const [x, z, nx, nz] of points) {
          assert.ok(Math.abs(Math.hypot(nx, nz) - 1) < 1e-9);
          assert.ok(wet(x + nx * 0.01, z + nz * 0.01) && !wet(x - nx * 0.01, z - nz * 0.01));
        }
      }
    }
});

test("cuts between map tiles and at the model's edge are no shores", () => {
  // The second tile is wider than the first, so part of its cut is a real bank.
  const west = area("water", box(-10, 0, -1, 1)),
    east = area("water", box(0.005, 4, -1, 2));
  const { areas } = surveyWater(mapOf([west, east]), unit, bounds);
  const on = (water, x, test) =>
    areas.get(water).shores.flatMap((s) => s.points).filter((p) => Math.abs(p[0] - x) < 1e-9 && test(p[1]));
  assert.equal(on(west, 0, (z) => Math.abs(z) < 0.99).length, 0);
  assert.equal(on(west, -10, (z) => Math.abs(z) < 0.99).length, 0);
  assert.equal(on(east, 0.005, (z) => Math.abs(z) < 0.99).length, 0);
  assert.ok(on(east, 0.005, (z) => z > 1.05).length > 10);
  assert.ok(areas.get(west).shores.every((s) => !s.closed));
});

// Points of a shore inside x0..x1, z0..z1.
const shorePoints = (shores, x0, x1, z0, z1) =>
  shores.flatMap((s) => s.points).filter(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1);

test("tilted, overlapping and slanting cuts are no shores either", () => {
  // Pairs of areas that meet inside |z| < 1, within 0.6 of x = 0.
  const pairs = {
    // Simplifying dropped a corner of the cut, on one side or on both.
    tilted: [[[-3, -1], [0, -1], [-0.014, 1], [-3, 1]], box(0, 3, -1, 1)],
    apart: [[[-3, -1], [0, -1], [-0.009, 1], [-3, 1]], [[0.009, -1], [3, -1], [3, 1], [0, 1]]],
    // A tile that kept its buffer.
    buffer: [box(-3, 0.1, -1, 1), box(-0.1, 3, -1, 1)],
    // Two mapped features that share a slanting line.
    slanting: [[[-3, -1], [-0.5, -1], [0.5, 1], [-3, 1]], [[-0.5, -1], [3, -1], [3, 1], [0.5, 1]]],
  };
  for (const [name, rings] of Object.entries(pairs))
    for (const [a, b] of [rings, [...rings].reverse()]) {
      const waters = [area("water", a), area("water", [...b].reverse())];
      const { areas } = surveyWater(mapOf(waters), unit, bounds);
      const shores = [...areas.values()].flatMap((w) => w.shores);
      assert.equal(shorePoints(shores, -0.6, 0.6, -0.99, 0.99).length, 0, name);
      // Both banks go on up to the cut.
      for (const z of [-1, 1])
        assert.ok(shorePoints(shores, -0.6, 0.6, z - 0.001, z + 0.001).length > 10, name);
    }
});

test("a narrow dam between two waters keeps both of its shores", () => {
  const [west, east] = [area("water", box(-3, 0, -1, 1)), area("water", box(0.03, 3, -1, 1))];
  const { areas } = surveyWater(mapOf([west, east]), unit, bounds);
  for (const water of [west, east]) {
    const { shores } = areas.get(water);
    assert.ok(shores.length === 1 && shores[0].closed);
    assert.ok(shorePoints(shores, -0.01, 0.04, -0.99, 0.99).length > 20);
  }
});

test("banks are uneven and the same in every chunk", () => {
  const map = mapOf([area("water", box(-3, 3, -1, 1))]);
  const [a, b] = [draw(map), draw(map, { rect: [-3, -2, 3, 3] })];
  const bank = (calls) => calls.find((c) => c.strokeStyle === bankLayers[2][2]);
  assert.deepEqual(bank(a).path, bank(b).path);
  const z = pointsOf(bank(a)).filter(([x, y]) => Math.abs(x) < 2.8 && y < 0).map(([, y]) => y * unit);
  assert.ok(Math.max(...z) - Math.min(...z) > 3, "strips should come and go");
  // No strip pulls away from its shore.
  for (const [half, push] of [...bankLayers, ...depthLayers]) assert.ok(half >= Math.abs(push));
});

test("banks fade into the land without hard contours", () => {
  bankLayers.forEach(([half, push, , alpha], i) => {
    const next = bankLayers[i + 1];
    if (half > 5) assert.ok(alpha <= 0.3, `the edge ${half} m from the shore is too strong`);
    if (next) assert.ok(half > next[0] && push * next[1] < 0, "neighbouring edges run parallel");
  });
  // Near the water they still cover the land.
  assert.ok(1 - bankLayers.reduce((rest, [, , , alpha]) => rest * (1 - alpha), 1) > 0.8);
});

test("reeds grow in clumps and stay off sports grounds", () => {
  const water = area("water", box(-3, 3, -1, 1));
  const court = area("pitch", box(-3, 3, 1, 2));
  const plants = (map) => surveyWater(map, unit, bounds).areas.get(water).plants;
  const free = plants(mapOf([water])),
    kept = plants(mapOf([water, court]));
  assert.ok(free.some(([, z]) => z > 1.001));
  assert.ok(!kept.some(([x, z]) => Math.abs(x) < 3 && z > 1 && z < 2));
  // Some stretches of the shore stay open.
  const used = new Set(free.filter(([, z]) => z > 1).map(([x]) => Math.floor(x * 5)));
  assert.ok(used.size > 3 && used.size < 28, String(used.size));
});

test("the plants of the banks are listed by place, each once", () => {
  const water = area("water", box(-3, 3, -1, 1)),
    map = mapOf([water]),
    all = surveyWater(map, unit, bounds).areas.get(water).plants;
  const halves = [[-10, -10, 10, 20], [0, -10, 10, 20]].map((rect) => bankPlants(map, { unit, bounds, rect }));
  assert.ok(halves.every((list) => list.length > 10));
  assert.equal(halves[0].length + halves[1].length, all.length);
  assert.ok(halves[0].every(([x]) => x < 0) && halves[1].every(([x]) => x >= 0));
});

const slopePieces = ({ slopes }) => slopes.flatMap((s) => s.tones.flat());

test("embankments stand on the land, lit from one side, and leave ponds alone", () => {
  const lake = area("water", box(-3, 3, -1, 1)),
    pond = area("water", box(5, 5.3, 5, 5.3));
  const { areas } = surveyWater(mapOf([lake, pond]), unit, bounds);
  const [{ tones: [shade, sun], crest }] = areas.get(lake).slopes;
  assert.ok(crest.length > 100);
  for (const [x, z] of [...crest, ...slopePieces(areas.get(lake))])
    assert.ok(Math.abs(x) > 3 || Math.abs(z) > 1);
  // The light comes from the south-west, so the north bank shines and the south one does not.
  const north = ([x, z]) => z < -1 && Math.abs(x) < 3,
    south = ([x, z]) => z > 1 && Math.abs(x) < 3;
  assert.ok(sun.some(north) && !sun.some(south));
  assert.ok(shade.some(south) && !shade.some(north));
  assert.deepEqual(areas.get(pond).slopes, []);
});

/** Metres from a place to the nearest edge of `rings`. */
const metresTo = (rings, [x, z]) =>
  unit * Math.min(...rings.flatMap((ring) => ring.map(([a, b], i) => {
    const [c, d] = ring.at(i - 1),
      t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
    return Math.hypot(x - a - t * (c - a), z - b - t * (d - b));
  })));

test("the embankments of two shores end where they meet, at any corner and between waters", () => {
  const river = box(-0.2, 0, -1, 0),
    lands = {
      // The shores belong to two waters, which a tile parts at z = 0.
      parted: { rings: [river, box(-0.2, 3, 0, 1)], of: (x, z) => Math.abs(x) > Math.abs(z), at: (d) => [d, -d] },
      // A wedge of land that points into the lake.
      wedge: {
        rings: [[[-3, -1], [3, -1], [3, 1], [0.6, 1], [0, -0.4], [-0.6, 1], [-3, 1]]],
        of: (x, z) => x * z > 0, at: (d) => [0, -0.4 + d / Math.sin(Math.atan2(0.6, 1.4))],
      },
    };
  for (const [name, { rings, of, at }] of Object.entries(lands)) {
    const waters = rings.map((ring) => area("water", ring));
    const { areas } = surveyWater(mapOf(waters), unit, bounds);
    const slopes = [...areas.values()].flatMap((a) => a.slopes);
    for (const [pieces, metres] of [
      [slopes.flatMap((s) => s.crest), 16],
      [slopes.flatMap((s) => s.tones.flat()), 13.5],
    ]) {
      const ends = pieces.flatMap(([a, b, c, d]) => [[a, b], [c, d]]);
      // 1.5 m of its own waver, and 1 m for a slight bend.
      for (const end of ends) assert.ok(metresTo(rings, end) > metres - 2.6, name + " " + end);
      // Both lines reach the place where they meet, by their direction.
      const [x, z] = at(metres / unit);
      for (const own of [true, false]) {
        const line = pieces.filter(([a, b, c, d]) => of(c - a, d - b) === own && Math.hypot(c - a, d - b) * unit > 0.1);
        const gap = Math.min(...line.flatMap(([a, b, c, d]) => [[a, b], [c, d]])
          .map(([a, b]) => Math.hypot(a - x, b - z) * unit));
        assert.ok(gap < 3, [name, metres, gap].join());
      }
    }
  }
});

test("a narrow river has no room for the edges of two shelves", () => {
  const littoralOf = (width) => {
    const water = area("water", box(-3, 3, 0, width / unit));
    return surveyWater(mapOf([water]), unit, bounds).areas.get(water).littoral;
  };
  assert.deepEqual(littoralOf(14), []);
  assert.ok(littoralOf(60).length > 200);
});

test("the water closes the gap that a tile leaves, with its shallows on top", () => {
  const waters = [area("water", box(-3, 0, -0.1, 0.1)), area("water", box(0.015, 3, -0.1, 0.1))];
  const calls = draw(mapOf(waters));
  for (const { path } of calls.filter((c) => c.type === "clip" || c === calls[waterFill(calls)])) {
    // The way round (0.0075, 0): it counts how often the outlines go around it.
    const rings = [];
    for (const [step, x, z] of path) step === "move" ? rings.push([[x, z]]) : step === "line" && rings.at(-1).push([x, z]);
    const turns = rings.flatMap((ring) => ring.map(([a, b], i) => {
      const [c, d] = ring.at(i - 1);
      return b > 0 === d > 0 || a + ((c - a) * b) / (b - d) < 0.0075 ? 0 : b > 0 ? 1 : -1;
    })).reduce((sum, n) => sum + n, 0);
    assert.notEqual(turns, 0);
  }
});

test("roads interrupt embankments, reeds and grass, but not the water", () => {
  const lake = area("water", box(-3, 3, -1, 1));
  const p = [[0, -3], [0, 3]];
  const roads = [{ kind: "primary", w: 20, p, box: boxOf(p) }];
  const at = (map) => surveyWater(map, unit, bounds).areas.get(lake);
  const free = at(mapOf([lake])),
    cut = at({ ...mapOf([lake]), roads });
  const within = (list, metres) => list.filter(([x]) => Math.abs(x) * unit < metres).length;
  assert.ok(within(slopePieces(free), 10) > 0);
  assert.equal(within(slopePieces(cut), 10), 0);
  assert.equal(within([...cut.plants, ...cut.meadow], 14), 0);
  assert.ok(cut.slopes[0].crest.length > free.slopes[0].crest.length * 0.9);
  assert.deepEqual(cut.shores, free.shores);
});

test("reeds keep clear of every road, whichever part of the road index holds it", () => {
  const lake = area("water", box(-3, 3, -1, 1));
  const road = (kind, w, ...p) => ({ kind, w, p, box: boxOf(p) });
  const roads = [
    road("primary", 14, [-9, -2.2], [-1, -0.8], [9, 0.9]),
    road("motorway", 16, [-2, -9], [-2, 9]),
    road("minor", 6, [2.01, -4], [1.99, 4]),
    road("path", 2, [-3.5, 1.02], [0, 1.03], [3.5, 1.02]),
    road("minor", 6, [-8, 8], [8, 8]),
  ];
  const plants = (map) => surveyWater(map, unit, bounds).areas.get(lake).plants;
  const onRoad = ([x, z]) => roads.some(({ kind, w, p }) => p.slice(1).some(([c, d], i) => {
    const [a, b] = p[i],
      dx = c - a,
      dz = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
    const reach = (kind === "path" ? 2.4 : w) / 2 + 4;
    return Math.hypot(x - a - t * dx, z - b - t * dz) * unit < reach;
  }));
  const free = plants(mapOf([lake])),
    kept = plants({ ...mapOf([lake]), roads });
  assert.ok(kept.length > 20 && free.length > kept.length + 20);
  assert.deepEqual(kept, free.filter((plant) => !onRoad(plant)));
});

test("details wait for the first close view of their water and are worked out once", () => {
  // Counts the reads of the roads and of a sports ground, which only details look at.
  let roadReads = 0,
    courtReads = 0;
  const build = () => {
    const court = { kind: "pitch", rings: [box(8, 9, 8, 9)] };
    Object.defineProperty(court, "box", { get: () => (courtReads++, [8, 9, 8, 9]) });
    const roads = [[[-3, -4], [-3, 4]], [[3, -4], [3, 4]], [[-9, 9], [9, 9]]].map((p) => {
      const road = { kind: "minor", w: 6 };
      return Object.defineProperty(road, "p", { get: () => (roadReads++, p) });
    });
    const waters = [area("water", box(-5, -1, -1, 1)), area("water", box(1, 5, -1, 1))];
    const river = stream(15, [[-5, 4], [5, 4]]);
    return { ...mapOf([...waters, court], [river]), roads };
  };
  const map = build(),
    [west, east] = map.areas,
    overview = { detailed: false, scale: 44.5 };
  const views = [
    { areas: [west], streams: [] },
    { areas: [east], streams: [] },
    { areas: [], streams: map.streams },
  ];

  const before = draw(map, overview);
  assert.deepEqual([roadReads, courtReads], [0, 0], "the overview needs no details");

  const first = views.map((view) => {
    const reads = courtReads,
      calls = draw(map, view);
    assert.ok(courtReads > reads, "each water works out its own details");
    assert.equal(roadReads, map.roads.length, "the roads are read once for all waters");
    return calls;
  });

  const reads = courtReads;
  views.forEach((view, i) => assert.deepEqual(draw(map, view), first[i]));
  const known = surveyWater(map, unit, bounds);
  for (const water of [...known.areas.values(), ...known.streams.values()])
    for (const part of Object.keys(water)) assert.equal(water[part], water[part], part);
  assert.deepEqual([roadReads, courtReads], [map.roads.length, reads], "later views reuse them");

  // Neither the overview nor the details depend on what was seen before.
  assert.deepEqual(draw(map, overview), before);
  const other = build();
  assert.deepEqual(draw(other, { areas: [other.areas[1]], streams: [] }), first[1]);
  assert.deepEqual(draw(other, overview), before);
});

test("small streams and lines inside mapped water get no embankment", () => {
  const p = [[-2, 0], [2, 0]];
  const [river, brook, drain] = [stream(15, p), stream(6, p), stream(3, p)];
  const { streams } = surveyWater(mapOf([], [river, brook, drain]), unit, bounds);
  assert.ok(slopePieces(streams.get(river)).length > 0);
  assert.deepEqual(streams.get(brook).slopes, []);
  assert.ok(!streams.has(drain));
  const inside = surveyWater(mapOf([area("water", box(-3, 3, -0.05, 0.05))], [river]), unit, bounds);
  assert.deepEqual(slopePieces(inside.streams.get(river)), []);
});

test("neighbouring chunks paint the same details where they meet", () => {
  const map = mapOf([area("water", box(-3, 3, -1, 1))]);
  const seam = 0.4;
  const [west, east] = [[-4, -2, 4 + seam, 4], [seam, -2, 4, 4]].map((rect) => draw(map, { rect }));
  // Everything that starts within a metre of the seam, with its style.
  const close = (calls) =>
    calls.flatMap(({ path, type, strokeStyle, fillStyle, globalAlpha }) =>
      path.filter(([, x]) => Math.abs(x - seam) * unit < 1)
        .map((step) => [type, type === "fill" ? fillStyle : strokeStyle, globalAlpha, ...step].join())).sort();
  assert.ok(close(west).length > 10);
  assert.deepEqual(close(west), close(east));
  const count = (calls) => calls.reduce((n, c) => n + c.path.length, 0);
  assert.ok(count(west) < count(draw(map)), "details far from the chunk are left out");
});

test("streams keep their mapped line and width", () => {
  const p = [[-2, 0], [0, 0.3], [2, 0]];
  const map = mapOf([], [stream(15, p), stream(3, p)]);
  const exact = (calls) =>
    calls.filter((c) => c.type === "stroke" && c.globalAlpha === 1).map((c) => [pointsOf(c), c.lineWidth]);
  assert.deepEqual(exact(draw(map)), [[p, 15 / unit], [p, 3 / unit]]);
  // Drains are left out of the overview, whose lines have a least width.
  assert.deepEqual(exact(draw(map, { detailed: false, scale: 10 })), [[p, 2 / 10]]);
});

test("nothing is painted without water", () => {
  assert.deepEqual(draw(mapOf([area("park", box(0, 1, 0, 1))])), []);
});

test("the shader finds the water by its colour, but not the banks", () => {
  // The threshold of groundDetail in region.js, in linear light.
  const wet = (rgb) => rgb[2] - rgb[0];
  const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
  const shore = depthLayers.reduce(
    (under, [, , alpha, tone]) => mix(under, linear(tone), alpha), linear(waterTones.deep));
  assert.ok(wet(linear(waterTones.deep)) > 0.18 && wet(linear(waterTones.pool)) > 0.18);
  assert.ok(wet(shore) > 0.14, String(wet(shore)));
  for (const [, , tone] of bankLayers) assert.ok(wet(linear(tone)) < 0.1, tone);
});

test("the crests on the water stand in no lattice", () => {
  // Every lane is shifted and every crest has a place and a length of its own in its cell.
  assert.match(waterDetail, /p\.x\+=15\.\*fract\(lane\*\.618034\)/);
  assert.match(waterDetail, /q-=vec2\(5\.\*n-2\.5,3\.\*m-1\.5\)/);
  assert.match(waterDetail, /reaching=[^;]*n\*m/);
  // From the bank they are thin and faint and run out to a point, not bars of paint.
  assert.match(waterDetail, /body=along\*soft/);
  assert.match(waterDetail, /crest\*=mix\(\.35,1\.,smoothstep\(\.02,\.12,foot\)\)/);
});

test("ripples stay cheap, use the shared clock and fade with distance", () => {
  assert.ok(waterDetail.match(/\bsin\(/g).length <= 7);
  assert.doesNotMatch(waterDetail, /texture|for\s*\(|uniform|pow\(/);
  assert.match(waterDetail, /clock/);
  assert.match(waterDetail, /smoothstep\(1\.,3\.6,foot\)/);
  for (const [open, close] of ["()", "{}"])
    assert.equal(waterDetail.split(open).length, waterDetail.split(close).length);
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  assert.ok(source.includes("${waterDetail}"));
});

test("the crests of the water end within their lane", () => {
  const part = (name, ...given) =>
    new Function(...given, "smoothstep", "abs", "sin", "return " + waterDetail.match(new RegExp(`float ${name}=(.*);`))[1].replace(/(?<![\d.])\.(?=\d)/g, "0."));
  const smoothstep = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const given = [smoothstep, Math.abs, Math.sin];
  const room = (y) => part("room", "q")({ y }, ...given),
    shown = (y) => part("shown", "near", "wet", "room", "n", "m", "breeze", "clock")(1, 1, room(y), 0.8, 0.5, 1, 0, ...given);
  // A lane is 5 m wide. Its neighbour does not know what lies in it.
  for (const y of [2.4, 2.5, -2.4, -2.5]) assert.equal(shown(y), 0);
  for (const y of [0, 1.5, -1.5]) assert.ok(room(y) === 1 && shown(y) > 0.3);
  for (const mark of ["crest", "trough"]) assert.match(waterDetail, new RegExp(`diffuseColor\\.rgb.*${mark}\\*shown`));
});
