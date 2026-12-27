import { DataTexture, LinearFilter, RedFormat, SRGBColorSpace, Vector4 } from "three";

// What stands on the shore shows upside down in the water, and at night its lights do. No second
// picture of the town is drawn for that. A small map of it holds the colour and the height of what
// stands at each place, and the water follows its reflected line of sight over this map until it
// meets something. Only pixels of water pay for it, and a town without water makes no map.

const TREES = 11, // metres of the highest tree of a wood, and of a single one
  SINGLE = 6,
  BUSHES = 0.16, // how high the bushes between the trees of a wood are, as a share of its highest one
  CROWN = { apart: 5.5, least: 0.42, r: [2.4, 4.4] }; // metres from one tree to the next, how high the lowest one is, and the radii of their crowns
// How far from the shore the image of what stands there reaches, in units, the first half of it clearly, for a view at 45 degrees.
// A longer one ends as a hard edge in the middle of a river, and that of a tower behind other houses floats there by itself.
const FADE = 0.22;

/** Whether a town has any water to look into. */
export const hasWater = ({ areas, streams }) => streams.length > 0 || areas.some(({ kind }) => kind === "water");

/**
 * The uniforms of the shader below. `overview` is the painted ground of `box`, `things` are
 * outlines { p, top, tone }, `top` in units, `woods` have `rings`, `trees` are places [x, z], and
 * `water` { areas, streams } is where none of them grow. `cover(x, z)` tells first how much of a wood stands at a
 * place, see planting-mask.js. `context(w, h)` makes a canvas.
 */
