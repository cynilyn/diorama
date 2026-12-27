import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { gap, inside, meets } from "#engine/block-paving.js";
import { onWorksGrass, paintWorks, planWorks, siteAngles, siteGrid, worksParks, worksTones } from "#engine/works-yard.js";

const unit = 150;
const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const turned = (ring, a, [x0, z0] = [0, 0]) =>
  ring.map(([x, z]) => [x0 + x * Math.cos(a) - z * Math.sin(a), z0 + x * Math.sin(a) + z * Math.cos(a)]);
const site = turned(box(0, 0, 6, 5), 0.52, [1, 1]);
const hall = turned(box(2, 2, 3, 2.8), 0.52, [1, 1]),
  road = { p: [[-3, 3.4], [9, 4.1]], w: 9, kind: "service" },
  stream = { p: [[1, -2], [2.4, 9]], w: 6 };
const map = {
  areas: [
    { kind: "industrial", rings: [site] },
    { kind: "grass", rings: [turned(box(4, 0.5, 5, 2), 0.52, [1, 1])] },
    { kind: "commercial", rings: [box(20, 0, 26, 6)] },
  ],
  buildings: [{ p: hall }], roads: [road], streams: [stream],
};

test("car parks keep to their site and clear of all that is mapped", () => {
  const sites = planWorks(map, { unit }),
    [{ parks }] = sites;
  assert.equal(sites.length, 1, "works alone");
  assert.ok(parks.length >= 4, `${parks.length} car parks`);
  for (const { outline, marks } of parks) {
    assert.ok(outline.every((q) => inside([site], q)));
    assert.ok(!meets(outline, hall, 14.9 / unit), "off the hall and its yard");
    assert.ok(!outline.some((q) => inside(map.areas[1].rings, q)), "off the lawn");
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % 4];
      for (const { p, w } of [road, stream])
        assert.ok(gap(a, b, p[0], p[1]) * unit >= w / 2 + 4.99, "off roads and streams");
    });
    for (const mark of marks) assert.ok(mark.every((q) => inside([outline], q)), "stalls on their asphalt");
  }
  for (const a of parks) for (const b of parks) assert.ok(a === b || !meets(a.outline, b.outline, 1 / unit), "apart");
});

test("a chimney has no car park around it, and none is reached through it", () => {
  const [{ parks }] = planWorks(map, { unit }),
    [x, z] = [0, 1].map((k) => (parks[0].outline[0][k] + parks[0].outline[2][k]) / 2),
    foot = box(x - 0.02, z - 0.02, x + 0.02, z + 0.02);
  const [now] = planWorks({ ...map, footings: [{ p: foot }] }, { unit });
  // Nor on a driving range, whose turf lies on the slabs of the yard.
  assert.deepEqual(planWorks({ ...map, ranges: [{ p: foot }] }, { unit })[0].parks, now.parks);
  const paint = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  assert.ok(paint.indexOf("  paintWorks(ctx") > 0 && paint.indexOf("  paintWorks(ctx") < paint.indexOf("  paintRanges(ctx"));
  assert.ok(now.parks.length > 0);
  for (const { outline } of now.parks) assert.ok(!meets(outline, foot, 14.9 / unit));
  for (const drive of now.drives) assert.ok(!meets(drive, foot, 0));
});

test("cars get to every car park, from a road or through another one", () => {
  const [{ parks, drives }] = planWorks(map, { unit });
  assert.equal(drives.length, parks.length);
  const touch = (a, b, metres) => meets(a, b, metres / unit);
  const atRoad = (shape) => shape.some((a, i) => gap(a, shape[(i + 1) % 4], ...road.p) * unit <= road.w / 2 + 0.5);
  // From the road over the ways to all that hangs together.
  const reached = new Set(drives.filter(atRoad));
  assert.ok(reached.size > 0);
  for (const shape of reached)
    for (const next of [...parks.map(({ outline }) => outline), ...drives])
      if (next !== shape && touch(shape, next, 0.2)) reached.add(next);
  for (const { outline } of parks) assert.ok(reached.has(outline), "cut off");
  for (const drive of drives) {
    assert.ok(!meets(drive, hall, 0.4 / unit), "off the hall");
    assert.ok(gap(drive[0], drive[2], ...stream.p) * unit > stream.w / 2, "off the stream");
    assert.ok(!drive.some((q) => inside(map.areas[1].rings, q)), "off the lawn");
  }
  assert.equal(planWorks({ ...map, roads: [] }, { unit })[0].parks.length, 0, "without a road");
  assert.equal(planWorks({ ...map, roads: [{ ...road, kind: "path" }] }, { unit })[0].parks.length, 0, "from a footpath");
});

