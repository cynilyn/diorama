// The signs of shops: words, places on the wall, and the picture they share.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";

globalThis.document = {
  createElement() {
    const canvas = { width: 0, height: 0 },
      context = new Proxy({ canvas }, { get: (own, key) => own[key] ?? (() => ({ addColorStop() {} })) });
    canvas.getContext = () => context;
    return canvas;
  },
};
const { regionGround: ground, loadRegion } = await import("#engine/region.js");
const { createFacades } = await import("#engine/region-facades.js");
const { FAMILY, familyGrid, storeyOf, withFamily } = await import("#engine/building-types.js");
const { createRoadIndex, planSpecialtyShops, shopTypes } = await import("#engine/specialty-shops.js");
const { createTrades, drawWords, planSigns, signMaterial, signsMesh } = await import("#engine/shop-signs.js");
const { within } = await import("#engine/known-places.js");
const { boardFaces } = await import("#engine/sign-board.js");
const { iconOf, icons } = await import("#engine/sign-icons.js");
const { boards, glassInks, glassOf, glassWords, round, specialty, street, underOf, upright, upstairs, usual } = await import("#engine/sign-words.js");

const western = await import("#engine/european-words.js");

const UNIT = 150,
  VERTICAL = 1.65 / UNIT,
  map = loadRegion(),
  facades = createFacades({ ground, unit: UNIT, vertical: VERTICAL });
facades.classify(map);
const paved = createRoadIndex(map.roads, UNIT),
  shops = planSpecialtyShops(map.buildings, { paved }).map((site) => ({ ...site, open: true })),
  signs = facades.signsOf(map.buildings, shops, createTrades(map, UNIT), false);
const at = ({ a, ux, uz, nx, nz, s }, along, out) => [a[0] + ((s + along) * ux + out * nx) / UNIT, a[1] + ((s + along) * uz + out * nz) / UNIT];

test("every shop front has a word for its trade, and nobody a name", () => {
  assert(signs.length > 40, `${signs.length} signs`);
  const all = new Set([...Object.values(street).flat(), ...upstairs, ...upright, ...specialty]);
  for (const { word, pole, glass } of signs) assert(pole || (glass ? glassWords.includes(word) : all.has(word)), word);
  for (const word of all) assert.match(word, /^[가-힣]{2,5}$/, "one plain Korean word");
  assert.equal(specialty.length, shopTypes.length);
  for (const [word, list] of Object.entries(usual)) assert(all.has(word) && list.every((k) => boards[k]), word);
});

test("a shop by the water sells what the water gives, also far from the corners of its quay", () => {
  const m = (list) => list.map(([x, z]) => [x / UNIT, z / UNIT]),
    trade = createTrades({ quays: [{ p: m([[0, 0], [300, 0]]) }], areas: [{ kind: "sand", rings: [m([[600, 0], [900, 0], [900, 40], [600, 40]])], box: [4, 6, 0, 0.3] }] }, UNIT);
  for (const [x, z, word] of [[15, 15, "water"], [150, 15, "water"], [150, 80, "common"], [-80, 0, "common"], [750, -30, "water"], [450, 0, "common"]]) assert.equal(trade(x / UNIT, z / UNIT), word, `${x}, ${z}`);
});

test("signs hang on walls: within their length, above heads and below the roof", () => {
  for (const { s, y, wide, tall, length, upright: up, pole, glass, foot } of signs) {
    if (!up) assert(s - wide / 2 > -0.01 && s + wide / 2 < length + 0.01, `${s} ± ${wide / 2} of ${length}`);
    assert(s > 0 && s < length);
    if (!pole && !glass) assert(y - tall / 2 > 2.2, `${y - tall / 2} m above the pavement`);
    assert(Number.isFinite(foot));
  }
});

