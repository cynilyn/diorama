// A town is drawn in equal chunks, each with a close-up of its own. How many there are is in its map.
// What a close-up may hold is limited for each chunk, so that smaller ones show more on the same
// ground.
import data from "#town/region.json";

/** How many chunks a map has from west to east and from north to south. */
export const partsOf = ({ chunks }) => chunks;
/** Width and depth of a chunk in map units. */
export function chunkSize(map) {
  const [west, east, north, south] = map.bounds,
    [across, down] = partsOf(map);
  return [(east - west) / across, (south - north) / down];
}
/** Up to so many chunks all have their close-up at once. In a larger town the others show less. */
export const SMALL_TOWN = 16;
export const PARTS = partsOf(data);
export const CHUNK = chunkSize(data);
