// Records what the regional landmarks draw, then builds their meshes on a canvas
// that draws nothing.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy({ canvas }, { get: (own, key) => own[key] ?? (() => ({})) });
    canvas.getContext = () => context;
    return canvas;
  },
};
const { regionalSites: sites, createRegionalModels } = await import("#engine/regional-models.js");
const { FINISH } = await import("#engine/roof-finish.js");
const { ROAD } = await import("#engine/road-paint.js");
const { PAVED } = await import("#engine/sidewalk-finish.js");
const { pavilion } = await import("../skills/town-diorama/examples/noeulpo/models/landmarks.js");
const { station } = await import("#engine/small-station.js");
const { default: data } = await import("#town/region.json");

const UNIT = 150; // metres
const within = ([x0, x1, z0, z1], x, z, margin = 0) =>
  x >= x0 - margin && x <= x1 + margin && z >= z0 - margin && z <= z1 + margin;

/**
 * Calls draw() with a builder that checks the arguments and keeps the extents, in
 * metres around the site. `place` is the point of the map that b.at() was given.
 */
function build(site) {
  const parts = [];
  const finite = (values, what) =>
    values.forEach((v) => assert(Number.isFinite(v), `${what}: ${values}`));
  const positive = (values, what) =>
    values.forEach((v) => assert(v > 0, `${what} has no size: ${values}`));
  function style(color, detail, lit, what) {
    assert(
      Number.isInteger(color) && color >= 0 && color <= 0xffffff,
      `${what}: colour ${color}`,
    );
    assert.equal(typeof detail, "boolean", `${what}: detail`);
    assert.equal(typeof lit, "boolean", `${what}: lit`);
  }
  // A turn on top of the building's own may pass a full circle.
  const turned = (yaw, what) =>
    assert(Math.abs(yaw) <= 4 * Math.PI, `${what}: yaw ${yaw} is not in radians`);
  function at(px, pz) {
    finite([px, pz], `${site.key} at()`);
    const place = [px, pz];
    function add(kind, args, { x, y, z, hx, hy, hz, detail }) {
      parts.push({
        kind, args, place, hx, hz, detail,
        x: x + (px - site.x) * UNIT,
        z: z + (pz - site.z) * UNIT,
        low: y - hy,
        high: y + hy,
      });
    }
    return {
      at,
      box(x, y, z, w, h, d, color, yaw = 0, detail = false, lit = false) {
        const what = `${site.key} box ${parts.length}`;
        finite([x, y, z, w, h, d, yaw], what);
        positive([w, h, d], what);
        turned(yaw, what);
        style(color, detail, lit, what);
        const c = Math.abs(Math.cos(yaw)),
          s = Math.abs(Math.sin(yaw));
        add("box", [x, y, z, w, h, d, color, yaw, detail, lit], {
          x, y, z, detail,
          hx: (w * c + d * s) / 2,
          hy: h / 2,
          hz: (w * s + d * c) / 2,
        });
      },
      beam(x, y, z, w, h, d, color, yaw = 0) {
        this.box(x, y, z, w, h, d, color, yaw);
      },
      cylinder(x, y, z, top, bottom, h, color, segments = 16, detail = false, lit = false) {
        const what = `${site.key} cylinder ${parts.length}`;
        finite([x, y, z, top, bottom, h], what);
        assert(top >= 0 && bottom >= 0, `${what}: negative radius`);
        const r = Math.max(top, bottom);
        positive([r, h], what);
        assert(
          Number.isInteger(segments) && segments >= 3 && segments <= 64,
          `${what}: ${segments} segments`,
        );
        style(color, detail, lit, what);
        add("cylinder", [x, y, z, top, bottom, h, color, segments, detail, lit], {
          x, y, z, detail, hx: r, hy: h / 2, hz: r,
        });
      },
      paving(x, y, z, w, h, d, yaw = 0) {
        this.box(x, y, z, w, h, d, 0xffffff, yaw);
      },
      roof(x, y, z, w, h, d, color, { top = [w, 0], yaw = 0, detail = false, lit = false } = {}) {
        assert(top.length === 2 && top.every((n) => n >= 0 && n < 100), `the top of a roof: ${top}`);
        this.box(x, y, z, w, h, d, color, yaw, detail, lit);
      },
      ridge(points, w, h, color, detail = false) {
        points.slice(1).forEach((q, i) => {
          const p = points[i];
          this.box((p[0] + q[0]) / 2, (p[1] + q[1] + h) / 2, (p[2] + q[2]) / 2, Math.hypot(q[0] - p[0], q[2] - p[2]), h, w, color, 0, detail);
        });
      },
      ...Object.fromEntries(["tree", "shrub", "person", "car"].map((kind) => [
        kind,
        (...values) => finite(values.filter((v) => v !== undefined && typeof v !== "string"), `${site.key} ${kind}`),
      ])),
      sign(x, y, z, w, h, text, yaw = 0) {
        const what = `${site.key} sign ${parts.length}`;
        finite([x, y, z, w, h, yaw], what);
        positive([w, h], what);
        turned(yaw, what);
        assert(typeof text === "string" && text.trim(), `${what} is empty`);
        add("sign", [x, y, z, w, h, text, yaw], {
          x, y, z,
          detail: true, // Signs only show from nearby.
          hx: Math.abs(Math.cos(yaw)) * (w / 2),
          hy: h / 2,
          hz: Math.abs(Math.sin(yaw)) * (w / 2),
        });
      },
    };
  }
  site.draw(at(site.x, site.z));
  return parts;
}
// A slope, so that parts have to be carried down to the ground.
const slope = (x, z) => 3 + 0.02 * x + 0.01 * z;
const everywhere = { intersectsBox: () => true };
const create = () => createRegionalModels(slope, new T.MeshLambertMaterial());
function visible(root) {
  const found = [];
  root.traverseVisible((o) => o.isMesh && found.push(o));
  return found;
}

