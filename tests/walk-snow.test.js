// Snow on walked streets: cleared roads, white footpaths, and no change without snow.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import * as T from "three";
import { createWalkPaving } from "#engine/walk-paving.js";

// Only the bundler understands styles.
registerHooks({
  load: (url, context, next) => (url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context)),
});
const { createEnvironment } = await import("#engine/environment.js");

const element = (dataset = {}) => ({
  dataset,
  style: { setProperty() {} },
  classList: { add() {} },
  setAttribute() {},
});
globalThis.document = { body: element(), activeElement: null };

/** The weather of a scene, and the buttons that choose it. */
function weatherOf(scene) {
  const parts = { output: element(), input: element(), ".climate-auto": element() };
  const buttons = [
    { season: "summer" },
    { season: "winter" },
    { weather: "clear" },
    { weather: "rain" },
    { weather: "snow" },
  ].map(element);
  const environment = createEnvironment({
    scene,
    renderer: { shadowMap: {}, domElement: {} },
    camera: new T.OrthographicCamera(),
    sky: new T.HemisphereLight(),
    sun: new T.DirectionalLight(),
    fill: new T.DirectionalLight(),
    container: { querySelector: (name) => parts[name], querySelectorAll: (name) => (name === ".climate-options button" ? buttons : []) },
  });
  return { environment, buttons };
}
function compile({ material }) {
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}

function setup() {
  const scene = new T.Scene(),
    group = new T.Group();
  scene.add(group);
  createWalkPaving({
    map: { roads: [{ kind: "secondary", w: 12, p: [[-6, 0], [6, 0]] }] },
    ground: () => 0,
    group,
    crossings: [],
  }).follow({ x: 0, z: 0 });
  const plain = new T.Mesh(new T.PlaneGeometry(), new T.MeshLambertMaterial());
  const leaves = new T.Mesh(new T.PlaneGeometry(), new T.MeshLambertMaterial());
  leaves.material.userData.foliage = true;
  scene.add(plain, leaves);

  const { buttons } = weatherOf(scene);
  const [paving, marks] = group.getObjectByName("walk-paving").children;
  return {
    paving: compile(paving),
    marks: compile(marks),
    others: [plain, leaves].map(compile),
    keys: [paving, marks, plain, leaves].map((o) => o.material.customProgramCacheKey()),
    press: (value) => buttons.find((b) => Object.values(b.dataset)[0] === value).onclick(),
  };
}

// The scalar lines of the shaders are valid JavaScript apart from their types.
const maths = `const {min,max,abs}=Math,
  mix=(a,b,t)=>a+(b-a)*t,
  smoothstep=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t);},
  streetLine=(d,w)=>abs(d)<w?1:0;`;
function cut(text, from, to) {
  const start = text.indexOf(from),
    end = text.indexOf(to, start);
  assert.ok(start >= 0 && end > start, from);
  return text.slice(start, end);
}
const scene = setup();
const snowLines = cut(scene.paving.fragmentShader, "float slush=", "diffuseColor.a*=shown;");
const trackLine = cut(scene.paving.fragmentShader, "float track=", "float oil=");

/** Share of snow at a depth in metres from the kerb, on a road unless told otherwise. */
const share = (given = {}) => {
  const at = {
    depth: 4.5, drive: 1, curbed: 1, paved: 1, cover: 1, mainStreet: 1,
    joint: 0, broad: 0.5, close: 1, medium: 1, drivePx: 0.004, ...given,
  };
  return new Function(
    "at",
    `${maths}
    const {depth,drive,curbed,paved,cover,mainStreet,joint,broad,close,medium,drivePx}=at,
      away={x:-depth};
    let streetSnow;
    ${(trackLine + snowLines).replaceAll("float ", "let ")}
    return streetSnow;`,
  )(at);
};
const pavers = { drive: 0, curbed: 0, depth: -1.2 },
  kerb = { drive: 0, depth: -0.1 },
  verge = { ...pavers, paved: 0, cover: 0.6 };

/** How much of a level street is white under some cover. */
const settle = (cover, streetSnow) =>
  new Function(
    "climate", "streetSnow",
    `${maths}
    const facing=1,float=Number;
    let settled;
    ${cut(scene.paving.fragmentShader, "const float frost=", "#endif").replace("const float ", "const ")}
    return settled;`,
  )({ x: cover }, streetSnow);

test("snow covers pavers, kerbs and verges, while the road is cleared", () => {
  const road = share();
  for (const place of [pavers, kerb, verge]) assert.ok(share(place) > road + 0.15);
  assert.ok(share(verge) > share(pavers) && share(pavers) > share(kerb), "kerbs stay legible");
  assert.ok(share({ ...pavers, joint: 1 }) < share(pavers), "joints show through");
  // The painted road of the map, #88938f, keeps about half of its snow.
  assert.ok(road > 0.4 && road < 0.6, `${road}`);
});

test("wheels open the slush along the tracks of the asphalt", () => {
  for (const depth of [1.1, 2.8]) {
    assert.ok(share({ depth }) < share({ depth: 1.95 }) - 0.12, `track at ${depth}`);
    assert.ok(share({ depth }) > 0.15, "but not to bare asphalt");
  }
  assert.ok(share({ depth: 0.1 }) > share() + 0.1, "a bank along the kerb");
});

test("markings stay faintly visible", () => {
  assert.ok(share({ depth: 0.55 }) < share({ depth: 0.55, mainStreet: 0 }));
  const [, still] = scene.marks.fragmentShader.match(/const float streetSnow=([\d.]+);/);
  assert.ok(still > 0.4 && still < 0.7);
});

test("without fallen snow the climate is what it was", () => {
  const { climate } = scene.paving.uniforms;
  assert.equal(climate, scene.marks.uniforms.climate);
  for (const [choices, cover] of [
    [["summer", "clear"], 0],
    [["rain"], 0],
    [["clear", "winter"], 0.26],
    [["snow"], 1],
  ]) {
    choices.forEach(scene.press);
    assert.equal(climate.value.x, cover);
    for (const streetSnow of [0.26, 0.5, 0.96])
      assert.ok(Math.abs(settle(cover, streetSnow) - (cover < 1 ? cover : streetSnow)) < 1e-12);
  }
  // Snow builds up without going back and forth.
  let before = settle(0.26, 0.5);
  for (let cover = 0.3; cover <= 1; cover += 0.05) {
    const now = settle(cover, 0.5);
    assert.ok(now > before);
    before = now;
  }
});

test("only the streets of a walk are handled, at no further lookups", () => {
  for (const { fragmentShader } of [scene.paving, scene.marks]) {
    assert.ok(fragmentShader.startsWith("#define CLIMATE_STREET\n"));
    assert.ok(
      fragmentShader.search(/float streetSnow\b/) < fragmentShader.indexOf("(streetSnow-frost)"),
    );
  }
  for (const { fragmentShader } of scene.others)
    assert.ok(!fragmentShader.includes("#define CLIMATE_STREET"));
  assert.equal(new Set(scene.keys).size, 4);
  assert.doesNotMatch(snowLines, /texture2D|streetHash|streetNoise/);
});
