// Paints the night of small maps and of the example town on a canvas that records its calls.
import test from "node:test";
import assert from "node:assert/strict";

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
const { LAMP_STEP, alongRoad, deckLamps, glow, paintNightStreets } = await import("#engine/night-streets.js");
const { createStreetIndex } = await import("#engine/regional-streets.js");
const { placeLamps } = await import("#engine/street-lamps.js");
const { createFacades } = await import("#engine/region-facades.js");
const { regionGround: ground, loadRegion } = await import("#engine/region.js");

const METRES = 150;
const rgb = (style) => style.match(/^rgb\((\d+),(\d+),(\d+)\)$/).slice(1).map(Number);

/** What a night consists of, with x, z and r of the pools in metres. */
function night(map, options = {}) {
  const pools = [],
    strokes = [],
    sprites = [];
  function context(width, height) {
    const canvas = { width, height, stops: [] };
    sprites.push(canvas);
    return {
      canvas,
      createRadialGradient: () => ({
        addColorStop: (at, style) => canvas.stops.push([at, rgb(style)]),
      }),
      fillRect() {},
    };
  }
  const ctx = {
    beginPath() {},
    lineTo() {},
    closePath() {},
    stroke() {
      assert.equal(this.globalCompositeOperation, "lighten");
      assert.equal(this.globalAlpha, 1);
      strokes.push({ width: this.lineWidth * METRES, tone: rgb(this.strokeStyle) });
    },
    drawImage(image, x, z, w, h) {
      assert.equal(this.globalCompositeOperation, "lighten");
      assert.ok(this.globalAlpha > 0 && this.globalAlpha <= 1);
      pools.push({
        x: (x + w / 2) * METRES, z: (z + h / 2) * METRES, r: (w / 2) * METRES,
        tone: image.stops[0][1], strength: this.globalAlpha,
      });
    },
  };
  paintNightStreets(ctx, { roads: [], buildings: [], ...map }, { ...options, context });
  assert.equal(ctx.globalAlpha, 1);
  return { pools, strokes, sprites };
}
const units = (points) => points.map((q) => q.map((n) => n / METRES));
const road = (kind, w, points, bridge = false) => ({ kind, w, bridge, p: units(points) });
const straight = [[-280, 0], [280, 0]];
const shopAt = (x, z, half = 8) => {
  const p = units([[x - half, z - half], [x + half, z - half], [x + half, z + half], [x - half, z + half]]);
  return { p, shop: true, box: [p[0][0], p[1][0], p[0][1], p[2][1]] };
};

// placeLamps() keeps off the landmarks and sites of the example town even where a test has only
// a road: one of them covers the west end of `straight`. None is near this point, in units.
const CLEAR = [20, 20];