test("nobody parks where no building is near", () => {
  const plan = (buildings) => planWorks({ ...map, buildings }, { unit })[0];
  assert.equal(plan([]).parks.length, 0);
  assert.equal(plan([]).drives.length, 0);
  const { parks } = plan([{ p: hall }]);
  for (const { outline } of parks) {
    const middle = [0, 1].map((k) => (outline[0][k] + outline[2][k]) / 2);
    assert.ok(hall.some((a, i) => gap(middle, middle, a, hall[(i + 1) % 4]) * unit <= 150));
  }
});

test("a small pitch within a field keeps car parks off, and so do those that the map tells of", () => {
  const { parks: all } = planWorks(map, { unit })[0];
  assert.ok(all.length >= 4);
  const pitches = all.map(({ outline }) => {
    const [x, z] = [0, 1].map((k) => (outline[0][k] + outline[2][k]) / 2);
    return { kind: "pitch", rings: [box(x - 0.02, z - 0.02, x + 0.02, z + 0.02)] };
  });
  assert.equal(planWorks({ ...map, areas: [...map.areas, ...pitches] }, { unit })[0].parks.length, 0);
  // Whole, and so small that ways could still lead around it.
  for (const known of [all[0].outline, pitches[0].rings[0]]) {
    const [{ parks, drives }] = planWorks({ ...map, parks: [{ ground: [known] }] }, { unit });
    assert.ok(parks.length > 0);
    for (const outline of [...parks.map((o) => o.outline), ...drives])
      assert.ok(!meets(outline, known, 0.4 / unit), "on a known car park");
  }
});

test("the ground is paved near buildings and green further out", () => {
  const distance = (q, wall) => Math.min(...wall.map((a, i) => gap(q, q, a, wall[(i + 1) % wall.length]))) * unit;
  // In the middle of cells, 16 m wide, a half of whose diagonal is 11.3 m.
  const check = (kind, paved) => {
    const [{ grid, open }] = planWorks({ ...map, areas: [{ kind, rings: [site] }] }, { unit });
    let [green, gray] = [0, 0];
    for (let i = -80; i < 80; i++)
      for (let j = -80; j < 80; j++) {
        const q = grid.from([(i + 0.5) * 16, (j + 0.5) * 16]);
        if (!inside([site], q)) continue;
        const d = inside([hall], q) ? 0 : distance(q, hall);
        if (open(i, j)) assert.ok(d >= paved && ++green, `grass ${d.toFixed(1)} m from the ${kind}`);
        else assert.ok(d < paved + 8.01 && ++gray, `concrete ${d.toFixed(1)} m from the ${kind}`);
      }
    return [green, gray];
  };
  const [[, yard], [, court]] = [check("industrial", 45), check("school", 9)];
  assert.ok(yard > 1.5 * court, "lorries need more room than students");
});

test("steep ground and land with a use of its own have none", () => {
  const all = planWorks(map, { unit })[0].parks.length,
    steep = planWorks(map, { unit, height: (x) => x * 25 })[0];
  assert.equal(steep.parks.length, 0);
  assert.equal(planWorks(map, { unit, height: (x) => x * 5 })[0].parks.length, all);
  assert.equal(planWorks(map, { unit, taken: () => true })[0].parks.length, 0);
});

