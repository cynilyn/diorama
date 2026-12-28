// Builds an invented town from its plan, as the files that the engine reads. tools/build.mjs calls it.
// The plan tells the coast, the main streets and the places by hand. Everything in between follows
// from rules: lanes divide the blocks, the blocks are divided into lots, and each lot gets a building
// that suits its street. The same plan always gives the same town.
import { encodeRecords } from "./records.mjs";
import { outlineHash } from "../engine/outline-hash.js";
import { encodeFlow, encodeWidths, LANE } from "../engine/road-flow.js";
import { pavementOf, ROAD_METRES } from "../engine/road-metres.js";
import { along, areaOf, between as roomBetween, boxAround, coastOf, crossesOf, curve, gap, grown, inside, lengthOf, meet, middleOf, randomizerAt, rectangle, ringOf, toLine, withinSquare } from "./geometry.mjs";
import { englishNames } from "./english-names.mjs";
import { STEEP, steepest } from "./faults.mjs";
import * as korea from "./themes/korea.mjs";
import * as hongKong from "./themes/hong-kong.mjs";
import { alongShore, offBanks, offTall, playgroundsBeside, rowsBeside, sitesAround } from "./mends.mjs";
import { bent, linked, lowered, winding, withValleys, withFarms } from "./countryside.mjs";
import * as european from "./themes/european.mjs";
import { cabinsOver, eased, HEIGHTS, roped, turnAt, TURNS } from "./cables.mjs";
import { farmLanes } from "./farm-lanes.mjs";
import { graded } from "./grade.mjs";
import { bordersOf, halvesOf } from "./halves.mjs";
import { hilled, withHills } from "./hills.mjs";
import { isAlpine, withCrags } from "./crags.mjs";
import { idleGround } from "./idle.mjs";
import { infill } from "./infill.mjs";
import { lotsOf, roomOn, shaped, shedOn } from "./lots.mjs";
import { withHalls, withLastPylons, withRangeParks } from "./annexes.mjs";
import { rowsOf } from "./rows.mjs";
import { alongStreets, greensOf, ledOn } from "./settle.mjs";
import { slopeOf, steepParts, TILLED } from "./slopes.mjs";
import { ROOM, withStations } from "./stations.mjs";
import { lightsOf, settleStops } from "./stops.mjs";
import { blocksOf, divide, JOIN, join, knot } from "./streets.mjs";
import { createTaken, exitsOf, fairwayOf, forecourtsOf, pavedBeside, PYLON, streetThing, thingsOf, viewsOf } from "./taken.mjs";
import { alleys, frontage, joinPaths, trimmed } from "./links.mjs";
import { tramLine } from "./tram-line.mjs";
import { alongPond, bedOf, besidePond, besideWater, crossesPond, leveesOf, POND, pondsOf, shoresOf, streamOf, WATER } from "./water.mjs";
import { carParkWays, clearAt, estateMouths, isInner } from "./ways-in.mjs";
import { crossingsAt } from "./crossings.mjs";
import { aroundLandmarks, forEngine, settleLandmarks } from "./landmarks.mjs";
import { hasGround, withCargo } from "./cargo.mjs";
import { LANDMARKS } from "../engine/landmark-kinds.js";
import { HIGH } from "../engine/cable-line.js";

const UNIT = 150, // metres
  PRECISION = 3000, // steps in a unit, 5 cm
  SPACING = 3.75, // metres between two heights, or nearly so, as each part of the map has a whole number of them
  CHUNK = 150; // metres of a part of the map at most
const areaKinds = ["residential", "industrial", "commercial", "school", "hospital", "military", "cemetery", "farmland", "grass", "park", "golf", "wood", "sand", "playground", "pitch", "water"],
  roadKinds = ["path", "service", "minor", "tertiary", "secondary", "primary", "trunk", "motorway", "rail", "runway"],
  waterKinds = ["drain", "stream", "river"];
/** Metres that the carriageway of a bridge is wide at least, or the engine draws no deck. */
const DECK = 6;
/** Metres of the radius of the sharpest bend of a tram, from one of its stops to the next and to the ends of its line, and between two lines. */
const BEND = 15,
  CALL = 30,
  APART = 9;
const BEACH = 45; // metres from the end of a street to the shore that still close a block
const CLEAR = 42; // metres from the lights of a junction to the first lane, where there is another place for it

/** The zones that zoneAt() may tell, of every style. The names are the same everywhere, and those of a European town come on top. */
export const ZONES = european.zones;
const themeOf = (plan) => (plan.cityStyle === "hong-kong" ? hongKong : plan.theme === "european" ? european : korea);
/** What a European town has for a zone of Korean houses. */
const THERE = { centre: "burgher", waterfront: "burgher", old: "row", villa: "row", hill: "row", yard: "row", estate: "row", village: "cottage", hamlet: "cottage" };
/** Landmarks that stand among fields, where a farm track leads to. */
const LONELY = new Set(["vineyard", "windmill", "ruin", "castle", "abbey", "fair", "tulips", "farmstead", "cargo"]);
/** What models put into the plan, but the engine reads from places.js. */
const ELSEWHERE = new Set(["themes", "regulars", "places"]);
/** Where the ground between the houses is paved, so that what is left of it needs a use. */
const LIVED = new Set(["old", "village", "hamlet", "centre", "villa", "hill", "waterfront"]);

/** What a plan may leave out, as a town needs no sea, no railway and no place drawn by hand. */
const optional = {
  island: [], sea: [], shore: [], rail: [], streams: [], ponds: [], fences: [], underpasses: [], flyovers: [], holes: [], ranges: [], subways: [], powerLines: [], cableCars: [], trams: [], paths: [], stations: [], sites: [], landmarks: [], pitches: [],
  playgrounds: [], parking: [], areas: [], fuel: [], tall: [], quays: [], aprons: [], rows: [], piers: [], stops: [], sites3d: [], poles: true,
};
/** What the engine knows how to draw, by the part of the plan that names it. */
export const KINDS = {
  theme: ["korean", "european"],
  known: ["store", "bigbox", "hospital", "culture", "arena", "civic", "market", "terminal", "campus", "school", "hotel", "hanok", "fire", "bath", "church", "kindergarten", "parkingtower", "parkingdeck", "inn", "construction", "metro", "post", "police", "hall"],
  look: { hanok: ["straw", "temple", "house"], culture: ["theatre"], arena: ["open"] },
  tall: ["chimney", "mast", "lighthouse", "silo", "tank", "watertower", "lookout"],
  landmark: Object.keys(LANDMARKS),
  sport: ["", "soccer", "basketball", "tennis", "badminton", "volleyball", "jokgu", "baseball", "running", "skateboard", "gateball"],
  street: ["service", "minor", "tertiary", "secondary", "primary"],
  water: waterKinds,
  area: areaKinds.filter((kind) => !["military", "golf", "playground", "pitch", "water"].includes(kind)),
};
const check = (what, kind) => {
  if (!KINDS[what].includes(kind)) throw new Error(`The plan has a ${what} of the kind "${kind}". Those that can be drawn are ${KINDS[what].map((name) => `"${name}"`).join(", ")}.`);
};
/** What the parts of a plan may tell that are objects. */
const words = {
  streets: ["kind", "p", "lanes", "w", "straight", "blind", "name"],
  streams: ["kind", "p", "w", "deep", "straight", "name"],
  ponds: ["p", "level", "name"],
  underpasses: ["kind", "p", "w", "open", "name"],
  flyovers: ["kind", "p", "lanes", "w", "straight", "name"],
  stations: ["name", "x", "z", "own", "turn", "ground", "bent"], // the last three are for withStations() to tell
  subways: ["name", "x", "z", "exits"],
  powerLines: ["p", "kv", "circuits"],
  cableCars: ["p", "high"],
  trams: ["p", "stops"],
  sites: ["keep", "buildings", "known", "name", "estate"],
  areas: ["kind", "ring"],
  landmarks: ["kind", "x", "z", "turn", "look", "wide", "deep", "name", "ring"],
};
const short = (value) => String(JSON.stringify(value)).slice(0, 60);
/** Throws unless `p` is a list of at least `least` points. */
function points(what, p, least) {
  if (!Array.isArray(p) || p.length < least || !p.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite)))
    throw new Error(`${what} takes a list of ${least} or more points [x, z], not ${short(p)}.`);
}
const completed = new WeakSet();
/**
 * The sea around the `island` of a plan and its shore. The sea is one outline that goes around the island,
 * there and back along the same line, so that all rules can ask what lies inside of it.
 */