test("pools lie below the lamps of a main road that nothing obstructs", () => {
  const [cx, cz] = CLEAR.map((n) => n * METRES);
  const none = { stops: [], lights: [], nodes: { stops: [], crossings: [], signals: [] } };
  // Lamps and pools change sides with the direction of the road, so each one counts.
  for (const [ux, uz] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
    for (const compact of [false, true]) {
      // 552 m, not 560: a desktop step would fall on the very end of 560 m (16 + 17 * 32),
      // where rounding in map units decides whether there is one lamp more.
      const roads = [road("secondary", 12, [-276, 276].map((s) => [cx + ux * s, cz + uz * s]))];
      const index = createStreetIndex({ roads, buildings: [] }, () => 0);
      const chunk = { x: CLEAR[0] - 2, z: CLEAR[1] - 2, roads };
      const lamps = placeLamps(index, chunk, [4, 4], none, compact);
      const { pools } = night({ roads }, { compact });
      assert.equal(lamps.length, compact ? 9 : 17, "a lamp at every step of 552 m");
      assert.equal(pools.length, lamps.length);
      lamps.forEach(({ head }, i) => {
        const off = Math.hypot(pools[i].x - head[0] * METRES, pools[i].z - head[1] * METRES);
        assert.ok(off < 0.5, `the light is ${off} m from the lamp at ${head}`);
      });
    }
});

test("a road is a row of pools on a faint base, not a tube", () => {
  const { pools, strokes } = night({ roads: [road("primary", 14, straight)] });
  const base = Math.max(...strokes.flatMap((s) => s.tone));
  for (const o of pools) assert.ok(o.tone[0] * o.strength > base * 1.7);
  assert.ok(base > 40, "readable from afar");
  for (let i = 1; i < pools.length; i++) {
    const gap = Math.abs(pools[i].x - pools[i - 1].x);
    assert.ok(Math.abs(gap - LAMP_STEP.desktop) < 1e-6);
    assert.ok(gap > pools[i].r * 1.4, "neighbours melt into one band");
  }
});

test("pools fade to black and nothing exceeds the palette", () => {
  const roads = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return road("trunk", 14, [[0, 0], [Math.cos(a) * 200, Math.sin(a) * 200]]);
  });
  const { strokes, sprites } = night({ roads }, { stations: [[0, 0]] });
  const tones = [...glow.streets, glow.motorway, ...glow.shops, glow.station];
  assert.ok(Math.max(...tones.flat()) < 180, "far from white");
  for (const { stops } of sprites) {
    assert.deepEqual(stops.at(-1), [1, [0, 0, 0]]);
    assert.ok(tones.some((tone) => tone.every((n, i) => n === stops[0][1][i])));
    for (let i = 1; i < stops.length; i++) assert.ok(stops[i][1][0] < stops[i - 1][1][0]);
  }
  for (const { tone } of strokes) assert.ok(Math.max(...tone) < 90);
});

test("service lanes are lit beside shops only, and shops light their pavement", () => {
  const lane = road("service", 4, straight);
  assert.equal(night({ roads: [lane] }).pools.length, 0);
  const { pools, strokes } = night({ roads: [lane], buildings: [shopAt(0, 20)] });
  assert.ok(pools.length > 0);
  for (const o of pools) assert.ok(Math.abs(o.x) < 130, `a light at ${o.x}`);
  assert.equal(strokes.length, 2);
  assert.equal(night({ buildings: [{ ...shopAt(0, 0), shop: false }] }).strokes.length, 0);
});

test("shops spill warm light that fades outward and differs from shop to shop", () => {
  for (const [r, g, b] of glow.shops) {
    assert.ok(r > g && g > b, "warm");
    assert.ok(b > r * 0.45, "not orange");
  }
  const spills = Array.from({ length: 24 }, (_, i) => night({ buildings: [shopAt(i * 90, i * 50)] }).strokes);
  for (const [outer, inner] of spills) {
    assert.ok(outer.width > inner.width && outer.width <= 30, "no further than the street");
    assert.ok(outer.tone[0] < inner.tone[0] * 0.5);
  }
  assert.ok(new Set(spills.map(([, inner]) => inner.tone.join())).size > 6);
});

test("side streets have warmer lamps than wide roads", () => {
  const warmth = (kind, w) => {
    const tones = Array.from({ length: 40 }, (_, i) => {
      const x = i * 500;
      const { pools } = night({ roads: [road(kind, w, [[x, 0], [x + 200, 0]])] });
      assert.equal(new Set(pools.map((o) => o.tone.join())).size, 1, "one road, one kind of lamp");
      return pools[0].tone[0] / pools[0].tone[2];
    });
    return tones.reduce((a, b) => a + b) / tones.length;
  };
  assert.ok(warmth("minor", 6) > warmth("primary", 14) + 0.1);
});

test("the ground below a bridge gets no pools", () => {
  assert.equal(night({ roads: [road("primary", 14, straight, true)] }).pools.length, 0);
});

test("stations are cooler than streets", () => {
  const { pools } = night({}, { stations: [[0, 0]] });
  assert.equal(pools.length, 1);
  assert.ok(pools[0].tone[2] > pools[0].tone[0]);
  for (const [r, g, b] of glow.streets) assert.ok(r > g && g > b);
});

