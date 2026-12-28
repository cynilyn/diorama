// What is wrong with a plan: what stands in the water or on a street, streets that end in the sea or
// climb too steeply, ground that is not level where it has to be. Each fault names its place, in the
// metres of the plan. tools/build.mjs prints them; a town without any is a sound one.
import { isAlpine } from "./crags.mjs";
import { LOFTY } from "./countryside.mjs";
import { along, areaOf, between, boxOf, crossesOf, curve, inside, lengthOf, meet, middleOf, rectangle, toLine, withinSquare } from "./geometry.mjs";
import { stationFaults } from "./stations.mjs";
import { AFTER, BEFORE, lightsOf, settleStops } from "./stops.mjs";
import { JOIN } from "./streets.mjs";
import { createTaken, exitsOf, fairwayOf, PYLON, STAIRS, streetThing, thingsOf, WIDE } from "./taken.mjs";
import { alongPond, besideWater, crossesPond, POND, pondsOf, streamOf } from "./water.mjs";
import { wayFaults } from "./ways-in.mjs";
import { bareSquares, foreignFaults, landmarkFaults, levelledFor } from "./landmarks.mjs";
import { ROAD_METRES } from "../engine/road-metres.js";
import { tramLine } from "./tram-line.mjs";
import { closestOn } from "../engine/closest-on.js";
import { CLIMBS, LOW, steepFrom, topsUnder } from "./cables.mjs";
import { planRopes, SWATH, tooLow } from "../engine/cable-line.js";

const UPHILL = 2.5; // metres that the ground along a stream may rise, as beds are cut through a low swell

const at = (q) => `[${q.map(Math.round).join(", ")}]`;
const overlap = (p, q) =>
  p.some((a) => inside(q, a)) || q.some((a) => inside(p, a)) ||
  p.some((a, i) => q.some((c, k) => meet(a, p[(i + 1) % p.length], c, q[(k + 1) % q.length])));

/**
 * What may not lie on what, by the kind of the thing that is laid later: metres to the edge of the
 * other from which on it counts. All that is not here may meet, as a street and a stream do.
 */
const water = { sea: 0, stream: 0, pond: 0 },
  EDGE = -0.3, // two that share an edge do not lie on each other
  placed = { flyover: 0, hole: EDGE, range: EDGE, exit: 0, pitch: EDGE, parking: EDGE, playground: EDGE, fuel: EDGE };
/** Metres from the middle of its line that a tram takes, how many places 2 m apart it may be off its street at a corner,
 * how far from the middle of the street it still runs along it, see tram-line.js, how many places it may be further off as it
 * turns within the carriageway, and how wide the street is, also at a stop. */
const TRAM = { half: 2.6, corner: 6, middle: 1.1, turn: 15, street: 6, call: 7.7 };
/** Metres that a lane without a pavement stays below, see docs/plan.md. */
const NARROW = 6;
/** Metres that a flyover needs from its end until a street fits below it, as the engine lets it climb. */
export const CLIMB = 97;
const APART = {
  hole: { sea: 0, railway: 0, flyover: 0, hole: EDGE },
  range: { ...water, ...placed, railway: 0 },
  exit: { ...water, ...placed, railway: 0 },
  pitch: { ...water, ...placed, railway: 0 },
  parking: { ...water, ...placed, railway: 0 },
  playground: { ...water, ...placed, railway: 0 },
  fuel: { ...water, ...placed, railway: 0 },
  tall: { ...placed, parking: undefined, railway: 0 }, // a lighthouse may stand in the water, and a mast in a car park
  pylon: { ...water, ...placed, railway: 0, site: EDGE, tall: 0 },
  ropeway: { ...water, ...placed, railway: 0, site: EDGE, tall: 0, pylon: 0, ropeway: 0 },
  row: { ...placed, exit: undefined, pylon: undefined, sea: 0, pond: 0, railway: 0 },
  // A street in a car park is an aisle of it, paths may lead anywhere, and rows of trees leave a gap at a street.
  street: { pond: 0, hole: -0.5, range: -0.5, exit: 0, pitch: -0.5, playground: 0, fuel: 0, tall: 0, pylon: 0, ropeway: 0 },
  lane: { pond: 0, hole: -0.5, range: -0.5, exit: 0, pitch: -0.5, playground: 0, fuel: 0, tall: 0, pylon: 0, ropeway: 0, parking: -0.5, site: -0.5 },
  path: {},
  // A petrol station takes the building of a site as its own, and a silo or a tank does so as well.
  building: { flyover: 0, hole: EDGE, range: EDGE, exit: 0, pylon: 0, ropeway: 0, building: 0, street: 0, sea: 0, pond: 0, stream: 1, railway: 3.5, pitch: EDGE, parking: EDGE, playground: EDGE },
  // The rules look for room in steps of half a metre, so a wall may be a hand's breadth over.
  house: { flyover: 0, hole: EDGE, range: EDGE, exit: 0, pylon: 0, ropeway: 0, building: 0, street: 0, sea: 0, pond: 0, stream: 1, railway: 3.5, pitch: EDGE, parking: -0.5, playground: -0.5, fuel: -0.5, tall: 0, site: -0.5, row: 0, underpass: 0 },
};
/** How many metres a line reaches into an outline, at its points and every metre between them. */
const depthIn = (line, ring) => Math.max(0, ...Array.from({ length: Math.ceil(lengthOf(line)) }, (_, i) => along(line, i)).concat(line).filter((q) => inside(ring, q)).map((q) => toLine(ring, q, true).d));
const closed = (ring) => [...ring, ring[0]];
/** Metres between two lines, 0 where they cross. */
const gap = (p, o) => (crossing(p, o) ? 0 : Math.min(...p.map((q) => toLine(o, q).d), ...o.map((q) => toLine(p, q).d)));
const crossing = (p, o) => p.some((b, i) => i && o.some((d, k) => k && meet(p[i - 1], b, o[k - 1], d)));
/** Whether two things come closer than `metres`, or reach further into each other if it is less than 0. */
function meeting(a, b, metres) {
  if (a.ring && b.ring) return overlap(a.ring, b.ring) && (metres >= 0 || Math.max(depthIn(closed(a.ring), b.ring), depthIn(closed(b.ring), a.ring)) > -metres);
  const [line, other] = a.ring ? [b, a] : [a, b];
  if (!other.ring) return crossing(line.p, other.p) || line.p.some((q) => toLine(other.p, q).d - (line.w + other.w) / 2 <= metres);
  // A line without a width reaches in as far as it runs inside.
  return line.w || metres >= 0 ? between(line.p, other.ring) - line.w / 2 <= metres : depthIn(line.p, other.ring) > -metres;
}
/**
 * Lays all things of a town down once more, one after the other, and names those that meet what is
 * there. It asks for less room than the rules leave, so what it finds is seen in the picture.
 */
