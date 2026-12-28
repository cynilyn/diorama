// What complete() puts right by a few metres in the plan of any town, see maker/mends.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { faultsOf } from "#maker/faults.mjs";
import { between, curve, inside, lengthOf, rectangle, toLine } from "#maker/geometry.mjs";
import { aroundLandmarks } from "#maker/landmarks.mjs";
import { alongShore, offBanks, offTall, playgroundsBeside, rowsBeside, sitesAround } from "#maker/mends.mjs";
import { complete, filesOf, layOut } from "#maker/town.mjs";
import { streamOf } from "#maker/water.mjs";
import { plain } from "./examples.mjs";

const told = (plan, words) => faultsOf(complete(plan), layOut(plan)).filter((text) => words.test(text)),
  nothing = Object.fromEntries(["streets", "streams", "sites", "quays", "sea", "shore", "pitches", "playgrounds", "ranges", "parking", "rows", "rail", "underpasses", "flyovers", "holes", "subways", "stations", "areas", "fuel", "tall", "powerLines", "cableCars", "aprons"].map((name) => [name, []])),
  bare = { ...nothing, zoneAt: () => "estate", height: () => 0, size: 400 };

test("a street that ends within the bank of a stream ends before it", () => {
  const stream = { kind: "river", p: [[-200, 0], [200, 0]] },
    { reach } = streamOf(stream),
    street = (p, more) => ({ kind: "minor", p, straight: true, ...more }),
    ends = (...streets) => offBanks({ ...bare, streams: [stream], streets }).streets.map(({ p }) => [p[0], p.at(-1)]);
  const [[from, to]] = ends(street([[40, 120], [40, 60], [40, 4]]));
  assert.deepEqual(from, [40, 120]);
  assert.ok(to[0] === 40 && to[1] >= reach && to[1] < reach + 1, `${to}`);
  assert.deepEqual(ends(street([[40, 4], [40, 60], [40, 120]])), [[to, from]], "whichever end it is");
  const [[start, over]] = ends(street([[40, 120], [40, -3]]));
  assert.deepEqual(start, [40, 120]);
  assert.ok(over[0] === 40 && over[1] <= -reach && over[1] > -reach - 1, `${over}: a bridge ends on the other bank`);
  // What crosses the water, goes on at another street or is a path stays as it is.
  for (const streets of [[street([[40, 120], [40, -120]])], [street([[40, 120], [40, 4]]), street([[40, 4], [40, -100]])], [street([[40, 120], [40, 4]], { kind: "path" })], [street([[40, 15], [40, 4]])]]) {
    const plan = { ...bare, streams: [stream], streets };
    assert.equal(offBanks(plan), plan);
  }
  // A ring has no ends, another street may meet the piece that would go, and a pipe has no banks.
  const ring = street([[60, 9], [120, 60], [60, 120], [0, 60], [60, 9]]),
    fork = [street([[40, 120], [40, 6]]), street([[140, 10], [40, 10]])];
  for (const plan of [{ ...bare, streams: [stream], streets: [ring] }, { ...bare, streams: [{ ...stream, deep: 0 }], streets: [street([[40, 120], [40, 4]])] }]) assert.equal(offBanks(plan), plan);
  assert.deepEqual(offBanks({ ...bare, streams: [stream], streets: fork }).streets[0], fork[0]);
  const cross = [street([[93, 120], [93, 0.5]]), street([[20, 80], [160, -80]])];
  assert.deepEqual(offBanks({ ...bare, streams: [stream], streets: cross }).streets[0], cross[0], "nor one that another crosses there");
  // One that has crossed the water elsewhere is no bridge here, and no bridge leads into a building.
  const back = street([[-100, -120], [-100, 80], [100, 80], [100, 4]]),
    [[, last]] = ends(back);
  assert.ok(last[0] === 100 && last[1] >= reach, `${last}`);
  const blocked = { ...bare, streams: [stream], streets: [street([[40, 120], [40, -3]])], sites: [{ keep: rectangle(40, -reach, 30, 12), buildings: [{ p: rectangle(40, -reach, 20, 8), h: 6, type: 0 }] }] };
  assert.equal(offBanks(blocked), blocked);
  const plan = plain({ streams: [{ kind: "stream", p: [[-200, 60], [200, 60]] }], streets: [...plain().streets, { kind: "minor", p: [[60, -140], [60, 57]] }] });
  assert.deepEqual(told(plan, /within the bank/), []);
});

