// The landmarks that a plan names in `landmarks`, for the maker, which finds their place, and for
// european-landmarks.js, which draws them. `wide` and `deep` are metres along x and z as a model is drawn, `looks`
// is where its front looks then: 0 south, 90 east, 180 north, 270 west. `off` is the middle of that rectangle, seen
// from the point around which it is drawn. `south` is the look in a town of the south, also
// for one that asks for a look of the `north`. A look that has to be `asked` for is
// never picked by chance. What is `round` needs level ground so many metres around its middle alone.
export const LANDMARKS = {
  square: { name: "광장", wide: 53, deep: 41, looks: 0, look: ["market", "harvest", "christmas"], asked: true },
  townhall: { name: "시청", wide: 20, deep: 16, looks: 0, look: ["red", "green", "brown", "plaster"], south: "plaster" },
  church: { name: "교회", wide: 53, deep: 24, looks: 270, off: [-2, 0], look: ["spire", "onion", "stone", "campanile"], south: "campanile", north: ["spire", "onion"] },
  chapel: { name: "예배당", wide: 13, deep: 17, looks: 0 },
  castle: { name: "성", wide: 48, deep: 44, looks: 0 },
  abbey: { name: "수도원", wide: 64, deep: 60, looks: 0 },
  fair: { name: "축제장", wide: 56, deep: 42, looks: 0 },
  tulips: { name: "튤립밭", wide: 46, deep: 30, looks: 0 },
  ruin: { name: "망루", wide: 36, deep: 30, looks: 0, round: 16.5 },
  windmill: { name: "풍차", wide: 17, deep: 17, looks: 0, round: 8.5 },
  farmstead: { name: "농가", wide: 36, deep: 30, looks: 0 },
  cargo: { name: "짐마당", wide: 18, deep: 9, looks: 0, look: ["goods", "harbour"] },
  crane: { name: "기중기", wide: 7.4, deep: 8.8, looks: 270 },
  vineyard: { name: "포도밭" },
};
/** Metres that a square may be wide or deep. */
export const SQUARE = { least: 18, most: 90 };
/**
 * A point of a model, in metres around the place of its landmark, on the map. `turn` are degrees from the way in which it
 * is drawn, from south to east. The yaw of its parts grows by as much.
 */
export function onMap({ kind, turn = 0 }, [x, z]) {
  const a = (turn * Math.PI) / 180,
    [c, s] = [Math.cos(a), Math.sin(a)],
    [ox, oz] = LANDMARKS[kind].off ?? [0, 0];
  return [(x - ox) * c + (z - oz) * s, (z - oz) * c - (x - ox) * s];
}
/** The outline of a landmark on the map, `more` metres larger on every side. */
export function outlineOf({ kind, x, z, turn = 0, wide = LANDMARKS[kind].wide, deep = LANDMARKS[kind].deep }, more = 0) {
  const [ox, oz] = LANDMARKS[kind].off ?? [0, 0];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const [u, v] = onMap({ kind, turn }, [ox + i * (wide / 2 + more), oz + j * (deep / 2 + more)]);
    return [x + u, z + v];
  });
}