test("the grid of a site turns points there and back, along its borders", () => {
  const { to, from } = siteGrid([site], unit);
  for (const q of site) from(to(q)).forEach((v, k) => assert.ok(Math.abs(v - q[k]) < 1e-9));
  const [a, b] = [to(site[0]), to(site[1])];
  assert.ok(Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) < 0.05 * 900);
});

test("pieces of one site keep one grid across the cuts of the map", () => {
  // A site cut at x = 5, whose smaller piece has other borders of its own.
  const large = [[5, 0], [5, 6], [-3, 10], [-4, 4]],
    small = [[5, 1], [6, 1.9], [6.4, 4], [5, 5]],
    apart = [[5, 8], [7, 8.7], [6.6, 10], [5, 9.4]]; // on the same line, but not on the same cut
  const [a, b, c] = siteAngles([[large], [small], [apart]]),
    [own, , far] = [large, small, apart].map((ring) => siteAngles([[ring]])[0]);
  assert.equal(a, own);
  assert.equal(b, own);
  assert.equal(c, far);
  assert.notEqual(siteAngles([[small]])[0], own, "alone it would turn away");
});

/** Records what is filled and stroked, and whether the site clips it. */
function recorder() {
  const drawn = [], saved = [];
  let clipped = false, points = 0;
  const ctx = {
    drawn, globalAlpha: 1, depth: () => saved.length,
    save: () => saved.push(clipped), restore: () => (clipped = saved.pop()),
    beginPath: () => (points = 0), moveTo: () => points++, lineTo: () => points++, closePath() {},
    clip: () => (ctx.clips++, (clipped = true)),
    clips: 0,
    fill: () => drawn.push(["fill", ctx.fillStyle, clipped, points]),
    fillRect: () => drawn.push(["fill", ctx.fillStyle, clipped, 4]),
    stroke: () => drawn.push(["stroke", ctx.strokeStyle, clipped, points]),
  };
  return ctx;
}

test("sites are painted within their borders, and not at all elsewhere", () => {
  const sites = planWorks(map, { unit });
  const draw = (rect, detailed) => {
    const ctx = recorder();
    paintWorks(ctx, sites, { rect, unit, detailed });
    assert.equal(ctx.depth(), 0);
    assert.equal(ctx.globalAlpha, 1);
    return ctx.drawn;
  };
  const near = draw([-4, 0, 12, 9.2], true),
    far = draw([-4, 0, 12, 9.2], false);
  // Only the ways to the car parks go on to the road that they come from.
  const ways = [worksTones.asphalt, worksTones.kerb];
  for (const list of [near, far]) {
    const out = list.filter(([, , clipped]) => !clipped);
    assert.ok(out.length <= 2 && out.every(([, tone]) => ways.includes(tone)), JSON.stringify(out));
  }
  assert.ok(near.some(([, tone]) => tone === worksTones.bay) && near.some(([, tone]) => tone === worksTones.asphalt));
  assert.ok(far.some(([, tone]) => tone === worksTones.asphalt));
  assert.ok(!far.some(([, tone]) => tone === worksTones.bay), "bays are finer than a pixel from afar");
  assert.equal(draw([30, 30, 12, 9.2], true).length, 0);
  assert.equal(worksParks(sites, [30, 30, 12, 9.2]).length, 0);
  assert.equal(worksParks(sites, [-4, 0, 12, 9.2]).length, sites[0].parks.length);
});

test("planting is shown bare concrete, but the same car parks, and the lawns of a campus", () => {
  const draw = (kind, options) => {
    const sites = planWorks({ ...map, areas: [{ kind, rings: [site] }] }, { unit }),
      ctx = recorder();
    paintWorks(ctx, sites, { rect: [-4, 0, 12, 9.2], unit, ...options });
    return ctx.drawn.filter(([way]) => way === "fill").map(([, tone]) => tone);
  };
  const of = (list, tone) => list.filter((t) => t === tone).length;
  for (const kind of ["industrial", "school"]) {
    const bare = draw(kind, { bare: "#888888" }),
      seen = draw(kind, { detailed: true });
    assert.equal(of(bare, "#888888"), 1);
    assert.equal(of(bare, worksTones.asphalt), of(seen, worksTones.asphalt));
    assert.equal(of(bare, worksTones.dark) + of(bare, worksTones.light), 0);
    // Nobody plants trees on the empty land of a works.
    assert.equal(of(seen, worksTones.meadow), kind === "industrial" ? 1 : 0);
    assert.equal(of(bare, worksTones.meadow), 0);
    for (const list of [bare, seen]) assert.equal(of(list, worksTones.lawn), kind === "school" ? 1 : 0);
  }
});

