import { isMajor } from "./road-flow.js";
import { european } from "./theme.js";

// Which streets have lamps and how far apart, for those who draw them (street-lamps.js) and those who paint
// their light on the ground (night-streets.js). Old European streets have low lanterns, so there are more of
// them, and the lanes have some as well.

/** Metres along a road from one lamp to the next, which stands on the other side. */
export const LAMP_STEP = european ? { desktop: 22, compact: 44 } : { desktop: 32, compact: 64 };
/** Metres from the kerb to the post of a lantern, as close as it can stand: a lane has a pavement of only 2 m. */
export const LANTERN_OUT = 0.45;
export const hasLamps = (road) => (isMajor(road) && road.kind !== "motorway") || (european && road.kind === "minor");
