import * as T from "three";
import data from "#town/streets.json";
import { CHUNK as SIZE } from "./chunk-size.js";
import { noise } from "./region-facades.js";
import { shopEntrances } from "#town/places.js";
import { createFooting, createStreetIndex, streetsIn } from "./regional-streets.js";
import { crossingDepth, isMajor } from "./road-flow.js";

// Bollards beside the landings of the larger crossings, and a granite apron with round
// corners behind their tactile paving. Both join the close-up mesh of a chunk, so they
// cost no draw call and nothing per frame. The map has neither; they are invented.

const METRES = 150, // per unit
  VERTICAL = 1.65 / METRES;
// Codes of the `facade` attribute, see buildingMaterial() in region.js.
const SOLID = -1,
  DIM = -4;

/** Most vertices of a chunk. */
export const CORNER_BUDGET = { desktop: 600, compact: 220 };
/** Sides of a post, and points of each round corner of an apron. */
const DETAIL = { desktop: { sides: 5, round: 3 }, compact: { sides: 4, round: 2 } };

// Metres.
export const BOLLARD = { radius: 0.09, height: 0.9 };
const VERGE = 0.55, // from the carriageway to a bollard: behind the kerbstone
  ASIDE = 0.3, // from the painted bars to a bollard, still on the lowered kerb
  APRON = [1.2, 1.95], // from the carriageway: behind the tactile paving, on the pavement
  ROUND = 0.6,
  APART = 0.8, // free between a bollard and any other post
  FOREIGN = 30, // around a stop or signal that another chunk places
  SPREAD = 200; // between the crossings that are chosen first
// Units.
const AROUND = 0.5, // around a chunk, where streets matter
  BORDER = 0.01, // the next chunk keeps as far away
  APRON_LIFT = 0.0006, // above the paving of a walk, below the tactile paving
  BUMP = 0.0002; // that the ground may bend below an apron

const color = (hex) => new T.Color(hex);
const CHARCOAL = color("#343b3f"),
  CAP = color("#4a5256"),
  BAND = color("#f3e08a"),
  GRANITE = color("#aaa79f"); // darker than the pavers, so that the tactile paving shows

const inside = (chunk, [x, z], margin) =>
  x > chunk.x - margin && x < chunk.x + SIZE[0] + margin &&
  z > chunk.z - margin && z < chunk.z + SIZE[1] + margin;

/** The streets and buildings around a chunk. It goes when the chunk is done. */
function indexAround(chunk, map, ground, occupied) {
  const near = ({ p, box }, margin) => {
    // The box of a road is wider than the road.
    if (box && (box[1] <= chunk.x - margin || box[0] >= chunk.x + SIZE[0] + margin ||
      box[3] <= chunk.z - margin || box[2] >= chunk.z + SIZE[1] + margin)) return false;
    let x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity;
    for (const [x, z] of p) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    return (
      x1 > chunk.x - margin && x0 < chunk.x + SIZE[0] + margin &&
      z1 > chunk.z - margin && z0 < chunk.z + SIZE[1] + margin
    );
  };
  const roads = map.roads.filter((road) => near(road, AROUND));
  const buildings = (map.buildings ?? []).filter((b) => near(b, 0.1));
  const index = createStreetIndex({ roads, buildings }, ground, occupied);
  return { index, paths: roads.filter(({ kind }) => kind === "path") };
}

/** Where a crossing is painted, by the rules of addStreets(). */
function frameOf(index, [x, z]) {
  const hit = index.pick(x, z, 12, (seg, d) => d - seg.w * 0.1 + (seg.deck ? 1 : 0));
  if (!hit) return null;
  const { seg, foot } = hit;
  return { x: foot.x, z: foot.z, ux: seg.ux, uz: seg.uz, seg, w: seg.w, deep: crossingDepth(seg) };
}
/** s metres along the street of a crossing and t to its right. */
const at = ({ x, z, ux, uz }, s, t) => [
  x + (ux * s - uz * t) / METRES,
  z + (uz * s + ux * t) / METRES,
];
function local({ x, z, ux, uz }, [u, v]) {
  const dx = (u - x) * METRES,
    dz = (v - z) * METRES;
  return [dx * ux + dz * uz, dz * ux - dx * uz];
}
const apart = (x, z, u, v) => Math.hypot(x - u, z - v) * METRES;
function toLine(p, x, z) {
  let least = Infinity;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = p[i - 1],
      dx = p[i][0] - a,
      dz = p[i][1] - b;
    const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, apart(x, z, a + t * dx, b + t * dz));
  }
  return least;
}
/** Whether a point is on the way from a street to the car park of a shop. */
const inDriveway = ([x, z], margin) =>
  shopEntrances.some(({ ends: [a, b], out }) => {
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = x - a[0],
      dz = z - a[1];
    const s = ((dx * (b[0] - a[0]) + dz * (b[1] - a[1])) / wide) * METRES,
      d = (dx * out[0] + dz * out[1]) * METRES;
    return s > -1.5 - margin && s < wide * METRES + 1.5 + margin && d > -margin && d < 12 + margin;
  });

