// Leaves of the middle map trees: one small painted atlas, and the sprig of three cards that
// wears it. Everything is computed, so it needs neither a canvas nor a file.
import * as T from "three";

const TILE = 128,
  SIZE = TILE * 2,
  TAU = Math.PI * 2,
  GOLDEN = Math.PI * (3 - Math.sqrt(5));
// Column and row of each tile. The first one is solid white, for all that has no texture.
const tiles = { plain: [0, 0], leaf: [1, 0], needle: [0, 1], flower: [1, 1] };

/** Where bark and crown hearts sample the atlas. */
export const PLAIN_UV = [0.25, 0.25];
/** The same white for modelled leaves, a hair aside: the shader lets light through beyond GLOW. */
export const LEAF_UV = [0.2506, 0.25];
const GLOW = 0.2503;

const { clamp, lerp } = T.MathUtils;
const srgb = (x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);

function random(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Linear light and cover of one tile, painted from the shaded leaflets up to the sunlit ones. */
function paintTile(kind) {
  const light = new Float32Array(TILE * TILE).fill(0.6),
    cover = new Float32Array(TILE * TILE),
    rand = random(kind.length * 7919);
  // A blade from (x, y) along `angle`, in texels.
  const blade = (x, y, angle, length, width, shade) => {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      cx = x + (c * length) / 2,
      cy = y + (s * length) / 2,
      r = length / 2 + width + 1;
    for (let j = Math.max(2, Math.floor(cy - r)); j <= Math.min(TILE - 3, cy + r); j++)
      for (let i = Math.max(2, Math.floor(cx - r)); i <= Math.min(TILE - 3, cx + r); i++) {
        const along = ((i - x) * c + (j - y) * s) / length,
          side = (j - y) * c - (i - x) * s;
        if (along <= 0 || along >= 1) continue;
        const half = width * Math.sin(Math.PI * along ** 0.8),
          a = clamp(half - Math.abs(side) + 0.5, 0, 1);
        if (!a) continue;
        const rib = kind === "leaf" && Math.abs(side) < 0.5 ? 0.92 : 1,
          rim = 1 - 0.22 * (Math.abs(side) / (half + 0.5)) ** 2,
          fold = side > 0 ? 1.05 : 0.93,
          k = j * TILE + i;
        light[k] = lerp(light[k], shade * lerp(0.78, 1.08, along) * rib * rim * fold, a);
        cover[k] = Math.max(cover[k], a);
      }
  };
  if (kind === "leaf") {
    // A feathery spray that grows toward the first row: tiers of long blades, each lying on
    // the one below and catching more light, so that the whole reads as one soft gradient.
    const tiers = 5,
      row = 17;
    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / (tiers - 1),
        wide = lerp(0.3, 0.13, t) * TILE;
      for (let k = 0; k < row; k++) {
        const across = (((k * 7) % row) / (row - 1)) * 2 - 1, // from side to side, but not in order
          x = TILE / 2 + across * wide,
          y = TILE * (lerp(0.95, 0.5, t) - 0.1 * Math.abs(across) + (rand() - 0.5) * 0.07),
          length = TILE * lerp(0.36, 0.4, t) * (0.68 + rand() * 0.42) * (1 - 0.25 * Math.abs(across));
        blade(x, y, -Math.PI / 2 + across * 0.62 + (rand() - 0.5) * 0.36, length, 3.1 + rand() * 1.5, lerp(0.56, 0.95, t) * (0.94 + rand() * 0.1));
      }
    }
    return { light, cover };
  }
  const count = { needle: 60, flower: 74 }[kind];
  for (let i = 0; i < count; i++) {
    // Back to front, each layer covers the sprig anew and a little less far out.
    const layer = i / count,
      a = i * GOLDEN + (rand() - 0.5) * 0.5,
      // Tips stay inside the tile, so that the sprig ends in leaves and not in a straight cut.
      r = Math.sqrt(rand()) * TILE * lerp(0.34, 0.29, layer),
      x = TILE / 2 + Math.cos(a) * r,
      y = TILE / 2 + Math.sin(a) * r,
      shade = lerp(0.42, 0.98, layer) * (0.88 + rand() * 0.2);
    if (kind === "needle")
      for (let k = 0; k < 13; k++)
        blade(x, y, a + (k / 12 - 0.5) * 3.6, 14 + rand() * 6, 1.1, shade * (0.85 + rand() * 0.25));
    else
      for (let k = 0; k < 5; k++)
        blade(x, y, a + (k / 5) * TAU, 7.5, 2.9, lerp(0.7, 1, layer) * (0.94 + rand() * 0.1));
  }
  return { light, cover };
}

