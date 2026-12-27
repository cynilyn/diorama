// Wan Hoi, a fictional district wedged between a wooded ridge and two ferry basins.
import { estateSite, bridgeLandings } from "#maker/themes/hong-kong-catalogue.mjs";

const shore = [[-240, 158], [-180, 158], [-180, 194], [-148, 194], [-148, 158],
  [-44, 158], [-44, 140], [68, 140], [68, 158], [174, 158], [240, 180]];

function height([x, z]) {
  const rise = Math.min(1, Math.max(0, (-132 - z) / 108));
  const ridge = 26 + 34 * Math.exp(-(((x + 106) / 90) ** 2)) + 17 * Math.exp(-(((x - 160) / 64) ** 2));
  return 2.2 + Math.max(0, 112 - z) * 0.019 + rise * rise * (3 - 2 * rise) * ridge;
}

function zoneAt([x, z]) {
  if (z < -127) return "wood";
  if (z > 108) return x < -125 || x > 145 ? "seaside" : "waterfront";
  if (z < -43 && x > 101) return "estate";
  if (x < -125 && z > 22) return "old";
  return "centre";
}

export const plan = {
  id: "wanhoi",
  cityStyle: "hong-kong",
  title: "灣海 · 완호이",
  english: { "灣海站": "Wanhoi station", "青榕街": "Banyan street", "翠峰邨": "Green Peak estate", "渡輪碼頭": "Ferry pier", "西堤燈塔": "West pier lighthouse", "海濱球場": "Waterfront sports ground" },
  size: 480,
  seed: 81,
  height,
  zoneAt,
  shore,
  sea: [[-800, 158], ...shore, [800, 180], [800, 800], [-800, 800]],
  fences: [[[-125, 108], [-125, 158]], [[145, 108], [145, 158]]],
  streets: [
    { kind: "tertiary", lanes: 2, w: 8, p: [[-240, -127], [240, -127]] },
    { kind: "minor", p: [[-240, -43], [240, -43]] },
    { kind: "secondary", lanes: 4, w: 13, p: [[-240, 22], [240, 22]] },
    { kind: "tertiary", lanes: 2, w: 9, p: [[-240, 108], [240, 108]] },
    { kind: "tertiary", lanes: 2, w: 8, p: [[-125, -127], [-125, 108]] },
    { kind: "tertiary", lanes: 2, w: 8, p: [[-12, -127], [2, -43], [8, 22], [8, 108]] },
    { kind: "minor", p: [[101, -127], [101, -43], [120, 22], [145, 108]] },
    { kind: "minor", p: [[-62, -43], [-62, 108]] },
  ],
  subways: [{ name: "灣海站", x: 8, z: 22 }],
  stops: [[-84, 29], [55, 15], [77, 113], [-186, 102], [-129.5, 62], [-120.5, -86]],
  sites: [estateSite(171, -85), ...bridgeLandings(-31, 22)],
  pitches: [[188, 134, "basketball", 28, 15, 0]],
  playgrounds: [[160, 132]],
  paths: [
    [[-231, 149], [-164, 149], [-132, 149]],
    [[-164, 112], [-164, 186]],
    [[155, 149], [181, 149], [231, 165]],
  ],
  rows: [[[-230, 142], [-180, 142]], [[155, 117], [228, 117]]],
  quays: [[13, shore]],
  piers: [[4, [[-104, 158], [-104, 193]]], [5, [[-22, 140], [-22, 182]]], [5, [[36, 140], [36, 182]]], [3, [[108, 158], [108, 191]]]],
  tall: [["lighthouse", -164, 190, 0, 12, "red"], ["mast", -104, -220, 0, 24]],
  sites3d: [
    ["灣海站", -25, 22, 0.67], ["青榕街", -62, -16, 0.47], ["翠峰邨", 171, -85, 1.35],
    ["渡輪碼頭", 8, 139, 1.12], ["西堤燈塔", -164, 157, 0.88], ["海濱球場", 188, 132, 0.72],
  ],
};
