// Short and narrow bridges that have no deck of their own, see deckLevels() in walk-path.js.
// They are painted on the ground. One that runs over another road or a railway lies on top of
// it and shows its edges. All others are streets like those that they join.
import { indexBoxes } from "./box-index.js";

const same = ([a, b], [c, d]) => a === c && b === d;
/** Whether two stretches cross between their ends. */
function cross(a, b, c, d) {
  const side = ([x, z], [u, v], [s, t]) => Math.sign((u - x) * (t - z) - (v - z) * (s - x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
/** Whether two roads cross where they do not join. */
export function runsOver({ p }, { p: q }) {
  for (let i = 1; i < p.length; i++)
    for (let j = 1; j < q.length; j++)
      if (
        ![p[i - 1], p[i]].some((a) => same(a, q[j - 1]) || same(a, q[j])) &&
        cross(p[i - 1], p[i], q[j - 1], q[j])
      )
        return true;
  return false;
}
/** Those of `flat`, bridges without a deck, that lead over another road of the map. */
export function overpasses(flat, roads) {
  const near = indexBoxes(roads);
  return new Set(
    flat.filter((road) => near(road.box).some((o) => o !== road && !o.bridge && o.kind !== "path" && runsOver(road, o))),
  );
}
