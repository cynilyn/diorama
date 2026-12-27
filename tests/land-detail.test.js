import test from "node:test";
import assert from "node:assert/strict";
import {
  BERM, FIELD, GRAIN, UNIT, bushTones, density, fieldAngle, fieldFrame, fieldPlots, fieldTones, grainPixels, grainTones,
  landDetail, landTextures, meadowPlan, town, weedShrubs, weedTones, weedsOf, wetPlots,
} from "#engine/land-detail.js";

globalThis.DOMMatrix = class {
  constructor(k = 1) {
    this.k = k;
  }
  scale(k) {
    return new DOMMatrix(this.k * k);
  }
};

/** Records every fill with its pattern, rotation, opacity and clips. */
function recorder() {
  const fills = [],
    saved = [];
  let path = [],
    state = { angle: 0, globalAlpha: 1, fillStyle: "", clips: [] };
  const ctx = {
    fills,
    depth: () => saved.length,
    save: () => saved.push({ ...state }),
    restore: () => (state = saved.pop()),
    rotate: (a) => (state.angle += a),
    translate() {},
    fillRect: (...r) => fills.push({ ...state, path: [["rect", ...r]] }),
    beginPath: () => (path = []),
    closePath() {},
    moveTo: (x, z) => path.push([x, z]),
    lineTo: (x, z) => path.push([x, z]),
    rect: (...r) => path.push(["rect", ...r]),
    fill: (rule) => fills.push({ ...state, path, rule }),
    clip: (rule) => (state.clips = [...state.clips, { path, rule }]),
    createPattern: (image, repeat) => ({
      image,
      repeat,
      setTransform(m) {
        this.k = m.k;
      },
    }),
  };
  for (const key of ["globalAlpha", "fillStyle"])
    Object.defineProperty(ctx, key, { get: () => state[key], set: (v) => (state[key] = v) });
  return ctx;
}
const textures = {
  near: "near", far: "far", wood: "wood", woodFar: "woodFar", meadow: "meadow", meadowFar: "meadowFar", grain: "grain",
};
const box = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const area = (kind, ring) => {
  const xs = ring.map(([x]) => x),
    zs = ring.map(([, z]) => z);
  return { kind, rings: [ring], box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
};
const turned = (ring, a) =>
  ring.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]);

/** The pattern fills of one area, after its plain base. */
function draw(a, areas = [a], detailed = true) {
  const ctx = recorder();
  landDetail(ctx, textures, areas, detailed).area(a, () => {
    ctx.beginPath();
    a.rings[0].forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.fillStyle = "base";
    ctx.fill("evenodd");
  });
  assert.equal(ctx.depth(), 0);
  assert.equal(ctx.globalAlpha, 1);
  assert.equal(ctx.fills[0].fillStyle, "base");
  return ctx.fills;
}
const images = (fills) => fills.slice(1).map((f) => f.fillStyle.image);

test("plots fill their tile, apart by a berm", () => {
  const plots = fieldPlots();
  for (const { x, z, w, d } of plots) {
    assert.ok(w > 20 && w < 40 && d > 100 && d < 125, `${w} x ${d}`);
    assert.ok(x >= 0 && z >= 0 && x + w <= FIELD && z + d <= FIELD);
  }
  plots.forEach((a, i) => {
    for (const b of plots.slice(i + 1)) {
      const gap = Math.max(a.x - b.x - b.w, b.x - a.x - a.w, a.z - b.z - b.d, b.z - a.z - a.d);
      assert.ok(gap > BERM - 1e-6, String(gap));
    }
  });
  // The last berm of a tile continues in the next one.
  for (const row of [plots.slice(0, 8), plots.slice(8)])
    assert.ok(Math.abs(row[0].x + FIELD - (row[7].x + row[7].w) - BERM) < 1e-6);
});

test("only mapped farmland gets plots", () => {
  assert.deepEqual(images(draw(area("farmland", box(0, 2, 0, 2)))), ["near"]);
  for (const kind of [...town, "grass", "park", "golf", "cemetery", "military", "sand", "wood"])
    for (const detailed of [true, false]) {
      const a = area(kind, box(0, 2, 0, 2));
      assert.ok(!images(draw(a, [a], detailed)).some((n) => n === "near" || n === "far"), kind);
    }
});