function aroundIsland({ size, island, sea = [], shore = [] }) {
  points("`island`, the outline of the land,", island, 6);
  points("`island`, the outline of the land, without those told twice,", island.filter((q, i) => gap(q, island.at(i - 1)) > 0.01), 6);
  const coast = coastOf(island),
    around = [...coast, coast[0]];
  if ((sea.length || shore.length) && String(shore) !== String(around)) throw new Error("A plan has an `island` or a `sea` with a `shore`, not both. The sea around an island comes by itself.");
  const far = 2 * size;
  if (coast.some((q) => q.some((n) => Math.abs(n) > size / 2 - 8))) throw new Error(`The \`island\` has to lie within the town, which reaches ${size / 2} m from its middle, with some sea around it.`);
  return { sea: [[-far, coast[0][1]], [-far, -far], [far, -far], [far, far], [-far, far], [-far, coast[0][1]], ...around], shore: around };
}
/** The season in which the page opens, if not in summer: that of the plan, or else of the market on its square. */
const seasonOf = ({ season, weather, landmarks }) => {
  if (weather === "snow") return "winter"; // it falls in no other
  const its = season ?? landmarks.map(({ look }) => ({ harvest: "autumn", christmas: "winter" })[look]).find(Boolean);
  return its === "summer" ? undefined : its;
};
/** The plan with all its parts. Throws if one is missing that every town needs, or if something in it has no meaning. */
export function complete(plan) {
  if (completed.has(plan)) return plan;
  for (const key of ["id", "title", "size", "seed", "height", "zoneAt", "streets"]) if (plan[key] === undefined) throw new Error(`The plan has no \`${key}\`.`);
  const known = new Set(["id", "title", "size", "seed", "height", "zoneAt", "streets", "metro", "cityStyle", "theme", "grid", "south", "bends", "english", "season", "weather", ...Object.keys(optional)]);
  for (const key of Object.keys(plan)) if (!known.has(key)) throw new Error(`The plan has \`${key}\`, which means nothing${ELSEWHERE.has(key) ? ` there. It belongs into places.js, as \`export const ${key} = […]\`` : ""}. See docs/plan.md.`);
  if (plan.theme !== undefined && !KINDS.theme.includes(plan.theme)) throw new Error(`The \`theme\` of a town is ${KINDS.theme.map((name) => `"${name}"`).join(" or ")}, not ${short(plan.theme)}.`);
  if (plan.english !== undefined && !(plan.english?.constructor === Object && Object.values(plan.english).every((name) => typeof name === "string" && name.trim() && !/[가-힣]/.test(name))))
    throw new Error(`\`english\` gives names of the plan in English, as { "광장": "Market square" }, not ${short(plan.english)}.`);
  if (plan.season !== undefined && !["spring", "summer", "autumn", "winter"].includes(plan.season)) throw new Error(`The \`season\` in which the page opens is "spring", "summer", "autumn" or "winter", not ${short(plan.season)}.`);
  if (plan.weather === "snow" && (plan.season ?? "winter") !== "winter") throw new Error(`Snow falls in winter alone, but the \`season\` of the plan is "${plan.season}". Leave out one of the two.`);
  if (plan.weather !== undefined && !["clear", "cloudy", "rain", "snow"].includes(plan.weather)) throw new Error(`The \`weather\` in which the page opens is "clear", "cloudy", "rain" or "snow", not ${short(plan.weather)}.`);
  if (plan.grid !== undefined && typeof plan.grid !== "boolean") throw new Error(`\`grid\` is true or left out, not ${short(plan.grid)}.`);
  if (plan.south !== undefined && (typeof plan.south !== "boolean" || (plan.south && plan.theme !== "european"))) throw new Error(`\`south\` is true for a town of the European south, which has \`theme: "european"\` as well, or left out, not ${short(plan.south)}.`);
  if (plan.south) {
    const half = plan.size / 2;
    for (let x = 6 - half; x < half; x += 12) for (let z = 6 - half; z < half; z += 12) if (plan.zoneAt([x, z]) === "chalet") throw new Error(`zoneAt() tells "chalet" at [${Math.round(x)}, ${Math.round(z)}], but a town of the \`south\` has none. Take "cottage" there, or leave out \`south\`.`);
  }
  if (!(plan.size >= 300 && plan.size <= 1500)) throw new Error("The `size` of a town is 300 to 1500 metres.");
  if (plan.cityStyle !== undefined && plan.cityStyle !== "hong-kong") throw new Error("Unknown cityStyle. See docs/plan.md.");
  if (plan.cityStyle && plan.theme) throw new Error("A town has a `cityStyle` or a `theme`, not both. See docs/plan.md.");
  const all = { ...optional, ...plan };
  if (all.theme === "european") all.zoneAt = (q) => {
    const zone = plan.zoneAt(q);
    return THERE[zone] ?? zone;
  };
  // A town has one railway. As a list of one line, like the streets have it, it means the same.
  if (Array.isArray(all.rail?.[0]?.[0])) {
    if (all.rail.length > 1) throw new Error(`A town has one railway, and \`rail\` is its line, [[x, z], …], not a list of ${all.rail.length}. Leave the others out.`);
    [all.rail] = all.rail;
  }
  for (const [part, keys] of Object.entries(words))
    for (const one of all[part])
      for (const key of Object.keys(one)) if (!keys.includes(key)) throw new Error(`One of the \`${part}\` has \`${key}\`, which means nothing. It may have ${keys.map((name) => `\`${name}\``).join(", ")}.`);
  for (const { kind } of [...all.streets, ...all.underpasses, ...all.flyovers]) check("street", kind);
  for (const { kind } of all.flyovers) if (!["tertiary", "secondary", "primary"].includes(kind)) throw new Error(`A flyover is a tertiary, secondary or primary street, not a ${kind} one.`);
  for (const { kind, lanes, w = ROAD_METRES[kind] } of [...all.streets, ...all.flyovers]) {
    if (lanes === undefined) continue;
    if (![2, 4, 6, 8].includes(lanes)) throw new Error(`The \`lanes\` of a street count both directions and are 2, 4, 6 or 8, not ${short(lanes)}.`);
    if (lanes * LANE > w + 1e-6) throw new Error(`A ${kind} street that is ${w} m wide has no room for ${lanes} lanes. Give it a \`w\` of ${Math.ceil(lanes * LANE)} or more.`);
  }
  for (const { kind, w, deep = 0 } of all.streams) {
    check("water", kind);
    if (w !== undefined && kind !== "river") throw new Error(`Only a river can have a width \`w\` of its own. A ${kind} is ${WATER[kind].w} m wide.`);
    if (w !== undefined && !(w >= 10 && w <= 60)) throw new Error("A river is 10 to 60 metres wide.");
    if (!(deep >= 0 && deep <= 8)) throw new Error("The bed of a stream is 0 to 8 metres `deep`.");
  }
  for (const { kind } of all.areas) check("area", kind);
  for (const { known } of all.sites) {
    if (!known) continue;
    if (typeof known[0] !== "string") throw new Error(`The \`known\` of a site is ["name", "kind"], and its name is written on the building, not ${short(known)}. See docs/plan.md.`);
    check("known", known[1]);
    if (known[2] !== undefined && !KINDS.look[known[1]]?.includes(known[2]))
      throw new Error(`"${known[2]}" is no look of the kind "${known[1]}". There are ${Object.entries(KINDS.look).map(([kind, list]) => `${list.map((name) => `"${name}"`).join(" or ")} for "${kind}"`).join(", ")}.`);
  }
  for (const [kind, ...numbers] of all.tall) {
    check("tall", kind);
    if (!(numbers.length >= 4 && numbers.slice(0, 4).every(Number.isFinite))) throw new Error(`A ${kind} in \`tall\` is ["${kind}", x, z, width, height], not ${short([kind, ...numbers])}.`);
  }
  for (const site of all.sites3d) if (!(typeof site[0] === "string" && site.length === 4 && site.slice(1).every(Number.isFinite) && site[3] > 0)) throw new Error(`Each of \`sites3d\` is [name, x, z, size], not ${short(site)}.`);
  for (const pitch of all.pitches) {
    if (pitch.length !== 6 || ![0, 1, 3, 4, 5].every((i) => Number.isFinite(pitch[i]))) throw new Error("A pitch is [x, z, sport, wide, deep, turn].");
    check("sport", pitch[2]);
  }
  for (const { p } of all.ponds) points("The `p` of each of the `ponds`, its outline,", p, 3);
  all.ponds = all.ponds.map((pond) => ({ ...pond, p: ringOf(pond.p) }));
  for (const { p, level = 0 } of all.ponds) {
    if (Math.abs(areaOf(p)) < 60) throw new Error(`The pond at ${short(p[0])} is too small. An outline goes once around at least 60 m² of water.`);
    if (!(level >= 0 && level <= 650)) throw new Error(`The \`level\` of a pond is the height of its water in metres, from 0 to 650, not ${short(level)}.`);
  }
  for (const part of ["streets", "streams", "underpasses", "flyovers"]) for (const { p, kind } of all[part]) points(`The \`p\` of a ${kind} in \`${part}\``, p, 2);
  for (const part of ["paths", "fences", "rows"]) for (const p of all[part]) points(`Each of the \`${part}\``, p, 2);
  for (const hole of all.holes) {
    points("Each of the `holes`, from its tee to its green,", hole, 2);
    const l = lengthOf(hole);
    if (!(l >= 90 && l <= 550)) throw new Error(`The hole from ${short(hole[0])} is ${Math.round(l)} m long. It takes 90 to 550.`);
  }
  for (const ring of all.ranges) {
    points("Each of the `ranges`, the outline of a driving range,", ring, 3);
    const far = Math.max(...ring.flatMap((a) => ring.map((b) => gap(a, b))));
    if (far < 60 || Math.abs(areaOf(ring)) < 1800) throw new Error(`The driving range at ${short(ring[0])} is too small to play on. It takes some 30 by 60 m or more.`);
  }
  all.ranges = all.ranges.map(ringOf);
  points("`subways`, with `x` and `z`,", all.subways.map(({ x, z }) => [x, z]), 0);
  for (const { exits } of all.subways) if (exits) points("The `exits` of one of the `subways`", exits, 1);
  for (const { p, kv = 154, circuits = 2 } of all.powerLines) {
    points("The `p` of one of the `powerLines`, a pylon each,", p, 2);
    if (!PYLON[kv]) throw new Error(`The \`kv\` of a power line is ${Object.keys(PYLON).join(" or ")}, not ${short(kv)}.`);
    if (![2, 4].includes(circuits)) throw new Error(`A power line has 2 or 4 \`circuits\`, not ${short(circuits)}.`);
    p.forEach((q, i) => {
      const l = i ? gap(p[i - 1], q) : 150;
      if (!(l >= 60 && l <= 450)) throw new Error(`The pylons at ${short(p[i - 1])} and ${short(q)} are ${Math.round(l)} m apart. It takes 60 to 450.`);
    });
  }
  for (const { p, high = HIGH } of all.cableCars) {
    points("The `p` of one of the `cableCars`, the first station, the pylons and the last station,", p, 2);
    if (!HEIGHTS.includes(high)) throw new Error(`The pylons of a cable car are ${HEIGHTS.join(", ")} m \`high\`, not ${short(high)}.`);
  }
  all.cableCars = all.cableCars.map(eased);
  for (const { p } of all.cableCars) {
    p.forEach((q, i) => {
      const l = i ? gap(p[i - 1], q) : 100;
      if (!(l >= 35 && l <= 250)) throw new Error(`The cable car from ${short(p[i - 1])} to ${short(q)} spans ${Math.round(l)} m. It takes 35 to 250.`);
      if (i && i < p.length - 1) {
        const bend = turnAt(p, i);
        if (bend > TURNS) throw new Error(`The cable car bends by ${Math.round(bend)} degrees at ${short(q)}. It takes ${TURNS} at most.`);
      }
      if (Math.max(...q.map(Math.abs)) > all.size / 2 - 10) throw new Error(`A cable car stands at ${short(q)}, but it has to stay 10 m within the town.`);
    });
  }
  if (all.trams.length && all.theme !== "european") throw new Error('`trams` are those of an old European town. Write `theme: "european"`, or leave them out.');
  for (const [i, { p, stops = [] }] of all.trams.entries()) {
    points("The `p` of one of the `trams`", p, 2);
    points("The `stops` of one of the `trams`", stops, 0);
    const line = tramLine(p),
      long = lengthOf(line);
    for (const q of [p[0], p.at(-1)]) if (Math.abs(Math.max(...q.map(Math.abs)) - all.size / 2) > 1) throw new Error(`The tram ends at ${short(q)} within the town. Lead both ends of its line to the edge of the town.`);
    for (const q of stops) if (toLine(line, q).d > 8) throw new Error(`The tram stop at ${short(q)} is ${Math.round(toLine(line, q).d)} m from the line. Put it on the line.`);
    const runs = [0, ...stops.map((q) => {
      let [best, most] = [0, Infinity];
      for (let s = 0; s <= lengthOf(line); s += 1) if (gap(along(line, s), q) < most) [best, most] = [s, gap(along(line, s), q)];
      return best;
    }).sort((a, b) => a - b), lengthOf(line)];
    if (stops.length) for (let k = 1; k < runs.length; k++) if (runs[k] - runs[k - 1] < CALL)
      throw new Error(`The tram has ${Math.round(runs[k] - runs[k - 1])} m between ${k === 1 ? "the edge of the town and its stop" : "its stop"} at ${short(along(line, runs[k === 1 ? 1 : k - 1]).map(Math.round))}${k === 1 ? "" : k === runs.length - 1 ? " and the edge of the town" : " and the next one"}. It takes ${CALL} m or more.`);
    // It may not cross itself either.
    const places = Array.from({ length: Math.ceil(long / 3) }, (_, k) => along(line, k * 3));
    places.forEach((q, k) => places.slice(k + 20).forEach((o) => {
      if (gap(q, o) < APART) throw new Error(`The tram comes back to within ${APART} m of its own line at ${short(q.map(Math.round))}, and would run through itself.`);
    }));
    for (const { p: q } of all.trams.slice(0, i)) {
      const other = tramLine(q),
        met = places.find((o) => toLine(other, o).d < APART);
      if (met) throw new Error(`Two trams come within ${APART} m of each other at ${short(met.map(Math.round))}, and would run through each other. Keep their lines apart.`);
    }
    // The radius of a bend, from three points some metres apart.
    for (let s = 5; s < long - 5; s += 1) {
      const [a, b, c] = [s - 5, s, s + 5].map((d) => along(line, d)),
        twice = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])),
        radius = (gap(a, b) * gap(b, c) * gap(a, c)) / (2 * twice || 1e-9);
      if (radius < BEND - 0.5) throw new Error(`The tram turns with a radius of ${radius.toFixed(1)} m at ${short(b.map(Math.round))}. It takes ${BEND} m or more.`);
    }
  }
  for (const part of ["quays", "piers"]) for (const [, p] of all[part]) points(`The line in each of the \`${part}\`, after its width,`, p, 2);
  for (const part of ["parking", "aprons"]) for (const p of all[part]) points(`Each of the \`${part}\``, p, 3);
  for (const { ring, kind } of all.areas) points(`The \`ring\` of a ${kind} in \`areas\``, ring, 3);
  for (const part of ["playgrounds", "fuel", "stops"]) points(`\`${part}\``, all[part], 0);
  points("`stations`, with `x` and `z`,", all.stations.map(({ x, z }) => [x, z]), 0);
  if (all.rail.length) points("`rail`", all.rail, 2);
  if (all.island.length) Object.assign(all, aroundIsland(plan));
  if (all.sea.length) {
    points("`sea`", all.sea, 3);
    if (!all.shore.length) throw new Error("A `sea` needs a `shore`, the part of its outline where it meets the land. Without it nothing keeps the town from the water.");
    points("`shore`", all.shore, 2);
  }
  if (typeof all.poles !== "boolean") throw new Error(`\`poles\` is true or false, not ${short(all.poles)}.`);
  for (const part of ["stations", "subways"]) all[part] = all[part].map((station) => ({ ...station, name: String(station.name ?? "").trim() || "역" }));
  // A place that is only kept free needs no buildings.
  all.sites = all.sites.map((site) => ({ ...site, buildings: site.buildings ?? [] }));
  for (const { keep, buildings, estate, known } of all.sites) {
    points("The `keep` of each of the `sites`", keep, 3);
    if (estate !== undefined && (estate !== true || known || plan.cityStyle !== "hong-kong" ||
        buildings.length !== 1 || !hongKong.estatePodium(buildings[0])))
      throw new Error("Use estateSite(x, z) with the hong-kong cityStyle.");
    for (const { p, h, type, ...more } of buildings) {
      points("The `p` of a building", p, 3);
      if (!(h > 0 && h <= 600) || ![0, 1, 2, 3].includes(type)) throw new Error(`The building at ${short(p[0])} needs a height \`h\` in metres and a \`type\` of 0 to 3, not ${short(h)} and ${short(type)}.`);
      for (const key of Object.keys(more)) throw new Error(`The building at ${short(p[0])} has \`${key}\`, which means nothing. It may have \`p\`, \`h\` and \`type\`.`);
    }
  }
  // The ground ends at the edge of the town, and so do the streets, or cars would drive on through the air. The
  // curve comes first, as the points beyond the edge shape it.
  const half = all.size / 2,
    ending = (street) => {
      const line = street.straight ? street.p : curve(street.p); // which may swing out between points that lie within
      if (line.every((q) => q.every((n) => Math.abs(n) <= half + 0.01))) return [street];
      const parts = withinSquare(line, half).filter((p) => lengthOf(p) > JOIN);
      if (!parts.length) throw new Error(`The street (${street.kind}) from ${short(street.p[0])} lies beyond the town, which reaches ${half} m from its middle to each side.`);
      return parts.map((p) => ({ ...street, p, straight: true }));
    };
  all.streets = all.streets.flatMap(ending);
  all.flyovers = all.flyovers.flatMap(ending);
  // Water that ends right at the edge flows on beyond it, or its banks would end in a slanting cut before it.
  all.streams = all.streams.map((stream) => {
    const p = [...stream.p],
      beyond = (q, from) => {
        const l = gap(from, q) || 1,
          on = [0, 1].map((k) => q[k] + ((q[k] - from[k]) / l) * 30);
        return q.some((n) => Math.abs(Math.abs(n) - half) < 1) && q.every((n) => Math.abs(n) < half + 1) && on.some((n) => Math.abs(n) > half + 1) ? [on] : [];
      };
    return { ...stream, p: [...beyond(p[0], p[1]), ...p, ...beyond(p.at(-1), p.at(-2))] };
  });
  // Bays only find room along a straight lane, so those of an estate keep the corners that the plan tells.
  all.streets = all.streets.map((street) => (isInner(street, all.zoneAt) ? { ...street, straight: true } : street));
  const laid = withFarms(offTall(offBanks(ledOn(withStations(bent(withValleys(lowered(winding(linked(alongShore(sitesAround(rowsBeside(playgroundsBeside(all))))))))))))));
  settleLandmarks(laid);
  const made = roped(withHalls(withRangeParks(withLastPylons(alongStreets(hilled(withCrags(graded(withHills(aroundLandmarks(withCargo(laid)))))))))));
  completed.add(made);
  return made;
}