export function createMirror({ box: [x, z, w, d], overview, things, woods, trees, water, cover = () => [1], heights, cols, rows, spacing, vertical, unit, context, compact }) {
  const long = compact ? 512 : 1024,
    [wide, deep] = [w, d].map((n) => Math.round((long * n) / Math.max(w, d))),
    high = things.reduce((most, { top }) => Math.max(most, top), heights.reduce((a, b) => Math.max(a, b), 0) + TREES * vertical),
    options = { willReadFrequently: true },
    tones = context(wide, deep, options),
    levels = context(wide, deep, options),
    green = context(wide, deep, options);
  // Red is the top of a building and blue the ground. In a map of their own trees tell by green
  // how much they add to it.
  const byte = (n) => Math.max(0, Math.min(255, Math.round((n / high) * 255))),
    ground = context(cols, rows),
    grid = ground.createImageData(cols, rows);
  for (let i = 0; i < cols * rows; i++) grid.data.set([0, 0, byte(heights[i]), 255], i * 4);
  ground.putImageData(grid, 0, 0);
  tones.drawImage(overview, 0, 0, wide, deep);
  levels.fillStyle = "#000";
  levels.fillRect(0, 0, wide, deep);
  levels.globalCompositeOperation = "lighten";
  levels.drawImage(ground.canvas, 0.5, 0.5, w / spacing, d / spacing, 0, 0, wide, deep);
  for (const ctx of [tones, levels, green]) ctx.setTransform(wide / w, 0, 0, deep / d, (-x * wide) / w, (-z * deep) / d);
  const fill = (rings, ...styles) => {
    for (const [ctx, style] of styles) {
      ctx.fillStyle = style;
      ctx.beginPath();
      for (const p of rings) {
        p.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q)));
        ctx.closePath();
      }
      ctx.fill("evenodd");
    }
  };
  const [wood, tree] = [TREES, SINGLE].map((n) => byte(n * vertical));
  // Crowns of their own, and not one slab: its image had straight edges.
  green.globalCompositeOperation = "lighten";
  for (const rings of woods) {
    fill(rings, [green, `rgb(0,${Math.round(wood * BUSHES)},0)`]);
    const [us, vs] = [0, 1].map((k) => rings[0].map((q) => q[k])),
      step = CROWN.apart / unit;
    for (let u = Math.max(x, Math.min(...us)); u < Math.min(x + w, Math.max(...us)); u += step)
      for (let v = Math.max(z, Math.min(...vs)); v < Math.min(z + d, Math.max(...vs)); v += step) {
        const [a, b, c] = [1, 2, 3].map((k) => { const n = Math.sin(u * 127.1 * k + v * 311.7) * 43758.5453; return n - Math.floor(n); }),
          at = [u + a * step, v + b * step];
        if (cover(...at)[0] <= 0.6) continue;
        const r = (CROWN.r[0] + (CROWN.r[1] - CROWN.r[0]) * c) / unit;
        // Highest in its middle.
        for (const [share, wide] of [[0.62, 1], [0.86, 0.72], [1, 0.4]]) {
          green.fillStyle = `rgb(0,${Math.round(wood * (CROWN.least + (1 - CROWN.least) * c) * share)},0)`;
          green.beginPath();
          green.arc(...at, r * wide, 0, 7);
          green.fill();
        }
      }
  }
  const r = 2.4 / unit;
  for (const [u, v] of trees) fill([[0, 1, 2, 3, 4, 5].map((k) => [u + r * Math.cos(k * 1.047), v + r * Math.sin(k * 1.047)])], [green, `rgb(0,${tree},0)`]);
  // A wood may be drawn across a lake or a stream, but it does not grow there.
  green.globalCompositeOperation = "destination-out";
  for (const rings of water.areas) fill(rings, [green, "#000"]);
  green.strokeStyle = "#000";
  green.lineCap = green.lineJoin = "round";
  for (const { p, w: metres } of water.streams) {
    green.lineWidth = metres / unit;
    green.beginPath();
    p.forEach((q, i) => (i ? green.lineTo(...q) : green.moveTo(...q)));
    green.stroke();
  }
  // The highest last, so that a tower keeps its colour where it stands on a wider base.
  for (const { p, top, tone } of [...things].sort((a, b) => a.top - b.top)) fill([p], [tones, tone], [levels, `rgb(${byte(top)},0,0)`]);
  const [image, level, grown] = [tones, levels, green].map((ctx) => ctx.getImageData(0, 0, wide, deep).data),
    walls = new Uint8Array(wide * deep); // which places belong to buildings
  for (let i = 0; i < image.length; i += 4) {
    const leaves = grown[i + 3] > 127 ? grown[i + 1] : 0,
      land = level[i + 2] + leaves;
    if (level[i] > land) walls[i / 4] = 255;
    else if (leaves) image.set(leaves > tree ? [0x34, 0x59, 0x2e] : [0x3f, 0x6a, 0x35], i); // the side towards the water lies in the shade
    image[i + 3] = Math.max(level[i], land);
  }
  // Phones free their pixels late otherwise.
  for (const { canvas } of [tones, levels, green, ground]) canvas.width = canvas.height = 0;
  const map = new DataTexture(new Uint8Array(image.buffer), wide, deep);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  const built = new DataTexture(walls, wide, deep, RedFormat);
  built.minFilter = built.magFilter = LinearFilter;
  built.unpackAlignment = 1;
  built.needsUpdate = true;
  return {
    mirrorMap: { value: map },
    mirrorWalls: { value: built },
    mirrorFrame: { value: new Vector4(-x / w, -z / d, 1 / w, 1 / d) },
    mirrorSize: { value: new Vector4(high, vertical, unit, w / wide) },
  };
}

export const mirrorHead = `
uniform sampler2D mirrorMap,mirrorWalls;uniform vec4 mirrorFrame,mirrorSize;varying float vRise;`;

/**
 * Belongs after the season and before the lights are summed up. Expects plan and foot in metres,
 * wet, clock, vPlan, vRise, `darkness` and the painted light of the lamps as emissiveMap.
 */
