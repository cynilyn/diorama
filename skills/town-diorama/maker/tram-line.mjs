import { curve } from "./geometry.mjs";

/** The line of a tram as it is laid, from the points of the plan. It is finer than a street, as its rails show each corner. */
export const tramLine = (p) => curve(p, 1.5);