for (const site of sites) {
  test(`${site.key} stands on the map, and clears no more than it needs`, () => {
    const { x, z, box, preserve } = site,
      [x0, x1, z0, z1] = box,
      [bx0, bx1, bz0, bz1] = data.bounds;
    assert(box.length === 4 && box.every(Number.isFinite));
    assert(x0 >= bx0 && x1 <= bx1 && z0 >= bz0 && z1 <= bz1, "Leaves the map");
    for (const side of [x1 - x0, z1 - z0]) assert(side > 0.01 && side < 2, `The clearing is ${side * UNIT} m wide`);
    assert(within(box, x, z), "The clearing misses the model");
    for (const other of sites) {
      // What leaves everything around it in place clears nothing.
      if (other === site || preserve || other.preserve) continue;
      const [a, b, c, d] = other.box;
      assert(a >= x1 || b <= x0 || c >= z1 || d <= z0, `Overlaps ${other.key}`);
    }
  });

  test(`${site.key} draws sound geometry in metres`, () => {
    const parts = build(site);
    assert(parts.length > 2 && parts.length <= 4000, `${parts.length} parts`);
    // Fine parts leave from far away, so a silhouette has to remain.
    const solid = parts.filter((p) => !p.detail);
    assert(solid.length > 0, "Nothing shows from far away");
    for (const key of new Set(parts.map((p) => p.place.join())))
      assert(parts.some((p) => p.place.join() === key && p.low <= 0.5), `The model hangs in the air at ${key}`);
    const top = Math.max(...solid.map((p) => p.high));
    assert(top > 0.3 && top < 250, `${top} m tall`);
    for (const p of parts) {
      assert(p.high > -(site.dug ?? 0), `A ${p.kind} is buried: ${p.args}`);
      assert(p.low > -10, `A ${p.kind} reaches ${p.low} m down: ${p.args}`);
      // Local metres, so a part given in map units would stand out.
      assert(within(site.box, site.x + p.x / UNIT, site.z + p.z / UNIT, 0.2), `A ${p.kind} is outside the clearing: ${p.args}`);
    }
    const drawn = (list) => list.map((p) => [...p.place, ...p.args]);
    assert.deepEqual(drawn(build(site)), drawn(parts), "Drawing again gives another model");
  });
}

