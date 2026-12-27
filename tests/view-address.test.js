import assert from "node:assert/strict";
import { test } from "node:test";
import { readView, writeView } from "#engine/view-address.js";

test("a view survives the address", () => {
  const view = { point: [1.361, 0.312, -0.6], size: 0.35, az: 0.45, el: 0.52 };
  const search = writeView("", view);
  assert.equal(search, "?at=1.361,0.312,-0.6,0.35,25.8,29.8");
  const back = readView(search);
  assert.deepEqual(back.point, view.point);
  assert.equal(back.size, view.size);
  assert(Math.abs(back.az - view.az) < 0.001 && Math.abs(back.el - view.el) < 0.001);
  assert.equal(writeView(search, back), search);
});

test("the view replaces a scene and keeps other settings", () => {
  const view = { point: [0, 0.8, 2], size: 90, az: 7 * Math.PI, el: 0.9 };
  assert.equal(writeView("?scene=courts&x=1&at=1", view), "?x=1&at=0,0.8,2,90,-180,51.6");
  assert.equal(writeView("?scene=courts", null), "?scene=courts");
});

test("a broken address shows nothing", () => {
  for (const at of ["", "1,2,3", "1,2,3,4,5,x", "1,2,3,0,5,40", "1,2,3,4,5,90", "1,,3,4,5,40"])
    assert.equal(readView(`?at=${at}`), null, at);
  assert.equal(readView("?scene=courts"), null);
});