/**
 * What `zoneAt` tells for the ground within a block, as [zone, places], the zone with the most places
 * first. The middle alone would not do, as that of a crescent lies outside of it. Places that are `wet`
 * do not count, and a block without any other has no zone at all.
 */
export function zonesOf(ring, zoneAt, wet = () => false) {
  const found = new Map(),
    middle = middleOf(ring),
    [xs, zs] = [0, 1].map((k) => ring.map((q) => q[k])),
    step = Math.min(6, Math.sqrt(Math.abs(areaOf(ring))) / 5);
  let places = 0;
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step)
    for (let z = Math.min(...zs) + step / 2; z < Math.max(...zs); z += step) {
      if (!inside(ring, [x, z])) continue;
      places++;
      if (wet([x, z])) continue;
      const zone = zoneAt([x, z]) ?? null;
      found.set(zone, [...(found.get(zone) ?? []), [x, z]]);
    }
  if (!places && !wet(middle)) return [[zoneAt(middle) ?? null, [middle]]];
  return [...found].sort(([, a], [, b]) => b.length - a.length);
}

/** Leads the ends of streets that nearly reach the edge of the town up to it, but for those that meet another street there. */
function atEdge(streets, half) {
  const edge = rectangle(0, 0, 2 * half, 2 * half);
  for (const { p, blind } of streets)
    for (const i of blind ? [] : [0, p.length - 1]) {
      const { d, at } = toLine(edge, p[i], true);
      if (d > 0 && d < JOIN && inside(edge, p[i]) && !streets.some((o) => o.p !== p && toLine(o.p, p[i]).d < 0.01)) p[i] = at;
    }
  return streets;
}

