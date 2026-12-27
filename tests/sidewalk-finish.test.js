// Checks which pieces get pavers or kerbstones, how the pattern lies on them, and the
// rules for the source of their shader.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { register } from "node:module";

// Vite resolves pictures and the like, which node cannot; none are needed here.
register(
  "data:text/javascript," +
    encodeURIComponent(`export async function load(url, context, next) {
      if (/\\.(css|jpe?g|png|webp|svg)(\\?.*)?$|\\?(url|raw)$/.test(url))
        return { format: "module", source: "export default ''", shortCircuit: true };
      return next(url, context);
    }`),
);
const { pavementTone, ROAD } = await import("#engine/road-paint.js");
const { CURB, FACE, markPavement, PAVED, pavementHelpers, pavementPart, pavementShader } =
  await import("#engine/sidewalk-finish.js");

const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
const [code] = source.match(/^class Prisms \{[\s\S]*?^\}/m);
const unit = 150;
const Prisms = new Function(
  "T", "unit", "blank", "markPavement", "pavementPart", `${code}\nreturn Prisms;`,
)(T, unit, [0, 0, 0, 0], markPavement, pavementPart);

const paver = new T.Color(pavementTone),
  granite = new T.Color("#a7a59b"),
  base = [paver.r, paver.g, paver.b].map((n) => Math.round(n * 65535)).concat(0);
/** Push one piece with the given corners in metres, and return its u, v and flags. */
function lay(batch, corners, tone, normal = [0, 1, 0]) {
  const first = batch.position.length / 3;
  for (const [x, z, y = 0] of corners)
    batch.push(x / unit, y / unit, z / unit, ...normal, tone, 0, 0, ROAD, base);
  for (let i = 2; i < corners.length; i++) batch.index.push(first, first + i - 1, first + i);
  return corners.map((_, i) => ({
    u: batch.facade[(first + i) * 3],
    v: batch.facade[(first + i) * 3 + 1],
    kind: batch.facade[(first + i) * 3 + 2],
    part: batch.span[(first + i) * 4 + 3],
  }));
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
/** Corners of a strip along a street that runs at some angle through 400, -250. */
function strip(angle, from, to, t0, t1) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [[from, t0], [to, t0], [to, t1], [from, t1]].map(([p, q]) => [
    400 + p * c - q * s,
    -250 + p * s + q * c,
  ]);
}

test("only pavements and their kerbs are marked", () => {
  const batch = new Prisms(),
    asphalt = [1000, 1000, 1000, 0];
  batch.push(1, 0, 1, 0, 1, 0, paver, 0, 0, ROAD, asphalt);
  batch.push(1, 0, 1, 0, 1, 0, paver, 3, 4, -1, base);
  batch.push(1, 0, 1, 0, 0, 1, paver, 5, 6, 2.5, [80, 30, 1, 6]);
  assert.deepEqual(batch.facade, [0, 0, ROAD, 3, 4, -1, 5, 6, 2.5]);
  assert.deepEqual(batch.span, [...asphalt, ...base, 80, 30, 1, 6]);
  for (const [tone, normal, part] of [
    [paver, [0, 1, 0], PAVED],
    [paver, [0.1, 0.99, 0], PAVED],
    [granite, [0, 1, 0], CURB],
    [granite.clone().multiplyScalar(1.05), [0, 1, 0], CURB],
    [granite, [0, 0, 1], FACE],
  ])
    for (const got of lay(batch, strip(0.3, 0, 5, 0, 1), tone, normal)) {
      assert.equal(got.part, part);
      assert.equal(got.kind, ROAD);
    }
});

test("pavers lie along the street in true metres, whatever the shape of a piece", () => {
  for (const angle of [0, 0.4, 1.2, 2.5, 4, 5.9]) {
    const batch = new Prisms();
    const long = lay(batch, strip(angle, 0, 9, 4, 5.65), paver),
      short = lay(batch, strip(angle, 9, 10, 4, 5.65), paver); // wider than long
    near(Math.hypot(long[1].u - long[0].u, long[1].v - long[0].v), 9);
    // Both edges follow the pattern, and both pieces agree where they meet.
    assert.ok(Math.min(Math.abs(long[1].u - long[0].u), Math.abs(long[1].v - long[0].v)) < 1e-6);
    near(long[1].u, short[0].u);
    near(long[1].v, short[0].v);
    near(long[2].u, short[3].u);
    near(long[2].v, short[3].v);
  }
});

test("the joints of a kerb go on down its face", () => {
  for (const angle of [0, 0.4, 1.9, 3.3, 5.2]) {
    const batch = new Prisms(),
      top = strip(angle, 0, 6, 4, 4.35),
      out = [Math.sin(angle), 0, -Math.cos(angle)];
    const curb = lay(batch, top, granite),
      face = lay(batch, [[...top[0], 0], [...top[1], 0], [...top[1], 0.15], [...top[0], 0.15]], granite, out);
    near(Math.abs(curb[1].u - curb[0].u), 6);
    near(face[0].u, curb[0].u);
    near(face[1].u, curb[1].u);
    assert.deepEqual(face.map(({ v }) => v), [0, 0, 1, 1]);
    curb.forEach(({ v }) => near(Math.abs(v), 1));
    near(curb[0].v, -curb[3].v);
  }
});

test("the finish stays cheap and ends before the map view", () => {
  const all = pavementHelpers + pavementShader;
  assert.doesNotMatch(all, /texture|clock|\b(for|while)\s*\(|dFd[xy]|fwidth|discard|uniform|varying/);
  assert.match(pavementShader.trim(), /^if\(vSpan\.w>\.5&&grain<\.3\)\{/);
  const count = (c) => all.split(c).length;
  assert.equal(count("{"), count("}"));
  assert.equal(count("("), count(")"));
  // In the branch for roads, after the fade to the far tone and before the lamps.
  const road = source.slice(source.indexOf("vFacade.z<-4.5"), source.indexOf("vFacade.z<-3.5"));
  assert.match(road, /smoothstep\(\.9,3\.2,grain\)\);\$\{pavementShader\}\s*windowLight=/);
});
