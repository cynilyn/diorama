/** How wide roads are drawn by their kind, in metres, where nothing tells how many lanes they have. */
export const ROAD_METRES = {
  path: 2,
  service: 4,
  minor: 6,
  tertiary: 9,
  secondary: 12,
  primary: 14,
  trunk: 14,
  motorway: 16,
  rail: 5,
  runway: 34,
};
export const RAMP_METRES = 7;
/**
 * Metres of pavement on both sides of a street, by its kind. A main street has trees, lamps and hedges in
 * one strip at its kerb, and 2 m stay free behind them. The posts of lesser ones leave 1.5 m, and lanterns
 * at the kerb of a lane 1.4 m.
 */
const PAVEMENT = { minor: 2, tertiary: 2.5, secondary: 3.5, primary: 3.5, trunk: 3.5 };
/** The one place that tells how wide the pavement of a road is, for all that draws it or keeps off it. */
export const pavementOf = ({ kind }) => PAVEMENT[kind] ?? 0;
export const WIDEST = Math.max(...Object.values(PAVEMENT));
