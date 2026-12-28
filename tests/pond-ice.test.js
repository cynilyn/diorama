// Winter on the water: ponds freeze and people skate on them, while rivers and the sea stay open. And flowers have no petals then.
import assert from "node:assert/strict";
import test from "node:test";
import { registerTown } from "../skills/town-diorama/tools/town-files.mjs";
import { example } from "./examples.mjs";

registerTown(example("markenau")); // the last one wins
const { createSkaters, layIce, ponds, pondsAmong, roundsOn } = await import("#engine/pond-ice.js");
const { Color } = await import("three");
const { PETAL, petalShader } = await import("#engine/petals.js");
const { chaletRoof } = await import("#engine/european-chalets.js");
const { furnish } = await import("#engine/european-landmarks.js");
const unit = 150,
  bounds = [-250, 250, -250, 250].map((n) => n / unit),
  part = (x, z) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1,
  oval = (x, z, wide, deep, n = 24) => Array.from({ length: n }, (_, i) => [(x + (wide / 2) * Math.cos((i * 2 * Math.PI) / n)) / unit, (z + (deep / 2) * Math.sin((i * 2 * Math.PI) / n)) / unit]),
  water = (ring, ...holes) => ({ kind: "water", rings: [ring, ...holes] }),
  river = water([[-250, 0], [250, 0], [250, 14], [-250, 14]].map((q) => q.map((n) => n / unit))),
  brook = water([[-60, 40], [60, 40], [60, 46], [-60, 46]].map((q) => q.map((n) => n / unit)));

test("ponds freeze, and not a river, a brook, a lake, a moat or a green", () => {
  const pond = water(oval(20, -80, 40, 30)),
    small = water(oval(100, 100, 14, 12));
  assert.deepEqual(pondsAmong([river, small, brook, water(oval(0, 0, 300, 260)), water(oval(0, 0, 60, 60), oval(0, 0, 40, 40)), { kind: "park", rings: [oval(0, 0, 40, 40)] }, pond], unit, bounds).map(({ ring }) => ring), [pond.rings[0], small.rings[0]], "the largest first");
  assert.equal(pondsAmong(Array.from({ length: 9 }, (_, i) => water(oval(i * 40 - 200, 0, 30, 30))), unit, bounds).length, 6);
  layIce([river, pond], unit, bounds);
  const { x, y, z, w } = ponds.value[0],
    out = ([a, b]) => (((a / unit - x) / z) ** 4 + ((b / unit - y) / w) ** 4) ** 0.25;
  assert.ok(pond.rings[0].every((q) => out(q.map((n) => n * unit)) <= 1 + 1e-9), "all of it freezes");
  assert.ok(out([39, -66]) > 1.05, "and no brook beside its round corner");
  assert.ok(ponds.value.slice(1).every((v) => v.x > 100), "no ice from the town before");
  // A bay of the sea is as small as a pond, but comes to the edge.
  assert.deepEqual(pondsAmong([water([[190, 250], [190, 190], [250, 190], [250, 250]].map((q) => q.map((n) => n / unit)))], unit, bounds), []);
});

test("people skate well inside the shore, on ponds of any shape", () => {
  const bean = [[0, 0], [40, 0], [40, 30], [28, 30], [24, 14], [16, 14], [12, 30], [0, 30]].map((q) => q.map((n) => n / unit));
  for (const [name, ring] of Object.entries({ large: oval(20, -80, 60, 50), long: oval(0, 0, 60, 26), small: oval(0, 0, 14, 12), bean })) {
    const [pond] = pondsAmong([water(ring)], unit, bounds),
      rounds = roundsOn(pond, unit, part),
      p = ring.map((q) => q.map((n) => n * unit)),
      within = ([x, z]) => p.reduce((odd, [ax, az], i) => {
        const [bx, bz] = p[(i + 1) % p.length];
        return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !odd : odd;
      }, false);
    if (name !== "bean") assert.ok(rounds.length >= 3, `${name}: ${rounds.length}`);
    assert.ok(rounds.length <= 16);
    for (const { line, speed } of rounds) {
      assert.ok(line.every(within), `${name}: on land`);
      assert.ok(Math.hypot(line[0][0] - line.at(-1)[0], line[0][1] - line.at(-1)[1]) < 1e-6, "comes back to the beginning");
      assert.ok(speed > 1 && speed < 4);
    }
  }
});

test("skaters are seen in winter and from near alone, and move", async () => {
  const { finePersonShape, personShape } = await import("#engine/people-figures.js"),
    [person, finePerson] = [personShape(), finePersonShape()];
  const make = (areas) => createSkaters(areas, { unit, bounds, vertical: 1.65 / unit, ground: () => 0, part, figure: person, fine: finePerson, material: undefined }),
    skaters = make([water(oval(0, 0, 50, 40))]),
    seen = { people: 3, fine: 1 };
  assert.equal(make([river]), null);
  skaters.update(0, 1, seen);
  assert.equal(skaters.mesh.visible, false, "in summer");
  skaters.mesh.userData.setSeason("winter");
  skaters.update(0, 1, seen);
  assert.equal(skaters.mesh.visible, true);
  const before = [...skaters.mesh.instanceMatrix.array];
  skaters.update(2, 1, seen);
  assert.notDeepEqual([...skaters.mesh.instanceMatrix.array], before);
  assert.ok([...skaters.mesh.instanceMatrix.array].every(Number.isFinite));
  skaters.update(2, 9, seen);
  assert.equal(skaters.mesh.visible, false, "from afar");
  skaters.mesh.userData.setSeason("spring");
  skaters.update(3, 1, seen);
  assert.equal(skaters.mesh.visible, false, "after winter");
});

test("the fir is taller on a large square", () => {
  const top = (wide, deep) => {
    let high = 0;
    furnish({ wide, deep, look: "christmas" }).find(({ kind }) => kind === "fir").draw(new Proxy({}, { get: () => (_, y) => (high = Math.max(high, y)) }));
    return high;
  };
  assert.ok(top(53, 41) > top(26, 20) + 2, `${top(53, 41)} and ${top(26, 20)}`);
});

test("petals have a code that is drawn as a plain face, and the shader takes no other for one", () => {
  assert.ok(PETAL < -1 && PETAL > -1.5, "in summer they are drawn like all that is plain");
  const [, middle, reach] = /abs\(vFacade\.z\+([\d.]+)\)<([\d.]+)\)discard/.exec(petalShader).map(Number);
  assert.equal(-middle, PETAL);
  for (const code of [-1, -1.5, -2, -3, 0]) assert.ok(Math.abs(code + middle) > reach, `${code}`);
  const { faces = [] } = { faces: chaletRoof({ s0: 0, s1: 10, t0: 0, t1: 12 }, { wall: new Color("#8a5a3a"), color: new Color("#777"), n: () => 0.5, h: 7 }) ?? [] };
  assert.ok(faces.some(({ code }) => code === PETAL) && faces.some(({ code }) => code !== PETAL), "flowers on the balcony of a chalet");
});