test("a rhythm survives bends and repeated points", () => {
  const seen = [];
  alongRoad(units([[0, 0], [40, 0], [40, 0], [40, 100]]), 32, (x, z) => seen.push(x * METRES + z * METRES));
  assert.deepEqual(seen.map(Math.round), [16, 48, 80, 112]);
  alongRoad(units([[0, 0], [8, 0]]), 32, () => assert.fail("too short for a lamp"));
});

test("the example stays affordable and always looks the same", (t) => {
  const map = loadRegion();
  createFacades({ ground, unit: METRES, vertical: 1.65 / METRES }).classify(map);
  const [desktop, compact] = [false, true].map((phone) => {
    const start = performance.now(),
      result = night(map, { compact: phone });
    t.diagnostic(
      `${phone ? "phone" : "desktop"}: ${result.pools.length} pools, ${result.strokes.length} strokes, ` +
        `${(performance.now() - start).toFixed(0)} ms without a canvas`,
    );
    return result;
  });
  assert.ok(desktop.pools.length < 45000 && compact.pools.length < desktop.pools.length);
  assert.ok(desktop.strokes.length < 40000);
  assert.ok(desktop.sprites.length <= 8);
  for (const { width, height } of desktop.sprites) assert.ok(width * height <= 1024);
  assert.deepEqual(night(map).pools, desktop.pools);
});

test("the car parks and lanes of works are lit, and no lane beyond them", () => {
  const ring = (x0, z0, x1, z1) => units([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  const works = [{
    rings: [ring(-300, -100, 0, 100)], box: [-2, 0, -100 / METRES, 100 / METRES],
    parks: [{ outline: ring(-120, 20, -66, 58) }],
  }];
  const lane = road("service", 5, [[-280, 0], [280, 0]]),
    dark = night({ roads: [lane] }).pools,
    { pools } = night({ roads: [lane] }, { works });
  assert.equal(dark.length, 0);
  const masts = pools.filter(({ tone }) => String(tone) === String(glow.works)),
    lamps = pools.filter((o) => !masts.includes(o));
  assert.equal(masts.length, 2);
  for (const { x, z } of masts) assert.ok(x > -120 && x < -66 && Math.abs(z - 39) < 0.01, `${x}, ${z}`);
  assert.ok(lamps.length >= 6 && lamps.every(({ x }) => x < 0));
});

test("the light of a bridge goes on from road to road", () => {
  const road = (...p) => ({ p: p.map(([x, z]) => [x / METRES, z / METRES]) }),
    step = LAMP_STEP.desktop,
    lit = (n) => Math.abs(n - step * Math.round(n / step)) < 1e-9;
  const roads = [
    road([0, 0], [25, 0], [70, 0], [100, 0]), // three lamps and one at the start
    road([100, 0], [109, 0], [112, 0]), // too short for a second lamp
    road([112, 0], [152, 0]),
    road([70, 0], [70, 60]), // leaves the first one between its ends
    road([200, 0], [200, 0], [230, 0]), // a point twice
  ];
  const spans = deckLamps(roads);
  assert.deepEqual(spans.map((s) => s.length), roads.map(({ p }) => p.length - 1));
  for (const [n, { p }] of roads.entries())
    for (const [i, [from, to]] of spans[n].entries()) {
      assert.ok(from >= 0 && from < step && to >= from, `${from} to ${to}`);
      if (i) assert.ok(lit(from - spans[n][i - 1][1]), `the light jumps within road ${n}`);
      for (const [at, k] of [[from, i], [to, i + 1]])
        if (roads.some((o) => [o.p[0], o.p.at(-1)].some((q) => String(q) === String(p[k]))))
          assert.ok(lit(at), `no lamp at ${p[k]} of road ${n}`);
    }
  const run = (n, from, to) => spans[n].slice(from, to).reduce((sum, [a, b]) => sum + b - a, 0) / step;
  // Lamps up to the fork at 70 m, from there on, and on the other roads.
  assert.deepEqual([run(0, 0, 2), run(0, 2), run(1), run(2), run(3), run(4)].map((n) => +n.toFixed(6)), [2, 1, 0, 1, 2, 1]);
});
