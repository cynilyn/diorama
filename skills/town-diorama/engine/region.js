import * as T from "three";
import config from "#town/config.json";
import { alpine, european } from "./theme.js";
import { HIGH, cragFragment, cragHead, cragVertex, createTreeLine } from "./crags.js";
import { quayLamps } from "./european-quays.js";
import { levelLots, shopLots, stationPlaces, subways } from "#town/places.js";
import data from "#town/region.json";
import grounds from "#town/grounds.json";
import outdoorFacts from "#town/outdoors.json";
import knownPlaces from "#town/known.json";
import flow from "#town/road-flow.json";
import streets from "#town/streets.json";
import { TIMBER, waterBridges, wooden } from "./bridge-detail.js";
import { paveBridges, seatLowBridges } from "./deck-ends.js";
import { planDeckEdges } from "./deck-edges.js";
import { PARAPET, planParapets, RIM, sideOf } from "./deck-parapets.js";
import { packWall } from "./building-grade.js";
import { hongKong } from "./city-style.js";
import { addEstate } from "./hong-kong/estate.js";
import { addRailings, planRailings } from "./hong-kong/railings.js";
import { reachOf, reachesInto } from "./chunk-reach.js";
import { CHUNK, SMALL_TOWN, PARTS } from "./chunk-size.js";
import { CLOSE, cutIntoCells, GROVES, LEAVES, sortByCell } from "./chunk-cells.js";
import { paintContactShade } from "./contact-shade.js";
import { addCrossingCorners } from "./crossing-corners.js";
import { createCutEdge } from "./cut-edge.js";
import { addPaint, addThings, planStreets, streetWords } from "./korean-streets.js";
import { PETAL, petalShader } from "./petals.js";
import { createGreens, SUNK } from "./d-greens.js";
import { dressLand } from "./d-land.js";
import { leadAround } from "./path-detours.js";
import { EDGE_BEAM, indexDecks, layFlat, planFlyovers, spansRoad } from "./flyover-grade.js";
import { createDeckDetails } from "./deck-details.js";
import { straightenCourts } from "./court-rows.js";
import { carParkGates, carParksOf, gatesInUse, planPlaygrounds, tellAisles, tellGrounds } from "./grounds.js";
import { planSchoolYards } from "./school-yards.js";
import { createFocusGround, focusFragment, focusHead, focusUniforms } from "./focus-ground.js";
import { addInterchangeDetail } from "./interchange-detail.js";
import { addNumber, numberBlocks } from "./block-numbers.js";
import { createKnown } from "./known-detail.js";
import { EMERGENCY } from "./known-hospital.js";
import { BAY_NUMBERS } from "./known-terminal.js";
import { SITE_WORD } from "./known-site.js";
import { PARK_WORD } from "./known-small.js";
import { applyFarms, applyStilts, applyTerraces, createStilts } from "./stilts.js";
import { applyKnown, dressKnown } from "./known-places.js";
import { planHedges } from "./european-hedges.js";
import { paintVineyards } from "./vineyard-ground.js";
import { paintVerges, planVerges } from "./country-verges.js";
import { createSkaters, iceHead, iceShader, layIce, ponds } from "./pond-ice.js";
import { fieldAngle, fieldFrame, landDetail, landTextures, weedShrubs, wetPlots } from "./land-detail.js";
import { LEAFY, makeBush, SMALL_SHADOWS, THICKETS, thicket } from "./mini-bush.js";
import { createMiniGroves } from "./mini-groves.js";
import { miniTreeMaterial } from "./mini-leaf.js";
import { makeMapTree } from "./mini-tree.js";
import { disposeNear, makeRoom, nearLimit } from "./near-cache.js";
import { addNeighborhood } from "./neighborhood.js";
import { mendAreas } from "./area-cuts.js";
import { paintPitches } from "./pitch-paint.js";
import { deckLamps, LAMP_STEP, paintNightStreets, trafficLights } from "./night-streets.js";
import { reserved } from "./street-lamps.js";
import { isMobile } from "./quality.js";
import {
  createFacades,
  facadeHelpers,
  seedOf,
  awningShader,
  facadeShader,
  noise,
  farTones,
  paletteOf,
  plantShape,
} from "./region-facades.js";
import { dressMapGroves } from "./region-grove.js";
import { bedOf, blockGround, CEMENT, lotLand, takeVacant } from "./block-ground.js";
import { addCrops, addPlanters, addTubs } from "./planters.js";
import { paintLots, plannedGardens, plannedLots, plannedParcels } from "./lot-surface.js";
import { paintParcels } from "./parcels.js";
import { plausibleFloors, withFloors } from "./wall-floors.js";
import { createRegionalModels, regionalSites, siteLamps } from "./regional-models.js";
import { together } from "./model-life.js";
import { crossingsOf, indexOf, lampsOf, streetSteps } from "./regional-streets.js";
import {
  CAR_DETAIL, carCover, carMaterial, carParks, CARS_SEEN, carShape, fleetMesh, placeParked, spotGrid,
  MOST_LEAN,
} from "./car-fleet.js";
import { createMovingTown } from "./moving-town.js";
import { bringClose, crowdMesh, FINE_NEAR, finePersonShape, PEOPLE_FINE, PEOPLE_SEEN, peopleMaterial, personShape, placePeople } from "./street-people.js";
import { addRetailDriveways, drivewayCover, planRetailDriveways } from "./retail-driveways.js";
import { applyFlow, shouldered } from "./road-flow.js";
import { pavementOf, RAMP_METRES, ROAD_METRES } from "./road-metres.js";
import { D_SHOULDER } from "./d-street.js";
import { asphalt, pavementTone } from "./road-paint.js";
import { RISE } from "./sidewalk-profile.js";
import { overpasses } from "./flat-bridges.js";
import { deckTones, planRailDecks, sinkStreets, trackStrips } from "./rail-viaducts.js";
import { paintRailLand, paintTracks, railLand } from "./rail-tracks.js";
import { liftRise } from "./roof-detail.js";
import { FINISH, roofGrid, roofShader } from "./roof-finish.js";
import { smoothRoads } from "./road-curves.js";
import { partCarriageways } from "./carriageways.js";
import { endsAtKerbs, mendCuts, taperJoints } from "./road-joints.js";
import { markPavement, pavementHelpers, pavementPart, pavementShader } from "./sidewalk-finish.js";
import { sunReach } from "./soft-shade.js";
import { bankPlants, GREEN_SHORE, paintBanks, paintWater, waterDetail } from "./riverbanks.js";
import { createMirror, hasWater, mirrorFragment, mirrorHead } from "./water-mirror.js";
import { layLamps } from "./lamp-light.js";
import { planEstateEntrances } from "./estate-entrances.js";
import { paintEstates, planEstates } from "./estate-grounds.js";
import { paintPlazas, paintStationPaving } from "./station-paving.js";
import { protectOverview, recheckOverview } from "./terrain-guard.js";
import { createCloseGrounds } from "./close-grounds.js";
import { terrainPiece } from "./terrain-cuts.js";
import { addUnderpasses, cuttings, mouthsOf, passages, planUnderpasses, sinkApproaches, tunnelsOf } from "./underpasses.js";
import { gradeUrban } from "./urban-grade.js";
import { addBacks, planBacks, wanted } from "./shop-backs.js";
import { addCourtBeds, outlineOf, paintCourtBeds, planCourtBeds } from "./court-beds.js";
import { addCourts, planCourts } from "./court-life.js";
import { addBorders, bordered, planBorders } from "./wall-borders.js";
import { addGoods, planGoods } from "./shop-goods.js";
import { createTrades, signMaterial, signsMesh } from "./shop-signs.js";
import { foliageMaterial, paintGrove, PINES, plantGrove, treeLook, urbanTree } from "./urban-trees.js";
import { paintFringe, roughEdge } from "./wood-edge.js";
import { addHomeWalls, homePlots, paintHomePlots, WALL } from "./home-plots.js";
import { offLanes, readOutdoors, treesOf } from "./outdoors.js";
import { addFlags, golfers, paintGolf, planGolf } from "./golf.js";
import { addExits, exitNames, exitPosts, planExits, stationWord } from "./subway-exits.js";
import {
  addStations as addFuel, corners as cornersOf, meetsStation, paintStations, planStations, stationCover, stationPosts,
} from "./fuel-stations.js";
import { addPylon, planWires, WIRE, wireLines, wireShade } from "./power-lines.js";
import { addPole, planPoles, poleLamps, polePosts, wireMaterial, wireMesh, wiresSeen } from "./lane-poles.js";
import { addTall, planTall } from "./tall-things.js";
import { addStand, createCableCars } from "./cable-cars.js";
import { addRailFence, planRailFence } from "./rail-fence.js";
import { closestOn } from "./closest-on.js";
import { dense, meetsTram, planTram } from "./tram-line.js";
import { createTrams } from "./trams.js";
import { createTrains, heightOfTracks, joinTracks } from "./trains.js";
import { addMast, catenaryWires, planCatenary } from "./catenary.js";
import { bedTone, paintVerge, planVerge } from "./rail-verge.js";
import { planWallGreens, thinned } from "./wall-greens.js";
import { CABIN, planRopes, SWATH } from "./cable-line.js";
import { addGraves, paintGraves, planGraves } from "./graves.js";
import { addOldYards, paintOldYards, planOldYards } from "./old-yards.js";
import { addPiers, addSeaWalls, addTetrapods, paintBreakwaters, planBreakwaters } from "./harbour.js";
import { addFishingBoat, addQuays, moor, paintQuays, planQuays, quayHeights, quayGuests } from "./quays.js";
import { addPierGear, moorAtPiers } from "./pier-gear.js";
import { addRange, inRange, isRange, paintRanges, planRanges, rangeNets } from "./driving-range.js";
import { cutYards, paintBeds, planBeds, YARD_DENSITY } from "./yard-beds.js";
import { paintAisleParks, parksIn, planAisleParks } from "./aisle-parks.js";
import { inside, meets } from "./block-paving.js";
import { planMappedParks } from "./mapped-parks.js";
import { hillLight } from "./hill-light.js";
import { plantingMask } from "./planting-mask.js";
import { isCorner, isPocket, pocketLamps, smallGreens } from "./pocket-parks.js";
import { indexBoxes } from "./box-index.js";
import { inTheWay, PASSAGE, placeTubs, plantBanks, plantHedges, plantRows, wallDistance } from "./street-trees.js";
import { SEATING, createTreeBeds } from "./tree-beds.js";
import { addTerraces, planTerraces, terraceIndex } from "./house-terraces.js";
import { addGreenhouse, addHoops, greenhouseYards, paintGreenhouseYards, tellGreenhouses } from "./greenhouses.js";
import { onWorksGrass, paintWorks, planWorks, worksParks } from "./works-yard.js";
import { addStock, ownGround, planStock, standsThere, stockCover } from "./yard-stock.js";
import { BARE, LAWN, NONE, PAVED, createKeptGround, createYardCover } from "./yard-cover.js";
import { deckEdges, deckLevels, deckNormals, decksOf } from "./walk-path.js";

const PASS = 0.9; // metres that stay free between the kerb and what shops put out

// Everything about one town comes from "#town/…", see tools/town-files.mjs: what maker/town.mjs made
// from its plan, and the models that were drawn for it by hand. So nothing here asks which town it is.
// Map units: +x east, +z south, one unit = 150 m, and 0, 0 in the middle of the town.
const [X0, X1, Z0, Z1] = data.bounds;
const W = X1 - X0,
  D = Z1 - Z0;
const unit = data.metadata.metersPerUnit;
const vertical = 1.65 / unit;
// Chunks, whose sides are multiples of the terrain grid.
const [TX, TZ] = PARTS,
  [CW, CD] = CHUNK;
const { cols, rows, spacing } = data.terrain;

export const regionSites = data.sites;
function bytes(text) {
  const raw = atob(text),
    out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
const heights = (() => {
  const b = bytes(data.terrain.data),
    out = new Float32Array(cols * rows);
  for (let i = 0; i < out.length; i++)
    out[i] = ((b[i * 2] + b[i * 2 + 1] * 256) / (data.terrain.steps ?? 100)) * vertical;
  gradeUrban(out, data, levelLots);
  for (const lot of levelLots) level(out, lot);
  return out;
})();

/** Whether two convex outlines overlap: no edge of either separates them. */
function overlap(p, q) {
  return [p, q].every((shape) =>
    shape.every(([ax, az], i) => {
      const [bx, bz] = shape[(i + 1) % shape.length];
      const reach = (r) => {
        const d = r.map(([x, z]) => (bx - ax) * (z - az) - (bz - az) * (x - ax));
        return [Math.min(...d), Math.max(...d)];
      };
      const [a, b] = reach(p),
        [c, d] = reach(q);
      return a < d && c < b;
    }),
  );
}
// The 60 m grid is coarser than a small lot, so its slope would leave a cliff at
// the entrances. Every triangle under the lot gets the mean height of their corners.
function level(grid, lot) {
  const xs = lot.map(([x]) => x),
    zs = lot.map(([, z]) => z);
  const cell = (n, start, count) =>
    T.MathUtils.clamp(Math.floor((n - start) / spacing), 0, count - 2);
  const corners = new Set();
  for (let j = cell(Math.min(...zs), Z0, rows); j <= cell(Math.max(...zs), Z0, rows); j++)
    for (let i = cell(Math.min(...xs), X0, cols); i <= cell(Math.max(...xs), X0, cols); i++)
      // The same two triangles as in ground() and terrainChunk().
      for (const triangle of [
        [[i, j], [i + 1, j], [i, j + 1]],
        [[i + 1, j + 1], [i, j + 1], [i + 1, j]],
      ])
        if (overlap(triangle.map(([u, v]) => [X0 + u * spacing, Z0 + v * spacing]), lot))
          for (const [u, v] of triangle) corners.add(v * cols + u);
  let sum = 0;
  for (const n of corners) sum += grid[n];
  for (const n of corners) grid[n] = sum / corners.size;
}

// Triangle interpolation, identical to the rendered surface.
function ground(x, z) {
  const i = T.MathUtils.clamp((x - X0) / spacing, 0, cols - 1),
    j = T.MathUtils.clamp((z - Z0) / spacing, 0, rows - 1);
  const u = Math.min(cols - 2, Math.floor(i)),
    v = Math.min(rows - 2, Math.floor(j));
  const a = i - u,
    b = j - v,
    n = v * cols + u;
  return a + b <= 1
    ? heights[n] * (1 - a - b) + heights[n + 1] * a + heights[n + cols] * b
    : heights[n + cols + 1] * (a + b - 1) +
        heights[n + 1] * (1 - b) +
        heights[n + cols] * (1 - a);
}

function decode({ count, data: text }, read, precision = data.precision) {
  const b = bytes(text);
  let i = 0,
    x = 0,
    z = 0;
  function uint() {
    let value = 0,
      shift = 0,
      byte;
    do {
      byte = b[i++];
      value |= (byte & 127) << shift;
      shift += 7;
    } while (byte & 128);
    return value;
  }
  const signed = () => {
    const n = uint();
    return n & 1 ? -(n + 1) / 2 : n / 2;
  };
  function points() {
    return Array.from({ length: uint() }, () => {
      x += signed();
      z += signed();
      return [x / precision, z / precision];
    });
  }
  return Array.from({ length: count }, () => read(uint, points));
}
function bounded(item, points, margin = 0.2) {
  let a = Infinity,
    b = -Infinity,
    c = Infinity,
    d = -Infinity;
  for (const [x, z] of points) {
    a = Math.min(a, x);
    b = Math.max(b, x);
    c = Math.min(c, z);
    d = Math.max(d, z);
  }
  item.box = [a - margin, b + margin, c - margin, d + margin];
  return item;
}
const readAreas = (from, kinds, precision) =>
  decode(from, (uint, points) => {
    const kind = kinds[uint()];
    const rings = Array.from({ length: uint() }, points);
    return bounded({ kind, rings }, rings[0]);
  }, precision);
/** The map. Without `curves`, roads keep the straight pieces that they are given in. */
function load({ curves = true } = {}) {
  const areas = readAreas(data.areas, data.areaKinds);
  const vacant = takeVacant(areas, unit);
  mendAreas(areas, ["pitch", "playground", "school", "hospital"], bounded);
  tellGrounds(areas, grounds, unit);
  let roads = decode(data.roads, (uint, points) => {
    const code = uint(),
      kind = data.roadKinds[code >> 2],
      ramp = Boolean(code & 1);
    const p = points();
    return bounded(
      { kind, bridge: Boolean(code & 2), w: ramp ? RAMP_METRES : ROAD_METRES[kind], p },
      p,
    );
  });
  applyFlow(roads, flow);
  const outlines = carParksOf(grounds);
  tellAisles(roads, outlines, ROAD_METRES.service);
  if (curves) {
    mendCuts(roads, unit, (road) => bounded(road, road.p));
    smoothRoads(roads, unit, {
      bound: (road) => bounded(road, road.p),
      places: stationPlaces,
    });
  }
  const streams = decode(data.streams, (uint, points) => {
    const w = [3, 6, 15][uint()],
      p = points();
    return bounded({ w, p }, p);
  });
  let buildings = decode(data.buildings, (uint, points) => {
    const code = uint(),
      p = points();
    return bounded({ h: code >> 2, type: code & 3, p }, p);
  });
  const fields = indexBoxes(areas.filter(({ kind }) => kind === "farmland"));
  applyTerraces(buildings, knownPlaces.terraces, data.precision);
  buildings = tellGreenhouses(buildings, (x, z) => fields([x, x, z, z]).some(({ rings }) => inside(rings, [x, z])), unit);
  for (const i of knownPlaces.estates ?? []) buildings[i].estate = true;
  applyStilts(buildings, knownPlaces.stilts, data.precision);
  applyFarms(buildings, knownPlaces.farms, data.precision);
  applyKnown(buildings, knownPlaces, { precision: data.precision, unit, bound: (b) => bounded(b, b.p) });
  const outdoors = readOutdoors(outdoorFacts, bounded);
  buildings = buildings.filter((b) => !isRange(b, outdoors.ranges, unit)); // fields within nets
  if (curves)
    partCarriageways({ roads, buildings }, unit, {
      fixed: tunnelsOf({}).flatMap(({ p }) => [p[0], p.at(-1)]),
      bound: (road, p) => bounded(Object.assign(road, { p }), p),
    });
  // Last again, for the ways into estates that the plan does not have.
  roads.push(...planEstateEntrances({ areas, roads, buildings, streams }, streets.crossings));
  roads.push(...passages().map((road) => bounded(road, road.p)));
  straightenCourts({ areas, roads, buildings }, unit, bounded);
  if (curves) roads = leadAround({ areas, roads, streams, buildings }, unit, bounded);
  areas.push(...planPlaygrounds({ areas, roads, streams, buildings }, grounds.playgrounds, unit, bounded));
  areas.push(...planSchoolYards({ areas, roads, streams, buildings, lots: outlines }, unit, bounded));
  const map = { areas, vacant, roads, streams, buildings, bounds: data.bounds, railways: railLand(areas, roads, unit) };
  map.tracks = joinTracks(roads); // whole, before their bridges take pieces of them
  sinkStreets(map, unit, bounded, mouthsOf);
  planRailDecks(map, unit, bounded);
  // Low bridges over water keep their decks, which bridge-detail.js was made for.
  const water = waterBridges(map, ground);
  layFlat(map, tunnelsOf(map), new Set(water.map(({ road }) => road)));
  const near = indexBoxes(map.roads),
    low = water.filter(({ road }) => !spansRoad(road, { roads: near(road.box) }));
  paveBridges(low.map(({ road }) => road), roads);
  seatLowBridges(low.map(({ road }) => road), roads, ground, data.bounds);
  planFlyovers(
    { ...map, bounds: data.bounds }, ground, low.map(({ road }) => ({ road, levels: deckLevels(road, ground) })), new Set(water.map(({ road }) => road)));
  if (curves) {
    map.underpasses = planUnderpasses(map, { ground, crossings: streets.crossings, bounds: data.bounds });
    sinkApproaches(map, map.underpasses, ground, bounded);
  }
  if (curves) taperJoints(roads, unit, (road) => road.bridge || deckLevels(road, ground));
  planDeckEdges(roads, ground);
  // Last, so that nothing moves what they keep off. The lots and yards of paint() keep off them.
  // Car parks with an outline of their own come after those that only their aisles tell of, whose
  // rows they take over.
  const seas = indexBoxes(areas.filter(({ kind }) => kind === "water"));
  map.wet = (x, z) => seas([x, x, z, z]).some(({ rings }) => inside(rings, [x, z]));
  const fuel = planStations(outdoors.fuel, map, unit);
  map.fuel = fuel.stations;
  map.gone = [...fuel.gone]; // From here on the buildings have other numbers than in the file.
  map.buildings = [...buildings.filter((b) => !fuel.gone.has(b)), ...fuel.shops.map((b) => bounded(b, b.p))];
  map.gates = carParkGates(grounds);
  const taken = (box, outline) => tooSteep(outline) || meetsStation(map.fuel, outline) || map.gates.some(({ clear }) => meets(outline, clear, 0.1 / unit));
  map.parks = planAisleParks(map, unit, taken, outlines);
  map.parks.push(...planMappedParks(outlines, map, unit, { parks: map.parks, taken }));
  map.gates = gatesInUse(map.gates, map.parks);
  map.estates = planEstates(map, grounds.estates ?? [], unit);
  map.parks.push(...map.estates.flatMap(({ park }) => park));
  map.ranges = planRanges(outdoors.ranges, map.buildings, unit, roads);
  map.golf = planGolf(outdoors.golf, unit, bounded, openGround(map));
  map.graves = planGraves(areas, { unit, vertical, ground, free: openGround(map) });
  map.tunnelYards = greenhouseYards(map.buildings, unit);
  // Chalets stand far apart on the meadows, and the lane between them has grass all along.
  const chalets = indexBoxes(alpine ? areas.filter(({ kind }) => kind === "grass") : []),
    meadows = ([x, z]) => chalets([x, x, z, z]).some(({ rings }) => inside(rings, [x, z]));
  if (european && curves)
    planVerges(roads, {
      unit, inside, crossings: streets.crossings, stops: streets.stops, near: indexBoxes(areas), houses: indexBoxes(alpine ? map.buildings.filter(({ p }) => !meadows(p[0])) : map.buildings), leave: (road) => deckLevels(road, ground),
    });
  map.fieldsNear = (rect) => fields(rect).filter(({ box: [x0, x1, z0, z1] }) => x0 < rect[1] && x1 > rect[0] && z0 < rect[3] && z1 > rect[2]);
  map.oldYards = planOldYards(map, { unit, vertical, ground, wet: map.wet, bound: bounded });
  map.tall = planTall(outdoors.tall, map.buildings, unit);
  map.breakwaters = planBreakwaters(map.tall.filter(({ kind }) => kind === "lighthouse"), roads.filter(({ kind }) => kind !== "rail"), map.wet, unit, bounded);
  for (const [x, z] of outdoors.elders) for (const area of areas) if (area.kind === "park" && isPocket(area) && inside(area.rings, [x, z])) area.elder = true;
  map.trams = outdoors.trams;
  map.tramPosts = []; // those that carry its wires
  if (map.trams.length) {
    const lines = map.trams.map(({ p }) => dense(p));
    for (const road of roads) if (road.kind !== "path") road.tram = meetsTram(road, lines);
  }
  map.piers = outdoors.piers;
  // Boats lie at the quays of the plan, but not at the wall on the inner side of a breakwater.
  map.moles = planQuays(map.breakwaters.map(({ quay: [p, wide] }) => ({ p, wide })).filter(({ p }) => {
    const [x, z] = p[p.length >> 1];
    return !outdoors.quays.some(({ p: q }) => distance(q, x, z) * unit < 4);
  }), map.wet, unit, bounded);
  map.quays = [
    ...planQuays(outdoors.quays, map.wet, unit, bounded),
    ...outdoors.aprons.map(({ p: apron }) => bounded({ p: [], pieces: [], apron }, apron, 0.02)),
  ];
  map.planted = [...offLanes(treesOf(outdoors, unit), indexBoxes(map.roads), unit), ...map.estates.flatMap(({ trees }) => trees)];
  map.wires = planWires(outdoors.wires, unit);
  map.ropes = planRopes(outdoors.ropes, { ground, unit, vertical });
  map.exits = outdoors.exits;
  map.poled = outdoors.poles;
  // The ground that each of them stands on, where nothing else may be.
  map.footings = [
    ...map.tall.map(({ x, z, wide }) => [x, z, wide / 2]),
    ...map.wires.pylons.map(({ x, z, portal }) => [x, z, portal ? 7 : 5]),
    // No tree reaches into the way of a cabin. Those that stay below its floor may stand there.
    ...map.ropes.flatMap(({ stands, long, at }) => [
      ...stands.filter(({ end }) => end).map(({ x, z }) => [x, z, 9]),
      ...Array.from({ length: Math.ceil(long / 5) }, (_, i) => at(i * 5, 0)).map(([x, y, z]) => [x, z, SWATH, y - (CABIN.hang + CABIN.tall + 1) * vertical]),
      ...stands.filter(({ end }) => !end).map(({ x, z }) => [x, z, 2]),
    ]),
  ].filter(([x, z]) => x > X0 && x < X1 && z > Z0 && z < Z1).map(([x, z, metres, below]) => {
    const r = metres / unit,
      p = [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
    return bounded({ p, below }, p, 0);
  });
  return map;
}
export { ground as regionGround, load as loadRegion, paint as paintRegion };

/** Whether a place is on neither water, a street nor a building. */
function openGround({ areas, roads, buildings }) {
  const near = [areas.filter(({ kind }) => kind === "water"), buildings, roads].map((list) => indexBoxes(list));
  return (x, z) => {
    const [water, houses, streets] = near.map((index) => index([x, x, z, z]));
    return !water.some(({ rings }) => inside(rings, [x, z])) && !houses.some(({ p }) => inside([p], [x, z])) &&
      !streets.some((road) => distance(road.p, x, z) * unit < road.w / 2 + Math.max(2, pavementOf(road)));
  };
}
/** From a line to a place. */
function distance(p, x, z) {
  let best = Infinity;
  // Asked hundreds of thousands of times while a town opens: no arrays, and Math.hypot() only for what may be closer.
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1][0],
      b = p[i - 1][1],
      dx = p[i][0] - a,
      dz = p[i][1] - b,
      t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))),
      u = x - a - t * dx,
      v = z - b - t * dz;
    if (Math.abs(u) < best && Math.abs(v) < best) best = Math.min(best, Math.hypot(u, v));
  }
  return best;
}