export const mirrorFragment = (compact) => `
  if(wet>.001){
    vec3 look=isOrthographic?-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]):normalize(vec3(vPlan.x,vRise,vPlan.y)-cameraPosition);
    // Waves of five lengths and directions tilt the surface. The short ones fade out from afar.
    vec2 slope=.0045*vec2(.8,.6)*sin(dot(plan,vec2(.32,.24))+1.3*sin(dot(plan,vec2(-.05,.09))+clock*.3)+clock*.7);
    slope+=.0045*vec2(-.5,.87)*sin(dot(plan,vec2(-.33,.57))+1.1*sin(dot(plan,vec2(.11,.06))-clock*.4)-clock*.9);
    slope+=(1.-smoothstep(.2,.7,foot))*.011*vec2(.94,-.34)*sin(dot(plan,vec2(1.13,-.41))+1.4*sin(dot(plan,vec2(.13,.31))+clock*.5)+clock*1.3);
    slope+=(1.-smoothstep(.12,.36,foot))*.015*vec2(.26,.97)*sin(dot(plan,vec2(.52,1.94))+1.6*sin(dot(plan,vec2(.37,-.19))-clock*.6)+clock*1.7);
    slope+=(1.-smoothstep(.05,.15,foot))*.016*vec2(-.77,.64)*sin(dot(plan,vec2(-2.7,2.24))+1.8*sin(dot(plan,vec2(.6,.43))+clock*.8)-clock*2.3);
    vec3 away=reflect(look,normalize(vec3(slope.x,1.,slope.y)));
    float flat_=max(.05,length(away.xz)),climb=max(.06,away.y)/flat_;
    vec2 course=away.xz/flat_;
    float most=min((mirrorSize.x-vRise)/climb,2.4),from=0.,to=0.;
    vec4 met=vec4(0.);
    vec3 shine=vec3(0.);
    float hit=0.;
    for(int i=1;i<=${compact ? 12 : 32};i++){
      from=to;
      float part=float(i)/${compact ? "12." : "32."};
      to=.012+most*part*sqrt(part);
      vec2 at=vPlan+course*to;
      vec2 uv=at*mirrorFrame.zw+mirrorFrame.xy;
      if(min(min(uv.x,uv.y),1.-max(uv.x,uv.y))<0.)break;
      met=textureLod(mirrorMap,uv,0.);
      float sight=vRise+climb*to;
      if(darkness>0.){
        float over=max(0.,sight-met.a*mirrorSize.x)/mirrorSize.y;
        vec3 lamp=textureLod(emissiveMap,vec2(uv.x,1.-uv.y),1.).rgb;
        shine+=lamp*dot(lamp,vec3(.8))*exp(-over/5.)*(to-from)*mirrorSize.z*.24;
      }
      if(met.a*mirrorSize.x>sight+mirrorSize.y){hit=1.;break;}
    }
    if(hit>0.){
      for(int i=0;i<4;i++){
        float mid=.5*(from+to);
        vec4 there=textureLod(mirrorMap,(vPlan+course*mid)*mirrorFrame.zw+mirrorFrame.xy,0.);
        if(there.a*mirrorSize.x>vRise+climb*mid+mirrorSize.y){to=mid;met=there;}else from=mid;
      }
    }
    vec3 above=hemisphereLights[0].skyColor;
    vec3 seen=above*vec3(.15,.36,.37)*mix(1.,.3,darkness);
    if(hit>0.){
      float up=(vRise+climb*to)/mirrorSize.y;
      vec2 spot=(vPlan+course*to)*mirrorSize.z;
      // A little further in, as the first place that is met may lie on the edge of a wall.
      float built=step(.5,textureLod(mirrorWalls,(vPlan+course*(to+.01))*mirrorFrame.zw+mirrorFrame.xy,0.).r);
      // Rows of windows, as dark bands by day. After dark some of them are lit.
      float row=smoothstep(.25,.4,fract(up/3.3))*built;
      vec3 image=met.rgb*(above+directionalLights[0].color*.5)*RECIPROCAL_PI*(1.-.3*row);
      if(darkness>0.){
        vec2 pane=floor(vec2(dot(spot,vec2(-course.y,course.x))/3.4,up/3.3));
        vec3 n=fract(pane.xyx*vec3(.1031,.1030,.0973));
        n+=dot(n,n.yzx+33.33);
        float lit=step(.6,fract((n.x+n.y)*n.z));
        image+=mix(vec3(1.,.72,.4),vec3(.85,.9,1.),step(.75,fract(n.x*7.)))*row*(.12+.24*smoothstep(.25,.7,foot)+.6*lit*(1.-smoothstep(.25,.7,foot)))*darkness;
      }
      // The flatter the view, the further an image reaches, and lights after dark reach further than walls.
      float reach=${FADE.toFixed(2)}/clamp(climb,.25,1.4)*(1.+darkness);
      seen=mix(image,seen,smoothstep(.35*reach,reach,to));
    }
    // Water mirrors more the flatter it is looked at.
    float sheen=wet*(.24+.6*pow(1.-clamp(-look.y,0.,1.),2.));
    diffuseColor.rgb*=(1.-sheen)*(1.-.5*darkness);
    totalEmissiveRadiance+=seen*sheen+shine*wet*darkness;
  }`;
