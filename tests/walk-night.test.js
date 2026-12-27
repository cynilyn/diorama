// The light that night-streets.js paints on the terrain also falls on walked streets.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { METRES } from "#engine/walk-path.js";
import { createWalkPaving, FOLLOW, poolLight } from "#engine/walk-paving.js";

const NIGHT = new T.Color(0x14263e),
  DAY = new T.Color(0xc9dce6);
const linear = (hex) => new T.Color(hex).toArray();
const box = [-36, -46, 72, 92];

function setup(withNight = true) {
  const group = new T.Group(),
    night = { map: new T.Texture(), box, on: { value: 1 } };
  const paving = createWalkPaving({
    map: {
      roads: [{ kind: "secondary", w: 12, p: [[-6, 0.02], [6, 0.02]] }],
      ...(withNight && { night }),
    },
    ground: () => 0,
    group,
    crossings: [],
  });
  paving.follow({ x: 0, z: 0 });
  const root = group.getObjectByName("walk-paving");
  const shaders = root.children.map(({ material }) => {
    const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    material.onBeforeCompile(shader);
    return shader;
  });
  return { night, paving, root, shaders };
}
const count = (text, pattern) => text.match(pattern)?.length ?? 0;

/** One channel of poolLight, whose GLSL is valid JavaScript once it has no vectors. */
const glow = new Function(
  "lampGround", "totalEmissiveRadiance", "albedo", "alpha",
  `const {max}=Math,mix=(a,b,t)=>a+(b-a)*t;
  ${poolLight
    .replace("vec3 ", "const ")
    .replaceAll("diffuseColor.rgb", "albedo")
    .replaceAll("diffuseColor.a", "alpha")}
  return totalEmissiveRadiance;`,
);
const POOL = linear("rgb(164,128,86)"), // the brightest street of night-streets.js
  ASPHALT = linear("#85888a"),
  PAVERS = linear("#b7b2a7"),
  WHITE = linear("rgb(226,225,214)");
function least() {
  const { paving, root } = setup();
  paving.light(NIGHT);
  return root.children[0].material.emissive.toArray();
}

