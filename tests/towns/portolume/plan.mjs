// Portolume, a small harbour on a warm coast that does not exist. Its lanes climb in terraces from the quay.
const ease = (n, a, b) => { const t = Math.max(0, Math.min(1, (n - a) / (b - a))); return t * t * (3 - 2 * t); };
const sea = [[-900, 118], [-250, 118], [-170, 108], [-120, 92], [-90, 74], [90, 74], [120, 92], [170, 112], [250, 122], [900, 122], [900, 900], [-900, 900]];
export const plan = {
  id: "portolume", title: "포르톨루메", english: { "포르톨루메": "Portolume" }, theme: "european", south: true, size: 480, seed: 5, poles: false,
  height: ([x, z]) => 2.6 + 34 * ease(50 - z, 0, 250) + 14 * ease(-z, 110, 240) + 8 * ease(Math.abs(x) - 60, 0, 180) * ease(60 - z, 0, 160),
  zoneAt: ([x, z]) => (z > 57 && Math.abs(x) < 100 ? "jetty" : z < -165 ? (x < -60 ? "wood" : "farm") : Math.abs(x) > 205 || z > 62 ? "meadow" : z > -40 && Math.abs(x) < 110 ? "burgher" : z > -112 ? "row" : "cottage"),
  sea, shore: sea.slice(1, -3),
  streets: [
    { kind: "tertiary", lanes: 2, w: 7, p: [[-240, 78], [-150, 66], [-100, 50], [100, 50], [150, 70], [240, 88]] },
    { kind: "minor", p: [[-170, 6], [-100, 2], [100, 2], [180, 10]] },
    { kind: "minor", p: [[-190, -52], [-100, -46], [100, -46], [190, -48]] },
    { kind: "minor", p: [[-200, -108], [0, -98], [200, -104]] },
    { kind: "minor", p: [[-100, 50], [-100, 2], [-100, -46], [-104, -103]] },
    { kind: "minor", p: [[-36, 50], [-36, 2]] }, { kind: "minor", p: [[28, 50], [28, 2]] },
    { kind: "minor", p: [[0, 2], [0, -46], [0, -98], [30, -165], [40, -240]] },
    { kind: "minor", p: [[100, 50], [100, 2], [100, -46], [100, -101]] },
    { kind: "minor", p: [[-150, 66], [-170, 6], [-190, -52], [-200, -108]] },
    { kind: "minor", p: [[150, 70], [180, 10], [190, -48], [200, -104]] },
  ],
  quays: [[15, [[-88, 74.5], [88, 74.5]]]],
  landmarks: [{ kind: "square", x: -4, z: 26 }, { kind: "townhall", x: 0, z: -14 }, { kind: "church", x: 52, z: -72 }, { kind: "vineyard", ring: [[60, -128], [150, -128], [150, -160], [60, -160]] }],
  tall: [["lighthouse", 150, 104, 0, 11]],
};
