// Landscaped ground for the terrain of region.js: warm drifts of tone over the planted
// land, tufts and blades close up. It only multiplies the painted map, so heights, land
// use and baked textures stay as they are, and it costs no draw call and no texture.

// How planted a linear colour of the ground texture is. Paving, sand and asphalt lack the
// green, water and sports pitches are bluer than red. Also valid JavaScript, for the tests.
export const plantedMask =
  "smoothstep(.96,1.04,c.g/max(c.r,.001))*(1.-smoothstep(.55,.8,c.b/max(c.g,.001)))" +
  "*(1.-smoothstep(.85,1.,c.b/max(c.r,.001)))";

const helpers = `
float landHash(vec2 p){
  vec3 h=fract(p.xyx*.1031);
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
// Smooth noise from -1 to 1, so that fading it out keeps the average tone.
float landNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f*=f*(3.-2.*f);
  return mix(mix(landHash(i),landHash(i+vec2(1.,0.)),f.x),
    mix(landHash(i+vec2(0.,1.)),landHash(i+1.),f.x),f.y)*2.-1.;
}
float plantedLand(vec3 c){return ${plantedMask};}
`;

const blades = `
    if(landFoot<.09)turf+=landNoise(mat2(.8,.6,-.6,.8)*landAt*vec2(2.6,7.))*.08*(1.-smoothstep(.035,.09,landFoot));`;

// Each layer is gone before its cells shrink to a pixel or two, or it would shimmer.
const shade = (compact) => `
{
  vec2 landAt=vPlan*150.; // metres
  float landFoot=length(fwidth(landAt)); // metres per pixel
  float landCover=plantedLand(diffuseColor.rgb);
  if(landCover>.01){
    float drift=0.;
    if(landFoot<36.)drift=landNoise(landAt/83.)*(1.-smoothstep(16.,36.,landFoot));
    if(landFoot<9.)drift+=landNoise(landAt.yx/21.+17.)*.5*(1.-smoothstep(4.,9.,landFoot));
    // Deep, shaded green on one side, sunlit and drier turf on the other.
    vec3 landTone=vec3(1.02,1.,.94)*(1.+drift*vec3(.1,.06,.02));
    float turf=0.;
    if(landFoot<.6)turf=landNoise(landAt/1.3)*.07*(1.-smoothstep(.25,.6,landFoot));${compact ? "" : blades}
    diffuseColor.rgb*=mix(vec3(1.),landTone*(1.+turf),landCover);
  }
}`;

const dressed = new WeakSet();

/**
 * Dresses a material of terrainMaterial(), which has to provide `vPlan`. Close-ups have
 * materials of their own and need the same call. `compact` leaves out the blades.
 */
export function dressLand(surface, compact = false) {
  if (dressed.has(surface)) return surface;
  dressed.add(surface);
  const compile = surface.onBeforeCompile;
  // Taken now: by default the key is the source of the hook that is replaced below.
  const key = `d-land${compact ? "-compact" : ""}|${surface.customProgramCacheKey()}`;
  surface.customProgramCacheKey = () => key;
  surface.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>" + helpers)
      // After the map and its water, before the season and the snow.
      .replace("#include <color_fragment>", "#include <color_fragment>" + shade(compact));
  };
  surface.needsUpdate = true;
  return surface;
}
