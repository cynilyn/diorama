// Puts goods onto the bare pavement of European towns. Plans tell "station" for more than the ground of a station: for the
// quays of a harbour and for all that lies along the railway, and nothing would stand there.
import { outlineOf } from "../engine/landmark-kinds.js";
import { between, curve, gap, grown, inside, toLine } from "./geometry.mjs";
import { overlap } from "./rows.mjs";
import { hit, obstacles, withMore } from "./landmarks.mjs";
import { tramLine } from "./tram-line.mjs";
import { POND, streamOf } from "./water.mjs";

const EACH = 5, // metres from one place that is looked at to the next
  ROUND = 2, // metres of pavement around one
  FROM = { rail: [6, 46], water: [5.5, 42] }, // metres from the middle of the track, and from the edge of the water, where guests sit and boats are moored
  CLEAR = { landmark: 7, path: 2, tram: 4 }, // and to other things
  APART = 23, // metres from one to the next
  MOST = 9, // in a town
  LEVEL = 1.6; // metres by which the ground below one may rise. It stays as it is, as a railway or a lane would get a step, and each heap has its own height

/** The plan with goods of the railway and of the harbour on what it leaves bare there. Landmarks have to stand already. */
export function withCargo(plan) {
  if (plan.theme !== "european" || plan.landmarks.some(({ kind }) => kind === "cargo")) return plan;
  const half = plan.size / 2,
    bare = (q) => plan.zoneAt(q) === "station",
    rail = plan.rail.length ? curve(plan.rail) : null,
    shores = [...plan.streams.map(streamOf).filter(({ kind, deep }) => kind === "river" && deep !== 0).map(({ p, w }) => ({ p, less: w / 2 })), ...(plan.sea.length && plan.shore.length ? [{ p: plan.shore, less: 0 }] : [])],
    list = [...obstacles(plan), ...plan.ponds.map(({ p }) => ({ name: "a pond", ring: grown(p, POND.bank) })), ...plan.areas.map(({ ring }) => ({ name: "an area", ring }))],
    lines = [...plan.paths.map((p) => ({ p: curve(p), room: CLEAR.path })), ...plan.trams.map(({ p }) => ({ p: tramLine(p), room: CLEAR.tram })),
      // Behind the wall of a quay and not on it, as the ground is lower there.
      ...plan.quays.map(([wide, p]) => ({ p, room: wide + 1 }))],
    rings = plan.landmarks.filter(({ ring }) => ring),
    places = [];
  if (!rail && !shores.length) return plan;
  for (let x = -half + EACH; x < half; x += EACH) for (let z = -half + EACH; z < half; z += EACH) {
    if (!bare([x, z])) continue;
    const near = [...(rail ? [{ look: "goods", less: 0, p: rail, from: FROM.rail }] : []), ...shores.map((shore) => ({ look: "harbour", ...shore, from: FROM.water }))]
      .map((line) => ({ ...line, foot: toLine(line.p, [x, z]) })).sort((a, b) => a.foot.d - a.less - b.foot.d + b.less)[0];
    if (near.foot.d - near.less > near.from[1]) continue;
    // Its back is to the track or to the water.
    const [u, v] = [x - near.foot.at[0], z - near.foot.at[1]],
      cargo = { kind: "cargo", look: near.look, x: Math.round(x), z: Math.round(z), turn: Math.round((((Math.atan2(u, v) * 180) / Math.PI) % 360 + 360) % 360) },
      ring = outlineOf(cargo),
      room = outlineOf(cargo, ROUND),
      heights = ring.map(plan.height);
    if (between(near.p, ring) < near.from[0] + near.less || !room.every(bare) || Math.max(...heights) - Math.min(...heights) > LEVEL || hit(room, list, half)) continue;
    if (lines.some(({ p, room: r }) => between(p, ring) < r) || rings.some((o) => between([...o.ring, o.ring[0]], ring) < CLEAR.landmark || inside(o.ring, [x, z]))) continue;
    places.push({ ...cargo, ring, far: near.foot.d - near.less });
  }
  // Those close to the track and to the water first, as goods are not carried further than they have to be.
  const all = [];
  for (const { far, ...cargo } of places.sort((a, b) => a.far - b.far || a.x - b.x || a.z - b.z)) if (all.length < MOST && all.every((o) => gap([o.x, o.z], [cargo.x, cargo.z]) > APART)) all.push({ ...cargo, told: cargo, quiet: true });
  return all.length ? withMore(plan, all) : plan;
}

/** Whether a landmark is there in the town that layOut() has made. Goods that the rules put down need pavement below them, and a block may have become one of houses as a whole. */
export function hasGround({ kind, quiet, ring }, { areas, buildings, streets }) {
  if (kind !== "cargo" || !quiet) return true;
  return areas.some((area) => area.zone === "station" && ring.every((q) => inside(area.ring, q))) && !areas.some((area) => area.kind === "park" && overlap(area.ring, ring)) &&
    !buildings.some(({ p }) => overlap(p, ring)) && streets.every(({ p, w }) => between(p, ring) > w / 2);
}
