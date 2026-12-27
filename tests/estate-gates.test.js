import test from "node:test";
import assert from "node:assert/strict";
import { drawGate, GATE_CAP, legOf, WING } from "#engine/estate-gates.js";

/** Records what a gate is made of, in metres: u across the drive, v into the estate. */
function pen() {
  const boxes = [],
    bars = [];
  return {
    boxes, bars,
    box: (u, v, w, d, from, top) => boxes.push({ u, v, w, d, from, top }),
    bar: (from, to, width) => bars.push({ from, to, width }),
  };
}
const verticesOf = ({ boxes, bars }) => boxes.length * 20 + bars.length * 16;

test("nothing of a gate stands on the drive below its headroom", () => {
  for (const w of [4, 6, 7])
    for (const booth of [-1, 0, 1]) {
      const p = pen();
      drawGate(p, { w, foot: -2, booth, wings: [true, true] }, false);
      for (const { u, w: wide, top, from } of p.boxes)
        if (Math.abs(u) - wide / 2 < w / 2) assert.ok(from >= 6, `${u} from ${from} to ${top}`);
      // The barriers reach over their own lane only, and one of them is up.
      assert.equal(p.bars.length, 6);
      const tips = p.bars.map(({ to }) => to[1]);
      assert.ok(Math.max(...tips) > 3 && Math.min(...tips) < 1.2);
    }
});

test("walls begin beside the portal and its booth, and appear only where they fit", () => {
  const w = 6;
  const with_ = pen(),
    without = pen();
  drawGate(with_, { w, foot: -2, booth: 1, wings: [true, true] }, false);
  drawGate(without, { w, foot: -2, booth: 1, wings: [false, false] }, false);
  const walls = with_.boxes.slice(without.boxes.length);
  assert.equal(walls.length, 4);
  for (const { u, w: long } of walls) {
    assert.ok(long <= WING.length);
    const near = Math.abs(u) - long / 2;
    assert.ok(near > legOf(w) + (u > 0 ? 2.7 + 1.35 : 0.5), `${near}`);
  }
});

test("a phone gets the portal alone, and a chunk has room for many gates", () => {
  const full = pen(),
    plain = pen();
  const gate = { w: 6, foot: -2, booth: 1, wings: [true, true] };
  drawGate(full, gate, false);
  drawGate(plain, gate, true);
  assert.equal(plain.boxes.length, 4);
  assert.ok(GATE_CAP.desktop / verticesOf(full) >= 12, `${verticesOf(full)} vertices`);
  assert.ok(GATE_CAP.compact / verticesOf(plain) >= 12);
});
