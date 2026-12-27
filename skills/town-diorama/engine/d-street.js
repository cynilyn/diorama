// Street design D, the third style of src/streetscape/road.js, for the roads of the
// regional maps: cool grey asphalt, pale stone pavers of four firings and pale granite.
// Only tones and shader text, so it adds no draw call, texture, vertex or work per frame.

import { european } from "./theme.js";

/** Carriageways by kind. Wider roads are darker, which keeps the map readable. */
export const D_ASPHALT = european ? {
  // Setts of warm grey stone.
  service: "#a29a8b", minor: "#978f82", tertiary: "#8c857a", secondary: "#767776", primary: "#6d7071", trunk: "#66696b", motorway: "#5b6368",
} : {
  service: "#868b8b",
  minor: "#798082",
  tertiary: "#697175",
  secondary: "#666e72",
  primary: "#636b6f",
  trunk: "#60686d",
  motorway: "#5b6368",
};
/** Hard shoulders of motorways and slip roads: older asphalt, on which nobody drives. */
export const D_SHOULDER = "#7a8286";
/** Mean of the four pavers, which is what a pavement fades to far away. */
export const D_PAVEMENT = "#ddd3c0";

/** Linear light of the palest paver over the mean; the darkest is as far below it. */
export const D_SPREAD = [0.081, 0.086, 0.108];
/** Close up, this takes a little more of the sand out of the mean. */
export const D_STONE = [0.99, 1.01, 1.05];
/** Share of clay-coloured pavers among the pale ones. */
export const D_CLAY = 0.02;
const vec3 = (rgb) => `vec3(${rgb.map((n) => n.toFixed(3)).join()})`;

// All three run in pavementShader, where `close` fades them out with distance.
/** Tone of one paver from `fired`, its only random number, and of its joints. */
export const dPavers = `
    float firing=fired*4.;
    vec3 clay=vec3(1.)+(floor(firing)/1.5-1.)*${vec3(D_SPREAD)}+(fract(firing)-.5)*.05;
    clay=mix(clay,vec3(.8,.66,.5),step(${(1 - D_CLAY).toFixed(3)},fired));
    clay*=mix(vec3(1.),vec3(.5,.49,.47),joint)*${vec3(D_STONE)};
    diffuseColor.rgb*=mix(vec3(1.),clay,close);`;
/** Kerbs are paler than the granite they fade to, and stand out from the asphalt. */
export const dGranite = `
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.32,1.3,1.27),close);`;
/** Lane paint lies on coarse asphalt: slightly uneven close up, but never worn away. */
export const dPaint = `
else if(vSpan.w<.5&&grain<.024){
  float speck=slabHash(floor(vPlan*7500.));
  diffuseColor.rgb*=1.-.1*speck*speck*(1.-smoothstep(.006,.024,grain));
}`;