test("the meshes are sound and the same every time", () => {
  const [a, b] = [create(), create()].map(({ group, update }) => {
    const far = visible(group);
    assert.equal(update(() => 10, everywhere), true);
    return { far, near: visible(group) };
  });
  const lists = (g) => [g.index, ...Object.values(g.attributes)].map((o) => o.array);
  const bytes = ({ buffer, byteOffset, byteLength }) =>
    Buffer.from(buffer, byteOffset, byteLength);
  for (const level of ["far", "near"]) {
    assert(a[level].length >= sites.length);
    assert.equal(a[level].length, b[level].length);
    a[level].forEach(({ geometry }, i) => {
      const { position, normal } = geometry.attributes;
      for (const { array } of [position, normal]) assert(array.every(Number.isFinite));
      assert(geometry.index.count > 0 && geometry.index.count % 3 === 0);
      assert(geometry.index.array.every((n) => n < position.count), "A corner is missing");
      const others = lists(b[level][i].geometry);
      lists(geometry).forEach((array, k) =>
        assert(bytes(array).equals(bytes(others[k])), `Mesh ${i} (${level}) differs`),
      );
    });
  }
});

test("every place shows at any distance and changes level only once", () => {
  const { group, update } = create();
  function covered(when) {
    const boxes = visible(group).map(({ geometry }) => {
      geometry.computeBoundingBox();
      return geometry.boundingBox;
    });
    for (const { key, box: [x0, x1, z0, z1] } of sites)
      assert(
        boxes.some(({ min, max }) => min.x < x1 && max.x > x0 && min.z < z1 && max.z > z0),
        `${key} is gone ${when}`,
      );
  }
  covered("at first");
  assert.equal(update(() => 10, everywhere, () => false), false);
  covered("while its details wait");
  assert.equal(update(() => 10, everywhere), true);
  covered("from nearby");
  assert.equal(update(() => 10, everywhere), false); // A still view asks for no frames.
  assert.equal(update(() => 28, everywhere), false);
  assert.equal(update(() => 40, everywhere), true);
  covered("from afar");
  assert.equal(update(() => 40, everywhere), false);
});

test("once they forget, places show as if nothing had been in view before", () => {
  const { group, update, forget } = create();
  const shown = () => { const list = []; group.traverse((o) => o.isMesh && o.visible && o.parent.visible && list.push(o.uuid)); return list; };
  const nowhere = { intersectsBox: () => false };
  const far = shown();
  update(() => 10, everywhere);
  assert.notDeepEqual(shown(), far);
  forget();
  // Between the two distances the level depends on the last view, and here there was none.
  assert.equal(update(() => 28, everywhere), false);
  assert.deepEqual(shown().filter((id) => far.includes(id)), far);
  // Neither does one that was built before show again without being in view.
  assert.equal(update(() => 10, nowhere), false);
});

test("a wall goes down to the ground, but a beam over an opening does not", () => {
  const depth = (kind) => {
    sites.push({
      key: "opening", x: 0, z: 0, box: [-0.1, 0.1, -0.1, 0.1], preserve: true,
      draw(b) {
        for (const x of [-4, 4]) b.box(x, 1, 0, 2, 2, 1, 0xaeaca2);
        b[kind](0, 1, 0, 5.6, 0.6, 1, 0xaeaca2);
      },
    });
    try {
      // A ditch below the opening.
      const model = createRegionalModels((x) => (Math.abs(x) < 3.5 / UNIT ? 0 : 0.03), new T.MeshLambertMaterial());
      model.update(() => 10, everywhere);
      const { array } = visible(model.group).at(-1).geometry.attributes.position,
        middle = [];
      for (let i = 0; i < array.length; i += 3) if (Math.abs(array[i]) < 2.9 / UNIT && Math.abs(array[i + 2]) < 1 / UNIT) middle.push(array[i + 1]);
      return Math.min(...middle);
    } finally {
      sites.pop();
    }
  };
  assert.ok(depth("beam") > 0.03, `${depth("beam")}`);
  assert.ok(depth("box") < 0.001, `${depth("box")}`);
});