test("the ground of a site reaches around its buildings, unless they stand far outside or on a street", () => {
  const site = (x) => ({ keep: rectangle(0, 0, 40, 30), buildings: [{ p: rectangle(0, 0, 20, 10), h: 6, type: 1 }, { p: rectangle(x, 0, 10, 10), h: 6, type: 1 }] }),
    mended = (x, streets = []) => sitesAround({ ...bare, streets, sites: [site(x)] }).sites[0];
  const { keep } = mended(18);
  assert.ok(site(18).buildings.every(({ p }) => p.every((q) => inside(keep, q))));
  assert.ok(site(18).keep.every((q) => inside(keep, q) || toLine(keep, q, true).d < 0.01), "none of its own ground is lost");
  assert.deepEqual(mended(12), site(12));
  assert.deepEqual(mended(40), site(40));
  assert.deepEqual(mended(18, [{ kind: "minor", p: [[26, -90], [26, 90]] }]), site(18));
  // Nor does it take the ground of a neighbour, as in the inner corner of an L.
  const corner = { keep: [[-40, -40], [40, -40], [40, -10], [-10, -10], [-10, 40], [-40, 40]], buildings: [{ p: rectangle(30, -20, 24, 10), h: 6, type: 1 }] };
  for (const more of [{ sites: [corner, { keep: rectangle(8, 8, 20, 20), buildings: [{ p: rectangle(8, 8, 10, 10), h: 6, type: 1 }] }] }, { sites: [corner], parking: [rectangle(8, 8, 20, 20)] }])
    assert.equal(sitesAround({ ...bare, ...more }).sites[0], corner);
});

test("a quay a little off its shore lies along it, with its corners", () => {
  const sea = [[-900, 60], [-30, 60], [-30, 20], [40, 20], [40, 60], [900, 60], [900, 900], [-900, 900]],
    laid = (line) => alongShore({ ...bare, sea, quays: [[8, line]] }).quays[0][1];
  assert.deepEqual(laid([[-34, 56], [-35, 15], [36, 16]]), [[-34, 60], [-30, 60], [-30, 20], [36, 20]]);
  assert.deepEqual(laid([[36, 16], [-35, 15], [-34, 56]]), [[36, 20], [-30, 20], [-30, 60], [-34, 60]], "the other way round as well");
  const right = [[-29, 60], [-29, 21], [30, 21]];
  assert.equal(laid(right), right);
  const far = [[-25, 0], [35, 0]];
  assert.equal(laid(far), far, "what lies further off is told as a fault");
});

test("a row of trees leaves out a pitch and the sea, and a short rest of it", () => {
  const laid = (...rows) => rowsBeside({ ...bare, pitches: [[0, 0, "soccer", 40, 20, 0]], sea: [[-200, 100], [200, 100], [200, 200], [-200, 200]], rows }).rows,
    ends = laid([[-60, 0], [60, 0]]).map((p) => p.map(([x]) => Math.round(x)));
  assert.deepEqual(ends, [[-60, -20], [20, 60]]);
  assert.deepEqual(laid([[-60, 0], [15, 0]]).length, 1);
  const most = [[-26, 0], [10, 0]];
  assert.deepEqual(laid(most), [most], "one that would lose most of its trees is told as a fault");
  const shore = [[-200, 100], [200, 100]],
    [inland] = rowsBeside({ ...bare, sea: [...shore, [200, 200], [-200, 200]], shore, rows: [[[-150, 101], [150, 101]]] }).rows;
  assert.ok(inland.length === 2 && inland.every(([, z]) => z < 100 && z > 96) && inland[1][0] - inland[0][0] === 300, "a row at the water stands ashore");
  const wall = { sea: [...shore, [200, 200], [-200, 200]], shore, rows: [[[-20, 103], [20, 103]]], sites: [{ keep: rectangle(0, 94, 60, 11), buildings: [{ p: rectangle(0, 94, 60, 11), h: 6, type: 0 }] }] };
  assert.equal(rowsBeside({ ...bare, ...wall }).rows[0], wall.rows[0], "but not within a house");
  const beside = (p, known) => rowsBeside({ ...bare, ...wall, sites: [{ known, keep: rectangle(0, 90, 60, 20), buildings: [{ p, h: 6, type: 0 }] }] }).rows[0];
  for (const p of [rectangle(0, 90, 60, 14), rectangle(12, 96, 5.5, 8)]) assert.ok(beside(p).every(([x, z]) => z >= 103 || toLine([[x, z], [-x, z]], p[0]).d > 2), "nor right at a wall, nor with one tree in it");
  assert.equal(beside(rectangle(0, 84, 16, 6), ["은사", "hanok"]), wall.rows[0], "nor through the wall of a yard");
  assert.notEqual(beside(rectangle(0, 84, 16, 6)), wall.rows[0]);
  const [yard] = rowsBeside({ ...bare, ...wall, sites: [{ ...wall.sites[0], buildings: [] }], aprons: [rectangle(0, 94, 60, 11)] }).rows;
  assert.ok(yard.every(([, z]) => z < 100), "the yard of one and an apron hold trees");
  assert.deepEqual(rowsBeside({ ...bare, parking: [rectangle(0, 0, 30, 20)], rows: [[[-60, 0], [60, 0]]] }).rows.length, 2, "nor in a car park");
  const [bent] = laid([[-60, 40], [30, 40], [30, 130]]);
  assert.ok(bent.length === 3 && bent[2][1] < 100 && bent[2][1] > 97, "a corner stays");
  const plan = { ...bare, rows: [[[-60, 40], [60, 40]]] };
  assert.equal(rowsBeside(plan), plan);
});

