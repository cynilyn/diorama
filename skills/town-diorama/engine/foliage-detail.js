// Leafwork of the regional map's trees: the habit of each species, sprays of leaves that
// break up the crown's outline, and bare twigs in winter. All of it is drawn procedurally
// on one shared geometry, so a grove remains a single draw call without any texture.
import * as T from "three";
import { southern } from "./theme.js";

/** What a vertex belongs to, in the z of the `leaf` attribute. */
export const PART = { bark: 0, crown: 1, spray: 2, far: 3, branch: 4 };
/** Species by code. 0 is a tree of no particular kind. */
export const kinds = ["", "pine", "oak", "ginkgo", "maple", "cherry", "zelkova", "fir"];
// [width of the crown's foot, of its top, lift, vertical scale]. Widths never exceed 1,
// so that no species outgrows the room that was cleared for it.
export const habits = [
  [1, 1, 0, 1],
  [0.92, 1, 0.26, 0.8], // pine: an umbrella on a tall red trunk
  [1, 0.96, 0, 0.98], // oak: broad and round
  [0.92, 0.42, -0.1, 1.08], // ginkgo: a narrow cone
  [1, 0.8, -0.12, 0.92], // maple: a low dome
  [0.82, 1, -0.1, 0.8], // cherry: wide and spreading
  [0.58, 1, 0.08, 0.98], // zelkova: a vase
  southern ? [0.2, 0.2, -0.5, 1.6] : [0.8, 0.06, -0.45, 1.25], // a cypress in the south, or a fir: a spire down to the ground
].map((h) => new T.Vector4(...h));

const FORK = 0.8; // height below which only the trunk stands
/** Height of a point of the close-up tree once it has the habit of `code`. */
export function grownHeight(code, y) {
  const { z: lift, w: tall } = habits[code];
  return y > FORK ? FORK + lift + (y - FORK) * tall : y > 0 ? (y * (FORK + lift)) / FORK : y;
}

/** Radius of the circle that a spray's leaves keep to, inside its single triangle. */
export const SPRAY = 0.3;
/** Extra triangles of one tree: [sprays, branches]. Phones get fewer. */
export const extras = (compact) => (compact ? [8, 4] : [18, 6]);

/** Distance from the middle of the crown to its surface along `d`. */
function surface(masses, d) {
  let far = 0;
  for (const [, axis, distance, radius, tall] of masses) {
    const size = new T.Vector3(radius, radius * tall, radius).multiplyScalar(0.92);
    const from = new T.Vector3(...axis).setLength(1).multiplyScalar(-distance).divide(size);
    const way = d.clone().divide(size);
    const a = way.dot(way),
      b = from.dot(way),
      root = b * b - a * (from.dot(from) - 1);
    if (root > 0) far = Math.max(far, (Math.sqrt(root) - b) / a);
  }
  return far;
}

/**
 * Sprays and branches as triangles `{ part, corners: [[position, normal, x, y] * 3] }`.
 * Sprays stand out from the crown like shingles. Branches show once the leaves are gone.
 */
export function crownDetail(masses, middle, compact) {
  const [sprays, branches] = extras(compact),
    list = [];
  const toward = (i, y) => {
    const a = i * 2.39996 + 0.4,
      r = Math.sqrt(1 - y * y);
    return new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  };
  for (let i = 0; i < branches; i++) {
    const t = (i + 0.5) / branches,
      d = toward(i, 0.05 + 0.75 * t);
    // From the leaning trunk, see `limbs`, to just below the leaves.
    const foot = new T.Vector3(-0.14 - 0.1 * t, 0.75 + 0.55 * t, 0.05 + 0.04 * t);
    const tip = d.clone().multiplyScalar(surface(masses, d) * 0.93);
    tip.y += middle;
    const side = new T.Vector3(-d.z, 0, d.x).setLength(0.04);
    const corners = [foot.clone().sub(side), foot.clone().add(side), tip];
    const n = side.clone().cross(tip.clone().sub(foot)).normalize();
    list.push({ part: PART.branch, corners: corners.map((p) => [p, n, 0, 0]) });
  }
  for (let i = 0; i < sprays; i++) {
    const d = toward(i, 0.97 - (1.5 * (i + 0.5)) / sprays);
    const center = d.clone().multiplyScalar(surface(masses, d));
    const wide = Math.hypot(center.x, center.z),
      most = 1 - 0.85 * SPRAY; // the rest is lost to the tilt
    if (wide > most) center.multiply(new T.Vector3(most / wide, 1, most / wide));
    center.y = Math.min(2.5, center.y + middle);
    // Tilted to alternate sides, so that some of them face every view.
    const along = new T.Vector3(-d.z, 0, d.x).normalize();
    const facing = d
      .clone()
      .addScaledVector(along, i % 2 ? 0.8 : -0.8)
      .normalize();
    const u = new T.Vector3().crossVectors(along, facing).normalize(),
      v = new T.Vector3().crossVectors(facing, u);
    const corners = [0, 1, 2].map((k) => {
      const a = i + (k * 2 * Math.PI) / 3,
        // The corners of a triangle are twice as far out as its inscribed circle.
        x = 2 * Math.cos(a),
        y = 2 * Math.sin(a);
      const p = center
        .clone()
        .addScaledVector(u, x * SPRAY)
        .addScaledVector(v, y * SPRAY);
      return [p, d, x, y];
    });
    list.push({ part: PART.spray, corners });
  }
  return list;
}

