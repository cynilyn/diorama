// What stands in the way into a car park and into the parking below an estate. A large car park has a
// booth on an island, with a ticket machine and an arm for the way in and for the way out. A small one
// has a machine and one arm. Nothing here has a name or a text. Drawn with the pen of neighborhood.js,
// u across the way in and v along it, in metres. Where the gates are, maker/ways-in.mjs decides.

import * as T from "three";
import { RAMP } from "./estate-grounds.js";

const LIT = -3; // code of the `facade` attribute, see region.js
/** The ground that each kind stands on, across the way in and along it. */
export const STANDS = { booth: [8, 8], machine: [6.6, 3], ramp: [RAMP.wide, RAMP.long] };

const C = Object.fromEntries(
  Object.entries({
    kerb: "#cfc7b8", glass: "#465a62", bronze: "#4a4844", ledge: "#e4dcc8", stone: "#c9c0ab", yellow: "#f0bd45", red: "#cf5744", white: "#fbf7e8",
    screen: "#9fd0dc", dark: "#23272a", canopy: "#8fa9ad", asphalt: "#6f7678", glow: "#ffdc9a",
  }).map(([key, hex]) => [key, new T.Color(hex)]),
);

/** A barrier: its case at `u`, `v`, and the arm to `tip`, which rises by `rise` metres. */
function arm(p, u, v, tip, rise, foot, compact) {
  p.box(u, v, 0.45, 0.45, foot, 1.15, C.yellow);
  const at = (t) => [u + (tip - u) * t, 1 + rise * t, v],
    n = compact ? 1 : 4;
  for (let i = 0; i < n; i++) p.bar(at(i / n), at((i + 1) / n), 0.13, i % 2 ? C.white : C.red);
}
function machine(p, u, v, foot, compact) {
  p.box(u, v, 0.5, 0.6, foot, 1.5, C.ledge, C.bronze);
  if (!compact) p.box(u, v, 0.54, 0.3, 0.95, 1.3, C.screen, C.screen, LIT);
}

/** `foot` is how deep it reaches into the ground. Traffic keeps right, so the way in is where u is below 0. */
export function drawParkGate(p, { booth, foot }, compact) {
  if (!booth) {
    p.box(3, 0, 0.9, 2.6, foot, 0.14, C.kerb);
    machine(p, 3, -0.8, foot, compact);
    arm(p, 3, 0.7, -2.5, 0.7, foot, compact);
    return;
  }
  p.box(0, 0, 1.7, 7.6, foot, 0.14, C.kerb);
  p.box(0, 0, 1.4, 2.2, foot, 1, C.stone);
  p.box(0, 0, 1.36, 2.16, 1, 2.3, C.glass, C.glass, LIT);
  p.box(0, 0, 1.9, 2.8, 2.3, 2.5, C.bronze, C.ledge);
  // Each driver finds the machine on the left, a few steps before the arm.
  for (const side of [-1, 1]) {
    machine(p, 0, side * 3.2, foot, compact);
    arm(p, side * 0.55, side * -1.7, side * 3.7, side < 0 ? 2.3 : 0, foot, compact);
    // Nobody drives around the arm.
    for (const v of [-1.7, 0, 1.7]) p.box(side * 3.95, v, 0.2, 0.2, foot, 0.8, C.yellow);
  }
}

/** The mouth of the parking below, at v = 0, under a roof that sinks into the lawn with the ramp. */
export function drawRamp(p, { foot }, compact) {
  const { wide, long } = RAMP,
    half = wide / 2,
    [high, low] = [3.3, 0.7];
  for (const side of [-1, 1]) {
    const u = side * (half - 0.2);
    // Walls in steps below the slope of the roof.
    for (let k = 0; k < 3; k++) p.box(u, (long * (k + 0.5)) / 3, 0.4, long / 3, foot, low + ((high - low) * (2 - k)) / 3 + 0.05, C.stone);
    // And what is left between them and the roof, seen from both sides.
    for (const under of [false, true]) p.slope([[side * half, high, 0], [side * half, low, long], [side * half, 0, long], [side * half, 0, 0]], C.stone, under);
  }
  p.slope([[-half - 0.2, high, -0.5], [half + 0.2, high, -0.5], [half + 0.2, low, long], [-half - 0.2, low, long]], C.canopy);
  p.box(0, long, wide, 0.4, foot, low, C.stone);
  // It is dark inside.
  p.box(0, 2.4, wide - 0.8, 0.2, foot, high - 0.6, C.dark);
  p.box(0, -0.1, wide + 0.4, 0.4, high - 0.55, high, C.bronze, C.ledge);
  if (compact) return;
  p.box(0, -0.35, wide - 0.6, 0.12, high - 0.45, high - 0.1, C.yellow);
  p.box(0, 0.4, wide - 1.4, 0.2, high - 0.68, high - 0.58, C.glow, C.glow, LIT);
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) p.box(side * (half - 0.2), -0.08, 0.42, 0.1, 0.2 + k * 0.7, 0.55 + k * 0.7, C.yellow);
}
