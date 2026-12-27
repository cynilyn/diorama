// Bare rock on the steep sides of mountains, and snow on the summits. Trees hold on up to 50 degrees, see STEEP in d-greens.js. In the
// Alps what is steeper is a wall of grey limestone, with ledges of grass and dark streaks of water.

/** How far the ground rises for each step aside, with heights as drawn: from where rock shows through the grass, and where nothing else is left. */
export const ROCK = { from: 1.65, all: 2.15 };

/** Metres above the lowest ground: from where snow lies, up to where trees grow, and by how much both waver. */
export const HIGH = { snow: 118, trees: 92, waver: 12 };

/** Tells whether it is too high or too steep for a tree at a place, or for a bush, if `low`. */
export function createTreeLine({ heights, ground, vertical, unit }) {
  let lowest = Infinity;
  for (const h of heights) lowest = Math.min(lowest, h);
  const step = 3 / unit;
  return (x, z, low = false) => {
    const wave = Math.sin(x * 5.3 + 1.7 * Math.sin(z * 3.1)) * Math.cos(z * 4.7 + x),
      rise = Math.hypot(ground(x + step, z) - ground(x - step, z), ground(x, z + step) - ground(x, z - step)) / (2 * step);
    return ground(x, z) > lowest + ((low ? HIGH.snow : HIGH.trees) + HIGH.waver * wave) * vertical || rise > (low ? ROCK.from : ROCK.all);
  };
}

/** What the vertex shader hands on: the slope of the ground. */
export const cragVertex = "\nvSteep=length(normal.xz)/max(normal.y,.02);";

export const cragHead = `
varying float vSteep;uniform float snowLine;
float cragHash(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
float cragNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(cragHash(i),cragHash(i+vec2(1.,0.)),f.x),mix(cragHash(i+vec2(0.,1.)),cragHash(i+1.),f.x),f.y);
}`;

/**
 * Paints the rock over what is green, so that streets, water and walls stay as they are. The places are in metres. On
 * a wall one step aside is many up, so the beds of the rock follow the height.
 */
export const cragFragment = `
        // Above the last trees the turf gets thin, and rock shows on gentler slopes too.
        float bleak=1.3*smoothstep(-12.,14.,(vRise-snowLine)*90.9);
        float crag=smoothstep(${ROCK.from.toFixed(2)}-.25,${ROCK.all.toFixed(2)},vSteep+bleak+.5*(cragNoise(vPlan*150./9.)-.5)+.35*(cragNoise(vPlan*150./2.6)-.5));
        float wild=smoothstep(0.,.02,diffuseColor.g-max(diffuseColor.r,diffuseColor.b));
        crag*=wild;
        if(crag>.001){
          vec2 there=vPlan*150.;
          float up=vRise*90.9,fine=1.-smoothstep(.5,2.5,length(fwidth(there)));
          float wave=up+5.*cragNoise(there/23.)+1.6*cragNoise(there/5.);
          float bed=cragNoise(vec2(wave*.42,3.)),thin=cragNoise(vec2(wave*1.7,9.));
          float streak=cragNoise(vec2((there.x+there.y)*.21,up*.035)+cragNoise(there/40.)*4.);
          vec3 rock=mix(vec3(.31,.305,.29),mix(vec3(.2,.2,.195),vec3(.43,.415,.38),bed),.25+.75*cragNoise(there/31.+up*.02));
          rock*=.86+.28*cragNoise(there/3.4+up*.13);
          rock*=1.-.3*smoothstep(.55,.85,streak);
          rock*=1.-fine*.28*smoothstep(.62,.8,thin);
          // Grass keeps to the ledges.
          crag*=1.-.55*smoothstep(.7,.86,cragNoise(vec2(wave*.23,there.x*.06)))*(1.-smoothstep(2.2,3.6,vSteep));
          diffuseColor.rgb=mix(diffuseColor.rgb,rock,crag);
        }
        // Snow lies on what is not too steep, and on the ledges of the rock below the summit.
        float high=(vRise-snowLine)*90.9+26.*(cragNoise(vPlan*150./17.)-.5)+10.*(cragNoise(vPlan*150./4.)-.5);
        if(high>0.){
          float lie=2.1+high*.012+1.1*(cragNoise(vPlan*150./6.)-.5);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9),wild*smoothstep(0.,7.,high)*(1.-smoothstep(lie,lie+.35,vSteep)));
        }`;
