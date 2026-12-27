// The trains of a town. They come from both ends in turn, call at the station, and leave over the other
// edge of the map. All of it follows from the clock alone, so a town that is paused keeps its trains.

import * as T from "three";
import { drawCarriage, drawEngine } from "./european-trains.js";
import { european } from "./theme.js";
import { CONTACT } from "./rail-tracks.js";
import { sunReach } from "./soft-shade.js";

const CARS = 3,
  CAR = 19, // metres
  GAP = 0.6,
  HALF = 1.45, // of its width
  TALL = 4.2,
  RISE = 0.16; // of the heads of the rails above the ground
export const TRAIN = CARS * CAR + (CARS - 1) * GAP;
const SPEED = 15, // metres a second
  PULL = 1.1, // as it leaves, and as it brakes
  HALT = 9, // seconds at a platform
  REST = 9, // seconds between a train that has gone and the one that comes the other way
  NEAR = 12, // metres from a line to its station
  BESIDE = 9; // metres between two tracks of one line
const PLAIN = -1,
  LIT = -3; // codes of buildingMaterial() in region.js

const tone = (hex) => new T.Color(hex);
const C = {
  body: tone("#ece7da"), band: [tone("#2f6f73"), tone("#b4553f")], roof: tone("#a4adad"), glass: tone("#3d525c"), frame: tone("#2c3438"),
  under: tone("#33373a"), door: tone("#d3d2c8"), gear: tone("#8f999a"), lamp: tone("#fff3d2"), tail: tone("#d8503c"),
};

/** A line in metres with the length up to each of its points. */
export function measured(p, unit) {
  const long = [0];
  for (let i = 1; i < p.length; i++) long.push(long[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) * unit);
  return { p, long, length: long.at(-1) };
}
/** The point `s` metres along a line, which goes on straight beyond both of its ends, and its direction. */
export function pointAt({ p, long }, s, unit) {
  let i = 1;
  while (i < p.length - 1 && long[i] < s) i++;
  const [a, b] = [p[i - 1], p[i]],
    l = long[i] - long[i - 1],
    [ux, uz] = [((b[0] - a[0]) * unit) / l, ((b[1] - a[1]) * unit) / l];
  return { x: a[0] + (ux * (s - long[i - 1])) / unit, z: a[1] + (uz * (s - long[i - 1])) / unit, ux, uz };
}
/** The metres along a line of the point next to x, z, and how far that is. */
function nextTo({ p, long }, [x, z], unit) {
  let best = { off: Infinity };
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]],
      [dx, dz] = [b[0] - a[0], b[1] - a[1]],
      t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
      off = Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z) * unit;
    if (off < best.off) best = { off, s: long[i - 1] + t * (long[i] - long[i - 1]), aside: (dx * (z - a[1]) - dz * (x - a[0])) };
  }
  return best;
}

/** Whole tracks from the pieces that bridges have cut them into. */
export function joinTracks(roads) {
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-3,
    left = roads.filter(({ kind }) => kind === "rail").map(({ p }) => p.filter((q, i) => !i || !near(q, p[i - 1]))).filter((p) => p.length > 1),
    whole = [];
  while (left.length) {
    let line = left.shift();
    for (let i = 0; i < left.length; i++) {
      const o = left[i],
        back = [...o].reverse(),
        joined = near(line.at(-1), o[0]) ? [...line, ...o.slice(1)] : near(line.at(-1), back[0]) ? [...line, ...back.slice(1)]
          : near(line[0], o.at(-1)) ? [...o, ...line.slice(1)] : near(line[0], back.at(-1)) ? [...back, ...line.slice(1)] : null;
      if (!joined) continue;
      line = joined;
      left.splice(i, 1);
      i = -1; // one that did not fit before may do so now
    }
    whole.push({ p: line });
  }
  return whole;
}
/** The height of the tracks at a place: that of the ground, or of the bridge among `decks` that carries them there. */
export const heightOfTracks = (decks, ground, unit) => (x, z) => {
  for (const { road: { p, w }, levels } of decks) {
    let best = { off: w / 2 + 0.5 };
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]],
        [dx, dz] = [b[0] - a[0], b[1] - a[1]],
        on = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1);
      // On the outside of a bend a place may lie beside no part of the line, and still on the bridge.
      const t = Math.max(0, Math.min(1, on)),
        off = Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z) * unit;
      if (off < best.off) best = { off, past: (i === 1 && on < 0) || (i === p.length - 1 && on > 1), y: levels[i - 1] + t * (levels[i] - levels[i - 1]) };
    }
    if (best.y !== undefined && !best.past) return best.y; // and neither before the bridge nor behind it
  }
  return ground(x, z);
};

