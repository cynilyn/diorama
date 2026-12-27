// The trees of miniature.js, baked for a whole town: wood, crown and leaves become
// one vertex-colored geometry for miniTreeMaterial(), which can instance it. Both tiers grow from
// the same seed, so a tree keeps its limbs and cushions when it changes tier.
import * as T from "three";
import { southern } from "./theme.js";
import { makeTree } from "./miniature.js";
import { LEAF_UV, PLAIN_UV, sprigCards } from "./mini-leaf.js";

const HEIGHT = 2.65,
  REACH = [0.95, 1.1]; // radius of a crown, within the room cleared for it
const FIR = 1.18; // width of a fir at its foot, against that of the others
const CYPRESS = 0.36; // width of the slender tree that stands for it in the south
const MODEL = { height: 5.8, radius: 2.25 }; // of makeTree(), before it is baked
const { clamp, lerp, smoothstep } = T.MathUtils;

// `compact` is for phones. makeTree() explains the numbers.
const details = {
  // Many small sprigs on the wood of the tree itself.
  hero: { sprigs: 760, spread: 1.75, blades: 3, cushion: 6 },
  heroCompact: { sprigs: 380, spread: 2.15, blades: 3, cushion: 5, sides: [8, 5, 3], steps: [10, 5, 2] },
  // Fewer, broader sprigs pay for the twigs that show between the boughs.
  middle: { sprigs: 230, spread: 2.5, blades: 3, cushion: 5, sides: [6, 4, 3], steps: [7, 3, 1] },
  middleCompact: { sprigs: 130, spread: 2.8, blades: 3, cushion: 4, sides: [5, 3], steps: [5, 2] },
};
// A pine has twice the cushions of the others.
const pine = {
  middle: { cushion: 4, sprigs: 180, spread: 2.3, sides: [6, 4], steps: [7, 3] },
  middleCompact: { cushion: 3, sprigs: 100 },
};

/**
 * Turns every sprig so that its blades point up and out of the crown, give or take some 35
 * degrees. The outline frays into the feathery sprays that a crown shows from above.
 */
function combSprigs({ instanceMatrix: { array }, count }, needles) {
  const out = new T.Vector3(),
    tip = new T.Vector3(),
    side = new T.Vector3();
  for (let i = 0; i < count; i++) {
    const m = i * 16,
      size = Math.hypot(array[m + 4], array[m + 5], array[m + 6]);
    out.fromArray(array, m + 4).divideScalar(size);
    // Up along the surface; on top of the crown away from its middle.
    tip.set(array[m + 12] * 0.32, needles ? 0.35 : 0.8, array[m + 14] * 0.32).addScaledVector(out, -tip.dot(out));
    if (tip.lengthSq() < 0.01) tip.set(out.y, -out.x, 0);
    tip.normalize();
    // The old direction is as good as a random number.
    tip.applyAxisAngle(out, (array[m] / size) * 0.6);
    side.crossVectors(tip, out).normalize().multiplyScalar(size);
    tip.multiplyScalar(-size); // the tips of a card are at -Z
    side.toArray(array, m);
    tip.toArray(array, m + 8);
  }
}

/**
 * Gives a middle tree cards of many small leaves instead of its broad blades. The hearts of its
 * cushions sink into their shade, flat enough to leave gaps between the boughs.
 */
function dressMiddle([, heart, leaves], kind) {
  leaves.geometry.dispose();
  leaves.geometry = sprigCards(kind);
  heart.geometry.scale(0.84, 0.74, 0.84);
  // Its paint is a cold green, which would show as beads between the sprays.
  const shade = heart.instanceColor.array;
  for (let i = 0; i < shade.length; i++) shade[i] *= [0.8, 0.56, 0.4][i % 3];
}

/**
 * Moves a point of the model into broad boughs with bays between them, gathered in leaning
 * storeys. One smooth field for wood, cushions and sprigs keeps them connected, in every tier.
 * Returns the light there, and how far the bough stands out, from -1 to 1.
 */
function bough(p, needles) {
  const { x, y, z } = p,
    h = y / MODEL.height,
    a = Math.atan2(z, x),
    amount = needles ? 0.45 : 1, // the shelves of a pine are storeys already
    crown = amount * smoothstep(h, 0.28, 0.5),
    rim = smoothstep(Math.hypot(x, z) / MODEL.radius, 0.15, 0.75),
    wave = rim * (0.6 * Math.sin(a * 2 + h * 2.6 + 0.4) + 0.4 * Math.sin(a * 3 - h * 4.1 + 1.7)),
    storey = needles ? 0 : Math.sin(h * 16.3 - 0.56 + x * 0.9 - z * 0.7),
    spread = 1 + crown * (0.27 * wave - 0.09 * rim);
  p.set(x * spread + 0.18 * amount * smoothstep(h, 0.5, 1), y - 0.23 * crown * storey, z * spread);
  return { light: 1 + crown * (0.14 * storey + 0.12 * wave), out: crown * wave };
}

/**
 * Grows the boughs. The paint of the sprigs gathers around that of their cushion, so that a
 * crown reads as a few masses of light and shade instead of speckles.
 */
