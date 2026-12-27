// What the people of a European town wear, for people-figures.js: jackets and coats with hats and flat caps, skirts
// down to the calves, headscarves, and children with a satchel. As clothes were around 1940, after no picture.

const words = (text) => text.split(" ");
/** Colours that only these clothes have, and hair that is seldom seen in a Korean town. */
export const colors = { tweed: "#7d6a50", loden: "#4c5a47", straw: "#d3b878", wicker: "#a27d4d", blond: "#b9975f", auburn: "#75442a" };

/** `W` are the bits of people-figures.js. */
export function wardrobeOf(W) {
  const list = (rows) => rows.map(([share, who, wears, tops, lows]) => ({ share, who, wears, tops: words(tops), lows: words(lows) }));
  const woman = W.hem | W.bare;
  return {
    adults: list([
      [13, "man", W.hem | W.whole | W.open, "tweed charcoal navy grey loden", "black charcoal brown"],
      [25, "man", W.open, "brown charcoal loden navy tweed grey", "brown charcoal grey tweed beige"],
      [12, "man", 0, "ivory white sky tweed loden", "brown charcoal tweed navy"],
      [26, "woman", woman, "ivory white sky rose cream wine", "navy brown wine loden charcoal plum"],
      [14, "woman", woman | W.whole | W.short, "brick navy sage plum teal mustard", "black"],
      [10, "woman", woman | W.whole, "wine sand navy loden", "black"],
    ]),
    children: list([
      [45, "boy", W.open, "tweed navy grey loden", "brown navy charcoal"],
      [20, "boy", 0, "ivory sky white", "brown tweed navy"],
      [35, "girl", woman | W.whole | W.short, "rose sky brick sage ivory", "navy"],
    ]),
  };
}
const HATS = words("charcoal brown tweed black grey"),
  CAPS = words("tweed charcoal brown loden"),
  FELTS = words("wine navy loden brown straw straw"), // of women
  SCARVES = words("wine cream sky mustard brick"),
  BAGS = words("brown black wicker wicker wine"),
  HAIR = words("dark chestnut blond auburn chestnut silver blond dark");

/**
 * What somebody wears besides a `kind` of the wardrobe, as { wears, hair, extra }. There is one colour for what is on
 * the head, in the hand and on the back. `pick` gives a number from 0 to 1 and `from` one of a list, each by its number.
 */
export function finish(W, { who, wears: own }, { child, sits, shade }, pick, from) {
  let wears = own | W.free | (sits ? W.sits : 0),
    extra = from(BAGS, 557.9);
  const hair = from(HAIR, 499.3),
    head = pick(443.1),
    bag = sits ? 0.5 : pick(631.7);
  if (who === "woman" || who === "girl") wears |= from(who === "girl" ? [W.tail, W.tail, W.bob] : [W.bob, W.tail, W.bob, W.long], 389.7);
  if (shade) {
    wears ^= W.free | W.parasol;
    extra = "cream";
  } else if (child) {
    if (bag < 0.5) {
      wears |= W.pack;
      extra = "brown";
    } else if (who === "boy" && head < 0.6) {
      wears |= W.cap;
      extra = from(CAPS, 727.1);
    }
  } else if (who === "man" ? head < 0.72 : head < 0.5) {
    const cap = who === "man" && (own & W.hem ? head < 0.1 : head < 0.4),
      scarf = who === "woman" && head < 0.2;
    wears |= cap ? W.cap : scarf ? W.scarf : W.hat;
    extra = from(cap ? CAPS : scarf ? SCARVES : who === "man" ? HATS : FELTS, 727.1);
    if (scarf) wears = (wears & ~(W.tail | W.long)) | W.bob; // no more hair than has room below it
    if (!scarf && bag > 0.8) wears |= W.tote;
  } else if (bag > (who === "man" ? 0.8 : 0.5)) wears |= W.tote;
  return { wears, hair, extra };
}
