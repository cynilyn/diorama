import { toLine } from "../geometry.mjs";
import * as korea from "./korea.mjs";

export { zones, poled, estatePodium } from "./hong-kong-catalogue.mjs";

// Deep slots separate the wings of a tower. All points remain inside the room
// so the lot clearance and the street-side orientation are preserved.
function towerFoot({ at, box: [a, b, c, e], wide, deep }) {
  const x = wide * 0.23, z = deep * 0.23;
  return [
    at(a + x, c), at(b - x, c), at(b - x, c + z), at(b, c + z),
    at(b, e - z), at(b - x, e - z), at(b - x, e), at(a + x, e),
    at(a + x, e - z), at(a, e - z), at(a, c + z), at(a + x, c + z),
  ];
}

// Round just the street-facing end nearest a second road. Keep the long
// frontage first, since that edge defines the shop entrances and their signs.
function streetCorner(room, near, facing) {
  const { at, box: [a, b, c, e], wide, deep, p } = room;
  if (wide < 11 || deep < 9) return p;
  const ends = p.slice(0, 2).map((q) => Math.min(...near
    .filter(({ road }) => road !== facing.road && road.kind !== "path" && !road.drive)
    .map(({ road }) => toLine(road.p, q).d - road.w / 2)));
  if (Math.min(...ends) > 5) return p;
  const right = ends[1] < ends[0], r = Math.min(5, wide / 3, deep / 3);
  const arc = [0, 1, 2, 3].map((k) => {
    const angle = k * Math.PI / 6;
    const inset = r * (1 - Math.sin(angle));
    return at(right ? b - inset : a + inset, c + r * (1 - Math.cos(angle)));
  });
  return right ? [at(a, c), ...arc, at(b, e), at(a, e)]
    : [arc[0], at(b, c), at(b, e), at(a, e), arc[3], arc[2], arc[1]];
}

export function building(context) {
  const { room, house, zone, near, facing } = context;
  if (zone === "yard" || zone === "hamlet") return korea.building(context);
  const foot = Math.min(room.wide, room.deep);
  if (house.tower && foot >= 12) {
    return { p: towerFoot(room), type: 2, zone, h: Math.min(house.tower, foot * 5) };
  }
  const p = streetCorner(room, near, facing);
  return { p, type: house.type, zone, h: Math.min(house.h, foot * 3) };
}
