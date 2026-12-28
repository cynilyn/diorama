// Klosterau, a village that does not exist, between an abbey and a fair, on a day of its autumn market.
export const plan = {
  id: "klosterau", title: "클로스터라우", english: { "클로스터라우": "Klosterau" }, theme: "european", size: 400, seed: 4, poles: false,
  height: ([x, z]) => 8 + 0.02 * (200 - z),
  zoneAt: ([x, z]) => (z < -120 ? "wood" : z > 20 && z < 110 && x < 60 && x > -100 ? "burgher" : "meadow"),
  streets: [
    { kind: "tertiary", lanes: 2, p: [[-200, 20], [-100, 20], [60, 20], [200, 20]] },
    { kind: "minor", p: [[-100, 20], [-100, 110], [60, 110], [60, 20]] },
    { kind: "minor", p: [[-20, 20], [-20, 110]] },
  ],
  streams: [{ kind: "stream", p: [[-155, -110], [-150, 20], [-150, 200]] }, { kind: "drain", p: [[165, -110], [165, 200]], straight: true }],
  paths: [[[-100, 95], [-195, 95]], [[135, 20], [140, 110], [195, 112]]],
  landmarks: [{ kind: "abbey", x: -40, z: -30 }, { kind: "fair", x: 100, z: 60 }, { kind: "square", x: 20, z: 65, look: "harvest" }],
};
