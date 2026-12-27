// Holds what korean-streets.js puts on and beside the streets of an example town against its map. A town needs a
// process of its own, see lane-poles.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { drawn } from "./lane-poles.mjs";

const UNIT = 150,
  KINDS = ["post", "clothes", "cabinet", "banners", "sign"];
/** Metres from a place to the middle of a road. */
const off = ({ p }, x, z) => Math.min(...p.slice(1).map((b, i) => {
  const a = p[i],
    [dx, dz] = [b[0] - a[0], b[1] - a[1]],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) * UNIT;
}));

export async function hold(name, { schools }) {
  const { map, nears } = await drawn(name),
    { regionGround: ground } = await import("#engine/region.js"),
    { addPaint } = await import("#engine/korean-streets.js"),
    { patches, humps } = map.koreanStreets,
    say = ({ x, z }) => `${Math.round(x * UNIT)}, ${Math.round(z * UNIT)}`,
    streets = map.roads.filter(({ kind }) => !["path", "rail"].includes(kind)),
    inside = ({ p }, x, z) => p.reduce((odd, [a, b], i) => {
      const [c, d] = p.at(i - 1);
      return b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a ? !odd : odd;
    }, false);

  test(`${name}: the street of a school is red on both sides of its gate, and lanes have humps`, () => {
    assert.ok(patches.length >= schools, `${patches.length} red grounds`);
    assert.ok(humps.length > 8, `${humps.length} humps`);
    for (const o of humps) {
      assert.equal(o.seg.kind, "minor", say(o));
      const others = streets.filter((road) => road !== o.seg.road && off(road, o.x, o.z) < road.w / 2 + 8);
      assert.deepEqual(others.map(({ kind }) => kind), [], `a hump in the mouth of another street at ${say(o)}`);
    }
  });
  test(`${name}: paint lies within its street and faces up`, () => {
    for (const compact of [false, true]) {
      const at = [], index = [];
      for (const one of [...patches.map((o) => ({ patches: [o], humps: [] })), ...humps.map((o) => ({ patches: [], humps: [o] }))]) {
        const [{ seg, x, z }] = [...one.patches, ...one.humps],
          batch = { index: [], push: (...v) => at.push(v) - 1 },
          from = at.length;
        addPaint(batch, one, { unit: UNIT, ground, compact, here: () => true });
        assert.ok(batch.index.length > 6, "nothing painted");
        for (const [u, y, v] of at.slice(from)) {
          assert.ok(Math.abs((v - z) * seg.ux - (u - x) * seg.uz) * UNIT < seg.w / 2 - 0.2, `paint beyond the kerb at ${say({ x, z })}`);
          assert.ok(y > ground(u, v) + 0.0005, "paint in the ground");
        }
        index.push(...batch.index);
      }
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = index.slice(i, i + 3).map((n) => at[n]);
        assert.ok((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > -1e-9, "paint that faces down");
      }
    }
  });
  test(`${name}: what stands beside the streets is on no carriageway and in no house`, () => {
    const things = nears.flatMap(({ userData }) => userData.goods.filter(({ kind }) => KINDS.includes(kind)));
    for (const kind of ["post", "clothes", "cabinet", "sign"]) assert.ok(things.some((o) => o.kind === kind), `no ${kind}`);
    const boxes = nears.flatMap(({ userData }) => userData.goods.filter(({ kind }, i, all) => kind === "post" && all[i - 1]?.kind === "post" && all[i + 1]?.kind === "post"));
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) * UNIT > 40, `two letter boxes at ${say(a)}`);
    for (const o of things) {
      for (const road of streets) assert.ok(road.bridge || off(road, o.x, o.z) > road.w / 2 + 0.1, `a ${o.kind} on a street at ${say(o)}`);
      assert.ok(!map.buildings.some((b) => inside(b, o.x, o.z)), `a ${o.kind} in a house at ${say(o)}`);
    }
  });
  test(`${name}: the words on signs and banners face whoever reads them`, () => {
    let seen = 0;
    for (const { userData: { writing } } of nears) {
      if (!writing) continue;
      const { position: p, normal: n } = writing.geometry.attributes,
        index = writing.geometry.index.array,
        q = (i) => [p.getX(i), p.getY(i), p.getZ(i)];
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [...index.slice(i, i + 3)].map(q),
          [u, v] = [b, c].map((o) => o.map((m, k) => m - a[k])),
          face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
          k = index[i];
        assert.ok(face[0] * n.getX(k) + face[1] * n.getY(k) + face[2] * n.getZ(k) > -1e-12, "a board that shows its back");
        seen++;
      }
    }
    assert.ok(seen > 100);
  });
}
