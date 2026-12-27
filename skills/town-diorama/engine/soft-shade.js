import * as T from "three";

// The shadows of what moves or is small: vehicles and people. Shadow maps are drawn once and stand
// still, and are too coarse for a person. Here a sheet on the ground, which is part of each shape,
// tells its own shade: dark right below, and swept away from the sun with a soft rim. It is as dark as
// the light of that place makes it, so that there is none by night or in the shade of a house.

/** Metres that a shadow gets longer on the ground, x and z, for each metre of height. */
export const sunReach = { value: new T.Vector2(0.5, -0.45) };
const LONGEST = 1.7; // metres for each metre of height, as a low sun would draw lines over the whole street
/** `direction` points at the sun. */
export function followSun({ x, y, z }) {
  sunReach.value.set(-x / y, -z / y).clampLength(0, LONGEST);
}

const SOFT = 0.14, // metres of the rim
  RIM = 0.5, // metres that the shade right below fades over
  HEIGHT = 0.03;
/**
 * The attribute `shadeOf` for a shape of `count` corners whose last four are its sheet: half of its length
 * and width, and its height, which may be stretched as the shape will be.
 */
export function castOf(count, [half, wide, tall]) {
  const cast = new Float32Array(count * 3);
  for (let i = count - 4; i < count; i++) cast.set([half, wide, tall], 3 * i);
  return new T.BufferAttribute(cast, 3);
}
/** The corners of such a sheet, counterclockwise as seen from above. */
export const sheet = ([half, wide]) => [[-half, HEIGHT, wide], [half, HEIGHT, wide], [half, HEIGHT, -wide], [-half, HEIGHT, -wide]];

const head = `#include <common>
  varying vec2 vGround,vSweep;varying vec3 vCast;`;
/** Splits a shape whose last six corners of `index` are its sheet for the two materials of castSoftly(). */
export function withSheet(geometry) {
  const { count } = geometry.index;
  geometry.addGroup(0, count - 6, 0);
  geometry.addGroup(count - 6, 6, 1);
  return geometry;
}
/**
 * A lit `body` of instances and the material of the sheets of its shapes, see withSheet(). These write no
 * depth, as a sheet would cut its whole rectangle out of the shades below it.
 */
export function castSoftly(body) {
  const material = new body.constructor().copy(body),
    { onBeforeCompile } = body,
    key = body.customProgramCacheKey();
  material.transparent = true;
  material.depthWrite = false;
  material.customProgramCacheKey = () => key + "soft shade";
  material.onBeforeCompile = function (shader, renderer) {
    onBeforeCompile.call(this, shader, renderer);
    shader.uniforms.sunReach = sunReach;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `${head}
  attribute vec3 shadeOf;uniform vec2 sunReach;`)
      .replace("#include <project_vertex>", `
        vCast=shadeOf;
        #ifdef USE_INSTANCING
        if(shadeOf.z>0.&&dot(transformed,transformed)>0.){
          // The sun as the instance sees it, which may face anywhere.
          vSweep=vec2(dot(sunReach,normalize(instanceMatrix[0].xz)),dot(sunReach,normalize(instanceMatrix[2].xz)))*shadeOf.z;
          vec2 corner=sign(position.xz);
          vGround=corner*(shadeOf.xy+${RIM.toFixed(2)}+max(corner*vSweep,0.));
          transformed=vec3(vGround.x,position.y,vGround.y);
        }
        #endif
        #include <project_vertex>`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `${head}
  float offBody(vec2 p){
    float r=min(.35,vCast.y);
    vec2 q=abs(p)-vCast.xy+r;
    return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
  }`)
      .replace("#include <opaque_fragment>", `
        if(vCast.z>0.){
          // The place on the sweep that is closest. The distance has one dip only, as the body has no bays.
          float a=0.,b=1.;
          for(int i=0;i<7;i++){
            float third=(b-a)/3.;
            if(offBody(vGround-vSweep*(a+third))<offBody(vGround-vSweep*(b-third)))b-=third;else a+=third;
          }
          float off=offBody(vGround-vSweep*(a+b)*.5);
          const vec3 even=vec3(.3,.6,.1);
          float straight=dot(reflectedLight.directDiffuse,even),around=dot(reflectedLight.indirectDiffuse,even);
          float dark=straight/(straight+around+1e-5)*(1.-smoothstep(${(-SOFT).toFixed(2)},${SOFT.toFixed(2)},off));
          float below=.5*(1.-smoothstep(-.2,${RIM.toFixed(2)},offBody(vGround)));
          diffuseColor.a=1.-(1.-dark)*(1.-below);
          outgoingLight=vec3(.008,.012,.026);
        }
        #include <opaque_fragment>`);
  };
  return [body, material];
}
