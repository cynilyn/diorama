// Local metres. Two lift lobbies and stairs face a 13 m east-west carriageway.
export function footbridge(key, x, z) {
  const steel = 0x416264, white = 0xf3e6cb, glass = 0x588a96, amber = 0xffba58;
  return {
    key, x: x / 150, z: z / 150, clearance: 0.001,
    box: [x - 9, x + 9, z - 30, z + 30].map(m => m / 150),
    lamps: [[0, -12], [0, 12]],
    draw(b) {
      const floor = 6.6;
      b.box(0, floor - 0.36, 0, 5, 0.72, 29, white);
      b.box(0, 10.1, 0, 5.5, 0.3, 30, steel);
      b.box(0, 10.3, 0, 1.8, 0.15, 29, 0xb7d8d5);
      for (let s of [-1, 1]) {
        b.box(2.45*s, 6.42, 0, 0.16, 0.29, 29, amber);
        b.box(2.31*s, 7.14, 0, 0.15, 1.08, 29, glass);
        b.box(2.31*s, 7.78, 0, 0.16, 0.15, 29, white);
        b.box(1.9*s, 9.89, 0, 0.15, 0.12, 28, 0xffedbb, 0, true, true);
        for (let k = -4; k <= 4; k++)
          b.box(2.3*s, 8.25, k * 3.5, 0.22, 3.4, 0.25, steel);
        // The transverse landing lets passengers reach the lift or either stair.
        b.box(0, 3.1, 11.5*s, 1.45, 6.2, 1.45, steel);
        b.box(0, 6.24, 15.9*s, 10, 0.72, 3.5, white);
        b.box(0, 5, 19*s, 4, 10, 3, glass);
        b.box(0, 10.12, 17.5*s, 10, 0.35, 7, steel);
        b.box(0, 8.9, 17.44*s, 3.8, 0.85, 0.15, 0x20548a);
        b.sign(0, 8.9, 17.34*s, 3.5, 0.7, s < 0 ? "灣海站" : "海濱", s < 0 ? 0 : Math.PI);
        for (const side of [-1, 1]) {
          const u = side * 3.65;
          b.box(u, 3.2, 16.65*s, 0.6, 6.4, 0.6, steel);
          b.box(side * 4.85, 8.35, 17.2*s, 0.22, 3.5, 0.22, steel);
          // Steps run away from the road, outside the through pavement.
          for (let k = 0; k < 38; k++) {
            const height = floor * (k + 1) / 38;
            const step = k < 6 ? b.box : b.beam;
            step(u, height - 0.13, s * (28.86 - (k + 0.5) * 0.295), 2.35, 0.26, 0.30, 0xc5c5b8);
          }
          for (const edge of [-1, 1]) {
            const a = u + 1.15 * edge;
            b.ridge([[a, 0, s*28.86], [a, floor, s*17.65]], 0.12, 1.05, steel);
            b.ridge([[a, 1.05, s*28.86], [a, floor+1.05, s*17.65]], 0.15, 0.09, amber);
          }
          b.shrub(side * 6.6, 0, s * 19, 1.5, 1.2);
        }
        b.person(s * 1.25, floor, 5*s, s < 0 ? 0 : Math.PI, 1);
      }
      b.person(0.42, floor, 0, 0, 1);
    },
  };
}