test("a playground on a lane lies beside it", () => {
  const street = { kind: "service", w: 5, p: [[-100, 0], [100, 0]] },
    [q] = playgroundsBeside({ ...bare, streets: [street], playgrounds: [[10, 3]] }).playgrounds;
  assert.ok(between(street.p, rectangle(...q, 12, 12)) >= 3.5 && Math.hypot(q[0] - 10, q[1] - 3) < 12, `${q}`);
  // One that no fault is told of stays, and none is moved onto the railway or a tank.
  const near = { ...bare, streets: [{ kind: "minor", w: 7, p: [[-100, 47], [100, 47]] }], rail: [[-200, 60], [200, 60]], playgrounds: [[60, 53.5]] };
  assert.equal(playgroundsBeside(near), near);
  for (const more of [{ rail: [[-200, 12], [200, 12]] }, { tall: [["tank", 10, 11, 0, 0]] }, { fuel: [[10, 14]] }]) {
    const [o] = playgroundsBeside({ ...bare, streets: [street], playgrounds: [[10, 3]], ...more }).playgrounds;
    assert.ok(o[1] < -9 || Math.abs(o[0] - 10) > 9, `${o}`);
  }
  // Not in another zone, and not on a building.
  const [up] = playgroundsBeside({ ...bare, streets: [street], playgrounds: [[10, 3]], zoneAt: ([, z]) => (z > 4 ? "wood" : "estate") }).playgrounds;
  assert.ok(up[1] < -9);
  for (const more of [{ playgrounds: [[10, 12]] }, { playgrounds: [[10, 3]], sites: [{ keep: rectangle(0, 0, 200, 80), buildings: [] }] }]) {
    const plan = { ...bare, streets: [street], ...more };
    assert.equal(playgroundsBeside(plan), plan);
  }
});

test("an old hall is a temple by its name, or if the plan says so", () => {
  const tagOf = (...known) => filesOf(complete(plain({ sites: [{ known, keep: rectangle(80, 80, 40, 36), buildings: [{ p: rectangle(80, 80, 16, 10), h: 5, type: 0 }] }] }))).known.places[0].why.tag;
  assert.deepEqual(["해조암", "솔바람사", "산사", "숲속 산사", "솔숲 절", "작은 암자", "큰절"].map((name) => tagOf(name, "hanok")), Array(7).fill("temple"));
  assert.deepEqual(["한옥마을", "향교", "은사", "전주객사", "현충사", "군수관사", "한옥기숙사", "마을역사", "한복회사", "충민사", "출판사"].map((name) => tagOf(name, "hanok")), Array(11).fill(undefined));
  assert.equal(tagOf("솔바람사", "hanok", "house"), "house", "a plan can say that one is none");
  assert.equal(tagOf("관음원", "hanok", "temple"), "temple");
  assert.equal(tagOf("민속마을", "hanok", "straw"), "straw");
  assert.equal(tagOf("한빛회사", "civic"), undefined);
});

test("the engine learns which small parks lie around the old tree of a Korean village, and of no other", async () => {
  const { plan } = await import("./towns/islet/plan.mjs"),
    eldersOf = (more) => { const town = complete({ ...plan, ...more }); return filesOf(town, layOut(town)).outdoors.elders; };
  assert.equal(eldersOf({}).length, 1);
  assert.equal(eldersOf({ theme: "european" }), undefined);
  assert.equal(eldersOf({ zoneAt: (q) => (plan.zoneAt(q) === "village" ? "old" : plan.zoneAt(q)) }), undefined);
});

test("a road that ends at a lighthouse ends before it", () => {
  const street = (p, more) => ({ kind: "minor", p, straight: true, ...more }),
    tall = [["lighthouse", 0, 100, 0, 12]],
    ends = (...streets) => offTall({ ...bare, tall, streets }).streets.map(({ p }) => [p[0], p.at(-1)]);
  for (const last of [98, 108]) {
    const [[from, to]] = ends(street([[0, 0], [0, last]]));
    assert.deepEqual(from, [0, 0]);
    assert.ok(to[1] < 97 && to[1] > 88, `${to}`);
    assert.deepEqual(ends(street([[0, last], [0, 0]])), [[to, from]], "whichever end it is");
  }
  // One that goes on far beyond it, passes beside it, leaves the town or is met by another stays, and is told of.
  for (const streets of [[street([[0, 0], [0, 180]])], [street([[12, 0], [12, 104]])], [street([[0, 0], [0, 98]]), street([[0, 98], [90, 98]])], [street([[0, 80], [0, 98]])], [street([[7.5, 0], [7.5, 104]])]]) {
    const plan = { ...bare, tall, streets };
    assert.equal(offTall(plan), plan);
  }
});