/** Places along the quays of a European town at a river, where no sand lies before the wall. */
const quaySpots = (plan) => (plan.theme === "european" ? plan.quays.flatMap(([, p]) => Array.from({ length: Math.ceil(lengthOf(p) / 8) + 1 }, (_, i) => along(p, i * 8))) : []);

/** The streets, blocks and buildings of a plan, in metres. */
export function layOut(given) {
  const plan = complete(given),
    theme = themeOf(plan),
    half = plan.size / 2;
  const drawn = (street) => ({ ...street, p: street.straight ? [...street.p] : [...curve(street.p)] }),
    all = atEdge(join([...plan.streets.map(drawn), ...plan.flyovers.map((street) => ({ ...drawn(street), over: true }))], JOIN), half),
    // A flyover shares its ends with streets, but no point where it only passes over them.
    [streets, overs] = [false, true].map((over) => all.filter((street) => Boolean(street.over) === over).map((street) => (isInner(street, plan.zoneAt) ? { ...street, inner: true } : street))),
    things = [...thingsOf(plan, streets), ...forecourtsOf(plan, streets).map(({ ring }) => ({ kind: "forecourt", ring }))],
    streams = things.filter(({ kind }) => kind === "stream"),
    wet = (q) => inside(plan.sea, q) || streams.some(({ p, w }) => toLine(p, q).d < w / 2) || pondsOf(plan).some(({ p }) => inside(p, q));
  const line = (p) => ({ p: p.map((q) => [...q]) }),
    // The lanes end some metres before these, and the ground beside them is another block.
    barriers = ["railway", "sea", "stream", "flyover"].flatMap((kind) => things.filter((thing) => thing.kind === kind))
      .map(({ kind, p, reach }) => ({ kind, p, bank: reach, stop: Math.max(13, (reach ?? 0) + 1) }))
      .concat(pondsOf(plan).map(({ p }) => ({ kind: "pond", p: [...p, p[0]], bank: POND.bank, stop: POND.bank + 4 }))),
    walls = barriers.map(({ p }) => p),
    edge = [[-half, -half], [half, -half], [half, half], [-half, half], [-half, -half]];
  // The fences end at a street or a wall, and so do the underpasses, which divide the ground as well.
  // Copies of these, as join() moves the ends of all that it gets.
  const lines = [...plan.fences, ...plan.underpasses.map(({ p }) => p)],
    fences = join([...lines, ...streets.map(({ p }) => p), ...walls].map(line), 6).slice(0, lines.length),
    // A street that ends at the bank of the water or beside a railway closes its block all the same.
    // One that ends some way before the shore does so too, as nothing but the beach lies in between.
    gaps = streets.flatMap((street) => [street.p[0], street.p.at(-1)].map((q) => [q, street])).flatMap(([q, street]) => {
      const { blind } = street;
      // To a stream it is as far as the end of its bank.
      // From the ground of a station it goes on to its railway.
      const before = plan.stations.some(({ ground }) => ground && toLine(ground, q, true).d < 1);
      if (streets.filter(({ p }) => toLine(p, q).d < JOIN).length > 1) return [];
      const near = [...barriers.map(({ kind, p: wall }) => ({ ...toLine(wall, q), room: kind === "sea" ? BEACH : blind ? 0 : before ? ROOM.back + 2 : JOIN })), ...(blind ? [] : streams).map(({ p: water, reach }) => ({ ...toLine(water, q), room: reach + JOIN }))]
        .filter(({ d, room }) => d < room).sort((a, b) => a.d - b.d)[0];
      // Where a promenade runs along the shore, that one bounds the block.
      if (!near || near.d < 0.01 || streets.some((other) => other !== street && other.p.some((a, i) => i && meet(q, near.at, other.p[i - 1], a)))) return [];
      return [line([q, near.at])];
    }),
    // The lanes of an estate lie within its block and divide nothing.
    net = knot([...streets.filter(({ inner }) => !inner), ...walls.map(line), line(edge), ...fences, ...gaps]);
  const taken = createTaken();
  taken.add(...things);
  const keeps = taken.outlines(),
    // Beside the water or a railway a lane ends before it gets there.
    climbs = (line) => steepest(line, plan.height, (q) => barriers.some(({ p, stop }) => toLine(p, q).d < stop - 1)).steep >= STEEP.street - 0.02,
    beside = (line) => streams.some((stream) => besideWater(line, stream).length > 3 * stream.reach) || pondsOf(plan).some((pond) => alongPond(line, pond).length > POND.bank);
  // A lane that comes out right behind some lights leaves no room for the cars that wait there.
  const { signals, crossings } = lightsOf(plan),
    majors = streets.filter((street) => street.lanes),
    dear = (q) => {
      if (signals.some((o) => gap(o, q) < CLEAR)) return 20;
      const major = majors.find(({ p }) => toLine(p, q).d < 1);
      // Nor do cars get far between two mouths that follow each other closely.
      return major && [...streets, ...lanes].some(({ kind, p }) => p !== major.p && kind !== "service" && [p[0], p.at(-1)].some((o) => gap(o, q) > 1 && gap(o, q) < CLEAR && toLine(major.p, o).d < 1)) ? 10 : 0;
    };
  const lanes = [],
    gardens = [],
    parts = [],
    rows = [],
    areas = [],
    bare = [];
  const halves = blocksOf(net).map((block) => halvesOf(block, { zoneAt: plan.zoneAt, zonesOf: (part) => zonesOf(part, plan.zoneAt, wet) })),
    specOf = (ring) => theme.zones[zonesOf(ring, plan.zoneAt, wet)[0]?.[0]];
  // At the foot of a hill and beside the fields it is a narrow one, between two quarters a street like others.
  // No bridge is told for it, so that it ends before a stream.
  const over = (line) => streams.some(({ p, reach }) => p.some((b, i) => i && roomBetween(line, [p[i - 1], b]) < reach));
  for (const { p, parts: sides } of halves.flatMap((rings) => bordersOf(rings, { keeps, unfit: (line) => climbs(line) || beside(line) || over(line) }))) {
    const lived = sides.filter((ring) => specOf(ring)?.lanes && !(specOf(ring).rows && boxAround(ring).short < specOf(ring).deep)).length;
    if (lived) lanes.push({ kind: lived > 1 ? "minor" : "service", p, beside: true });
  }
  for (const ring of halves.flat()) {
    const zones = zonesOf(ring, plan.zoneAt, wet);
    if (!zones.length) continue;
    const [[zone, [place]]] = zones,
      places = zones.reduce((sum, [, list]) => sum + list.length, 0);
    if (!zone) {
      bare.push({ ring, place });
      continue;
    }
    const spec = theme.zones[zone];
    if (!spec) throw new Error(`zoneAt() tells "${zone}" around [${middleOf(ring).map(Math.round)}]. The zones are ${Object.keys(theme.zones).join(", ")}.`);
    areas.push({ kind: spec.area, ring, zone, place, others: zones.slice(1).map(([name, list]) => [name, list.length / places, list[list.length >> 1]]) });
    if (spec.rows) {
      // The yards behind two rows of houses, and no more: what was wider lay there as a wilderness of bushes.
      const { short } = boxAround(ring),
        unfit = (line) => climbs(line) || beside(line),
        least = 2 * spec.rows.deep[0] + spec.yard + 2 * (ROAD_METRES.minor / 2 + pavementOf({ kind: "minor" }));
      for (const part of short > spec.broad ? divide(ring, { least, ...spec.lanes }, { rand: randomizerAt(plan.seed, middleOf(ring)), lanes, walls: barriers, keeps, unfit, dear, edge }) : [ring]) rows.push({ ring: part, spec, zone });
      continue;
    }
    if (!spec.house) continue;
    const rand = randomizerAt(plan.seed, middleOf(ring));
    const unfit = (line) => climbs(line) || beside(line);
    // From the middle of one street to that of the next: a lot, and the halves of both with their pavements.
    const least = spec.lots.deep + 2 * (ROAD_METRES.minor / 2 + pavementOf({ kind: "minor" }));
    let rest = ring,
      ends = barriers;
    for (const wall of spec.lanes ? barriers.filter(({ kind }) => kind === "railway" || kind === "stream") : []) {
      const known = [...streets, ...lanes],
        options = { streets: [...known, { p: edge }], tunnels: plan.underpasses.map(({ p }) => p), least, keeps, unfit },
        // Where no other street comes along, one row of houses is worth it as well.
        served = ring.reduce((sum, a, i) => {
          const b = ring[(i + 1) % ring.length], q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          return sum + (known.some(({ p }) => toLine(p, q).d < 0.5) ? gap(a, b) : 0);
        }, 0),
        beside = frontage(rest, wall, { ...options, gardens: wall.kind === "railway" && spec.area === "residential" ? least + 2 * spec.lots.deep : 0 }) ??
          (served < 0.3 * boxAround(ring).long ? frontage(rest, wall, { ...options, least: spec.lots.deep + ROAD_METRES.minor / 2 + pavementOf({ kind: "minor" }) }) : null);
      if (!beside) continue;
      lanes.push({ kind: "minor", p: beside.lane, beside: true });
      ({ rest } = beside);
      // People grow vegetables on what is left along the railway.
      if (wall.kind === "railway" && spec.area === "residential") gardens.push(...beside.strips.map((ring) => ({ kind: "farmland", ring, zone })));
      ends = ends.filter((other) => other !== wall); // the lanes end on it
    }
    // At the edge of the town they go on, as the main streets do.
    for (const part of spec.lanes ? divide(rest, { least, ...spec.lanes }, { rand, lanes, walls: ends, keeps, unfit, dear, edge }) : [ring]) parts.push({ ring: part, spec, zone });
  }
  for (const lane of lanes.filter(({ beside }) => beside)) lane.p = trimmed(lane.p, [...streets, ...lanes.filter(({ p }) => p), { p: edge }], walls);
  // Streets keep their class where a lane ends on them.
  const sized = (road) => ({ w: ROAD_METRES[road.kind], ...road }),
    built = [...plan.sites.filter(({ buildings }) => buildings.length).map(({ keep }) => keep), ...plan.parking, ...plan.stations.map(({ ground }) => ground).filter(Boolean),
      ...plan.landmarks.filter(({ kind }) => !LONELY.has(kind)).map(({ ring }) => ring),
      ...things.filter(({ kind }) => kind === "exit" || kind === "fuel").map(({ room }) => room)], // stairs and pumps need a street
    paved = farmLanes(knot([...streets, ...lanes.filter(({ p }) => p).map((lane) => ({ ...lane, lane: true }))]), { ...plan, built }).map(sized);
  const stops = settleStops(plan, paved, signals),
    ways = carParkWays(plan, { streets: paved, things, stops, signals }),
    roads = knot([...paved, ...ways.flatMap(({ drives = [] }) => drives)]),
    mouths = [...ways.flatMap(({ mouth }) => (mouth ? [mouth] : [])), ...estateMouths(roads)];
  crossings.push(...crossingsAt(plan, mouths, { streets: roads, stops, signals, crossings }));
  const paths = joinPaths(plan.paths, roads, { wet, keeps, walls }).map((p) => ({ kind: "path", w: 2, p: curve(p) }));
  roads.push(...paths, ...alleys(paved.filter(({ lane }) => lane), [...roads, ...paths], { keeps, walls: [...barriers, ...plan.underpasses], unfit: climbs }));
  taken.add(...roads.map(streetThing));
  const decks = overs.map((road) => ({ w: ROAD_METRES[road.kind], ...road }));
  const buildings = plan.sites.flatMap((site, n) => site.buildings.map((b) => ({ ...b, site: n }))),
    hit = cabinsOver(plan),
    slope = heightOf(plan);
  for (const { ring, spec, zone } of rows) {
    const rand = randomizerAt(plan.seed, middleOf(ring)),
      free = (road) => {
        const open = taken.forHouse(ring, { faces: road, front: spec.rows.front - 0.05 });
        return (q) => Math.max(...q.map(Math.abs)) < half - 1.5 && open(q);
      };
    for (const { p, road } of rowsOf(ring, spec.rows, { roads, free, rand, height: slope })) {
      const own = randomizerAt(plan.seed + 1, middleOf(p)),
        busy = (road.busy ?? road.straight) || road.kind === "tertiary" || road.kind === "secondary";
      const h = spec.high(own);
      if (!hit(p, h)) buildings.push({ p, h, type: own() < spec.shops[busy ? 0 : 1] ? 2 : 0, zone });
    }
  }
  for (const { ring, spec, zone } of parts)
    for (const lot of lotsOf(ring, spec.lots, randomizerAt(plan.seed, middleOf(ring)))) {
      const middle = middleOf(lot),
        rand = randomizerAt(plan.seed + 1, middle),
        near = roads.map((road) => ({ road, d: toLine(road.p, middle).d - road.w / 2 })).filter(({ d }) => d < 60),
        major = ({ kind }) => kind === "secondary" || kind === "tertiary",
        reach = spec.lots.deep * 1.25;
      const facing = near.filter(({ road, d }) => d < reach && road.kind !== "path" && !road.drive).sort((a, b) => a.d - (major(a.road) ? 5 : 0) - b.d + (major(b.road) ? 5 : 0))[0];
      if (!facing) continue;
      if (rand() < spec.bare) {
        // Between homes such a lot is a kitchen garden. Bare paving would look like a mistake.
        if (spec.area === "residential") gardens.push({ kind: "farmland", ring: lot, zone });
        continue;
      }
      const house = spec.house(rand, major(facing.road));
      const { sizes, front, side } = house;
      const open = taken.forHouse(lot, { faces: facing.road, front }),
        free = (q) => Math.max(...q.map(Math.abs)) < half - 1.5 && open(q);
      // Where the usual house finds no room a smaller one is built, as people do.
      const room = [sizes, sizes.map(([, most]) => [5.5, most])].reduce((found, sizes) => found ?? roomOn(lot, { street: facing.road.p, sizes, side, free }), null);
      if (!room) continue;
      const built = theme.building({ room, house, zone, rand, seed: plan.seed, middle, signals, crossings, near, facing });
      if (hit(built.p, built.h)) continue;
      buildings.push(built);
      const size = spec.shed?.(rand),
        shed = size && shedOn(lot, room, size, { free, rand });
      if (shed && !hit(shed.p, shed.h)) buildings.push({ ...shed, zone });
    }
  const courts = forecourtsOf(plan, streets, true).map(({ ring }) => ring),
    greens = greensOf(plan).map(({ ring }) => ({ kind: "park", ring })),
    unused = {
      // A `keep` without a building is left free on purpose, and stalls are put up before a market.
      solid: [
        ...buildings.map(({ p }) => p), ...gardens.map(({ ring }) => ring), ...courts, ...greens.map(({ ring }) => ring), ...plan.areas.map(({ ring }) => ring),
        ...plan.sites.filter(({ buildings, known }) => !buildings.length || known?.[1] === "market").map(({ keep }) => keep), ...things.filter(({ kind, ring }) => ring && !["sea", "site", "forecourt"].includes(kind)).map(({ ring, room = ring }) => room),
      ],
      lines: [...roads.filter(({ kind }) => kind !== "path").map((road) => ({ p: road.p, reach: road.w / 2 + pavedBeside(road) })), ...things.filter(({ p, kind }) => p?.length && kind !== "row").map(({ p, w = 0, reach = w / 2 }) => ({ p, reach }))],
      half,
    },
    idle = idleGround(parts.filter(({ zone }) => LIVED.has(zone)), unused)
      .map((green) => ({ kind: plan.zoneAt(middleOf(green.ring)) !== "hamlet" ? "park" : slopeOf(green.ring, plan.height) < TILLED.korean ? "farmland" : "grass", ...green, idle: true })); // a kitchen garden between farmhouses, unless it is too steep for one
  // What the lots have left side by side takes another house, before a park or a bed is laid there.
  for (const { room, part: { spec, zone }, rand } of infill(parts.filter(({ zone }) => LIVED.has(zone) && zone !== "hamlet"), {
    roads, solid: buildings.map(({ p }) => p), taken, half, height: heightOf(plan), seed: plan.seed,
    greens: [...gardens, ...idle, ...greens, ...plan.areas].map(({ ring }) => ring).concat(courts, plan.sites.map(({ keep }) => keep)),
  })) {
    const { h: tall, type } = spec.house(rand, false),
      h = Math.min(tall, Math.max(4, Math.min(room.wide, room.deep) * 1.6)),
      p = shaped(room, rand);
    if (!hit(p, h)) buildings.push({ p, h, type, zone });
  }
  // Up to the nets of a driving range, and not only to the room that houses leave free around it.
  const nets = new Set(things.filter(({ kind }) => kind === "range").map(({ room }) => room)),
    margins = !plan.ranges.length ? [] : idleGround(parts, {
      ...unused, solid: [...buildings.map(({ p }) => p), ...unused.solid.filter((p) => !nets.has(p)), ...idle.map(({ ring }) => ring), ...plan.ranges], ranges: plan.ranges,
    }).map((green) => ({ kind: "grass", ...green }));
  const pockets = pocketsOf(parts, { roads, buildings, gardens: [...gardens, ...idle, ...margins], taken, half, part: plan.size / partsOf(plan), height: heightOf(plan), courts });
  const free = ({ ring }) => !keeps.some((keep) => ring.some((q) => inside(keep, q)) || keep.some((q) => inside(ring, q)));
  // Nobody floods a hillside. What is too steep for a field is a meadow.
  const meadows = steepParts(areas.filter(({ zone }) => zone === "farm").map(({ ring }) => ring), [...plan.areas.map(({ ring }) => ring), ...keeps], plan.height, half, TILLED[plan.theme]).map((part) => ({ kind: "grass", ...part }));
  return { streets: [...roads, ...decks], areas: [...areas, ...gardens.filter(free), ...meadows, ...greens, ...idle, ...margins, ...pockets], buildings, bare, ways, crossings };
}

