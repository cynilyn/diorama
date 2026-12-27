// The small station that stands wherever a plan tells one: its side, its ground, and what is in its way.
import assert from "node:assert/strict";
import test from "node:test";
import { station } from "#engine/small-station.js";
import { faultsOf } from "#maker/faults.mjs";
import { curve, inside, rectangle, toLine } from "#maker/geometry.mjs";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { plain } from "./examples.mjs";

const rail = [[-250, 24], [-100, 6], [0, 0], [100, -14], [250, -24]],
  street = (z, more = {}) => ({ kind: "secondary", w: 10, p: [[-250, z], [250, z]], ...more }),
  town = (more = {}) => plain({ size: 500, rail, stations: [{ name: "빈터", x: 0, z: 0 }], streets: [street(-110), street(110)], ...more }),
  told = (more) => {
    const plan = town(more);
    return faultsOf(complete(plan), layOut(plan)).filter((text) => /station/.test(text));
  };

test("a station stands along its line, on a straight and level piece of it", () => {
  const plan = complete(town({ height: ([x, z]) => 20 + x * 0.03 + z * 0.04 })),
    [{ x, z, turn, ground }] = plan.stations,
    line = curve(plan.rail),
    u = [Math.cos(turn), -Math.sin(turn)];
  for (const s of [-65, -30, 0, 30, 65]) assert.ok(toLine(line, [x + u[0] * s, z + u[1] * s]).d < 0.2, `${s} m along it`);
  const heights = ground.map(plan.height);
  assert.ok(Math.max(...heights) - Math.min(...heights) < 0.01);
  assert.ok(Math.abs(plan.height([-240, 200]) - (20 - 7.2 + 8)) < 1e-9, "far from it the ground stays as it was");
  assert.deepEqual(told({ height: ([x, z]) => 20 + x * 0.03 + z * 0.04 }), []);
  const again = complete(plan);
  assert.deepEqual([again.stations, again.sites, again.rail], [plan.stations, plan.sites, plan.rail]);
});

test("its house stands on the side that has room, or that the plan keeps free", () => {
  const side = (more) => Math.sign(complete(town(more)).stations[0].ground.reduce((sum, [, z]) => sum + z, 0));
  assert.equal(side({}), 1);
  assert.equal(side({ parking: [rectangle(0, 45, 40, 30)] }), -1);
  assert.equal(side({ sites: [{ keep: rectangle(0, -40, 100, 40) }] }), -1);
});

test("a street leads up to it, one through it is sent back, and no house stands on its ground", () => {
  const plan = town({ streets: [street(-110), street(110), { kind: "minor", p: [[0, 110], [0, 4]], straight: true }] }),
    laid = layOut(plan),
    all = complete(plan),
    [{ ground }] = all.stations;
  assert.ok(Math.abs(toLine(ground, all.streets.at(-1).p.at(-1), true).d) < 1.1);
  assert.deepEqual(faultsOf(all, laid).filter((text) => /station|without meeting/.test(text)), []);
  assert.ok(laid.buildings.length > 50 && !laid.buildings.some(({ p }) => p.some((q) => inside(ground, q))));
  const [fault, ...more] = told({ streets: [street(-110), street(110), street(30), street(-30)] });
  assert.match(fault, /has no room.*secondary street/);
  assert.equal(more.length, 0);
});

test("a station at the end of a line, in a bend, by the sea or beside another one", () => {
  const end = complete(town({ rail: [[-250, 0], [60, 0]], stations: [{ name: "종점", x: 55, z: 0 }] })).stations[0];
  assert.ok(Math.abs(end.x - -9) < 1, `track on both sides, ${end.x}`);
  assert.match(told({ rail: [[-250, -80], [0, 40], [250, -80]], stations: [{ name: "굽이", x: 0, z: 40 }] }).join(), /bends by \d+ m/);
  assert.match(told({ stations: [{ name: "가", x: -60, z: 3 }, { name: "나", x: 50, z: -7 }] }).join(), /나 .*the station 가 is in the way/);
  const sea = [[-250, 70], [250, 70], [250, 250], [-250, 250]],
    [{ ground }] = complete(town({ rail: [[-250, 0], [250, 0]], streets: [street(-110)], sea, shore: sea.slice(0, 2), height: ([, z]) => Math.max(0, (70 - z) * 0.05) })).stations;
  assert.ok(Math.min(...ground.map(([, z]) => z)) < -50, "its house stands inland");
});

