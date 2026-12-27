// No two playgrounds next to each other look alike, and none is a box of paints.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

const { designs, playground, playgroundProps, playOutline, playStyle } = await import("#engine/playgrounds.js");

/** Remembers every corner that a pen of neighborhood.js would draw, in metres of the plot, with its colour. */
function recorder() {
  const drawn = [];
  const pen = ({ u: x, v: z, turn }) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)],
      at = (u, v) => [x + u * c - v * s, z + u * s + v * c];
    const put = (color, points, lit = false) => points.forEach(([u, v]) => drawn.push({ at: at(u, v), color, lit }));
    const block = (points, from, top, wall, roof = wall, kind) => {
      for (const color of [wall, wall, wall, wall, roof]) put(color, points, kind !== undefined);
    };
    const rect = (u, v, w, d) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [u + (i * w) / 2, v + (j * d) / 2]);
    return {
      flat: (points, h, color) => put(color, points),
      line: (points, width, h, color) => put(color, [...points, ...points]),
      slope: (points, color) => put(color, points.map(([u, , v]) => [u, v])),
      box: (u, v, w, d, from, top, wall, roof, kind) => block(rect(u, v, w, d), from, top, wall, roof, kind),
      prism: (points, from, top, wall, roof) => block(points, from, top, wall, roof),
      bar: (from, to, width, color) => { for (let i = 0; i < 8; i++) put(color, [[from[0], from[2]], [to[0], to[2]]]); },
      roof: (u, v, r, low, top, n, color) => put(color, Array.from({ length: 4 * n }, (_, i) => {
        const t = (i * 2 * Math.PI) / n;
        return [u + r * Math.cos(t), v + r * Math.sin(t)];
      })),
      move: (u, v, more = 0) => pen({ u: at(u, v)[0], v: at(u, v)[1], turn: turn + more }),
    };
  };
  return { drawn, pen: pen({ u: 0, v: 0, turn: 0 }) };
}
/** One place for each design with each of its companions. */
const styles = new Map();
for (let i = 0; i < 30; i++)
  for (let j = 0; j < 30; j++) {
    const style = playStyle(i * 0.6 + 0.3, j * 0.6 + 0.3);
    styles.set(`${style.id} ${style.extra} ${style.accent.getHexString()}`, style);
  }
const SIZES = [[6, 4], [8, 5], [9, 9], [14, 8], [15, 9], [18, 10], [20, 11], [26, 14]];
function draw(style, L, W, compact) {
  const { drawn, pen } = recorder();
  playground(pen, L, W, compact, style);
  const base = drawn.length;
  for (const prop of playgroundProps(pen, L, W, compact, style, true)) prop();
  return { drawn, base };
}

test("next to a playground is always another kind of one", () => {
  for (let x = -5; x < 5; x += 0.13)
    for (let z = -5; z < 5; z += 0.17) {
      const { id } = playStyle(x, z);
      assert.ok(designs.includes(id));
      assert.equal(playStyle(x, z).id, id);
      for (const [u, v] of [[0.35, 0], [0, 0.35], [0.35, 0.35], [0.35, -0.35]]) assert.notEqual(playStyle(x + u, z + v).id, id);
    }
});
test("a playground has one quiet colour beside its sand, wood and steel", () => {
  for (const style of styles.values()) {
    const { drawn } = draw(style, 20, 11, false),
      hues = new Set();
    for (const { color, lit } of drawn) {
      if (lit) continue; // a lantern
      const { h, s, l } = color.getHSL({}, T.SRGBColorSpace),
        strength = s * (1 - Math.abs(2 * l - 1)); // white has none, however pure its hue
      assert.ok(strength < 0.5, `${style.id}: ${color.getHexString()}, ${strength.toFixed(2)}`);
      // What is neither grey nor of the hues from brick to sand.
      if (strength > 0.1 && (h < 0.01 || h > 0.16)) hues.add(color.getHexString());
    }
    assert.ok(hues.size <= 2, `${style.id}: ${[...hues]}`);
  }
});

test("everything stands on its ground, whatever its size", () => {
  for (const style of styles.values())
    for (const [L, W] of SIZES)
      for (const compact of [false, true])
        for (const { at: [u, v] } of draw(style, L, W, compact).drawn)
          assert.ok(Math.abs(u) <= L / 2 + 0.05 && Math.abs(v) <= W / 2 + 0.05, `${style.id} ${style.extra} on ${L} by ${W} m: ${u}, ${v}`);
  for (const style of styles.values())
    for (const compact of [false, true])
      for (const [u, v] of playOutline(style, 20, 11, compact)) assert.ok(Math.abs(u) <= 10 + 1e-9 && Math.abs(v) <= 5.5 + 1e-9);
});

test("each keeps to its share of the vertices", () => {
  for (const style of styles.values()) {
    const pc = draw(style, 20, 11, false),
      phone = draw(style, 20, 11, true);
    assert.ok(pc.drawn.length < 1100, `${style.id} ${style.extra}: ${pc.drawn.length}`);
    assert.ok(phone.base < 420 && phone.drawn.length < 620, `${style.id} ${style.extra}: ${phone.base}, ${phone.drawn.length}`);
  }
});
