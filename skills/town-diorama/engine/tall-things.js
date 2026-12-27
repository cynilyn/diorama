// Chimneys, masts, lighthouses, silos, tanks, water towers and lookouts, where the plan has them. One without a
// height of its own gets one by its kind and width. Such a thing takes the place of a building there.

import * as T from "three";
import { addBar, addTurned } from "./bars.js";
import { inside } from "./block-paving.js";
import { european } from "./theme.js";

const VESSELS = new Set(["silo", "tank", "watertower"]);
const tone = (hex) => new T.Color(hex);
const white = tone("#ecebe2"),
  grey = tone("#c4c8c4"),
  pale = tone("#dfe2dc"),
  red = tone("#c4503d"),
  steel = tone("#a3adad"),
  dark = tone("#6b7675"),
  glass = tone("#8fb0b8"),
  wood = tone("#a57c55"),
  [brick, soot, stone] = ["#b06a50", "#6b463a", "#c3b596"].map(tone); // of a European one

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
/** Metres across and high of each kind, from the width that the map tells, which may be 0. */
const SHAPES = {
  chimney: (wide) => [clamp(wide || 4, 2.4, 9), clamp(28 + 6 * (wide || 4), 30, 75)],
  mast: () => [0.9, 42],
  lighthouse: () => [4.4, 13],
  silo: (wide) => [wide || 8, clamp(6 + 0.5 * wide, 8, 22)],
  tank: (wide) => [wide || 6, clamp(3.5 + 0.35 * wide, 4, 14)],
  watertower: (wide) => [clamp(wide, 8, 16), 32],
  lookout: (wide) => [clamp(wide || 11, 9, 16), 26],
};

/**
 * The things of the list `tall` of outdoors.js with the sizes that they get. Buildings that are the
 * same as a vessel get it as `b.vessel`, the others are what `free` holds. A `red` lighthouse stands
 * to the right of the way into a harbour, a white one to the left.
 */
export function planTall(tall, buildings, unit) {
  const free = [];
  for (const { kind, x, z, wide, high, red: warm } of tall) {
    if (!SHAPES[kind]) continue;
    const [across, rise] = SHAPES[kind](wide),
      own = { kind, x, z, wide: across, high: high || rise, red: warm };
    const b = VESSELS.has(kind) && buildings.find((o) => {
      const [x0, x1, z0, z1] = o.box;
      return x > x0 && x < x1 && z > z0 && z < z1 && inside([o.p], [x, z]) && !o.known;
    });
    if (b) {
      b.vessel = own;
      // The shade that it casts on the ground is that of what is drawn.
      b.h = own.high;
    } else free.push(own);
  }
  return free;
}