test("no tone looks like water to the ground shader", () => {
  const linear = (v) => (v / 255 > 0.04045 ? ((v / 255 + 0.055) / 1.055) ** 2.4 : v / 255 / 12.92);
  for (const tone of Object.values(worksTones)) {
    const [r, , b] = [1, 3, 5].map((i) => linear(parseInt(tone.slice(i, i + 2), 16)));
    assert.ok(b - r < 0.05, tone);
  }
});

test("what the map draws on top of a site stays free, what lies below it does not count", () => {
  const under = { kind: "residential", rings: [box(-5, -5, 15, 15)] },
    lawn = map.areas[1];
  const sitesOf = (areas) => planWorks({ ...map, areas }, { unit });
  const [plain] = sitesOf([map.areas[0]]),
    [topped] = sitesOf([under, map.areas[0], lawn]);
  assert.equal(plain.above.length, 0);
  assert.deepEqual(topped.above, [lawn.rings]);
  assert.ok(topped.parks.length > 0, "a town around the site keeps nothing out");
  const clips = (site) => {
    const ctx = recorder();
    paintWorks(ctx, [site], { rect: [-4, 0, 12, 9.2], unit, detailed: true });
    return ctx.clips;
  };
  assert.equal(clips(topped), clips(plain) + 1);
});

test("a school of any size has lawns, only a campus a car park, and a small hospital its plain ground", () => {
  const plan = (kind, a) => planWorks({ ...map, areas: [{ kind, rings: [box(0, 0, a, a)] }] }, { unit });
  const [[small], [campus]] = [plan("school", 1.4), plan("school", 6)];
  assert.equal(small.parks.length + small.drives.length, 0);
  assert.ok(campus.parks.length > 0);
  assert.ok(small.slab < campus.slab);
  assert.equal(plan("hospital", 1.4).length, 0);
  assert.equal(plan("hospital", 6).length, 1);
  // Paved at the walls, green further out, in the steps of its own grid.
  const open = (site, q) => site.open(...site.grid.to(q).map((n) => Math.floor(n / site.slab)));
  const wall = { p: box(0.6, 0.6, 0.8, 0.8) },
    [yard] = planWorks({ areas: [{ kind: "school", rings: [box(0, 0, 1.4, 1.4)] }], roads: [], buildings: [wall] }, { unit });
  assert.ok(!open(yard, [0.7, 0.7]) && !open(yard, [0.7, 0.84]) && open(yard, [0.7, 1.05]) && open(yard, [0.2, 0.2]));
});

test("each site knows its own grass, also beside another one", () => {
  const [left, right] = [box(0, 0, 3, 3), box(3, 0, 6, 3)],
    shed = box(0.2, 0.2, 0.5, 0.5),
    sites = planWorks({ areas: [left, right].map((ring) => ({ kind: "industrial", rings: [ring] })), roads: [], buildings: [{ p: shed, h: 6 }] }, { unit }),
    on = (x, z) => sites.map((site) => onWorksGrass(site, x, z));
  assert.deepEqual(on(0.6, 0.6), [false, false], "concrete beside the shed");
  // The painted grass of each reaches over the border between them.
  for (const x of [2.5, 2.95]) assert.deepEqual(on(x, 1.5), [true, false], `${x}`);
  for (const x of [3.05, 3.5]) assert.deepEqual(on(x, 1.5), [false, true], `${x}`);
});