test("a sign faces a street and never the wall of a neighbour", () => {
  const quay = (x, z) => map.quays.some(({ apron }) => within(apron, x, z));
  let near = 0,
    byWater = 0,
    covered = 0;
  for (const sign of signs) {
    const outs = Array.from({ length: 14 }, (_, k) => at(sign, sign.length / 2 - sign.s, k + 1)),
      road = outs.findIndex(([x, z]) => paved(x, z, x, z) || quay(x, z));
    if (road >= 0 && quay(...outs[road])) byWater++;
    if (road >= 0) near++;
    for (const [x, z] of outs.slice(0, Math.max(1, road - 1)))
      for (const b of map.buildings)
        if (x > b.box[0] && x < b.box[1] && z > b.box[2] && z < b.box[3] && within(b.p, x, z)) covered++;
  }
  assert.equal(covered, 0);
  if (map.quays.length) assert(byWater > 20, `${byWater} on the quay`);
  // Those of specialty shops have their own rule.
  assert(near / signs.length > 0.9, `${near} of ${signs.length}`);
});

test("boards on one wall do not cover each other", () => {
  const walls = Map.groupBy(signs.filter((o) => !o.upright), ({ a, ux, uz }) => [a, ux, uz].join());
  let pairs = 0;
  for (const list of walls.values())
    list.forEach((p, i) => list.slice(i + 1).forEach((q) => {
      pairs++;
      const apart = Math.max(Math.abs(p.s - q.s) - (p.wide + q.wide) / 2, Math.abs(p.y - q.y) - (p.tall + q.tall) / 2);
      assert(apart > -0.01, `${p.word} and ${q.word}: ${apart}`);
    }));
  assert(pairs > 50, `${pairs} pairs`);
});

test("a band runs around the corner of a building, with one board and no gap", () => {
  const halves = signs.filter((o) => o.band && o.turn > 0);
  assert(halves.length > 8, `${halves.length} corners`);
  for (const one of halves) {
    const corner = at(one, one.length - one.s, 0),
      other = signs.find((o) => o.band && o.turn < 0 && Math.hypot(o.a[0] - corner[0], o.a[1] - corner[1]) * UNIT < 0.01);
    assert(other, "the other half");
    assert.equal(one.board, other.board);
    const [p, q] = [at(one, one.wide / 2 + one.turn, 0.16), at(other, other.turn - other.wide / 2, 0.16)];
    const high = (o) => o.foot / VERTICAL + o.y;
    assert(Math.abs(high(one) - high(other)) < 0.01, `${high(one) - high(other)} m higher`);
    assert(Math.hypot(p[0] - q[0], p[1] - q[1]) * UNIT < 0.02, `${Math.hypot(p[0] - q[0], p[1] - q[1]) * UNIT} m apart`);
    assert(!signs.some((o) => o.upright && !o.round && !o.pole && o.a === one.a && Math.abs(o.s - one.s) < one.wide / 2), "nothing sticks out of it");
  }
});

test("the storeys of shops are those of the shader", () => {
  const shown = [...familyGrid.replace(/\/\/.*/g, "").matchAll(/size=vec2\((?:[^()]*),(\d*\.?\d*)\)/g)].map(([, y]) => Number(y));
  for (const family of Object.values(FAMILY).filter(Boolean)) assert(shown.includes(storeyOf({ type: 0, style: withFamily(0, family) })), `family ${family}`);
});

test("the picture has room for all words, apart from each other", () => {
  const { canvas, places } = drawWords(60, [...glassWords, "아주 긴 이름의 문화예술회관 별관", "역"]);
  assert(canvas.width <= 1024 && canvas.height <= 4096, `${canvas.width} x ${canvas.height}`);
  const few = drawWords(36).canvas; // that of phones
  assert(few.width <= 1024 && few.height <= 2048, `${few.width} x ${few.height}`);
  const list = [...places.values()];
  for (const [u0, v0, u1, v1, aspect] of list) assert(u0 > 0 && v0 > 0 && u1 < 1 && v1 < 1 && aspect > 0);
  list.forEach((p, i) => list.slice(i + 1).forEach((q) => assert(p[2] <= q[0] || q[2] <= p[0] || p[3] <= q[1] || q[3] <= p[1])));
});

