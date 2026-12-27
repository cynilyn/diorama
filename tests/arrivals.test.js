// A town is shown before it is known where people walk, which takes longer than all else. What needs to
// know it waits, and the steps in which the ways are looked for are short. Who walks them is planned in one at the end.
import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";

const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      own = { canvas, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), createPattern: () => ({ setTransform() {} }) },
      context = new Proxy(own, { get: (o, key) => o[key] ?? (() => ({ addColorStop() {} })) });
    return Object.assign(canvas, { getContext: () => context });
  },
};
globalThis.DOMMatrix = class {
  scale() {
    return this;
  }
};
globalThis.Image = class {};
let phone = false;
globalThis.window = { matchMedia: () => ({ matches: phone }), navigator: { userAgent: "" } };
const { addRegion, loadRegion, regionGround } = await import("#engine/region.js"),
  { waySteps } = await import("#engine/strolls.js"),
  { createStreetIndex } = await import("#engine/regional-streets.js"),
  { default: data } = await import("#town/region.json");

/** The example town, seen from close by, and what is known and built of it. */
function opened(compact = false) {
  phone = compact;
  const region = addRegion(new T.Scene()),
    camera = new T.OrthographicCamera(-1.2, 1.2, 1.2, -1.2, -70, 220);
  phone = false;
  camera.position.setFromSphericalCoords(58, 0.6, 0.4);
  camera.lookAt(0, 0, 0);
  return {
    ...region, camera,
    known: () => region.group.children.some((o) => o.userData.ways),
    built: () => region.group.children.filter((o) => o.userData.houses).length,
  };
}
/** Lets a clock of its own pass, on which each look at it takes a millisecond. Any other is too rough for a test. */
function slowly(t) {
  let now = 0;
  t.mock.method(performance, "now", () => now++);
}

test("a close-up waits until it is known who walks there, and then the town is completed", (t) => {
  slowly(t);
  const { update, camera, known, built } = opened();
  let before = 0;
  for (; !known(); before++) {
    assert.equal(built(), 0, "it would keep clear of nobody");
    assert.ok(update(camera, 0) && before < 9000);
  }
  assert.ok(before > 50, `${before} updates`);
  for (let n = 0; update(camera, 0); n++) assert.ok(n < 9000, "the view settles");
  assert.ok(built() > 0);
});

test("houses stand in the first picture, plain ones until the close-up takes their place", (t) => {
  slowly(t);
  const { group, update, camera, built } = opened(),
    plain = () => group.children.filter((o) => o.name === "homes" && o.visible),
    { length: all } = plain(),
    corners = plain().reduce((sum, { geometry }) => sum + geometry.attributes.position.count, 0);
  // Every small building has four walls and a roof at least.
  assert.ok(corners > 20 * loadRegion().buildings.filter(({ h, known }) => h < 12 && !known).length, `${corners} corners in ${all} parts of the town`);
  update(camera, 0);
  assert.equal(plain().length, all, "none goes before there is something better");
  for (let n = 0; update(camera, 0); n++) assert.ok(n < 9000, "the view settles");
  assert.ok(built() > 0 && plain().length < all && plain().length >= all - built(), `${plain().length} of ${all} plain, ${built()} built`);
  const boxOf = (mesh) => new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position),
    finer = group.children.filter((o) => o.visible && o.userData.houses?.whole).map((o) => boxOf(o.userData.houses.whole));
  assert.ok(finer.length);
  for (const mesh of plain()) assert.ok(!finer.some((box) => box.containsPoint(boxOf(mesh).getCenter(new T.Vector3()))), "never both in one place");
});

test("it is found out as well while the view is beside the town", (t) => {
  slowly(t);
  const { group, update, camera, known, built } = opened();
  camera.position.x += 40;
  for (let n = 0; update(camera, 0); n++) assert.ok(n < 9000, "the view settles");
  assert.ok(known() && !built());
  const people = group.children.flatMap((o) => o.children).filter((o) => o.userData.people);
  assert.deepEqual(people.map((o) => o.visible), [true, false], "the plain ones, and the finer ones only close by");
});

test("an update takes longer on a phone if it is not drawn, and only there", (t) => {
  slowly(t);
  const count = (compact, drawn) => {
    const { update, camera, known } = opened(compact);
    let n = 0;
    for (; !known(); n++) update(camera, 0, drawn);
    return n;
  };
  const [often, seldom] = [count(true, true), count(true, false)];
  assert.ok(often > 2.5 * seldom, `${often} and ${seldom} updates`);
  assert.equal(count(false, true), count(false, false));
});

test("a view that is wanted at once has everybody in it", () => {
  const { update, camera, known, built, forget } = opened();
  update(camera, 0);
  assert.ok(!known());
  forget();
  update(camera, 0);
  assert.ok(known() && built() > 0);
});

test("no step of the way to the ways is a long one", () => {
  const map = loadRegion(),
    index = createStreetIndex(map, regionGround);
  let asked = 0,
    most = 0,
    all = 0,
    count = 0;
  const steps = waySteps(map, { index, stops: [], moving: new Set(), occupied: () => (asked++, false), bounds: data.bounds });
  for (let done = false; !done; count++) {
    asked = 0;
    ({ done } = steps.next());
    most = Math.max(most, asked);
    all += asked;
  }
  assert.ok(all > 20_000, `${all} places are asked for`);
  assert.ok(most < all / 50, `${most} of ${all} in one of ${count} steps`);
});