test("a field leaves out the town that it overlaps", () => {
  const field = area("farmland", box(0, 4, 0, 4)),
    estate = area("residential", box(2, 6, 1, 3)),
    away = area("school", box(8, 9, 0, 1)),
    park = area("park", box(1, 2, 1, 2));
  const fills = draw(field, [estate, field, away, park]);
  for (const { clips } of fills) {
    assert.equal(clips.length, 1);
    assert.equal(clips[0].rule, "evenodd");
    assert.deepEqual(clips[0].path, [["rect", 0, 0, 4, 4], ...estate.rings[0]]);
  }
});

test("a field within a campus is still a field", () => {
  const field = area("farmland", box(1, 3, 1, 2)),
    fills = (a) => draw(field, [a, field]);
  assert.equal(fills(area("school", box(0, 9, 0, 9)))[0].clips.length, 0);
  // Its border may stray over that of the campus, but no more than that.
  const slanted = [[0, 0], [9, 0], [9, 9], [1.2, 9], [0.9, 1.1]];
  assert.equal(fills(area("school", slanted))[0].clips.length, 0);
  assert.equal(fills(area("school", box(2, 9, 0, 9)))[0].clips.length, 1);
});

test("close-ups and the overview share their anchor and direction", () => {
  const a = area("farmland", turned(box(0, 3, 0, 1), 0.5));
  const near = draw(a)[1],
    far = draw(a, [a], false)[1];
  assert.equal(near.angle, far.angle);
  assert.equal(near.fillStyle.k * density.near, 1);
  assert.equal(far.fillStyle.k * density.far, 1);
  const lawn = area("grass", box(0, 2, 0, 2));
  const [, patch, tuft, weeds] = draw(lawn),
    [, wide, weedsFar, ...rest] = draw(lawn, [lawn], false);
  assert.deepEqual([weeds.angle, weeds.globalAlpha], [weedsFar.angle, weedsFar.globalAlpha]);
  assert.deepEqual(
    [patch.angle, patch.globalAlpha, patch.fillStyle.k],
    [wide.angle, wide.globalAlpha, wide.fillStyle.k],
  );
  assert.ok(tuft);
  assert.equal(rest.length, 0); // too fine for the overview
});

test("greenhouses stand within the plots, with the track before their ends", () => {
  const rings = [box(-2, 2, -2, 2)];
  for (const turn of [0, 0.4, 1.9, -2.5]) {
    const [u, v] = [Math.cos(turn), Math.sin(turn)],
      yard = { x: 0.3, z: -0.2, u, v, s: [-0.15, 0.15], t: [-0.1, 0.06] },
      { angle, shift } = fieldFrame(rings, [yard, { ...yard, x: 5 }]),
      /** Metres on the tile of a place that lies so far along and across the yard. */
      onTile = (a, c) => {
        const [x, z] = [yard.x + a * u - c * v, yard.z + a * v + c * u];
        return [(x * Math.cos(angle) + z * Math.sin(angle)) * UNIT - shift[0], (z * Math.cos(angle) - x * Math.sin(angle)) * UNIT - shift[1]];
      },
      all = yard.s.flatMap((a) => yard.t.map((c) => onTile(a, c))),
      [x, z] = [0, 1].map((k) => Math.min(...all.map((q) => q[k]))),
      first = fieldPlots()[0];
    assert.ok(Math.abs(x - first.x) < 1e-6 && Math.abs(z - first.z) < 1e-6, `${turn}: ${x}, ${z}`);
    assert.ok(Math.abs(Math.max(...all.map((q) => q[1])) - z - 0.3 * UNIT) < 1e-6, "the tunnels run down the plot");
  }
  assert.deepEqual(fieldFrame(rings), { angle: fieldAngle(rings), shift: [0, 0] });
});

