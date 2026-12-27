// Lush crowns for the groves of the regional map, near and far. It works on top of
// urban-trees.js and leaves it unchanged: no draw call, texture or
// instance buffer is added. Call it once, before any grove is planted or drawn.
import * as T from "three";
import { PART } from "./foliage-detail.js";
import { isMobile } from "./quality.js";
import { leaves, masses } from "./urban-trees.js";

const { clamp, smoothstep } = T.MathUtils;
const MIDDLE = 1.72; // height of the close-up crown's middle, as in urban-trees.js
const mean = leaves.reduce((sum, c) => sum.add(c), new T.Color(0, 0, 0)).multiplyScalar(1 / leaves.length);

// Directions of the clouds that make up a far crown, as large as SIZE and OFFSET out.
const clouds = [
  [0.12, 1, -0.1],
  [0.95, 0.28, 0.2],
  [-0.6, 0.1, 0.8],
  [-0.4, 0.38, -0.85],
  [0.45, -0.5, -0.6],
].map((d) => new T.Vector3(...d).normalize());
const OFFSET = 0.4,
  SIZE = 0.6,
  FLAT = 0.85; // height of a crown against its width
/** Distance to the outermost cloud along `d`, and that cloud. */
function cloudAt(d) {
  let reach = 0,
    cloud;
  for (const c of clouds) {
    const along = d.dot(c) * OFFSET,
      far = along + Math.sqrt(along * along - OFFSET ** 2 + SIZE ** 2);
    if (far > reach) [reach, cloud] = [far, c];
  }
  return { reach, cloud };
}