test("words read from left to right for whoever stands before them", () => {
  const material = signMaterial({ value: 0 }, false),
    mesh = signsMesh(signs, material, { unit: UNIT, vertical: VERTICAL }),
    { position, normal, uv } = mesh.geometry.attributes,
    [p, n, up, right] = [0, 1, 2, 3].map(() => new T.Vector3());
  let words = 0;
  for (let i = 0; i < position.count; i += 4) {
    n.fromBufferAttribute(normal, i);
    const corner = (k) => new T.Vector3().fromBufferAttribute(position, i + k);
    p.subVectors(corner(1), corner(0));
    up.subVectors(corner(3), corner(0));
    assert(right.crossVectors(p, up).dot(n) > 0, "a face looks out of its board");
    if (uv.getX(i) === uv.getX(i + 1)) continue;
    words++;
    right.crossVectors(new T.Vector3(0, 1, 0), n);
    assert(p.dot(right) > 0 && uv.getX(i + 1) > uv.getX(i) && up.y > 0 && uv.getY(i + 3) > uv.getY(i));
  }
  assert(words >= signs.length);
  assert(position.count < signs.length * 42, `${position.count} corners for ${signs.length} signs`);
});

test("round lamps hang between shops, apart from everything else that sticks out, and most of them at a market", () => {
  const lamps = signs.filter((o) => o.round);
  assert(lamps.length > 5, `${lamps.length}`);
  for (const lamp of lamps) {
    assert([...lamp.word].length <= round.most && lamp.upright, lamp.word);
    for (const o of signs) if (o !== lamp && o.upright && o.a === lamp.a && o.ux === lamp.ux && o.uz === lamp.uz) assert(Math.abs(o.s - lamp.s) >= 1, `${lamp.word}: ${o.word}`);
  }
  const share = (trade) => {
    const all = Array.from({ length: 200 }, (_, i) => planSigns({ x: i * 0.37, z: i * 0.11, metres: 12, ground: 4, storey: 3.2, floors: 2, sides: [{ length: 24, faces: true, units: 4 }] }, trade)).flat();
    return all.filter((o) => o.round).length / all.filter((o) => !o.upright && !o.glass && o.y < 4).length;
  };
  assert(share("market") > 0.4 && share("common") < 0.2 && share("works") === 0, ["market", "common", "works"].map(share).join());
  // Green and white in a circle would recall a brand.
  const green = (hex) => { const [r, g, blue] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); return g > r + 8 && g >= blue; };
  assert(round.looks.every(({ board, ink }) => !green(board) && !green(ink)));
  // A single storey has no wall for one above its board.
  assert(planSigns({ x: 1, z: 1, metres: 4.6, ground: 4, storey: 3.2, floors: 0, sides: [{ length: 24, faces: true, units: 4 }] }, "market").every((o) => !o.round));
});

test("the glass of a shop tells what there is, in letters without a board", () => {
  const glass = signs.filter((o) => o.glass),
    trades = Object.values(street).flat();
  assert(glass.length > 40, `${glass.length}`);
  for (const word of glassWords) assert.match(word, /^[가-힣]{2,4}$/, "one plain Korean word");
  for (const [trade, list] of Object.entries(glassOf)) assert((trades.includes(trade) || specialty.includes(trade)) && list.length > 1 && list.length < 4, trade);
  for (const o of glass) {
    assert(o.y - o.tall / 2 > 1.2 && o.y + o.tall / 2 < 2, "below the awning and above the goods");
    const own = signs.find((q) => !q.glass && !q.upright && q.a === o.a && q.ux === o.ux && q.uz === o.uz && Math.abs(q.s - o.s) < 1.8 && q.y > 2 && glassOf[q.word]?.includes(o.word));
    assert(own, `${o.word} belongs to the shop above it`);
    const [first, next] = glassOf[own.word];
    const after = o.word === first && glass.find((q) => q.a === o.a && q.ux === o.ux && q.uz === o.uz && q.word === next && Math.abs(q.s - own.s) < 1.8);
    if (after) assert(after.s < o.s, `${first} is to the left of ${next}`);
  }
  const { ink, shine, position } = signsMesh(glass.slice(0, 5), signMaterial({ value: 0 }, false), { unit: UNIT, vertical: VERTICAL }).geometry.attributes;
  assert.equal(position.count, 20, "four corners for a word");
  assert(glassInks.length > 2 && ink.count === 20);
  for (let i = 0; i < 20; i++) assert.equal(shine.getX(i), -1, "the shader leaves out what is no letter");
  assert(planSigns({ x: 1, z: 1, metres: 12, ground: 4, storey: 3.2, floors: 2, sides: [{ length: 24, faces: true, units: 4 }] }, "common", new Map(), true).every((o) => !o.glass), "none on phones");
});

