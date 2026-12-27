// People resting on the park benches of neighborhood.js. They are drawn with all others who are out,
// see street-people.js.

/** Occupied benches of a chunk at most, and the share of benches that may be. */
export const BENCHES = 4,
  SHARE = 0.6;
/** Feet reach this far in front of the middle of a bench, in metres, and the back of who sits there is this far behind it. */
export const FEET = 0.58,
  BACK = 0.04;

/** One or two people on a bench of 1.8 m, as { u, look } with the metres along it. `look` from 0 to 1 decides who. */
export function sitters(look) {
  const pair = (look * 17) % 1 < 0.45;
  return (pair ? [-0.42, 0.3] : [(look * 29) % 1 < 0.5 ? -0.4 : 0.4]).map((u) => ({ u, look: (look * 7 + u + 1) % 1 }));
}

/** The few benches of a chunk that are taken, in a fixed order. */
export const chooseBenches = (benches) =>
  benches
    .filter(({ look }) => look < SHARE)
    .sort((a, b) => a.look - b.look)
    .slice(0, BENCHES);
