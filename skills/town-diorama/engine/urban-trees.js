// The close-up tree of the regional map: a street tree with a forked trunk and three
// uneven masses of leaves, fringed with sprays. One geometry serves every instance, which
// foliage-detail.js grows into the habit of its species. Also the leaf colors of both the
// close-up and the far canopy, by season.
import * as T from "three";
import {
  crownDetail,
  dressFoliage,
  markFar,
  markSpecies,
  PART,
  setFoliageSeason,
} from "./foliage-detail.js";
import { isMobile } from "./quality.js";
import { alpine, southern } from "./theme.js";

export const leaves = [
  "#5c8338",
  "#447536",
  "#789736",
  "#2f673a",
  "#90ae40",
  "#265d3a",
  "#41763f",
].map((c) => new T.Color(c));

const mean = leaves
  .reduce((sum, c) => sum.add(c), new T.Color(0, 0, 0))
  .multiplyScalar(1 / leaves.length);
// Close-up crowns stay closer to the mean leaf. The bark is divided by that mean, which
// foliageMaterial() puts in place of the leaf color: brown whatever the season.
export const crowns = leaves.map((c) => c.clone().lerp(mean, 0.2));
const brown = new T.Color("#7d6753");
const bark = [brown.r / mean.r, brown.g / mean.g, brown.b / mean.b];

const MIDDLE = 1.72; // height of the crown's middle, in crown radii
// [sides, axis, distance from the middle, radius, height / radius, closed]. The open
// backs of the two side masses lie inside the main one.
export const masses = [
  [5, [0.5, 0.85, 0.2], 0, 0.74, 1.22, true],
  [4, [-0.83, -0.34, 0.44], 0.46, 0.55, 1, false],
  [3, [0.76, 0.3, -0.57], 0.48, 0.52, 1, false],
];
// [sides, foot, tip, radius of the foot]
const limbs = [
  [4, [0, -0.15, 0], [-0.27, 1.5, 0.1], 0.15],
  [3, [-0.08, 0.42, 0.03], [0.42, 1.45, -0.3], 0.08],
];

/**
 * Fewer sides, and one of the side masses, for trees that are some ten pixels tall. They
 * are wider but no taller, since a ring of four corners encloses less than one of five.
 */
const smallMasses = [[4, 1.1], [3, 1.15]].map(([sides, wider], i) => {
  const [, axis, distance, radius, tall, closed] = masses[i];
  return [sides, axis, distance, radius * wider, tall / wider, closed];
});

/**
 * The tree in units of its crown radius: 72 triangles, or 60 if `compact`. The `small` one of
 * 32 stands in for it where a view shows several chunks at once.
 */
export function urbanTree(compact = typeof window !== "undefined" && isMobile(), small = false) {
  const position = [],
    normal = [],
    color = [],
    leaf = []; // place on a spray, and the part of the tree
  const u = new T.Vector3(),
    v = new T.Vector3();
  /** Corners of a ring around `axis`, counterclockwise as seen from its tip. */
  function ring(axis, sides, turn, along, radius) {
    u.set(axis.z, 0.3, -axis.x).cross(axis).normalize();
    v.crossVectors(axis, u);
    return Array.from({ length: sides }, (_, i) => {
      const a = ((i + turn) / sides) * 2 * Math.PI;
      return axis
        .clone()
        .multiplyScalar(along)
        .addScaledVector(u, Math.cos(a) * radius)
        .addScaledVector(v, Math.sin(a) * radius);
    });
  }
  function add(p, n, rgb, part, x = 0, y = 0) {
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    color.push(...rgb);
    leaf.push(x, y, part);
  }
  // Sunlit tops over shaded undersides set the masses apart.
  function shaded(p, n) {
    const light = 0.79 + 0.17 * n.y + 0.09 * (p.y - MIDDLE);
    return [light, light * 1.02, light * 0.92];
  }
  for (const [sides, direction, distance, radius, tall, closed] of small ? smallMasses : masses) {
    const axis = new T.Vector3(...direction).normalize();
    const center = axis.clone().multiplyScalar(distance);
    center.y += MIDDLE;
    // The rings of an icosahedron, with fewer sides for the smaller masses.
    const outer = ring(axis, sides, 0, 0.447, 0.894),
      inner = ring(axis, sides, 0.5, -0.447, 0.894);
    const corners = [];
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      corners.push(axis, outer[i], outer[j]);
      corners.push(outer[i], inner[i], outer[j], inner[i], inner[j], outer[j]);
      if (closed) corners.push(axis.clone().negate(), inner[j], inner[i]);
    }
    for (const c of corners) {
      const n = c.clone().setY(c.y / tall).normalize();
      const p = c.clone().multiplyScalar(radius).setY(c.y * radius * tall).add(center);
      add(p, n, shaded(p, n), PART.crown);
    }
  }
  for (const [sides, from, to, radius] of small ? [[3, ...limbs[0].slice(1)]] : limbs) {
    const foot = new T.Vector3(...from),
      tip = new T.Vector3(...to);
    const base = ring(tip.clone().sub(foot).normalize(), sides, 0.5, 0, 1);
    for (let i = 0; i < sides; i++) {
      const a = base[i],
        b = base[(i + 1) % sides];
      add(a.clone().multiplyScalar(radius).add(foot), a, bark, PART.bark);
      add(b.clone().multiplyScalar(radius).add(foot), b, bark, PART.bark);
      add(tip, a.clone().add(b).normalize(), bark, PART.bark);
    }
  }
  // The small tree keeps some branches, or it would be a bare pole in winter.
  const detail = crownDetail(masses, MIDDLE, compact || small);
  for (const { part, corners } of small ? detail.filter((o) => o.part === PART.branch) : detail)
    for (const [p, n, x, y] of corners)
      // The material colors the branches.
      add(p, n, part === PART.spray ? shaded(p, n) : [1, 1, 1], part, x, y);
  const g = new T.BufferGeometry();
  g.setAttribute("leaf", new T.Float32BufferAttribute(leaf, 3));
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  return g;
}