test("tiles lie on the slopes of a roof, and neither on its gables nor on its flat top", () => {
  const drawn = (look) => {
    sites.push({
      key: "roof", x: 0, z: 0, box: [-0.1, 0.1, -0.1, 0.1], preserve: true,
      draw: (b) => b.roof(0, 6, 0, 8, 2, 10, 0x9a5240, look),
    });
    try {
      const model = createRegionalModels(() => 0, new T.MeshLambertMaterial());
      model.update(() => 10, everywhere);
      const { span, normal, facade } = visible(model.group).at(-1).geometry.attributes;
      return Array.from({ length: span.count }, (_, i) => ({ finish: span.getW(i), up: normal.getY(i), down: facade.getY(i) }));
    } finally {
      sites.pop();
    }
  };
  assert.ok(drawn({ top: [0, 10] }).every(({ finish }) => !finish));
  for (const [tiled, finish] of [[true, FINISH.tiles], ["giwa", FINISH.giwa]])
    for (const [top, slopes] of [[[0, 10], 2], [[3, 3], 4]]) {
      const all = drawn({ top, tiled }),
        laid = all.filter((q) => q.finish);
      assert.equal(laid.length, slopes * 4, `${tiled}, ${top}`);
      assert.ok(laid.every((q) => q.finish === finish && q.up > 0.05 && q.up < 0.999));
      assert.equal(laid.filter((q) => q.down === 0).length, slopes * 2, "counted from the ridge");
    }
});

test("the forecourt of a station is as low as the pavement, and nothing on it floats", () => {
  const place = station("가", [0, 0]),
    ABOVE = (place.clearance * UNIT) / 1.65, // over its ground, in metres
    boxes = [],
    bars = [],
    note = (x, y, z, w, h, d) => boxes.push({ x, z, low: y - h / 2 + ABOVE, high: y + h / 2 + ABOVE, w, d }),
    // Every piece of a bar counts, from its lower end to its upper one.
    ridge = (points, wide, tall) =>
      points.slice(1).forEach((q, i) => {
        const p = points[i], [low, high] = [Math.min(p[1], q[1]), Math.max(p[1], q[1]) + tall];
        note((p[0] + q[0]) / 2, (low + high) / 2, (p[2] + q[2]) / 2, Math.abs(p[0] - q[0]) + wide, high - low, Math.abs(p[2] - q[2]) + wide);
        bars.push(boxes.at(-1));
      }),
    b = { box: note, ridge, roof: note, paving: note, cylinder: (x, y, z, r, s, h) => note(x, y, z, 2 * r, h, 2 * r), sign() {}, tree() {}, shrub() {}, person() {} };
  place.draw(b);
  const court = boxes.find(({ w, d }) => w === 74 && d > 20);
  assert.ok(court.high > 0.05 && court.high < 0.2, `${court.high}`);
  const on = boxes.filter((o) => o !== court && o.z > (o.high < 1 ? 26.5 : 28) && Math.abs(o.x) < 37),
    under = (o) => boxes.some((q) => q !== o && q.high >= o.low - 0.02 && q.low < o.low && Math.abs(q.x - o.x) <= (q.w + o.w) / 2 && Math.abs(q.z - o.z) <= (q.d + o.d) / 2);
  assert.ok(on.length > 80);
  // No gap before the house, nor before its steps.
  assert.ok(boxes.some((o) => o.w === 48 && Math.abs(o.z + o.d / 2 - (court.z - court.d / 2)) < 0.15));
  for (const o of on) assert.ok(under(o), JSON.stringify(o));
  // Bicycles and their hoops stand beside the court. Each of their bars rests on something as well.
  assert.ok(bars.length > 200);
  for (const o of bars) assert.ok(under(o), JSON.stringify(o));
});

test("pavers keep their tone far away", () => {
  sites.push({ key: "paved", x: 0, z: 0, box: [-0.1, 0.1, -0.1, 0.1], preserve: true, draw(b) { b.paving(0, 0.1, 0, 20, 0.2, 10); } });
  try {
    const model = createRegionalModels(() => 0, new T.MeshLambertMaterial());
    model.update(() => 10, everywhere);
    const { color, facade, span } = visible(model.group).at(-1).geometry.attributes,
      paved = Array.from({ length: span.count }, (_, i) => i).filter((i) => span.getW(i) === PAVED);
    assert.equal(paved.length, 4);
    for (const i of paved) {
      assert.equal(facade.getZ(i), ROAD);
      // The shader reads the one as shares of 1 and the other as shares of 65535.
      const tone = [color.getX(i), color.getY(i), color.getZ(i)].map((v) => Math.round(v * 65535));
      assert.ok(tone.every((v) => v > 0));
      assert.deepEqual([span.getX(i), span.getY(i), span.getZ(i)], tone);
    }
  } finally {
    sites.pop();
  }
});