test("a path through a church goes around it, and ends before it where there is no way around", () => {
  const ring = rectangle(0, 0, 20, 30),
    church = { kind: "church", x: 0, z: 0, ring },
    led = (paths, more) => aroundLandmarks({ ...bare, ponds: [], paths, landmarks: [church], ...more }).paths,
    clear = (p) => between(curve(p), ring) > 0.8,
    same = (all, told) => all.every((q, i) => q.every((n, k) => Math.abs(n - told[i][k]) < 1e-6));
  for (const p of [[[-60, 2], [60, 2]], [[60, 2], [-60, 2]], [[3, -70], [3, 70]], [[-60, -40], [0, 0], [40, 60]], [[-40, -5], [0, 5], [-40, 12]]]) {
    const all = led([p]);
    assert.equal(all.length, 1);
    assert.ok(same([all[0][0], all[0].at(-1)], [p[0], p.at(-1)]));
    assert.ok(clear(all[0]), `${JSON.stringify(all[0])} meets the church`);
    assert.ok(lengthOf(all[0]) < lengthOf(p) + 45, "the shorter side");
  }
  // The shorter side is taken unless something stands there.
  const beside = [[-60, 10], [60, 10]];
  assert.ok(Math.max(...led([beside])[0].map(([, z]) => z)) > 15);
  const other = led([beside], { sites: [{ keep: rectangle(0, 22, 30, 12), buildings: [] }] })[0];
  assert.ok(Math.min(...other.map(([, z]) => z)) < -15 && clear(other));
  const both = led([beside], { sites: [rectangle(0, 22, 30, 12), rectangle(0, -22, 30, 12)].map((keep) => ({ keep, buildings: [] })) });
  assert.equal(both.length, 2);
  assert.ok(both.every(clear));
  assert.ok(same([both[0][0], both[1].at(-1)], beside));
  // A pond is no way around, and a path that ends close behind the church keeps its end.
  assert.ok(Math.min(...led([beside], { ponds: [{ p: rectangle(0, 34, 40, 34) }] })[0].map(([, z]) => z)) < -15);
  assert.deepEqual(led([[[-60, 0], [17.5, 0]]])[0].at(-1), [17.5, 0]);
  // One that comes back, or leads through it twice, keeps all that lies between.
  for (const p of [[[-12, 0], [60, 0], [60, 60], [-12, 60], [-12, 0]], [[-60, 0], [60, 0], [60, 40], [0, 40], [0, -60]], [[-60, 0], [60, 0], [60, 60], [-60, 60], [-60, 0]]]) {
    const [round, ...more] = led([p]);
    assert.deepEqual(more, []);
    assert.ok(same([round[0], round.at(-1)], [p[0], p.at(-1)]));
    assert.ok(lengthOf(round) > lengthOf(curve(p)) - 15, `${lengthOf(round)} of ${lengthOf(curve(p))} m`);
    assert.ok(!curve(round).some((q) => inside(ring, q)), "through the church");
  }
  // One with sharp turns runs as before where it is not led around, and does not swing into the walls there.
  const turned = [[28.2, -19.9], [20.9, 27.5], [-28.2, 19.9], [-20.9, -27.5]],
    sharp = [[-83.5, -46.1], [51.4, 80.1], [3.3, -89.1], [23.1, -90.4], [51.2, 22.6]],
    all = led([sharp], { landmarks: [{ kind: "church", x: 0, z: 0, ring: turned }] });
  for (const p of all) assert.ok(curve(p).every((q) => !inside(turned, q) || toLine(turned, q, true).d < 0.3), "into the walls beside the way around");
  // Through its gate one may come in.
  for (const paths of [[[[-60, 0], [0, 0]]], [[[-60, 40], [60, 40]]]]) {
    const plan = { ...bare, ponds: [], paths, landmarks: [church] };
    assert.equal(aroundLandmarks(plan), plan);
  }
});

test("a railway in a list of its own is the same railway, and two are not", () => {
  const rail = [[-200, 150], [200, 150]];
  assert.deepEqual(complete(plain({ rail: [rail] })).rail, complete(plain({ rail })).rail);
  assert.throws(() => complete(plain({ rail: [rail, rail] })), /one railway/);
});