function meetingsOf(things) {
  const taken = createTaken(),
    found = [];
  for (const thing of things) {
    const by = APART[thing.as ?? thing.kind] ?? {},
      line = thing.p && !thing.ring;
    // Only the pieces of a long line find their neighbours.
    const near = line ? new Set(thing.p.slice(1).flatMap((q, i) => taken.near(boxOf([thing.p[i], q]), thing.w / 2 + 4))) : taken.near(boxOf(thing.ring), 4);
    for (const other of near) if (by[other.kind] !== undefined && !(thing.kind === "playground" && other.kind === "pitch" && !other.sport) && meeting(thing, other, by[other.kind])) found.push([thing, other]);
    taken.add(thing);
  }
  return found;
}

/** Rise in metres per metre from which a street counts as too steep, over a length of 6 m. */
export const STEEP = { street: 0.22, path: 0.42 }; // a path on a hill may be as steep as stairs

/** The same from which nothing grows, 50 degrees as drawn, see STEEP in engine/d-greens.js, and the metres between two places that are looked at. */
const BARE = { rise: 2 / 1.65, step: 12, least: 12 };

/** The steepest 6 m of a line, as a share of 1, and where they begin. Places that are `apart` do not count. */
export function steepest(line, height, apart = () => false) {
  const l = lengthOf(line);
  let steep = 0,
    place;
  for (let s = 0; s + 6 <= l; s += 2) {
    const [a, b] = [along(line, s), along(line, s + 6)];
    if ([a, b].some(apart)) continue;
    const rise = Math.abs(height(a) - height(b)) / 6;
    if (rise > steep) [steep, place] = [rise, a];
  }
  return { steep, place };
}

/** What counts as a town of straight streets: metres from one look at a street to the next and to both sides of it, the degrees that it turns by there, and the share of all streets that may bend. */
const BEND = { step: 3, reach: 6, turn: 2.5, most: 0.15, least: 300 };
const LEVEL = new Set(["old", "village", "centre", "villa", "yard"]); // zones whose streets follow no slope and no shore
/** How much of the streets of a plan bends where houses stand beside them, as a share of 1. */
export function bendingOf(plan, areas) {
  const blocks = areas.filter(({ zone, place }) => place && LEVEL.has(zone)).map(({ ring }) => ({ ring, box: boxOf(ring) })),
    built = ([x, z]) => blocks.some(({ ring, box }) => x > box[0] - 3 && x < box[1] + 3 && z > box[2] - 3 && z < box[3] + 3 && toLine(ring, [x, z], true).d < 2.5);
  let all = 0,
    bent = 0;
  for (const { kind, p, straight } of plan.streets) {
    if (kind === "service") continue;
    const line = straight ? p : curve(p),
      l = lengthOf(line);
    for (let s = BEND.reach; s <= l - BEND.reach; s += BEND.step) {
      const [a, q, b] = [-1, 0, 1].map((k) => along(line, s + k * BEND.reach));
      if (!built(q)) continue;
      all += BEND.step;
      const [u, v, m, n] = [q[0] - a[0], q[1] - a[1], b[0] - q[0], b[1] - q[1]];
      if (Math.abs(Math.atan2(u * n - v * m, u * m + v * n)) * (180 / Math.PI) > BEND.turn) bent += BEND.step;
    }
  }
  return all < BEND.least ? 0 : bent / all;
}

const ASHORE = new Set(["seaside", "waterfront", "beach", "jetty"]), // zones in strips along the water that look alike where they meet
  OLD = [new Set(["burgher", "row", "terrace", "cottage", "chalet"]), new Set(["farm", "meadow"])]; // and those of a European town: nobody misses a few houses of the other kind, or a strip of grass