// A small park in the corner of a quarter where no house has found room: metres along and away from the street, and from one to the next.
const POCKET = { sizes: [[9, 26], [7, 15]], least: 100, apart: 50, wall: 1.6, way: 2.2, walk: 1, slope: 4, most: 1, off: 0, mark: "pocket", zones: new Set(["villa", "old", "village", "hamlet", "hill"]) };
// A tree in a bed of flowers on what is left after that: no more than `most` in a quarter, and `off` metres from a park.
// Both keep as far from walls, ways and pavements (`wall`, `way`, `walk`), as they share the answers to that.
const CORNER = { ...POCKET, sizes: [[4, 9], [4, 7]], least: 20, apart: 16, slope: 0.6, most: 4, off: 22, mark: "corner" };
/** The pocket parks of a town and then its green corners, the largest rooms first, as areas with the mark `pocket` or `corner`. */
function pocketsOf(parts, { roads, buildings, gardens, taken, half, part, height, courts }) {
  const CELL = 8,
    solid = [...buildings.map(({ p }) => p), ...gardens.map((garden) => garden.ring), ...courts]
      .map((p) => ({ p, box: [0, 1].flatMap((k) => [Math.min(...p.map((q) => q[k])) - POCKET.wall, Math.max(...p.map((q) => q[k])) + POCKET.wall]) }));
  const kept = [],
    memos = new Map(), // of each quarter, as the corners ask for the same places as the parks
    away = (from, list, metres) => list.every((q) => gap(from, q) > metres);
  const roomsOf = (what) => parts.filter(({ zone }) => what.zones.has(zone)).flatMap(({ ring, zone }) => {
    const middle = middleOf(ring),
      streets = roads.filter(({ kind, drive }) => kind !== "path" && kind !== "service" && !drive),
      street = streets.map((road) => ({ road, d: toLine(road.p, middle).d })).sort((a, b) => a.d - b.d)[0]?.road;
    if (!street) return [];
    const open = taken.forHouse(ring, { faces: street, front: what.walk, side: what.walk }),
      found = [],
      cells = new Map(), // what is close to each square of CELL metres
      closeTo = (q) => {
        const [i, j] = q.map((n) => Math.floor(n / CELL)),
          key = `${i} ${j}`,
          own = cells.get(key) ?? {
            solid: solid.filter(({ box: [x0, x1, z0, z1] }) => x0 < (i + 1) * CELL && x1 > i * CELL && z0 < (j + 1) * CELL && z1 > j * CELL).map(({ p }) => p),
            ways: roads.filter(({ p, w }) => toLine(p, [(i + 0.5) * CELL, (j + 0.5) * CELL]).d < w / 2 + POCKET.way + CELL),
          };
        cells.set(key, own);
        return own;
      },
      // The engine draws the parts of the town one by one, and a park lies in one of them.
      free = (q) => {
        if (!q.every((n) => Math.abs(n) < half - 3 && Math.abs(((n + half) % part + part) % part - part / 2) < part / 2 - 1.5)) return false;
        const { solid, ways } = closeTo(q);
        return solid.every((p) => !inside(p, q) && toLine(p, q, true).d > what.wall) && ways.every(({ p, w }) => toLine(p, q).d > w / 2 + what.way) && open(q);
      },
      reach = Math.max(...ring.map((q) => gap(q, middle))),
      parks = kept.map((o) => middleOf(o.ring)).filter((q) => gap(q, middle) < reach + what.off),
      memo = memos.get(ring) ?? memos.set(ring, {}).get(ring),
      spare = (q) => away(q, parks, what.off) && away(q, found.map((o) => o.middle), what.apart);
    for (let n = 0; n < what.most; n++) {
      const room = roomOn(ring, { street: street.p, sizes: what.sizes, side: 0, free, spare, memo, least: what.least });
      if (!room) break;
      const levels = [...room.p, middleOf(room.p)].map(height);
      found.push({ kind: "park", ring: room.p, zone, [what.mark]: true, middle: middleOf(room.p), size: room.wide * room.deep, steep: Math.max(...levels) - Math.min(...levels) >= what.slope });
    }
    // The engine lays a park over a slope, but not over a steep one.
    return found.filter(({ steep }) => !steep);
  }).sort((a, b) => b.size - a.size);
  for (const what of [POCKET, CORNER])
    for (const { size, steep, middle, ...room } of roomsOf(what)) if (away(middle, kept.map((o) => middleOf(o.ring)), what.apart)) kept.push(room);
  return kept;
}