/** How far a train has come `t` seconds after it set out for `length` metres, with a halt at `stop` metres, if any. */
export function travelled(t, length, stop = null) {
  if (stop === null) return Math.min(length, t * SPEED);
  const brake = SPEED ** 2 / (2 * PULL),
    slow = SPEED / PULL,
    before = Math.max(0, (stop - brake) / SPEED);
  if (t < before) return t * SPEED;
  if (t < before + slow) return stop - 0.5 * PULL * (before + slow - t) ** 2;
  const left = t - before - slow - HALT;
  if (left < 0) return stop;
  return Math.min(length, stop + (left < slow ? 0.5 * PULL * left ** 2 : brake + (left - slow) * SPEED));
}
const lasts = (length, stop) => (stop === null ? length / SPEED : Math.max(0, (stop - SPEED ** 2 / (2 * PULL)) / SPEED) + (2 * SPEED) / PULL + HALT + Math.max(0, length - stop - SPEED ** 2 / (2 * PULL)) / SPEED);

/**
 * Pure. The services of a town, as { track, way, stop, length, from, lasts, cycle }: `way` is 1 along the track and -1
 * against it, `stop` the metres that its head has run when it stands at the station, and `from` the second of
 * every `cycle` at which it sets out. Trains keep to the left, where a line has two tracks.
 */
export function planTrains(rails, stations, unit) {
  const lines = [];
  for (const { p } of rails) {
    if (p.length < 2) continue;
    // Tracks may be drawn from either end.
    const flat = Math.abs(p.at(-1)[0] - p[0][0]) >= Math.abs(p.at(-1)[1] - p[0][1]) ? 0 : 1,
      track = measured(p.at(-1)[flat] < p[0][flat] ? [...p].reverse() : p, unit);
    if (track.length < 2 * TRAIN) continue;
    const middle = pointAt(track, track.length / 2, unit),
      line = lines.find(([first]) => nextTo(first, [middle.x, middle.z], unit).off < BESIDE);
    if (line) line.push(track);
    else lines.push([track]);
  }
  return lines.flatMap((tracks) => {
    const [first, second = first] = tracks,
      middle = pointAt(second, second.length / 2, unit),
      // Beside the first track, seen along it, z grows to the right.
      other = nextTo(first, [middle.x, middle.z], unit).aside < 0,
      own = (way) => (second === first ? first : (way > 0) === other ? second : first);
    const services = [1, -1].map((way) => {
      const track = own(way),
        length = track.length + TRAIN,
        at = stations.map(({ x, z }) => nextTo(track, [x, z], unit)).filter(({ off }) => off < NEAR).sort((a, b) => a.off - b.off)[0],
        stop = at ? (way > 0 ? at.s : track.length - at.s) + TRAIN / 2 : null;
      return { track, way, stop, length, lasts: lasts(length, stop) };
    });
    const cycle = services.reduce((sum, o) => sum + o.lasts + REST, 0);
    // The town opens with a train on its way to the station.
    return services.map((o, i) => ({ ...o, from: i ? services[0].lasts + REST : 0, cycle }));
  });
}
/** The metres that the head of a train has run at a second, or null while it is not in the town. */
export function headAt({ from, cycle, lasts: time, length, stop }, elapsed) {
  const t = (((elapsed + 12 - from) % cycle) + cycle) % cycle;
  return t < time ? travelled(t, length, stop) : null;
}

