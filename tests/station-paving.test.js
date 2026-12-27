// The painted pavement around the station entrances, and how low they sit on it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 };
    const context = new Proxy(
      { canvas },
      { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) },
    );
    canvas.getContext = () => context;
    return canvas;
  },
};
const { paintStationPaving } = await import("#engine/station-paving.js");

/** A context that counts calls and notes the state that a caller could notice. */
function recorder() {
  const calls = { save: 0, restore: 0, fill: 0, stroke: 0, clip: 0, lineTo: 0 };
  const ctx = { beginPath() {}, closePath() {}, moveTo() {} };
  for (const name of Object.keys(calls))
    ctx[name] = (...args) => {
      calls[name]++;
      if (name === "lineTo") assert(args.length === 2 && args.every(Number.isFinite));
    };
  return { ctx, calls };
}
test("tiles without a station paint nothing", () => {
  const { ctx, calls } = recorder();
  paintStationPaving(ctx, [10, 10, 12, 9]);
  assert(Object.values(calls).every((n) => n === 0));
});

test("the ground is painted after the buildings' shade and before the roads", () => {
  const source = readFileSync(new URL("../skills/town-diorama/engine/region.js", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("\nfunction paint("), source.indexOf("\nfunction texture("));
  const order = [
    "paintContactShade(ctx, ",
    "paintPlazas(ctx, ",
    "if (detailed) paintStationPaving(",
    "const roads = map.roads.filter(",
    "for (const list of [streets, roads", // the loop that paints them
  ].map((text) => body.indexOf(text));
  assert(order.every((n) => n > 0), `${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});
