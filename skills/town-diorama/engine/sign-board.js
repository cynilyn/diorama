// What makes a board above a shop a sign and no label: its frame, the coloured field with a small
// picture, the line of what there is below the word, letters that stand out from it, and lamps over it.
// Plain numbers only; shop-signs.js draws the faces.

import { iconOf } from "./sign-icons.js";

const EDGE = 0.055, // metres of a frame
  RAISED = [0.03, 0.06, 0.09], // how far the backs of raised letters stand before their board
  FRONT = 0.12, // and their front
  LEAST = 0.44; // of the height of a board: with smaller letters a sign goes without its picture

const part = (n) => n - Math.floor(n);

/**
 * The faces of a flat board from back to front, as { l, r, y0, y1, out, tone, swap, place, cut, shade }: metres to the
 * right of its middle and above the pavement, and out from the wall. `tone` "frame" is its metal, `swap` stands for the
 * two colours of the sign the other way round, `place` is part of the picture of the words, and `cut` leaves nothing but the letters.
 * `make` is "box" (a lamp behind a printed sheet in a frame), "raised" (letters of their own) or "lamps" (raised ones on a painted
 * board, lit from above). A `plate` is the board of a shop front that has its own frame. `rise` is how much higher the map draws things, and `ends` the left and right end of the board.
 */
export function boardFaces({ s, y, wide, tall, word, lip, ends = [-wide / 2, wide / 2], make = "box", plate = false }, places, { rise, compact }) {
  const faces = [],
    put = (l, r, y0, y1, out, more) => faces.push({ l, r, y0, y1, out, ...more }),
    e = plate || compact || make !== "box" ? 0 : EDGE,
    [l, r] = [ends[0] + e, ends[1] - e],
    icon = places.get(`#${iconOf[word]}`),
    under = compact || plate ? undefined : places.get(`~${word}`),
    raised = make !== "box" && !compact,
    own = part(Math.sin(s * 12.9 + y * 78.2 + word.charCodeAt(0)) * 43758.5);
  let low = y - tall / 2 + e / rise,
    high = y + tall / 2 - e / rise;
  if (e) put(...ends, y - tall / 2, y + tall / 2, lip, { tone: "frame" });
  put(l, r, low, high, lip + (e ? 0.015 : 0));
  const face = lip + (e ? 0.015 : 0);
  /** Something of the picture as large as it fits between two ends and two heights. */
  const fit = (place, from, to, y0, y1) => Math.min(y1 - y0, (to - from) / rise / place[4]);
  const write = (place, mid, y0, high, more) => {
    const half = (high * rise * place[4]) / 2;
    put(mid - half, mid + half, y0, y0 + high, face + 0.025, { place, ...more });
  };
  const letters = (place, mid, y0, high) => {
    if (!raised) return write(place, mid, y0, high);
    const half = (high * rise * place[4]) / 2;
    for (const out of RAISED) put(mid - half, mid + half, y0, y0 + high, face + out, { place, cut: true, shade: 0.55 });
    put(mid - half, mid + half, y0, y0 + high, face + FRONT, { place, cut: true });
  };
  // A line of small words: in a stripe of the other colour, or right below the word.
  if (under && make === "box" && own < 0.45) {
    const top = low + (high - low) * 0.27;
    put(l, r, low, top, face + 0.01, { swap: true });
    const h = fit(under, -wide / 2 + 0.2, wide / 2 - 0.2, low + 0.02, top - 0.02);
    write(under, 0, (low + top) / 2 - h / 2, h, { swap: true });
    low = top;
  } else if (under) {
    const h = fit(under, -wide / 2 + 0.3, wide / 2 - 0.3, low + 0.05, low + (high - low) * 0.27);
    write(under, 0, low + 0.05, h);
    low += h + 0.03;
  }
  const room = high - low,
    pad = room * 0.09;
  let from = -wide / 2 + e + 0.12,
    to = wide / 2 - e - 0.12;
  const main = places.get(word);
  if (icon) {
    const side = room * rise, // of a square field
      left = to - from - side;
    if (left > 0 && fit(main, 0, left, low + pad, high - pad) > LEAST * tall) {
      const size = room * 0.74;
      if (make === "box" && !plate && ends[0] === -wide / 2 && own > 0.25) {
        // A field of its own at the end where one begins to read.
        put(l, l + side, low, high, face + 0.01, { swap: true });
        write(icon, l + side / 2, (low + high) / 2 - size / 2, size, { swap: true });
        from = l + side + 0.08;
      } else {
        // Beside the word, and both in the middle.
        const h = fit(main, 0, left, low + pad, high - pad),
          half = (h * rise * main[4]) / 2,
          start = -(half + side / 2);
        letters(icon, start + side / 2, (low + high) / 2 - size / 2, size);
        letters(main, start + side + half, (low + high) / 2 - h / 2, h);
        return faces;
      }
    }
  }
  const h = fit(main, from, to, low + pad, high - pad);
  letters(main, (from + to) / 2, (low + high) / 2 - h / 2, h);
  return faces;
}

/** Where the lamps over a board of `wide` metres stand, to the right of its middle. */
export function lampsOver(wide) {
  const n = Math.max(2, Math.round(wide / 1.7));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * wide);
}