test("a place is under water where a plot with young rice is painted, however the field lies", () => {
  const plots = fieldPlots(),
    at = (angle, shift, s, t) => [((s + shift[0]) * Math.cos(angle) - (t + shift[1]) * Math.sin(angle)) / UNIT, ((s + shift[0]) * Math.sin(angle) + (t + shift[1]) * Math.cos(angle)) / UNIT];
  for (const turn of [0, 0.35]) {
    const ring = [[0, 0], [600, 0], [600, 400], [0, 400]].map((q) => at(turn, [0, 0], ...q)),
      yard = { x: ring[0][0] + 0.3, z: ring[0][1] + 0.6, u: -Math.sin(turn), v: Math.cos(turn), s: [0.1, 0.4], t: [-0.2, 0.2] };
    for (const yards of [[], [yard]]) {
      const { angle, shift } = fieldFrame([ring], yards),
        wet = wetPlots([ring], yards);
      for (const { x, z, w, d, crop } of plots) for (const tile of [-FIELD, 0, FIELD])
        assert.equal(wet(at(angle, shift, tile + x + w / 2, z + d / 2)), crop === "young", `${crop} at ${x}, ${z}`);
    }
  }
});

test("plots follow the edges of a field, not the cuts of a map", () => {
  const step = Math.PI / 12;
  for (const n of [-2, -1, 0, 1, 2])
    assert.ok(Math.abs(fieldAngle([turned(box(0, 3, 0, 1), n * step + 0.03)]) - n * step) < 1e-9);
  assert.equal(Math.abs(fieldAngle([box(0, 3, 0, 1)])), 0);
  // A long level cut across a slanting field.
  const slope = Math.tan(step);
  const cut = [[0, 0], [9, 0], [9 - slope, 1], [-slope, 1]];
  assert.ok(Math.abs(Math.abs(fieldAngle([cut])) - step) < 1e-9);
});

test("grain is subtle, varied and repeats without a seam", () => {
  const p = grainPixels();
  assert.deepEqual(p, grainPixels());
  const value = (x, y) => {
    const i = (y * GRAIN + x) * 4;
    return p[i] === grainTones.light[0] ? p[i + 3] : -p[i + 3];
  };
  let light = 0,
    inside = 0,
    seam = 0;
  for (let y = 0; y < GRAIN; y++) {
    for (let x = 0; x < GRAIN; x++) {
      assert.ok(Math.abs(value(x, y)) <= 62);
      if (value(x, y) > 0) light++;
      if (x) inside = Math.max(inside, Math.abs(value(x, y) - value(x - 1, y)));
    }
    seam = Math.max(seam, Math.abs(value(0, y) - value(GRAIN - 1, y)));
  }
  assert.ok(seam <= inside * 1.2, `${seam} > ${inside}`);
  const share = light / GRAIN ** 2;
  assert.ok(share > 0.3 && share < 0.7, String(share));
});

test("no tone is taken for water by the shader", () => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const { rice, young, ...rest } = fieldTones; // the young rice does show water, and glitters a little
  const bushes = [...Object.values(bushTones), ...Object.values(weedTones)].flat();
  for (const [r, , b] of [...[...rice, ...Object.values(rest)].map(rgb), ...Object.values(grainTones)])
    assert.ok(b < r);
  // Those may be a little bluer, as the shader looks at linear light.
  const linear = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4;
  for (const [r, , b] of bushes.map(rgb)) assert.ok(linear(b) - linear(r) < 0.05);
  const wet = rgb(young).map(linear);
  assert.ok(wet[2] - wet[0] > 0.1 && wet[2] - wet[0] < 0.18, "a still water, which has no waves");
});

test("the patterns are few and small", () => {
  let pixels = 0;
  const canvases = landTextures((width, height) => {
    assert.ok(Number.isInteger(width) && Number.isInteger(height));
    pixels += width * height;
    const own = {
      canvas: { width, height },
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    };
    return new Proxy(own, { get: (o, key) => o[key] ?? (() => {}) });
  }, () => 0.5);
  assert.equal(Object.keys(canvases).length, 7);
  assert.ok(pixels * 4 < 30_000_000, String(pixels * 4)); // most of it the fields, which have to be as sharp as the ground
  // Whole pixels, or the overview would drift away from the close-ups.
  const wide = (name) => canvases[name].width / density[name];
  assert.ok(Math.abs(wide("near") - FIELD / UNIT) < 1e-6);
  for (const [name, other] of [["near", "far"], ["wood", "woodFar"], ["meadow", "meadowFar"]])
    assert.ok(Math.abs(wide(name) - wide(other)) < 1e-6, name);
});