function growBoughs([wood, heart, leaves], needles, gain) {
  const p = new T.Vector3(),
    { position } = wood.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    bough(p.fromBufferAttribute(position, i), needles);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  wood.geometry.computeVertexNormals();

  const hearts = heart.instanceMatrix.array,
    at = leaves.instanceMatrix.array,
    paint = leaves.instanceColor.array,
    sums = Array.from({ length: heart.count }, () => [0, 0, 0, 0]),
    owner = Array.from({ length: leaves.count }, (_, i) => {
      let best = 0,
        near = Infinity;
      for (let k = 0; k < heart.count; k++) {
        const away = [0, 1, 2].map((c) => (at[i * 16 + 12 + c] - hearts[k * 16 + 12 + c]) / hearts[k * 16 + c * 5]),
          far = Math.hypot(...away);
        if (far < near) [near, best] = [far, k];
      }
      for (let c = 0; c < 3; c++) sums[best][c] += paint[i * 3 + c];
      sums[best][3]++;
      return best;
    });

  for (let k = 0; k < heart.count; k++) {
    const { light } = bough(p.fromArray(hearts, k * 16 + 12), needles);
    p.toArray(hearts, k * 16 + 12);
    for (let c = 0; c < 3; c++) heart.instanceColor.array[k * 3 + c] *= light;
  }
  for (let i = 0; i < leaves.count; i++) {
    const m = i * 16,
      { light, out } = bough(p.fromArray(at, m + 12), needles),
      fine = i % 3 === 1, // a spray that rises from the bough and frays its outline
      size = (fine ? 0.82 : 1) * (1 + 0.14 * out),
      rise = fine ? (needles ? 0.2 : 0.5) : 0,
      sum = sums[owner[i]];
    for (let c = 0; c < 3; c++) at[m + 12 + c] = p.getComponent(c) + at[m + 4 + c] * rise;
    for (let c = 0; c < 12; c++) at[m + c] *= size;
    for (let c = 0; c < 3; c++)
      paint[i * 3 + c] = lerp(paint[i * 3 + c], sum[c] / sum[3], 0.88) * light * gain;
  }
}

/**
 * Leaves out the faces of the cushions that look into the crown, where the core and the
 * cushions opposite hide them. The shelves of a pine stand apart and stay whole.
 */
function openHearts(out, start, middle) {
  const [a, b, c] = [0, 1, 2].map(() => new T.Vector3()),
    away = new T.Vector3(),
    kept = [];
  for (let i = start; i < out.index.length; i += 3) {
    const ids = out.index.slice(i, i + 3);
    [a, b, c].forEach((p, k) => p.fromArray(out.position, ids[k] * 3));
    away.copy(a).add(b).add(c).divideScalar(3).sub(middle);
    const face = b.sub(a).cross(c.sub(a)).normalize();
    if (face.dot(away.normalize()) > -0.45) kept.push(...ids);
  }
  out.index.length = start;
  for (const k of kept) out.index.push(k);
}

/**
 * Tapers the crown and draws it in unevenly, wood and leaves alike, and lays blue-green shade
 * below and yellow light on top. Light from the side is left to the sun, as each tree is turned.
 */
function sculpt({ attributes: { position, normal, color } }, woodEnd, { pine, green }) {
  const shade = green ? [0.42, 0.55, 0.56] : [0.84, 0.82, 0.84],
    light = green ? [1.12, 1.1, 0.92] : [1.03, 1.03, 1.03];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i),
      h = position.getY(i) / HEIGHT,
      a = Math.atan2(z, x),
      dent = 0.05 * (0.5 + 0.5 * Math.sin(a * 3 + h * 4)) + 0.05 * (0.5 + 0.5 * Math.sin(a + 1)),
      pull = 1 - dent * smoothstep(h, 0.35, 0.6) - (pine ? 0.03 : 0.1) * smoothstep(h, 0.62, 1);
    if (i < woodEnd) {
      // The trunk is stout. Seen among houses it has to be slim.
      const slim = pull * lerp(0.6, 1, smoothstep(h, 0.25, 0.6));
      position.setXYZ(i, x * slim, position.getY(i), z * slim);
      continue;
    }
    position.setXYZ(i, x * pull, position.getY(i), z * pull);
    const sun = smoothstep(0.55 * clamp((h - 0.3) / 0.65, 0, 1) + 0.225 * (normal.getY(i) + 1), 0.2, 0.92),
      c = [color.getX(i), color.getY(i), color.getZ(i)],
      gray = green ? (0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]) * 0.05 * sun : 0,
      keep = green ? 1 - 0.05 * sun : 1;
    color.setXYZ(i, ...c.map((v, k) => Math.min(1.25, (v * keep + gray) * lerp(shade[k], light[k], sun))));
  }
}