/** Draws one of them on the ground. */
export function addTall(batch, { kind, x, z, wide, high, red: warm }, { ground, unit, vertical }) {
  const y = ground(x, z),
    r = wide / 2 / unit,
    up = (metres) => y + metres * vertical;
  const turned = (rings, sides = 12, code) => addTurned(batch, x, z, rings.map(([h, share, color]) => [up(h), share * r, color]), sides, code);
  if (kind === "chimney" && european) {
    // Of brick, on a square foot, with a crown in steps.
    turned([[-1, 1.5], [high * 0.12, 1.45, brick], [high * 0.12, 1.55, stone], [high * 0.14, 1.55, stone], [high * 0.14, 0.95, stone]], 4);
    turned([
      [high * 0.1, 1.02], [high * 0.55, 0.82, brick], [high * 0.55, 0.88, soot], [high * 0.57, 0.88, soot], [high * 0.57, 0.81, brick], [high * 0.9, 0.68, brick],
      [high * 0.92, 0.82, stone], [high * 0.95, 0.86, stone], [high * 0.95, 0.72, soot], [high, 0.7, soot], [high, 0.5, dark], [high - 1.5, 0.5, dark],
    ]);
  } else if (kind === "chimney") {
    const body = high > 45 ? white : grey;
    turned([
      [-1, 1], [high * 0.62, 0.8, body], [high * 0.72, 0.77, red], [high * 0.82, 0.74, body],
      [high * 0.92, 0.71, red], [high, 0.68, body], [high, 0.5, dark], [high - 1.5, 0.5, dark],
    ]);
  } else if (kind === "silo" || kind === "tank") {
    const roof = high + Math.min(3, wide * 0.09);
    turned([[-1, 1], [high * 0.94, 1, pale], [high * 0.94, 1.02, grey], [high, 1.02, grey], [roof, 0.12, white], [roof, 0, white]], wide > 16 ? 24 : 14);
  } else if (kind === "watertower") {
    turned([[-1, 0.42], [high * 0.62, 0.3, grey], [high * 0.76, 1, pale], [high * 0.95, 1, white], [high, 0.5, grey], [high, 0, grey]], 16);
  } else if (kind === "lighthouse") {
    const paint = warm ? red : white;
    turned([
      [-1, 1.5], [0.9, 1.5, grey], [0.9, 0.95, grey], [high * 0.74, 0.62, paint], [high * 0.76, 0.95, paint],
      [high * 0.79, 0.95, paint], [high * 0.79, 0.45, grey], [high * 0.92, 0.45, glass], [high * 0.92, 0.6, paint], [high, 0.05, paint],
    ], 12);
  } else if (kind === "lookout") {
    // A ramp winds up around a slim core to a round deck under a flat roof.
    const TURNS = 3,
      STEPS = 20, // of a turn
      deck = high - 5,
      spot = (i, share, h) => [x + Math.cos((i / STEPS) * 2 * Math.PI) * share * r, up(h), z + Math.sin((i / STEPS) * 2 * Math.PI) * share * r],
      climb = (i) => 0.4 + ((deck - 0.4) * i) / (TURNS * STEPS);
    turned([[-2, 1.12], [0.3, 1.12, grey], [0.3, 0.24, grey], [high - 0.4, 0.22, white]], 20);
    for (let i = 0; i < TURNS * STEPS; i++) {
      addBar(batch, spot(i, 0.76, climb(i)), spot(i + 1, 0.76, climb(i + 1)), 1.5 / unit, wood);
      addBar(batch, spot(i, 0.97, climb(i) + 1.1), spot(i + 1, 0.97, climb(i + 1) + 1.1), 0.14 / unit, white);
      if (i % 2) continue;
      addBar(batch, spot(i, 0.97, climb(i)), spot(i, 0.97, climb(i) + 1.1), 0.1 / unit, white);
      if (i % 5 === 0) addBar(batch, spot(i, 0.24, climb(i) - 0.8), spot(i, 0.95, climb(i) - 0.3), 0.3 / unit, steel);
    }
    for (let i = 0; i < 6; i++) addBar(batch, spot((i * STEPS) / 6, 0.99, -1), spot((i * STEPS) / 6, 0.99, high - 0.5), 0.3 / unit, steel);
    turned([[deck - 0.9, 0.3], [deck - 0.3, 1.22, grey], [deck, 1.22, white], [deck, 0.24, wood]], 20);
    turned([[deck, 0.5], [high - 0.5, 0.5, glass]], 12, -3); // it shines at night
    for (let i = 0; i < STEPS; i++) {
      addBar(batch, spot(i, 1.18, deck + 1.1), spot(i + 1, 1.18, deck + 1.1), 0.16 / unit, white);
      addBar(batch, spot(i, 1.18, deck), spot(i, 1.18, deck + 1.1), 0.1 / unit, white);
    }
    turned([[high - 0.5, 0.2], [high - 0.5, 1.3, white], [high, 1.34, white], [high + 0.5, 0.3, wood], [high + 0.5, 0, wood]], 20);
  } else {
    turned([[-1, 1], [high * 0.5, 0.75, steel], [high, 0.45, steel], [high, 0, steel]], 8);
    // Aerials in rings of three around its top.
    for (const [n, h] of [high - 2.5, high - 8].entries())
      for (let i = 0; i < 3; i++) {
        const a = ((i + n / 2) / 3) * 2 * Math.PI,
          far = 1.5 / unit,
          [px, pz] = [x + Math.cos(a) * far, z + Math.sin(a) * far];
        addBar(batch, [px, up(h - 1.1), pz], [px, up(h + 1.1), pz], 0.45 / unit, white, { caps: true });
        addBar(batch, [x, up(h), z], [px, up(h), pz], 0.12 / unit, steel);
      }
  }
}
