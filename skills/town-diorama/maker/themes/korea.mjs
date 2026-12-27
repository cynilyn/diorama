import { gap, randomizerAt } from "../geometry.mjs";
import { shaped } from "../lots.mjs";

export { zones, poled } from "./korea-catalogue.mjs";

const STILTS = 0.4;
export function building({ room, house, zone, rand, seed, middle, signals, crossings }) {
  const h = Math.min(house.h, Math.max(7, Math.min(room.wide, room.deep) * 2.2));
  // A chance of its own changes no other house. Cars cannot exit on a crossing.
  if (zone === "hamlet") return { p: room.p, h, type: house.type, zone, farm: true };
  const p = shaped(room, rand),
    before = [0, 1].map((k) => (p[0][k] + p[1][k]) / 2),
    stilts = zone === "villa" && house.type === 0 && h >= 10 && randomizerAt(seed + 2, middle)() < STILTS &&
      ![...signals, ...crossings].some((q) => gap(q, before) < 16);
  return { p, h, type: house.type, zone, ...(stilts && { stilts }) };
}