/** The far crown: 36 triangles on 20 shared vertices, or 20 on 12 if `compact`. */
function shapeCanopy(geometry, compact) {
  const sides = compact ? 5 : 6,
    rings = compact ? [-0.447, 0.447] : [-0.6, 0.08, 0.68];
  const directions = [new T.Vector3(0, -1, 0)];
  rings.forEach((y, j) => {
    for (let i = 0; i < sides; i++) {
      const a = ((i + j / 2) / sides) * 2 * Math.PI,
        r = Math.sqrt(1 - y * y);
      directions.push(new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }
  });
  directions.push(new T.Vector3(0, 1, 0));

  const position = [],
    normal = [],
    color = [],
    index = [];
  for (const d of directions) {
    const { reach, cloud } = cloudAt(d);
    const p = d.clone().multiplyScalar(Math.max(reach, 0.76));
    const n = p.clone().addScaledVector(cloud, -OFFSET).normalize().add(d);
    n.y /= FLAT;
    n.normalize();
    // Undersides and the folds between clouds lie in shade.
    const light = (0.75 + 0.24 * p.y) * (0.8 + 0.2 * smoothstep(reach, 0.72, 0.95)),
      top = smoothstep(p.y, -0.6, 0.8),
      taper = 1 - 0.1 * smoothstep(p.y, -0.1, 0.7);
    position.push(p.x * taper, p.y * FLAT + 0.5, p.z * taper);
    normal.push(n.x, n.y, n.z);
    color.push(light * 0.97, light * 1.02, light * (0.78 + 0.18 * top));
  }
  const top = directions.length - 1,
    at = (j, i) => 1 + j * sides + (i % sides);
  for (let i = 0; i < sides; i++) {
    index.push(0, at(0, i), at(0, i + 1));
    for (let j = 0; j + 1 < rings.length; j++) {
      index.push(at(j, i), at(j + 1, i), at(j, i + 1));
      index.push(at(j, i + 1), at(j + 1, i), at(j + 1, i + 1));
    }
    index.push(top, at(rings.length - 1, i + 1), at(rings.length - 1, i));
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  geometry.boundingBox = geometry.boundingSphere = null;
}

/** Shade the folds between the masses, and light the sprays with the mass below, in place. */
function shadeTree({ attributes: { position, color, leaf } }) {
  const p = new T.Vector3(),
    axis = new T.Vector3();
  for (let i = 0; i < color.count; i++) {
    const part = leaf.getZ(i);
    let light = 1;
    if (part === PART.crown) {
      let buried = 0;
      for (const [, direction, distance, radius, tall] of masses) {
        axis.set(...direction).setLength(distance);
        p.fromBufferAttribute(position, i).sub(axis);
        p.y = (p.y - MIDDLE) / tall;
        buried = Math.max(buried, 1 - p.length() / radius);
      }
      light = 1 - 0.3 * clamp(buried * 2.5, 0, 1);
    } else if (part === PART.spray) light = 0.9 + 0.15 * smoothstep(position.getY(i), 1.1, 2.4);
    else continue; // Bark is told by its color.
    color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
  }
  color.needsUpdate = true;
}

// [from, to] in the shaders of foliage-detail.js. The test checks that each is found.
/** Shape, alike in color and shadow. */
const vertexShape = [
  // The crown hangs lower around its trunk, which would look like a pole.
  "stretch=vec3(width,habit.w,width);",
  `if(leaf.z>.5&&leaf.z<1.5)y-=.16*(1.-smoothstep(.85,1.7,position.y));
  // Narrower above, and drawn in on one side or another.
  if(!far)width*=1.-.12*smoothstep(1.7,2.6,position.y)
    -.07*smoothstep(.9,1.5,position.y)*(.5+.5*sin(position.x*2.1+position.z*2.7+tree));
  stretch=vec3(width,habit.w,width);
  // Neighbors share the light of their stand. It travels as the fraction of the tree's number,
  // which the leafwork rounds away.
  #ifdef USE_INSTANCING
    vec2 place=instanceMatrix[3].xz;
    tree+=.4*sin(place.x*3.1+1.3*sin(place.y*2.3))*cos(place.y*2.7-place.x*.9);
  #endif`,
];
/** Far crowns come as close to the mean leaf as the close-ups, instead of speckling the woods. */
const vertexColor = [
  "if(leaf.z>3.5)vColor.rgb=",
  `
  #ifdef USE_INSTANCING_COLOR
    if(leaf.z>2.5&&leaf.z<3.5)
      vColor.rgb=color.rgb*mix(instanceColor.rgb,vec3(${mean.toArray().map((n) => n.toFixed(4))}),.3*foliageSeason.y);
  #endif
  if(leaf.z>3.5)vColor.rgb=`,
];
const fragmentShape = [
  // A spray is a broad, lobed tuft with leaves around it, rather than a round clump.
  "if(spray)work.x=mix(1.-length(p)*leafTuft/2.6,work.x,detail);",
  `if(spray){
    vec2 q=p*leafTuft;
    float tuft=1.-length(q*mix(vec2(1.),vec2(.84,1.28),detail))/(mix(2.6,1.9,detail)+.42*detail*sin(q.x*2.6+vLeaf.w)*sin(q.y*2.6-vLeaf.w));
    if(work.x<0.)work.y*=.4;
    work.x=max(tuft,mix(tuft,work.x,detail));
  }`,
];
const colorPass = [
  // Sunlit clouds over deep shade. Its derivative comes before any discard.
  [
    "void main() {",
    `uniform vec2 foliageSeason;
vec3 groveLight(){
  float seen=1.-smoothstep(1.5,5.,length(fwidth(vCrown)));
  float tree=floor(vLeaf.w+.5),stand=(vLeaf.w-tree)*2.5;
  // Two or three broad boughs to a crown, in leaning storeys.
  vec3 q=vCrown*.36+tree*vec3(1.7,.9,2.3);
  q=sin(q+sin(q.yzx*.7));
  float cloud=dot(q,q.yzx)*seen;
  float storey=sin(vCrown.y*1.05+vCrown.x*.22-vCrown.z*.17+tree)*seen;
  float up=vFacing.y/max(length(vFacing),.01);
  float high=vCrown.y*.125-(vLeaf.z>2.5?.5:${MIDDLE});
  float sun=smoothstep(-.9,1.05,.55*up+.4*high+.34*cloud+.2*storey);
  // Blue-green shade is for summer alone: it would muddy blossoms and autumn leaves.
  vec3 shade=mix(vec3(.66,.66,.7),vec3(.38,.54,.52),foliageSeason.y);
  vec3 light=mix(vec3(1.2,1.16,1.06),vec3(1.12,1.15,.84),foliageSeason.y);
  return mix(shade,light,sun)*(1.+stand*vec3(.09,.07,.03));
}
void main() {`,
  ],
  ["vec3 cover=leafCover(leafy);", "vec3 crownLight=groveLight();\nvec3 cover=leafCover(leafy);"],
  ["<.34*cover.z", "<(leafTuft>1.?.5:.22)*cover.z"],
  // Seen from further away, tufts thin out toward the outline, which hides its few corners.
  [
    "if(open&&cover.x<0.)discard;",
    `float ragged=leafTuft>1.&&vLeaf.z<1.5&&vHabit.y<.5?max(0.,.5-abs(dot(normalize(vNormal),eye)))*1.7*cover.z:0.;
          if(open&&cover.x<ragged)discard;`,
  ],
  // Soft gaps instead of dark stencils. Bare twigs keep their own color.
  [
    "diffuseColor.rgb*=mix(1.,cover.x<0.?.7:.94+.26*cover.y,cover.z);",
    `float leafTone=.82+.42*cover.y*smoothstep(0.,.5,cover.x)+.06*cover.y;
          if(leafTuft>1.)leafTone=.7+.34*cover.y+.34*smoothstep(0.,.7,cover.x);
          diffuseColor.rgb*=mix(1.,cover.x<0.?.7:leafTone,cover.z);
          if(vHabit.y<.5)diffuseColor.rgb*=crownLight;
          // Thin leaves glow along the sunlit parts of a near crown's rim.
          float thin=1.-abs(dot(normalize(vNormal),eye));
          if(vHabit.y<.5&&vLeaf.z<2.5)
            diffuseColor.rgb*=1.+vec3(.3,.27,.08)*thin*thin*smoothstep(.75,1.1,crownLight.g);`,
  ],
  ["!gl_FrontFacing)diffuseColor.rgb*=.62;", "!gl_FrontFacing)diffuseColor.rgb*=.76;"],
];

function patch(material, name, fragments) {
  const compile = material.onBeforeCompile,
    key = name + material.customProgramCacheKey();
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    // The depth pass has no colors, so the second change finds nothing there.
    shader.vertexShader = shader.vertexShader.replace(...vertexShape).replace(...vertexColor);
    for (const change of fragments)
      shader.fragmentShader = shader.fragmentShader.replace(...change);
  };
  material.needsUpdate = true;
}

/**
 * Dress the foliageMaterial(), urbanTree() and far crown of one map, in place. The close-up
 * keeps its buffers and their layout, the far crown gets a new shape within its old bounds.
 */
export function dressMapGroves(
  material,
  nearGeometry,
  farGeometry,
  compact = typeof window !== "undefined" && isMobile(),
) {
  [nearGeometry].flat().forEach(shadeTree); // one, or one for each distance
  shapeCanopy(farGeometry, compact);
  patch(material, "grove", [fragmentShape, ...colorPass]);
  patch(material.userData.depth, "grove-depth", [fragmentShape]);
}