test("a pavilion is open where the path arrives, and its railing nowhere stands twice", () => {
  for (const sides of [5, 6, 8])
    for (const way of [0, 1, -Math.PI / 2, 3]) {
      const rails = [],
        none = () => {};
      pavilion([0, 0], "p", 9, { sides, yard: 3, way }).draw({ cylinder: none, ridge: none, person: none, box: (x, y, z, w, h) => { if (y > 0.5 && y < 1.5) rails.push([x, z, w, h]); } });
      assert.ok(rails.length > 60, `${rails.length}`);
      const posts = rails.filter(([, , w, h]) => w === 0.14 && h === 1).map(([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`);
      assert.equal(new Set(posts).size, posts.length, "one post at each place");
      // Nothing of a railing within a metre of the line that leads out.
      for (const [x, z] of rails) {
        const along = x * Math.sin(way) + z * Math.cos(way), beside = Math.abs(x * Math.cos(way) - z * Math.sin(way));
        assert.ok(along < 0 || beside > 1, `${sides} corners, way ${way}: ${x}, ${z}`);
      }
    }
});

test("a cylinder turns its first corner", () => {
  const across = (turn) => {
    sites.push({ key: "turned", x: 0, z: 0, box: [-0.1, 0.1, -0.1, 0.1], preserve: true, draw(b) { b.cylinder(0, 2, 0, 3, 3, 4, 0x5a656f, 4, false, false, false, turn); } });
    try {
      const model = createRegionalModels(() => 0, new T.MeshLambertMaterial());
      model.update(() => 10, everywhere);
      const { position } = visible(model.group).at(-1).geometry.attributes;
      return Math.max(...Array.from({ length: position.count }, (_, i) => position.getX(i) * UNIT));
    } finally {
      sites.pop();
    }
  };
  assert.ok(Math.abs(across(0) - 3) < 1e-3 && Math.abs(across(Math.PI / 4) - 3 * Math.SQRT1_2) < 1e-3, `${across(0)}, ${across(Math.PI / 4)}`);
});

test("a ridge follows its points, and a roof with eight sides has tiles on each", () => {
  sites.push({
    key: "pavilion roof", x: 0, z: 0, box: [-0.1, 0.1, -0.1, 0.1], preserve: true,
    draw(b) {
      b.cylinder(0, 5, 0, 1, 4, 2, 0x5a656f, 8, false, false, "giwa");
      b.ridge([[0, 4, 4], [0, 6, 1], [0, 7, 0]], 0.3, 0.2, 0x3f474e);
    },
  });
  try {
    const model = createRegionalModels(() => 0, new T.MeshLambertMaterial());
    model.update(() => 10, everywhere);
    const { geometry } = visible(model.group).at(-1),
      { position, normal, span } = geometry.attributes,
      { index } = geometry,
      at = (list, i) => new T.Vector3().fromBufferAttribute(list, i),
      tiled = Array.from({ length: span.count }, (_, i) => span.getW(i)).filter((w) => w === FINISH.giwa);
    assert.equal(tiled.length, 8 * 4);
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(position, index.getX(i + k))),
        n = at(normal, index.getX(i));
      assert.ok(Math.abs(n.length() - 1) < 1e-4);
      assert.ok(b.sub(a).cross(c.sub(a)).dot(n) >= 0, "a face looks inwards");
    }
    // The bar is as wide as told, and its lower edge climbs from the first point to the last.
    const bar = Array.from({ length: position.count }, (_, i) => at(position, i)).filter((q) => Math.abs(Math.abs(q.x * UNIT) - 0.15) < 1e-3),
      foot = (z) => Math.min(...bar.filter((q) => Math.abs(q.z * UNIT - z) < 1e-3).map((q) => (q.y * UNIT) / 1.65));
    assert.ok(Math.abs(foot(1) - foot(4) - 2) < 1e-3 && Math.abs(foot(0) - foot(1) - 1) < 1e-3, `${[4, 1, 0].map(foot)}`);
  } finally {
    sites.pop();
  }
});
