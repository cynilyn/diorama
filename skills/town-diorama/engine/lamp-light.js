import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat, Vector4 } from "three";

// After dark the lamps and shops also light what stands beside them: the foot of a wall, a tree,
// a parked car. Their light is the one that night-streets.js has painted on the ground. A second
// small texture holds the height of the ground, as the light fades upwards from there.
// environment.js gives this to every material but those that paint the ground themselves, which
// say so by `userData.ownLamps`.

/** Shared by all materials. Nothing is lit before layLamps() and while `on` is 0. */
const lamps = {
  on: { value: 0 },
  map: { value: null },
  frame: { value: new Vector4() }, // offset and scale from places to the painted light
  ground: { value: null },
  groundFrame: { value: new Vector4() },
  metre: { value: 1 }, // of height, in units
};

/** The painted light `map` of `box` ([x, z, width, depth]), and the terrain that it lies on. */
export function layLamps({ map, on, box: [x, z, w, d], heights, cols, rows, spacing, vertical }) {
  const ground = new DataTexture(Uint16Array.from(heights, DataUtils.toHalfFloat), cols, rows, RedFormat, HalfFloatType);
  ground.minFilter = ground.magFilter = LinearFilter;
  ground.needsUpdate = true;
  lamps.on = on;
  lamps.map.value = map;
  lamps.frame.value.set(-x / w, 1 + z / d, 1 / w, -1 / d); // canvases begin at the top
  lamps.ground.value = ground;
  // Its samples lie on the corners of the grid, so that texel centres are half a step off.
  lamps.groundFrame.value.set((0.5 - x / spacing) / cols, (0.5 - z / spacing) / rows, 1 / spacing / cols, 1 / spacing / rows);
  lamps.metre.value = vertical;
}

/** Adds the light to the shader of a Lambert material. `leaves` are darker by night than all else. */
export function lightByLamps(shader, leaves = false) {
  Object.assign(shader.uniforms, {
    lampsLit: lamps.on, lampsMap: lamps.map, lampsFrame: lamps.frame,
    lampsGround: lamps.ground, lampsGroundFrame: lamps.groundFrame, lampsMetre: lamps.metre,
  });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vLampPlace;")
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      {
        vec4 place=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          place=instanceMatrix*place;
        #endif
        vLampPlace=(modelMatrix*place).xyz;
      }`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
      varying vec3 vLampPlace;uniform float lampsLit,lampsMetre;uniform sampler2D lampsMap,lampsGround;uniform vec4 lampsFrame,lampsGroundFrame;`,
    )
    .replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
      if(lampsLit>0.){
        vec3 lampSide=inverseTransformDirection(normal,viewMatrix);
        // A wall takes the light of the pavement before it, two metres out, and not of the ground below it.
        vec2 lampAt=vLampPlace.xz+lampSide.xz*.0133;
        float lampLand=textureLod(lampsGround,lampAt*lampsGroundFrame.zw+lampsGroundFrame.xy,0.).r;
        float lampUp=max(0.,vLampPlace.y-lampLand)/lampsMetre;
        // Lamps hang some six metres high, so that roofs and all that lies higher face away from them.
        float lampReach=exp(-lampUp*lampUp/70.)*smoothstep(-3.,-1.,(vLampPlace.y-lampLand)/lampsMetre)*(1.-.92*smoothstep(.3,.8,lampSide.y)*smoothstep(2.,4.,lampUp));
        vec3 lampTone=textureLod(lampsMap,lampAt*lampsFrame.zw+lampsFrame.xy,1.5).rgb;
        totalEmissiveRadiance+=lampTone*diffuseColor.rgb*(2.6*lampReach*lampsLit);
        ${leaves ? "diffuseColor.rgb*=1.-.45*lampsLit; // darker than the moon makes them" : ""}
      }`,
    );
}