const LAWN = { reach: 32, share: 0.25, least: 4000, block: 2700 }; // metres to the next home, the share of an estate and square metres that lie further off, and what a block of flats takes
/** The estates that have far too few homes, with a place in the middle of the empty ground and how many `more` it takes. */
export function lawnsOf(plan, areas) {
  const STEP = 5,
    used = [...plan.pitches.map(([x, z, , wide, deep, turn]) => rectangle(x, z, wide, deep, turn)), ...plan.parking, ...plan.playgrounds.map((q) => rectangle(...q, 12, 12))];
  return areas.filter(({ zone, place }) => zone === "estate" && place).flatMap(({ ring }) => {
    const homes = plan.sites.flatMap(({ buildings }) => buildings).map(({ p }) => p).filter((p) => inside(ring, middleOf(p))),
      near = (p, q, metres) => inside(p, q) || toLine(p, q, true).d < metres,
      [x0, x1, z0, z1] = boxOf(ring),
      far = [];
    let all = 0;
    for (let x = x0 + STEP / 2; x < x1; x += STEP) for (let z = z0 + STEP / 2; z < z1; z += STEP) {
      if (!inside(ring, [x, z])) continue;
      all++;
      if (!homes.some((p) => near(p, [x, z], LAWN.reach)) && !used.some((p) => near(p, [x, z], 6))) far.push([x, z]);
    }
    const metres = far.length * STEP ** 2;
    if (far.length < LAWN.share * all || metres < LAWN.least) return [];
    // The one of these places that has the most of them around it.
    const place = far.map((q) => ({ q, n: far.filter((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 30).length })).sort((a, b) => b.n - a.n)[0].q;
    return [{ ring, place, metres, more: Math.max(1, Math.round(metres / LAWN.block)) }];
  });
}
/** Zones with houses and those of open country, and how much of the ground told for the first may become the second. */
const HOMES = new Set(["old", "village", "hamlet", "centre", "villa", "hill", "waterfront", "yard", "burgher", "row", "terrace", "cottage", "chalet"]),
  COUNTRY = new Set(["farm", "wood", "meadow"]),
  LOST = { step: 10, share: 0.25, least: 3000, cell: 60 };
/** The ground told for houses that became open country as a whole, although each block has only a little of it, or null. */
function lostHomes(plan, areas) {
  const { step, share, least, cell } = LOST,
    half = plan.size / 2,
    blocks = areas.filter(({ zone }) => zone).map(({ ring, zone }) => ({ ring, zone, box: boxOf(ring) })),
    cells = new Map();
  let [wanted, lost] = [0, 0];
  for (let x = step / 2 - half; x < half; x += step)
    for (let z = step / 2 - half; z < half; z += step) {
      if (!HOMES.has(plan.zoneAt([x, z]))) continue;
      const block = blocks.find(({ ring, box }) => x >= box[0] && x <= box[1] && z >= box[2] && z <= box[3] && inside(ring, [x, z]));
      if (!block) continue;
      wanted += step * step;
      if (!COUNTRY.has(block.zone)) continue;
      lost += step * step;
      const key = [x, z].map((n) => Math.floor(n / cell)).join();
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push([x, z]);
    }
  if (lost < least || lost < share * wanted) return null;
  const most = [...cells.values()].sort((a, b) => b.length - a.length)[0];
  return { wanted, lost, place: [0, 1].map((k) => most.reduce((sum, q) => sum + q[k], 0) / most.length) };
}

/** The faults of a `plan` whose town layOut() has laid out, as sentences. */
export function faultsOf(plan, { buildings, streets, areas = [], bare = [], ways = [] }) {
  const faults = [],
    /** What a street is called, as nobody finds a lane of the rules in the plan. */
    called = ({ kind, lane }) => `${lane ? "A lane that the rules made" : "A street"} (${kind})`,
    half = plan.size / 2,
    rail = plan.rail?.length ? curve(plan.rail) : null,
    streams = plan.streams.map(streamOf),
    sea = plan.sea.length ? plan.sea : null,
    inBed = (q) => streams.some(({ p, reach }) => toLine(p, q).d < reach - 1),
    wet = (q) => inBed(q) || (sea && inside(sea, q));
  const placeOf = ({ at: middle, ring, p }) => at(middle ?? (ring ?? p)[0]),
    the = ({ name }) => name.replace(/^an? /, "the "),
    The = ({ name }) => name.replace(/^an? /, "The "),
    where = ({ kind }) => (["sea", "stream", "pond"].includes(kind) ? "in" : "on");
  const laid = [
    ...thingsOf(plan, streets),
    ...streets.filter(({ over }) => !over).map((street) => ({ ...streetThing(street), as: street.kind === "path" ? "path" : street.lane ? "lane" : "street" })),
    ...buildings.map(({ p, site }) => ({ kind: "building", as: site === undefined ? "house" : "building", name: "a building", ring: p })),
  ];
  for (const [thing, other] of meetingsOf(laid)) {
    // Ground that is kept free may be kept for just that.
    if ([[thing, other], [other, thing]].some(([a, b]) => a.kind === "ropeway" && b.kind === "site" && b.empty)) continue;
    faults.push(
      thing.kind === "street" ? `${called(thing.road)} runs across ${the(other)} at ${placeOf(other)}.`
        : other.kind === "building" ? `The building at ${placeOf(thing)} and the one at ${placeOf(other)} overlap.`
          : `${The(thing)} at ${placeOf(thing)} ${thing.kind === "building" ? "stands" : "lies"} ${where(other)} ${other.name}.`,
    );
  }
  for (const { p } of buildings) if (p.some((q) => q.some((n) => Math.abs(n) >= half))) faults.push(`The building at ${at(p[0])} reaches beyond the town.`);
  // What a plan tells as one place, or as an outline. A view may lead anywhere in the town.
  const dots = [...plan.stops.map((q) => ["The bus stop", [q]]), ...plan.stations.map(({ name, x, z }) => [`The station ${name}`, [[x, z]]])];
  const spots = [
    ...dots,
    ...plan.pitches.map(([x, z, sport, wide, deep, turn]) => [`The pitch (${sport || "school yard"})`, rectangle(x, z, wide, deep, turn)]),
    ...plan.parking.map((ring) => ["The car park", ring]), ...plan.ranges.map((ring) => ["The driving range", ring]),
    ...plan.holes.map((hole) => ["The hole", fairwayOf(hole)]), ...plan.subways.map(({ name, x, z }) => [`The subway station ${name}`, [[x, z]]]),
    ...plan.playgrounds.map((q) => ["The playground", [q]]), ...plan.fuel.map((q) => ["The petrol station", [q]]),
  ];
  for (const [name, ring] of [...spots, ...plan.tall.map(([kind, x, z]) => [`The ${kind}`, [[x, z]]]), ...plan.sites3d.map(([name, x, z]) => [`"${name}" of \`sites3d\``, [[x, z]]])])
    if (ring.some((q) => q.some((n) => Math.abs(n) > half))) faults.push(`${name} at ${at(ring[0])} lies beyond the town.`);
  for (const [n, { p, level, low, rise, told, bed }] of pondsOf(plan).entries()) {
    const from = `The pond around ${at(middleOf(p))}`;
    if (p.some((q) => q.some((n) => Math.abs(n) > half - POND.bank))) faults.push(`${from} reaches beyond the town. Its water would run over the edge, so end it ${POND.bank} m before that.`);
    if (level > low - 0.2) faults.push(told ? `The water of the pond around ${at(middleOf(p))} stands at ${level} m, but the ground at its shore only at ${low.toFixed(1)} m. Leave out \`level\`, or raise height() there.`
      : `The ground around the pond at ${at(middleOf(p))} lies only ${low.toFixed(1)} m high, and no water lies below 0. Let height() be 1 m or more there.`);
    else if (told && level > bed + 0.5) faults.push(`The water of the pond around ${at(middleOf(p))} stands at ${level} m, but the brook that comes there lies at ${bed.toFixed(1)} m and would flow uphill. Leave out \`level\`, or tell ${Math.max(0, bed).toFixed(1)}.`);
    else if (low - level > POND.deep) faults.push(`The water of the pond around ${at(middleOf(p))} lies ${(low - level).toFixed(1)} m below its shore, and its bank would be a cliff. Leave out \`level\`, or tell one from ${Math.max(0, low - POND.deep).toFixed(1)} m on.`);
    else if (rise > POND.rise) faults.push(`The ground rises by ${rise.toFixed(1)} m around the pond at ${at(middleOf(p))}, and water is level. Let height() be nearly the same all along its outline, ${POND.rise} m apart at most, and rise or fall behind that.`);
    const next = pondsOf(plan).slice(n + 1).find(({ p: other }) => overlap(p, other) || between(closed(p), other) < 2 * POND.bank);
    if (next) faults.push(`${from} and the one around ${at(middleOf(next.p))} share a bank. Leave ${2 * POND.bank} m between them, or draw both as one.`);
    if (sea && (overlap(p, sea) || between(closed(p), sea) < POND.bank)) faults.push(`${from} meets the sea. Leave ${POND.bank} m of land between them, or draw it as a part of the sea.`);
    const lines = [
      ...(rail ? [["The railway", rail, "Lead it around the water"]] : []), ...plan.fences.map((line) => ["A fence", line, "Lead it around the water"]), ...plan.underpasses.map(({ p: line }) => ["An underpass", line, "Move it"]),
      ...streets.filter(({ kind, over }) => kind === "path" && !over).map(({ p: line }) => ["A path", line, "Lead it around the water, or draw a walk over it as one of the `piers`"]),
    ];
    for (const [name, line, what] of lines) if (crossesPond(line, p)) faults.push(`${name} from ${at(line[0])} runs through the pond around ${at(middleOf(p))}. ${what}.`);
    for (const { kind, ring } of plan.landmarks) if (ring && overlap(ring, p)) faults.push(`The ${kind} at ${at(middleOf(ring))} stands in the pond around ${at(middleOf(p))}. Move it.`);
    for (const { p: line } of plan.powerLines) for (const q of line) if (inside(p, q)) faults.push(`The pylon at ${at(q)} stands in the pond around ${at(middleOf(p))}. Move that point of the power line to the land.`);
    for (const street of streets.filter(({ kind, over }) => kind !== "path" && !over)) {
      const { length, place } = alongPond(street.p, { p });
      if (length > 2 * POND.bank && !crossesPond(street.p, p)) faults.push(`${called(street)} runs along the bank of a pond for ${length} m, up to ${at(place)}. Keep it ${POND.bank + 1} m from the water.`);
    }
  }
  for (const [name, [q]] of dots) if (pondsOf(plan).some(({ p }) => inside(p, q)) || (sea && inside(sea, q)) || streams.some(({ p, w }) => toLine(p, q).d < w / 2)) faults.push(`${name} at ${at(q)} lies in the water.`);
  settleStops(plan, streets, lightsOf(plan).signals).forEach((q, i) => {
    if (!q) faults.push(`The bus stop at ${at(plan.stops[i])} finds no place on its side of the street, ${AFTER} m behind a junction with lights or ${BEFORE} m before one, and clear of side streets, streams and other stops. Move it to a longer stretch, or leave it out.`);
  });
  for (const { p, stops = [] } of plan.trams ?? []) {
    const line = tramLine(p),
      from = `The tram from ${at(p[0])}`,
      roads = streets.filter(({ kind, over }) => kind !== "path" && !over).map(({ p, kind, lanes, w }) => ({ p, w: (lanes || kind === "service" ? w : null) ?? ROAD_METRES[kind] })), // as they are drawn
      placed = (q) => plan.sites.some(({ keep }) => inside(keep, q)),
      off = [],
      turned = [];
    let [run, turn] = [[], []];
    for (let s = 0; s <= lengthOf(line); s += 2) {
      const q = along(line, s);
      const [aside, out] = [() => TRAM.middle, (road) => road.w / 2 + 1].map((most) => !placed(q) && !roads.some((road) => road.w >= TRAM.street && toLine(road.p, q).d < most(road)));
      run = out ? [...run, q] : [];
      turn = aside ? [...turn, q] : [];
      if (run.length > off.length) off.splice(0, off.length, ...run);
      if (turn.length > turned.length) turned.splice(0, turned.length, ...turn);
    }
    // It may cut a corner, where two streets meet or one comes to a square.
    const lost = off.length > TRAM.corner ? off : turned.length > TRAM.turn ? turned : null;
    if (lost) faults.push(`${from} leaves the street at ${at(lost[lost.length >> 1])}. It takes the middle of a street that is ${TRAM.street} m wide or more, or the \`keep\` of a square. Around a corner a radius of 15 to 18 m fits.`);
    for (const told of stops) {
      const q = closestOn(line, ...told); // where the engine puts it

      const on = roads.map(({ p: way, w }) => ({ w, d: toLine(way, q).d })).filter(({ w, d }) => d < w / 2).sort((a, b) => b.w - 2 * b.d - (a.w - 2 * a.d))[0];
      if (!placed(q) && on && on.w - 2 * on.d < TRAM.call) faults.push(`The tram stop at ${at(q)} finds no room for its platforms ${on.d.toFixed(1)} m from the middle of a street that is ${on.w} m wide. It takes the middle of one of 8 m or more, as a \`tertiary\` street is, or a square.`);
    }
    const [x0, x1, z0, z1] = boxOf(line);
    for (const { p: house } of buildings) if (house.some(([x]) => x > x0 - 4) && house.some(([x]) => x < x1 + 4) && house.some(([, z]) => z > z0 - 4) && house.some(([, z]) => z < z1 + 4) && between(line, house) < TRAM.half + 0.5) faults.push(`${from} runs into the building at ${at(house[0])}.`);
  }
  faults.push(...landmarkFaults(plan), ...foreignFaults(plan, areas), ...bareSquares(plan, buildings));
  faults.push(...wayFaults(plan, { streets, areas, ways }));
  for (const { keep, buildings: own, known } of plan.sites)
    for (const { p } of own)
      if (!p.every((q) => inside(keep, q))) faults.push(`The building at ${at(p[0])}${known ? ` (${known[0]})` : ""} reaches out of the \`keep\` of its site.`);
  for (const [part, name] of [["quays", "quay"], ["piers", "pier"]])
    for (const [, line] of plan[part]) if (![...line, ...Array.from({ length: Math.ceil(lengthOf(line)) }, (_, i) => along(line, i))].some((q) => (sea && (inside(sea, q) || toLine(sea, q, true).d < 2.6)) || pondsOf(plan).some(({ p }) => inside(p, q) || toLine(p, q, true).d < 2.6) || streams.some(({ p, w }) => toLine(p, q).d < w / 2 + 2.6))) faults.push(`The ${name} at ${at(line[0])} has no water beside it.`);
  for (const hole of plan.holes) {
    const line = curve(hole),
      off = [...hole, ...Array.from({ length: Math.ceil(lengthOf(line) / 5) }, (_, i) => along(line, i * 5))].find((q) => plan.zoneAt(q) !== "golf");
    if (off) faults.push(`The hole from ${at(hole[0])} leaves the golf course at ${at(off)}, where zoneAt() tells ${plan.zoneAt(off) ? `"${plan.zoneAt(off)}"` : "no zone"}. It takes "golf" all along.`);
  }
  for (const subway of plan.subways) {
    const { name, x, z, exits } = subway,
      made = exitsOf({ ...plan, subways: [subway] }),
      of = `of the subway station ${name}`;
    if (rail && toLine(rail, [x, z]).d < STAIRS.alone) faults.push(`The subway station ${name} at ${at([x, z])} is ${toLine(rail, [x, z]).d.toFixed(1)} m from the railway, and counts as a part of it. It takes ${STAIRS.alone} m, or a place in \`stations\`.`);
    if (!made.length) faults.push(`The subway station ${name} at ${at([x, z])} has no street beside which its stairs fit. It takes one within ${STAIRS.street} m.`);
    for (const { at: q } of made) {
      const other = [...plan.stations, ...plan.subways].find((o) => Math.hypot(o.x - q[0], o.z - q[1]) < Math.hypot(x - q[0], z - q[1]) - 0.01);
      if (other) faults.push(`The exit ${of} at ${at(q)} is closer to the station ${other.name}, and would count as one of that.`);
    }
    for (const { at: q, far } of exits ? made : []) if (far > STAIRS.most) faults.push(`The exit ${of} at ${at(q)} is ${far.toFixed(1)} m from a street. It takes ${STAIRS.most} m or less.`);
  }
  // The cabins of a cable car pass over the ground, houses and streets with their lorries, but not through them.
  const metres = { unit: 1, vertical: 1 };
  for (const car of plan.cableCars) {
    const { p } = car,
      [line] = planRopes([car], { ...metres, ground: (x, z) => plan.height([x, z]) }),
      from = `the cable car from ${at(p[0])}`;
    for (const [kind, x, z, wide] of plan.tall) if (toLine(p, [x, z]).d < (wide || WIDE[kind]) / 2 + SWATH) faults.push(`The ${kind} at ${at([x, z])} stands in the way of ${from}.`);
    for (const { p: wires, kv } of plan.powerLines) if (gap(p, wires) < PYLON[kv ?? 154] / 2 + SWATH) faults.push(`The power line from ${at(wires[0])} comes too close to ${from}.`);
    for (const { p: other } of plan.cableCars.slice(0, plan.cableCars.findIndex((o) => o.p === p))) if (gap(p, other) < 2 * SWATH) faults.push(`The cable car from ${at(other[0])} comes too close to ${from}.`);
    // Only where the line rises from a pylon does the arm of a cabin come near that of the pylon.
    for (const [i, rise] of steepFrom(line)) faults.push(`The line of ${from} rises by ${Math.round((Math.atan(rise) * 180) / Math.PI)} degrees from its pylon at ${at(p[i])}. It takes ${Math.round((Math.atan(CLIMBS) * 180) / Math.PI)} at most: put the next one further away or lower.`);
    const low = tooLow(line, topsUnder(plan, p, { streets, buildings }), metres);
    if (low?.metres > LOW) faults.push(`The cabins of ${from} come ${low.metres.toFixed(1)} m too low at ${at([low.x, low.z])}, and no pylons on its way mend that. Move the line, or give it lower ground there.`);
  }
  // A wood on a cliff stays bare, and seen from afar that is a hole in the mountain. In the Alps it is a wall of rock, see engine/crags.js.
  const cliffs = [];
  if (!isAlpine(plan)) for (let x = -half + BARE.step; x < half; x += BARE.step)
    for (let z = -half + BARE.step; z < half; z += BARE.step) {
      const h = [[-6, 0], [6, 0], [0, -6], [0, 6]].map(([a, c]) => plan.height([x + a, z + c]));
      if ((Math.max(...h) - Math.min(...h)) / 12 > BARE.rise && plan.zoneAt([x, z]) === "wood") cliffs.push([x, z]);
    }
  if (cliffs.length >= BARE.least) faults.push(`The wood around ${at(cliffs[cliffs.length >> 1])} is steeper than ${Math.round((Math.atan(BARE.rise) * 180) / Math.PI)} degrees on ${Math.round((cliffs.length * BARE.step ** 2) / 100) * 100} m², where no tree holds on. Make \`height\` rise over a longer way there.`);
  // The sea is at 0, and the town is cut out of the ground down to there.
  let lowest = Infinity;
  for (let x = -half; x <= half; x += 6) for (let z = -half; z <= half; z += 6) lowest = Math.min(lowest, plan.height([x, z]));
  if (plan.theme === "european" && lowest > LOFTY) faults.push(`The lowest ground of the town is ${Math.round(lowest)} m high, so it would stand on a block of earth as thick as that. Take ${Math.round(lowest) - 6} m off \`height\` everywhere: the lowest place is at 0 to 10 m.`);
  const drawn = plan.streets.map((street) => (street.straight ? street.p : curve(street.p)));
  const walls = [...(rail ? [rail] : []), ...(sea ? [[...sea, sea[0]]] : []), ...plan.fences, ...plan.underpasses.map(({ p }) => p), ...thingsOf(plan, streets).filter(({ kind }) => kind === "flyover").map(({ p }) => p)];
  // Nobody gets to a ring or a square of streets that no other street leads to.
  const group = drawn.map((_, i) => i),
    of = (i) => (group[i] === i ? i : of(group[i])),
    touch = (a, b) => crossing(a, b) || [[a, b], [b, a]].some(([o, line]) => [o[0], o.at(-1)].some((q) => toLine(line, q).d < JOIN));
  drawn.forEach((a, i) => drawn.slice(0, i).forEach((b, k) => {
    if (of(i) !== of(k) && touch(a, b)) group[of(i)] = of(k);
  }));
  const groups = Map.groupBy(plan.streets.keys(), of),
    led = (i) => drawn[i].some((q) => q.some((n) => Math.abs(n) > half - JOIN)) || walls.some((line) => touch(drawn[i], line)) || streams.some((o) => [drawn[i][0], drawn[i].at(-1)].some((q) => toLine(o.p, q).d < o.reach + JOIN) || crossing(drawn[i], o.p)),
    round = (i) => Math.hypot(drawn[i][0][0] - drawn[i].at(-1)[0], drawn[i][0][1] - drawn[i].at(-1)[1]) < JOIN, // it meets itself
    contacts = (list) => list.reduce((sum, i, n) => sum + list.slice(0, n).filter((k) => touch(drawn[i], drawn[k])).length, 0),
    closes = (list) => list.some(round) || contacts(list) >= list.length, // as many as streets, and they lead around
    islands = [...groups.values()].filter((list) => list.length < plan.streets.length && closes(list) && !list.every((i) => plan.streets[i].blind && !plan.streets[i].open) && !list.some(led));
  for (const list of islands) {
    const [x0, x1, z0, z1] = boxOf(list.flatMap((i) => drawn[i])),
      middle = [(x0 + x1) / 2, (z0 + z1) / 2],
      far = (q) => Math.hypot(q[0] - middle[0], q[1] - middle[1]),
      near = drawn.flatMap((line, i) => (list.includes(i) ? [] : line)).reduce((a, b) => (far(b) < far(a) ? b : a));
    faults.push(`${list.length > 1 ? `The ${list.length} streets` : "The ring of a street"} around ${at(middle)} touch${list.length > 1 ? "" : "es"} no other street, like an island, so nobody can get there. Lead a street from it to the others, the nearest of which passes ${at(near)}. Begin and end that street on their lines.`);
  }
  // An old European town lies in rings around its church, and its houses stand wall to wall along them.
  const bending = plan.bends || plan.theme === "european" ? 0 : bendingOf(plan, areas);
  if (bending > BEND.most) faults.push(`The streets bend along ${Math.round(bending * 100)}% of their way between the houses, as rings and arcs do. Houses then stand askew and leave wedges of bare ground. Streets of small towns are mostly straight and meet nearly at right angles: draw the quarter as a somewhat uneven grid without a ring around it, give its streets \`straight: true\`, and let only the main street bend once or twice. Only if the user wants a round town, set \`bends: true\`.`);
  for (const { ring, place, metres, more } of lawnsOf(plan, areas)) faults.push(`The estate around ${at(middleOf(ring))} is mostly lawn: ${metres} m² of it lie more than ${LAWN.reach} m from its homes, around ${at(place)}. Put some ${more} more blocks of flats there, in rows 45 m apart along its lane, or give a part of the ground to another zone.`);
  for (const { place } of bare) faults.push(`The block around ${at(place)} stays bare, as zoneAt() tells no zone there. Only the sea and rivers need none.`);
  // A block has one use. If zoneAt() has another one for much of it, a line is missing.
  for (const { ring, zone, place: here, others = [] } of areas) {
    const all = Math.abs(areaOf(ring)),
      [x0, x1, z0, z1] = boxOf(ring);
    const mixed = others.reduce((sum, [, share]) => sum + share, 0);
    if (others.length > 1 && mixed > 0.4 && mixed * all > 3000 && others.every(([, share]) => share <= 0.25))
      faults.push(`The block around ${at(others[0][2])} is all "${zone}", but zoneAt() tells ${others.length + 1} zones there, as no street divides it. Lead one or two streets through it, or up to the next street, the shore or the edge of the town.`);
    for (const [name, share, place] of others)
      if (share > 0.25 && share * all > 1200 && !(ASHORE.has(zone) && ASHORE.has(name)) && !(plan.theme === "european" && OLD.some((alike) => alike.has(zone) && alike.has(name))))
        faults.push(`The block around ${at(here)}, which reaches from ${at([x0, z0])} to ${at([x1, z1])}, is all "${zone}", but zoneAt() tells ${name ? `"${name}"` : "no zone"} for ${Math.round(100 * share)}% of it, as at ${at(place)}. If both shall be there, lead a street or a fence between them. If not, let zoneAt() tell "${zone}" up to the streets around it.`);
  }
  const none = lostHomes(plan, areas);
  if (none) faults.push(`zoneAt() tells houses for ${none.wanted} m² of ground, but ${none.lost} m² of it became fields, meadows or woods, most of all around ${at(none.place)}: no street divides it from them. Lead streets around that ground, so that it is a block of its own. Houses stand along streets only.`);
  for (const { kind, w, p } of plan.streets) if (kind === "service" && w >= NARROW) faults.push(`The street (service) at ${at(p[0])} is ${w} m wide. A \`service\` street is narrower than ${NARROW} m. Give it a smaller \`w\`, or make it a \`minor\` one.`);
  for (const street of streets) {
    const { kind, p, lane } = street;
    // An end that no other street goes on from.
    if (kind !== "path") {
      for (const q of [p[0], p.at(-1)])
        if (inBed(q) && streets.filter((o) => o.kind !== "path" && toLine(o.p, q).d < 0.1).length < 2) faults.push(`${called(street)} ends within the bank of a stream at ${at(q)}. Lead it across, or end it where the bank ends.`);
    } else if (plan.theme === "european")
      for (const q of [p[0], p.at(-1)])
        if (streams.some((stream) => toLine(stream.p, q).d < stream.edge)) faults.push(`A path ends in the water of a stream at ${at(q)}, so it gets no bridge. Lead it across to the other bank, or end it before the water.`);
    if (sea && !lane) {
      const length = lengthOf(p),
        wrong = Array.from({ length: Math.ceil(length / 4) + 1 }, (_, i) => along(p, Math.min(length, i * 4))).find((q) => inside(sea, q) && toLine(sea, q, true).d > 3);
      if (wrong) faults.push(`A street (${kind}) runs into the sea at ${at(wrong)}.`);
    }
    if (street.over) continue; // see below
    const { steep, place } = steepest(p, plan.height, kind === "path" ? undefined : wet); // it may be on a bridge
    const most = kind === "path" ? STEEP.path : STEEP.street;
    if (steep >= most) {
      const why = levelledFor(plan, place, (height) => steepest(p, height, kind === "path" ? undefined : wet).steep >= most);
      faults.push(`${called(street)} climbs by ${Math.round(steep * 100)}% at ${at(place)}.${why ? ` ${why}` : ""}`);
    }
  }
  for (const { p, w } of streets.filter(({ over }) => over)) {
    const long = lengthOf(p),
      below = [...streets.filter(({ over, kind }) => !over && kind !== "path").map((street) => ({ p: street.p, name: called(street), wide: street.w, lane: street.lane })), ...(rail ? [{ p: rail, name: "The railway", wide: 5 }] : [])];
    let count = 0;
    for (const { p: o, name, wide, lane } of below) {
      const leftAt = (q) => {
        const s = lengthTo(p, q);
        return Math.min(s, long - s);
      };
      count += crossesOf(p, o).filter((q) => leftAt(q) >= JOIN).length;
      // One that crosses at a slant or runs alongside gets below the deck long before the lines meet.
      const reach = (w + wide) / 2,
        low = lane ? undefined : Array.from({ length: Math.ceil(lengthOf(o)) + 1 }, (_, i) => toLine(p, along(o, Math.min(i, lengthOf(o)))))
          .filter(({ d }) => d < reach - 0.5).map(({ d, at: q }) => ({ d, q, left: leftAt(q) }))
          // Near an end are the streets that go on from there.
          .filter(({ left }) => left > 1.6 * reach + JOIN && left < CLIMB - 0.5).sort((a, b) => a.left - b.left || a.d - b.d)[0];
      if (low) faults.push(`${name} passes below the flyover at ${at(low.q)}, ${Math.round(low.left)} m from its end. It takes ${CLIMB} m to climb high enough.`);
      for (const q of [o[0], o.at(-1)]) if (name !== "The railway" && toLine(p, q).d < 0.1 && Math.min(lengthTo(p, q), long - lengthTo(p, q)) >= JOIN) faults.push(`${name} ends at ${at(q)} below a flyover. Lead it on to the other side, or end it before.`);
    }
    if (!count) faults.push(`The flyover from ${at(p[0])} passes over no street and no railway. Make it a street.`);
    for (const q of [p[0], p.at(-1)])
      if (!q.some((n) => Math.abs(n) > half - JOIN) && !streets.some(({ over, kind, p: o }) => !over && kind !== "path" && [o[0], o.at(-1)].some((e) => Math.hypot(e[0] - q[0], e[1] - q[1]) < 0.1)))
        faults.push(`The flyover ends at ${at(q)}, where no street goes on. End a street there.`);
  }
  // Water runs downhill, and what meets other water joins it.
  streams.forEach(({ kind, p, deep }, i) => {
    const line = withinSquare(p, half)[0] ?? p,
      n = Math.max(1, Math.round(lengthOf(line) / 6)),
      places = Array.from({ length: n + 1 }, (_, k) => along(line, (lengthOf(line) * k) / n)),
      /** How far the ground rises against the water that comes from the first of them, and the top of it. */
      riseOf = (list) => {
        let low = Infinity,
          most = { rise: 0 };
        for (const q of list) {
          const h = plan.height(q);
          low = Math.min(low, h);
          if (h - low > most.rise) most = { rise: h - low, top: q };
        }
        return most;
      },
      { rise, top } = [riseOf(places), riseOf([...places].reverse())].sort((a, b) => a.rise - b.rise)[0];
    if (rise > Math.max(UPHILL, deep + 1)) faults.push(`The ${kind} climbs over ground that is ${rise.toFixed(1)} m higher at ${at(top)}. Water stays in the low ground: lead it around, or take the swell out of \`height\` there. The bed itself is cut by the rules.`);
    for (const other of streams.slice(i + 1))
      for (const q of crossesOf(p, other.p)) {
        const passes = (o) => Math.min(lengthTo(o.p, q), lengthOf(o.p) - lengthTo(o.p, q)) > (streams[i].w + other.w) / 2 + JOIN;
        if (!q.some((m) => Math.abs(m) > half - 1) && deep && other.deep && passes(streams[i]) && passes(other)) faults.push(`The ${kind} and the ${other.kind} cross at ${at(q)}. Water does not cross water: end the smaller one there, so that it flows into the other.`);
      }
  });
  // One that crosses the water leaves the slope of its bank again. One that follows it tilts all along.
  for (const stream of streams.filter(({ deep }) => deep))
    for (const street of streets) {
      const { length, place } = besideWater(street.p, stream);
      if (length > 4 * stream.reach) faults.push(`${called(street)} runs along the bank of a stream for ${length} m, up to ${at(place)}. Keep it ${Math.ceil(stream.reach)} m from the middle of the water.`);
    }
  if (rail) {
    // The tracks lie on the ground, 2.2 m to both sides of the line, so a step of it shows on them.
    let worst = 0,
      place;
    for (let s = 0; s + 12 <= lengthOf(rail); s += 3) {
      const [a, b] = [along(rail, s), along(rail, s + 12)];
      if ([a, b].some(wet) || [a, b].some((q) => q.some((n) => Math.abs(n) >= half))) continue;
      const [u, v] = [(b[0] - a[0]) / 12, (b[1] - a[1]) / 12],
        beside = [-4, 4].map((off) => plan.height([a[0] - v * off, a[1] + u * off])),
        step = Math.max(Math.abs(plan.height(a) - plan.height(b)), Math.abs(beside[0] - beside[1]));
      if (step > worst) [worst, place] = [step, a];
    }
    const out = sea && Array.from({ length: Math.ceil(lengthOf(rail) / 4) }, (_, i) => along(rail, i * 4)).find((q) => q.every((n) => Math.abs(n) < half) && inside(sea, q) && toLine(sea, q, true).d > 3);
    if (out) faults.push(`The railway runs into the sea at ${at(out)}.`);
    if (worst > 1) faults.push(`The ground under the railway steps by ${worst.toFixed(1)} m at ${at(place)}.`);
  }
  faults.push(...stationFaults(plan, at));
  for (const { x, z, name } of plan.stations) {
    if (!rail || toLine(rail, [x, z]).d > 10) {
      faults.push(`The station ${name} at ${at([x, z])} has no railway. Its place is on the line of \`rail\`.`);
      continue;
    }
    const near = [-60, -30, 0, 30, 60].map((d) => along(rail, Math.max(0, lengthTo(rail, [x, z]) + d))).map((q) => plan.height(q));
    if (Math.max(...near) - Math.min(...near) > 1) faults.push(`The railway is not level at the station ${name} ${at([x, z])}: ${(Math.max(...near) - Math.min(...near)).toFixed(1)} m.`);
  }
  if (sea) {
    // A quay lies at the sea or at a canal, which is one of the streams.
    const atWall = (q) => toLine(sea, q, true).d < 2.6 || streams.some(({ p, w }) => Math.abs(toLine(p, q).d - w / 2) < 2.6);
    for (const [, line] of plan.quays) {
      // Told once for each, as it is one line that went astray.
      const off = line.filter((q) => !atWall(q));
      if (off.length) faults.push(`A quay leaves the edge of the sea at ${at(off[0])}${off.length > 1 ? ` and at ${off.length - 1} more of its ${line.length} points, up to ${at(off.at(-1))}` : ""}. Take its points from the line of \`sea\`, or from the edge of a stream if it lies at one.`);
    }
    for (const ring of plan.aprons) {
      const off = ring.filter((q) => inside(sea, q) && toLine(sea, q, true).d >= 1.5);
      if (off.length) faults.push(`An apron reaches into the sea at ${at(off[0])}${off.length > 1 ? ` and at ${off.length - 1} more of its ${ring.length} points` : ""}.`);
    }
  }
  return [...new Set(faults)];
}
/** Metres along a line to the place on it that is closest to q. */
function lengthTo(line, q) {
  const { i, at: spot } = toLine(line, q);
  return lengthOf(line.slice(0, i)) + Math.hypot(spot[0] - line[i - 1][0], spot[1] - line[i - 1][1]);
}
