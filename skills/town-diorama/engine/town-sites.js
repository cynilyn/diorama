// The models of a town: those of its places.js, the landmarks of its plan, and a small station on each stop of its railway that has none of its own.
import config from "#town/config.json";
import data from "#town/region.json";
import { sites as own } from "#town/places.js";
import { landmarkSites } from "./european-landmarks.js";
import { station } from "./small-station.js";

const NEAR = 1.5; // map units from a station to a model that stands for it
export const standsFor = (site, x, z) => Boolean(site.station) && Math.hypot(site.x - x, site.z - z) < NEAR;

export const sites = [
  ...own,
  ...landmarkSites(config.landmarks ?? []),
  // Those with a `turn` lie on the railway, the others below the ground.
  ...data.stations.filter(({ x, z, turn }) => turn !== undefined && !own.some((site) => standsFor(site, x, z)))
    .map(({ name, x, z, turn }) => station(name, [x * 150, z * 150], turn)),
];