/** How many parts a town has from west to east, and from north to south. */
const partsOf = ({ size }) => Math.ceil(size / CHUNK);
/** The height of the ground of a complete() plan at a place, with the beds of its streams and its ponds. */
export function heightOf(plan) {
  const beds = plan.streams.map(streamOf).map(bedOf),
    ponds = pondsOf(plan);
  return (q) => {
    const h = plan.height(q);
    if (!(h > -0.01 && h <= 650)) throw new Error(`height() tells ${h} at [${q.map(Math.round)}]. It takes 0 to 650 metres, and the sea is at 0.`);
    const dry = beds.length ? Math.max(0, h - Math.max(...beds.map((bed) => bed(q)))) : Math.max(0, h);
    return ponds.reduce((now, pond) => besidePond(pond, q, now), dry);
  };
}
/** The heights of the ground, `cols` a row from the north-west and `step` metres apart. */
export function groundOf(plan) {
  const parts = partsOf(plan),
    cols = parts * Math.round(plan.size / parts / SPACING) + 1,
    step = plan.size / (cols - 1),
    half = plan.size / 2,
    height = heightOf(plan);
  const list = [];
  for (let j = 0; j < cols; j++)
    for (let i = 0; i < cols; i++) {
      const q = [-half + i * step, -half + j * step];
      // The shore comes down on the side of the land, so that the water stays level.
      const wet = inside(plan.sea, q) || toLine(plan.sea, q, true).d < 0.8 * step;
      list.push(wet ? 0 : height(q));
    }
  return { cols, step, list };
}