test("a model of the town's own keeps its ground as the plan tells it", () => {
  const plan = town({ stations: [{ name: "빈터", x: 0, z: 0, own: true }] }),
    all = complete(plan);
  assert.equal(all.sites.length, 0);
  assert.deepEqual(all.rail, rail);
  assert.ok(Number.isFinite(filesOf(plan).region.stations[0].turn));
});

test("a turned station is the same one, turned around its place", () => {
  const record = (turn) => {
      const list = [],
        note = (kind) => (x, y, z, ...rest) => list.push({ kind, x, y, z, rest });
      station("가", [0, 0], turn).draw({ ...Object.fromEntries(["box", "beam", "paving", "roof", "cylinder", "sign", "tree", "shrub", "person", "car"].map((kind) => [kind, note(kind)])), ridge: (points) => points.forEach((q) => note("ridge")(...q)) });
      return list;
    },
    [a, b] = [record(0), record(Math.PI / 2)];
  assert.equal(a.length, b.length);
  a.forEach((o, i) => {
    assert.ok(Math.abs(b[i].x - o.z) < 1e-9 && Math.abs(b[i].z + o.x) < 1e-9 && b[i].y === o.y, `${o.kind} ${i}`);
    if (o.kind === "box") assert.ok(Math.abs(b[i].rest[4] - (o.rest[4] ?? 0) - Math.PI / 2) < 1e-9);
    if (o.kind === "sign") assert.ok(o.rest[2] === b[i].rest[2] && Math.abs(b[i].rest[3] - (o.rest[3] ?? 0) - Math.PI / 2) < 1e-9);
  });
  const { box } = station("가", [0, 0], Math.PI / 2);
  assert.deepEqual(box.map((n) => Math.round(n * 150 * 10) / 10), [-11.5, 56, -69, 69]);
});

test("a name that ends in 역 gets no second one", () => {
  const signs = (name) => {
    const list = [],
      b = new Proxy({}, { get: (_, kind) => (...rest) => kind === "sign" && list.push(rest[5]) });
    station(name, [0, 0]).draw(b);
    return list;
  };
  assert.deepEqual(signs("쇳골역"), signs("쇳골"));
  assert.ok(signs("쇳골").includes("쇳골역"));
});

test("the shore stays where it is beside a station, and a station without a name gets one", () => {
  const sea = [[-250, 110], [250, 110], [250, 250], [-250, 250]],
    plan = complete(town({ rail: [[-250, 50], [250, 50]], stations: [{ x: 0, z: 50 }], streets: [street(-110)], sea, shore: [[-250, 110], [250, 110]], height: ([, z]) => Math.max(0, (110 - z) * 0.1) }));
  assert.ok(plan.height([0, 107]) < 0.6 && plan.height([0, 50]) > 3, `${plan.height([0, 107])}`);
  assert.equal(plan.stations[0].name, "역");
});

test("its house stands where a street leads, and it is told if none does", () => {
  const middleOf = ({ ground }) => [0, 1].map((k) => ground.reduce((sum, q) => sum + q[k], 0) / 4),
    level = { rail: [[-250, 60], [250, 60]], stations: [{ name: "빈터", x: 0, z: 60 }] };
  // The only street is on the side that comes second otherwise.
  assert.ok(middleOf(complete(town({ ...level, streets: [street(-50)] })).stations[0])[1] < 60);
  assert.ok(middleOf(complete(town({ ...level, streets: [street(170)] })).stations[0])[1] > 60);
  // One that leads up to the railway itself.
  const across = town({ rail: [[60, -250], [60, 250]], stations: [{ name: "빈터", x: 60, z: 0 }], streets: [{ kind: "minor", p: [[-250, 10], [60, 10]] }] });
  assert.ok(middleOf(complete(across).stations[0])[0] < 60);
  assert.deepEqual(told(across), []);
  // The town is on one side, however far, and the house turns to it.
  const far = town({ ...level, streets: [street(-190)] });
  assert.match(told(far).join(), /no street comes within 60 m/);
  assert.ok(middleOf(complete(far).stations[0])[1] < 60);
});