let atlas;
/** The atlas, shared by all maps. Its paint is a neutral light that the vertex colors tint. */
export function leafAtlas() {
  if (atlas) return atlas;
  const data = new Uint8Array(SIZE * SIZE * 4).fill(255);
  for (const [kind, [column, row]] of Object.entries(tiles)) {
    if (kind === "plain") continue;
    const { light, cover } = paintTile(kind);
    for (let k = 0; k < light.length; k++) {
      const at = ((row * TILE + Math.floor(k / TILE)) * SIZE + column * TILE + (k % TILE)) * 4;
      // Clear texels keep a middle tone, so that no rim turns dark in the mipmaps.
      data.fill(Math.round(srgb(clamp(light[k], 0, 1))), at, at + 3);
      data[at + 3] = Math.round(cover[k] * 255);
    }
  }
  atlas = new T.DataTexture(data, SIZE, SIZE, T.RGBAFormat);
  atlas.name = "mini-leaves";
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.magFilter = T.LinearFilter;
  atlas.minFilter = T.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = 4;
  atlas.needsUpdate = true;
  return atlas;
}

/**
 * One sprig along +Y with about unit reach: a folded card that lies on the cushion and two that
 * rise from it. Normals lean to +Y, as those of the sprigs of miniature.js do.
 */
export function sprigCards(kind) {
  const position = [],
    normal = [],
    color = [],
    uv = [],
    index = [],
    up = new T.Vector3(0, 1, 0),
    [column, row] = tiles[kind];
  for (const [turn, tilt, half, lift] of [
    [0.15, 0.15, 1.02, 0.04],
    [-0.45, 1.05, 0.9, 0.34],
    [0.6, 1.2, 0.84, 0.38],
  ]) {
    const spin = new T.Quaternion()
        .setFromAxisAngle(up, turn)
        .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), tilt)),
      soft = up.clone().applyQuaternion(spin).lerp(up, 0.6).normalize(),
      first = position.length / 3;
    for (const [x, z] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) {
      const p = new T.Vector3(x * half, x === z ? 0.08 : -0.2, z * half).applyQuaternion(spin),
        light = clamp(0.94 + p.y * 0.22, 0.74, 1.08);
      position.push(p.x, p.y + lift, p.z);
      normal.push(soft.x, soft.y, soft.z);
      color.push(light, light, light);
      uv.push((column + 0.5 + x * 0.49) / 2, (row + 0.5 + z * 0.49) / 2);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const g = new T.BufferGeometry();
  g.name = "cards";
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["color", color, 3], ["uv", uv, 2]])
    g.setAttribute(name, new T.Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}

/** A material for map trees: cut-out cards and solid wood in one draw call. */
export function miniTreeMaterial() {
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: leafAtlas(),
    alphaTest: 0.35,
  });
  // Both faces of a card take the light of their cushion. The solid tile keeps two sides.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      T.ShaderChunk.normal_fragment_begin.replace(
        "gl_FrontFacing ?",
        "gl_FrontFacing || max(vMapUv.x, vMapUv.y) > 0.5 ?",
      ),
    )
      // Sunlight glows through the rim of a crown where its leaves are turned from the sun.
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
#if NUM_DIR_LIGHTS > 0
  if(max(vMapUv.x,vMapUv.y)>${GLOW}){
    vec3 toEye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    float edge=1.-abs(dot(normal,toEye));
    float behind=clamp(.4-dot(normal,directionalLights[0].direction),0.,1.);
    totalEmissiveRadiance+=diffuseColor.rgb*directionalLights[0].color*vec3(.26,.25,.13)*edge*behind;
  }
#endif`,
      );
  };
  return material;
}
