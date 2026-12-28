import { hongKong } from "./city-style.js";
import * as T from "three";
import { carShape, NOSE, paintOf } from "./car-fleet.js";
import { GLOWS } from "./european-vehicles.js";
import { european } from "./theme.js";
import { drawVehicle, greenLight, PAINTS, VEHICLES } from "./lane-life.js";
import { crossingsOf, footingOf, indexOf, lampsOfLight } from "./regional-streets.js";
import { dress, heightOf, topOf, wearsOf } from "./people-figures.js";
import { crowdMesh, FINE_NEAR, REST } from "./street-people.js";
import { castOf, castSoftly, sheet, withSheet } from "./soft-shade.js";
import { reserved } from "./street-lamps.js";
import { easeAside, gather, yieldTo } from "./step-aside.js";
import { placesOf, planStrolls, roomBeside, strollAt, waySteps } from "./strolls.js";
import { RISE } from "./sidewalk-profile.js";
import { crossingDepth } from "./road-flow.js";
import { pavementOf } from "./road-metres.js";
import { indexPlaces } from "./box-index.js";
import { noise } from "./region-facades.js";
import { createTraffic, LENGTHS } from "./traffic.js";
import { planNet } from "./traffic-net.js";

// Draws what traffic.js moves: the vehicles on the main streets with their lamps by night, the
// people on the crossings and the lamps of the traffic lights. It is one scene for the whole town,
// of a few draw calls. While the town stands still, nothing here is computed.

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES,
  TALL = (1.3 / 1.65) * VERTICAL, // cars are stretched less, see car-fleet.js
  SIZE = { car: 1.06, van: 1, bus: 1, minibus: 1 }; // as in lane-life.js
const MOST = { desktop: { cars: 240, spacing: 48, each: 6 }, compact: { cars: 130, spacing: 60, each: 3 } };
const TAXI_RED = new T.Color(0xe4232c);
if (european) for (const limits of Object.values(MOST)) limits.spacing = 110; // the streets of an old town are quiet
const WHITE = new T.Color(1, 1, 1),
  LAMP = new T.Color("#f2ead0"),
  BRAKE = new T.Color("#b3231c"),
  SHADE = new T.Color("#3b4042");
const HEAD = [1, 0.93, 0.74],
  TAIL = [1, 0.23, 0.12];
const LIGHT = { red: new T.Color("#ff2a12"), amber: new T.Color("#ffb020"), green: new T.Color("#00ff8c") };
const HIDDEN = 1e-4; // size of the plain figure of who is drawn finer. Not 0, as the shaders divide by it
const part = (n) => n - Math.floor(n);
const same = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 1e-3;

/**
 * Marks a shape in metres for vehicleMaterial(): `coat` is how much of the paint of an instance a
 * place takes, 0 for none, and `shine` how bright a lamp is. Below 0 it is a window with a warm light behind.
 */
function mark(shape) {
  const { color, normal } = shape.attributes,
    coat = [],
    shine = [],
    c = new T.Color();
  for (let i = 0; i < color.count; i++) {
    c.fromBufferAttribute(color, i);
    const gray = Math.max(Math.abs(c.r - c.g), Math.abs(c.g - c.b)) < 1e-3;
    coat.push(c.g > 0.9 ? 1 : gray && Math.abs(c.g - 0.72) < 1e-3 ? 0.72 : 0);
    // Less light falls through the windscreen, as the driver has to see the road.
    const glow = !european ? 0 : same(c, GLOWS.board) ? 0.5 : same(c, GLOWS.cabin) ? (normal.getX(i) > 0.6 ? -0.25 : -1) : 0;
    shine.push(same(c, LAMP) || same(c, BRAKE) ? 1 : glow);
  }
  shape.setAttribute("coat", new T.Float32BufferAttribute(coat, 1));
  shape.setAttribute("shine", new T.Float32BufferAttribute(shine, 1));
  return shape;
}
/** A van or a bus of lane-life.js as a shape in metres that faces +x. */
export function vehicleShape(type) {
  const position = [],
    normal = [],
    color = [],
    index = [];
  const batch = {
    index,
    push(x, y, z, nx, ny, nz, c) {
      position.push(x * METRES, y / VERTICAL, z * METRES);
      normal.push(nx, ny, nz);
      color.push(c.r, c.g, c.b);
      return position.length / 3 - 1;
    },
  };
  const { half, wide } = VEHICLES[type];
  drawVehicle(batch, () => 0, { x: 0, z: 0, ux: 1, uz: 0, half, wide, type, paint: WHITE });
  const cast = [half, wide, type === "van" ? 3.4 : type === "bus" ? 4.9 : 4.4],
    [a, b, c, d] = sheet(cast).map(([x, y, z]) => batch.push(x / METRES, y * VERTICAL, z / METRES, 0, 1, 0, SHADE));
  index.push(a, b, c, a, c, d);
  const g = new T.BufferGeometry();
  for (const [name, list] of [["position", position], ["normal", normal], ["color", color]]) g.setAttribute(name, new T.Float32BufferAttribute(list, 3));
  g.setAttribute("back", new T.Float32BufferAttribute(new Float32Array(position.length / 3), 1));
  g.setAttribute("shadeOf", castOf(position.length / 3, cast));
  g.setIndex(index);
  return mark(withSheet(g));
}