test("the paving and its markings read the texture of the map, once each", () => {
  const { night, shaders } = setup();
  const lookups = shaders.map(({ uniforms, fragmentShader }) => {
    assert.equal(uniforms.lampMap.value, night.map);
    assert.equal(uniforms.lampsOn, night.on, "one switch with the terrain");
    assert.equal(count(fragmentShader, /texture2D\(\s*lampMap/g), 1);
    assert.match(fragmentShader, /if\(lampsOn>0\.\)lampGround=texture2D/, "no lookup by day");
    const at = fragmentShader.indexOf("texture2D(lampMap"),
      cut = fragmentShader.indexOf("discard;");
    assert.ok(cut < 0 || at < cut, "before derivatives are lost");
    assert.ok(at < fragmentShader.indexOf("lampLit"));
    assert.ok(fragmentShader.indexOf("lampLit") < fragmentShader.indexOf("#include <fog_fragment>"));
    return count(fragmentShader, /texture2D\(/g);
  });
  assert.ok(lookups[0] <= 4 && lookups[1] === 1, `${lookups} lookups`);
  const textures = Object.values(shaders[0].uniforms).filter(({ value }) => value?.isTexture);
  assert.equal(textures.length, 2);
});

test("lights stay in place when the surroundings are built again", () => {
  const { paving, root, shaders } = setup();
  const frames = shaders.map(({ uniforms }) => uniforms.lampFrame.value);
  assert.match(shaders[0].vertexShader, /vLamp=position\.xz\*lampFrame\.zw\+lampFrame\.xy;/);
  const at = (x, z) =>
    frames.flatMap((f) => [
      (x - root.position.x) * f.z + f.x,
      (z - root.position.z) * f.w + f.y,
    ]);
  const expected = [(0.3 - box[0]) / box[2], 1 - (0.2 - box[1]) / box[3]];
  let { x: before } = root.position;
  for (let i = 0; i < 4; i++) {
    at(0.3, 0.2).forEach((n, k) => assert.ok(Math.abs(n - expected[k % 2]) < 1e-12));
    paving.follow({ x: ((i + 1) * (FOLLOW + 1)) / METRES, z: (i * 7) / METRES });
    assert.notEqual(root.position.x, before);
    before = root.position.x;
  }
});

test("where the paving ends it glows exactly like the terrain", () => {
  const floor = least();
  for (const surface of [ASPHALT, PAVERS])
    for (const strength of [0, 0.2, 1])
      for (let k = 0; k < 3; k++) {
        const ground = POOL[k] * strength;
        assert.equal(glow(ground, floor[k], surface[k], 0), ground);
        const step = Math.abs(glow(ground, floor[k], surface[k], 0.01) - ground);
        assert.ok(step < 0.005, "and gets there without a jump");
      }
});

test("pools stand out on the asphalt, gaps stay readable and nothing burns out", () => {
  const floor = least();
  const shown = (light, surface) =>
    new T.Color(...light.map((n, k) => glow(n, floor[k], surface[k], 1)));
  const luminance = ({ r, g, b }) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const dark = shown([0, 0, 0], ASPHALT),
    lit = shown(POOL, ASPHALT);
  assert.ok(luminance(lit) > 4 * luminance(dark));
  assert.ok(dark.clone().convertLinearToSRGB().r * 255 > 40, "a readable minimum");
  // The uniform light that this replaces was brighter than the gaps between the lamps.
  assert.ok(dark.r < 0.42 * ASPHALT[0]);
  const { r } = shown(POOL, PAVERS).convertLinearToSRGB();
  assert.ok(r * 255 < 190, `pavers at ${r * 255}`);
  for (const light of [[0, 0, 0], POOL])
    assert.ok(luminance(shown(light, WHITE)) > 1.5 * luminance(shown(light, ASPHALT)), "lines show");
});

test("by day neither lamps nor the least light are on", () => {
  const { paving, root } = setup();
  paving.light(DAY);
  for (const { material } of root.children) assert.deepEqual(material.emissive.toArray(), [0, 0, 0]);
  assert.equal(glow(0, 0, ASPHALT[0], 1), 0);
});

test("the end of a walk leaves the texture to the map", () => {
  const { night, paving } = setup();
  let disposed = 0;
  night.map.addEventListener("dispose", () => disposed++);
  paving.hide();
  paving.follow({ x: 1, z: 0 });
  paving.hide();
  assert.equal(disposed, 0);
});

test("a map without a painted night keeps its even light", () => {
  const [plain, painted] = [setup(false), setup()];
  for (const { fragmentShader, uniforms } of plain.shaders) {
    assert.ok(!fragmentShader.includes("lampMap") && !uniforms.lampMap);
    assert.match(fragmentShader, /totalEmissiveRadiance\*=diffuseColor/);
  }
  plain.root.children.forEach(({ material }, i) =>
    assert.notEqual(
      material.customProgramCacheKey(),
      painted.root.children[i].material.customProgramCacheKey(),
    ),
  );
});

test("the town hands out the very light of its terrain", async () => {
  // A canvas that draws nothing.
  const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  globalThis.document = {
    createElement() {
      const canvas = { width: 0, height: 0 };
      const own = {
        canvas,
        createImageData: pixels,
        getImageData: (x, y, w, h) => pixels(w, h),
        createPattern: () => ({ setTransform() {} }),
      };
      const context = new Proxy(own, {
        get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })),
      });
      canvas.getContext = () => context;
      return canvas;
    },
  };
  globalThis.DOMMatrix = class {
    scale() {
      return this;
    }
  };
  globalThis.Image = class {};
  globalThis.window = { matchMedia: () => ({ matches: false }), navigator: { userAgent: "" } };
  const { addRegion } = await import("#engine/region.js"),
    { PARTS } = await import("#engine/chunk-size.js"),
    { LAMP_STEP } = await import("#engine/lamp-rhythm.js");
  const region = addRegion(new T.Scene());
  const { night, roads, buildings } = region.walkMap;
  assert.ok(roads.length && buildings.length);

  const terrain = region.group.children.filter((o) => o.material?.emissiveMap === night.map);
  assert.ok(terrain.length >= PARTS[0] * PARTS[1], "every chunk of the terrain");
  const [x, z, w, d] = night.box;
  for (const { geometry, material } of terrain) {
    const { position, uv } = geometry.attributes;
    if (!uv) continue;
    for (let i = 0; i < position.count; i += 97) {
      assert.ok(Math.abs(uv.getX(i) - (position.getX(i) - x) / w) < 1e-6);
      assert.ok(Math.abs(uv.getY(i) - (1 - (position.getZ(i) - z) / d)) < 1e-6);
    }
    for (const on of [true, false]) {
      region.setNight(on);
      assert.equal(night.on.value, material.emissiveIntensity);
    }
  }

  // Bridges are lit in pools below lamps, not evenly like a plank. Every stretch of a deck
  // tells how far it is along its road, and goes on where the one before it ended. A bridge
  // consists of many roads: they meet below a lamp, so that no joint shows as an edge.
  const SPAN = 32;
  const lit = (n) => Math.abs(n - SPAN * Math.round(n / SPAN)); // metres to the closest lamp
  let decks = 0,
    spans = 0,
    long = 0;
  region.group.traverse(({ geometry }) => {
    const facade = geometry?.attributes.facade,
      position = geometry?.attributes.position;
    if (!facade) return;
    let last = null;
    const point = (k) => [position.getX(k), position.getZ(k)],
      same = (a, b) => point(a).every((n, k) => Math.abs(n - point(b)[k]) < 1e-6);
    for (let i = 0; i < facade.count; i += 4) {
      if (facade.getZ(i) !== -2) continue;
      // Where a deck follows the ground at its end it is cut lengthways: strips side by side are one piece.
      let side = i;
      while (side + 4 < facade.count && facade.getZ(side + 4) === -2 && same(side + 3, side + 4) && same(side + 2, side + 5)) side += 4;
      const middle = (a, b) => point(a).map((n, k) => (n + point(b)[k]) / 2);
      const from = middle(i, side + 3),
        to = middle(i + 1, side + 2),
        metres = Math.hypot(to[0] - from[0], to[1] - from[1]) * 150,
        [start, end] = [facade.getX(i), facade.getX(i + 1)];
      decks++;
      assert.ok(start === facade.getX(i + 3) && end === facade.getX(i + 2));
      assert.ok(start >= 0 && start <= SPAN && end >= start); // rounded to 32 bits
      const next = last && [i, side + 3].every((k, n) => point(k).every((v, m) => Math.abs(v - last.edge[n][m]) < 1e-6));
      if (next) assert.ok(lit(start - last.end) < 1e-3, `the light jumps from ${last.end} to ${start}`);
      else {
        spans++;
        assert.ok(lit(start) < 1e-3 && (!last || lit(last.end) < 0.01), "a road that begins or ends between lamps");
      }
      if (metres > 1 && end > start) {
        long++;
        // Bends are measured along the middle of the road, so the ends may be off by a little.
        const pace = (end - start) / metres;
        assert.ok(pace > 0.6 && pace < 2.1, `lamps ${SPAN / pace} m apart`);
      }
      last = { end, edge: [i + 1, side + 2].map(point) };
      i = side;
    }
    if (last) assert.ok(lit(last.end) < 0.01);
  });
  assert.ok(spans > 1 && decks > spans && long > 5, `${decks} stretches of ${spans} roads, ${long} with lamps`);

  // The shader makes pools of it, which far away turn into their average. This runs the very
  // branch that a deck takes, with brightness for colour.
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8")
    .replaceAll("${LAMP_STEP.desktop}", LAMP_STEP.desktop)
    .replace(/(?<![\d.])\.(?=\d)/g, "0.").replace(/(\d)\.(?!\d)/g, "$1");
  const taken = [...source.matchAll(/if\(vFacade\.z(<|>=)(-?[\d.]+)\)/g)]
    .find(([, sign, z]) => (sign === "<" ? -2 < z : -2 >= z));
  const branch = source.slice(taken.index + taken[0].length).match(/^\{([^{}]*)\}/)[1]
    .replace(/\/\/.*/g, "").replace(/float /g, "const ").replace(/vec3\([^()]*\)/g, "1");
  const light = new Function("vFacade", "grain", "darkness", "fract", "exp", "mix", "smoothstep", `let windowLight=0;${branch};return windowLight;`);
  const at = (x, grain = 0.2, darkness = 1) =>
    light({ x, y: 0 }, grain, darkness, (n) => n - Math.floor(n), Math.exp, (a, b, t) => a + (b - a) * t, (a, b, x) => T.MathUtils.smoothstep(x, a, b));
  for (const n of [0, SPAN, 3 * SPAN]) assert.ok(at(n) > 0.25 && at(n) > 5 * at(n + SPAN / 2), `${at(n)} at a lamp, ${at(n + SPAN / 2)} between`);
  const mean = Array.from({ length: 320 }, (_, i) => at((i / 320) * SPAN)).reduce((a, b) => a + b) / 320;
  for (const n of [0, 7, SPAN / 2]) assert.ok(Math.abs(at(n, 20) / mean - 1) < 0.05, `${at(n, 20)} for a mean of ${mean}`);
  assert.equal(at(0, 0.2, 0), 0);
  assert.match(source, /totalEmissiveRadiance\+=windowLight/, "and the light is shown");
});