const part = (n) => n - Math.floor(n);
// Numbers just below 1 may have been rounded up to it.
const pick = (list, n) => list[Math.min(list.length - 1, Math.floor(n * list.length))];
/**
 * Look of one tree. `tint` is its own random number and `stand`, if any, that of the
 * road it lines: such trees share a leaf color and grow to nearly the same height.
 */
export function treeLook(tint, stand) {
  const own = part(tint * 13),
    planted = stand !== undefined;
  return {
    leaf: pick(crowns, planted ? stand : tint),
    shade: 0.94 + 0.12 * part(tint * 29),
    height: planted ? 0.92 + 0.16 * part(stand * 13) + 0.1 * own : 0.85 + 0.4 * own,
    depth: 0.88 + 0.12 * part(tint * 53), // of the crown, against its width
  };
}

const palette = (...colors) => colors.map((c) => new T.Color(c));
const bare = palette("#94877a", "#a0917f", "#897f73"); // twigs and withered leaves
// Muted on purpose: whole stands share a species, so the hue carries from far away.
const species = {
  pine: {
    spring: palette("#5f8a58", "#67925a", "#567f54"),
    autumn: palette("#50744f", "#597c50", "#486a4b"),
    winter: palette("#4d6b58", "#56735c", "#466252"),
  },
  fir: {
    spring: palette("#466f4c", "#4e7850", "#3e6545"),
    autumn: palette("#3c6350", "#446b50", "#365a49"),
    winter: palette("#435c50", "#4b6455", "#3d554a"),
  },
  oak: {
    spring: palette("#9dbb62", "#a8c26c", "#91b25d"),
    autumn: palette("#b38a48", "#a67a40", "#bd9850"),
    winter: bare,
  },
  ginkgo: {
    spring: palette("#a6c765", "#b2cd70", "#9abf60"),
    autumn: palette("#d8ae45", "#cda23f", "#dfb953"),
    winter: bare,
  },
  maple: {
    spring: palette("#93b35c", "#a1ba66", "#88aa58"),
    autumn: palette("#ab5638", "#b8653d", "#9d4c36"),
    winter: bare,
  },
  cherry: {
    spring: palette("#efc8cf", "#f2d6d9", "#e8bac4"),
    autumn: palette("#b96f42", "#c17e4a", "#ad623e"),
    winter: bare,
  },
  zelkova: {
    spring: palette("#98b95f", "#a4c069", "#8bae58"),
    autumn: palette("#b5743f", "#a9683a", "#bf8347"),
    winter: bare,
  },
};