/** `night` is a uniform, 1 while the lamps are on. */
function vehicleMaterial(night) {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.userData.foliage = true; // the climate leaves its colors alone
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lampsOn = night;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float back,coat,shine,hatch;varying float vShine;")
      .replace("#include <color_vertex>", "vColor=coat>0.?instanceColor*coat:color;vShine=shine;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        if(hatch>.5){transformed.x-=back;if(position.y>1.2)transformed.y+=.1;}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vShine;uniform float lampsOn;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor*(max(vShine,0.)*lampsOn*2.2)+vec3(.62,.41,.19)*(max(-vShine,0.)*lampsOn);");
  };
  material.customProgramCacheKey = () => "moving-vehicle";
  return castSoftly(material);
}

/** What the head lamps throw on the road: a wedge from the nose, whose far end is black. */
function beamShape() {
  const position = [],
    color = [],
    index = [];
  const rows = [[0.1, 0.75, 0.5], [2.5, 1.15, 1], [6, 1.7, 0.55], [12, 2.5, 0]];
  rows.forEach(([x, w, tone], i) => {
    [-1, -0.5, 0.5, 1].forEach((q) => {
      position.push(x, 0.12, q * w);
      const c = Math.abs(q) === 1 ? 0 : tone;
      color.push(c, c * 0.8, c * 0.5);
    });
    if (i) for (let k = 0; k < 3; k++) {
      const a = 4 * (i - 1) + k;
      index.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

/** Points [s, t] at most 0.8 m apart along `corners`, which are rounded. */
function rounded(corners) {
  const round = [corners[0]];
  corners.slice(1, -1).forEach((q, i) => {
    const [from, to] = [corners[i], corners[i + 2]].map((o) => {
      const l = Math.hypot(o[0] - q[0], o[1] - q[1]),
        k = Math.min(0.5, l / 2) / (l || 1);
      return [q[0] + (o[0] - q[0]) * k, q[1] + (o[1] - q[1]) * k];
    });
    for (let k = 0; k <= 4; k++) round.push([0, 1].map((n) => (1 - k / 4) ** 2 * from[n] + (k / 2) * (1 - k / 4) * q[n] + (k / 4) ** 2 * to[n]));
  });
  round.push(corners.at(-1));
  const out = [round[0]];
  for (const [s, t] of round) {
    const [s0, t0] = out.at(-1),
      l = Math.hypot(s - s0, t - t0),
      steps = Math.ceil(l / 0.8);
    if (l > 0.01) for (let k = 1; k <= steps; k++) out.push([s0 + ((s - s0) * k) / steps, t0 + ((t - t0) * k) / steps]);
  }
  return out;
}
/** Metres between two who walk or wait side by side, and that each of them takes. */
const BESIDE = 0.62,
  BODY = 0.56;
/** How many can walk side by side in each direction on the bars of a crossing that is `deep` metres wide. */
export const lanesOver = (deep) => Math.max(1, Math.floor((deep - BODY + BESIDE + 1e-6) / BESIDE / 2));

/**
 * The ways of those who walk over the crossings of a town, for createTraffic(). Everybody keeps to the right of the
 * crossing and to a lane of their own there, one way and the other, so that those who meet pass beside each
 * other. On the pavement who comes and who goes have a lane each.
 */
export function planRoutes({ zebras }, index, standing, each) {
  const routes = [];
  for (const zebra of zebras) {
    const { x, z, ux, uz, seg, node, deep } = zebra,
      twin = index.twin(seg, x / METRES, z / METRES);
    // One half of a divided street would end on its median.
    if (seg.deck || (twin && !twin.alone)) continue;
    const half = seg.w / 2,
      out = half + Math.min(1.83, (pavementOf(seg) || 3) - 0.75),
      at = (s, t) => [x + ux * s - uz * t, z + uz * s + ux * t];
    const free = (s, t) => {
      const [u, v] = at(s, t).map((n) => n / METRES);
      return index.blocked(u, v) < 0.5 && !index.built(u, v, 0.5) && !reserved(u, v);
    };
    if (![-1, 1].every((side) => free(0, side * (half + 1.6)))) continue; // it leads nowhere
    /** One direction: along the pavement, over the street and on. */
    const lay = (corners) => {
      const flat = rounded(corners),
        pts = flat.map((q) => at(...q)).map(([px, pz]) => [px, pz, standing(px / METRES, pz / METRES)]);
      let sum = 0;
      const lengths = pts.map((q, i) => (i ? (sum += Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1])) : 0)),
        // Where it comes to the one and to the other kerb.
        [enter, leave] = [-half, half].map((t) => {
          const i = flat.findIndex((q, k) => k && (flat[k - 1][1] - t) * (q[1] - t) <= 0),
            [t0, t1] = [flat[i - 1][1], flat[i][1]];
          return lengths[i - 1] + ((t - t0) / (t1 - t0)) * (lengths[i] - lengths[i - 1]);
        }).sort((p, q) => p - q);
      return { pts, at: lengths, enter, leave };
    };
    // Along the street, away from the junction.
    const away = node ? Math.sign((x - node.x) * ux + (z - node.z) * uz) || 1 : 0,
      count = 1 + Math.round(noise(x, z) * (each - 1)),
      lanes = lanesOver(deep);
    for (let k = 0; k < count; k++) {
      const n = noise(x / METRES + k, z / METRES - k),
        lane = k % lanes,
        r = BESIDE * (lane + 0.5);
      /** The pavement on one side, for who goes to its end and who comes from there, as [[s, t] …] from the crossing. */
      const leg = (side) => {
        const way = away || (part(n * 17 + side * 0.31) < 0.5 ? -1 : 1),
          most = 8 + 34 * part(n * 23 + side * 0.17),
          [go, come] = [1, -1].map((to) => side * out + (to * way * BESIDE) / 2);
        let far = 0;
        while (far < most && [go, come].every((t) => free(way * (far + 1), t))) far += 1;
        if (far < most) far -= 0.7 * k; // not all of them turn around before the same wall
        if (far < r + 1.5) return { go: [[-side * r, side * out], [side * r, side * out]], come: [[side * r, side * out]] };
        return { go: [[-side * r, go], [way * far, go], [way * far, come]], come: [[side * r, come], [way * far, come]] };
      };
      const [near, there] = [leg(-1), leg(1)];
      routes.push({
        ...lay([...near.come.toReversed(), ...there.go]), home: lay([...there.come.toReversed(), ...near.go]),
        zebra, start: -half, back: 0.35 + 0.65 * part(n * 29), look: n,
        haste: 0.85 + 0.35 * noise(x + lane, z - lane), // who shares a lane is as fast
      });
    }
  }
  return routes;
}

/**
 * The piece of a bridge whose carriageway or pavement a place lies on, or null. Most places are beyond the
 * ends of the pieces beside a bend or right between two of them, so the closest one counts.
 */
export function deckBelow(index, x, z) {
  let best = null;
  for (const hit of index.near(x, z, index.across)) {
    const { seg, foot } = hit;
    if (seg.deck && seg.road.walks && foot.d * METRES < seg.w / 2 + pavementOf(seg) && !(best?.foot.d <= foot.d)) best = hit;
  }
  if (!best) return null;
  const { seg } = best,
    t = (x - seg.a[0]) * seg.ux + (z - seg.a[1]) * seg.uz,
    past = 0.02 / METRES;
  // Before its first piece and after its last one the ground begins.
  return (t < -past && seg === seg.line[0]) || (t > seg.l + past && seg === seg.line.at(-1)) ? null : seg;
}

/**
 * The traffic of a town. `night` is a uniform, `person` and `clothes` are the figure and the
 * material of street-people.js. Those close by are drawn as `finePerson`, if there is one.
 *
 * Where people walk takes longer to find out than all else here, and the first picture of a town does not
 * need it. So nobody is there until populate() has run, nor can anything ask before who `strolled` by.
 */
export function createMovingTown(map, { ground, occupied, vacant, bounds, compact, night, person, finePerson = null, clothes }) {
  const index = indexOf(map, ground, occupied),
    standing = footingOf(index, ground, bounds),
    { zebras, signals, stops } = crossingsOf(index),
    limits = MOST[compact ? "compact" : "desktop"];
  const net = planNet(map, { ground, bounds, signals: signals.map(({ node }) => node), zebras, stops }),
    routes = planRoutes(net, index, standing, limits.each),
    traffic = createTraffic(net, { spacing: limits.spacing, most: limits.cars, routes, warm: false });
  const group = new T.Group(),
    m = new T.Matrix4(),
    at = [0, 0, 0, 0, 0, 0, 0];

  const material = vehicleMaterial(night),
    shapes = { car: [mark(carShape()), mark(carShape(true))], van: [vehicleShape("van")], bus: [vehicleShape("bus")], minibus: [vehicleShape("minibus")] },
    fleets = [];
  if (hongKong) shapes.taxi = [mark(carShape(false, true)), mark(carShape(true, true))];
  const fleetOf = (car) => hongKong && car.type === "car" && car.id % 4 === 0 ? "taxi" : car.type;
  for (const key of Object.keys(shapes)) {
    const cars = traffic.cars.filter((car) => fleetOf(car) === key);
    const taxi = key === "taxi", type = taxi ? "car" : key;
    if (!cars.length) continue;
    const mesh = new T.InstancedMesh(shapes[key].at(-1), material, cars.length),
      hatch = new T.InstancedBufferAttribute(new Float32Array(cars.length), 1);
    for (const shape of shapes[key]) shape.setAttribute("hatch", hatch);
    for (let i = 0; i < cars.length; i++) mesh.setColorAt(i, WHITE);
    mesh.receiveShadow = true; // it casts its own, see soft-shade.js
    fleets.push({ type, key, taxi, cars, mesh, hatch, born: cars.map(() => 0) });
    group.add(mesh);
  }
  const total = traffic.cars.length;
  const beams = new T.InstancedMesh(
    beamShape(),
    new T.MeshBasicMaterial({ vertexColors: true, blending: T.AdditiveBlending, transparent: true, opacity: 0.26, depthWrite: false, side: T.DoubleSide }),
    Math.max(1, total),
  );
  beams.count = total;
  const spots = new T.BufferGeometry(), // what is left of the lamps from afar
    spotAt = new T.Float32BufferAttribute(new Float32Array(total * 6), 3);
  spots.setAttribute("position", spotAt);
  spots.setAttribute("color", new T.Float32BufferAttribute(traffic.cars.flatMap(() => [...HEAD, ...TAIL]), 3));
  const lamps = new T.Points(spots, new T.PointsMaterial({
    size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false,
  }));
  group.add(beams, lamps);

  let ways, passing, // of those who stroll
    passers = [],
    dresses = [],
    heights = [],
    aside = [],
    walkers = null,
    closeBy = null, // the first ones of it are drawn, who are in `shown`
    shown = [];
  /** Finds out who walks where and brings them, in steps. */
  function* populate() {
    yield* traffic.settling;
    ways = yield* waySteps(map, { index, stops, moving: net.roads, occupied, vacant, bounds });
    passing = placesOf(ways);
    yield;
    // Those on a bridge stand on its pavement.
    const level = (x, z) => {
        const deck = deckBelow(index, x, z);
        return deck ? index.surface(deck, x, z) + RISE * VERTICAL : standing(x, z);
      },
      strolls = planStrolls(ways, level, compact);
    yield;
    passers = [...traffic.walkers, ...strolls];
    const crowd = passers.map(({ look }) => ({ x: 0, z: 0, y: 0, ux: 1, uz: 0, look, sunny: true }));
    dresses = dress(crowd);
    heights = passers.map(heightOf);
    aside = passers.map(() => [0, 0]);
    walkers = crowdMesh(crowd, person, clothes);
    closeBy = finePerson && crowdMesh(crowd, finePerson, clothes);
    for (const mesh of [walkers, closeBy]) if (mesh) {
      mesh.frustumCulled = false; // all over the town
      mesh.visible = false; // until update() has put them in their places
      group.add(mesh);
    }
    Object.assign(group.userData, { ways, strolls });
  }
  // The points of the ways over the crossings, at most 0.8 m apart, by cells of 4 m.
  const steps = indexPlaces(routes.flatMap(({ pts, home }) => [...pts, ...home.pts]), 4, (q) => q);
  Object.assign(group.userData, { routes, traffic });
  let asideAt = null; // the second for which these are

  // The lamps that are lit, one for each head.
  const heads = [];
  for (const { node: [x, z], arms } of signals) {
    const node = net.junctions.find((o) => o.signal && Math.hypot(x * METRES - o.x, z * METRES - o.z) < 12);
    for (const spot of arms) {
      if (heads.some(({ spot: o }) => Math.hypot(o.x - spot.x, o.z - spot.z) * METRES < 6 && o.ax * spot.ax + o.az * spot.az > 0.8)) continue;
      const arm = node?.arms.reduce((a, b) => (b.ux * spot.ax + b.uz * spot.az > a.ux * spot.ax + a.uz * spot.az ? b : a)),
        foot = spot.seg.deck ? index.surface(spot.seg, spot.x, spot.z) : standing(spot.x, spot.z);
      heads.push({ spot, node, phase: arm?.phase, out: !node && net.roads.has(spot.seg.road), base: Math.max(foot, index.surface(spot.seg, ...spot.lane)), ...lampsOfLight(spot), shown: null });
    }
  }
  const lit = new T.InstancedMesh(new T.CircleGeometry(1, 10), new T.MeshBasicMaterial({ toneMapped: false }), Math.max(1, heads.length));
  lit.count = heads.length;
  group.add(lit);
  for (const mesh of [...fleets.map((o) => o.mesh), beams, lamps, lit]) mesh.frustumCulled = false; // all over the town

  function drawLights() {
    heads.forEach((head, i) => {
      const { spot: { x, z, ax, az, rx, rz }, node, phase, out: off, base, low, high, half } = head,
        // Where cars drive but no junction is left, nobody heeds them.
        tone = node ? traffic.lightOf(node, phase) : off ? "amber" : greenLight(head.spot) ? "green" : "red";
      if (tone === head.shown) return;
      head.shown = tone;
      const t = head[tone],
        out = 0.45, // before the dark lamps
        tall = ((high - low) / 2) * VERTICAL,
        k = half / METRES;
      m.set(
        rx * k, 0, ax, x + (-rx * t + ax * out) / METRES,
        0, tall, 0, base + ((low + high) / 2) * VERTICAL,
        rz * k, 0, az, z + (-rz * t + az * out) / METRES,
        0, 0, 0, 1,
      );
      lit.setMatrixAt(i, m);
      lit.setColorAt(i, LIGHT[tone]);
      lit.instanceMatrix.needsUpdate = lit.instanceColor.needsUpdate = true;
    });
  }
  function drawCars() {
    let n = 0;
    for (const { type, taxi, cars, mesh, hatch, born } of fleets) {
      const paints = PAINTS[type],
        tall = type === "car" ? TALL : VERTICAL,
        nose = type === "car" && NOSE ? NOSE * SIZE.car : (LENGTHS[type] / 2) * 0.96;
      cars.forEach((car, i) => {
        if (car.path) traffic.place(car, at);
        else at[6] = 0; // it waits outside for a gap
        const [x, z, y, ux, uz, slope, size] = at,
          k = (size * SIZE[type]) / METRES,
          rise = slope * METRES;
        m.set(
          ux * k, 0, -uz * k, x / METRES,
          rise * k, size * SIZE[type] * tall, 0, y,
          uz * k, 0, ux * k, z / METRES,
          0, 0, 0, 1,
        );
        mesh.setMatrixAt(i, m);
        if (born[i] !== car.born) {
          born[i] = car.born;
          mesh.setColorAt(i, taxi ? TAXI_RED : type === "car" && car.look > 0.4 ? paintOf(car.look * 7) : paints[Math.floor(part(car.look * 11) * paints.length)]);
          mesh.instanceColor.needsUpdate = hatch.needsUpdate = true;
          hatch.setX(i, !taxi && type === "car" && part(car.look * 29) < 0.5 ? 1 : 0);
        }
        if (night.value) {
          // The beam starts at the nose.
          const e = m.elements,
            by = nose / SIZE[type],
            deep = size < 0.3 ? 9 : 0; // the lamps of who has left the town, as points do not shrink
          for (const [j, s] of [by, -by].entries()) spotAt.setXYZ(2 * n + j, e[12] + e[0] * s, e[13] + e[1] * s + 0.75 * VERTICAL * size - deep, e[14] + e[2] * s);
          e[12] += e[0] * by;
          e[13] += e[1] * by;
          e[14] += e[2] * by;
          beams.setMatrixAt(n, m);
        }
        n++;
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (night.value) beams.instanceMatrix.needsUpdate = spotAt.needsUpdate = true;
  }
  /** Tells who is close enough for the finer shape, in a view that is `width` units wide. */
  function closeTo(camera, width) {
    const [, , , , , , , , ax, ay, az, , cx, cy, cz] = camera.matrixWorld.elements,
      flat = camera.isOrthographicCamera,
      reach = flat ? 0.75 * width : FINE_NEAR; // nobody beyond the first one is in the view
    return (x, y, z) => {
      const [dx, dy, dz] = [x - cx, y - cy, z - cz],
        along = flat ? dx * ax + dy * ay + dz * az : 0;
      return dx * dx + dy * dy + dz * dz - along * along < reach * reach;
    };
  }
  function drawWalkers(time, close) {
    if (closeBy) closeBy.visible = false;
    if (!walkers?.visible) return;
    const { stride } = walkers.geometry.attributes,
      now = [],
      others = [],
      passed = asideAt === null ? 9 : Math.abs(time - asideAt);
    let cells = null;
    asideAt = time;
    passers.forEach((o, i) => {
      const [x, z, y, ux, uz, gone] = o.path ? strollAt(o, time, at) : traffic.placeWalker(o, at),
        tall = heights[i],
        k = tall / METRES,
        walked = o.path ? gone : o.walks ? o.walked : null,
        turn = (4.4 * walked) / tall,
        [apart, back] = walked === null ? [REST, 0] : [Math.cos(turn), Math.sin(turn)];
      // The walkers of the crossings come first in this list, and those who stroll step aside for them.
      let [u, v] = [x, z];
      if (!o.path) {
        if (passed) others.push([x, z, ux, uz, walked === null ? 0 : 1.3]);
      } else {
        // Nothing to find out if only the view has moved.
        if (passed) easeAside(aside[i], yieldTo((cells ??= gather(others)), x, z, ux, uz, o.pace, (right) => roomBeside(o, at, right)), passed);
        u += aside[i][0];
        v += aside[i][1];
      }
      m.set(
        ux * k, 0, -uz * k, u / METRES,
        0, tall * VERTICAL, 0, y,
        uz * k, 0, ux * k, v / METRES,
        0, 0, 0, 1,
      );
      if (close?.(x / METRES, y, z / METRES)) {
        const n = now.push(i) - 1;
        closeBy.setMatrixAt(n, m);
        closeBy.geometry.attributes.stride.setXY(n, apart, back);
        for (const j of [0, 2, 5, 8, 10]) m.elements[j] *= HIDDEN;
      }
      walkers.setMatrixAt(i, m);
      stride.setXY(i, apart, back);
    });
    walkers.instanceMatrix.needsUpdate = stride.needsUpdate = true;
    if (!closeBy) return;
    closeBy.count = now.length;
    closeBy.visible = now.length > 0;
    const { stride: strides, wears } = closeBy.geometry.attributes;
    closeBy.instanceMatrix.needsUpdate = strides.needsUpdate = true;
    if (now.length === shown.length && now.every((i, n) => i === shown[n])) return;
    now.forEach((i, n) => {
      closeBy.setColorAt(n, topOf(dresses[i]));
      wears.setXYZW(n, ...wearsOf(dresses[i]));
    });
    closeBy.instanceColor.needsUpdate = wears.needsUpdate = true;
    shown = now;
  }

  const view = new T.Matrix4(); // the last one in which somebody was close
  let last = null,
    was = null,
    span = 0,
    stale = true;
  return {
    group, net, traffic, populate,
    /** Whether anybody walks over the crossing at a place. */
    busy: (x, z) => traffic.walkers.some(({ zebra: o }) => Math.hypot(o.x - x * METRES, o.z - z * METRES) < 1),
    /** Whether somebody who walks comes within some metres of a place. */
    strolled: (x, z, metres) =>
      passing(x * METRES, z * METRES, 3.2, ({ x: a, z: b, way, i }) => {
        const [dx, dz] = [x * METRES - a, z * METRES - b],
          [p, q] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i + 1)]],
          right = dz * (q[0] - p[0]) > dx * (q[1] - p[1]),
          // They also come by between two points of their way.
          off = Math.min(...[p, q].map(([u, v]) => {
            const [ex, ez] = [u - a, v - b],
              t = Math.max(0, Math.min(1, (dx * ex + dz * ez) / (ex * ex + ez * ez || 1)));
            return Math.hypot(dx - ex * t, dz - ez * t);
          }));
        return off < metres + 0.35 + 0.62 * way[i][right ? 2 : 3]; // where two walk side by side
      }),
    /** Whether somebody on the way over a crossing comes within some metres of a place, 3 at most. */
    stepped(x, z, metres) {
      const [u, v] = [x * METRES, z * METRES],
        reach = metres + 0.45;
      return steps(u, v).some(([a, b]) => Math.hypot(a - u, b - v) < reach);
    },
    /** Where people come by in a box, to be kept free, as `posts` of placePeople(). */
    postsIn: ([x, z, wide, deep]) =>
      [...traffic.walkers.flatMap(({ pts, home }) => [[pts, 0.1], [home.pts, 0.1]]), ...ways.map((way) => [way, 0.55])].flatMap(([pts, least]) =>
        pts.flatMap(([a, b, right = 0, left = 0], i) => {
          const [u, v] = [a / METRES, b / METRES];
          return i % 2 || u < x || u > x + wide || v < z || v > z + deep ? [] : [{ x: u, z: v, y: 0, ex: 1, ez: 0, along: 0, across: 0, radius: least + 0.62 * Math.max(right, left) }];
        })),
    /**
     * Brings the town to the second `elapsed`. The view is `width` units wide, `near` are the
     * widths in which people, the `fine` ones and the finer cars are seen, and `guest` is who walks there, in units.
     */
    update(elapsed, width, { people, fine = 0, detail }, guest = null, camera = null) {
      if (walkers && walkers.visible !== width < people) {
        walkers.visible = width < people;
        stale = true;
      }
      for (const { key, mesh } of fleets) {
        const shape = shapes[key][width < detail ? 0 : shapes[key].length - 1];
        if (mesh.geometry !== shape) mesh.geometry = shape;
      }
      if (was !== night.value) {
        was = night.value;
        beams.visible = lamps.visible = Boolean(was);
        stale = true;
      }
      const close = closeBy && camera && width < fine ? closeTo(camera, width) : null,
        looked = close ? !view.equals(camera.matrixWorld) || width !== span : shown.length > 0;
      if (close) view.copy(camera.matrixWorld);
      span = width;
      if (!traffic.settled) {
        // The first picture of the whole town does without its cars, and shows sooner. Their lamps by night are not left out.
        if (!night.value && camera?.isOrthographicCamera) return;
        for (const _ of traffic.settling);
      }
      // Three.js sorts what it draws by the middle of a mesh, which it has found out before the cars were in their places.
      if (last === null) for (const mesh of [...fleets.map((o) => o.mesh), beams, lit]) mesh.boundingSphere = null;
      traffic.guest = guest && [guest.x * METRES, guest.z * METRES];
      const moved = last !== null && elapsed > last && traffic.advance(elapsed - last);
      if (!stale && elapsed === last && !moved) {
        if (looked) drawWalkers(elapsed, close);
        return;
      }
      last = elapsed;
      stale = false;
      drawCars();
      drawWalkers(elapsed, close);
      drawLights();
    },
  };
}
