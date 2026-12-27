import { rectangle } from "#maker/geometry.mjs";
// 모음: no town to show, but one that has what the examples leave out, so that each of these is
// drawn, looked at and tried out like the rest. What a plan can name should be in one of the four;
// tests/plan.test.js holds that. One place lies in each block of a grid, 120 m apart.
const middles = [-240, -120, 0, 120, 240];
const block = (i) => [middles[i % 5], middles[Math.floor(i / 5)]];
/** name, kind, type of the building, height, width, depth, look */
const known = [
  ["모음백화점", "store", 2, 32, 60, 44], ["모음마트", "bigbox", 2, 14, 74, 60], ["예술회관", "culture", 2, 22, 60, 44, "theatre"],
  ["공설운동장", "arena", 2, 18, 88, 72, "open"], ["버스터미널", "terminal", 2, 12, 70, 40], ["모음대학", "campus", 2, 20, 56, 30],
  ["민속마을", "hanok", 0, 5, 12, 9, "straw"], ["모음병원", "hospital", 2, 34, 56, 36],
];
/** The smaller places, which share their blocks: name, kind, middle, height, width and depth, the ground that is kept, by its middle, and the look. */
const small = [
  ["모음소방서", "fire", [262, -26], [11, 30, 14], [262, -29, 42, 34]], ["모음주차타워", "parkingtower", [222, -27], [30, 8, 16], [222, -30, 24, 34]],
  ["새싹어린이집", "kindergarten", [270, 208], [7, 26, 11], [270, 202, 34, 28]], ["모음탕", "bath", [231, 203], [10, 17, 13], [231, 200, 26, 24]],
  ["모음교회", "church", [150, 209], [8, 13, 24], [150, 206, 28, 36]], ["모음여관", "inn", [112, 204], [16, 13, 13], [112, 201, 24, 26]],
  ["모음공영주차장", "parkingdeck", [82, 205], [9.3, 26, 16], [82, 202, 30, 28]],
  ["모음우체국", "post", [238, 76], [7, 15, 10], [238, 74, 26, 21]], ["모음지구대", "police", [268, 76], [7, 15, 10], [268, 74, 26, 21]],
  ["모음마을회관", "hall", [262, 42], [4, 16, 9], [262, 45, 28, 24]],
  ["모음객사", "hanok", [226, 12], [5, 14, 8], [226, 12, 28, 24], "house"],
  ["모음빌딩 신축", "construction", [240, 146], [24, 34, 28], [240, 149, 44, 42]],
];
/** sport, width, depth. Several small courts share a block. */
const fields = [
  [["soccer", 84, 58, 0, 0]], [["tennis", 11, 24, -24, 0], ["badminton", 6, 13, 0, 0], ["volleyball", 9, 18, 22, 0]], [["jokgu", 7, 15, -26, 0], ["skateboard", 24, 18, 4, 0], ["gateball", 15, 20, 34, 0]],
  [["baseball", 80, 80, 0, 0]], [["running", 88, 60, 0, 0]],
];
const zones = [...known.map(() => "station"), ...fields.map(() => "seaside"), "works", "village", "golf", "golf", "works", "farm", "centre", "golf", "golf", "hill", "old", "villa"];
const at = known.length;
const homes = [[-26, -24], [2, -26], [-28, 4], [0, 4], [27, -4]];

export const plan = {
  id: "moeum", title: "모음", size: 600, seed: 3,
  height: ([, z]) => 4 + Math.max(0, -z - 60) / 60,
  zoneAt: ([x, z]) => {
    const [i, k] = [x, z].map((q) => middles.findIndex((m) => Math.abs(m - q) <= 60));
    return zones[i + 5 * k] ?? "villa";
  },
  streets: [
    { kind: "tertiary", lanes: 2, p: [[-300, -180], [300, -180]] },
    { kind: "primary", lanes: 6, w: 22, p: [[-300, -60], [-170, -60]] },
    { kind: "primary", lanes: 6, w: 22, p: [[50, -60], [300, -60]] },
    { kind: "service", p: [[-300, 60], [300, 60]] },
    { kind: "secondary", lanes: 4, p: [[-60, 180], [300, 180]] },
    { kind: "minor", p: [[-180, -300], [-180, 60]] },
    { kind: "secondary", lanes: 4, w: 14, p: [[-60, -300], [-60, 300]] },
    { kind: "minor", p: [[60, -300], [60, 300]] },
    { kind: "tertiary", p: [[180, -300], [180, 300]] },
  ],
  flyovers: [{ kind: "primary", lanes: 6, w: 22, p: [[-170, -60], [50, -60]] }],
  holes: [[[-280, 285], [-285, 180], [-262, 88]], [[-215, 85], [-222, 170], [-200, 232]], [[-160, 280], [-168, 180], [-150, 92]], [[-95, 90], [-104, 180], [-88, 280]]],
  ranges: [rectangle(30, 120, 42, 100)],
  subways: [{ name: "모음역", x: -60, z: 130 }],
  powerLines: [{ p: [[350, 20], [205, 42], [74, 78], [-172, 48], [-340, 30]] }],
  streams: [{ kind: "drain", p: [[-300, 250], [0, 244], [300, 250]] }],
  sites: [...known.map(([name, kind, type, h, wide, deep, look], i) => {
    const [x, z] = block(i);
    return {
      keep: rectangle(x, z, 94, 86), known: look ? [name, kind, look] : [name, kind],
      buildings: (look === "straw" ? homes : [[0, 0]]).map(([a, b]) => ({ p: rectangle(x + a, z + b, wide, deep), h, type })),
    };
  }), ...small.map(([name, kind, at, [h, wide, deep], keep, look]) => ({ keep: rectangle(...keep), known: look ? [name, kind, look] : [name, kind], buildings: [{ p: rectangle(...at, wide, deep), h, type: kind === "hanok" ? 0 : 2 }] }))],
  pitches: fields.flatMap((courts, i) => courts.map(([sport, wide, deep, a, b]) => { const [x, z] = block(at + i); return [x + a, z + b, sport, wide, deep, 0]; })),
  tall: [["chimney", 13, 0, 45], ["silo", 14, 0, 20], ["watertower", 17, 0, 24]].map(([kind, i, ...size]) => [kind, ...block(i), ...size]),
  areas: [{ kind: "cemetery", ring: rectangle(...block(18), 70, 56) }, { kind: "hospital", ring: rectangle(...block(7), 94, 86) }],
  parking: [rectangle(block(13)[0] + 28, block(13)[1] - 24, 44, 36)],
  sites3d: [["백화점과 마트", -180, -240, 1.5], ["운동장과 터미널", 180, -240, 1.6], ["민속마을", -120, -120, 1.1], ["고가도로", -60, -60, 1.6], ["골프장", -180, 180, 1.8], ["소방서와 주차타워", 244, -34, 0.7], ["어린이집과 목욕탕", 252, 200, 0.6], ["교회와 여관", 132, 202, 0.6], ["지하철역과 골프연습장", 0, 120, 1.2]],
};
