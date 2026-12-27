// Keeps the houses of the rules out of the way of the cabins of a cable car, which come down to the ground at its ends.
import { planRopes, SWATH, tooLow } from "../engine/cable-line.js";
import { between, inside } from "./geometry.mjs";

const METRES = { unit: 1, vertical: 1 };
/** Tells of an outline and the height of a house whether a cabin would hit it. */
export function cabinsOver({ cableCars, height }) {
  const ground = (x, z) => height([x, z]),
    ropes = planRopes(cableCars, { ...METRES, ground }).map((line, i) => ({ line, p: cableCars[i].p }));
  return (ring, high) => ropes.some(({ line, p }) => {
    if (between(p, ring) >= SWATH) return false;
    // What is too low without the house is no fault of it.
    const top = (x, z) => (inside(ring, [x, z]) ? ground(x, z) + high : -1000);
    return Boolean(tooLow(line, top, METRES));
  });
}