/** Of the grass beside a street in the open country, which is mown and full of dust. */
const VERGE_TONE = "#8a9b57";
/** Tones of the areas, but for built land, see lotLand. */
const land = {
  school: "#d0c9bb",
  hospital: "#d0c9bc",
  military: "#8b9968",
  cemetery: "#6e904b",
  farmland: "#8fa257",
  grass: "#5c8c42",
  park: "#54843c",
  golf: "#5f9444",
  wood: "#2f5227",
  sand: "#dccb9c",
  playground: "#d3aa7a",
  pitch: "#4f8f55",
  water: "#42a6ae",
};

function canvasContext(w, h, options) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d", options);
}
function randomizer(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
let textures;
const patterns = () => (textures ??= landTextures(canvasContext, randomizer(91)));

/** The surface of the blocks, and nothing where other land lies on them, for the plants. */
function paintBlocks(ctx, map, [x, z, w, d]) {
  for (const area of map.areas) {
    const { kind, rings, box: b } = area;
    if (b[0] > x + w || b[1] < x || b[2] > z + d || b[3] < z) continue;
    ctx.beginPath();
    for (const ring of rings) {
      ring.forEach(([u, v], i) => (i ? ctx.lineTo(u, v) : ctx.moveTo(u, v)));
      ctx.closePath();
    }
    ctx.fillStyle = lotLand[kind] ? blockGround(map, unit).of(area) : BARE;
    ctx.fill("evenodd");
  }
}
/** With `tones` each parcel has its own surface. Whoever reads the ground from the picture wants it as one. */
const paintYards = (ctx, map, rect, detailed, tones = true) => {
  paintLots(ctx, map, {
    rect, unit, detailed, ground, tones,
    sites: regionalSites.filter((s) => !s.preserve).map((s) => s.box),
  });
  // No paving reaches a stream: it runs between slopes of grass.
  paintBanks(ctx, map.streams, rect, unit);
  const { at } = blockGround(map, unit);
  if (detailed)
    paintHomePlots(ctx, homePlots(map, unit), rect, {
      unit,
      seen({ b: { box: [a, b, c, d] }, pieces }) {
        const tone = at((a + b) / 2, (c + d) / 2);
        return !tone || (tone !== CEMENT && pieces.length > 0);
      },
    });
  paintEstates(ctx, map.estates, { rect, unit, detailed });
};
/** Whether the ground of an outline is too steep for a car park. */
const tooSteep = (outline) => {
  const heights = outline.map((q) => ground(...q));
  return outline.some((a, i) => outline.some((b, k) =>
    k > i && Math.abs(heights[i] - heights[k]) > MOST_LEAN * vertical * unit * Math.hypot(a[0] - b[0], a[1] - b[1])));
};
const works = new WeakMap();
/** The grounds of works, planned once. */
function worksOf(map) {
  if (!works.has(map))
    works.set(map, planWorks(map, {
      unit,
      height: (x, z) => ground(x, z) / vertical,
    }));
  return works.get(map);
}
const crossings = new WeakMap();
/** The bridges that are painted over the roads and rails below them, found once. */
function overpassesOf(map) {
  if (!crossings.has(map))
    crossings.set(map, overpasses(
      map.roads.filter((r) => r.bridge && r.kind !== "path" && !deckLevels(r, ground)), map.roads));
  return crossings.get(map);
}
const kerbs = new WeakMap();
/** The roads whose asphalt stops at the kerb of a lesser street, found once. */
function kerbEnds(map) {
  if (!kerbs.has(map)) kerbs.set(map, endsAtKerbs(map.roads, unit));
  return kerbs.get(map);
}
// Paint any rectangle of the map. The overview and the close-ups share this
// routine, so they line up exactly. `beds` adds those that only a close-up shows.
function paint(ctx, map, [x, z, w, d], detailed, beds) {
  const { width, height } = ctx.canvas;
  const scale = width / w;
  ctx.setTransform(scale, 0, 0, height / d, -x * scale, (-z * height) / d);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.fillStyle = "#879d5d";
  ctx.fillRect(x, z, w, d);
  const visible = ({ box: b }) =>
    b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z;
  function trace(p, close) {
    p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    if (close) ctx.closePath();
  }
  function line(p, color, metres, pixels = 0) {
    ctx.beginPath();
    trace(p);
    ctx.lineWidth = Math.max(metres / unit, pixels / scale);
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  /** Along a road, which may narrow toward its ends, see road-joints.js. */
  function ribbon({ p, w: width, widths }, color, extra = 0, pixels = 0) {
    if (!widths) return line(p, color, width + extra, pixels);
    const half = widths.map((wide) => Math.max((wide + extra) / unit, pixels / scale) / 2);
    ctx.fillStyle = color;
    p.forEach(([u, v], i) => {
      ctx.beginPath();
      ctx.arc(u, v, half[i], 0, 7);
      ctx.fill();
      if (!i) return;
      const [a, b] = p[i - 1],
        l = Math.hypot(u - a, v - b) || 1,
        [s, t] = [(b - v) / l, (u - a) / l],
        [m, n] = [half[i - 1], half[i]];
      ctx.beginPath();
      trace([[a + s * m, b + t * m], [u + s * n, v + t * n], [u - s * n, v - t * n], [a - s * m, b - t * m]], true);
      ctx.fill();
    });
  }
  /**
   * The ribbon of a road up to the kerb where it ends on a lesser street. The pavement of a street that comes out on a
   * lane would show beyond it as half a disc.
   */
  function pave(road, color, extra = 0, pixels = 0.8) {
    const known = kerbEnds(map).get(road),
      cut = extra ? known?.walks : known;
    if (!cut) return ribbon(road, color, extra, pixels);
    ctx.lineCap = "butt";
    line(cut.p, color, road.w + extra, pixels);
    ctx.lineCap = "round";
    for (const q of cut.ends) line([q, q], color, road.w + extra, pixels);
  }
  const areas = map.areas.filter(visible);
  const detail = landDetail(ctx, patterns(), areas, detailed, map.tunnelYards);
  detail.open([x, z, w, d]);
  function shape(a, color, margin) {
    ctx.beginPath();
    for (const r of detailed && a.kind === "wood" ? roughEdge(a.rings) : a.rings) trace(r, true);
    ctx.lineWidth = Math.max(margin / unit, 1 / scale);
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  const woods = detailed ? areas.filter((a) => a.kind === "wood") : [];
  for (const a of areas) {
    if (a.kind === "water" || isCorner(a)) continue; // these have a rim of stone, and no lawn around it
    if (a === woods[0]) paintFringe(ctx, woods, land.wood, [x, z, w, d], areas.filter(({ kind }) => lotLand[kind])); // on all else that lies below woods
    detail.area(a, () => {
      const tone = lotLand[a.kind] ? blockGround(map, unit).of(a) : land[a.kind];
      shape(a, tone, 0);
      ctx.fillStyle = tone;
      ctx.fill("evenodd");
    });
  }
  paintGolf(ctx, map.golf, [x, z, w, d], { unit, scale, detailed });
  paintGraves(ctx, map.graves, [x, z, w, d], { unit, detailed });
  paintGreenhouseYards(ctx, map.tunnelYards, [x, z, w, d], { unit, detailed, fields: map.fieldsNear });
  if (config.landmarks) paintVineyards(ctx, config.landmarks, [x, z, w, d], { unit, detailed });
  paintPitches(ctx, map, [x, z, w, d], scale, land.pitch);
  paintWorks(ctx, worksOf(map), { rect: [x, z, w, d], unit, detailed, grain: detail.grain });
  paintYards(ctx, map, [x, z, w, d], detailed);
  paintOldYards(ctx, map.oldYards, [x, z, w, d], { unit, detailed }); // which belong to nobody around
  paintRanges(ctx, map.ranges, [x, z, w, d], { unit, detailed }); // over the slabs of a yard around it
  paintStations(ctx, map.fuel, [x, z, w, d], { unit, detailed });
  if (map.verge) paintVerge(ctx, map.verge, detail.grain);
  if (map.wallGreens) paintVerge(ctx, map.wallGreens, detail.grain, bedTone);
  beds?.();
  const railway = { rect: [x, z, w, d], unit, scale, context: canvasContext };
  paintRailLand(ctx, areas.filter((a) => map.railways.has(a)), railway);
  const water = areas.filter((a) => a.kind === "water");
  const streams = map.streams.filter(visible);
  // Soft contact shade gathers estates into readable blocks from far away. The water
  // is opaque and covers what reaches it.
  const shading = (map.shading ?? map.buildings).filter((b) => (detailed || b.h >= 12) && visible(b));
  paintContactShade(ctx, shading, { unit, detailed, rect: [x, z, w, d] });
  paintWater(ctx, map, {
    areas: water, streams, rect: [x, z, w, d], scale, unit, bounds: data.bounds, detailed,
  });
  paintBreakwaters(ctx, map.breakwaters, [x, z, w, d], { unit, detailed });
  paintQuays(ctx, map.quays, [x, z, w, d]);
  paintPlazas(ctx, [x, z, w, d], detailed);
  if (detailed) paintStationPaving(ctx, [x, z, w, d]);
  // A deck is a mesh of its own. Painted on the ground as well, it would run below
  // itself and over the streets that it crosses.
  const roads = map.roads.filter((r) => visible(r) && !deckLevels(r, ground));
  // Bridges without a deck are streets like any other, unless they lead over something.
  const over = overpassesOf(map);
  // The estimated drives end below the streets that they leave, like all other lanes.
  const level = roads.filter((r) => !over.has(r) && r.kind !== "rail"),
    streets = [...level.filter((r) => r.estimated), ...level.filter((r) => !r.estimated)];
  const rails = roads.filter((r) => r.kind === "rail");
  paintTracks(ctx, rails.filter((r) => !over.has(r)), railway);
  for (const list of [streets, roads.filter((r) => over.has(r) && r.kind !== "rail")]) {
    const raised = list !== streets;
    // The edges of an overpass end where it does, and not in a round stub on the next street.
    ctx.lineCap = raised ? "butt" : "round";
    if (raised) for (const road of list) ribbon(road, "#8b918c", 5.4, 1.8);
    for (const road of list) {
      const { kind, p, w: width } = road;
      if (kind === "path") {
        if (detailed) line(p, "#e3dac8", 2.4);
      } else if (kind === "runway") line(p, "#b9bdb4", width);
      else
        // Close up, the pavements of road-paint.js lie on this border. Nobody walks beside a
        // motorway or a slip road, which have a shoulder instead.
        // Houses stand right beside the lanes between them, which have no pavement but a gutter.
        (raised ? ribbon : pave)(road, shouldered(road) ? D_SHOULDER : detailed ? pavementTone : "#f5ecd6", kind === "service" ? 0.5 : 2 * pavementOf(road), 1.4);
    }
    for (const road of list) if (road.verges) paintVerges(road, unit, (p, metres, round) => {
      ctx.lineCap = round ? "round" : "butt";
      line(p, VERGE_TONE, metres);
      ctx.lineCap = "round";
    });
    // Over the borders of their aisles, and below their asphalt.
    if (!raised) paintAisleParks(ctx, map.parks, { rect: [x, z, w, d], unit, detailed });
    ctx.lineCap = "round";
    for (const road of list)
      if (asphalt[road.kind]) pave(road, asphalt[road.kind]);
  }
  paintTracks(ctx, rails.filter((r) => over.has(r)), railway);
}

function texture(canvas, color = true) {
  const map = new T.CanvasTexture(canvas);
  if (color) map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
// Baked slope shading keeps low hills legible at the ten kilometre scale.
function shadeRelief(ctx) {
  const relief = canvasContext(cols, rows);
  const image = relief.createImageData(cols, rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const at = (u, v) =>
        heights[
          Math.max(0, Math.min(rows - 1, v)) * cols +
            Math.max(0, Math.min(cols - 1, u))
        ];
      const slope =
        (at(i + 1, j) - at(i - 1, j)) * 1.1 +
        (at(i, j - 1) - at(i, j + 1)) * 0.8;
      const hollow =
        at(i - 3, j) + at(i + 3, j) + at(i, j - 3) + at(i, j + 3) - 4 * at(i, j);
      const light = slope * 0.75 - Math.max(0, hollow) * 0.32;
      const n = (j * cols + i) * 4,
        c = light > 0 ? [255, 244, 205] : [30, 56, 58];
      image.data.set(c, n);
      image.data[n + 3] = Math.min(0.34, Math.abs(light)) * 255;
    }
  relief.putImageData(image, 0, 0);
  /** The tone of a road as it looks on the ground at a place, by the share `part` of this shading. */
  apply.on = (tone, x, z, part) => {
    if (part <= 0) return tone;
    const i = T.MathUtils.clamp((x - X0) / spacing, 0, cols - 1),
      j = T.MathUtils.clamp((z - Z0) / spacing, 0, rows - 1),
      [u, v] = [Math.min(cols - 2, Math.floor(i)), Math.min(rows - 2, Math.floor(j))];
    // Mixed as the canvas does it: by the numbers of the colours, not by their light.
    const mixed = tone.clone().convertLinearToSRGB(),
      base = mixed.clone(),
      over = new T.Color();
    for (const [a, b, share] of [
      [u, v, (u + 1 - i) * (v + 1 - j)], [u + 1, v, (i - u) * (v + 1 - j)],
      [u, v + 1, (u + 1 - i) * (j - v)], [u + 1, v + 1, (i - u) * (j - v)],
    ]) {
      const n = (b * cols + a) * 4,
        k = (image.data[n + 3] / 255) * share * part;
      over.setRGB(image.data[n] / 255, image.data[n + 1] / 255, image.data[n + 2] / 255);
      for (const c of ["r", "g", "b"]) mixed[c] += (over[c] - base[c]) * k;
    }
    return mixed.convertSRGBToLinear();
  };
  return apply;
  function apply(ctx, [x, z, w, d]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingQuality = "high";
    // Grid samples sit on vertices, so texel centres need a half step.
    ctx.drawImage(
      relief.canvas,
      (x - X0) / spacing + 0.5,
      (z - Z0) / spacing + 0.5,
      w / spacing,
      d / spacing,
      0,
      0,
      ctx.canvas.width,
      ctx.canvas.height,
    );
  };
}
function paintLights(map, lamps, posts) {
  const [wide, deep] = [W, D].map((n) => Math.round((1800 * n) / Math.max(W, D))),
    ctx = canvasContext(wide, deep);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, wide, deep);
  ctx.setTransform(wide / W, 0, 0, deep / D, (-X0 * wide) / W, (-Z0 * deep) / D);
  paintNightStreets(ctx, map, {
    lots: shopLots,
    stations: [
      ...data.stations.map(({ x, z }) => [x, z]),
      ...subways.flatMap(({ exits }) => exits.map(([, x, z]) => [x, z])),
    ],
    works: worksOf(map),
    lamps,
    posts,
    compact: isMobile(),
    context: canvasContext,
  });
  return texture(ctx.canvas);
}

const clock = { value: 0 };
// Moving water and fine grain.
const groundDetail = `
        vec2 plan=vPlan*150.;
        float foot=length(fwidth(plan));
        float wet=smoothstep(.1,.18,diffuseColor.b-diffuseColor.r);${iceShader}
        if(wet>.001){${waterDetail}
        }else{
          vec3 h=fract(floor(plan*.5).xyx*vec3(.1031,.1030,.0973));
          h+=dot(h,h.yzx+33.33);
          // Seen from the ground, squares of even tone would show as tiles.
          float eye=1.-smoothstep(.02,.07,foot);
          diffuseColor.rgb*=1.+(fract((h.x+h.y)*h.z)-.5)*.06*(1.-smoothstep(1.8,5.,foot))*(1.-.8*eye);
          float close=1.-smoothstep(.1,.42,foot);
          if(close>0.){
            // Flagstones in a running bond on paved ground, brick on the walks to the doors,
            // and mown grass on lawns. They are told by their tone: stone is a warm grey,
            // brick warmer than that, and grass greener than anything.
            vec3 ink=diffuseColor.rgb;
            float warm=ink.r-ink.b,green=ink.g-max(ink.r,ink.b);
            float dry=1.-smoothstep(-.03,0.,green);
            // The shade by the walls is painted over the ground and takes the warmth out of it.
            // Stone and brick stay on one line on the way, on which hue is 0. Fields and vacant
            // land lie off it. Shaded brick is no warmer than some stone, but darker, so clay
            // counts from a line between them. Playgrounds are far above it, sleepers darker.
            float tint=warm/max(ink.r,.01),hue=green/max(ink.r,.01)+.585*tint-.035;
            float clay=tint-min(.28+.27*ink.r,.1+.7*ink.r);
            float burnt=smoothstep(-.01,.025,clay)*smoothstep(.16,.185,ink.r);
            float dim=smoothstep(.14,.21,tint)*(1.-smoothstep(.2,.3,ink.r));
            float paved=smoothstep(.02,.06,warm)*(1.-smoothstep(.17,.23,warm))*(1.-burnt)*(1.-dim)*dry*close;
            float brick=burnt*(1.-smoothstep(.15,.2,clay))*(1.-smoothstep(.02,.07,hue))*close;
            vec2 bond=mat2(.94,.342,-.342,.94)*plan/vec2(1.8,.9);
            bond.x+=.5*mod(floor(bond.y),2.);
            vec2 stone=floor(bond),rim=min(fract(bond),1.-fract(bond))*vec2(1.8,.9);
            // A crisp joint, which gets fainter instead of wider where a pixel holds more.
            float joint=clamp(.5-(min(rim.x,rim.y)-.015)/foot,0.,1.)*min(1.,.08/foot);
            vec3 k=fract(stone.xyx*vec3(.1031,.1030,.0973));
            k+=dot(k,k.yzx+33.33);
            float fired=fract((k.x+k.y)*k.z);
            // Every eighth course is a darker band, which shows where single stones no longer do.
            float course=step(.875,fract(bond.y/8.))+step(.75,fract((bond.x-.5*mod(floor(bond.y),2.))/4.));
            // The yards of old houses are cement, a grey without warmth and lighter than any street. It was
            // poured in fields of three metres, of which some are older, and some were mended. Within two
            // metres of a wall the shade makes it the same as asphalt or stone, so there it has no joints.
            float raw=(1.-smoothstep(.014,.034,tint))*smoothstep(-.07,-.03,tint)*(1.-smoothstep(.025,.06,abs(green)/max(ink.r,.01)))*smoothstep(.2,.25,ink.r)*(1.-smoothstep(.5,.6,ink.r))*close;
            vec2 pour=mat2(.94,.342,-.342,.94)*plan/3.2,field=floor(pour),edge=min(fract(pour),1.-fract(pour))*3.2;
            float seam=clamp(.5-(min(edge.x,edge.y)-.02)/foot,0.,1.)*min(1.,.1/foot);
            vec3 c=fract(field.xyx*vec3(.1031,.1030,.0973));
            c+=dot(c,c.yzx+33.33);
            float age=fract((c.x+c.y)*c.z);
            float slab=fired-.5;
            slab=slab*.1-.08*step(.95,fired)-.07*min(course,1.);
            vec3 b=fract(floor(plan*vec2(2.5,5.)).xyx*vec3(.1031,.1030,.0973));
            b+=dot(b,b.yzx+33.33);
            vec3 blade=fract(floor(plan*5.).xyx*vec3(.1031,.1030,.0973));
            blade+=dot(blade,blade.yzx+33.33);
            float mown=(fract((blade.x+blade.y)*blade.z)-.5)*.2*(1.-.85*eye);
            if(eye>0.){
              // Tufts of a few centimetres, which run out before they are smaller than a pixel.
              vec2 row=plan*vec2(26.,9.);
              row.x+=7.*fract(floor(row.y)*.618034);
              vec3 tuft=fract(floor(row).xyx*vec3(.1031,.1030,.0973));
              tuft+=dot(tuft,tuft.yzx+33.33);
              mown+=(fract((tuft.x+tuft.y)*tuft.z)-.5)*.2*eye*(1.-smoothstep(.008,.035,foot));
            }
            diffuseColor.rgb*=1.+paved*(slab-joint*.6)+raw*((age-.5)*.09-.09*step(.9,age)-seam*.34)+brick*(fract((b.x+b.y)*b.z)-.5)*.3
              +smoothstep(.04,.1,green)*close*mown;
          }
        }`;
// Where the snow of the Alps begins, set once the ground is known.
const snowLine = { value: 0 };
// The crisp crop of near views, see focus-ground.js.
const crop = focusUniforms();
/** `mirror` holds the uniforms of water-mirror.js, if the town has any water. */
function terrainMaterial(map, lights, mirror, compact) {
  const material = new T.MeshLambertMaterial({
    map,
    emissiveMap: lights,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    userData: { ownLamps: true },
  });
  material.extensions = { derivatives: true }; // fwidth on WebGL 1
  material.onBeforeCompile = (shader) => {
    shader.uniforms.clock = clock;
    Object.assign(shader.uniforms, crop, mirror, { darkness, ponds }, alpine && { snowLine });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPlan;varying float vRise;" + (alpine ? "varying float vSteep;" : ""))
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlan=position.xz;vRise=position.y;" + (alpine ? cragVertex : ""));
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 vPlan;uniform float clock,darkness;" + iceHead + focusHead + (mirror ? mirrorHead : alpine ? "varying float vRise;" : "") + (alpine ? cragHead : ""),
      )
      .replace(
        "#include <map_fragment>",
        "#include <map_fragment>" + focusFragment + groundDetail + (alpine ? cragFragment : ""),
      )
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        // Pale ground throws back more of the light of the lamps than asphalt.
        totalEmissiveRadiance*=.45+1.75*diffuseColor.rgb/(diffuseColor.rgb+.35);` + (mirror ? mirrorFragment(compact) : ""));
  };
  return material;
}

// Window bays are generated from metres along the wall and above the street.
// They dissolve into their average tone before they could alias.
const darkness = { value: 0 };
function buildingMaterial() {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.extensions = { derivatives: true }; // fwidth on WebGL 1
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { darkness });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 facade;attribute vec4 span;varying vec3 vFacade;varying vec4 vSpan;varying vec2 vPlan;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFacade=facade;vSpan=span;vPlan=position.xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vFacade;varying vec4 vSpan;varying vec2 vPlan;uniform float darkness;" +
          facadeHelpers +
          pavementHelpers,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>${petalShader}
        vec3 windowLight=vec3(0.);
        vec2 bayMetres=vFacade.xy;
        vec2 bayWidth=max(fwidth(bayMetres),vec2(.002));
        float grain=length(fwidth(vPlan))*150.; // metres per pixel
        if(vFacade.z>=0.){${facadeShader}
        }else if(vFacade.z<-4.5){ // Road markings and kerbs, see road-paint.js
          diffuseColor.rgb=mix(diffuseColor.rgb,vSpan.rgb/65535.,smoothstep(.9,3.2,grain));${pavementShader}
          windowLight=diffuseColor.rgb*vec3(1.,.72,.44)*${european ? ".14" : ".3"}*darkness;
        }else if(vFacade.z<-3.5){ // Awnings${awningShader}
          windowLight=diffuseColor.rgb*vec3(1.,.8,.55)*.5*darkness;
        }else if(vFacade.z<-2.5) // Accent windows of the regional models
          windowLight=mix(diffuseColor.rgb,vec3(1.,.76,.42),.45)*(.08+.87*darkness);
        else if(vFacade.z<-1.5){ // Decks, see deckLamps(), and the ramps of underpasses
          float lamp=(fract(vFacade.x/${LAMP_STEP.desktop}.+.5)-.5)*${LAMP_STEP.desktop}.;
          float pool=mix(exp(-lamp*lamp/60.),.43,smoothstep(5.,14.,grain));
          windowLight=vec3(1.,.55,.27)*(.03+.27*pool)*(1.-vFacade.y)*darkness;
        }
        else{${roofShader}
        }${european ? "if(vFacade.z<-1.5&&vFacade.z>=-2.5)windowLight*=.45; // decks between low lanterns" : ""}`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=windowLight;",
      );
  };
  return material;
}

const footing = { x0: X0, z0: Z0, spacing, ground }; // the terrain, for seatBuilding()
const facades = createFacades({ ground, unit, vertical, land: footing });
const halls = createStilts({ ground, unit, vertical, seat: facades.seat }); // below homes on columns
const blank = [0, 0, 0, 0];
class Prisms {
  position = [];
  normal = [];
  color = [];
  facade = [];
  span = [];
  index = [];
  push(x, y, z, nx, ny, nz, c, u, v, kind, span = blank) {
    this.position.push(x, y, z);
    this.normal.push(nx, ny, nz);
    this.color.push(c.r * 255, c.g * 255, c.b * 255);
    this.facade.push(u, v, kind);
    this.span.push(span[0], span[1], span[2], span[3]);
    // Pavements get their pavers and kerbstones, see sidewalk-finish.js.
    const part = kind < -4.5 && pavementPart(kind, ny, c, span[0], span[1], span[2]);
    if (part) markPavement(this, part, unit);
    return this.position.length / 3 - 1;
  }
  // Every wall starts its own metres and knows its size, so windows fit it.
  // `height` is that of the building without what its walls gain on a slope.
  // `rise` and `bare` tell how it stands on a slope, see seat() in region-facades.js.
  // `front` replaces role 0, see facadeShader. `gridHeight` is the wall height in
  // metres that storeys are fitted to, for parts that continue a taller building.
  add(
    p,
    foot,
    top,
    metres,
    wall,
    roof,
    kind,
    {
      style = 0, shop = false, rise = 0, bare = () => 0, front = 0,
      gridHeight = metres, height = metres, finish = 0, faces = null,
    } = {},
  ) {
    const { pts, sides } = facades.sidesOf(p);
    const dm = (n) => Math.max(0, Math.min(65535, Math.round(n * 10)));
    for (const side of sides) {
      const { a, b, l, nx, nz, role } = side;
      const u = l * unit;
      // Without windows it is a mark of roof-finish.js, which no wall has.
      const flags = () =>
        packWall({ role: role || front, shop: shop && (!faces || faces(side)), rise, bare: bare([a.x, a.y], [b.x, b.y]) });
      const span = [dm(u), dm(gridHeight), style, kind === -1 ? finish : kind === PETAL ? 0 : flags()];
      const n = this.push(a.x, foot, a.y, nx, 0, nz, wall, 0, 0, kind, span);
      this.push(a.x, top, a.y, nx, 0, nz, wall, 0, metres, kind, span);
      this.push(b.x, top, b.y, nx, 0, nz, wall, u, metres, kind, span);
      this.push(b.x, foot, b.y, nx, 0, nz, wall, u, 0, kind, span);
      this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
    const first = this.position.length / 3;
    const grid = kind < 0 && !finish ? null : roofGrid(sides, Math.floor(kind % 8), unit, height);
    for (const a of pts)
      this.push(a.x, top, a.y, 0, 1, 0, roof, ...(grid?.at(a) ?? [0, 0]), kind === PETAL ? PETAL : -1, grid?.span);
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(pts, []))
      this.index.push(first + a, first + c, first + b);
  }
  // Normals as signed bytes, 3 instead of 12 per vertex. Each is brought to unit
  // length first, as bytes would wrap beyond 1. The shader normalizes them again.
  packedNormals() {
    const { normal } = this,
      packed = new T.Int8BufferAttribute(normal.length, 3, true), // filled in place
      { array } = packed;
    for (let i = 0; i < normal.length; i += 3) {
      const scale = 127 / (Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1);
      for (let k = i; k < i + 3; k++) array[k] = Math.round(normal[k] * scale);
    }
    return packed;
  }
  mesh(material) {
    if (!this.index.length) return null;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", this.packedNormals());
    g.setAttribute("color", new T.Uint8BufferAttribute(this.color, 3, true));
    g.setAttribute("facade", new T.Float32BufferAttribute(this.facade, 3));
    g.setAttribute("span", new T.Uint16BufferAttribute(this.span, 4));
    g.setIndex(this.index);
    const mesh = new T.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
function addBuilding(batch, building) {
  const { p, h, type, style, shop, floors, tones, clad, stilts } = building;
  let cx = 0,
    cz = 0;
  for (const [x, z] of p) {
    cx += x / p.length;
    cz += z / p.length;
  }
  const seat = facades.seat({ p, h, shop }),
    { foot, top, rise, bare } = stilts ? { foot: stilts.under, top: seat.top, rise: 0 } : seat;
  const { wall, roof, plant } = tones ?? paletteOf(type, style, cx, cz);
  if (stilts) halls.base(batch, { stilts }, wall);
  const seed = seedOf(p);
  batch.add(
    p,
    foot,
    top,
    (top - foot) / vertical,
    wall,
    roof,
    clad === undefined ? withFloors(type + seed, plausibleFloors({ floors, h, type })) : -1,
    clad === undefined ? { style, shop, rise, bare, height: h, faces: european && shop ? (side) => facades.shopWall(building, side) : null } : { style: clad, height: h, finish: FINISH.clad },
  );
  if (h < 24) return;
  // A lift room, aligned with the longest wall, on roofs wide enough for it.
  let length = 0,
    ux = 1,
    uz = 0,
    around = 0,
    area = 0;
  p.forEach(([x, z], i) => {
    const [a, b] = p[(i + 1) % p.length],
      l = Math.hypot(a - x, b - z);
    around += l;
    area += (x * b - a * z) / 2;
    if (l > length) {
      length = l;
      ux = (a - x) / l;
      uz = (b - z) / l;
    }
  });
  const depth = (2 * Math.abs(area)) / around;
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > cz !== p[j][1] > cz &&
      cx < ((p[j][0] - p[i][0]) * (cz - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      inside = !inside;
  if (!inside || depth < 0.045) return;
  const [long, wide, tall] = plantShape(type, style);
  const a = Math.min(0.09, depth * 0.45) * long,
    b = Math.min(0.05, depth * 0.24) * wide;
  batch.add(
    [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ].map(([s, t]) => [cx + s * ux - t * uz, cz + s * uz + t * ux]),
    top,
    top + liftRise(h, tall),
    4,
    plant,
    plant,
    -1,
  );
}

/** The far canopy: a crown without a trunk. urbanTree() replaces it up close. */
function treeModel() {
  const g = new T.IcosahedronGeometry(1, 0).scale(1, 0.85, 1);
  const p = g.attributes.position,
    color = [];
  for (let i = 0; i < p.count; i++) {
    const light = 0.76 + 0.24 * p.getY(i);
    color.push(light, light * 1.02, light * 0.92);
  }
  g.deleteAttribute("uv");
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  return g.translate(0, 0.5, 0);
}

const intersects = (b, x, z) =>
  b[0] < x + CW && b[1] > x && b[2] < z + CD && b[3] > z;

const WORKING = new Set(["industrial", "military", "school", "hospital", "playground"]); // where no neighbour sits before a house
const VERGELESS = new Set(["wood", "park", "grass", "farmland", "water", "pitch", "sand", "cemetery"]); // green already, or somebody's
/** `invalidate()` requests a repaint once a texture is ready or no longer needed. */
export function addRegion(scene, invalidate = () => {}) {
  const group = new T.Group();
  group.name = "region";
  scene.add(group);
  const map = load();
  halls.settle(map.buildings);
  facades.classify({ ...map, bounds: data.bounds });
  // Yards on a slope are raised before anything asks how high their houses stand.
  const terraces = planTerraces(homePlots(map, unit).near(data.bounds), map.buildings, { ground, unit, vertical }),
    raised = terraceIndex(terraces, unit);
  facades.raise(raised);
  const meetsDeck = indexDecks(map.roads.filter((r) => deckLevels(r, ground)));
  // The places that are modelled for this town. They come before the ground is painted, which is
  // shaded at the foot of what really stands there.
  const masonry = buildingMaterial(),
    models = createRegionalModels(ground, masonry),
    standing = map.buildings.filter((b) => !models.replaces(b));
  map.shading = [...standing, ...models.footprints.map((o) => bounded({ ...o }, o.p))];
  const compact = isMobile(); // less relief, to keep phones cool
  const subway = planExits(
    { exits: map.exits, stations: data.stations }, { ...map, rise: (x, z) => ground(x, z) / vertical }, unit,
    ({ x, z }) => models.hasStation(x, z),
  );
  /** Whether a model or a way down to a station is within some metres of a place. */
  const refuels = stationCover(map.fuel, unit);
  const modelled = (x, z, metres) => models.occupied(x, z, metres) || subway.covers(x, z, metres) || refuels(x, z, metres / unit);
  let poles = null, // of the lanes. All that is placed after them keeps off
    masts = null, // of the railway, which come before them
    onBed = null, // whether a bed at the foot of a wall is within some metres of a place
    courtly = null; // what stands between the houses, which comes last
  const tram = map.trams.length ? tramOf() : null;
  if (tram) map.tramPosts = tram.posts.map(({ x, z }) => ({ x: x / unit, z: z / unit, y: ground(x / unit, z / unit), radius: tram.thick }));
  const occupied = (x, z, metres) => modelled(x, z, metres) || Boolean(tram?.covers(x, z, metres)) || Boolean(courtly?.(x, z, metres)) || Boolean(onBed?.(x, z, metres)) || Boolean(masts?.covers(x, z, metres)) || Boolean(poles?.covers(x, z, metres)) || Boolean(raised.at(x, z, metres));
  /** The trams of the map on their streets, see tram-line.js. */
  function tramOf() {
    const carried = map.roads.filter((road) => road.tram === "along"),
      decks = carried.flatMap((road) => (deckLevels(road, ground) ? [{ road, levels: deckLevels(road, ground) }] : [])),
      onDeck = heightOfTracks(decks, () => null, unit),
      level = (x, z) => onDeck(x / unit, z / unit) ?? ground(x / unit, z / unit),
      houses = indexBoxes(standing),
      ways = indexBoxes(map.roads.filter(({ kind }) => kind !== "path").map((road) => bounded({ road }, road.p, 0.05))),
      /** The street of the line at a place, or with `from`, a place of the line, whether another one passes there. */
      road = (x, z, from = null) => {
        const [u, v] = [x / unit, z / unit],
          near = ways([u, u, v, v]).map(({ road: o }) => ({ o, d: distance(o.p, u, v) * unit }));
        // Its pavement as well, where a post at the corner would leave less than a metre to those who walk around it.
        if (from) return { other: near.some(({ o, d }) => d < o.w / 2 + Math.max(0.3, pavementOf(o)) && !(o.tram === "along" && distance(o.p, from[0] / unit, from[1] / unit) * unit < 1.6)) };
        const on = near.find(({ o, d }) => o.tram === "along" && d < 1.6)?.o;
        return on ? { w: on.w, middle: closestOn(on.p.map(([a, b]) => [a * unit, b * unit]), x, z) } : null;
      };
    const plan = planTram(map.trams, {
      level, road,
      wall: (x, z) => {
        const [u, v] = [x / unit, z / unit],
          house = houses([u, u, v, v]).find(({ p }) => inside([p], [u, v]));
        return house ? (facades.seat(house).top - level(x, z)) / vertical : 0;
      },
      free: (x, z, metres) => !modelled(x / unit, z / unit, metres) && !map.wet(x / unit, z / unit),
    });
    return Object.assign(plan, { level, lift: (x, z) => (onDeck(x / unit, z / unit) !== null ? "deck" : models.cleared(x / unit, z / unit) ? "place" : "street") });
  }
  dressKnown(map.buildings);
  const known = createKnown(map, { ground, unit, vertical, seat: facades.seat, sidesOf: facades.sidesOf, compact, names: knownPlaces.places.map(({ name }) => name) });
  /** Whether cars cross the pavement within some metres of a place. */
  const entries = facades.doorsOf(map.buildings, map.roads);
  const passed = (x, z, metres = 0) => known.drives(x, z, metres) || halls.drives(x, z, metres) || entries.covers(x, z, metres);
  const railLevel = heightOfTracks(map.roads.flatMap((road) => (road.kind === "rail" && deckLevels(road, ground) ? [{ road, levels: deckLevels(road, ground) }] : [])), ground, unit);
  masts = planMasts();
  map.masts = masts;
  const onGreen = smallGreens(map, unit),
    idle = idleGround();
  // Above it nothing grows, and nobody drives the cattle there.
  const treeless = alpine ? createTreeLine({ heights, ground, vertical, unit }) : null;
  if (alpine) snowLine.value = heights.reduce((low, h) => Math.min(low, h), Infinity) + HIGH.snow * vertical;
  const stock = planStock(map.areas, map.roads, { unit, vertical, ground, angleOf: (rings) => fieldFrame(rings, map.tunnelYards).angle, wetOf: (rings) => wetPlots(rings, map.tunnelYards), free: (x, z, metres) => idle(x, z, metres) && !onGreen(x, z, metres) && !treeless?.(x, z),
    markets: map.buildings.filter((b) => b.known?.kind === "market" && b.front).map((b) => ({ sides: facades.sidesOf(b.p).sides, front: b.front.side })) }),
    stocked = stockCover(stock, unit);
  map.stock = [...stock]; // what the beds and courts below join
  const hedgerows = european ? planHedges(map.areas.filter(({ kind }) => kind === "farmland"), {
    unit, ground, compact, randomizer, own: ownGround(map.areas), angleOf: (rings) => fieldFrame(rings, map.tunnelYards).angle,
    free: (x, z, metres) => idle(x, z, metres) && !stocked(x, z, metres) && !models.cleared(x, z) && !modelled(x, z, metres),
  }) : { trees: [], shrubs: [] };
  /** The same, or where something of yard-stock.js or court-life.js stands. */
  const crossed = (x, z, metres = 0) => passed(x, z, metres) || stocked(x, z, metres) || Boolean(courtly?.(x, z, metres));
  map.drives = crossed;
  const vergeless = indexBoxes(map.areas.filter(({ kind }) => VERGELESS.has(kind)));
  map.verge = planVerge(map.tracks, {
    unit,
    free: (x, z, metres) => idle(x, z, metres, 0) && !crossed(x, z, metres) && !onGreen(x, z, metres) && !homePlots(map, unit).covers(x, z, metres / unit) &&
      !vergeless([x, x, z, z]).some(({ rings }) => inside(rings, [x, z])),
  });
  const lanes = indexBoxes(map.roads.map((road) => bounded({ road }, road.p))),
    fronts = indexBoxes(map.buildings);
  map.wallGreens = planWallGreens(terraces, raised, {
    ground, unit, vertical, compact,
    free(x, z, metres, house = metres) {
      const [far, r, h] = [16 / unit, metres / unit, house / unit];
      return fronts([x - h, x + h, z - h, z + h]).every(({ p }) => !inside([p], [x, z]) && distance([...p, p[0]], x, z) > h) &&
        lanes([x - far, x + far, z - far, z + far]).every(({ road }) => distance(road.p, x, z) * unit > road.w / 2 + pavementOf(road) + metres) &&
        !homePlots(map, unit).walled(x, z, r) && !modelled(x, z, metres) && !known.covers(x, z, metres) && !onGreen(x, z, metres) && !crossed(x, z, metres);
    },
  });
  const BUDGET = compact ? 260 : 900, // shrubs at the walls of one part of the town
    parts = new Map();
  for (const shrub of map.wallGreens.shrubs) {
    const part = Math.floor((shrub[0] - X0) / CW) + TX * Math.floor((shrub[2] - Z0) / CD);
    if (!parts.has(part)) parts.set(part, []);
    parts.get(part).push(shrub);
  }
  map.wallGreens.shrubs = [...parts.values()].flatMap((list) => thinned(list, BUDGET));
  const wallBeds = indexBoxes(map.wallGreens.rings.map((ring) => bounded({ ring }, ring, 0)), 0.1); // they are small and many
  onBed = (x, z, metres) => {
    const r = metres / unit;
    return wallBeds([x - r, x + r, z - r, z + r]).some(({ ring }) => inside([ring], [x, z]) || distance([...ring, ring[0]], x, z) < r);
  };
  const tiles = createCloseGrounds(compact, invalidate, TX * TZ);
  const box = [X0, Z0, W, D];
  const reliefShade = shadeRelief();
  const overview = canvasContext(Math.round((tiles.overviewHeight * W) / D), tiles.overviewHeight);
  paint(overview, map, box, false);
  reliefShade(overview, box);
  const kept = createKeptGround([
    ...worksOf(map).flatMap(({ parks, drives }) => [...parks.map(({ outline }) => outline), ...drives].map((ring) => [ring])),
    ...(plannedLots(map) ?? []).flatMap(({ pad }) => (pad ? [[pad.outline]] : [])),
    ...map.parks.flatMap(({ ground }) => ground.map((ring) => [ring])),
    ...map.fuel.map(({ apron }) => [cornersOf(apron)]),
    ...map.estates.map(({ ring }) => [ring]),
    ...plannedGardens(map).map(({ p }) => [p]),
  ]);
  // The ways across the lots of the larger houses, to their doors and their car parks.
  const onWays = createKeptGround((plannedLots(map) ?? []).flatMap(({ paving }) => (paving ? [...paving.fronts.map(({ p }) => p), ...paving.drives, ...paving.entries] : [])).map((ring) => [ring]));
  const [onGarden, onCrops] = [() => true, ({ kind }) => kind === "crops"].map((some) => createKeptGround(plannedGardens(map).filter(some).map(({ p }) => [p])));
  const streetIndex = indexOf(map, ground, occupied),
    ownDrives = drivewayCover([undefined, map.fuel.flatMap(({ gates }) => gates)].flatMap((list) => planRetailDriveways(map.roads, ground, list)));
  poles = planPoles(map, {
    index: streetIndex, sites: crossingsOf(streetIndex), ground, unit, vertical, bounds: data.bounds,
    plots: homePlots(map, unit), topOf: (b) => facades.seat(b).top,
    doors: [...known.doors, ...stationPlaces], solid: modelled,
    taken: (x, z, metres) =>
      modelled(x, z, metres) || Boolean(raised.at(x, z, metres)) || models.cleared(x, z) || known.covers(x, z, metres) || crossed(x, z, metres) || kept(x, z, metres / unit) || ownDrives(x, z, metres / unit) ||
      reserved(x, z) || map.gates.some(({ clear }) => inside([clear], [x, z])),
  });
  map.poles = poles;
  const koreanStreets = european || hongKong ? null : planStreets(map, streetIndex, { unit, crossings: streets.crossings });
  map.koreanStreets = koreanStreets;
  /** Whether the next house is some metres away. Asked first, as most gaps between houses are too narrow. */
  const roomy = (x, z, metres) => {
    const r = metres / unit;
    return fronts([x - r, x + r, z - r, z + r]).every(({ p }) => distance([...p, p[0]], x, z) > r);
  };
  const verges = indexBoxes(map.verge.rings.map((ring) => bounded({ p: [...ring, ring[0]] }, ring))),
    onVerge = (x, z, r = 0) => verges([x - r, x + r, z - r, z + r]).some(({ p }) => inside([p], [x, z]) || (r > 0 && distance(p, x, z) < r)),
    working = indexBoxes(map.areas.filter(({ kind }) => WORKING.has(kind)));
  /** Open ground of a block that is nobody's yard, where neighbours put things and plant a bed. */
  const footings = indexBoxes(map.footings);
  /** Whether the foot of a pylon or another high thing is within some units of a place. */
  const atFoot = (x, z, r) => footings([x - r, x + r, z - r, z + r]).some(({ box: b }) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r);
  const shared = (x, z, metres) => roomy(x, z, metres + 1.2) && !atFoot(x, z, metres / unit) && idle(x, z, metres) && !crossed(x, z, metres) && !onGreen(x, z, metres) && !kept(x, z, metres / unit) && !onWays(x, z, metres / unit) && !ownDrives(x, z, metres / unit) && !models.cleared(x, z) && !reserved(x, z) && !onVerge(x, z, metres / unit) &&
    !homePlots(map, unit).covers(x, z, metres / unit) && ![vergeless, working].some((index) => index([x, x, z, z]).some(({ rings }) => inside(rings, [x, z])));
  const { zoneAt } = blockGround(map, unit),
    // The yards of a European town are lawns, which need no beds to be green.
    courtBeds = european ? [] : planCourtBeds(map.areas.filter(({ kind }) => kind === "residential" || kind === "commercial").map(({ box }) => box), {
      unit, vertical, ground, houses: map.buildings.map(({ p }) => p), ways: map.roads.map((road) => ({ p: road.p, half: road.w / 2 })),
      // Not into the edge of a lawn, a park, a works or the open yard of a house either.
      free: (x, z, metres) => shared(x, z, metres) && Boolean(zoneAt(x, z)) && !poles.covers(x, z, metres) &&
        [vergeless, working].every((index) => index([x - metres / unit, x + metres / unit, z - metres / unit, z + metres / unit]).every(({ rings }) => rings.every((p) => distance([...p, p[0]], x, z) * unit > metres))) &&
        [0, 1, 2, 3, 4, 5, 6, 7].every((k) => !homePlots(map, unit).covers(x + (Math.cos((k * Math.PI) / 4) * metres) / unit, z + (Math.sin((k * Math.PI) / 4) * metres) / unit, 0)) &&
        x - X0 > (metres + 1) / unit && X1 - x > (metres + 1) / unit && z - Z0 > (metres + 1) / unit && Z1 - z > (metres + 1) / unit,
      along(x, z) {
        const r = 14 / unit,
          sides = fronts([x - r, x + r, z - r, z + r]).flatMap(({ p }) => p.map((a, i) => [a, p[(i + 1) % p.length]])),
          [a, b] = sides.reduce((best, o) => (distance(o, x, z) < distance(best, x, z) ? o : best), sides[0] ?? [[0, 0], [1, 0]]),
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      },
    });
  map.stock.push(...courtBeds);
  courtly = stockCover(courtBeds, unit);
  paintCourtBeds(overview, courtBeds, unit);
  const courts = planCourts(map.buildings.filter((b) => !b.known && b.type !== 3 && !b.stilts && !homePlots(map, unit).walledIn(b)).map((b) => ({ p: b.p, shop: Boolean(b.shop), sides: facades.sidesOf(b.p).sides })), {
    unit, vertical, ground,
    free: shared,
  });
  map.stock.push(...courts);
  courtly = stockCover([...courtBeds, ...courts], unit);
  const bedTrees = courtBeds.filter(({ tree: { at: [x, z], r } }) => !poles.wired(x, z, r * unit * 0.6)).map(({ x, z, level, tree: { at, r, pine } }) => ({ x, z, tree: [...at, r, noise(x, z), pine ? noise(z, x) + PINES : undefined, level] }));
  const laneWires = wireMaterial(darkness);
  const quarters = Array.from({ length: TX * TZ }, (_, i) => [X0 + (i % TX) * CW, Z0 + Math.floor(i / TX) * CD]).map(([x, z]) => ({ x, z, roads: map.roads.filter((road) => intersects(road.box, x, z)) }));
  const lanterns = european ? lampsOf(map, quarters, ground, compact, occupied) : null;
  group.userData.lanterns = lanterns;
  const lights = paintLights(map, [...poleLamps(poles, unit), ...pocketLamps(map, unit, noise), ...siteLamps(regionalSites, unit), ...known.lamps, ...(tram?.lamps ?? []), ...(european ? quayLamps([...map.quays, ...map.moles], unit) : [])], lanterns);
  const plan = texture(overview.canvas);
  protectOverview(plan, overview.canvas, compact);
  plan.anisotropy = tiles.anisotropy;
  layLamps({ map: lights, on: darkness, box, heights: european ? quayHeights(heights, [...map.quays, ...map.moles], { cols, spacing, x0: X0, z0: Z0 }, { ground, unit, vertical }) : heights, cols, rows, spacing, vertical });
  const cover = plantingMask(map, models.clearings, { context: canvasContext, unit, bounds: [X0, X1, Z0, Z1] });
  const mirror = hasWater(map) && createMirror({
    box, overview: overview.canvas, heights, cols, rows, spacing, vertical, unit, compact,
    context: canvasContext,
    things: [
      ...map.shading.map(({ p, h = 6, style, type, tones, box: b }) => ({
        p, top: ground((b[0] + b[1]) / 2, (b[2] + b[3]) / 2) + h * vertical,
        tone: `#${(tones?.wall ?? (style === undefined ? undefined : farTones({ p, h, style, type }).wall) ?? new T.Color("#cfc8ba")).getHexString()}`,
      })),
      ...map.tall.map(({ x, z, wide, high, red }) => {
        const r = wide / 2 / unit;
        return { p: [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], top: ground(x, z) + high * vertical, tone: red ? "#c4503d" : "#dfe2dc" };
      }),
    ],
    woods: map.areas.filter(({ kind }) => kind === "wood").map(({ rings }) => rings),
    trees: map.planted, cover,
    water: { areas: map.areas.filter(({ kind }) => kind === "water").map(({ rings }) => rings), streams: map.streams },
  });
  layIce(map.areas, unit, data.bounds);
  const surface = terrainMaterial(plan, lights, mirror, compact);
  dressLand(surface, compact);
  const foliage = foliageMaterial();
  const canopy = treeModel(),
    tree = urbanTree(),
    smallTree = urbanTree(undefined, true);
  const person = personShape(compact),
    finePerson = compact ? null : finePersonShape(),
    clothes = peopleMaterial(darkness),
    // Widths of a view with people in it, and with the finer ones.
    [seen, seenFine] = [PEOPLE_SEEN, PEOPLE_FINE].map((o) => o[compact ? "compact" : "desktop"]);
  const [car, smallCar] = [carShape(false), carShape(true)],
    carPaint = carMaterial(),
    lettering = signMaterial(darkness, compact, [...knownPlaces.places.map(({ name }) => name), ...new Set(data.stations.map(stationWord).filter(Boolean)), SITE_WORD, PARK_WORD, EMERGENCY, ...BAY_NUMBERS, ...(european || hongKong ? [] : streetWords)]),
    decksSeen = compact ? 12 : 20, // width of a view that shows what is below a bridge
    decksKept = compact ? 8 : 24, // cells of them in memory, see deck-details.js
    [carsSeen, carDetail] = [CARS_SEEN, CAR_DETAIL].map((o) => o[compact ? "compact" : "desktop"]);
  const [bush, smallBush] = [false, true].map((small) => makeBush({ compact, small })),
    sprays = miniTreeMaterial();
  sprays.userData.foliage = sprays.userData.leaves = true; // the climate leaves its colors alone
  dressMapGroves(foliage, [tree, smallTree], canopy, compact);
  // Finer models for the trees that look largest.
  const minis = createMiniGroves({ make: makeMapTree, compact });
  group.add(minis.group);
  group.add(models.group);
  // What the models plant and who is there joins what each chunk has of its own.
  const lives = new Map();
  for (const key in models.life)
    for (const o of models.life[key]) {
      const [x, z] = key === "trees" ? o : key === "shrubs" ? [o[0], o[2]] : [o.x, o.z],
        at = `${X0 + Math.floor((x - X0) / CW) * CW} ${Z0 + Math.floor((z - Z0) / CD) * CD}`;
      if (!lives.has(at)) lives.set(at, together([]));
      lives.get(at)[key].push(o);
    }
  const tradeAt = createTrades(map, unit);
  const nobody = together([]),
    livesIn = ({ x, z }) => lives.get(`${x} ${z}`) ?? nobody;
  const areasNear = indexBoxes(map.areas),
    onHole = (x, z) => map.golf.list.some(({ p }) => inside([p], [x, z])),
    GREEN = new Set(["park", "grass"]),
    SOFT = new Set(["park", "grass", "wood", "cemetery", "golf", "farmland", "sand"]), // trees grow out of it
    EDGE = (SEATING + 0.3) / unit,
    SHADY = 4, // metres of the crown of a tree that gets a seat around it
    RURAL = new Set(["golf", "farmland", "military", "sand"]); // without cherries along its streams
  const yards = indexBoxes(map.areas.filter(({ kind }) => kind === "school")),
    onSchool = (x, z) => yards([x, x, z, z]).some(({ rings }) => inside(rings, [x, z]));
  const greens = createGreens({ treeless, map, cover, ground, unit, size: [CW, CD], compact, kept, meadows: european, schools: european || hongKong ? null : onSchool });
  const yardCover = createYardCover({
    context: canvasContext,
    lots(ctx, rect) {
      paintBlocks(ctx, map, rect);
      paintWorks(ctx, worksOf(map), { rect, unit, bare: BARE });
      paintYards(ctx, map, rect, true, false);
      paintAisleParks(ctx, map.parks, { rect, unit, detailed: false, bare: BARE });
      paintStations(ctx, map.fuel, rect, { unit, bare: BARE });
    },
    cut(ctx, rect) {
      cutYards(ctx, map, rect, models.clearings, [...known.courts, ...courtBeds.map((bed) => outlineOf(bed, unit, 12))]);
      paintHomePlots(ctx, homePlots(map, unit), rect, { unit, bare: BARE });
      paintParcels(ctx, plannedParcels(map), rect, { unit, bare: { tone: BARE, wide: 1.2 } }); // no bed lies on two of them
      paintEstates(ctx, map.estates, { rect, unit, bare: BARE });
    },
    density: YARD_DENSITY,
  });
  // The yards of a chunk reach a little further, so that beds go on across its border.
  const YARD = 0.14;
  let lastYard = null;
  /** What the yards of a chunk hold, with its beds in `chunk.beds`. */
  function yardOf(chunk) {
    if (lastYard?.chunk === chunk) return lastYard.yard;
    const yard = yardCover([chunk.x - YARD, chunk.z - YARD, CW + 2 * YARD, CD + 2 * YARD]);
    const [a, b, c, d] = rect4(chunk, YARD);
    chunk.beds = [
      ...planBeds(yard, homePlots(map, unit).quarter), // which marks them in the yard, too
      ...plannedGardens(map).filter(({ kind, box: o }) => kind === "flowers" && o[0] < b && o[1] > a && o[2] < d && o[3] > c).map(bedOf),
    ];
    lastYard = { chunk, yard };
    return yard;
  }
  const terrainMaterials = new Set([surface]);
  const dummy = new T.Object3D();
  let season = "summer";

  const light = hillLight(ground, { unit, vertical });
  function grove(list, model) {
    if (!list.length) return null;
    const mesh = new T.InstancedMesh(model, foliage, list.length),
      near = model === tree;
    list.forEach(([x, z, r, tint, stand, y = ground(x, z), slim = 1], i) => {
      const look = treeLook(tint, stand);
      dummy.position.set(x, y - r * 0.1, z);
      dummy.rotation.set(0, tint * 40, 0);
      dummy.scale.set(r, r * look.height * slim, near ? r * look.depth : r);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    plantGrove(mesh, list, near, light);
    paintGrove(mesh, season);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    return mesh;
  }
  /** Trees all over a chunk. Those of the woods stand `sunk` radii deep in the bushes. */
  function scatter(x, z, seed, density, wood, park, sunk = 0) {
    const rand = randomizer(seed),
      list = [];
    for (let i = 0; i < CW * CD * density; i++) {
      const u = x + rand() * CW,
        v = z + rand() * CD;
      const [w, g] = cover(u, v),
        chance = rand(),
        size = rand(),
        tint = rand();
      if (treeless?.(u, v)) continue;
      if (w > 0.6) {
        const r = wood[0] + size * wood[1];
        list.push(sunk ? [u, v, r, tint, undefined, ground(u, v) - r * sunk] : [u, v, r, tint]);
      }
      else if (w < 0.1 && chance < g * 0.42)
        list.push([u, v, park[0] + size * park[1], tint]);
    }
    return list;
  }
  const toWall = wallDistance(standing, unit);
  const rect4 = ({ x, z }, more) => [x - more, x + CW + more, z - more, z + CD + more];
  // A road's box is [x0, x1, z0, z1] with a 0.2 unit margin, wider than any clearance.
  function close({ p, box }, x, z, distance) {
    if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) return false;
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1][0],
        b = p[i - 1][1],
        dx = p[i][0] - a,
        dz = p[i][1] - b;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
      if ((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 < distance * distance) return true;
    }
    return false;
  }

  // The greens beside a railway. A tree stands on them, or clear of them with its bed.
  const vergeEdge = (x, z) => onVerge(x, z, EDGE) && !onVerge(x, z);

  const openings = cuttings(map.underpasses);
  function terrainChunk(x, z) {
    // Roads go below the land in cuttings, see underpasses.js.
    const { position, normal, uv, index } = terrainPiece({ heights, cols, spacing, ground, bounds: data.bounds }, [x, z, CW, CD], openings);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const mesh = new T.Mesh(g, surface);
    mesh.receiveShadow = true;
    return mesh;
  }

  // Skyline buildings are always present. The details of small houses, individual trees and a sharp
  // street texture arrive with the close-up. Where not all chunks have one, plain houses stand in.
  const estates = new Set(hongKong ? standing.filter(b => b.estate) : []);
  const major = (b) => estates.has(b) || b.h >= 18 || (b.box[1] - b.box[0] - 0.4) * (b.box[3] - b.box[2] - 0.4) > 0.075;
  const chunks = [];
  for (let j = 0; j < TZ; j++)
    for (let i = 0; i < TX; i++) {
      const x = X0 + i * CW,
        z = Z0 + j * CD;
      const chunk = {
        x,
        z,
        seed: 1000 + j * 97 + i * 13,
        roads: map.roads.filter((r) => intersects(r.box, x, z)),
        minor: [],
        major: [],
        tunnels: [], // greenhouses
        tall: [],
        pylons: [],
        planted: [], // the trees that are mapped, see outdoors.js
        batch: new Prisms(),
        used: 0,
        bounds: new T.Box3(
          new T.Vector3(x, -0.2, z),
          new T.Vector3(x + CW, 5, z + CD),
        ),
      };
      chunk.terrain = terrainChunk(x, z);
      group.add(chunk.terrain);
      chunks.push(chunk);
    }
  const film = { ground, unit, metre: vertical, tone: (hex) => new T.Color(hex) },
    numbers = numberBlocks(standing, unit),
    numeral = new T.Color("#f4f1e8");
  for (const b of standing) {
    const i = Math.floor(((b.box[0] + b.box[1]) / 2 - X0) / CW),
      j = Math.floor(((b.box[2] + b.box[3]) / 2 - Z0) / CD);
    const chunk = chunks[Math.min(TZ - 1, j) * TX + Math.min(TX - 1, i)];
    if (b.vessel) addTall(chunk.batch, b.vessel, { ground, unit, vertical });
    else if (b.tunnel) {
      addGreenhouse(chunk.batch, b, film);
      chunk.tunnels.push(b);
    } else if ((major(b) && b.known?.kind !== "hanok") || known.seen(b)) {
      if (!b.known || !known.shape(chunk.batch, b)) addBuilding(chunk.batch, b);
      if (estates.has(b)) addEstate(chunk.batch, b, facades.seat(b).top, unit, vertical);
      if (numbers.has(b))
        addNumber(chunk.batch, b, numbers.get(b), { sides: facades.sidesOf(b.p).sides, ...facades.seat(b), look: (b.style >> 3) & 3, color: numeral }, { unit, vertical });
      chunk.major.push(b);
    } else chunk.minor.push(b);
  }
  const chunkAt = (x, z) => {
    const [i, j] = [Math.floor((x - X0) / CW), Math.floor((z - Z0) / CD)];
    return i < 0 || j < 0 || i >= TX || j >= TZ ? null : chunks[j * TX + i];
  };
  for (const range of map.ranges) {
    const chunk = chunkAt(...range.c);
    if (chunk) addRange(chunk.batch, range, { ground, unit, vertical });
  }
  for (const o of map.planted) chunkAt(o[0], o[1])?.planted.push(o);
  for (const o of map.tall) chunkAt(o.x, o.z)?.tall.push(o);
  for (const o of map.wires.pylons) {
    const chunk = chunkAt(o.x, o.z);
    // Within the walls of a substation the wires go into the building.
    if (chunk && !(o.portal && [...chunk.major, ...chunk.minor].some((b) => inside([b.p], [o.x, o.z])))) chunk.pylons.push(o);
  }
  for (const chunk of chunks) {
    addPiers(chunk.batch, map.piers.filter(({ box: b }) => intersects(b, chunk.x, chunk.z)), { ground, unit, vertical }, (x, z) => chunkAt(x, z) === chunk);
    addQuays(chunk.batch, [...map.quays, ...map.moles], { ground, unit, vertical }, (x, z) => chunkAt(x, z) === chunk);
  }
  const berthed = moor(map.quays, map.piers, map.wet, unit);
  for (const { x, z, way, long } of [...berthed, ...moorAtPiers(map.piers, berthed, map.wet, unit)]) {
    if ([-0.5, 0, 0.5].some((k) => models.cleared(x + (way[0] * long * k) / unit, z + (way[1] * long * k) / unit))) continue; // something else lies there
    const chunk = chunkAt(x, z);
    if (chunk) addFishingBoat(chunk.batch, x, ground(x, z), z, way, long, { unit, vertical });
  }
  for (const stand of map.ropes.flatMap(({ stands }) => stands)) {
    const chunk = chunkAt(stand.x, stand.z);
    if (chunk) addStand(chunk.batch, stand, { ground, unit, vertical });
  }
  for (const { batch, tall, pylons } of chunks) {
    for (const o of tall) addTall(batch, o, { ground, unit, vertical });
    for (const o of pylons) addPylon(batch, o, { ground, unit, vertical });
  }
  const wires = wireLines(map.wires.spans, { ground, unit, vertical, bounds: data.bounds });
  if (wires) group.add(wires);
  const cableCars = map.ropes.length ? createCableCars(map.ropes, { unit, vertical, newBatch: () => new Prisms(), material: masonry }) : null;
  if (cableCars) group.add(cableCars.group, cableCars.cables);
  const trains = createTrains(map.tracks, data.stations, {
    unit, vertical, bounds: data.bounds, darkness, newBatch: () => new Prisms(), material: masonry,
    level: railLevel,
  });
  group.add(trains.group);
  /** The masts of the railway: on its bridges, or where neither a house, a street, water nor a model is. */
  function planMasts() {
    const walls = indexBoxes(map.buildings),
      streets = map.roads.filter(({ kind }) => kind !== "rail"),
      above = streets.filter((road) => deckLevels(road, ground)),
      carried = map.roads.filter((road) => road.kind === "rail" && deckLevels(road, ground));
    return planCatenary(map.tracks, {
      unit, level: railLevel,
      roofed: (x, z) => above.some(({ p, w }) => distance(p, x, z) * unit < w / 2 + 1.5) || walls([x, x, z, z]).some(({ p }) => inside([p], [x, z])),
      free(x, z, metres) {
        const r = metres / unit;
        if (x < X0 + r || x > X1 - r || z < Z0 + r || z > Z1 - r) return false;
        // On a bridge it stands at the parapet, and nowhere beside that: there is nothing below.
        for (const { p, w } of carried) {
          const off = distance(p, x, z) * unit - w / 2;
          if (off < 0.25 - metres) return true;
          if (off < 2) return false;
        }
        return !modelled(x, z, metres) && !passed(x, z, metres) && !known.covers(x, z, metres) && !raised.at(x, z, metres) && !map.wet(x, z) &&
          map.streams.every(({ p, w = 6 }) => distance(p, x, z) * unit > w / 2 + 1) &&
          walls([x - r, x + r, z - r, z + r]).every(({ p }) => !inside([p], [x, z]) && distance([...p, p[0]], x, z) > r) &&
          streets.every(({ p, w, kind }) => distance(p, x, z) * unit > w / 2 + (kind === "path" ? 0.3 : 0.6) + metres);
      },
    });
  }
  let railFence = null; // planned with the first close-up, when all else has its place
  /** Whether nothing at all lies within some metres of a place on open ground, before the yards are stocked. */
  function idleGround() {
    const walls = indexBoxes(map.buildings),
      // Piece by piece, as a long street winds past many places.
      ways = indexBoxes(map.roads.flatMap((road) => road.p.slice(1).map((b, i) => [road.p[i], b]).map((line) => bounded({ road, line }, line, 0.05)))),
      parks = indexBoxes(map.parks.flatMap(({ ground: list = [] }) => list.map((ring) => bounded({ ring }, ring)))),
      brooks = indexBoxes(map.streams.map((o) => bounded({ o }, o.p, (o.w ?? 6) / unit))),
      // Far from its buildings a yard is grass, where nobody stacks goods, and so it is beside the sea.
      // Behind a quay the concrete goes on to the wall.
      onQuay = (q) => map.quays.some(({ box: b, apron }) => apron && q[0] > b[0] && q[0] < b[1] && q[1] > b[2] && q[1] < b[3] && inside([apron], q)),
      byWater = (x, z) => Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).some((a) => {
        const on = (metres) => [x + (Math.cos(a) * metres) / unit, z + (Math.sin(a) * metres) / unit];
        return map.wet(...on(GREEN_SHORE)) && ![0.2, 0.4, 0.6, 0.8, 1].some((k) => onQuay(on(k * GREEN_SHORE)));
      }),
      yards = indexBoxes(worksOf(map).filter(({ kind }) => kind === "industrial")),
      stalls = worksOf(map).flatMap(({ parks, drives }) => [...parks.map(({ outline }) => outline), ...drives]).map((ring) => bounded({ ring }, ring)),
      // The herds and vines of a European field are large, and would take in what stands there.
      stands = european ? standsThere(map, unit) : () => false,
      WAY = 16 / unit; // more than half of the widest street with its pavement
    return (x, z, metres, bed = 4.5) => { // metres that a railway takes beside it
      const r = metres / unit,
        near = (index, far) => index([x - far, x + far, z - far, z + far]);
      return x > X0 + r && x < X1 - r && z > Z0 + r && z < Z1 - r &&
        !stands(x, z, metres) && !occupied(x, z, metres) && !passed(x, z, metres + 2) && !known.covers(x, z, metres) && !map.wet(x, z) &&
        // A chimney, a silo or a water tower.
        map.tall.every((o) => Math.hypot(o.x - x, o.z - z) * unit > o.wide / 2 + metres + 1) &&
        !inRange(map.ranges, x, z, r + 2 / unit, unit) &&
        near(walls, r + 3 / unit).every(({ p }) => !inside([p], [x, z]) && distance([...p, p[0]], x, z) * unit > metres + 1.2) &&
        near(ways, WAY).every(({ road, line }) => distance(line, x, z) * unit > road.w / 2 + (road.kind === "rail" ? bed : pavementOf(road) + 1) + metres) &&
        near(parks, r).every(({ ring }) => !inside([ring], [x, z])) &&
        !near(yards, r).some((site) => onWorksGrass(site, x, z) || (inside(site.rings, [x, z]) && byWater(x, z))) &&
        !stalls.some(({ ring, box: b }) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r && (inside([ring], [x, z]) || distance([...ring, ring[0]], x, z) < r)) &&
        near(brooks, 12 / unit).every(({ o }) => distance(o.p, x, z) * unit > (o.w ?? 6) / 2 + 3 + metres) &&
        ![...map.quays, ...map.breakwaters].some(({ box: b, apron, ring }) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && inside([apron ?? ring], [x, z]));
    };
  }
  function fenceOf() {
    if (railFence) return railFence;
    const lines = map.roads.filter(({ kind, p }) => p.length > 1 && kind !== "rail"),
      carried = map.roads.filter((road) => road.kind === "rail" && (road.bridge || deckLevels(road, ground))),
      far = 40 / unit,
      walls = indexBoxes(map.buildings),
      streets = indexBoxes(lines.map((road) => bounded({ road, half: road.w / 2 }, road.p)));
    const around = (index, x, z, r) => index([x - r, x + r, z - r, z + r]);
    return (railFence = planRailFence(map.tracks, {
      unit,
      town: (x, z) => [...around(streets, x, z, far).map(({ road, half }) => ({ p: road.p, half })), ...around(walls, x, z, far).map(({ p }) => ({ p: [...p, p[0]] }))],
      free: (x, z, metres) =>
        !occupied(x, z, metres) && !crossed(x, z, metres) && !map.wet(x, z) && x > X0 && x < X1 && z > Z0 && z < Z1 &&
        around(streets, x, z, 12 / unit).every(({ road, half }) => distance(road.p, x, z) * unit > half + 1) &&
        around(walls, x, z, metres / unit).every(({ p }) => !inside([p], [x, z]) && distance([...p, p[0]], x, z) * unit > metres) &&
        carried.every(({ p }) => distance(p, x, z) * unit > 9),
    }));
  }
  const hung = [wires, cableCars?.cables].filter(Boolean);
  const paved = [...map.breakwaters, ...map.quays.map(({ apron, box }) => ({ ring: apron, box }))];
  const TOP = { near: 2.65, far: 1.4 }; // height of a tree in radii of its crown, see mini-tree.js and region-grove.js
  /** Whether something at a place, `top` high, would reach into a driving range, a quay, the foot of a pylon or the way of a cabin. */
  const fenced = (x, z, r, top = 0, onQuays = false) =>
    inRange(map.ranges, x, z, r, unit) || refuels(x, z, r) || !onQuays && paved.some(({ ring, box: b }) =>
      x > b[0] && x < b[1] && z > b[2] && z < b[3] && inside([ring], [x, z])) || footings([x - r, x + r, z - r, z + r]).some(({ box: b, below }) =>
      x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r && !(ground(x, z) + top < below));
  const nets = rangeNets(map.ranges, { ground, vertical });
  if (nets) group.add(nets);
  for (const chunk of chunks) {
    const skyline = chunk.batch.mesh(masonry);
    delete chunk.batch;
    if (skyline) group.add(skyline);
    // Plain houses, from afar and until the close-up is there: without them the first picture is bare ground.
    const plain = new Prisms();
    for (const b of chunk.minor) addBuilding(plain, { ...b, tones: farTones(b) });
    chunk.homes = plain.mesh(masonry);
    if (chunk.homes) {
      chunk.homes.name = "homes";
      group.add(chunk.homes);
    }
    const blocked = (x, z, r) =>
      models.shaded(x, z, r) || meetsDeck(x, z, r) || greens.barren(x, z, r) || fenced(x, z, r, r * TOP.far) || known.inYard(x, z, 1);
    const hedged = hedgerows.trees.filter(([x, z, r]) => chunkAt(x, z) === chunk && !blocked(x, z, r) && !poles.wired(x, z, 1));
    const crowns = scatter(chunk.x, chunk.z, chunk.seed, 40, [0.08, 0.06], [0.05, 0.045]).filter(
      ([x, z, r]) => !blocked(x, z, r),
    );
    crowns.push(...hedged, ...bedTrees.filter(({ x, z }) => chunkAt(x, z) === chunk).map(({ tree }) => tree));
    chunk.canopy = grove(
      [...crowns, ...greens.trees(chunk, crowns, blocked, true), ...livesIn(chunk).trees],
      canopy,
    );
    if (chunk.canopy) group.add(chunk.canopy);
  }
  // The environment finds this hook while traversing the scene. Close-ups out of view
  // are repainted too, as they may return; later ones start in the current season.
  group.userData.setSeason = (next) => {
    if (next === season) return;
    season = next;
    minis.setSeason(season);
    settled = false; // its models come with the next update
    for (const { canopy, near } of chunks)
      for (const mesh of [canopy, ...(near?.children ?? [])])
        if (mesh?.userData.grove) paintGrove(mesh, season);
  };

  function addBridges() {
    const LOFTY = 0.16; // units above the ground from which on a deck has nothing of its shading
    const deck = new Prisms();
    const stone = { sides: new T.Color("#d9d7ca"), capping: new T.Color("#e6e4d8"), paving: new T.Color(pavementTone), kerbs: new T.Color("#cfc8b8") },
      wood = { sides: TIMBER.wall, capping: TIMBER.cap, paving: TIMBER.deck, kerbs: TIMBER.beam },
      crossing = new Set(waterBridges(map, ground).map((o) => o.road)),
      road = new T.Color("#7a8685"),
      trackTones = Object.fromEntries(Object.entries(deckTones).map(([k, hex]) => [k, new T.Color(hex)])),
      // Decks go on in the tone of the road that they join.
      tones = Object.fromEntries(Object.entries(asphalt).map(([k, hex]) => [k, new T.Color(hex)]));
    /** The line of a deck, which laps over the road where it comes down to it: no hairline is left between them. */
    const lapped = (p, levels) => p.map((q, i) => {
      if ((i && i < p.length - 1) || levels[i] - ground(...q) > 0.004) return q;
      const inner = p[i ? i - 1 : 1],
        k = 0.12 / unit / Math.hypot(q[0] - inner[0], q[1] - inner[1]);
      return [q[0] + (q[0] - inner[0]) * k, q[1] + (q[1] - inner[1]) * k];
    });
    const decks = [...decksOf(map, ground)].map(([road, levels]) => ({ road, levels, across: deckNormals(road) })),
      parapets = planParapets(decks, map.roads, ground),
      lamps = deckLamps(decks.map(({ road }) => road));
    for (const [n, { road: item, levels, across }] of decks.entries()) {
      const { w, kind, solid, free, rims } = item,
        ofWood = crossing.has(item) && wooden(item),
        { sides, capping, paving, kerbs } = ofWood ? wood : stone;
      const half = (w / 2 + PARAPET + (item.walks ?? 0)) / unit,
        beam = ofWood ? 0.006 : solid ? EDGE_BEAM : 0.035; // from the deck to the foot of the parapet
      const spine = item.warp ? lapped(item.p, levels) : item.p,
        rail = deckEdges(spine === item.p ? item : { ...item, p: spine }, levels, across, half),
        wide = rail.map(([ax, az, bx, bz]) => Math.hypot(ax - bx, az - bz)),
        // How thick both barriers are, as a share of the way across.
        thick = rail.map((_, i) => [0, 1].map((k) => sideOf(item, i, k)[1] / unit / wide[i]));
      const quad = (v, n, c, code = -1, metres = []) => {
        const k = v.map((q, i) => deck.push(...q, ...n, c[i] ?? c, metres[i] ?? 0, 0, code))[0];
        deck.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
      };
      // Where it comes down to the road, it takes on the light and shade of the land as well.
      const surface = ofWood ? TIMBER.deck : kind === "rail" ? trackTones.bed : tones[kind] ?? road,
        tops = rail.map(([ax, az, bx, bz, yr, yl]) =>
          [[ax, az, yr], [bx, bz, yl]].map(([x, z, y]) => reliefShade.on(surface, x, z, 1 - (y - ground(x, z)) / LOFTY)));
      for (let i = 1; i < rail.length; i++) {
        const [ax, az, bx, bz, yr, yl] = rail[i - 1],
          [cx, cz, dx, dz, hr, hl] = rail[i];
        const [near, far] = lamps[n][i - 1];
        const [low, high] = [i - 1, i].map((k) => RIM * (rims?.[k] ?? 1)); // of the parapets
        // Where it follows the ground at its end it is cut lengthways.
        const cuts = item.warp && (i === 1 || i === rail.length - 1) ? 12 : 1,
          lay = (p, q, t) => {
            const [x, y, z] = p.map((n, k) => n + (q[k] - n) * t);
            return [x, y + (cuts > 1 ? item.warp(x, z) : 0), z];
          };
        for (let k = 0; k < cuts; k++) {
          const [s, t] = [k / cuts, (k + 1) / cuts],
            [here, there] = [[[ax, yr, az], [bx, yl, bz]], [[cx, hr, cz], [dx, hl, dz]]],
            tint = (j, n) => tops[j][0].clone().lerp(tops[j][1], n);
          quad(
            [lay(...here, s), lay(...there, s), lay(...there, t), lay(...here, t)],
            [0, 1, 0],
            [tint(i - 1, s), tint(i, s), tint(i, t), tint(i - 1, t)],
            kind === "rail" ? -1 : -2, // -2 is street-lit after dark
            [near, far, far, near],
          );
        }
        // Beside an abutment the walls go on into the ground, elsewhere the edge is slim.
        const foot = (x, z, top) =>
          solid?.[i - 1] ? Math.min(top - beam, ground(x, z) - 0.012) : top - beam;
        const nx = (ax - bx) / wide[i - 1],
          nz = (az - bz) / wide[i - 1];
        // The faces of the deck, which go on in those of the barriers.
        for (const [k, s] of [1, -1].entries()) {
          const mix = (a, b, t) => a + (b - a) * t,
            [px, pz, qx, qz] = k ? [bx, bz, dx, dz] : [ax, az, cx, cz],
            [mx, mz, ox, oz] = k ? [ax, az, cx, cz] : [bx, bz, dx, dz], // the other edge
            [y, h, yo, ho] = k ? [yl, hl, yr, hr] : [yr, hr, yl, hl];
          const stand = parapets[n][i - 1][k],
            whole = stand.length === 1 && stand[0][0] === 0 && stand[0][1] === 1;
          const turned = (v, way) => (s * way < 0 ? v : [...v].reverse()),
            [t0, t1] = [thick[i - 1][k], thick[i][k]];
          quad(turned([
            [px, foot(px, pz, y), pz],
            [px, y + (whole ? low : 0), pz],
            [qx, h + (whole ? high : 0), qz],
            [qx, foot(qx, qz, h), qz],
          ], 1), [nx * s, 0, nz * s], sides);
          for (const [from, to] of stand) {
            /** Along the edge, `into` the deck by the thickness, on it or on the parapet. */
            const at = (t, into, up) => {
              const share = into * mix(t0, t1, t);
              return [
                mix(mix(px, qx, t), mix(mx, ox, t), share),
                mix(mix(y, h, t), mix(yo, ho, t), share) + up * mix(low, high, t),
                mix(mix(pz, qz, t), mix(mz, oz, t), share),
              ];
            };
            if (!whole)
              quad(turned([at(from, 0, 0), at(from, 0, 1), at(to, 0, 1), at(to, 0, 0)], 1), [nx * s, 0, nz * s], sides);
            quad(turned([at(from, 1, 0), at(from, 1, 1), at(to, 1, 1), at(to, 1, 0)], -1), [-nx * s, 0, -nz * s], sides);
            quad(turned([at(from, 0, 1), at(from, 1, 1), at(to, 1, 1), at(to, 0, 1)], 1), [0, 1, 0], capping);
            // Both ends, where a carriageway joins.
            for (const [t, way] of [[from, -1], [to, 1]])
              if (t > 0 && t < 1)
                quad(turned([at(t, 0, 0), at(t, 1, 0), at(t, 1, 1), at(t, 0, 1)], -way), [nz * way, 0, -nx * way], sides);
          }
        }
        // The front of an abutment, where the open spans begin: ahead or behind.
        for (const [way, next, u, v, s, t, top, other] of [
          [1, i, cx, cz, dx, dz, hr, hl],
          [-1, i - 2, ax, az, bx, bz, yr, yl],
        ]) {
          if (!solid?.[i - 1] || solid[next] !== false) continue;
          const front = [
            [u, foot(u, v, top), v],
            [u, top, v],
            [s, other, t],
            [s, foot(s, t, other), t],
          ];
          quad(way < 0 ? front : front.reverse(), [nz * way, 0, -nx * way], sides);
        }
      }
      // The pavements of the street go on beside the lanes, up to the parapets.
      if (item.walks)
        for (let i = 1; i < rail.length; i++)
          for (const s of [1, -1]) {
            const [p, q] = [i - 1, i].map((k) => {
                const [x, z] = spine[k],
                  [nx, nz] = across[k],
                  [ax, az, bx, bz, yr, yl] = rail[k],
                  lean = (yr - yl) / wide[k];
                return (metres, up) => {
                  const t = (s * metres) / unit,
                    middle = Math.hypot(bx - x, bz - z);
                  const [u, v] = [x + nx * t, z + nz * t];
                  return [u, yl + lean * (middle + t) + up * vertical + (item.warp?.(u, v) ?? 0), v];
                };
              }),
              turned = (v) => (s > 0 ? v : v.toReversed()),
              [nx, nz] = across[i],
              strip = (from, to, y0, y1, n, tone) => quad(turned([p(from, y0), p(to, y1), q(to, y1), q(from, y0)]), n, tone);
            strip(w / 2, w / 2, -0.02, RISE, [-nx * s, 0, -nz * s], kerbs);
            strip(w / 2, w / 2 + 0.18, RISE, RISE, [0, 1, 0], kerbs);
            strip(w / 2 + 0.18, w / 2 + pavementOf(item), RISE, RISE, [0, 1, 0], paving);
          }
      if (item.tracks)
        for (const { points, tone } of trackStrips(item, levels)) quad(points, [0, 1, 0], trackTones[tone]);
      // Both parapets are closed where a flyover comes down to the road, unless they rise there.
      for (const last of [false, true]) {
        if (!free?.[Number(last)] || rims?.at(-Number(last)) < 0.01) continue;
        const [ax, az, bx, bz, yr, yl] = last ? rail.at(-1) : rail[0],
          l = wide.at(-Number(last)),
          [right, left] = thick.at(-Number(last)),
          way = last ? 1 : -1;
        for (const [from, to] of [[0, right], [1 - left, 1]]) {
          const at = (t, up) => [ax + (bx - ax) * t, yr + (yl - yr) * t + up, az + (bz - az) * t],
            face = [at(from, 0), at(from, RIM), at(to, RIM), at(to, 0)];
          quad(last ? face.reverse() : face, [((az - bz) / l) * way, 0, ((bx - ax) / l) * way], sides);
        }
      }
    }
    const { posts } = addUnderpasses(deck, map, ground, compact, {
      toneAt: (kind, x, z) => reliefShade.on(tones[kind] ?? road, x, z, 1),
    });
    const mesh = deck.mesh(masonry);
    if (mesh) {
      mesh.name = "decks";
      mesh.userData.posts = posts; // for walks, like those of the close-ups
      group.add(mesh);
    }
  }
  addBridges();
  const deckDetails = createDeckDetails(map, ground, compact);
  for (const cell of deckDetails.cells) {
    const [x0, x1, y0, y1, z0, z1] = cell.bounds;
    cell.bounds = new T.Box3(new T.Vector3(x0, y0, z0), new T.Vector3(x1, y1, z1));
  }
  const piers = new T.Group();
  piers.name = "piers";
  group.add(piers);
  let deckWork = null; // the cell that is being drawn, if that takes more than one update
  /**
   * Piers and girders below the bridges in view. Returns whether they changed, and calls
   * `wait` when a cell needs another update.
   */
  function showDecks(camera, spend, wait) {
    let changed = false;
    const inView = (cell) => span(camera, cell) < decksSeen && frustum.intersectsBox(cell.bounds);
    if (deckWork && !inView(deckWork.cell)) deckWork = null;
    // One that was begun is finished first.
    for (const cell of new Set([...(deckWork ? [deckWork.cell] : []), ...deckDetails.cells])) {
      const seen = inView(cell);
      if (seen) cell.used = tick;
      if (seen && !cell.mesh && !cell.empty) {
        if (!spend()) continue;
        if (!deckWork) {
          const batch = new Prisms();
          deckWork = { cell, batch, steps: deckDetails.steps(batch, cell) };
        }
        if (!inTime(deckWork.steps).done) {
          wait();
          continue;
        }
        cell.mesh = deckWork.batch.mesh(masonry);
        deckWork = null;
        cell.empty = !cell.mesh;
        if (cell.empty) continue;
        piers.add(cell.mesh);
        changed = true;
      } else if (cell.mesh && cell.mesh.visible !== seen) {
        cell.mesh.visible = seen;
        changed = true;
      }
    }
    // Those that were not seen for longest are drawn anew when a view comes back to them.
    const idle = deckDetails.cells.filter((c) => c.mesh && c.used !== tick).sort((a, b) => a.used - b.used);
    for (const cell of idle.slice(0, Math.max(0, piers.children.length - decksKept))) {
      piers.remove(cell.mesh);
      cell.mesh.geometry.dispose();
      cell.mesh = null;
    }
    return changed;
  }

  group.add(createCutEdge({ core: { X0, X1, Z0, Z1, ground }, wet: map.wet }));

  const onCorner = smallGreens({ areas: map.areas.filter(isCorner), roads: map.roads }, unit); // whose shrubs nobody walks through
  // Those who walk leave room for the posts of the lanterns, and not more, as a lane has a narrow pavement.
  const kerbside = (x, z, metres) => occupied(x, z, metres) || onCorner(x, z, metres) || Boolean(lanterns?.some((o) => Math.hypot(o.x - x, o.z - z) * unit < 0.45));
  /** Whether kerbside() has nothing to say about any place within some metres of this one. Rather no than wrong. */
  const vacant = (x, z, metres) => !(occupied(x, z, metres) || tram?.covers(x, z, metres, metres) || onCorner(x, z, metres) || lanterns?.some((o) => Math.hypot(o.x - x, o.z - z) * unit < 0.45 + metres));
  const lively = createMovingTown(map, { ground, occupied: kerbside, vacant, bounds: data.bounds, compact, night: darkness, person, finePerson, clothes });
  const trams = tram && createTrams(tram, {
    level: tram.level, lift: tram.lift, bounds: data.bounds, newBatch: () => new Prisms(), material: masonry, darkness, person, finePerson, clothes, compact, part: noise,
    seen: { people: seen, fine: seenFine, wires: compact ? 3 : 7 },
  });
  if (trams) group.add(trams.group);
  const skaters = european ? createSkaters(map.areas, { unit, bounds: data.bounds, vertical, ground, part: noise, figure: person, fine: finePerson, material: clothes }) : null;
  if (skaters) group.add(skaters.mesh);
  // The streets leave their vehicles to it, and nobody drives where the trams do.
  map.moving = new Set([...lively.net.roads, ...map.roads.filter((road) => road.tram)]);
  const crossings = lively.net.zebras.map(({ x, z, seg }) => ({ x: x / unit, z: z / unit, seg })); // of the whole town
  group.add(lively.group);

  // Night traffic of all other roads: a fixed scatter of head and tail lights.
  const traffic = (() => {
    const { position, color } = trafficLights(map.roads.filter((road) => !map.moving.has(road)), ground, randomizer(404));
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
    const points = new T.Points(
      g,
      new T.PointsMaterial({
        size: 1.7,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    points.visible = false;
    group.add(points);
    return points;
  })();

  let night = false,
    tick = 0;
  const PHONE_BYTES = 48e6; // of close-ups that are kept on a phone, before the next one comes
  const cacheSize = TX * TZ <= SMALL_TOWN ? TX * TZ : 14, // all of a small town at once
    nearSize = nearLimit(cacheSize, compact),
    sharedShapes = new Set([tree, smallTree, person, bush, smallBush, car, smallCar]); // what instances in a close-up draw
  /** Shows or hides what stands in for the close-up of a chunk. */
  const stand = ({ canopy, homes }, shown) => {
    for (const mesh of [canopy, homes]) if (mesh) mesh.visible = shown;
  };
  /** The ground a close-up shows: its chunk and a little around it. */
  function closeUp({ x, z }) {
    const gutter = 0.06;
    return [x - gutter, z - gutter, CW + 2 * gutter, CD + 2 * gutter];
  }
  function paintCloseUp(chunk, width) {
    const rect = closeUp(chunk);
    const ctx = canvasContext(width, Math.round((width * rect[3]) / rect[2]));
    paint(ctx, map, rect, true, () => {
      if (!chunk.beds) yardOf(chunk);
      paintBeds(ctx, chunk.beds ?? []);
    });
    reliefShade(ctx, rect);
    return ctx.canvas;
  }
  const focus = createFocusGround({
    uniforms: crop, unit, compact, ground, invalidate,
    context: canvasContext,
    texture(canvas) {
      const detail = texture(canvas);
      detail.anisotropy = tiles.anisotropy;
      return detail;
    },
    draw(ctx, rect) {
      paint(ctx, map, rect, true, () => {
        for (const chunk of chunks) {
          const { x, z } = chunk;
          if (x > rect[0] + rect[2] || x + CW < rect[0] || z > rect[1] + rect[3] || z + CD < rect[1]) continue;
          if (!chunk.beds) yardOf(chunk);
          paintBeds(ctx, chunk.beds ?? [], [x, z, CW, CD]);
        }
      });
      reliefShade(ctx, rect);
    },
  });
  /** Give a chunk its sharp ground. */
  function sharpen(chunk, wanted) {
    const rect = closeUp(chunk);
    const image = paintCloseUp(chunk, tiles.width);
    // Never at the cost of a chunk that is due its own. Those longest out of view go
    // first, then the furthest of those that are in view.
    const due = wanted.slice(0, tiles.capacity),
      cached = chunks.filter((o) => o.material);
    const older = (a, b) =>
      a.used < b.used || (a.used === b.used && wanted.indexOf(a) > wanted.indexOf(b)) ? a : b;
    if (cached.length >= tiles.capacity)
      soften(cached.filter((o) => !due.includes(o)).reduce(older));
    const detail = texture(image);
    detail.anisotropy = tiles.anisotropy;
    // Remap the global UVs instead of storing a second set per chunk.
    detail.repeat.set(W / rect[2], D / rect[3]);
    detail.offset.set(
      (X0 - rect[0]) / rect[2],
      1 - (Z0 + D - rect[1]) / rect[3],
    );
    chunk.material = dressLand(terrainMaterial(detail, lights, mirror, compact), compact);
    chunk.material.emissiveIntensity = night ? 1 : 0;
    terrainMaterials.add(chunk.material);
  }
  function soften(chunk) {
    const { map: detail } = chunk.material,
      { image } = detail;
    chunk.terrain.material = surface;
    detail.dispose();
    chunk.material.dispose(); // leaves the lights, which all of them share
    terrainMaterials.delete(chunk.material);
    chunk.material = null;
    // Only this chunk had the image. Phones free its pixels late otherwise.
    image.width = image.height = 0;
  }
  // The same chunk gives the same close-up, so a retired one can come back. Only phones
  // spend their smaller budget from `focus`, the middle of the view at that time.
  /** Who is out in the streets of a chunk, more of them where there is something to do. */
  function peopleOf(chunk, { posts, scene: { index, standing, zebras, sites } }, blocked, trunks) {
    const middle = ({ p }) => [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length);
    const places = [
      ...[...chunk.major, ...chunk.minor].filter((b) => b.shop).map((b) => [...middle(b), "shop"]),
      ...known.doors,
      ...stationPlaces.map(([x, z]) => [x, z, "exit"]),
      ...subway.near([chunk.x, chunk.x + CW, chunk.z, chunk.z + CD]).map(({ x, z }) => [x, z, "exit"]),
      ...sites.map(({ x, z }) => [x, z, "stop"]),
      ...zebras.map(({ x, z }) => [x, z, "crossing"]),
    ];
    const fixtures = { zebras: zebras.filter(({ x, z }) => !lively.busy(x, z)), posts: [...posts, ...trunks, ...lively.postsIn([chunk.x, chunk.z, CW, CD])], places, visitors: known.visitors, standing, blocked };
    return placePeople(index, chunk, [CW, CD], fixtures, compact);
  }
  /** The cars that are parked in a chunk. `blocked` leaves out the roads and the trees. */
  function parkedIn(chunk, { index, zebras }, blocked, trees) {
    const rect = [chunk.x, chunk.z, CW, CD],
      parks = carParks(plannedLots(map), rect);
    for (const { marks } of worksParks(worksOf(map), rect)) parks.push({ marks, drives: [] });
    for (const { marks } of parksIn(map.parks, rect)) for (const row of marks) parks.push({ marks: row, drives: [] });
    const trunks = spotGrid(6);
    for (const [x, z] of trees) trunks.add({ x, z });
    const paths = chunk.roads.filter(({ kind }) => kind === "path");
    return placeParked(index, chunk, [CW, CD], {
      parks, ground, crossings: zebras.map(({ x, z }) => [x, z]),
      blocked: (x, z, metres) =>
        blocked(x, z, metres) ||
        trunks.around(x, z).some((o) => Math.hypot(o.x - x, o.z - z) * unit < metres + 0.5) ||
        paths.some((road) => close(road, x, z, (metres + 1) / unit)),
    }, compact);
  }
  /**
   * Builds the close-up of a chunk. It yields wherever the rest may wait for the next
   * update, so that a pan never stalls for as long as all of it takes. Returns the group.
   */
  function* enrich(chunk, focus) {
    const near = new T.Group();
    yield* homePlots(map, unit).prepare([chunk.x - 0.2, chunk.x + CW + 0.2, chunk.z - 0.2, chunk.z + CD + 0.2]);
    const yard = yardOf(chunk),
      { beds } = chunk;
    yield;
    const batch = new Prisms();
    for (const b of chunk.minor) if (!b.known) addBuilding(batch, b);
    for (const b of chunk.tunnels) addHoops(batch, b, film);
    // The quays of an old town are places to sit, and few enough for phones as well.
    if (!compact || european) addQuays(batch, [...map.quays, ...map.moles], { ground, unit, vertical }, (x, z) => chunkAt(x, z) === chunk, true);
    if (!compact) {
      for (const o of chunk.pylons) addPylon(batch, o, { ground, unit, vertical }, true);
      addTetrapods(batch, map.breakwaters, [chunk.x, chunk.z, CW, CD], { ground, unit });
      addSeaWalls(batch, map.breakwaters, [chunk.x, chunk.z, CW, CD], { ground, unit, vertical });
      addPierGear(batch, map.piers.filter(({ box: b }) => intersects(b, chunk.x, chunk.z)), { ground, unit, vertical }, map.wet, (x, z) => chunkAt(x, z) === chunk);
    }
    // All of it joins the chunk's own mesh, so it costs no draw call.
    const plots = addNeighborhood(batch, chunk, map, ground, compact, undefined, focus);
    yield;
    const streets = yield* streetSteps(batch, chunk, map, ground, compact, occupied);
    const rect = [chunk.x, chunk.z, CW, CD],
      ways = subway.near([chunk.x - 0.1, chunk.x + CW + 0.1, chunk.z - 0.1, chunk.z + CD + 0.1]);
    addExits(batch, ways, rect, { ground, unit, vertical, compact, line: config.metro });
    const refuelling = addFuel(batch, map.fuel, rect, { ground, unit, vertical, compact });
    const corners = addCrossingCorners(batch, chunk, map, ground, compact, streets, (x, z, metres) =>
      occupied(x, z, metres) || models.cleared(x, z) || plots.covers(x, z, metres / unit),
    );
    streets.posts.push(...corners.posts, ...exitPosts(ways.filter(({ x, z }) => x >= chunk.x && x < chunk.x + CW && z >= chunk.z && z < chunk.z + CD), ground, unit), ...stationPosts(map.fuel.filter((o) => intersects(o.box, chunk.x, chunk.z)), ground, unit));
    const own = poles.inRect(rect);
    for (const pole of own) addPole(batch, pole, { unit, vertical, compact });
    streets.posts.push(...polePosts(own), ...map.tramPosts.filter(({ x, z }) => chunkAt(x, z) === chunk).map((o) => ({ ...o, ex: 1, ez: 0, along: 0, across: 0 })));
    near.userData.lanterns = streets.lanterns;
    near.userData.posts = streets.posts; // for walks; goes with the close-up
    yield;
    addRetailDriveways(batch, chunk, [CW, CD], ground);
    const gates = map.fuel.filter((o) => intersects(o.box, chunk.x, chunk.z)).flatMap((o) => o.gates),
      aprons = [known, halls].flatMap((o) => o.gates([chunk.x, chunk.x + CW, chunk.z, chunk.z + CD])); // wide enough to reach into the streets of the next chunk
    addRetailDriveways(batch, chunk, [CW, CD], ground, gates);
    if (aprons.length) addRetailDriveways(batch, { ...chunk, roads: map.roads }, [CW, CD], ground, aprons);
    addInterchangeDetail(batch, chunk, map, ground, compact);
    if (koreanStreets) addPaint(batch, koreanStreets, { unit, ground, compact, here: (x, z) => chunkAt(x, z) === chunk });
    yield;
    // The forecourts of shops come last, as they give way to everything on the ground.
    const all = [...chunk.major, ...chunk.minor],
      roofed = all.filter((b) => !known.ownRoof(b) && !estates.has(b)),
      upstairs = []; // shrubs on roofs
    const signs = [];
    const forecourts = facades.addRelief(batch, roofed, compact, (x, z, metres) =>
      occupied(x, z, metres) ||
      plots.covers(x, z, metres / unit) ||
      streets.covered(x, z, metres / unit),
      upstairs,
      // Wires were hung before, and an upright sign reaches out to them.
      (shops) => signs.push(...facades.signsOf(roofed, shops, tradeAt, compact).filter(({ a, ux, uz, nx, nz, s, upright, pole }) =>
        !upright || pole || !poles.wired(a[0] + (s * ux + 0.7 * nx) / unit, a[1] + (s * uz + 0.7 * nz) / unit, 0.75))),
    );
    const entrances = facades.addDoors(batch, all.filter((b) => !known.ownRoof(b) || b.known.hall), entries, compact);
    const gear = compact || european ? 0 : facades.addWallGear(batch, roofed, [...signs, ...entrances]);
    const { standing: pavement, zebras } = streets.scene;
    // Beside the walls and off the way of those who walk by.
    const besideWall = (x, z, metres) =>
        !occupied(x, z, metres) && !lively.strolled(x, z, metres + 0.1) && !lively.stepped(x, z, metres) && !plots.covers(x, z, metres / unit) && !forecourts.covers(x, z, metres / unit) &&
        !streets.covered(x, z, metres / unit) && !crossed(x, z, metres) && !streets.scene.index.built(x, z, 0.05) &&
        chunk.roads.every((road) => distance(road.p, x, z) * unit > road.w / 2 + (pavementOf(road) ? PASS : 0.2) + metres),
      footing = { unit, vertical, level: (x, z) => Math.max(ground(x, z), pavement(x, z)) },
      goods = compact ? [] : addGoods(batch, planGoods(signs, { unit, free: besideWall }), footing),
      onStreet = koreanStreets && addThings(batch, koreanStreets, {
        ...footing, compact, here: (x, z) => chunkAt(x, z) === chunk, built: (x, z) => streets.scene.index.built(x, z, 0.05),
        index: streets.scene.index, apart: (x, z) => !poles.covers(x, z, 0.9),
        free: (x, z, metres) => !occupied(x, z, metres) && !lively.strolled(x, z, metres * 0.6) && !lively.stepped(x, z, metres) && !plots.covers(x, z, metres / unit) && !forecourts.covers(x, z, metres / unit) &&
          !streets.covered(x, z, metres / unit) && !crossed(x, z, metres + 0.8) && !known.covers(x, z, metres) && !homePlots(map, unit).covers(x, z, metres / unit) && !onGreen(x, z, metres) && !goods.some((o) => Math.hypot(o.x - x, o.z - z) * unit < o.radius + metres),
      });
    if (onStreet) goods.push(...onStreet.things);
    yield;
    const potted = [], // the plants of the tubs and beds between the houses
      housesIn = roofed.filter((b) => !homePlots(map, unit).walledIn(b)),
      atWall = {
        unit, built: (x, z) => streets.scene.index.built(x, z, 0.05), free: (x, z, metres) => besideWall(x, z, metres) && !known.covers(x, z, metres) && !onGreen(x, z, metres) && !homePlots(map, unit).walled(x, z, metres / unit) &&
          !goods.some((o) => Math.hypot(o.x - x, o.z - z) * unit < o.radius + metres),
      };
    // The houses of an old town stand at the pavement, on which people walk side by side.
    const offPeople = european ? { ...atWall, free: (x, z, metres) => atWall.free(x, z, metres) && !lively.strolled(x, z, metres + 0.4) } : atWall;
    if (!compact) goods.push(...addBorders(batch, planBorders(facades.backsOf(housesIn.filter((b) => !b.shop), [...signs, ...entrances], (wall) => bordered(wall, unit), true), offPeople), footing, potted));
    yield;
    if (!compact) goods.push(...addBacks(batch, planBacks(facades.backsOf(housesIn, [...signs, ...entrances], (wall) => wanted(wall, unit)), atWall), footing));
    yield;
    const onGoods = (x, z, metres) => goods.some((o) => Math.hypot(o.x - x, o.z - z) * unit < o.radius + metres);
    const planters = addPlanters(batch, (plannedLots(map) ?? []).filter(({ box: b }) => intersects(b, chunk.x, chunk.z))
        .flatMap(({ pad, paving }) => [...(paving?.islands ?? []), ...(pad ? [pad.bed] : [])]), {
        ground, unit, vertical, compact, here: (x, z) => chunkAt(x, z) === chunk,
        free: (x, z, metres) =>
          !occupied(x, z, metres) && !models.cleared(x, z) && !lively.strolled(x, z, metres) && !plots.covers(x, z, metres / unit) && !forecourts.covers(x, z, metres / unit) &&
          !streets.covered(x, z, metres / unit) && !crossed(x, z, metres) && !known.covers(x, z, metres) && !onGoods(x, z, metres),
      });
    addCrops(batch, plannedGardens(map).filter(({ box: b }) => intersects(b, chunk.x, chunk.z)), { ground, unit, vertical, compact, here: (x, z) => chunkAt(x, z) === chunk });
    streets.posts.push(...goods.map(({ x, z, radius }) => ({ x, z, y: ground(x, z), ex: 1, ez: 0, along: 0, across: 0, radius: radius * 0.7 })));
    addCourtBeds(batch, courtBeds.filter(({ x, z }) => chunkAt(x, z) === chunk), { unit, vertical, ground, compact }, potted);
    addCourts(batch, courts, { unit, vertical, ground, compact, here: (x, z) => chunkAt(x, z) === chunk }, potted);
    addStock(batch, stock, { unit, vertical, ground, compact, here: (x, z) => chunkAt(x, z) === chunk });
    for (const mast of masts.masts) if (chunkAt(mast.x, mast.z) === chunk) addMast(batch, mast, { unit, vertical, compact });
    addRailFence(batch, fenceOf(), { ground, unit, vertical, compact, here: (x, z) => chunkAt(x, z) === chunk });
    const famous = known.near(batch, all),
      below = halls.near(batch, all, compact);
    const writing = signsMesh([...signs, ...(onStreet?.signs ?? []), ...famous.names, ...exitNames(ways, { ground, unit, vertical, here: (x, z) => x >= chunk.x && x < chunk.x + CW && z >= chunk.z && z < chunk.z + CD })], lettering, { unit, vertical, compact });
    if (writing) near.add(writing);
    Object.assign(near.userData, { writing, goods, count: { gear, goods: goods.length } });
    const players = golfers(map.golf.list, [chunk.x, chunk.z, CW, CD], { unit, ground, wet: map.wet });
    addGraves(batch, map.graves, [chunk.x, chunk.z, CW, CD], { ground, unit, vertical, compact });
    addOldYards(batch, map.oldYards.filter(({ box: [x0, x1, z0, z1] }) => x0 < chunk.x + CW && x1 > chunk.x && z0 < chunk.z + CD && z1 > chunk.z), { ground, unit, vertical, compact }, (x, z) => chunkAt(x, z) === chunk);
    addFlags(batch, map.golf.list, [chunk.x, chunk.z, CW, CD], { ground, unit, vertical, carts: players.carts });
    yield;
    addTerraces(batch, terraces.filter(({ b }) => chunkAt((b.box[0] + b.box[1]) / 2, (b.box[2] + b.box[3]) / 2) === chunk), raised, { ground, unit, vertical, compact });
    const homely = compact ? { trees: [], cars: [] } : addHomeWalls(batch, homePlots(map, unit), [chunk.x, chunk.z, CW, CD], {
      ground, unit, vertical,
      // Walls lead on behind a pole, but no gate, car or tree stands in one, or below a pylon.
      free: (x, z, metres) =>
        !(metres > WALL && fenced(x, z, metres / unit)) && !(metres > WALL ? occupied : modelled)(x, z, metres) && !lively.strolled(x, z, 0) && !plots.covers(x, z, metres / unit) &&
        !streets.covered(x, z, metres / unit) && !forecourts.covers(x, z, metres / unit) && !onGreen(x, z, metres / 2),
    });
    yield;
    const seedlings = scatter(chunk.x, chunk.z, chunk.seed + 3, 46, compact ? [0.069, 0.056] : [0.055, 0.045], [0.026, 0.026], SUNK);
    // Crowns stay clear of station entrances, invented plots, bus shelters and shops.
    // The largest ones start high enough to reach a little over all but the first.
    const onDriveway = drivewayCover([...[undefined, gates].flatMap((list) => planRetailDriveways(chunk.roads, ground, list)), ...(aprons.length ? planRetailDriveways(map.roads, ground, aprons) : [])]);
    const blocked = (x, z, r, crown = r, onQuays = false) => {
      const margin = Math.min(r, 0.05);
      return (
        models.shaded(x, z, r) ||
        subway.covers(x, z, Math.min(r * unit, 4) / 2) ||
        greens.barren(x, z, r) ||
        fenced(x, z, r, crown * TOP.near, onQuays) ||
        onDriveway(x, z, r) ||
        meetsDeck(x, z, r) ||
        plots.covers(x, z, margin) ||
        streets.covered(x, z, margin) ||
        forecourts.covers(x, z, margin) ||
        known.covers(x, z, margin * unit) || crossed(x, z, 1) || planters.covers(x, z, 0.4) || onCrops(x, z, 1 / unit) ||
        poles.covers(x, z, 1) || poles.wired(x, z, 1) ||
        lively.strolled(x, z, 0.55) || lively.stepped(x, z, 0.2)
      );
    };
    // Mapped trees come first, and none of a guess stands beside them.
    const onBeach = (x, z) => areasNear([x, x, z, z]).some((a) => a.kind === "sand" && inside(a.rings, [x, z]));
    const mapped = chunk.planted.map(([x, z, row, r]) => [x, z, r ?? 0.026 + 0.012 * noise(x, z), noise(z, x), noise(row, row) + (onBeach(x, z) ? PINES : 0)])
        // The plan of a European town may set limes along a canal.
        .filter(([x, z, r]) => toWall(x, z) && !blocked(x, z, r / 2, r, european)),
      beside = spotGrid(6);
    for (const [x, z] of mapped) beside.add({ x, z });
    const list = seedlings.filter(([x, z, r]) => !blocked(x, z, r) && !vergeEdge(x, z) && !beside.around(x, z).some((o) => Math.hypot(o.x - x, o.z - z) * unit < 6));
    const stood = {
        zebras: crossings,
        posts: streets.posts,
        gates: homePlots(map, unit).near(rect4(chunk, 0.05)).filter(({ gate }) => gate)
          .map(({ gate: [[a, b], [c, d]] }) => ({ x: (a + c) / 2, z: (b + d) / 2 })),
      },
      onPavement = (x, z, r) =>
        models.shaded(x, z, r) || models.cleared(x, z) || subway.covers(x, z, 1) || meetsDeck(x, z, r) ||
        onDriveway(x, z, 1 / unit) || plots.covers(x, z, 0.5 / unit) || known.covers(x, z, 0.5) || crossed(x, z, 1) || poles.covers(x, z, 2) || poles.wired(x, z, 1) || lively.strolled(x, z, 0.55) || lively.stepped(x, z, 0.2) ||
        greens.barren(x, z, r) || inTheWay({ x, z, r }, stood, unit);
    // A crown may reach over the paving before a shop, but not through the roof of a bus stop.
    const here = (u, v) =>
      u >= chunk.x && u < chunk.x + CW && v >= chunk.z && v < chunk.z + CD && !onHole(u, v);
    const wild = (x, z) => // nobody's ground, on which weeds grow as well
      yard(x, z) === NONE && !kept(x, z) && homePlots(map, unit).quarter(x, z) < 1 && !areasNear([x, x, z, z]).some((a) => inside(a.rings, [x, z]));
    const green = (x, z) =>
      !homePlots(map, unit).covers(x, z) && !kept(x, z, 0.5 / unit) && !inRange(map.ranges, x, z, 2 / unit, unit) && // no tree within its nets
      (yard(x, z) === LAWN || areasNear([x, x, z, z]).some((a) => GREEN.has(a.kind) && inside(a.rings, [x, z])) || wild(x, z));
    const rows = plantRows(chunk.roads, { unit, toWall, green, within: here, free: ({ x, z, r, lawn }) => !greens.junction(x, z) && !onPavement(x, z, r) && !streets.covered(x, z, r) && (lawn || !homePlots(map, unit).walled(x, z, PASSAGE / unit)) && !beside.around(x, z).some((o) => Math.hypot(o.x - x, o.z - z) * unit < 6) });
    const between = (x, z, r) => onPavement(x, z, r) || streets.covered(x, z, r) || occupied(x, z, 0.6) || lively.strolled(x, z, 0.45),
      hedges = compact ? [] : plantHedges(rows, unit, between),
      onHedge = (x, z) => hedges.some(({ from: [a, b], to: [c, d] }) => Math.hypot((a + c) / 2 - x, (b + d) / 2 - z) < Math.hypot(c - a, d - b) / 2 + 0.6 / unit),
      tubs = compact ? [] : placeTubs(chunk.roads, {
        unit, within: (u, v) => here(u, v) && !greens.junction(u, v),
        blocked: (x, z, r) => between(x, z, r) || onHedge(x, z) || onGoods(x, z, 0.8) || planters.covers(x, z, 0.8) || rows.some((o) => Math.hypot(o.x - x, o.z - z) * unit < 1.8) || beside.around(x, z).some((o) => Math.hypot(o.x - x, o.z - z) * unit < 1.8),
      }),
      onTubs = (x, z, metres) => tubs.some(([a, b]) => Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) * unit < 1.1 + metres);
    const trees = [...list, ...rows.map(({ x, z, r, tint, stand, slim, lawn }) => [x, z, r, tint, stand, lawn ? undefined : pavement(x, z), slim])];
    for (const { x, z, r, tint, stand } of plantBanks(map.streams, chunk.roads, { unit, toWall, within: here }))
      if (!streets.scene.index.wet(x, z) && !blocked(x, z, r) && !beside.around(x, z).some((o) => Math.hypot(o.x - x, o.z - z) * unit < 6) && cover(x, z)[0] < 0.1 && !treeless?.(x, z) &&
        !areasNear([x, x, z, z]).some((a) => RURAL.has(a.kind) && inside(a.rings, [x, z]))) trees.push([x, z, r, tint, stand]);
    trees.push(...hedgerows.trees.filter(([x, z, r]) => chunkAt(x, z) === chunk && !blocked(x, z, r) && !treeless?.(x, z) && !poles.wired(x, z, 1)));
    trees.push(...mapped, ...bedTrees.filter(({ x, z }) => chunkAt(x, z) === chunk).map(({ tree }) => tree));
    const grown = trees.length; // those that follow are guesses
    // Those that fill the gaps, and the low plants, also leave every modelled place alone.
    const built = (x, z, r) =>
      blocked(x, z, r) ||
      occupied(x, z, r * unit) ||
      models.cleared(x, z) ||
      onHole(x, z) || vergeEdge(x, z) ||
      homePlots(map, unit).covers(x, z, r / 3);
    yield;
    trees.push(...greens.trees(chunk, trees, built, false, yard));
    const tended = homely.trees.filter(([x, z]) => toWall(x, z) > 1 && !poles.wired(x, z, 1) && !lively.strolled(x, z, 0.55));
    const guesses = trees.slice(grown);
    trees.push(...tended);
    // No tree grows out of paving: those of the streets have pits, and those of the yards a bed. Small parks and models bring their own.
    const treeBeds = createTreeBeds(batch, { unit, vertical, level: (x, z) => Math.max(ground(x, z), pavement(x, z)) }),
      clipped = [], // hedges
      along = (x, z) => streets.scene.index.near(x, z, 40).reduce((a, b) => (b.foot.d < a.foot.d ? b : a), { foot: { d: Infinity }, seg: { ux: 1, uz: 0 } }).seg;
    for (const tree of rows) if (!tree.lawn) treeBeds.pit(tree, compact);
    for (const hedge of hedges) treeBeds.strip(hedge, clipped);
    // Nobody walks through a tub.
    streets.posts.push(...tubs.flatMap(([a, b]) => {
      const n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) * unit) / 0.72));
      return Array.from({ length: n }, (_, i) => a.map((q, k) => q + ((b[k] - q) * (i + 0.5)) / n))
        .map(([x, z]) => ({ x, z, y: Math.max(ground(x, z), pavement(x, z)), ex: 1, ez: 0, along: 0, across: 0, radius: 0.36 }));
    }));
    if (hongKong && !compact) {
      const beside = (list, x, z, metres) => list.some((o) => Math.hypot(o.x - x, o.z - z) * unit < metres),
        // Whoever comes to a crossing finds a gap, and so does who turns into another street.
        open = (x, z, own) => crossings.some(({ x: a, z: b, seg, deep = 5 }) => {
          const [dx, dz] = [(x - a) * unit, (z - b) * unit];
          return Math.abs(dx * seg.ux + dz * seg.uz) < deep / 2 + 0.8 && Math.abs(dz * seg.ux - dx * seg.uz) < seg.w / 2 + 2;
        }) || chunk.roads.some((road) => road !== own && distance(road.p, x, z) * unit < road.w / 2 + (road.kind === "path" ? 0.5 : 2.5));
      addRailings(batch, planRailings(chunk.roads, {
        unit, free: (x, z, road) => here(x, z) && !open(x, z, road) && !beside(streets.posts, x, z, 0.4) && !beside(rows, x, z, 0.7) && !onHedge(x, z) && !onTubs(x, z, 0) &&
          !occupied(x, z, 0.3) && !models.cleared(x, z) && !streets.covered(x, z, 0.3 / unit) && !onDriveway(x, z, 1 / unit) && !crossed(x, z, 1) && !subway.covers(x, z, 0.5),
      }), { level: (x, z) => Math.max(ground(x, z), pavement(x, z)), unit, vertical });
    }
    clipped.push(...addTubs(batch, tubs, { level: (x, z) => Math.max(ground(x, z), pavement(x, z)), unit, vertical }));
    const busy = (x, z, metres) =>
      occupied(x, z, metres) ||
      models.cleared(x, z) ||
      plots.fills(x, z, metres / unit) ||
      forecourts.covers(x, z, metres / unit) ||
      onGoods(x, z, metres) || onTubs(x, z, metres) || planters.covers(x, z, metres) || onGarden(x, z, metres / unit) ||
      onDriveway(x, z, metres / unit);
    const seats = [], // around large trees in the yards
      soft = (x, z) => yard(x, z) === LAWN || onVerge(x, z) || wild(x, z) || areasNear([x, x, z, z]).some((a) => SOFT.has(a.kind) && inside(a.rings, [x, z])),
      guessed = [...list, ...guesses].filter(([x, z]) => !soft(x, z));
    for (const [x, z, r] of [...guessed, ...tended]) {
      const { ux, uz } = along(x, z),
        room = SEATING + 0.3;
      if (!compact && r * unit > SHADY && toWall(x, z) > room && !crossed(x, z, room) && !lively.strolled(x, z, room) && !lively.stepped(x, z, room) && !busy(x, z, room) &&
        !plots.covers(x, z, room / unit) && !streets.covered(x, z, room / unit) && !known.covers(x, z, room) && treeBeds.seat({ x, z, ux, uz }, clipped)) seats.push([x, z]);
      else treeBeds.bed({ x, z, ux, uz });
    }
    const onSeat = (x, z, metres) => seats.some(([u, v]) => Math.hypot(u - x, v - z) * unit < SEATING + metres);
    yield;
    const taken = (x, z, metres) => busy(x, z, metres) || onSeat(x, z, metres);
    // People walk over a forecourt, but no car stands on it.
    const parked = parkedIn(chunk, streets.scene, (x, z, metres) => taken(x, z, metres) || known.covers(x, z, metres) || crossed(x, z, metres) || lively.strolled(x, z, metres), trees),
      onCar = carCover(parked);
    const people = peopleOf(
      chunk, streets,
      (x, z, metres) => taken(x, z, metres) || plots.covers(x, z, metres / unit) || onCar.near(x, z, metres),
      trees.map(([x, z, r]) => ({ x, z, radius: r * 0.15 * unit })),
    );
    yield;
    const banks = bankPlants(map, { unit, bounds: data.bounds, rect: [chunk.x, chunk.z, CW, CD] });
    const free = (x, z, r) => built(x, z, r) || onCar.near(x, z, Math.min(3, r * unit));
    const weeds = weedShrubs([chunk.x, chunk.z, CW, CD], wild),
      verge = map.verge.plants.filter(([x, z]) => chunkAt(x, z) === chunk);
    const { shrubs } = greens.low(batch, chunk, trees, free, yard, banks, beds, weeds, verge);
    const life = livesIn(chunk);
    trees.push(...life.trees, ...plots.trees.filter(([x, z]) => !poles.wired(x, z, 1))); // flowers do without below a wire
    shrubs.push(...hedgerows.shrubs.filter(([x, , z]) => chunkAt(x, z) === chunk));
    shrubs.push(...map.wallGreens.shrubs.filter(([x, , z]) => chunkAt(x, z) === chunk), ...potted, ...clipped, ...plots.shrubs, ...upstairs, ...famous.shrubs, ...planters.shrubs, ...life.shrubs);
    people.push(...life.people, ...players.people, ...plots.seated);
    people.push(...quayGuests([...map.quays, ...map.moles], { ground, unit, vertical }, (x, z) => chunkAt(x, z) === chunk));
    yield;
    const whole = batch.mesh(masonry),
      cells = whole ? cutIntoCells(whole, rect) : [];
    if (whole) near.add(whole, ...cells);
    near.userData.wires = wireMesh(poles, rect, laneWires, { unit, vertical, compact, more: catenaryWires(masts, rect, { vertical, compact }) });
    if (near.userData.wires) near.add(near.userData.wires);
    near.userData.houses = { whole, cells };
    for (const list of sortByCell(trees, rect, GROVES)) {
      const mesh = grove(list, tree);
      if (mesh) near.add(mesh);
    }
    const crowds = sortByCell(people.map((o) => [o.x, o.z, o]), rect)
      .map((list) => crowdMesh(list.map(([, , o]) => o), person, clothes, finePerson))
      .filter(Boolean);
    if (crowds.length) near.add(...crowds);
    near.userData.crowds = crowds;
    const thickets = sortByCell(shrubs.map((o) => [o[0], o[2], o]), rect, THICKETS)
      .map((list) => thicket(list.map(([, , o]) => o), bush, sprays))
      .filter(Boolean);
    if (thickets.length) near.add(...thickets);
    near.userData.thickets = thickets;
    near.userData.pockets = plots.details.filter(({ kind }) => kind === "pocket" || kind === "corner"); // for tests
    const cars = [...parked, ...refuelling, ...streets.scene.cars, ...homely.cars, ...famous.cars, ...below, ...life.cars]
        // Nor does one stand where people come by, or in a bed that the next part of the town draws.
        .filter(({ x, z, ux, uz }) => [-1.4, 0, 1.4].every((s) => [lively.strolled, onGreen].every((on) => !on(x + (ux * s) / unit, z + (uz * s) / unit, 0.9)))),
      fleet = {
        whole: carsSeen > CLOSE ? fleetMesh(cars, smallCar, carPaint) : null,
        cells: sortByCell(cars.map((o) => [o.x, o.z, o]), rect)
          .map((list) => fleetMesh(list.map(([, , o]) => o), smallCar, carPaint))
          .filter(Boolean),
      };
    if (fleet.whole) {
      fleet.whole.castShadow = false; // it stands in for them from afar
      near.add(fleet.whole);
    }
    if (fleet.cells.length) near.add(...fleet.cells);
    near.userData.fleet = fleet;
    return near;
  }
  let work = null, // the close-up being built, as { chunk, steps }
    arrivals = lively.populate(); // the steps that bring those who walk, until all are there
  const SLICE = 7, // milliseconds after which the next step waits for another update
    SPARE = compact ? 25 : SLICE; // the same where nothing is drawn after it. Elsewhere the town may be in motion meanwhile
  let slice = SLICE;
  /** The last of the `steps` that this update has time for. None begins later, but one may be long. */
  function inTime(steps) {
    const begun = performance.now();
    for (;;) {
      const step = steps.next();
      if (step.done || !(hurry || performance.now() - begun < slice)) return step;
    }
  }
  const grovesOf = (chunk) => chunk.near?.children.filter((o) => o.userData.grove) ?? [];
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    last = new T.Matrix4(),
    middle = new T.Vector3(),
    toChunk = new T.Vector3();
  let settled = false,
    hurry = false, // see forget()
    isNear = false;
  // Visible width in units, measured at the chunk for a perspective camera.
  function span(camera, chunk) {
    if (camera.isOrthographicCamera)
      return (
        Math.max(camera.right - camera.left, camera.top - camera.bottom) /
        camera.zoom
      );
    const distance = chunk.bounds.distanceToPoint(camera.position);
    const h = (2 * distance * Math.tan((camera.fov * Math.PI) / 360)) / camera.zoom;
    return h * Math.max(1, camera.aspect);
  }

  const reach = new Map(chunks.map((c) => [c, reachOf(c.bounds, [...c.major, ...c.minor, ...c.tunnels], vertical)]));
  // The bounds of a chunk leave room for the tallest tower anywhere. On phones a close-up
  // must also reach the view with what it really holds: its ground and own buildings,
  // and around them the shadows and crowns that may fall across the edge.
  const content = new Map();
  if (compact)
    for (const c of chunks) {
      const { geometry } = c.terrain;
      geometry.computeBoundingBox();
      const box = geometry.boundingBox.clone().expandByVector(toChunk.set(0.8, 0.3, 0.8));
      for (const b of [...c.major, ...c.minor])
        box.max.y = Math.max(box.max.y, geometry.boundingBox.max.y + b.h * vertical + 0.3);
      content.set(c, box);
    }
  const inView = (c) =>
    reachesInto(frustum, reach.get(c), sunReach.value) && (!compact || frustum.intersectsBox(content.get(c)));

  // Returns true when a new level of detail was applied: refresh a manually updated
  // shadow map, redraw and call update again. "pending" when nothing visible changed
  // but more is to come: only call update again. False once the view has settled.
  // `elapsed` is the scene clock in seconds, which stands still while paused. Tell if this
  // update is not `drawn`, as it may take longer then.
  function update(camera, elapsed = clock.value, drawn = true) {
    slice = drawn ? SLICE : SPARE;
    clock.value = elapsed;
    camera.updateMatrixWorld();
    focus?.update(camera);
    const flat = camera.isOrthographicCamera;
    cableCars?.update(elapsed);
    trains.update(elapsed);
    trams?.update(elapsed, flat ? span(camera) : 0, flat ? null : camera.position);
    skaters?.update(elapsed, flat ? span(camera) : 0, { people: seen, fine: seenFine });
    lively.update(elapsed, flat ? span(camera) : 0, { people: seen, fine: seenFine, detail: carDetail }, flat ? null : camera.position, camera);
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // Unused grounds are let go while the camera stands still.
    const idle = tiles.retire && chunks.some((c) => c.material);
    if (settled && !idle && matrix.equals(last)) return false;
    last.copy(matrix);
    frustum.setFromProjectionMatrix(matrix);
    tick++;
    middle.set(0, 0, -1).transformDirection(camera.matrixWorld);
    const ahead = middle.y < -0.01 ? (camera.position.y - 0.8) / -middle.y : 0;
    middle.multiplyScalar(ahead).add(camera.position);
    const limit = isNear ? 31 : 27;
    // From afar a phone sharpens the ground of its 8 middle chunks only. The others keep
    // their skyline, canopy and plain houses, which are a few pixels wide there.
    const far = compact && camera.isOrthographicCamera && span(camera, chunks[0]) > 18;
    const wanted = chunks
      .filter((c) => span(camera, c) < limit && inView(c))
      .map((c) => {
        c.bounds.getCenter(toChunk).sub(middle);
        return [c, Math.hypot(toChunk.x, toChunk.z)];
      })
      .sort((a, b) => a[1] - b[1])
      .slice(0, far ? 8 : cacheSize)
      .map(([c]) => c);
    // Back to the overview, which the close-ups may have pushed out of memory.
    if (isNear && !wanted.length) recheckOverview(plan);
    isNear = wanted.length > 0;
    tiles.select(wanted.length);
    if (tiles.retire) for (const c of chunks) if (c.material) soften(c);
    for (const lines of hung) {
      lines.material.opacity = wireShade(span(camera, wanted[0] ?? chunks[0]));
      lines.visible = lines.material.opacity > 0.02;
    }
    let changed = false,
      pending = false,
      budget = hurry ? Infinity : 1;
    // One costly build per update, shared by the models and the chunks.
    const spend = () => {
      if (budget) return Boolean(budget--);
      pending = true;
      return false;
    };
    if (models.update((model) => span(camera, model), frustum, spend)) changed = true;
    // They have all the time there is before the first close-up, as what stands in one keeps clear of them.
    if (arrivals && spend()) {
      if (inTime(arrivals).done) {
        arrivals = null;
        changed = true;
      } else pending = true;
    }
    // All of them first, so that neither cache drops one that is still to come.
    for (const c of wanted) c.used = tick;
    // Those that leave the view, and may be retired, are whole again.
    for (const c of chunks)
      if (c.near?.visible && c.used !== tick) grovesOf(c).forEach(minis.release);
    // One that was begun is finished first, unless it has left the view.
    if (work && !wanted.includes(work.chunk)) work = null;
    const next = work?.chunk ?? wanted.find((c) => !c.near);
    wanted.forEach((c, rank) => {
      // Every chunk in view gets its geometry, but only the closest ones a texture.
      const blurred = !c.material && rank < tiles.capacity;
      const fresh = !c.near;
      if (fresh) {
        if (c !== next || !spend()) {
          pending = true;
          return;
        }
        work ??= { chunk: c, steps: enrich(c, middle.clone()) };
        const step = inTime(work.steps);
        if (!step.done) {
          pending = true;
          return;
        }
        work = null;
        makeRoom(chunks, nearSize, tick, sharedShapes, compact ? PHONE_BYTES : Infinity);
        c.near = step.value;
        group.add(step.value);
        changed = true;
      }
      // On phones the ground waits for an update of its own.
      if (!blurred || ((compact || !fresh) && !spend())) return;
      sharpen(c, wanted);
      changed = true;
    });
    for (const c of chunks) {
      const on = c.used === tick && Boolean(c.near);
      c.terrain.material = on && c.material ? c.material : surface;
      if (!c.near || c.near.visible === on) {
        stand(c, !on);
        continue;
      }
      c.near.visible = on;
      stand(c, !on);
      changed = true;
    }
    const shown = chunks.filter((c) => c.near?.visible);
    for (const c of shown) {
      const { whole, cells } = c.near.userData.houses,
        width = span(camera, c),
        close = width < CLOSE,
        level = Number(close) + Number(width < LEAVES);
      // Other shapes cast other shadows.
      if (c.level !== level) changed = true;
      c.level = level;
      for (const crowd of c.near.userData.crowds) {
        const { center, radius } = crowd.boundingSphere;
        crowd.visible = width < seen;
        bringClose(crowd, camera.isOrthographicCamera ? width < seenFine : center.distanceTo(camera.position) < radius + FINE_NEAR);
      }
      if (c.near.userData.wires) c.near.userData.wires.visible = wiresSeen(width, compact);
      if (c.near.userData.writing) c.near.userData.writing.visible = width < seen * 1.5; // smaller, a letter is no pixel
      for (const mesh of c.near.userData.thickets) {
        mesh.visible = close;
        mesh.geometry = width < LEAFY ? bush : smallBush;
      }
      const { fleet } = c.near.userData;
      if (fleet.whole) fleet.whole.visible = !close && width < carsSeen;
      for (const mesh of fleet.cells) {
        mesh.visible = close && width < carsSeen;
        mesh.geometry = width < carDetail ? car : smallCar;
      }
      // Shadows of what is this small only count from close by, and the pass draws them all. People and
      // cars bring their own, see soft-shade.js.
      for (const mesh of c.near.userData.thickets) {
        if (mesh.castShadow === width < SMALL_SHADOWS) continue;
        mesh.castShadow = !mesh.castShadow;
        changed = true;
      }
      if (whole) whole.visible = !close;
      for (const cell of cells) cell.visible = close;
      for (const mesh of grovesOf(c)) mesh.geometry = width < LEAVES ? tree : smallTree;
    }
    if (showDecks(camera, spend, () => (pending = true))) changed = true;
    const groves = shown.flatMap(grovesOf);
    if (hurry) minis.forget();
    if (minis.update(camera, groves, globalThis.innerHeight, spend)) changed = true;
    settled = !pending;
    if (settled) hurry = false;
    return changed || (pending && "pending");
  }
  /**
   * Drop every close-up, as what one holds depends on where it was first seen from. Those of
   * the next view are built at once, however long a frame takes, and owe nothing to this one:
   * neither what it showed in full, which only goes again at some distance, nor its ground.
   */
  function forget() {
    minis.forget();
    models.forget();
    focus?.release();
    isNear = false;
    for (const c of chunks) {
      if (!c.near) continue;
      disposeNear(c.near, sharedShapes);
      c.near = null;
    }
    work = null;
    settled = false;
    hurry = true;
  }
  function setNight(on) {
    night = Boolean(on);
    darkness.value = night ? 1 : 0;
    for (const m of terrainMaterials) m.emissiveIntensity = night ? 1 : 0;
    for (const lines of hung) lines.material.color.set(night ? WIRE.night : WIRE.day);
    models.setNight(night);
    traffic.visible = night;
  }
  setNight(false);
  return {
    group,
    ground,
    /**
     * Streets and buildings, for walks through the city. `night` is the light on the
     * ground of `box`, shared with the terrain, which keeps the texture.
     */
    walkMap: Object.assign(map, { night: { map: lights, box, on: darkness } }), // itself, as its plots know the raised yards
    setNight,
    update,
    forget,
    /** Whether something will still change by itself, though the view has settled. */
    waiting: () => Boolean(focus?.waiting()),
  };
}