/** One car in metres: along it, across it and above the rails. `ends` tells which of its ends has a cab: -1, 0 or 1. */
function drawCar(batch, cab, band) {
  const half = CAR / 2,
    face = (list, n, color, code = PLAIN) => {
      const k = list.map(([s, h, t]) => batch.push(s, h, t, ...n, color, 0, 0, code))[0];
      batch.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
  /** A box whose ends may lean: `a` and `b` are its ends below, and above where they differ. */
  const box = (a, b, w, h0, h1, color, { code = PLAIN, lid = color, a1 = a, b1 = b, w1 = w } = {}) => {
    face([[a, h0, w], [b, h0, w], [b1, h1, w1], [a1, h1, w1]], [0, w - w1, 1], color, code);
    face([[b, h0, -w], [a, h0, -w], [a1, h1, -w1], [b1, h1, -w1]], [0, w - w1, -1], color, code);
    face([[b, h0, w], [b, h0, -w], [b1, h1, -w1], [b1, h1, w1]], [1, (b - b1) / 3, 0], color, code);
    face([[a, h0, -w], [a, h0, w], [a1, h1, w1], [a1, h1, -w1]], [-1, (a1 - a) / 3, 0], color, code);
    face([[a1, h1, w1], [b1, h1, w1], [b1, h1, -w1], [a1, h1, -w1]], [0, 1, 0], lid);
  };
  const nose = (h) => (h < 1.9 ? 0 : (h - 1.9) * 0.75), // the cab leans back above its lamps
    end = (way, h) => way * (half - (cab === way ? nose(h) : 0)),
    layer = (w, h0, h1, color, more) => box(end(-1, h0), end(1, h0), w, h0, h1, color, { a1: end(-1, h1), b1: end(1, h1), ...more });
  // Wheels and tanks are one dark band, with the frames of the wheels before it.
  box(-half + 0.5, half - 0.5, HALF - 0.35, 0, 0.8, C.under);
  for (const s of [-6.4, 6.4]) box(s - 1.6, s + 1.6, HALF - 0.12, 0.12, 0.62, C.frame);
  layer(HALF, 0.8, 1.25, band);
  layer(HALF, 1.25, 1.9, C.body);
  layer(HALF, 1.9, 2.95, C.body);
  layer(HALF, 2.95, 3.4, C.body);
  layer(HALF, 3.4, TALL - 0.3, band, { lid: C.roof, w1: HALF - 0.35 });
  box(end(-1, TALL), end(1, TALL), HALF - 0.4, TALL - 0.3, TALL, C.roof, { w1: HALF - 0.8 });
  for (const s of [-4.6, 3.2]) box(s, s + 2.6, 0.75, TALL, TALL + 0.3, C.gear);
  // The car in the middle reaches up to the wire of catenary.js.
  if (!cab) {
    const wire = CONTACT - RISE;
    box(-0.9, 1, 0.6, TALL, TALL + 0.18, C.frame);
    box(0.62, 0.78, 0.3, TALL + 0.18, TALL + 0.55, C.frame, { a1: -0.82, b1: -0.66, w1: 0.16 });
    box(-0.82, -0.66, 0.16, TALL + 0.55, wire - 0.06, C.frame, { a1: 0.3, b1: 0.42, w1: 0.34 });
    box(0.2, 0.52, 0.85, wire - 0.07, wire, C.gear);
  }
  // Windows between two pairs of doors.
  const pane = (s0, s1, h0, h1, out, color, code) => {
    for (const way of [1, -1]) face((way > 0 ? [[s0, h0], [s1, h0], [s1, h1], [s0, h1]] : [[s1, h0], [s0, h0], [s0, h1], [s1, h1]]).map(([s, h]) => [s, h, way * (HALF + out)]), [0, 0, way], color, code);
  };
  for (let i = 0; i < 5; i++) pane(-4.3 + i * 1.76, -4.3 + i * 1.76 + 1.5, 2, 2.9, 0.02, C.glass, LIT);
  for (const s of [-6.3, 6.3]) {
    pane(s - 0.75, s + 0.75, 0.9, 3.1, 0.02, C.door);
    for (const k of [-0.38, 0.38]) pane(s + k - 0.26, s + k + 0.26, 1.9, 2.85, 0.04, C.glass, LIT);
  }
  if (!cab) return;
  const front = (h0, h1, t0, t1, color, code) => {
    const at = (h) => end(cab, h) + cab * 0.03,
      list = [[at(h0), h0, t1], [at(h0), h0, t0], [at(h1), h1, t0], [at(h1), h1, t1]];
    face(cab > 0 ? list : [list[1], list[0], list[3], list[2]], [cab, h1 > 2 ? 0.45 : 0, 0], color, code);
  };
  front(2, 3.25, -1.2, 1.2, C.glass);
  return front;
}

/** The trains of a town. `level(x, z)` is the height of the rails and `newBatch` makes an empty batch of region.js. */
export function createTrains(rails, stations, { unit, vertical, bounds, level, newBatch, material, darkness }) {
  const services = planTrains(rails, stations, unit),
    [x0, x1, z0, z1] = bounds,
    group = new T.Group(),
    trains = [];
  group.name = "trains";
  for (const [k, service] of services.entries()) {
    const cars = Array.from({ length: CARS }, (_, i) => {
      const batch = newBatch(),
        // The first car leads.
        front = european ? (i ? drawCarriage(batch, k, i === CARS - 1) : drawEngine(batch)) : drawCar(batch, i === 0 ? 1 : i === CARS - 1 ? -1 : 0, C.band[k % C.band.length]);
      if (front) for (const t of [-0.95, 0.95]) front(1.35, 1.7, t - 0.24, t + 0.24, i ? C.tail : C.lamp, LIT);
      const own = Float32Array.from(batch.position), // in metres
        mesh = batch.mesh(material);
      mesh.castShadow = false; // the shadows of the town stand still
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      return { mesh, own };
    });
    const steps = 24, // short ones, as a bridge is arched
      shape = new T.BufferGeometry();
    shape.setAttribute("position", new T.BufferAttribute(new Float32Array((steps + 1) * 6), 3));
    shape.setIndex(Array.from({ length: steps }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2]).flat());
    const shade = new T.Mesh(shape, new T.MeshBasicMaterial({ color: "#1c2733", transparent: true, depthWrite: false, side: T.DoubleSide }));
    shade.frustumCulled = false;
    shade.renderOrder = 1;
    group.add(shade);
    trains.push({ service, cars, shade, steps });
  }
  /** The metres along a line through x, z that lie in the town, as [from, to]. */
  function within(x, z, ux, uz) {
    let [low, high] = [-Infinity, Infinity];
    for (const [at, u, a, b] of [[x, ux, x0, x1], [z, uz, z0, z1]]) {
      if (Math.abs(u) < 1e-6) continue;
      const ends = [((a - at) * unit) / u, ((b - at) * unit) / u].sort((p, q) => p - q);
      low = Math.max(low, ends[0]);
      high = Math.min(high, ends[1]);
    }
    return [low, high];
  }
  function place({ mesh, own }, { track, way }, s) {
    const at = (d) => pointAt(track, way > 0 ? s + d : track.length - s - d, unit),
      // It rests on its wheels, so it cuts the corners of a bend a little.
      [a, b] = [at(-6.4), at(6.4)],
      [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2],
      l = Math.hypot(b.x - a.x, b.z - a.z),
      [ux, uz] = [(b.x - a.x) / l, (b.z - a.z) / l],
      inTown = (q) => [Math.max(x0, Math.min(x1, q.x)), Math.max(z0, Math.min(z1, q.z))],
      [ya, yb] = [a, b].map((q) => level(...inTown(q)) + RISE * vertical),
      { position } = mesh.geometry.attributes;
    // Only a car at the edge of the map has anything to cut.
    const inside = Math.min(x - x0, x1 - x, z - z0, z1 - z) * unit > CAR / 2 + HALF + 1;
    mesh.visible = inside;
    for (let i = 0; i < own.length; i += 3) {
      const t = own[i + 2],
        px = x - (uz * t) / unit,
        pz = z + (ux * t) / unit;
      let d = own[i];
      if (!inside) {
        // What has not come in yet lies flat on the edge, as if cut like the ground.
        const [low, high] = within(px, pz, ux, uz);
        d = Math.max(low, Math.min(high, d));
        if (d === own[i]) mesh.visible = true;
      }
      position.setXYZ(i / 3, px + (ux * d) / unit, ya + ((yb - ya) * (d + 6.4)) / 12.8 + own[i + 1] * vertical, pz + (uz * d) / unit);
    }
    position.needsUpdate = true;
    // The light on it follows from its normals, which were drawn for a car along x.
    turn(mesh, ux, uz);
  }
  function turn(mesh, ux, uz) {
    const { normal } = mesh.geometry.attributes;
    mesh.userData.normals ??= Float32Array.from({ length: normal.count * 3 }, (_, i) => normal.getComponent(Math.floor(i / 3), i % 3));
    const own = mesh.userData.normals;
    if (Math.abs((mesh.userData.ux ?? 9) - ux) + Math.abs((mesh.userData.uz ?? 9) - uz) < 1e-3) return;
    Object.assign(mesh.userData, { ux, uz });
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, own[3 * i] * ux - own[3 * i + 2] * uz, own[3 * i + 1], own[3 * i] * uz + own[3 * i + 2] * ux);
    normal.needsUpdate = true;
  }
  function cast({ shade, steps }, { track, way }, head) {
    const { position } = shade.geometry.attributes,
      { x: sx, y: sz } = sunReach.value,
      tall = TALL * vertical * unit; // as it is drawn
    shade.material.opacity = 0.42 * (1 - darkness.value);
    shade.visible = shade.material.opacity > 0.02;
    for (let i = 0; i <= steps; i++) {
      const s = head - (i / steps) * TRAIN,
        { x, z, ux, uz } = pointAt(track, way > 0 ? s : track.length - s, unit),
        side = Math.sign(sx * -uz + sz * ux) || 1;
      for (const [k, [off, far]] of [[-side, 0], [side, 1]].entries()) {
        const px = Math.max(x0, Math.min(x1, x + (-uz * off * HALF + sx * tall * far) / unit)),
          pz = Math.max(z0, Math.min(z1, z + (ux * off * HALF + sz * tall * far) / unit));
        position.setXYZ(2 * i + k, px, level(px, pz) + 0.3 * vertical, pz);
      }
    }
    position.needsUpdate = true;
  }
  let last = null;
  return {
    group, services,
    /** Brings the trains to where they are at the second `elapsed`. */
    update(elapsed) {
      if (elapsed === last) return;
      last = elapsed;
      for (const train of trains) {
        const head = headAt(train.service, elapsed);
        for (const [i, car] of train.cars.entries()) {
          if (head === null) car.mesh.visible = false;
          else place(car, train.service, head - CAR / 2 - i * (CAR + GAP));
        }
        train.shade.visible = false;
        if (head !== null) cast(train, train.service, head);
      }
    },
  };
}
