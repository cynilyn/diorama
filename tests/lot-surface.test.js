// The painted lots around the regional buildings: where they lie, their cost and place.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PARKS_INSIDE, PARKS_OUTSIDE } from "#engine/car-park-rules.js";
import { blockTones } from "#engine/block-paving.js";
import { shadeLayers } from "#engine/contact-shade.js";
import { lotLand } from "#engine/block-ground.js";
import { REACH, lotTones, paintLots, planLots } from "#engine/lot-surface.js";
import { PAVED, groundOf } from "#engine/yard-cover.js";

const UNIT = 150; // metres
const units = (p) => p.map((q) => q.map((n) => n / UNIT));
const rect = (x, z, w, d) => units([[x, z], [x + w, z], [x + w, z + d], [x, z + d]]);
const block = (x, z, w, d, h, type = 0) => ({ p: rect(x, z, w, d), h, type });
const town = (buildings, areas = [], roads = []) => ({ buildings, areas, roads });
const estate = (parking = PARKS_OUTSIDE) =>
  Array.from({ length: 60 }, (_, i) => ({ ...block((i % 10) * 90, Math.floor(i / 10) * 70, 50, 14, 60, 1), parking }));
/** A street that runs along each row of the estate, `z` metres from its first wall. */
const streets = (z = 45, kind = "minor") =>
  Array.from({ length: 6 }, (_, j) => ({ kind, w: 6, p: units([[-50, j * 70 + z], [950, j * 70 + z]]) }));
const reachOf = ({ layers }) => Math.max(...layers.map((l) => l.reach));

const cross = ([a, b], [c, d], [x, z]) => (c - a) * (z - b) - (d - b) * (x - a);
const within = (p, q) =>
  p.reduce((odd, a, i) => {
    const b = p[(i + 1) % p.length];
    return a[1] > q[1] !== b[1] > q[1] && cross(a, b, q) > 0 === b[1] > a[1] ? !odd : odd;
  }, false);
/** Whether two outlines share ground: a corner inside the other, or crossing edges. */
const shares = (p, q) =>
  p.some((a) => within(q, a)) ||
  q.some((a) => within(p, a)) ||
  p.some((a, i) => {
    const b = p[(i + 1) % p.length];
    return q.some((c, j) => {
      const d = q[(j + 1) % q.length];
      return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
    });
  });

function paint(map, view, detailed = true) {
  const calls = [];
  let points = 0,
    depth = 0;
  const ctx = {
    save: () => depth++,
    restore: () => depth--,
    beginPath: () => (points = 0),
    moveTo: () => points++,
    lineTo: () => points++,
    closePath() {},
    fill: () => calls.push({ tone: ctx.fillStyle, points }),
    stroke: () => calls.push({ tone: ctx.strokeStyle, points }),
  };
  paintLots(ctx, map, { rect: view, unit: UNIT, detailed });
  assert.equal(depth, 0, "The context is not restored");
  return calls;
}

test("the plan is deterministic and leaves the map alone", () => {
  const map = town(estate(), [], streets()),
    before = JSON.stringify(map);
  const lots = planLots(map, { unit: UNIT });
  assert.deepEqual(planLots(map, { unit: UNIT }), lots);
  assert.equal(JSON.stringify(map), before);
  assert(lots.some((l) => l.pad) && lots.some((l) => !l.pad));
});

test("use and height set the surface", () => {
  const [home, office, works, shop] = planLots(
    town([block(0, 0, 50, 14, 60, 1), block(200, 0, 30, 30, 40, 2), block(400, 0, 60, 40, 9, 3), block(600, 0, 20, 20, 12)]),
    { unit: UNIT },
  ).map((l) => l.layers[0].layer);
  assert.deepEqual([home, office, works, shop], ["court", "plaza", "yard", "paving"]);
});

test("green, fields, playgrounds and landmarks keep their ground", () => {
  const b = block(0, 0, 50, 14, 60, 1);
  for (const kind of ["wood", "park", "farmland", "playground", "pitch"]) {
    const plan = (...at) => planLots(town([b], [{ kind, rings: [rect(...at)] }]), { unit: UNIT });
    assert.equal(plan(-50, -50, 200, 200).length, 0, kind);
    const [lot] = plan(0, 20, 50, 50); // 6 m away
    assert(reachOf(lot) <= 6 && !lot.pad, kind);
  }
  const site = [-1, 1, -1, 1];
  assert.equal(planLots(town([b]), { unit: UNIT, sites: [site] }).length, 0);
});