test("the same signs come back, and phones get fewer", () => {
  const trade = createTrades(map, UNIT);
  assert.deepEqual(facades.signsOf(map.buildings, shops, trade, false), signs);
  const few = facades.signsOf(map.buildings, shops, trade, true);
  assert(few.length > 20 && few.length < signs.length);
});

test("a sign has its picture, and what stands on a board stays on it", () => {
  const all = new Set([...Object.values(street).flat(), ...upstairs, ...upright, ...specialty]);
  for (const [word, icon] of Object.entries(iconOf)) assert(all.has(word) || western.words.includes(word) || Object.entries(western.italian).some(([german, italian]) => italian === word && western.words.includes(german)), word), assert(icons[icon], icon);
  assert([...all].filter((word) => iconOf[word]).length > all.size * 0.85, "nearly every trade has one");
  for (const [name, list] of Object.entries(icons)) for (const [kind, ...o] of list) {
    assert(["fill", "cut", "disc", "dent", "line", "score", "ring"].includes(kind), name);
    const points = Array.isArray(o[0]) ? o[0] : [[o[0], o[1]]];
    for (const [u, v] of points) assert(u >= 0 && u <= 24 && v >= 0 && v <= 24, `${name}: ${u}, ${v}`);
  }
  for (const word of Object.keys(underOf)) assert(upstairs.includes(word), word);
  const { places } = signMaterial({ value: 0 }, false).userData;
  for (const make of ["box", "raised", "lamps"]) for (const compact of [false, true]) for (const wide of [2, 3.1, 6]) for (const word of ["약국", "영어학원", "부동산"]) for (const s of [1, 2.3, 7.1]) {
    const faces = boardFaces({ s, y: 4, wide, tall: 0.94, word, lip: 0.16, make }, places, { rise: 1.65, compact });
    assert(faces.some(({ place }) => place === places.get(word)));
    assert(faces.length < 14 && (!compact || faces.length < 5), `${faces.length} faces`);
    for (const f of faces) {
      assert(f.l > -wide / 2 - 1e-6 && f.r < wide / 2 + 1e-6 && f.l < f.r && f.y0 > 3.53 - 1e-6 && f.y1 < 4.47 + 1e-6 && f.y0 < f.y1, `${word} on ${wide} m: ${JSON.stringify(f)}`);
      assert(f.out >= 0.16 && f.out < 0.31);
    }
    // A long word on a short board has no room for a picture.
    const icon = places.get(`#${iconOf[word]}`);
    if (word === "영어학원" && wide < 4) assert(!faces.some(({ place }) => place === icon), `${word} on ${wide} m`);
    if (word === "약국" && wide > 3) assert(faces.some(({ place }) => place === icon), `${word} on ${wide} m`);
    // Icon, word and line do not run into each other.
    const written = [...new Map(faces.filter(({ place }) => place).map((f) => [f.place, f])).values()];
    written.forEach((p, i) => written.slice(i + 1).forEach((q) => assert(p.r <= q.l + 1e-6 || q.r <= p.l + 1e-6 || p.y1 <= q.y0 + 1e-6 || q.y1 <= p.y0 + 1e-6, `${word} ${make} ${wide}`)));
  }
});

test("nothing hangs over the edge of the map, and no sign looks out over it", async () => {
  const { default: data } = await import("#town/region.json"),
    own = createFacades({ ground, unit: UNIT, vertical: VERTICAL });
  own.classify({ ...map, bounds: data.bounds });
  const [x0, x1, z0, z1] = data.bounds,
    edged = createRoadIndex(map.roads, UNIT, data.bounds),
    site = shops[0].building;
  assert(edged(x0 + 0.3 / UNIT, 0, x0 + 0.3 / UNIT, 0.01) && edged(0, z1, 0, z1 + 0.01), "the edge is in the way");
  assert.equal(edged(site.box[0], site.box[2], site.box[0], site.box[2]), paved(site.box[0], site.box[2], site.box[0], site.box[2]), "and nothing else is");
  const again = own.signsOf(map.buildings, shops, createTrades(map, UNIT), false);
  assert.deepEqual(again.map(({ word, s }) => [word, s]), signs.map(({ word, s }) => [word, s]), "the edge is no street that a shop could face");
});
