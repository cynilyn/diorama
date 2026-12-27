// 다리: a small town for the tests only. A river and a stream run under streets of every width, as none of
// the other towns has a bridge of six lanes.
export const plan = {
  id: "bridges", title: "다리", size: 450, seed: 7,
  height: ([x]) => 6 + Math.max(0, x) / 60,
  zoneAt: ([x]) => (x < -90 ? "villa" : "old"),
  streets: [
    { kind: "primary", lanes: 6, w: 22, p: [[-225, -110], [225, -110]] },
    { kind: "secondary", lanes: 4, p: [[-225, 0], [225, 0]] },
    { kind: "tertiary", lanes: 2, p: [[-225, 110], [225, 110]] },
    { kind: "minor", p: [[0, -225], [0, 225]] },
    { kind: "minor", p: [[150, -225], [150, 225]] },
  ],
  stops: [[60, 5], [-150, 5], [60, 115], [4, 60], [154, -165]],
  streams: [{ kind: "river", w: 24, p: [[-90, -225], [-84, 0], [-90, 225]] }, { kind: "stream", p: [[75, -225], [80, 0], [75, 225]] }],
};