test("fields never give way, not even where homes are told to be on them", () => {
  const field = { kind: "farmland", rings: [rect(-50, -50, 200, 200)] },
    homes = { kind: "residential", rings: [rect(-50, -50, 200, 200)] };
  const count = (areas) => planLots(town([block(0, 0, 20, 20, 6)], areas), { unit: UNIT }).length;
  assert.equal(count([homes]), 1);
  assert.equal(count([field]), 0);
  assert.equal(count([field, homes]), 0);
  // Nor does the paving of a lot reach over the edge of the one beside it.
  const beside = { kind: "farmland", rings: [rect(22, -50, 200, 200)] },
    [lot] = planLots(town([block(0, 0, 20, 20, 6)], [homes, beside]), { unit: UNIT });
  assert(reachOf(lot) <= 2, `${reachOf(lot)} m`);
});

test("steep ground only gets a narrow apron", () => {
  const lots = planLots(town(estate()), { unit: UNIT, ground: (x) => x * 0.3 });
  assert(lots.every((l) => reachOf(l) <= 3 && !l.pad));
});

test("car parks stay off the streets and within reach of their building", () => {
  const pads = planLots(town(estate(), [], streets()), { unit: UNIT }).filter((l) => l.pad);
  assert(pads.length > 5, `${pads.length}`);
  for (const { pad, box } of pads)
    for (const [x, z] of pad.outline) {
      assert(x > box[0] && x < box[1] && z > box[2] && z < box[3]);
      const off = Math.abs((((z * UNIT) % 70) + 70) % 70 - 45);
      assert(off >= 4 - 1e-6, `${off} m from the middle of a street`);
    }
});

test("no car park is painted where a market has its stalls", () => {
  const halls = (kind) => Array.from({ length: 40 }, (_, i) => ({ ...block((i % 10) * 90, Math.floor(i / 10) * 70, 50, 14, 8, 3), ...(kind && { known: { kind } }) })),
    pads = (kind) => planLots(town(halls(kind), [], streets()), { unit: UNIT }).filter((l) => l.pad).length;
  assert(pads() > 5, `${pads()}`);
  assert.equal(pads("market"), 0);
});

test("a car park needs a street that cars can come from", () => {
  const count = (roads) => planLots(town(estate(), [], roads), { unit: UNIT }).filter((l) => l.pad).length;
  assert(count(streets()) > 5);
  assert.equal(count([]), 0, "without any street");
  assert.equal(count(streets(45, "path")), 0, "from a footpath");
});

test("apartment blocks only have one if their cars are told to be outside", () => {
  const count = (parking) => planLots(town(estate(parking), [], streets()), { unit: UNIT }).filter((l) => l.pad).length;
  assert(count(PARKS_OUTSIDE) > 5);
  assert.equal(count(PARKS_INSIDE), 0);
  assert.equal(count(0), 0, "nothing is known");
});

test("car parks keep off every building and move to where there is room", () => {
  const roads = [-37, 51].map((z) => ({ kind: "minor", w: 6, p: units([[-100, z], [9000, z]]) }));
  const home = Array.from({ length: 40 }, (_, i) => ({ ...block(i * 200, 0, 50, 14, 60, 1), parking: PARKS_OUTSIDE })).find(
    (b) => planLots(town([b], [], roads), { unit: UNIT })[0].pad,
  );
  const x = home.p[0][0] * UNIT;
  const plan = (...others) => planLots(town([home, ...others], [], roads), { unit: UNIT })[0].pad;
  const south = (pad) => pad.outline[0][1] * UNIT > 7;
  const first = south(plan());
  /** A neighbour `o` metres from the wall that is chosen first, or from the other one. */
  const beside = ([dx, o, w, d], here = true) =>
    block(x + dx, here === first ? 14 + o : -o - d, w, d, 9);
  const cases = {
    around: [-20, 2, 90, 40],
    across: [24, 1, 3, 40], // no corner of either lies in the other
    touching: [0, 16, 50, 10],
  };
  for (const [name, place] of Object.entries(cases)) {
    const moved = plan(beside(place));
    assert(moved && south(moved) !== first, `${name}: not moved`);
    assert.equal(plan(beside(place), beside(place, false)), null, `${name}: no wall is free`);
  }
  const wide = (pad) => Math.hypot(...[0, 1].map((k) => pad.outline[1][k] - pad.outline[0][k])) * UNIT;
  const shed = beside([0, 12, 6, 6]), // before one end of the wall
    short = plan(shed);
  assert(short && south(short) === first && wide(short) < 0.7 * wide(plan()), "Not moved along the wall");
  assert(!shares(short.outline, shed.p));
  assert.deepEqual(plan(beside([0, 24, 8, 8])), plan(), "A clear neighbour changes nothing");
});