const LEAN = 256;
/**
 * Note the species of an upright instance in its matrix as a slight lean, which the shader
 * reads and takes back. Neither the geometry nor the grove needs another buffer.
 */
export function markSpecies(matrices, i, kind) {
  const at = i * 16,
    lean = kinds.indexOf(kind) / LEAN;
  matrices[at + 4] = matrices[at] * lean;
  matrices[at + 6] = matrices[at + 2] * lean;
}
/** The code that markSpecies() left, computed as in the shader. */
export function markedSpecies(matrices, i) {
  const [x, , z, , u, , w] = matrices.subarray(i * 16, i * 16 + 7);
  return Math.floor(((x * u + z * w) / (x * x + z * z)) * LEAN + 0.5);
}

/** Tell the shader that a geometry without `leaf` is a far crown. */
export function markFar(geometry) {
  if (geometry.attributes.leaf) return;
  const { count } = geometry.attributes.position,
    leaf = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) leaf[i * 3 + 2] = PART.far;
  geometry.setAttribute("leaf", new T.BufferAttribute(leaf, 3));
}

const varyings = `
varying vec3 vCrown,vFacing;
varying vec4 vLeaf; // place on a spray, part, number of the tree
varying vec2 vHabit; // needles, bare
`;
const vertexHead = `
attribute vec3 leaf;
uniform vec4 habits[${habits.length}];
uniform vec2 foliageSeason; // winter, summer
${varyings}
vec3 grown,stretch;
float treeKind;
void growTree(){
  treeKind=0.;
  float tree=0.;
  #ifdef USE_INSTANCING
    vec3 across=instanceMatrix[0].xyz;
    treeKind=clamp(floor(dot(instanceMatrix[1].xyz,across)/dot(across,across)*${LEAN}.+.5),0.,${habits.length - 1}.);
    tree=floor(fract(dot(instanceMatrix[3].xz,vec2(71.37,53.91)))*64.);
  #endif
  vec4 habit=habits[int(treeKind)];
  bool far=leaf.z>2.5&&leaf.z<3.5;
  float y=position.y;
  float width=mix(habit.x,habit.y,far?smoothstep(-.3,1.3,y):smoothstep(${FORK},2.6,y));
  // No two crowns bulge alike.
  width*=.93+.07*sin(dot(position,vec3(3.1,2.3,-2.7))+tree);
  if(far)y=.5+(y-.5)*habit.w+habit.z*.3;
  else{
    width=mix(1.,width,smoothstep(.5,1.,y));
    y=y>${FORK}?${FORK}+habit.z+(y-${FORK})*habit.w:y>0.?y*(${FORK}+habit.z)/${FORK}:y;
  }
  stretch=vec3(width,habit.w,width);
  grown=vec3(position.x*width,y,position.z*width);
  vCrown=grown*8.;
  vFacing=normal;
  vLeaf=vec4(leaf,tree);
  float pine=treeKind==1.||treeKind==7.?1.:0.; // or any other with needles, all year
  vHabit=vec2(pine,foliageSeason.x*(1.-pine));
  grown.x-=treeKind/${LEAN}.*y;
}
`;
const fragmentHead = `${varyings}
/** Depth inside the nearest leaf, negative between them, and the tone of that leaf. */
vec2 leafwork(vec2 p,vec2 size,float edge){
  vec2 best=vec2(-1.,.5),corner=floor(p-.5);
  // No leaf, at most size.x long, reaches the corners of a spray's triangle.
  if(edge>0.&&length(p)>edge+size.x)return best;
  float tree=floor(vLeaf.w+.5);
  for(int i=0;i<4;i++){
    vec2 cell=corner+vec2(mod(float(i),2.),floor(float(i)*.5));
    vec3 h=fract((cell+tree*17.).xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    h=fract((h.xxy+h.yzz)*h.zyx);
    vec2 middle=cell+.5+(h.xy-.5)*.5;
    // Whole leaves only: they give a spray its ragged outline.
    if(edge>0.&&length(middle)>edge)continue;
    float a=h.z*6.2832,c=cos(a),s=sin(a);
    vec2 d=p-middle;
    d=vec2(c*d.x+s*d.y,c*d.y-s*d.x)/size;
    float inside=1.-dot(d,d);
    if(inside>best.x)best=vec2(inside,h.x);
  }
  return best;
}
float leafTuft=1.; // how much larger than leaves the tufts are that a crown shows
/**
 * The same with the share of detail that the size on the screen allows. Solid and plain
 * unless leafy. Derivatives come first, before neighboring pixels may part.
 */
vec3 leafCover(bool leafy){
  bool spray=vLeaf.z>1.5&&vLeaf.z<2.5;
  vec3 facing=abs(vFacing);
  vec2 p=facing.y>.55?vCrown.xz:facing.x>facing.z?vCrown.zy:vCrown.xy;
  float foot=length(fwidth(vCrown)),near=length(fwidth(vLeaf.xy))*3.;
  if(!leafy)return vec3(1.,.5,0.);
  float edge=0.;
  if(spray){p=vLeaf.xy*3.;foot=near;edge=2.3;}
  if(vHabit.y>.5){
    // Twigs grow coarser from afar, where fine ones would only flicker.
    float level=exp2(max(0.,ceil(log2(max(foot,.001)*2.5))));
    return vec3(leafwork(p/level,vec2(.74,.11),edge/level),1.);
  }
  // Leaves gather into tufts and boughs as they shrink on the screen, instead of fading out.
  leafTuft=foot>1.1&&!spray?4.:foot>.5?2.:1.;
  p/=leafTuft;foot/=leafTuft;edge/=leafTuft;
  float detail=1.-smoothstep(.3,.9,foot);
  // Too small for any of them: plain crowns and round sprays.
  if(detail<=0.)return vec3(spray?1.-length(p)*leafTuft/2.6:1.,.5,0.);
  vec2 work=leafwork(p,mix(vec2(.72,.44),vec2(.74,.2),vHabit.x),edge);
  if(spray)work.x=mix(1.-length(p)*leafTuft/2.6,work.x,detail);
  return vec3(work,detail);
}
`;

