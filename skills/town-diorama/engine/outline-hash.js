/** 32-bit FNV-1a hash of an outline in map units, on the grid of the map data. */
export function outlineHash(p, precision) {
  let hash = 0x811c9dc5;
  const add = (n) => {
    for (let shift = 0; shift < 32; shift += 8)
      hash = Math.imul(hash ^ ((n >> shift) & 255), 0x01000193);
  };
  add(p.length);
  for (const [x, z] of p) {
    add(Math.round(x * precision));
    add(Math.round(z * precision));
  }
  return hash >>> 0;
}
