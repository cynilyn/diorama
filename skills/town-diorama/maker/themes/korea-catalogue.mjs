const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const between = (low, high, rand) => low + (high - low) * rand();
const storeys = (n, rand) => Math.round(n * 3 + 1 + rand());
/**
 * What is built in each zone. `lanes` go to divide(), `lots` to lotsOf(). `house(rand, major)` tells
 * the size of a building, how far from the pavement and from the next lot it stands, its height and
 * its sort: 0 homes, 1 flats, 2 shops and offices, 3 sheds. `bare` is the share of lots without one.
 */
export const zones = {
  old: {
    area: "residential", lanes: { size: 2000, wide: 4200, bend: 3 }, lots: { wide: 11, deep: 12.5 }, bare: 0.03,
    house: (rand, major) => major
      ? { sizes: [[7, 14], [6.5, 14]], front: 0.4, side: 0.35, h: storeys(pick([1, 2, 2, 3, 3, 4, 5], rand), rand), type: rand() < 0.4 ? 2 : 0 }
      : { sizes: [[5.5, 11], [5.5, 10.5]], front: between(0.3, 1.6, rand), side: between(0.4, 1, rand), h: pick([4, 4, 4, 5, 7, 7, 8, 10], rand), type: 0 },
  },
  // In the country: farmhouses with room around them, and shops of one or two storeys along the main street.
  village: {
    area: "residential", lanes: { size: 2800, wide: 5600, bend: 3.5, blind: 0.2 }, lots: { wide: 13, deep: 14.5 }, bare: 0.13,
    house: (rand, major) => major
      ? { sizes: [[7, 12], [6.5, 11]], front: between(0.5, 1.2, rand), side: between(0.5, 1.6, rand), h: storeys(pick([1, 1, 1, 2, 2, 2, 3], rand), rand), type: rand() < 0.65 ? 2 : 0 }
      : { sizes: [[6, 11.5], [5.5, 9.5]], front: between(0.8, 2.6, rand), side: between(0.8, 2, rand), h: pick([4, 4, 4, 4, 4, 7], rand), type: 0 },
  },
  // Farmhouses among fields: one storey under a pitched roof, each with a yard, a shed and a kitchen garden, along lanes without a pavement.
  hamlet: {
    area: "residential", lanes: { size: 3600, wide: 7000, bend: 4.5, blind: 0.3, kinds: ["service", "service"] }, lots: { wide: 19, deep: 19 }, bare: 0.2,
    house: (rand, major) => major && rand() < 0.3
      ? { sizes: [[7, 11], [6, 9]], front: between(1.2, 2.5, rand), side: between(1, 2, rand), h: 4, type: 2 }
      : { sizes: [[8, 13], [5.5, 7.5]], front: between(2.5, 6, rand), side: between(1.4, 2.6, rand), h: pick([3.4, 3.4, 3.6, 3.8], rand), type: 0 },
    shed: (rand) => (rand() < 0.55 ? { wide: between(3.2, 5.5, rand), deep: between(2.8, 3.6, rand), h: 2.7 } : null),
  },
  centre: {
    area: "commercial", lanes: { size: 2400, wide: 5000, bend: 1.5 }, lots: { wide: 15, deep: 17 }, bare: 0.03,
    house: (rand, major) => major
      ? { sizes: [[9, 19], [9, 18]], front: 0.4, side: 0.4, h: storeys(pick([4, 5, 5, 6, 7, 8, 10], rand), rand), type: 2 }
      : { sizes: [[8, 15], [8, 14]], front: 0.5, side: 0.6, h: storeys(pick([2, 3, 3, 4, 5], rand), rand), type: rand() < 0.6 ? 2 : 0 },
  },
  villa: {
    area: "residential", lanes: { size: 1900, wide: 3900, bend: 2 }, lots: { wide: 15.5, deep: 17 }, bare: 0.04,
    house: (rand, major) => ({
      sizes: [[8, 14.5], [8, 13.5]], front: between(0.8, 2.2, rand), side: between(0.8, 1.4, rand),
      h: major ? storeys(pick([3, 4, 5, 5], rand), rand) : pick([7, 10, 13, 13, 13], rand), type: major && rand() < 0.5 ? 2 : 0,
    }),
  },
  hill: {
    area: "residential", lanes: { size: 1500, wide: 3400, bend: 3.5, blind: 0.25 }, lots: { wide: 10.5, deep: 11.5 }, bare: 0.08,
    house: (rand) => ({ sizes: [[5, 10], [5, 9]], front: between(0.3, 1.4, rand), side: between(0.5, 1.1, rand), h: pick([4, 4, 4, 5, 7, 7], rand), type: 0 }),
  },
  waterfront: {
    area: "commercial", lots: { wide: 12, deep: 26 }, bare: 0.04,
    house: (rand) => ({ sizes: [[8, 13], [8, 12]], front: 0.5, side: 0.5, h: storeys(pick([1, 2, 2, 3, 3, 4], rand), rand), type: rand() < 0.75 ? 2 : 0 }),
  },
  yard: { area: "industrial", lots: { wide: 26, deep: 28 }, bare: 0.1,
    house: (rand) => ({ sizes: [[10, 22], [9, 18]], front: 2, side: 2, h: pick([5, 6, 7, 8], rand), type: 3 }) },
  station: { area: "commercial" },
  school: { area: "school" },
  estate: { area: "residential" },
  works: { area: "industrial" },
  jetty: { area: "industrial" },
  beach: { area: "sand" },
  seaside: { area: "park" },
  farm: { area: "farmland" },
  wood: { area: "wood" },
  meadow: { area: "grass" },
  golf: { area: "golf" },
};
/** Where wires hang on poles. New and dense quarters have their cables in the ground. */
export const poled = new Set(["old", "village", "hamlet", "villa", "hill", "waterfront", "yard", "farm"]);