/** The outline of an apron, counterclockwise as seen from above. */
function apronOf(frame, side, round) {
  const half = frame.deep / 2 + 0.1,
    [front, back] = APRON.map((t) => frame.w / 2 + t);
  const corner = (way) =>
    Array.from({ length: round }, (_, i) => {
      const angle = ((i / (round - 1)) * Math.PI) / 2;
      return [
        way * (half - ROUND + ROUND * Math.cos(angle)),
        back - ROUND + ROUND * Math.sin(angle),
      ];
    });
  const outline = [[-half, front], ...corner(-1), ...corner(1).reverse(), [half, front]];
  if (side < 0) outline.reverse();
  return outline.map(([s, t]) => at(frame, s, side * t));
}

/**
 * Where the bollards and aprons of a chunk go, always the same: a list of landings
 * { frame, side, posts, apron }. Posts are [x, z, height] and an apron is an outline or
 * null. `streets` is what addStreets() returned, and `reserved(x, z, metres)` tells
 * where models, landmarks and private plots are.
 */
export function placeCrossingCorners(chunk, map, ground, compact, streets, reserved = () => false) {
  const device = compact ? "compact" : "desktop",
    { sides, round } = DETAIL[device];
  const own = streetsIn(chunk);
  if (!own.crossings.length) return [];
  const { index, paths } = indexAround(chunk, map, ground, reserved);
  const nodes = data.crossings.filter((node) => inside(chunk, node, AROUND));
  const frames = nodes
    .filter((node) => inside(chunk, node, 0.2))
    .map((node) => frameOf(index, node))
    .filter(Boolean);
  const mine = new Set([...own.stops, ...own.signals]);
  const foreign = [...data.stops, ...data.signals].filter(
    (node) => inside(chunk, node, 0.3) && !mine.has(node),
  );
  const reach = 0.3; // units, a little more than what shapes a pavement
  const standing = createFooting(index, ground, nodes, [
    chunk.x - reach, chunk.x + SIZE[0] + reach, chunk.z - reach, chunk.z + SIZE[1] + reach,
  ]);
  const chosen = [];

  /**
   * Whether nothing lies within `metres` of a point beside the carriageways, and no
   * stop, lamp or tactile paving within `beside`.
   */
  function free([x, z], metres, beside) {
    for (const { seg, foot } of index.near(x, z, index.across + metres)) {
      const half = seg.kind === "rail" ? Math.max(4.5, seg.w / 2) : seg.w / 2;
      if (foot.d * METRES < half + metres) return false;
    }
    if (inDriveway([x, z], metres) || streets.covered(x, z, beside / METRES)) return false;
    const r = metres / METRES;
    return (
      !reserved(x, z, metres) &&
      ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([i, j]) => index.built(x + i, z + j))
    );
  }
  function stands(p) {
    const [x, z] = p;
    if (!inside(chunk, p, -BORDER) || !free(p, 0.35, 0.15)) return false;
    if (foreign.some(([u, v]) => apart(x, z, u, v) < FOREIGN)) return false;
    if (paths.some((path) => toLine(path.p, x, z) < path.w / 2 + 0.3)) return false;
    // Not on the way to this or any other crossing.
    for (const frame of frames) {
      const [s, t] = local(frame, p);
      if (Math.abs(s) < frame.deep / 2 + 0.2 && Math.abs(t) < frame.w / 2 + 2.2) return false;
    }
    const clear = (o) => {
      const dx = (x - o.x) * METRES,
        dz = (z - o.z) * METRES;
      const s = Math.max(0, Math.abs(dx * o.ex + dz * o.ez) - o.along),
        q = Math.max(0, Math.abs(dz * o.ex - dx * o.ez) - o.across);
      return Math.hypot(s, q) - o.radius - BOLLARD.radius >= APART;
    };
    return (
      streets.posts.every(clear) &&
      chosen.every((o) => o.posts.every(([u, v]) => apart(x, z, u, v) > 1.5))
    );
  }
  /** An apron only lies on a lowered, flat pavement that is free all over. */
  function lies(outline) {
    const level = outline.map(([x, z]) => ground(x, z));
    return outline.every((p, i) => {
      if (!inside(chunk, p, -BORDER) || !free(p, 0.1, 0)) return false;
      if (standing(...p) - level[i] > BUMP) return false;
      // Halfway along every side and every diagonal of the fan.
      return [0, (i + 1) % outline.length].every((j) => {
        const x = (p[0] + outline[j][0]) / 2,
          z = (p[1] + outline[j][1]) / 2;
        return Math.abs(ground(x, z) - (level[i] + level[j]) / 2) <= BUMP;
      });
    });
  }

  const candidates = own.crossings
    .map((node) => ({ frame: frameOf(index, node), rank: noise(...node), done: false }))
    .filter(({ frame }) => {
      if (!frame || !isMajor(frame.seg)) return false;
      const { kind, deck, road } = frame.seg;
      return !deck && !road.bridge && kind !== "motorway" && kind !== "service";
    })
    .sort((a, b) => b.frame.w - a.frame.w || a.rank - b.rank);
  let left = CORNER_BUDGET[device];
  // First some far from each other, then whatever there is still room for.
  for (const spread of [SPREAD, 0])
    for (const candidate of candidates) {
      const { frame } = candidate;
      if (candidate.done) continue;
      if (chosen.some((o) => apart(o.frame.x, o.frame.z, frame.x, frame.z) < spread)) continue;
      candidate.done = true;
      const twin = index.twin(frame.seg, frame.x, frame.z);
      for (const side of [-1, 1]) {
        if (twin && !twin.alone && side === -twin.travel) continue; // the median
        // Only where there is tactile paving.
        if (index.blocked(...at(frame, 0, side * (frame.w / 2 + 0.8)))) continue;
        const posts = [-1, 1].map((way) =>
          at(frame, way * (frame.deep / 2 + ASIDE), side * (frame.w / 2 + VERGE)),
        );
        if (!posts.every(stands)) continue;
        const outline = apronOf(frame, side, round),
          apron = lies(outline) ? outline : null;
        const cost = 2 * (4 * sides + 1) + (apron?.length ?? 0);
        if (cost > left) continue;
        left -= cost;
        chosen.push({
          frame, side, apron,
          posts: posts.map((p) => [...p, standing(...p)]),
        });
      }
    }
  return chosen;
}