test("weeds grow on land that nobody tends, and not on lawns that are mown", () => {
  const ctx = recorder();
  landDetail(ctx, textures, [], true).open([0, 0, 2, 2]);
  assert.ok(ctx.fills.some((f) => f.fillStyle.image === "meadow" && f.globalAlpha === weedsOf.open));
  for (const kind of [...town, "park", "golf", "sand", "farmland", "wood"])
    assert.ok(!images(draw(area(kind, box(0, 2, 0, 2)))).includes("meadow"), kind);
  assert.ok(images(draw(area("military", box(0, 2, 0, 2)))).includes("meadow"));
});

test("the shader takes no weeds for stone or brick, however thick they lie", () => {
  const linear = (hex) => [1, 3, 5].map((i) => ((parseInt(hex.slice(i, i + 2), 16) / 255 + 0.055) / 1.055) ** 2.4);
  for (const tone of [weedTones.soil, weedTones.shade, weedTones.shrub, weedTones.top, ...weedTones.tall, ...weedTones.light]) {
    const [r, g, b] = linear(tone);
    assert.ok(g - Math.max(r, b) >= 0, tone); // `green` in region.js, 0 from which nothing is paved
  }
});

test("the shrubs of open country stand on those that are painted", () => {
  const side = 210 / UNIT,
    rect = [-13, 4, 12, 9.2],
    all = weedShrubs(rect, () => true);
  assert.ok(all.length > 800 && all.length < 3000, String(all.length));
  // The pattern as landDetail() lays it, turned about the origin of the map.
  const ctx = recorder();
  landDetail(ctx, textures, [], true).open([0, 0, 2, 2]);
  const { angle, fillStyle } = ctx.fills.find((f) => f.fillStyle.image === "meadow"),
    c = Math.cos(angle), s = Math.sin(angle),
    apart = (a, b) => Math.abs(a - b - side * Math.round((a - b) / side));
  assert.equal(fillStyle.k * density.meadow, 1);
  const painted = meadowPlan().shrubs;
  for (const [x, z, r] of all) {
    assert.ok(x >= rect[0] && x < rect[0] + rect[2] && z >= rect[1] && z < rect[1] + rect[3]);
    const [u, v] = [c * x + s * z, c * z - s * x];
    assert.ok(painted.some(([a, b, own]) =>
      apart(u, a / UNIT) < 1e-6 && apart(v, b / UNIT) < 1e-6 && Math.abs(own / UNIT - r) < 1e-9));
  }
  // Every shrub once, whichever chunk asks, and none where the land is in use.
  const halves = [[-13, 4, 6, 9.2], [-7, 4, 6, 9.2]].map((part) => weedShrubs(part, () => true));
  assert.equal(halves[0].length + halves[1].length, all.length);
  assert.equal(new Set(all.map(([x, z]) => x.toFixed(6) + z.toFixed(6))).size, all.length);
  assert.ok(weedShrubs(rect, (x) => x < -7).every(([x]) => x < -7));
  // In an order that favors no side, as a phone takes only the first.
  const west = all.slice(0, 200).filter(([x]) => x < -7).length;
  assert.ok(west > 60 && west < 140, String(west));
});

test("the floor of woods is the same close up and from afar, and repeats without a seam", () => {
  const dabs = {};
  landTextures((size) => {
    const drawn = [];
    let scale = 1;
    const own = {
      canvas: { size },
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      setTransform: (k) => (scale = k),
      arc: (x, z, r) => drawn.push([x, z, r, own.fillStyle]),
    };
    dabs[size] = { drawn, metres: () => size / scale };
    return new Proxy(own, { get: (o, key) => o[key] ?? (() => {}) });
  }, () => 0.5);
  const [far, near] = [density.woodFar, density.wood].map((k) => Object.entries(dabs).filter(([, { drawn }]) => drawn.length)
    .find(([size, { metres }]) => Math.abs(size - (metres() / UNIT) * k) < 1)[1]);
  assert.ok(near.drawn.length > 3000);
  assert.deepEqual(near.drawn, far.drawn);
  // What crosses a border comes in again on the other side.
  const wide = near.metres();
  for (const [x, z, r, tone] of near.drawn)
    if (x + r > wide && z > 0 && z < wide) assert.ok(near.drawn.some(([u, v, s, t]) => Math.abs(u + wide - x) < 1e-9 && v === z && s === r && t === tone));
});
