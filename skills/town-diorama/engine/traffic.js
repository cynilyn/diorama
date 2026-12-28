import { HOLD, placeOn } from "./traffic-net.js";

// Cars that drive on the net of traffic-net.js and people who walk over its crossings. Everybody
// looks ahead: at the car before, the lights, who else is on the junction, and who is on the zebra
// crossing. All of it is invented, but always the same, as time goes on in equal steps from the same
// start. Metres and seconds throughout.

export const TICK = 1 / 20; // seconds of a step
const WARM = 50, // seconds that have passed before anybody looks
  MOST = 0.25; // seconds that one frame may bring it on
const GREEN = 15,
  AMBER = 2.5,
  CLEAR = 2, // while all wait
  HALF = GREEN + AMBER + CLEAR; // of a round of the lights
const SPEED = 9,
  SLOW = 4.6, // in a bend
  PULL = 1.7,
  BRAKE = 2.6,
  HARD = 6, // brakes that nobody chooses
  SPACE = 1.7, // metres between two cars that stand
  AHEAD = 1.1, // seconds to the car before
  LOOK = 60; // metres
const PATIENCE = 6, // seconds before the others let somebody go first
  DETOUR = 3; // and before somebody whose way is full takes another one
// Metres from the middle of a lane from which a walker lets a car pass that has begun to cross. Closer
// than that the car waits. Were it not the same place for both, they would wait for each other.
const BESIDE = 1.2;
const NEAR = 1.6; // and from which a walker stops for one that stands there
const PACE = 1.35, // of a walker
  FOLLOW = 0.6; // metres from one to the next in a lane
/** Lengths of the kinds of vehicles, and how common they are. */
export const LENGTHS = { car: 4.9, van: 5.8, bus: 9.6, minibus: 7 };
const NARROW = 9; // metres of a street below which the buses that call there are small ones
const isBus = (type) => type === "bus" || type === "minibus";
const busOf = ({ road }) => (road.w < NARROW ? "minibus" : "bus");
const DWELL = [6, 5]; // seconds at a bus stop, at least and what may come to that
const FADE = 6; // metres from the edge of the town within which a car comes and goes