const FIRS = alpine ? 0.56 : southern ? 0.8 : 0.93; // the higher, the fewer: a tenth or so of the trees that line no road
const WILD = 0.09; // of the leafy trees of a wood are cherries, in some places twice as many
const lattice = (i, j) => part(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
/** Smooth noise from 0 to 1 that turns over about once a unit. */
function patch(x, z) {
  const { lerp, smoothstep } = T.MathUtils;
  const i = Math.floor(x),
    j = Math.floor(z);
  const u = smoothstep(x - i, 0, 1),
    v = smoothstep(z - j, 0, 1);
  return lerp(
    lerp(lattice(i, j), lattice(i + 1, j), u),
    lerp(lattice(i, j + 1), lattice(i + 1, j + 1), u),
    v,
  );
}

/** Added to the `stand` of a row that is of pines. */
export const PINES = 1;
/**
 * Species of a tree. A road has one from end to end. Elsewhere the place decides, so
 * the woods hold stands of 50 to 300 m, with some of their neighbors among them, and the far
 * canopy agrees with the close-up.
 */
export function speciesAt(x, z, tint, stand) {
  if (stand !== undefined) {
    if (stand > 1) return "pine"; // see PINES
    const kind = part(stand * 97);
    if (kind < 0.38) return "ginkgo";
    if (kind < 0.62) return "zelkova";
    if (kind < 0.7) return "oak";
    return kind < 0.9 ? "maple" : "cherry";
  }
  // Firs stand together by the dozen, and alone among all others. In the high mountains most trees are firs.
  if (patch(x * 1.9 - 8.3, z * 1.9 + 51.1) + 0.34 * part(tint * 43) > FIRS) return "fir";
  const stray = part(tint * 71) - 0.5; // mixes neighbors along their border
  if (patch(x * 0.55, z * 0.55) + 0.14 * stray > 0.6) return "pine";
  // A few wild cherries, which nobody sees until spring.
  if (part(tint * 61) < WILD * 2 * patch(x * 1.3 + 5.2, z * 1.3 + 11.9)) return "cherry";
  const place = patch(x * 1.7 + 37.4, z * 1.7 - 19.7) + 0.42 * stray;
  if (place < 0.3) return "ginkgo";
  return place > 0.66 ? "maple" : "oak";
}

/** Leaf color of one tree, written to `out`. `near` is the close-up tree. */
export function leafColor(out, season, x, z, tint, stand, near) {
  const look = near ? treeLook(tint, stand) : null;
  if (season === "summer") out.copy(look ? look.leaf : pick(leaves, tint));
  else out.copy(pick(species[speciesAt(x, z, tint, stand)][season], stand ?? tint));
  return look ? out.multiplyScalar(look.shade) : out;
}

/**
 * Remember `[x, z, r, tint, stand]` of every instance for paintGrove(), and give each,
 * already in place, the habit of its species.
 */
export function plantGrove(mesh, list, near, light = () => 1) {
  const seeds = new Float32Array(list.length * 2),
    at = mesh.instanceMatrix.array;
  list.forEach(([, , , tint, stand = -1], i) => {
    seeds[i * 2] = tint;
    seeds[i * 2 + 1] = stand;
    // From the rounded numbers that paintGrove() reads, so that shape and color agree.
    const [t, s] = seeds.subarray(i * 2, i * 2 + 2);
    const kind = speciesAt(at[i * 16 + 12], at[i * 16 + 14], t, s < 0 ? undefined : s);
    markSpecies(at, i, kind);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (!near) markFar(mesh.geometry);
  mesh.customDepthMaterial = mesh.material.userData.depth;
  mesh.userData.grove = { seeds, near, lights: Float32Array.from(list, ([x, z]) => light(x, z)) };
}

const paint = new T.Color();
/** Color a planted grove for a season, in the buffer it already has. */
export function paintGrove(mesh, season) {
  const { seeds, near, lights } = mesh.userData.grove,
    at = mesh.instanceMatrix.array;
  for (let i = 0; i < mesh.count; i++) {
    const x = at[i * 16 + 12],
      z = at[i * 16 + 14],
      stand = seeds[i * 2 + 1];
    leafColor(paint, season, x, z, seeds[i * 2], stand < 0 ? undefined : stand, near);
    mesh.setColorAt(i, paint.multiplyScalar(lights[i]));
  }
  mesh.instanceColor.needsUpdate = true;
  setFoliageSeason(mesh.material, season);
}

/** Leaves take the instance color. Bark, the only part redder than green, does not. */
export function foliageMaterial() {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  // The climate leaves these colors alone instead of tinting them like lawns.
  material.userData.foliage = material.userData.leaves = true;
  const under = mean.toArray().map((n) => n.toFixed(4)).join();
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <color_vertex>",
      `#include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        if(color.r>color.g)vColor.rgb=color.rgb*vec3(${under});
      #endif`,
    );
  };
  return dressFoliage(material, brown);
}
