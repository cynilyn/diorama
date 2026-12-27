// Bounds the close-up meshes of the regional map. A long pan would otherwise keep
// the buildings, streets and trees of every chunk it has ever crossed.

/**
 * Most chunks that keep their close-up. A few more than have a sharp `terrain`
 * texture, so that turning back at the edge of the view rebuilds nothing.
 */
export const nearLimit = (terrain, compact) => terrain + (compact ? 2 : 4);

/**
 * Free what a close-up has of its own. Geometries in `shared` stay, and so do all
 * materials, which belong to the whole map.
 */
export function disposeNear(near, shared) {
  near.removeFromParent();
  near.traverse((o) => {
    if (o.isInstancedMesh) o.dispose(); // its matrices and colours
    if (o.geometry && !shared.has(o.geometry)) o.geometry.dispose();
    o.userData.spare?.dispose(); // see bringClose() of street-people.js
  });
  near.clear();
}

/** Bytes that the buffers of a close-up take, without those of the `shared` shapes. */
export function sizeOf(near, shared) {
  const buffers = new Set();
  near.traverse(({ geometry, instanceMatrix, instanceColor }) => {
    if (!geometry) return;
    const own = shared.has(geometry) ? [] : [...Object.values(geometry.attributes), geometry.index];
    // Cells share the buffers of the whole that they are cut from.
    for (const a of [...own, instanceMatrix, instanceColor]) if (a) buffers.add((a.array ?? a.data.array).buffer);
  });
  return [...buffers].reduce((sum, { byteLength }) => sum + byteLength, 0);
}

/**
 * Make room for one more close-up: retire the least recently used ones until fewer
 * than `limit` are left, and those that are left take up to `bytes`. Chunks used in this
 * `tick` always stay. Returns how many went.
 */
export function makeRoom(chunks, limit, tick, shared, bytes = Infinity) {
  const kept = chunks.filter((c) => c.near);
  const idle = kept.filter((c) => c.used !== tick).sort((a, b) => a.used - b.used);
  // Dense towns take twice as much as open country, so a number alone is no measure.
  let size = bytes === Infinity ? 0 : kept.reduce((sum, { near }) => sum + (near.userData.bytes ??= sizeOf(near, shared)), 0);
  const retired = idle.filter((c, n) => {
    if (kept.length - n < limit && size <= bytes) return false;
    size -= c.near.userData.bytes ?? 0;
    return true;
  });
  for (const chunk of retired) {
    disposeNear(chunk.near, shared);
    chunk.near = null;
  }
  return retired.length;
}
