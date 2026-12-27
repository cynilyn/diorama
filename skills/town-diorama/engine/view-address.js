// The view of the map in the address, as in ?at=0.4,0.3,-0.6,0.9,26,30: the focal
// point x, y and z in map units, how much fills the shorter side of the window in the
// same units, and the turn and tilt in degrees.

const DEGREES = 180 / Math.PI;
const round = (n, digits) => String(Number(n.toFixed(digits)));

/** The view that `search` holds, for view.inspect(), or null. */
export function readView(search) {
  const text = new URLSearchParams(search).get("at");
  if (!text) return null;
  const parts = text.split(",").map((part) => (part.trim() ? Number(part) : NaN));
  if (parts.length !== 6 || !parts.every(Number.isFinite)) return null;
  const [x, y, z, size, az, el] = parts;
  if (size <= 0 || el <= 0 || el >= 90) return null;
  return { point: [x, y, z], size, az: az / DEGREES, el: el / DEGREES };
}

/** `search` with the language of the page in it. */
export function writeLanguage(search, language) {
  const query = new URLSearchParams(search);
  query.set("lang", language);
  return `?${query.toString().replaceAll("%2C", ",")}`;
}

/** `search` with the view in it. It replaces a scene, which the view has left. */
export function writeView(search, view) {
  if (!view) return search;
  const query = new URLSearchParams(search);
  const { point, size, az, el } = view;
  const turn = ((((az * DEGREES) % 360) + 540) % 360) - 180;
  query.delete("scene");
  query.delete("at");
  const rest = query.toString();
  const at = [
    ...point.map((n) => round(n, 3)),
    round(size, 3),
    round(turn, 1),
    round(el * DEGREES, 1),
  ].join(",");
  // Commas are fine in a query and keep the address readable.
  return `?${rest ? rest + "&" : ""}at=${at}`;
}
