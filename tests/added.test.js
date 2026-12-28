// The last step of a town: the trees, cars and people that the engine adds keep off what lies there.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { helpers, names } from "./examples.mjs";

/** Villages without car parks, and with fewer cars. */
const quiet = ["fellenbruck", "markenau", "portolume"];
const drawn = (...args) => promisify(execFile)(process.execPath, [fileURLToPath(new URL("added.mjs", import.meta.url)), ...args]).then(({ stdout }) => JSON.parse(stdout));
test("nothing that the engine adds lies where it cannot", { concurrency: true }, async (t) => {
  await Promise.all([...names, ...helpers].map((name) => t.test(name, async () => {
    const { touched, bays, stands, bridges, beside, clear, houses, parts, all, seen, found: { "car on parking": parked = [], ...wrong } } = await drawn(name);
    assert.equal(parts, all, "every part was looked at");
    const few = ["islet", "gruenwyl", "portolume", "dapgol", "klosterau", "muehlau"].includes(name); // a fishing village with one short street, one in the mountains, one whose lanes are narrow and one of farmers
    assert.ok(seen.tree > 40 && seen.car >= (few ? 3 : quiet.includes(name) ? 21 : 41) && seen.person > (few ? 2 : 12) && seen.way > 1000, JSON.stringify(seen));
    if (![...helpers, ...quiet].includes(name)) {
      assert.ok(bays > 5 && stands > 1, `${bays} pairs of bays, ${stands} things at barriers`);
      assert.ok(parked.length > 5, "cars stand in the car parks, so that the record is asked at all");
    }
    assert.deepEqual(wrong, {});
    // The lanterns of a lane stand on the pavement on which people walk. Korean lanes have no lamps there.
    if (quiet.includes(name)) assert.deepEqual(touched, [], "somebody walks through a lantern");
    // Nobody who is 0.6 m wide touches a parapet, a railing or a post of a bridge.
    if (bridges || !(few || name === "markenau")) assert.ok(beside.walkers > 1000 && beside.friends > 300 && beside.least > 0.3, JSON.stringify(beside));
    // No house stands on a pavement, but for half a step of the grid on which it finds its room (STEP in lots.mjs), and
    // what does leaves room to pass.
    assert.ok(houses > -0.26, `${houses} m`);
    for (const [kind, { trunk = [9], post = [9], goods = [9], shelter = [9] }] of Object.entries(clear)) {
      const main = kind === "secondary" || kind === "primary";
      assert.ok(trunk[0] >= (main ? 2 : 1.5) && post[0] >= (main ? 2 : 1), `${kind}: ${trunk}, ${post}`);
      assert.ok(shelter[0] >= (main ? 1.3 : 0.75), `${kind}: a bus shelter leaves ${shelter[0]} m at ${shelter.slice(1)}`);
      assert.ok(goods[0] >= 0.85, `${kind}: goods of a shop leave ${goods[0]} m at ${goods.slice(1)}`);
    }
  })));
});
test("nobody walks through a lantern on a phone either", async () => {
  const { touched, seen } = await drawn("fellenbruck", "phone");
  assert.ok(seen.way > 1000);
  assert.deepEqual(touched, []);
});
test("a phone draws every pocket park as well, with few triangles", async () => {
  const { pocket, found } = await drawn("bridges", "phone");
  assert.deepEqual(Object.keys(found).filter((what) => /pocket|corner/.test(what)), []);
  // Part of a town may have four of them within the 4200 vertices that they share.
  assert.ok(pocket > 0 && pocket < 1050, `${pocket} vertices`);
});
