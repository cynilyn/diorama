import * as korea from "./korea.mjs";

export { poled } from "./korea.mjs";

const pick = (list, rand) => list[Math.floor(rand() * list.length)];
/**
 * How a block becomes smaller ones by lanes: their size in square metres, and the metres that one is `broad` before it
 * is divided, that lie between the backs of two rows at least, and that a part is `deep` before a lane runs beside it.
 */
const blocks = { lanes: { size: 3700, kinds: ["minor", "minor"], bend: 5 }, broad: 74, yard: 6, deep: 34 };
const between = (low, high, rand) => low + (high - low) * rand();
/**
 * An old European town, see rows.mjs: houses wall to wall with shops around the square, the same with homes, and
 * cottages in their gardens. `shops` are the shares of houses that have one, at a main street or a square and elsewhere.
 * What lies around the town is told by the same names as anywhere.
 */
export const zones = {
  ...korea.zones,
  burgher: { ...blocks, area: "residential", shops: [0.92, 0.2], rows: { wide: [6, 10.5], deep: [9.5, 12], front: 0.3, passage: 0.05 }, high: (rand) => pick([7, 10, 10, 10, 13], rand) },
  row: { ...blocks, area: "residential", shops: [0.3, 0.05], rows: { wide: [6, 11], deep: [8, 10], front: 0.3, passage: 0.14 }, high: (rand) => pick([6, 6, 7, 7, 9], rand) },
  cottage: {
    area: "residential", lots: { wide: 19, deep: 22 }, lanes: { size: 4600, kinds: ["minor", "minor"], bend: 6 }, bare: 0.05, plain: true,
    house: (rand) => ({ sizes: [[8, 12.5], [7, 9.5]], front: between(2.5, 5, rand), side: between(2, 3.2, rand), h: pick([3, 4, 6, 6], rand), type: 0 }),
  },
};

/** A cottage keeps its four walls, as a steep roof lies over them. */
export function building(context) {
  const built = korea.building(context);
  return zones[context.zone].plain ? { ...built, p: context.room.p } : built;
}
