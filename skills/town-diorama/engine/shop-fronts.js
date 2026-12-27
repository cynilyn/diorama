// What the shader paints on a shop front depends on one number for each shop: whether its shutter is
// down, where its door is, what stands inside. Signs and goods must know the same number, so it is made
// of whole numbers only. A hash of sines would differ a little from one graphics chip to the next.

/** Steps of the seed of a building in the `facade` code of its walls, see withFloors(). */
const STEPS = 511;
/** How many shops share a wall of so many metres. The shader gets its length in tenths of a metre, see Prisms.add(). */
export const shopsAlong = (length) => Math.max(1, Math.floor(Math.round(length * 10) / 50 + 0.5));
/** A seed on the step that the shader rounds it to. */
export const stepped = (seed) => Math.round(seed * STEPS) / STEPS;
/** Above this number a shop is closed, and below that one its door has two leaves in the middle. */
const SHUT = 0.82,
  TWIN = 0.3;

/** GLSL: the number of the shop `unit`, from 0 on along its wall, of a building with this `seed`. */
export const frontNumber = `float frontNumber(float unit,float seed){float p=floor(mod(floor(seed*${STEPS}.+.5)*73.+unit*151.+.5,509.));return (floor(mod(p*(p+57.)+.5,1021.))+.5)/1021.;}`;
export const frontShut = `step(${SHUT},n)`;
export const frontTwin = `plan<${TWIN}`;

/** The same in JavaScript, `seed` from 0 to 1 as addBuilding() gives it: { shut, twin }. */
export function frontOf(unit, seed) {
  const p = (Math.round(seed * STEPS) * 73 + unit * 151) % 509,
    n = (((p * (p + 57)) % 1021) + 0.5) / 1021;
  return { n, shut: n >= SHUT, twin: (n * 13) % 1 < TWIN };
}
