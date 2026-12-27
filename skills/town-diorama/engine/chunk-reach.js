// What a chunk of the town shows reaches over its edges: a building belongs to the chunk of its middle,
// and its shadow falls on the ground beyond. Without this a school vanishes while half of it is in view.

import * as T from "three";

const CROWNS = 0.06; // units that trees and signs reach over the edge at most

/**
 * The box of what stands on a chunk, over its `bounds` on all sides, and how `high` the highest of its
 * `buildings` { box, h } is in units.
 */
export function reachOf(bounds, buildings, vertical) {
  const box = bounds.clone();
  for (const { box: [x0, x1, z0, z1] } of buildings) {
    box.min.x = Math.min(box.min.x, x0);
    box.max.x = Math.max(box.max.x, x1);
    box.min.z = Math.min(box.min.z, z0);
    box.max.z = Math.max(box.max.z, z1);
  }
  box.min.x -= CROWNS;
  box.min.z -= CROWNS;
  box.max.x += CROWNS;
  box.max.z += CROWNS;
  return { box, high: buildings.reduce((most, { h }) => Math.max(most, h), 0) * vertical };
}

const swept = new T.Box3();
/** Whether any of it, or of the shadow that it casts along `sun` (x and z for each unit of height), is in view. */
export function reachesInto(frustum, { box, high }, sun) {
  swept.copy(box);
  for (const [k, far] of [["x", sun.x * high], ["z", sun.y * high]]) swept[far < 0 ? "min" : "max"][k] += far;
  return frustum.intersectsBox(swept);
}
