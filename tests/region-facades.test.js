// Rules for the light of windows at night, and for walls without any. Shopfronts have storefront.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import { createFacades, facadeHelpers, facadeShader, roomTones } from "#engine/region-facades.js";

const shader = facadeShader.replace(/\/\/.*/g, "").replace(/\s+/g, "");
const from = shader.indexOf("if(darkness>0.){"),
  to = shader.indexOf("if(shop>.5&&role<1.5&&");
const windows = shader.slice(from, to);

/** facadeLamp as JavaScript: its GLSL is valid once every vector is one channel. */
const body = facadeHelpers.match(/vec3 facadeLamp\(float t\)\{(.*?)\}/)[1];
const lamp = (t) =>
  [0, 1, 2].map((k) =>
    new Function(
      "t",
      `const mix=(a,b,s)=>a+(b-a)*s,clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
      ${body.replace(/vec3\(([^()]*)\)/g, (_, list) => list.split(",")[k])}`,
    )(t),
  );
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const near = (a, b) => a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < 1e-6, `${a} is not ${b}`));

test("lamps run from warm to daylight white and never beyond", () => {
  [0, 0.5, 1].forEach((t, i) => near(lamp(t), roomTones[i]));
  near(lamp(-0.1), roomTones[0]);
  near(lamp(1.1), roomTones[2]);
  let before = Infinity;
  for (let t = 0; t <= 1; t += 0.05) {
    const [r, , b] = lamp(t);
    assert.ok(r / b < before, "cooler at every step");
    before = r / b;
  }
});

test("no window is neon: tones are pale and about equally bright", () => {
  for (const tone of roomTones) {
    assert.ok(Math.max(...tone) <= 1);
    assert.ok(Math.min(...tone) > 0.25);
    assert.ok(tone[2] <= tone[1], "never blue");
  }
  const levels = roomTones.map(luminance);
  assert.ok(Math.max(...levels) < 1.5 * Math.min(...levels));
});

test("windows are dark by day", () => {
  assert.ok(from > 0 && to > from);
  assert.equal(shader.slice(0, from).includes("windowLight"), false, "nothing is lit before the check");
  assert.match(windows, /step\(roll,share\)/, "one by one");
  assert.match(windows, /windowLight=facadeLamp\([^;]*\*lit\*pane\*darkness;/);
});

test("one home or office floor has one kind of lamp", () => {
  assert.match(windows, /tenant=stack\|\|kind>1\.5\?0\.:homes\?floor\(\(id\.x\+\.25\)\/bays\):id\.x;/);
  assert.match(windows, /own=fract\(sin\(dot\(vec2\(tenant,id\.y\)/);
});

test("the narrow ends of a slab are gables, but no long front is, however it bends or steps", () => {
  const { sidesOf } = createFacades({ ground: () => 0, unit: 1, vertical: 1 });
  /** Role and length of every wall, for an outline in metres, however it is turned. */
  const roles = (p, turn = 0) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return sidesOf(p.map(([x, z]) => [x * c - z * s, x * s + z * c])).sides.map(({ role, l }) => [role, Math.round(l)]);
  };
  const gables = (list) => list.filter(([role]) => role === 2).map(([, l]) => l).sort((a, b) => a - b);
  for (const turn of [0, 0.7, 2, 3.5, 5]) {
    assert.deepEqual(gables(roles([[0, 0], [50, 0], [50, 12], [0, 12]], turn)), [12, 12]);
    // A slab whose front goes back in steps still has both of its ends.
    assert.deepEqual(gables(roles([[0, 0], [50, 0], [50, 12], [34, 12], [34, 10], [18, 10], [18, 12], [0, 12]], turn)), [2, 2, 12, 12]);
    // The back of two wings that meet at an angle, in walls of 9 m with steps of 2 m.
    const back = [[0, 0], [9, 0], [9, 2], [18, 2], [18, 0], [27, 0]],
      bent = [...back, [47, 14], [40, 24], [22, 12], [0, 12]];
    assert.deepEqual(gables(roles(bent, turn)), [2, 2, 12, 12]);
    // A front of 27 m in three walls of 9 m.
    assert.deepEqual(gables(roles([...back, [27, 12], [0, 12]], turn)), [2, 2, 12, 12]);
    // Two wings around a court of 20 m: their ends are far apart, and no front together.
    assert.deepEqual(gables(roles([[0, 0], [12, 0], [12, 20], [30, 20], [30, 0], [42, 0], [42, 32], [0, 32]], turn)), [12, 12]);
    // Stairs of ten steps, 4 m wide and 2 m deep. No window fits beside one that is 2 m deep.
    const stairs = Array.from({ length: 10 }, (_, i) => [[4 * i, 2 * i], [4 * i + 4, 2 * i]]).flat();
    assert.deepEqual(gables(roles([...stairs, [40, 40], [0, 40]], turn)), Array(9).fill(2));
    // A tower of 22 m with a corner of 7 m cut out on each side.
    const cross = [[7, 0], [15, 0], [15, 7], [22, 7], [22, 15], [15, 15], [15, 22], [7, 22], [7, 15], [0, 15], [0, 7], [7, 7]];
    assert.deepEqual(gables(roles(cross, turn)), []);
  }
});

test("window light stays cheap and dissolves with distance", () => {
  assert.doesNotMatch(windows, /texture|clock|\b(for|while)\(|dFd[xy]|fwidth|discard/);
  assert.equal(windows.match(/sin\(/g).length, 1);
  assert.match(windows, /if\(sharp>0\.\)\{/, "distant walls skip the lamps of each home");
  assert.match(windows, /choice=mix\(\.5,own,sharp\);/);
});

test("a wall seen edge-on keeps its storeys, with fewer but no evenly glowing windows", () => {
  assert.match(shader, /vec2clear=1\.-smoothstep\([^;]*,px\);/, "bays and storeys fade apart");
  assert.match(shader, /if\(clear\.y>0\.\)\{/);
  assert.match(shader, /floor\(id\.x\/crowd\)/, "bays below a pixel share a lamp");
  assert.match(windows, /lit=mix\(share\*\.6,[^;]*max\(sharp,\.6\*clear\.y\)\);/);
});