function grow(shader, uniforms) {
  shader.uniforms = Object.assign(shader.uniforms ?? {}, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>" + vertexHead)
    .replace("#include <uv_vertex>", "#include <uv_vertex>\ngrowTree();")
    .replace("#include <begin_vertex>", "vec3 transformed=grown;");
  shader.fragmentShader = shader.fragmentShader?.replace(
    "#include <common>",
    "#include <common>" + fragmentHead,
  );
}

/**
 * Give a Lambert material leafwork, and `userData` a matching depth material for shadows.
 * `brown` is the color of the branches.
 */
export function dressFoliage(material, brown) {
  const uniforms = {
    habits: { value: habits },
    foliageSeason: { value: new T.Vector2(0, 1) },
  };
  material.side = T.DoubleSide;
  material.shadowSide = T.BackSide; // as for closed shapes, against stripes
  material.extensions = { derivatives: true }; // fwidth on WebGL 1
  material.userData.foliageSeason = uniforms.foliageSeason;
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    grow(shader, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <morphcolor_vertex>",
        `#include <morphcolor_vertex>
        if(leaf.z>3.5)vColor.rgb=vec3(${brown.toArray().map((n) => n.toFixed(4))});
        if(treeKind==1.){
          // Red bark. In summer all species share their leaf colors, but pines are darker.
          if(leaf.z<.5||leaf.z>3.5)vColor.rgb*=vec3(1.25,.88,.72);
          else vColor.rgb*=mix(vec3(1.),vec3(.7,.84,.86),foliageSeason.y);
        }
        // The darkest of all, so that spires stand out of a wood.
        if(treeKind==7.&&leaf.z>.5&&leaf.z<3.5)vColor.rgb*=mix(vec3(1.),vec3(.5,.7,.74),foliageSeason.y);`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\nobjectNormal=normalize(objectNormal/stretch);",
      );
    shader.fragmentShader = shader.fragmentShader
      ?.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        bool leafy=vLeaf.z>.5&&vLeaf.z<3.5; // neither bark nor branch
        vec3 cover=leafCover(leafy);
        if(leafy){
          vec3 eye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
          // Along its outline the crown thins out into single leaves.
          bool rim=abs(dot(normalize(vNormal),eye))<.34*cover.z;
          bool open=vLeaf.z<2.5&&(vLeaf.z>1.5||vHabit.y>.5||rim);
          if(open&&cover.x<0.)discard;
          diffuseColor.rgb*=mix(1.,cover.x<0.?.7:.94+.26*cover.y,cover.z);
          if(vLeaf.z<1.5&&!gl_FrontFacing)diffuseColor.rgb*=.62;
        }`,
      )
      // Leaves are lit as part of the crown, whichever side of them shows.
      .replace(
        "#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nif(vLeaf.z<3.5)normal=normalize(vNormal);",
      );
  };
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  depth.extensions = { derivatives: true };
  depth.onBeforeCompile = (shader) => {
    grow(shader, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <alphatest_fragment>",
      `#include <alphatest_fragment>
      // The gaps of the color pass, at the scale of the shadow map. Only its thin rim is left
      // out, which depends on the eye: a crown in leaf casts a closed shadow.
      bool open=vLeaf.z<2.5&&(vLeaf.z>1.5||(vLeaf.z>.5&&vHabit.y>.5));
      if(leafCover(open).x<0.)discard;`,
    );
  };
  material.userData.depth = depth;
  return material;
}

/** Leaves fall and return for every grove of the material at once. */
export function setFoliageSeason({ userData }, season) {
  userData.foliageSeason?.value.set(Number(season === "winter"), Number(season === "summer"));
}
