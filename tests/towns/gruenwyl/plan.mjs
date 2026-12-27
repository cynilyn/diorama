// Grünwyl, a village in the high mountains that does not exist.
const ease = (n, a, b) => { const t = Math.max(0, Math.min(1, (n - a) / (b - a))); return t * t * (3 - 2 * t); };
const edge = (x) => -120 + 16 * Math.sin(x / 38) + 9 * Math.sin(x / 15 + 2);
export const plan = {
  id: "gruenwyl", title: "그륀빌", english: { "그륀빌": "Grünwyl" }, theme: "european", size: 500, seed: 11, poles: false,
  height: ([x, z]) => 10 + 0.05 * (250 - z) + 165 * ease(-z, 90, 235) * (0.8 + 0.2 * Math.sin(x / 34)) * (1 - 0.72 * Math.exp(-(((x + 55) / 48) ** 2))) + 9 * ease(Math.abs(x + 20), 60, 250),
  zoneAt: ([x, z]) => (z < edge(x) ? "wood" : Math.hypot(x - 45, z - 40) < 62 ? "row" : "chalet"),
  streams: [{ kind: "stream", deep: 2, p: [[-60, -250], [-52, -140], [-34, -40], [-40, 60], [-22, 160], [-30, 250]] }],
  streets: [
    { kind: "tertiary", lanes: 2, p: [[-250, 110], [-150, 92], [-60, 88], [10, 86], [90, 92], [170, 70], [250, 84]] },
    { kind: "minor", p: [[10, 86], [4, 40], [20, 0], [70, -8], [100, 30], [90, 92]] },
    { kind: "minor", p: [[-150, 92], [-168, 20], [-130, -50], [-70, -60], [0, -56]], blind: true },
    { kind: "minor", p: [[70, -8], [110, -50], [180, -60], [215, 0], [170, 70]] },
    { kind: "minor", p: [[-60, 88], [-110, 160], [-90, 250]] },
    { kind: "minor", p: [[90, 92], [110, 170], [190, 200], [250, 190]] },
  ],
  landmarks: [{ kind: "church", x: 55, z: 36 }, { kind: "chapel", x: 165, z: -20 }],
  stops: [[-100, 90], [140, 80]],
};