const units = (p) => p.map((q) => q.map((n) => n / UNIT));
/** Two lines beside the line of a railway, half the distance between tracks away from it. */
function tracksOf(p, off = 2.2) {
  return [-1, 1].map((side) => p.map((q, i) => {
    const [a, b] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]],
      l = gap(a, b);
    return [q[0] - ((b[1] - a[1]) / l) * off * side, q[1] + ((b[0] - a[0]) / l) * off * side];
  }));
}
const SHORTEST_DECK = 12.5; // metres; the engine draws none that is shorter than 12
/**
 * Cuts a street or a railway wherever it crosses a stream, as { ...road, bridge }. A bridge spans the
 * bed of the stream, and more of it where it crosses at a slant. Two that would touch are one. A path is cut only if
 * the `others` are told, the streets that its bridge keeps off, as its deck is wider than the path. It gets no bridge that would end in the water.
 */
export function bridged(road, streams, others = null) {
  const walk = road.kind === "path";
  if (walk && !others) return [road];
  const { p } = road,
    spans = [];
  let from = 0;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]],
      l = gap(a, b);
    for (const { p: water, span, edge } of streams)
      for (let k = 1; k < water.length; k++) {
        const [c, d] = [water[k - 1], water[k]],
          met = meet(a, b, c, d);
        if (!met) continue;
        const square = Math.abs((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])) / l / gap(c, d),
          slant = Math.max(0.5, square),
          middle = from + met[0] * l;
        spans.push([middle - span / slant, middle + span / slant, middle - edge / slant, middle + edge / slant]);
      }
    from += l;
  }
  if (!spans.length) return [road];
  spans.sort((m, n) => m[0] - n[0]);
  /** The places of a path from `start` to `end` that lie on a street, but for those that still run beside it at `end`. */
  const onStreet = (start, end) => {
    const near = (o, s) => toLine(o.p, along(p, s)).d < o.w / 2 + 0.5,
      met = others.filter((o) => o.kind !== "path" && !o.over && !near(o, end));
    return Array.from({ length: Math.floor(Math.abs(end - start) / 0.5) + 1 }, (_, i) => start + Math.sign(end - start) * i * 0.5).filter((s) => met.some((o) => near(o, s)));
  };
  /** Where the bridge of a path begins, from its end at `low` towards the water at `wet`: past the last street between them. */
  const clear = (low, wet) => {
    const way = Math.sign(wet - low),
      last = onStreet(low, wet).at(-1),
      at = last === undefined ? low : last + way * 0.5;
    return way > 0 ? Math.min(at, wet) : Math.max(at, wet);
  };
  const joined = [];
  for (const span of spans) {
    // A street between two waters keeps the bridges of a path apart.
    const apart = walk && joined.length && span[2] > joined.at(-1)[3] && onStreet(joined.at(-1)[3], span[2]).length;
    if (joined.length && !apart && span[0] < joined.at(-1)[1] + 6) {
      const last = joined.at(-1);
      [last[1], last[3]] = [Math.max(last[1], span[1]), Math.max(last[3], span[3])];
    } else joined.push(span);
  }
  /** The line between two distances from its start. */
  const piece = (low, high) => {
    const out = [along(p, low)];
    let at = 0;
    p.forEach((q, i) => {
      at += i ? gap(p[i - 1], q) : 0;
      if (at > low + 0.01 && at < high - 0.01) out.push(q);
    });
    return [...out, along(p, high)];
  };
  const parts = [];
  let done = 0;
  for (const [k, [m, n, wet, dry]] of joined.entries()) {
    if (walk && (wet < 0 || dry > from)) continue;
    let [low, high] = [Math.max(done, m), Math.min(from, n, joined[k + 1]?.[2] ?? from)];
    if (walk) {
      const [first, last] = [low, high];
      [low, high] = [clear(low, wet), clear(high, dry)];
      // Between two streets that leave too little room it reaches onto both alike, and so over the middle of neither.
      const lack = SHORTEST_DECK - (high - low);
      if (lack > 0) {
        low = Math.max(first, Math.min(low - lack / 2, last - SHORTEST_DECK));
        high = Math.min(last, low + SHORTEST_DECK);
      }
    }
    if (low > done + 0.01) parts.push({ ...road, p: piece(done, low), bridge: false });
    parts.push({ ...road, p: piece(low, high), bridge: true });
    done = high;
  }
  if (done < from - 0.01) parts.push({ ...road, p: piece(done, from), bridge: false });
  return parts;
}

/** The tracks of a plan. Both are cut at the same places, as they share their bridges. */
function railOf(plan, streams) {
  if (!plan.rail.length) return [];
  const parts = bridged({ kind: "rail", w: 5, p: curve(plan.rail) }, streams.filter(({ deep }) => deep)),
    ends = [0];
  for (const { p } of parts) ends.push(ends.at(-1) + p.length - 1);
  return tracksOf(parts.flatMap(({ p }, n) => (n ? p.slice(1) : p))).flatMap((p) =>
    parts.map((part, n) => ({ ...part, p: p.slice(ends[n], ends[n + 1] + 1) })));
}

/** All files of the town, by their names. `town` is what layOut() has made of the plan. */
/** Who is on the ground of a school with these known buildings: children, even beside a college, or students alone. */
export const levelOf = (kinds) => (kinds.includes("campus") && !kinds.some((kind) => kind === "school" || kind === "kindergarten") ? "u" : "1");
/** Whether an old hall is a temple by the last word of its name, such as 해조암, 솔바람사 and 숲속 산사, and so has a pagoda in its yard. */
const TEMPLE = /[가-힣]{2}(사|암|사찰|암자)$|^(절|큰절|사찰|산사|암자)$/,
  // Guest houses, dwellings of officials, dormitories, shrines of heroes and firms end in the same letter.
  OTHERWISE = /(객사|관사|기숙사|역사|회사|공사|사진사|여행사|현충사|충렬사|창렬사|의열사|충민사|숭렬사|포충사|출판사|표구사|이발사|변호사)$/;