/**
 * Add the bollards and aprons of a chunk to its close-up `batch`, right after
 * addStreets(). Returns the `landings`, the `vertices` drawn and the `posts` that a
 * walker cannot pass, like those of addStreets().
 */
export function addCrossingCorners(batch, chunk, map, ground, compact, streets, reserved) {
  const { sides } = DETAIL[compact ? "compact" : "desktop"];
  const count = () => batch.position.length / 3,
    start = count();
  const landings = placeCrossingCorners(chunk, map, ground, compact, streets, reserved);

  function ring(x, z, y, radius, tone, kind) {
    const first = count();
    for (let i = 0; i < sides; i++) {
      const angle = (2 * Math.PI * i) / sides,
        c = Math.cos(angle),
        s = Math.sin(angle);
      batch.push(x + (c * radius) / METRES, y, z + (s * radius) / METRES, c, 0, s, tone, 0, 0, kind);
    }
    return first;
  }
  /** An open tube between two rings. Returns the first vertex of the upper one. */
  function tube(x, z, r0, r1, y0, y1, tone, kind) {
    const foot = ring(x, z, y0, r0, tone, kind),
      head = ring(x, z, y1, r1, tone, kind);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      batch.index.push(foot + j, foot + i, head + i, foot + j, head + i, head + j);
    }
    return head;
  }
  const { radius, height } = BOLLARD;
  for (const { posts, apron } of landings) {
    for (const [x, z, base] of posts) {
      const up = (metres) => base + metres * VERTICAL;
      // The foot goes into the ground below a raised pavement, so that nothing floats.
      const foot = ground(x, z) - 0.2 * VERTICAL;
      const head = tube(x, z, radius, radius * 0.92, foot, up(height - 0.05), CHARCOAL, SOLID);
      const tip = batch.push(x, up(height), z, 0, 1, 0, CAP, 0, 0, SOLID);
      for (let i = 0; i < sides; i++) batch.index.push(tip, head + ((i + 1) % sides), head + i);
      // The reflective ring.
      tube(x, z, radius * 1.12, radius * 1.12, up(0.64), up(0.76), BAND, DIM);
    }
    if (!apron) continue;
    const first = count();
    for (const [x, z] of apron)
      batch.push(x, ground(x, z) + APRON_LIFT, z, 0, 1, 0, GRANITE, 0, 0, SOLID);
    for (let i = 2; i < apron.length; i++) batch.index.push(first, first + i - 1, first + i);
  }
  return {
    landings,
    vertices: count() - start,
    posts: landings.flatMap(({ posts }) =>
      posts.map(([x, z]) => ({ x, z, y: ground(x, z), ex: 1, ez: 0, along: 0, across: 0, radius })),
    ),
  };
}
