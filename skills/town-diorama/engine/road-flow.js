// Direction, lanes and bus lanes of the roads of the regional map, in the order of
// region.json, and the widths of carriageways that follow from them.
// Pure data, which maker/town.mjs writes.

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const MOST_LANES = 8;

/** One letter for each road: { oneway: -1 | 0 | 1, lanes, bus }, or null if unknown. */
export const encodeFlow = (roads) =>
  roads
    .map((road) => {
      if (!road) return "-";
      const { oneway, lanes, bus } = road;
      return ALPHABET[oneway + 1 + 3 * Math.min(MOST_LANES, lanes) + (bus ? 27 : 0)];
    })
    .join("");
export function decodeFlow(text) {
  return Array.from(text, (letter) => {
    const n = ALPHABET.indexOf(letter);
    if (n < 0) return null;
    return { oneway: (n % 3) - 1, lanes: Math.floor((n % 27) / 3), bus: n >= 27 };
  });
}

/** Widths in steps of 0.2 m from 3 m, one letter for each road, or "-" for that of its class. */
// A width that found no letter would leave its place out and move all that follow, so those above 15.2 m go on after the alphabet.
const BEYOND = 0x100;
const letterOf = (n) => ALPHABET[n] ?? String.fromCharCode(BEYOND + n);
export const encodeWidths = (widths) => widths.map((w) => (w === null ? "-" : letterOf(Math.round((w - 3) * 5)))).join("");
export const decodeWidths = (text) =>
  Array.from(text, (letter) => (letter === "-" ? null : 3 + (ALPHABET.includes(letter) ? ALPHABET.indexOf(letter) : letter.charCodeAt(0) - BEYOND) / 5));

/**
 * Add `flow`, `major` and the measured width to `roads`, which are those of region.json in
 * their order. A road keeps the rank of its class, however narrow its carriageway is.
 */
export function applyFlow(roads, { count, data, widths }) {
  if (count !== roads.length) return false;
  const flows = decodeFlow(data),
    metres = decodeWidths(widths);
  roads.forEach((road, i) => {
    if (flows[i]) {
      road.flow = flows[i];
      road.ramp = isRamp(road);
      road.major = isMajor(road);
    }
    if (metres[i] !== null) road.w = metres[i];
  });
  return true;
}
/** Whether a road or a segment of one is a street with marked lanes. Slip roads are 7 m wide. */
export const isMajor = ({ major, w }) => major ?? w >= 9;
export const isRamp = ({ ramp, w }) => ramp ?? w === 7;
/** Whether a road has a shoulder on both sides, and no pavement. */
export const shouldered = (road) => road.kind === "motorway" || (road.kind !== "service" && isRamp(road));
/** Width of a road, or of the whole road that a segment belongs to, which may narrow at its ends. */
export const fullWidth = (o) => o.road?.w ?? o.w;
/** Whether a road is wide enough for paint, or has marked lanes on a narrow carriageway. */
export const isStreet = (o) => isMajor(o) || fullWidth(o) >= 6;
/** Whether two roads are of the same class, like both directions of a divided one. */
export const alike = (a, b) =>
  a.kind === b.kind && (a.flow && b.flow ? isRamp(a) === isRamp(b) : fullWidth(a) === fullWidth(b));
/** Metres of a crossing along its street, the same on every carriageway of that street. */
export function crossingDepth(o) {
  if (isMajor(o)) return o.kind === "tertiary" || fullWidth(o) < 12 && !o.flow ? 4.2 : 5;
  return fullWidth(o) >= 6 ? 3.4 : 2.6;
}
/** Marked lanes of one direction on a carriageway of its own. */
export const lanesOfOneWay = ({ flow, w }) =>
  flow ? (flow.bus ? 1 : Math.max(1, Math.round((w - 1) / 3.3))) : w >= 16 ? 3 : 2;
/** Metres that a marked lane takes at least. */
export const LANE = 2.7;
/** Marked lanes in each direction of a road with traffic both ways: as many as the map tells, if there is room for them. */
export const lanesEachWay = ({ flow, w }) =>
  flow?.lanes ? Math.max(1, Math.min(Math.round(flow.lanes / 2), Math.floor(w / 2 / LANE + 1e-6))) : w >= 12 ? 2 : 1;
/** 1 along the points of a road, -1 against them, or 0 with traffic both ways or unknown. */
export const travelOf = ({ flow }) => flow?.oneway ?? 0;

/** Kind and points of every road of region.json, and whether it is a slip road, read as region.js does. */
export function decodeRoads({ roadKinds, precision, roads: { count, data } }) {
  const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  let i = 0,
    x = 0,
    z = 0;
  const uint = () => {
    let value = 0,
      shift = 0,
      byte;
    do {
      byte = raw[i++];
      value |= (byte & 127) << shift;
      shift += 7;
    } while (byte & 128);
    return value;
  };
  const signed = () => {
    const n = uint();
    return n & 1 ? -(n + 1) / 2 : n / 2;
  };
  return Array.from({ length: count }, () => {
    const code = uint(),
      kind = roadKinds[code >> 2];
    const p = Array.from({ length: uint() }, () => {
      x += signed();
      z += signed();
      return [x / precision, z / precision];
    });
    return { kind, ramp: Boolean(code & 1), bridge: Boolean(code & 2), p };
  });
}
