import { corners as cornersOf } from "./fuel-stations.js";
import { cornerOf, pocketOf } from "./pocket-parks.js";
import { baysOf } from "./wood-edge.js";

// Drawn as a small picture of the town: red = woodland, green = parks and lawns, blue = the bushes at the edge of a wood. Everything built stays black.
const PIXELS = 1.5e6, // the most it has
  // Metres without trees beside a street and a stream. In a wood only bushes grow there: a few metres beside a lane, as a wide strip along it looks like
  // a border drawn with a ruler, and more beside a street with cars, over which no crown may hang.
  ROADSIDE = { wood: 11, rest: 5, lane: { service: 3.5, minor: 8 } };
const RIM = 2.5; // metres along the edge of the town, so that no crown hangs far over it
/**
 * Where plants may grow by chance: `cover(x, z)` is [woodland, lawn, wild land], each from 0 to 1. The edge of a wood is wild land. Houses, streets,
 * car parks and the `clearings` are bare. `context(w, h, options)` returns the context of a new canvas, `bounds` are
 * [x0, x1, z0, z1] of the town in map units.
 */
export function plantingMask(map, clearings, { context, unit, bounds: [X0, X1, Z0, Z1] }) {
  const [W, D] = [X1 - X0, Z1 - Z0];
  // Whole pixels of 2.5 m, as what grows in a small park spilled onto the paving beside it with those of 7.5 m. Towns of more than 9 by 9 km have larger ones.
  const fine = Math.min(60, Math.sqrt(PIXELS / (W * D))),
    [wide, deep] = [W, D].map((n) => Math.round(n * fine)),
    [kx, kz] = [wide / W, deep / D],
    ctx = context(wide, deep, { willReadFrequently: true });
  ctx.setTransform(kx, 0, 0, kz, -X0 * kx, -Z0 * kz);
  const ink = {
    wood: "#f00",
    park: "#0f0",
    grass: "#090",
    golf: "#050",
    cemetery: "#090",
    residential: "#030",
  };
  function clear(metres, tone, less = {}) {
    ctx.strokeStyle = tone;
    for (const { p, w, kind } of [...map.roads, ...map.streams]) {
      if (kind === "path") continue;
      ctx.lineWidth = (w + 2 * (less[kind] ?? metres)) / unit;
      ctx.beginPath();
      for (const q of p) ctx.lineTo(...q);
      ctx.stroke();
    }
  }
  function trace(p) {
    ctx.beginPath();
    for (const r of p) {
      r.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
      ctx.closePath();
    }
  }
  function fill(p) {
    trace(p);
    ctx.fill("evenodd");
  }
  ctx.fillStyle = "#000";
  ctx.fillRect(X0, Z0, W, D);
  for (const area of map.areas) {
    // The small parks are laid out plant by plant, see pocket-parks.js.
    ctx.fillStyle = pocketOf(area, map.roads) || cornerOf(area, map.roads) ? "#000" : (ink[area.kind] ?? "#000");
    fill(area.rings);
  }
  ctx.strokeStyle = ctx.fillStyle = "#000";
  for (const { p } of [...map.golf.list, ...map.ranges]) fill([p]);
  for (const { apron } of map.fuel) fill([cornersOf(apron)]);
  // Nothing grows by chance among parked cars, or in an estate, whose trees stand in rows.
  for (const { ground } of map.parks) for (const p of ground) fill([p]);
  for (const { ring } of map.estates) fill([ring]);
  // The tree line of a wood steps back from the streets, and has bays elsewhere.
  for (const { kind, rings } of map.areas) {
    if (kind !== "wood") continue;
    ctx.save();
    trace(rings);
    ctx.clip("evenodd");
    clear(ROADSIDE.wood, "#00f", ROADSIDE.lane);
    ctx.fillStyle = "#00f";
    ctx.beginPath();
    for (const { x, z, r } of baysOf(rings)) {
      ctx.moveTo(x + r, z);
      ctx.arc(x, z, r, 0, 7);
    }
    ctx.fill("nonzero");
    ctx.restore();
  }
  clear(ROADSIDE.rest, "#000", { service: 3.5 });
  ctx.lineWidth = 0.05;
  for (const { p } of map.buildings) {
    fill([p]);
    ctx.stroke();
  }
  for (const [x0, x1, z0, z1] of clearings)
    ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
  const pixels = ctx.getImageData(0, 0, wide, deep).data;
  const rim = RIM / unit;
  return (x, z) => {
    if (x < X0 + rim || x > X1 - rim || z < Z0 + rim || z > Z1 - rim)
      return [0, 0, 0];
    const i = 4 * (Math.floor((z - Z0) * kz) * wide + Math.floor((x - X0) * kx));
    return [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255];
  };
}