test("nothing is cut off at the edge of a tile", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  const margin = Number(source.match(/function bounded\(item, points, margin = ([\d.]+)\)/)[1]);
  assert(REACH < margin * UNIT);
  for (const lot of planLots(town(estate()), { unit: UNIT })) assert(reachOf(lot) <= REACH);
});

test("the overview is simpler, and an empty tile paints nothing", () => {
  const map = town(estate()),
    all = [-1, -1, 10, 10];
  const sum = (calls) => calls.reduce((n, c) => n + c.points, 0);
  const near = paint(map, all),
    far = paint(map, all, false);
  assert(far.length > 0 && sum(far) < sum(near));
  assert(near.length < 80, `${near.length} calls`);
  assert(!far.some((c) => c.tone === lotTones.bay));
  assert.equal(paint(map, [50, 50, 5, 5]).length, 0);
});

test("no tone reads as water", () => {
  for (const tone of [...Object.values(lotTones).flat(), ...Object.values(lotLand)]) {
    // The ground shader takes b - r from 0.1 in linear light for water.
    const [r, , b] = tone.match(/\w\w/g).map((n) => ((parseInt(n, 16) / 255 + 0.055) / 1.055) ** 2.4);
    assert(b - r < 0.05, tone);
  }
});

test("paving is told by its tone, for the plants as for the joints of the ground shader", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8"),
    [, from, whole, fade] = source.match(/float paved=smoothstep\(([\d.]+),([\d.]+),warm\)\*\(1\.-smoothstep\(([\d.]+),/).map(Number);
  assert(from < whole && whole < fade);
  const { court, plaza, paving, walk } = lotTones,
    { town, block, shop, house } = blockTones,
    { residential, commercial } = lotLand;
  for (const tone of Object.values({ court, plaza, paving, walk, town, block, shop, house, residential, commercial })) {
    const rgb = tone.match(/\w\w/g).map((n) => parseInt(n, 16));
    assert.equal(groundOf(...rgb, 255), PAVED, tone);
    const [r, g, b] = rgb.map((n) => ((n / 255 + 0.055) / 1.055) ** 2.4);
    assert(r - b > whole && r - b < fade, `${tone}: ${(r - b).toFixed(3)}`);
    assert(g < r, tone);
  }
});

test("cement has joints of its own in the ground shader, in the shade as well, and no street or quay has them", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8"),
    line = source.match(/float raw=(.*);/)[1],
    step = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); },
    parts = (tone) => tone.match(/\w\w/g).map((n) => parseInt(n, 16) / 255),
    // `metres` from a wall, below the layers of shade that contact-shade.js paints there.
    raw = (tone, metres = Infinity) => {
      const [r, g, b] = shadeLayers.filter(({ reach }) => reach > metres)
          .reduce((color, { tone: over, alpha }) => color.map((v, i) => v * (1 - alpha) + parts(over)[i] * alpha), parts(tone))
          .map((v) => ((v + 0.055) / 1.055) ** 2.4),
        script = line.replaceAll("smoothstep", "step").replaceAll("abs(", "Math.abs(").replaceAll("max(", "Math.max(").replaceAll("ink.r", "r");
      return new Function("step", "r", "tint", "green", "close", `return ${script}`)(step, r, (r - b) / Math.max(r, 0.01), g - Math.max(r, b), 1);
    };
  assert(raw(blockTones.old) > 0.95);
  for (const metres of [2.5, 3, 4, 6]) assert(raw(blockTones.old, metres) > 0.8, `${metres}: ${raw(blockTones.old, metres)}`);
  assert(raw("#c3c4bd") < 0.15, "a quay");
  for (const tone of [blockTones.drive, lotTones.pad, blockTones.town, blockTones.block, blockTones.shop, blockTones.house, lotTones.yard, lotTones.walk, lotTones.court])
    for (let metres = 0.25; metres < 11; metres += 0.25) assert(raw(tone, metres) < 0.3, `${tone} ${metres}: ${raw(tone, metres)}`);
});

test("lots lie on the land and below shade, water and roads", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("\nfunction paint("), source.indexOf("\nfunction texture("));
  const at = ["detail.area(", "paintYards(", "paintContactShade(", "paintWater(", "of [streets, roads"].map(
    (text) => body.indexOf(text),
  );
  assert(at.every((n) => n > 0), `${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
});