export function isTemple(name) {
  const last = name.trim().split(/\s+/).at(-1);
  return TEMPLE.test(last) && !OTHERWISE.test(last);
}
export function filesOf(given, town = layOut(given)) {
  const plan = complete(given),
    ground = groundOf(plan),
    half = plan.size / 2 / UNIT,
    streams = plan.streams.map(streamOf);
  const encode = (items, write) => encodeRecords(items, PRECISION, write);
  const roads = [
    ...town.streets.flatMap((road) => (road.over ? [{ ...road, bridge: true }] : bridged(road, streams, plan.theme === "european" ? town.streets : null))),
    ...railOf(plan, streams),
  ].sort((a, b) => Number(Boolean(a.bridge)) - Number(Boolean(b.bridge)) || roadKinds.indexOf(a.kind) - roadKinds.indexOf(b.kind));
  // The ground that a plan lays over a zone is painted after it, or a wood would cover its clearings.
  const wood = areaKinds.indexOf("wood"),
    clearing = new Set(["cemetery", "farmland", "grass", "park", "sand"]),
    turf = plan.ranges.map((ring) => ({ kind: "grass", ring })), // within its nets nobody grows vegetables
    layer = (area) => (area.yard || clearing.has(area.kind) && (plan.areas.includes(area) || turf.includes(area)) ? Math.max(wood + 0.5, areaKinds.indexOf(area.kind)) : areaKinds.indexOf(area.kind));
  const spans = ({ p }) => [...roads.filter(({ bridge }) => bridge).map((road) => road.p), ...town.streets.filter(({ over }) => over).map((road) => road.p), ...plan.cableCars.map((rope) => rope.p)].flatMap((line) => crossesOf(p, line));
  // Works that no street parts from the fields around them lie in no block of their own, and get their yard here.
  const yards = plan.theme !== "european" ? [] : plan.sites.filter(({ keep, buildings }) => buildings.some(({ type, p }) => type === 3 && plan.zoneAt(middleOf(p)) === "works") &&
    !town.areas.some(({ kind, ring }) => kind === "industrial" && inside(ring, middleOf(keep)))).map(({ keep }) => ({ kind: "industrial", ring: keep, yard: true }));
  const areas = [
    ...town.areas,
    ...plan.areas,
    ...yards,
    ...turf,
    ...streams.filter(({ kind }) => kind === "river").flatMap((river) => leveesOf(river, (q) => (plan.areas.some(({ ring }) => inside(ring, q)) ? null : plan.zoneAt(q))).map((ring) => ({ kind: "grass", ring }))),
    ...plan.pitches.map(([x, z, , wide, deep, turn]) => ({ kind: "pitch", ring: rectangle(x, z, wide, deep, turn) })),
    // An island is a hole in the sea.
    ...(plan.island.length ? [{ kind: "water", ring: rectangle(0, 0, 2 * plan.size, 2 * plan.size), holes: [coastOf(plan.island)] }] : plan.sea.length ? [{ kind: "water", ring: plan.sea }] : []),
    // Nobody ploughs down to the water of a pond either.
    ...pondsOf(plan).flatMap(({ p }) => [{ kind: "grass", ring: grown(p, POND.bank - 2) }, { kind: "water", ring: p }]),
    // A river has shores like the sea. Its line stays as well, for all that keeps away from streams.
    ...streams.filter(({ kind }) => kind === "river").map((river) => ({ kind: "water", ring: shoresOf(river, [...spans(river), ...quaySpots(plan)]) })),
  ].sort((a, b) => layer(a) - layer(b));
  const { buildings } = town;
  const high = ground.list.reduce((most, m) => Math.max(most, m), 0),
    bytes = Buffer.alloc(ground.list.length * 2);
  ground.list.forEach((m, i) => bytes.writeUInt16LE(Math.round(m * 100), i * 2));
  const point = (n) => +(n / UNIT).toFixed(4);
  const region = {
    metadata: { metersPerUnit: UNIT },
    bounds: [-half, half, -half, half],
    chunks: [partsOf(plan), partsOf(plan)],
    precision: PRECISION,
    sites: viewsOf(plan).map((site) => ({ ...site, x: point(site.x), z: point(site.z) })),
    stations: [...plan.stations, ...plan.subways].map(({ name, x, z, turn }) => ({ name, x: point(x), z: point(z), ...(turn === undefined ? {} : { turn: +turn.toFixed(4) }) })),
    areaKinds, roadKinds, waterKinds,
    terrain: { cols: ground.cols, rows: ground.cols, spacing: ground.step / UNIT, low: 0, high: +high.toFixed(1), data: bytes.toString("base64") },
    areas: encode(areas, (w, a) => {
      w.uint(areaKinds.indexOf(a.kind));
      const rings = [a.ring, ...(a.holes ?? [])];
      w.uint(rings.length);
      for (const ring of rings) w.points(units(ring));
    }),
    roads: encode(roads, (w, r) => {
      w.uint(roadKinds.indexOf(r.kind) * 4 + (r.bridge ? 2 : 0));
      w.points(units(r.p));
    }),
    streams: encode(streams, (w, s) => {
      w.uint(waterKinds.indexOf(s.kind));
      w.points(units(s.p));
    }),
    buildings: encode(buildings, (w, b) => {
      w.uint(Math.max(3, Math.round(b.h)) * 4 + b.type);
      w.points(units(b.p));
    }),
  };
  const rounded = (p) => units(p).map((q) => q.map((n) => Math.round(n * PRECISION) / PRECISION));
  const known = {
    places: plan.sites.flatMap(({ known: told }, n) => {
      if (!told) return [];
      const own = buildings.flatMap((b, i) => (b.site === n ? [[i, outlineHash(rounded(b.p), PRECISION)]] : [])),
        [x, z] = middleOf(plan.sites[n].keep);
      return [{ name: told[0], kind: told[1], score: 9, x: point(x), z: point(z), id: `plan/${n}`, why: { tag: told[2] ?? (told[1] === "metro" ? plan.metro : told[1] === "hanok" && isTemple(told[0]) ? "temple" : undefined) }, buildings: own }];
    }),
    ...(plan.cityStyle === "hong-kong" && {
      estates: buildings.flatMap((b, i) => plan.sites[b.site]?.estate ? [i] : []),
    }),
    // The farmhouses and their sheds, all of which have a pitched roof.
    ...(buildings.some(({ farm }) => farm) && { farms: buildings.flatMap((b, i) => (b.farm ? [[i, outlineHash(rounded(b.p), PRECISION)]] : [])) }),
    // Rows of brick for workers.
    ...(buildings.some(({ zone }) => zone === "terrace") && { terraces: buildings.flatMap((b, i) => (b.zone === "terrace" ? [[i, outlineHash(rounded(b.p), PRECISION)]] : [])) }),
    stilts: buildings.flatMap((b, i) => (b.stilts ? [[i, outlineHash(rounded(b.p), PRECISION)]] : [])),
  };
  const flowing = (road) => (road.lanes ? { oneway: 0, lanes: road.lanes, bus: false } : null);
  const { signals } = lightsOf(plan),
    { crossings, ways } = town;
  const spot = (list) => list.map(([x, z], i) => [+(x / UNIT).toFixed(5), +(z / UNIT).toFixed(5), i + 1]);
  const fine = (n) => +(n / UNIT).toFixed(5);
  const steps = (p, grid = 1000) => {
    let [x, z] = [0, 0];
    return units(p).flatMap(([u, v]) => {
      const d = [Math.round(u * grid) - x, Math.round(v * grid) - z];
      x += d[0];
      z += d[1];
      return d;
    });
  };
  const landmarks = plan.landmarks.filter((landmark) => hasGround(landmark, town));
  const elders = plan.theme === "european" || plan.cityStyle ? [] : town.areas.filter(({ pocket, zone }) => pocket && (zone === "village" || zone === "hamlet")).map(({ ring }) => middleOf(ring).map(point));
  return {
    config: {
      ...(plan.cityStyle && { cityStyle: plan.cityStyle }), id: plan.id, title: plan.title, english: englishNames(plan), metro: plan.metro, theme: plan.theme, ...(isAlpine(plan) && { alpine: true }), ...(plan.south && { south: true }), ...(seasonOf(plan) && { season: seasonOf(plan) }), ...(plan.weather && plan.weather !== "clear" && { weather: plan.weather }),
      ...(landmarks.length && { landmarks: landmarks.map(forEngine) }),
    },
    region,
    "road-flow": {
      count: roads.length,
      data: encodeFlow(roads.map(flowing)),
      // The engine draws no deck that is narrower than this, and the street would dip into the stream.
      widths: encodeWidths(roads.map((road) => (road.bridge && road.kind !== "rail" ? Math.max(DECK, road.w) : road.lanes || (road.kind === "service" && road.w !== ROAD_METRES.service) ? road.w : null))),
    },
    streets: { stops: spot(settleStops(plan, town.streets, signals).map((q, i) => q ?? plan.stops[i])), crossings: spot(crossings), signals: spot(signals) },
    underpasses: { roads: plan.underpasses.map(({ p, ...road }) => ({ ...road, p: units(p) })) },
    grounds: {
      pitches: plan.pitches.filter(([, , sport]) => sport).map(([x, z, sport, wide, deep]) => [point(x), point(z), Math.round(wide * deep), sport]),
      // Children play on the ground of a school ("1"), students sit on that of a college ("u").
      schools: town.areas.filter(({ zone }) => zone === "school").map(({ ring }) => [
        ...middleOf(ring).map(point), Math.round(Math.abs(areaOf(ring))),
        levelOf(plan.sites.filter(({ known, keep }) => known && inside(ring, middleOf(keep))).map(({ known }) => known[1])),
      ]),
      parking: plan.parking.map((ring) => ["o", ...steps(ring)]),
      // The barriers of the car parks: where, the way in, whether somebody sits there, and the ground that is kept free.
      gates: ways.flatMap(({ gate }) => (gate ? [[...gate.at.map(point), ...gate.u.map((n) => +n.toFixed(4)), Number(gate.booth), ...steps(clearAt(gate))]] : [])),
      estates: town.areas.filter(({ zone }) => zone === "estate").map(({ place }) => place.map(point)),
      playgrounds: plan.playgrounds.map((q) => q.map(point)),
      parks: [],
    },
    outdoors: {
      golf: plan.holes.map((hole) => ["f", steps(fairwayOf(hole))]), ranges: plan.ranges.map((ring) => steps(ring)), rows: plan.rows.map((p) => steps(p)), trees: [],
      wires: plan.powerLines.map(({ p, kv = 154, circuits = 2 }) => [kv, circuits, steps(p), "t".repeat(p.length)]),
      ...(plan.cableCars.length ? { ropes: plan.cableCars.map(({ p }) => steps(p)) } : {}),
      ...(plan.cableCars.some(({ high }) => high) ? { ropeHigh: plan.cableCars.map(({ high = HIGH }) => high) } : {}),
      ...(plan.trams.length ? { trams: plan.trams.map(({ p, stops = [] }) => ({ p: tramLine(p).map((q) => q.map(fine)), stops: stops.map((q) => q.map(fine)) })) } : {}),
      tall: plan.tall.map(([kind, x, z, ...rest]) => [kind, point(x), point(z), ...rest]),
      // No fishing fleet and no yachts lie in a pond, so the engine has to know which are there: 1, or 2 if anglers have a hut at its last point.
      piers: plan.piers.map(([wide, p]) => {
        const there = pondsOf(plan).find(({ p: ring }) => crossesPond(p, ring));
        if (!there) return [wide, steps(p)];
        const [first, last] = [p[0], p.at(-1)].map((q) => inside(there.p, q));
        return [wide, steps(first && !last ? [...p].reverse() : p), first || last ? 2 : 1];
      }),
      quays: plan.quays.map(([wide, p]) => [wide, steps(p)]),
      aprons: plan.aprons.map((p) => steps(p)),
      exits: exitsOf(plan).map(({ at: [x, z] }, i) => [point(x), point(z), String(i + 1)]),
      fuel: plan.fuel.map((q) => q.map(point)),
      // The small parks of Korean villages, which lie around an old tree.
      ...(elders.length ? { elders } : {}),
      poles: plan.poles ? town.areas.filter(({ zone, place }) => place && themeOf(plan).poled.has(zone)).map(({ place }) => place.map(point)) : [],
    },
    known,
  };
}