/** Draws a round crown out into the spire of a fir, from just above the ground to its tip. */
function spire({ attributes: { position, color } }, woodEnd) {
  const [foot, low] = [0.3, 0.1]; // where the crown starts, in heights, before and after
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) / HEIGHT,
      up = h < foot ? (h * low) / foot : low + ((h - foot) * (1 - low)) / (1 - foot),
      // Boughs hang in storeys, each wider than the one above it.
      storey = 0.86 + 0.14 * Math.sin(up * 30),
      wide = southern ? CYPRESS * Math.min(1, 0.45 + up * 2.2) * (1.05 - up ** 3) : lerp(FIR, 0.05, smoothstep(up, 0, 1.1)) * (i < woodEnd ? 0.8 : storey);
    position.setXYZ(i, position.getX(i) * wide, up * HEIGHT, position.getZ(i) * wide);
    if (i >= woodEnd) color.setXYZ(i, color.getX(i) * 0.5, color.getY(i) * 0.7, color.getZ(i) * 0.74);
  }
}

/** Keeps the boughs within the agreed radius, whatever the tier. */
function fitReach(g) {
  const { position } = g.attributes;
  let wide = 0;
  for (let i = 0; i < position.count; i++) wide = Math.max(wide, Math.hypot(position.getX(i), position.getZ(i)));
  const size = clamp(wide, ...REACH) / wide;
  g.scale(size, 1, size);
}

/**
 * Appends every instance of `mesh` to `out`, with its transform and colors applied. One in `thin`
 * sprigs, among them those beneath the others, goes without its last card. 0 keeps all cards.
 */
function bake(mesh, out, thin) {
  const { position, normal, color, uv } = mesh.geometry.attributes,
    index = mesh.geometry.index,
    corners = index ? index.count : position.count,
    cards = mesh.geometry.name === "cards", // the only parts with a texture
    leaf = mesh.name === "leaves" && !cards,
    matrix = new T.Matrix4(),
    turn = new T.Matrix3(),
    p = new T.Vector3(),
    own = new T.Color(1, 1, 1),
    tint = new T.Color(1, 1, 1);
  for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
    const first = out.position.length / 3;
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(k, matrix);
      mesh.getColorAt(k, own);
    }
    turn.getNormalMatrix(matrix);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(matrix);
      out.position.push(p.x, p.y, p.z);
      p.fromBufferAttribute(normal, i).applyNormalMatrix(turn);
      out.normal.push(p.x, p.y, p.z);
      if (color) tint.fromBufferAttribute(color, i);
      out.color.push(tint.r * own.r, tint.g * own.g, tint.b * own.b);
      if (cards) out.uv.push(uv.getX(i), uv.getY(i));
      else out.uv.push(...(leaf ? LEAF_UV : PLAIN_UV));
    }
    const used = thin && cards && k % thin === 0 ? corners - 6 : corners;
    for (let i = 0; i < used; i++) {
      // Blades are wound with their backs outward. Turned around, a plain double-sided
      // material lights them by the normal of their cushion.
      const at = leaf ? corners - 1 - i : i;
      out.index.push(first + (index ? index.getX(at) : at));
    }
  }
}

/**
 * One tree as a single geometry: foot at the origin, 2.65 high and about 1 in radius.
 * `tier` is "hero" for the few largest trees nearby, "middle" for the rest. The caller
 * keeps and disposes of the geometry.
 */
export function makeMapTree({ species = "zelkova", season = "summer", tier = "middle", compact = false } = {}) {
  const key = (tier === "hero" ? "hero" : "middle") + (compact ? "Compact" : ""),
    detail = { ...details[key], ...(species === "pine" ? pine[key] : null) },
    fir = species === "fir", // grown as a zelkova, and evergreen
    tree = makeTree({ species: fir ? "zelkova" : species, season: fir ? "summer" : season, compact: true, detail }),
    out = { position: [], normal: [], color: [], uv: [], index: [] },
    needles = species === "pine",
    bloom = species === "cherry" && season === "spring",
    green = needles || fir || (season !== "autumn" && !bloom);
  // The middle tiers make up for the shade within the atlas.
  growBoughs(tree.children, needles, bloom ? 1.1 : 1.25);
  combSprigs(tree.children[2], needles);
  dressMiddle(tree.children, bloom ? "flower" : needles || fir ? "needle" : "leaf");
  let woodEnd = 0;
  for (const mesh of tree.children) {
    const start = out.index.length;
    // A pine keeps all faces of its cushions, so it saves on more of its cards.
    bake(mesh, out, compact ? (needles ? 2 : 4) : 0);
    if (mesh.name === "wood") woodEnd = out.position.length / 3;
    if (mesh.name === "crown-shade" && !needles) {
      // The first cushion is the core of the crown.
      const core = new T.Matrix4();
      mesh.getMatrixAt(0, core);
      openHearts(out, start, new T.Vector3().setFromMatrixPosition(core));
    }
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  const g = new T.BufferGeometry();
  for (const name of ["position", "normal", "color"])
    g.setAttribute(name, new T.Float32BufferAttribute(out[name], 3));
  g.setAttribute("uv", new T.Uint16BufferAttribute(out.uv.map((x) => Math.round(x * 65535)), 2, true));
  g.setIndex(out.index);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox,
    size = HEIGHT / (max.y - min.y);
  g.translate(0, -min.y, 0).scale(size, size, size);
  sculpt(g, woodEnd, { pine: needles, green });
  fitReach(g);
  if (fir) spire(g, woodEnd);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