/** Numbers from 0 to 1, the same for the same seed. */
function randomizer(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** Whether cars of a phase may go at a moment: "green", "amber" or "red". */
export function lightAt(node, phase, time) {
  const t = (((time + node.shift - phase * HALF) % (2 * HALF)) + 2 * HALF) % (2 * HALF);
  return t < GREEN ? "green" : t < GREEN + AMBER ? "amber" : "red";
}
/** Seconds for which walkers may still cross a street whose cars have the lights of `phase`. */
export function walkLeft(node, phase, time) {
  const t = (((time + node.shift - phase * HALF) % (2 * HALF)) + 2 * HALF) % (2 * HALF);
  return t < HALF ? 0 : 2 * HALF - t;
}

/**
 * `spacing` is how many metres of lane there are for each car. `routes` are the ways of walkers, as
 * { zebra, pts: [[x, z, y] …], at, enter, leave, start, back }, with the lengths at which they step on and
 * off the street, how far to the right of the crossing that is, and how far before it they wait. A route may have
 * another way `home` as { pts, at, enter, leave }, and tell the `haste` of who walks there.
 */
export function createTraffic(net, { spacing = 42, most = 260, routes = [], seed = 77, warm = true } = {}) {
  const { paths, junctions, zebras } = net,
    rand = randomizer(seed),
    lanes = paths.filter((path) => !path.across && !path.closed),
    gates = lanes.filter((lane) => lane.enters),
    kerbside = gates.filter(({ lane }) => lane === 0),
    cars = [];
  junctions.forEach((node, i) => {
    node.shift = (i * 13.7) % (2 * HALF);
    node.inside = new Map(); // cars on it, each with its way across
    node.claim = null;
  });
  for (const zebra of zebras) zebra.walkers = [];
  /** The lanes with stops that a bus comes to which goes straight on from a lane, in this order. */
  const stopsAfter = (lane) => {
    const seen = new Set();
    for (let o = lane; o && !seen.has(o); o = (o.next.find(({ turn }) => !turn) ?? o.next[0])?.next[0]) seen.add(o);
    return [...seen].filter(({ stops }) => stops.length);
  };
  const lines = new Map(lanes.filter(({ lane }) => lane === 0).map((lane) => [lane, stopsAfter(lane)[0]]).filter(([, stop]) => stop)),
    busOn = (lane) => busOf(lines.get(lane) ?? lane), // the one that calls at the next stop
    terminals = kerbside.some((lane) => lines.has(lane)) ? kerbside.filter((lane) => lines.has(lane)) : kerbside,
    doorsOf = Object.fromEntries(["bus", "minibus"].map((type) => {
      const own = terminals.filter((lane) => busOn(lane) === type);
      return [type, own.length ? own : terminals];
    })),
    served = new Set(); // lanes with stops that a small bus comes to
  let time = 0,
    owed = 0,
    guest = null;

  /** Chooses the way across the next junction. */
  const choose = (lane, type) => {
    let ways = lane.next;
    if (isBus(type)) {
      // On to a stop of its own kind, so that the small ones go round where streets are narrow, and straight on
      // where that is possible, as they need much room to turn.
      for (const fits of [({ next }) => lines.has(next[0]) && busOn(next[0]) === type, ({ next }) => busOf(next[0]) === type, ({ next }) => lines.has(next[0]), ({ turn }) => !turn]) {
        const some = ways.filter(fits);
        if (some.length) ways = some;
      }
    }
    if (ways.length < 2) return ways[0] ?? null;
    // Most go straight on.
    const weights = ways.map(({ turn }) => (turn ? 1 : 3.5));
    let n = rand() * weights.reduce((a, b) => a + b);
    return ways.find((_, i) => (n -= weights[i]) < 0) ?? ways[0];
  };
  function dress(car) {
    // Buses and vans keep to the lane at the kerb, and stay what they are when they come back.
    const n = car.type ? 1 : rand();
    const { path } = car,
      small = busOn(path) === "minibus",
      // Small ones go round and round, and only where they have stops.
      buses = lines.has(path) ? (small ? 0.07 : 0.2) : small ? 0 : 0.05;
    // Each of their lines has one from the beginning, as nobody may ever drive in from outside.
    const first = small && lines.has(path) && !served.has(lines.get(path));
    car.type ??= path.lane === 0 && (first || n < buses) ? busOn(path) : path.lane === 0 && n < buses + 0.15 ? "van" : "car";
    car.length = LENGTHS[car.type];
    car.look = rand();
    car.haste = 0.88 + 0.24 * rand();
    car.born = (car.born ?? 0) + 1; // it looks different from now on
  }
  function put(car, path, s, v) {
    // Buses call at each stop that is still before them.
    const calls = isBus(car.type) ? path.stops.filter((at) => at > s + 1).sort((a, b) => a - b) : [];
    Object.assign(car, { path, s, v, calls, dwell: 0, waited: 0, pass: false, way: choose(path, car.type) });
    path.cars.push(car);
  }
  // Spread over the lanes, those of each path from its end to its start.
  const total = lanes.reduce((sum, { length }) => sum + length, 0),
    gap = Math.max(spacing, total / most);
  let left = gap / 2;
  for (const lane of lanes) {
    const list = [];
    for (; left < lane.length; left += gap * (0.6 + 0.8 * rand())) list.push(left);
    left -= lane.length;
    let before = Infinity;
    for (const s of list.reverse()) {
      const car = { id: cars.length, path: lane };
      dress(car);
      const at = Math.min(s, lane.length - car.length / 2 - 1);
      if (at < car.length / 2 || before - at < car.length + 2) continue;
      put(car, lane, at, SPEED * 0.6);
      before = at - car.length / 2;
      cars.push(car);
      if (car.type === "minibus") for (const stop of stopsAfter(lane)) served.add(stop);
    }
  }

  /** Whether a car finds room behind the junction. Nobody stops on it. */
  function roomFor(car, way) {
    const [goal] = way.next;
    // Where the street only goes on under another number, somebody may stand behind that place.
    let path = goal,
      off = 0;
    while (off < LOOK && !path.cars.length && path.next.length && (path.across || path.junction.free)) {
      off += path.length;
      [path] = path.next;
    }
    const last = path.cars.at(-1);
    // Who drives makes room, but between two junctions the tails of all could end up in each other's way.
    const more = last && !(path.junction && off + path.length < LOOK) ? Math.min(10, last.v * 1.5) : 0;
    let room = last ? off + last.s - last.length / 2 + more - goal.keep : Infinity;
    for (const [o, its] of way.junction.inside) if (o.path !== goal && its.next[0] === goal) room -= o.length + SPACE;
    return room >= car.length + SPACE;
  }
  /** Whether a car may drive onto the junction before it. */
  function mayPass(car, node, way, distance) {
    if (node.free) return true;
    const { arm } = car.path;
    if (node.signal) {
      const light = lightAt(node, arm.phase, time);
      if (light === "red" || (light === "amber" && distance > (car.v * car.v) / 6)) return false;
    }
    for (const its of node.inside.values()) if (way.clash.has(its)) return false;
    if (!roomFor(car, way)) return false;
    if (node.claim && node.claim !== car && way.clash.has(node.claim.way)) return false;
    if (node.claim === car || node.signal) return true;
    // Without lights the wider street goes first.
    return !node.ways.some((o) => {
      if (!way.clash.has(o) || o.arm.w <= arm.w) return false;
      const [first] = o.origin.cars;
      return first?.way === o && (o.origin.length - first.s) / Math.max(2, first.v) < 3.5;
    });
  }
  /** Whether somebody is, or will soon be, where a path leads over a zebra crossing. */
  const crossed = (zebra, side, reach = NEAR + PACE * 1.6) =>
    zebra.walkers.some((o) => {
      if (!o.on) return false;
      const to = (side - o.side) * o.way; // metres until they are there
      // Somebody who has to wait halfway lets the others go, or two cars and two walkers could wait in a ring.
      return to > -1.38 && to < (o.walks ? reach : Math.min(reach, NEAR));
    });

  /** Whether a car stands or drives on the crossing that a path has `s` metres from its start. */
  const taken = (path, s, reach) => {
    const over = (list, off) => list.some((car) => Math.abs(off + car.s - s) < car.length / 2 + reach);
    return over(path.cars, 0) || path.next.some((o) => over(o.cars, path.length)) || (path.before ?? []).some((o) => over(o.cars, -o.length));
  };
  /** Whether two crossings of a path have less room between them than a car needs. For it they are one. */
  const twins = (car, one, two) => two.s > one.s && two.s - HOLD(two.zebra.deep) + 1.2 - one.s - one.zebra.deep / 2 < car.length + 0.3;
  /** Whether a car `at` metres from the start of a path would stand on another crossing if it stopped for this one. */
  const between = (car, at, { zebras }, mark) => {
    for (let to = mark, o; (o = zebras.find((q) => twins(car, q, to))); to = o)
      if (at + car.length / 2 + (car.v * car.v) / (2 * BRAKE) > o.s - o.zebra.deep / 2 - 0.7 && at - car.length / 2 < o.s + o.zebra.deep / 2) return true;
    return false;
  };
  /** The crossings that follow one so closely that a car has to clear all of them at once. */
  function rowAfter(car, { zebras }, mark) {
    const row = [];
    for (let from = mark, o; (o = zebras.find((q) => twins(car, from, q))); from = o) row.push(o);
    return row;
  }
  const seat = [0, 0, 0, 0, 0];
  /** The metres to what a car has to stop for or follow, and how fast that is. */
  function ahead(car) {
    const front = car.s + car.length / 2;
    let free = Infinity,
      speed = 0;
    const see = (metres, v) => {
      // What is close and slow counts more than what is far and fast.
      if (metres + (v * v) / (2 * BRAKE) >= free + (speed * speed) / (2 * BRAKE)) return;
      free = metres;
      speed = v;
    };
    if (guest) {
      const [x, z, , ux, uz] = placeOn(car.path, car.s, seat),
        [dx, dz] = [guest[0] - x, guest[1] - z],
        to = dx * ux + dz * uz - car.length / 2;
      if (to > -1 && to < 25 && Math.abs(dz * ux - dx * uz) < 1.7) see(Math.max(0, to - 2), 0);
    }
    // It rolls up to the stop itself, not to a bumper before it.
    if (car.calls.length) see(Math.max(0, car.calls[0] - car.s) + SPACE, 0);
    let { path } = car,
      off = 0,
      index = path.cars.indexOf(car);
    for (let k = 0; path && off - front < LOOK && k < 4; k++) {
      const last = k ? path.cars.at(-1) : path.cars[index - 1];
      for (const mark of path.zebras) {
        const { zebra, s, side } = mark,
          to = off + s - HOLD(zebra.deep) + 1.2 - front,
          edge = off + s - zebra.deep / 2 - 0.4 - front;
        if (edge < -zebra.deep / 2 || to > LOOK) continue;
        if (edge < 0) {
          // It has begun to cross, and stops only for who is right before it.
          if (car.v < 3 && crossed(zebra, side, BESIDE)) see(0.2, 0);
          continue;
        }
        // Nobody stops on a crossing, so there has to be room behind it.
        const row = rowAfter(car, path, mark),
          end = Math.max(s + zebra.deep / 2, ...row.map((o) => o.s + o.zebra.deep / 2)),
          beyond = path.across ? path.next[0] : car.way,
          other = last ?? beyond?.cars.at(-1),
          tail = other && (last ? 0 : path.length) + other.s - other.length / 2 - end,
          // Who still drives may have to stop as well, and is as far as that by then.
          stop = other && (other.v * other.v) / (2 * BRAKE),
          full = other && tail > s - zebra.deep / 2 - end && tail + (other.pass ? Infinity : stop) < car.length + SPACE,
          // Seconds until its tail has left the crossing. Nobody has to wait for it halfway.
          leaves = Math.min(4, (edge + zebra.deep + 0.8 + car.length) / Math.max(3.5, car.v)),
          reach = NEAR + PACE * Math.max(1.6, leaves),
          busy = crossed(zebra, side, reach) || row.some((o) => o.zebra.asks || crossed(o.zebra, o.side, reach));
        // Who is too close to stop drives on, and walkers wait for that.
        if ((busy || full || (zebra.asks && !(k === 0 && between(car, car.s, path, mark)))) && edge > (car.v * car.v) / (2 * (busy ? HARD : BRAKE)) - 0.3) see(Math.max(0, to) + SPACE, 0);
      }
      // Others of the same lane that turn off elsewhere, and still have their tail in the way.
      const start = path.across ? off : off + path.length, // of the ways across
        shared = path.across ? path.apart : 0;
      if (path.across ? start + shared > front : !last)
        for (const o of path.across ? path.origin.next : path.next) {
          if (o === path) continue;
          const beyond = o.next[0].cars.at(-1),
            before = o.cars.findLast((c) => start + c.s > car.s),
            [other, at] = before ? [before, before.s] : beyond?.back === o && beyond.left ? [beyond, o.length + beyond.s] : [];
          if (other && at - other.length / 2 < Math.min(o.apart, shared)) see(start + at - other.length / 2 - front, other.v);
        }
      if (last) {
        see(off + last.s - last.length / 2 - front, last.v);
        break;
      }
      if (!path.across && path.junction && !(k === 0 && car.pass)) {
        const to = off + path.length - front;
        if (k === 0 && to < (car.v * car.v) / (2 * BRAKE) + 5 && car.way && !car.calls.length && mayPass(car, path.junction, car.way, to)) {
          car.pass = true;
          car.waited = 0;
          if (path.junction.claim === car) path.junction.claim = null;
          path.junction.inside.set(car, car.way);
        } else {
          see(Math.max(0, to) + SPACE, 0);
          break;
        }
      }
      off += path.length;
      path = path.across ? path.next[0] : car.way;
    }
    return [free, speed];
  }

  function drive(dt) {
    for (const car of cars) {
      if (!car.path) continue;
      const bend = car.path.across ? car.path : car.way,
        near = car.path.across ? 0 : car.path.length - car.s,
        top = SPEED * car.haste,
        // Slower before a bend, and in it.
        limit = bend?.turn ? Math.min(top, Math.sqrt(SLOW * SLOW + 2 * 1.6 * Math.max(0, near))) : top,
        [free, speed] = ahead(car),
        want = SPACE + Math.max(0, car.v * AHEAD + (car.v * (car.v - speed)) / (2 * Math.sqrt(PULL * BRAKE)));
      let pull = PULL * (1 - (car.v / limit) ** 4 - (free === Infinity ? 0 : (want / Math.max(0.3, free)) ** 2));
      if (free < SPACE * 0.8) pull = -HARD;
      car.pull = Math.max(-HARD, pull);
    }
    for (const car of cars) {
      if (!car.path) continue;
      car.v = Math.max(0, car.v + car.pull * dt);
      car.s += car.v * dt;
      const { path } = car;
      // Who was held up and can still stop before the line has to ask again.
      if (car.pass && !path.across && path.junction.signal && car.s + car.length / 2 + (car.v * car.v) / (2 * BRAKE) < path.length && lightAt(path.junction, path.arm.phase, time) === "red") {
        car.pass = false;
        path.junction.inside.delete(car);
      }
      if (car.calls.length && car.v < 0.3 && car.calls[0] - car.s < 1.2) {
        car.dwell ||= DWELL[0] + DWELL[1] * rand();
        car.dwell -= dt;
        if (car.dwell <= 0) {
          car.calls.shift();
          car.dwell = 0;
          car.called = (car.called ?? 0) + 1;
        }
      }
      if (car.v < 0.3 && !path.across && path.junction && path.cars[0] === car && !car.pass) {
        // Who has waited longest at a green light goes before those that cross their way.
        const { junction: node } = path;
        if (!node.signal || lightAt(node, path.arm.phase, time) === "green") car.waited += dt;
        if (car.waited > PATIENCE && !(node.claim?.waited >= car.waited) && roomFor(car, car.way)) node.claim = car;
        // Otherwise full streets could wait for each other in a ring for ever.
        if (car.waited > DETOUR && !roomFor(car, car.way)) car.way = path.next.find((way) => roomFor(car, way)) ?? car.way;
      }
    }
    // On to the next path. A list has those in front first.
    for (const path of paths)
      while (path.cars.length && path.cars[0].s >= path.length) {
        const car = path.cars.shift();
        car.s -= path.length;
        if (path.across) {
          put(car, path.next[0], car.s, car.v);
          car.back = path;
          car.left = path.junction; // its tail is still on it
        } else if (car.way) {
          const { way } = car;
          car.path = way;
          car.way = null; // chosen when it has a lane again
          car.back = path;
          way.cars.push(car);
          car.pass = false;
        } else {
          car.path = null; // out of town
          path.junction?.inside.delete(car);
        }
      }
    for (const car of cars)
      if (car.left && car.path && car.s > car.length / 2) {
        car.left.inside.delete(car);
        car.left = null;
      }
    for (const node of junctions) {
      // A claim ends with the green light.
      const { claim } = node;
      if (claim && (!claim.path || claim.path.junction !== node || claim.path.across || (node.signal && lightAt(node, claim.path.arm.phase, time) !== "green"))) node.claim = null;
    }
    // As many come in as have left.
    for (const car of cars) {
      // Where there are stops, there is a bus.
      if (!car.path && lines.size && !cars.some(({ type }) => isBus(type))) car.type = lines.has(terminals[0]) ? busOn(terminals[0]) : "bus";
      const doors = isBus(car.type) ? doorsOf[car.type] : car.type === "van" ? kerbside : gates;
      if (car.path || !doors.length) continue;
      const lane = doors[Math.floor(rand() * doors.length)],
        last = lane.cars.at(-1);
      if (last && last.s < 16) continue;
      car.path = lane;
      car.back = null;
      dress(car);
      put(car, lane, 0, SPEED * 0.8);
    }
  }

  const walkers = routes.map((route, i) => {
    const at = route.at,
      o = { ...route, id: i, d: rand() * route.enter, way: 1, on: false, side: 0, rest: 0, walked: 0, walks: true, haste: route.haste ?? 0.85 + 0.35 * rand(), length: at.at(-1), halt: route.enter - route.back, here: [0, 0, 0, 0, 0] };
    route.zebra.walkers.push(o);
    // Some begin on the other side.
    if (rand() < 0.5) turnRound(o);
    return o;
  });
  function turnRound(o) {
    const { pts, at, enter, leave, length, home } = o;
    if (home) Object.assign(o, home, { home: { pts, at, enter, leave }, length: home.at.at(-1) });
    else Object.assign(o, { pts: pts.toReversed(), at: at.map((n) => length - n).reverse(), enter: length - leave, leave: length - enter });
    o.halt = o.enter - o.back;
    o.d = (1 - o.d / length) * o.length;
    o.start = -o.start;
    o.way = -o.way;
  }
  /** Whether `q` is right before a walker, who stands or walks at `o.here`. */
  const before = ({ here: [x, z, , ux, uz] }, { here: [u, v] }) => {
    const [dx, dz] = [u - x, v - z];
    return Math.hypot(dx, dz) < FOLLOW && dx * ux + dz * uz > 1e-6 && Math.abs(dz * ux - dx * uz) < 0.45;
  };
  /** Whether somebody of the same crossing is in the way, who goes there as well or still stands at the end of the pavement. */
  const held = (o) =>
    o.zebra.walkers.some((q) => q !== o && (q.way === o.way || q.rest > 0 || (!q.walks && q.d < 1)) && before(o, q) &&
      // Where two ways meet, one of them goes first.
      !(q.way === o.way && o.id < q.id && before(q, o)));
  /** Whether a walker may step onto the street now. */
  function mayWalk(o) {
    const { zebra } = o,
      takes = (o.leave - o.halt) / (PACE * o.haste) + 0.8;
    if (zebra.node && walkLeft(zebra.node, zebra.phase, time) < takes) return false;
    return zebra.lanes.every(({ path, s, side }) => {
      const reach = zebra.deep / 2,
        // Seconds in which they get there.
        mine = Math.abs(side - o.side) / (PACE * o.haste);
      /** Whether all cars of a path are far enough, have passed or can still stop. It ends `off` metres before. */
      const clear = (from, off, onto) =>
        from.cars.every((car) => {
          if (onto && (from.across ? false : !car.pass || car.way !== onto)) return true;
          const to = off + s - reach - (car.s + car.length / 2),
            left = off + s + reach + 0.5 - (car.s - car.length / 2);
          if (left < 0) return true;
          if (between(car, car.s - off, path, { zebra, s })) return false;
          if (to < 0) return car.v > 1 && mine > 1.5 + left / car.v;
          return car.v < 0.4 ? to > 0.3 : to > (car.v * car.v) / 4 + 1.5;
        }) &&
        (off + s > 30 || (from.before ?? []).every((o) => clear(o, off + o.length, from)));
      return clear(path, 0, null);
    });
  }
  function walk(dt) {
    for (const zebra of zebras) zebra.waits = false;
    for (const o of walkers) if (o.home) placeOn(o, o.d, o.here);
    for (const o of walkers) {
      o.walks = false;
      if (o.rest > 0) {
        o.rest -= dt;
        continue;
      }
      if (o.home && held(o)) continue;
      const step = PACE * o.haste * dt;
      if (!o.on && o.d <= o.halt && o.d + step > o.halt) {
        o.side = o.start - o.back * o.way;
        if (!mayWalk(o)) {
          o.zebra.waits = true;
          continue;
        }
        o.on = true;
      }
      // Nobody walks against a car, however it came to stand there.
      if (o.on && o.zebra.lanes.some(({ path, s, side }) => {
        const to = (side - o.side) * o.way;
        // Between two lanes there is room to wait.
        return to > BESIDE && to < NEAR && taken(path, s, o.zebra.deep / 2);
      })) continue;
      o.walks = true;
      o.d += step;
      o.walked += step;
      if (o.on) {
        o.side = o.start + (o.d - o.enter) * o.way;
        if (o.d >= o.leave) o.on = false;
      }
      if (o.d >= o.length) {
        o.d = o.length;
        turnRound(o);
        o.rest = 1 + 9 * rand();
      }
    }
  }
  /**
   * Without lights, drivers stop for those who have waited, but not for ever: in a jam both would wait for
   * each other. All at one crossing count as one, or somebody would always ask.
   */
  function ask(dt) {
    for (const zebra of zebras) {
      zebra.stood = zebra.waits && !zebra.node ? (zebra.stood ?? 0) + dt : 0;
      zebra.asks = zebra.stood % 14 > 1.5 && zebra.stood % 14 < 8;
    }
  }
  function step() {
    time += TICK;
    walk(TICK);
    ask(TICK);
    drive(TICK);
  }
  let settled = false;
  /** Lets the first seconds pass, in steps of a second. Until then all cars are where they were put. */
  const settling = (function* () {
    for (let t = 0, n = 0; t < WARM; t += TICK, n++) {
      step();
      if (n % 20 === 19) yield;
    }
    settled = true;
  })();
  if (warm) for (const _ of settling);

  const spot = [0, 0, 0, 0, 0];
  return {
    cars, walkers,
    /** Without `warm`, the steps that somebody has to take before the traffic goes on, and whether they are done. */
    settling,
    get settled() {
      return settled;
    },
    /** Somebody at [x, z] whom no car runs over, or null. */
    set guest(at) {
      guest = at;
    },
    get time() {
      return time;
    },
    step,
    /** Goes on by `dt` seconds. Returns whether anything has moved. */
    advance(dt) {
      owed += Math.min(MOST, dt);
      const steps = Math.floor(owed / TICK + 1e-6);
      for (let i = 0; i < steps; i++) step();
      owed -= steps * TICK;
      return steps > 0;
    },
    /** Seconds since the last step, for what is drawn between two of them. */
    get since() {
      return owed;
    },
    /** Where a walker is, as [x, z, y, ux, uz]. */
    placeWalker: (o, out) => placeOn(o, o.d + (o.walks ? PACE * o.haste * owed : 0), out),
    /**
     * Where a car is, as [x, z, y, ux, uz, slope, size]. It lies between its axles, so that it neither
     * jumps nor swings in a bend.
     */
    place(car, out) {
      const { path, length } = car,
        s = car.s + car.v * owed,
        reach = length * 0.31;
      const end = (d) => {
        // Behind the start of a path lies the one that it came from, and beyond its end the next.
        if (d > path.length) {
          const next = path.across ? path.next[0] : car.way;
          if (next) return placeOn(next, d - path.length, spot);
        }
        return placeOn(path, d, spot);
      };
      const [ax, az, ay] = end(s + reach);
      let [bx, bz, by] = end(s - reach);
      if (s < reach && car.back) [bx, bz, by] = placeOn(car.back, car.back.length + s - reach, spot);
      const l = Math.hypot(ax - bx, az - bz) || 1;
      out[0] = (ax + bx) / 2;
      out[1] = (az + bz) / 2;
      out[2] = (ay + by) / 2;
      out[3] = (ax - bx) / l;
      out[4] = (az - bz) / l;
      out[5] = (ay - by) / l;
      const from = path.enters ? s / FADE : 1,
        to = !path.across && !path.junction ? (path.length - s) / FADE : 1;
      out[6] = Math.max(0.001, Math.min(1, from, to));
      return out;
    },
    lightOf: (node, phase) => lightAt(node, phase, time),
  };
}
