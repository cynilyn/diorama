// How many chunks of the map have a sharp ground texture of their own at once, and how large it is.
const WIDTH = 1536; // pixels across a close-up
const GRACE = 8000; // ms without a close-up before their textures may be freed

/**
 * A map of up to 16 `chunks` gets a texture for each. On every change of the view call select()
 * with the number of close-ups that are wanted. `invalidate()` requests a repaint when `retire`
 * turns true.
 */
export function createCloseGrounds(compact, invalidate = () => {}, chunks = 0) {
  let before = 0,
    retire = false,
    timer = null;
  return {
    overviewHeight: compact ? 3072 : 4096,
    anisotropy: compact ? 4 : 8,
    capacity: compact ? 8 : Math.max(14, chunks <= 16 ? chunks : 0),
    width: compact ? 1024 : WIDTH,
    /** Whether close-ups have been out of view for a while. Until the next one is wanted. */
    get retire() {
      return retire;
    },
    select(count) {
      if (count) {
        clearTimeout(timer);
        retire = false;
      } else if (before) {
        timer = setTimeout(() => {
          retire = true;
          invalidate();
        }, GRACE);
        timer.unref?.(); // Node only
      }
      before = count;
    },
  };
}
