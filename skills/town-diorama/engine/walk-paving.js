import { hongKong } from "./city-style.js";
import * as T from "three";
import { D_ASPHALT } from "./d-street.js";
import { european } from "./theme.js";
import { deckLevels, METRES } from "./walk-path.js";
import { edges, GRID, ORIGIN } from "./terrain-grid.js";
import { pavementOf } from "./road-metres.js";
import { onVerge } from "./country-verges.js";
import { alike, isMajor, isRamp, isStreet, lanesEachWay } from "./road-flow.js";

// Crisp streets around someone who walks. The painted map has texels of about a
// metre, too coarse at eye level. One small texture holds the distances to the
// nearest carriageway and pavement instead: they stay sharp when interpolated, and
// the union of all streets gives every junction its kerbs. A few triangles that
// coincide with the terrain show it, and a second mesh carries the lane markings.

export const FIELD = 256; // texels across, one metre each
const RANGE = 4; // metres to both sides that a distance can tell
const CELLS = Math.ceil(FIELD / METRES / GRID) + 1; // of the terrain, enough to cover the field wherever it starts
export const FOLLOW = 24; // metres to walk before the surroundings are built again
// Lifts in units. Driveways lie above at 0.00055, and the paint of crossings at 0.0007.
const PAVING_LIFT = 0.00035,
  MARK_LIFT = 0.00045;
const MARK_REACH = 100; // metres, FOLLOW more than the distance where markings fade
const PATH = 1.2; // half the width of a footpath
export const MAX_MARKS = 1800; // quads
const STEP = 1.5; // metres between two looks at what crosses a street
const YELLOW = [222, 170, 62],
  WHITE = [226, 225, 214];

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

/** Segments of the streets, in metres, by cells of one unit. */
export function indexStreets(map, ground) {
  const cells = new Map();
  const key = (i, j) => (i + 1024) * 4096 + j + 1024;
  map.roads.forEach((road) => {
    const { p, w, kind } = road;
    // Drawn bridges have a deck of their own, which also hides where a street ends.
    if (deckLevels(road, ground)) return;
    const closed = kind === "rail" || kind === "runway",
      path = kind === "path";
    let from = 0;
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1].map((n) => n * METRES),
        [bx, bz] = p[i].map((n) => n * METRES);
      const l = Math.hypot(bx - ax, bz - az);
      if (!l) continue;
      const ux = (bx - ax) / l,
        uz = (bz - az) / l;
      const seg = {
        road, kind, w, flow: road.flow, ramp: isRamp(road), ax, az, bx, bz, ux, uz, l, from,
        // Half widths, or null for what the segment does not have.
        drive: closed || path ? null : w / 2,
        walk: path ? PATH
          : closed || kind === "motorway" || kind === "service" ? null
          : w / 2 + pavementOf(road),
        mute: closed ? Math.max(4.5, w / 2) : null, // tracks stay as they are
        major: isMajor(road) && !closed && kind !== "motorway",
        angle: Math.round((((Math.atan2(uz, ux) + Math.PI) % Math.PI) / Math.PI) * 128) % 128,
      };
      from += l;
      const cell = (n) => Math.floor(n / METRES);
      for (let u = cell(Math.min(ax, bx)); u <= cell(Math.max(ax, bx)); u++)
        for (let v = cell(Math.min(az, bz)); v <= cell(Math.max(az, bz)); v++) {
          const k = key(u, v);
          if (cells.has(k)) cells.get(k).push(seg);
          else cells.set(k, [seg]);
        }
    }
  });
  /** Everything that may come within `reach` metres of a point in metres. */
  return function near(x, z, reach) {
    const found = new Set();
    for (let i = Math.floor((x - reach) / METRES); i <= Math.floor((x + reach) / METRES); i++)
      for (let j = Math.floor((z - reach) / METRES); j <= Math.floor((z + reach) / METRES); j++)
        for (const seg of cells.get(key(i, j)) ?? []) found.add(seg);
    return [...found];
  };
}

const COUNT = FIELD * FIELD;
/**
 * Fill `out` (RGBA) for the square that starts at x0, z0 in metres: the signed
 * distances to carriageways, pavements and tracks, and the direction of the street
 * with a bit for main streets.
 */
export function createField() {
  const drive = new Float32Array(COUNT),
    walk = new Float32Array(COUNT),
    mute = new Float32Array(COUNT),
    angle = new Uint8Array(COUNT),
    major = new Uint8Array(COUNT);
  const byte = (d) => Math.round(((clamp(d, -RANGE, RANGE) + RANGE) / (2 * RANGE)) * 255);
  return function fill(segments, x0, z0, out) {
    for (const list of [drive, walk, mute]) list.fill(RANGE);
    angle.fill(0);
    major.fill(0);
    for (const seg of segments) {
      const ax = seg.ax - x0,
        az = seg.az - z0,
        bx = seg.bx - x0,
        bz = seg.bz - z0;
      const { ux, uz, l } = seg;
      const reach = Math.max(seg.drive ?? 0, seg.walk ?? 0, seg.mute ?? 0) + RANGE;
      const first = Math.max(0, Math.ceil(Math.min(az, bz) - reach - 0.5)),
        last = Math.min(FIELD - 1, Math.floor(Math.max(az, bz) + reach - 0.5));
      for (let j = first; j <= last; j++) {
        const z = j + 0.5;
        let low = Math.min(ax, bx) - reach,
          high = Math.max(ax, bx) + reach;
        if (Math.abs(uz) > 0.01) {
          // Only the part of the row within the band along the street.
          const middle = ax + ((z - az) * ux) / uz,
            half = reach / Math.abs(uz);
          low = Math.max(low, middle - half);
          high = Math.min(high, middle + half);
        }
        const end = Math.min(FIELD - 1, Math.floor(high - 0.5));
        for (let i = Math.max(0, Math.ceil(low - 0.5)); i <= end; i++) {
          const dx = i + 0.5 - ax,
            dz = z - az;
          const t = clamp(dx * ux + dz * uz, 0, l);
          const d = Math.hypot(dx - ux * t, dz - uz * t),
            n = j * FIELD + i;
          if (seg.drive !== null && d - seg.drive < drive[n]) {
            drive[n] = d - seg.drive;
            major[n] = seg.major ? 1 : 0;
          }
          if (seg.walk !== null && d - seg.walk < walk[n] && !(seg.road?.verges && onVerge(seg.road, dz * ux - dx * uz < 0 ? -1 : 1, seg.from + t))) {
            walk[n] = d - seg.walk;
            angle[n] = seg.angle;
          }
          if (seg.mute !== null && d - seg.mute < mute[n]) mute[n] = d - seg.mute;
        }
      }
    }
    for (let n = 0; n < COUNT; n++) {
      out[n * 4] = byte(drive[n]);
      out[n * 4 + 1] = byte(walk[n]);
      out[n * 4 + 2] = byte(mute[n]);
      out[n * 4 + 3] = angle[n] * 2 + major[n];
    }
    return out;
  };
}

/** "solid", "dashed" or null: the middle marking of a street at a point. */
function middleAt(seg, x, z, others, crossings) {
  for (const [cx, cz] of crossings) {
    const dx = cx - x,
      dz = cz - z;
    if (
      Math.abs(dx * seg.ux + dz * seg.uz) < 6.5 &&
      Math.abs(dz * seg.ux - dx * seg.uz) < seg.w / 2 + 2
    )
      return null;
  }
  let style = "solid";
  for (const o of others) {
    if (o.road === seg.road) continue;
    const dx = x - o.ax,
      dz = z - o.az;
    const along = dx * o.ux + dz * o.uz,
      t = clamp(along, 0, o.l);
    const d = Math.hypot(dx - o.ux * t, dz - o.uz * t);
    if (d > 32) continue;
    const parallel = Math.abs(seg.ux * o.ux + seg.uz * o.uz);
    if (o.mute !== null) {
      if (d < o.mute + 1) return null;
    } else if (!isStreet(o) || o.drive === null) continue;
    else if (parallel < 0.8) {
      if (d < o.w / 2 + 4) return null;
    } else {
      const aside = Math.abs(dz * o.ux - dx * o.uz);
      // The same street goes on under another number, or a slip road joins it.
      if (d < o.w / 2 && aside > 2.5) return null;
      // One carriageway of a divided road has lanes, but no oncoming traffic.
      if (
        parallel > 0.97 && alike(o, seg) &&
        aside >= 5 && along >= 0 && along <= o.l
      )
        style = "dashed";
    }
  }
  return style;
}

/**
 * Lane markings within reach of a point as mark(seg, s0, s1, side, colour): metres
 * along a segment and to its right.
 */
export function layMarkings(segments, x, z, crossings, mark) {
  const others = segments.filter((o) => o.kind !== "path");
  for (const seg of segments) {
    if (!seg.major) continue;
    const dx = x - seg.ax,
      dz = z - seg.az;
    const foot = dx * seg.ux + dz * seg.uz,
      off = dz * seg.ux - dx * seg.uz;
    if (Math.abs(off) >= MARK_REACH) continue;
    const half = Math.sqrt(MARK_REACH ** 2 - off ** 2);
    // Whole steps from the start of the segment, so that nothing shifts on the way.
    const n = Math.ceil(seg.l / STEP),
      step = seg.l / n;
    const first = Math.max(0, Math.floor((foot - half) / step)),
      last = Math.min(n, Math.ceil((foot + half) / step));
    const dashes = (s0, s1, side) => {
      for (let k = Math.floor((seg.from + s0) / 8); k * 8 < seg.from + s1; k++) {
        const a = Math.max(s0, k * 8 - seg.from),
          b = Math.min(s1, k * 8 + 3 - seg.from);
        if (b - a > 0.05) mark(seg, a, b, side, WHITE);
      }
    };
    let start = first,
      style = null;
    for (let i = first; i <= last; i++) {
      const s = (i + 0.5) * step;
      const next =
        i < last
          ? middleAt(seg, seg.ax + seg.ux * s, seg.az + seg.uz * s, others, crossings)
          : null;
      if (next === style) continue;
      if (style) {
        const s0 = start * step,
          s1 = i * step;
        if (style === "dashed") dashes(s0, s1, 0);
        else if (!european || lanesEachWay(seg) > 1) {
          mark(seg, s0, s1, 0, hongKong || european ? WHITE : YELLOW);
          const each = lanesEachWay(seg);
          for (let k = 1; k < each; k++) for (const side of [-1, 1]) dashes(s0, s1, (side * seg.w * k) / 2 / each);
        }
      }
      start = i;
      style = next;
    }
  }
}

/** Where a line from a to b, in units, passes an edge of the terrain's triangles. */
export function creases(a, b) {
  const cuts = [0, 1];
  for (const f of edges) {
    const [from, to] = [f(a), f(b)];
    if (Math.abs(to - from) < 1e-9) continue;
    for (let n = Math.ceil(Math.min(from, to)); n <= Math.max(from, to); n++) {
      const t = (n - from) / (to - from);
      if (t > 1e-5 && t < 1 - 1e-5) cuts.push(t);
    }
  }
  // Edges cross in the corners of the triangles, where nothing is left between two cuts.
  return cuts.sort((a, b) => a - b).filter((t, i) => !i || t - cuts[i - 1] > 1e-5);
}

/* ---------- Materials ---------- */

const tone = (hex) => ({ value: new T.Color(hex) });
const pavingHead = `
uniform sampler2D streetField;
uniform vec2 streetShift;
uniform vec3 asphaltTone,gutterTone,kerbTone,paverTone,edgeTone,ironTone,vergeTone;
varying vec2 vStreet;
float streetSnow; // the share of fallen snow that stays, for environment.js
float streetHash(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float streetNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(streetHash(i),streetHash(i+vec2(1.,0.)),f.x),
    mix(streetHash(i+vec2(0.,1.)),streetHash(i+vec2(1.,1.)),f.x),f.y);
}
// Share of a pixel inside a border, and on a line of some half width.
float streetIn(float d,float px){return clamp(.5-d/px,0.,1.);}
float streetLine(float d,float w,float px){return streetIn(abs(d)-w,px)*min(1.,2.*w/px);}`;
// Old European streets have setts of 14 cm in rows across the street, each with a round back.
const setts = european ? `
  float across0=cos(turn),across1=sin(turn);
  vec2 sett=vec2(across0*plan.x+across1*plan.y,across0*plan.y-across1*plan.x)/vec2(.14,.18);
  sett.y+=.5*mod(floor(sett.x),2.)+.2*streetHash(vec2(floor(sett.x),7.));
  vec2 back=abs(fract(sett)-.5);
  float chip=streetHash(floor(sett)+13.),near=1.-smoothstep(.035,.11,foot);
  surface=asphaltTone*(.94+.12*broad)*(1.+grit*.12);
  surface*=1.+((chip-.5)*.34+.1-.5*smoothstep(.3,.5,max(back.x,back.y)))*near;
  surface*=mix(vec3(1.),vec3(1.05,.97,.9),step(.7,fract(chip*7.))*near);
` : "";
// Every detail fades out before it gets smaller than a pixel, so that nothing crawls.
// Hashes and lookups are the cost of this on a phone: one noise serves all surfaces.
const pavingBody = `
  vec4 field=texture2D(streetField,vStreet/${FIELD}.);
  vec3 away=(field.rgb-.5)*${2 * RANGE}.;
  // Directions must not be mixed, so they are read from the middle of a texel.
  float code=floor(texture2D(streetField,(floor(vStreet)+.5)/${FIELD}.).a*255.+.5);
  float mainStreet=mod(code,2.),turn=floor(code*.5)*${(Math.PI / 128).toFixed(8)};
  vec2 plan=vStreet+streetShift;
  float foot=length(fwidth(vStreet));
  float drivePx=max(fwidth(away.x),.004),walkPx=max(fwidth(away.y),.004);
  float drive=streetIn(away.x,drivePx),curbed=streetIn(away.x-.22,drivePx);
  float paved=max(curbed,streetIn(away.y,walkPx));
  float broad=streetNoise(plan*.4);
  float close=1.-smoothstep(.04,.15,foot),medium=1.-smoothstep(.2,.7,foot);
  // Dust and soil beside the paving, instead of a cut to the bare map.
  float outside=min(away.y,away.x-.22);
  float verge=.6*medium*(1.-smoothstep(0.,.3+.6*broad,outside));
  float cover=paved+(1.-paved)*verge;
  float shown=cover*smoothstep(0.,.6,away.z)*(1.-smoothstep(70.,100.,length(vViewPosition)*${METRES}.));
  // Derivatives are taken before anything is discarded.
  vec2 px=dFdx(vStreet),py=dFdy(vStreet),slope=vec2(dFdx(away.x),dFdy(away.x));
  if(shown<.01)discard;

  // Round stones of 2 cm, and clumps of 8 cm on a turned grid.
  vec2 fine=plan*45.,rough=vec2(.8*plan.x-.6*plan.y,.6*plan.x+.8*plan.y)*13.;
  float grit=(streetHash(floor(fine))-.5)*(1.-smoothstep(.3,.6,length(fract(fine)-.5)))
    *(1.-smoothstep(.006,.024,foot));
  float clump=(streetHash(floor(rough))-.5)*(1.-smoothstep(.2,.5,length(fract(rough)-.5)))
    *(1.-smoothstep(.02,.075,foot));

  // Asphalt: polished by wheels 1.1 and 2.8 m from the kerb, with oil between them.
  // Measured from the kerb, the tracks end by themselves where a junction opens.
  float depth=-away.x;
  float track=1.-smoothstep(.12,.55,abs(abs(depth-1.95)-.85));
  float oil=1.-smoothstep(.1,.5,abs(depth-1.95));
  vec3 surface=asphaltTone*(.93+.14*broad);
  surface*=1.+grit*(.42-.14*track)+clump*.16+(.075*track-.07*oil)*(.4+broad)*medium;

${setts}
  // Iron lids between the wheel tracks. The field at the middle of a lid decides for
  // all of it, so that none is cut by a kerb or lies on a marking.
  vec2 block=floor(plan/9.);
  float pick=streetHash(block+71.);
  vec2 spot=(block+.1+.8*vec2(pick,fract(pick*61.7)))*9.;
  vec2 bed=(texture2D(streetField,(spot-streetShift)/${FIELD}.).rb-.5)*${2 * RANGE}.;
  float laid=step(bed.x,-1.3)*step(-2.4,bed.x)*step(1.,bed.y)*medium;
  vec2 lidAt=plan-spot;
  float r=length(lidAt);
  vec2 tread=abs(fract(lidAt*14.)-.5);
  vec3 iron=ironTone*(1.+(.3*smoothstep(.22,.3,max(tread.x,tread.y))-.15)
    *(1.-smoothstep(.015,.045,foot))*streetIn(r-.27,foot));
  iron*=1.-.4*streetLine(r-.29,.008,foot);
  surface*=1.-.16*laid*streetIn(r-.44,foot);
  surface=mix(surface,iron,laid*streetIn(r-.33,foot));

  // Stones of one metre along the kerb, only where it runs along the street: not
  // around the end of a street or a corner that belongs to another one.
  float c=cos(turn),s=sin(turn);
  vec2 lane=vec2(c*plan.x+s*plan.y,c*plan.y-s*plan.x);
  float skew=(slope.x*py.y-slope.y*px.y)*c+(slope.y*px.x-slope.x*py.x)*s;
  float straight=1.-smoothstep(.2,.4,abs(skew)/max(abs(px.x*py.y-px.y*py.x),1e-9));
  float part=fract(lane.x),piece=streetHash(vec2(floor(lane.x),code));
  float seam=straight*close*streetLine(.5-abs(part-.5),.005,foot);

  // The concrete gutter, dirty towards the kerb, with a drain here and there.
  vec3 gutter=gutterTone*(1.-.16*smoothstep(-.3,0.,away.x)*(.5+broad)+grit*.14-seam*.35);
  float drain=straight*medium*step(.94,piece)*streetIn(abs(part-.5)-.25,foot)
    *streetIn(abs(depth-.15)-.11,drivePx);
  float slot=(1.-smoothstep(.2,.3,abs(fract(part*20.)-.5)))*(1.-smoothstep(.012,.04,foot));
  gutter=mix(gutter,ironTone*(.85-.55*slot),drain);
  surface=mix(surface,gutter,streetIn(depth-.3,drivePx));
  surface*=1.-.25*close*streetLine(depth-.3,.008,drivePx);
  surface=mix(surface,edgeTone,(.62+.24*broad)*mainStreet*streetLine(away.x+.55,.07,drivePx));

  // Pavers of 40 by 20 cm in running bond, laid along the street. Some are darker
  // or warmer than the rest, as after repairs.
  vec2 brick=lane/vec2(.4,.2);
  brick.x+=.5*mod(floor(brick.y),2.);
  vec2 gap=(.5-abs(fract(brick)-.5))*vec2(.4,.2);
  float joint=1.-smoothstep(.004,.008+foot*.7,min(gap.x,gap.y));
  float fired=streetHash(floor(brick));
  vec3 stone=paverTone*(.94+.12*broad);
  stone*=1.+((fired-.5)*.15-joint*.28)*close+grit*.12+clump*.06;
  stone*=mix(vec3(1.),vec3(.86,.87,.89),step(.92,fired)*close);
  stone*=mix(vec3(1.),vec3(1.04,.95,.89),step(fired,.07)*close);
  stone*=1.-.12*broad*smoothstep(-.6,-.1,away.y)*medium; // damp and dust at the edge
  stone=mix(stone,kerbTone*(.92+grit*.12),streetIn(-away.y-.12,walkPx)*(1.-curbed));

  // The kerb, with a dark seam at its foot.
  vec3 kerb=kerbTone*(1.+(piece-.5)*.1*straight*close+grit*.16-seam*.4);
  kerb*=1.-.35*streetLine(away.x-.02,.02,drivePx);
  vec3 street=mix(mix(stone,kerb,curbed),surface,drive);
  vec3 soil=vergeTone*(.9+.2*broad+clump*.3+grit*.2);
  diffuseColor.rgb*=mix(soil,street,paved/cover);

  // Snow is cleared from the road to a thin slush, about as grey as on the map. Wheels
  // open it further, and a bank is left along the kerb.
  float slush=mix(.44+.16*broad,.26,track*medium);
  slush=mix(slush,.74,1.-smoothstep(.1,.7,depth));
  slush*=1.-.45*mainStreet*streetLine(away.x+.55,.07,drivePx);
  float trodden=.84+.1*broad-.14*joint*close;
  streetSnow=mix(.96,mix(mix(trodden,.72,curbed),slush,drive),paved/cover);
  diffuseColor.a*=shown;`;
// Street lamps after dark, in place of those on the map underneath: an even light, for
// maps without a painted night.
const lamplight = "totalEmissiveRadiance*=diffuseColor.rgb;";
// Otherwise the light painted on the terrain, or the least light of a street (emissive)
// where that is darker. The terrain glows in the colour of the light alone, so the
// surface shows in it only as far as it covers the terrain. The curve keeps pale stone
// in a pool from burning out.
export const poolLight = `
  vec3 lampLit=max(lampGround,totalEmissiveRadiance)*2.4*diffuseColor.rgb/(diffuseColor.rgb+.47);
  totalEmissiveRadiance=mix(lampGround,lampLit,diffuseColor.a);`;

/** Let a material read the night of the map, `frame` being its offset and scale there. */
function wireNight(shader, night, frame) {
  Object.assign(shader.uniforms, {
    lampMap: { value: night.map },
    lampFrame: { value: frame },
    lampsOn: night.on,
  });
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nuniform vec4 lampFrame;varying vec2 vLamp;")
    .replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\nvLamp=position.xz*lampFrame.zw+lampFrame.xy;",
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      "#include <common>\nuniform sampler2D lampMap;uniform float lampsOn;varying vec2 vLamp;",
    )
    // Before anything is discarded, as the lookup needs derivatives. None by day.
    .replace(
      "#include <map_fragment>",
      `vec3 lampGround=vec3(0.);
      if(lampsOn>0.)lampGround=texture2D(lampMap,vLamp).rgb*lampsOn;
      #include <map_fragment>`,
    )
    .replace("#include <emissivemap_fragment>", poolLight);
}

function createMaterials(field, shift, night, frame) {
  const common = {
    transparent: true,
    depthWrite: false,
    emissive: 0x000000,
    userData: { streetSnow: true, ownLamps: true }, // both shaders tell environment.js where snow stays
  };
  const kind = night ? "-night" : "";
  const paving = new T.MeshLambertMaterial(common);
  paving.extensions = { derivatives: true }; // fwidth on WebGL 1
  paving.customProgramCacheKey = () => "walk-paving" + kind;
  paving.onBeforeCompile = (shader) => {
    if (night) wireNight(shader, night, frame);
    Object.assign(shader.uniforms, {
      streetField: { value: field },
      streetShift: { value: shift },
      asphaltTone: tone(D_ASPHALT.tertiary), // the middle of the map's tones, readable at night
      gutterTone: tone("#a3a39c"),
      kerbTone: tone("#cbc9c0"),
      paverTone: tone("#b7b2a7"),
      edgeTone: tone(european ? "#8c857a" : "#d9ab4c"),
      ironTone: tone("#4a4c4e"), // below the asphalt, or lids would vanish in it
      vergeTone: tone("#8f8874"),
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vStreet;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvStreet=position.xz*${METRES}.;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>" + pavingHead)
      .replace("#include <map_fragment>", "#include <map_fragment>\n{" + pavingBody + "\n}")
      .replace("#include <emissivemap_fragment>", lamplight);
  };
  const marks = new T.MeshLambertMaterial({ ...common, vertexColors: true, opacity: 0.86 });
  marks.customProgramCacheKey = () => "walk-marks" + kind;
  marks.onBeforeCompile = (shader) => {
    if (night) wireNight(shader, night, frame);
    shader.fragmentShader = shader.fragmentShader
      // Lines stay faintly visible in the slush.
      .replace("#include <common>", "#include <common>\nconst float streetSnow=.55;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        diffuseColor.a*=1.-smoothstep(48.,75.,length(vViewPosition)*${METRES}.);`,
      )
      .replace("#include <emissivemap_fragment>", lamplight);
  };
  return { paving, marks };
}

/* ---------- Meshes ---------- */

const dynamic = (list, size, normalized) =>
  new T.BufferAttribute(list, size, normalized).setUsage(T.DynamicDrawUsage);

function patchGeometry() {
  const side = CELLS + 1,
    index = [];
  // The diagonals run as in terrainChunk() of region.js.
  for (let j = 0; j < CELLS; j++)
    for (let i = 0; i < CELLS; i++) {
      const a = j * side + i,
        b = a + side;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", dynamic(new Float32Array(side * side * 3), 3));
  g.setAttribute("normal", dynamic(new Float32Array(side * side * 3), 3));
  g.setIndex(index);
  return g;
}
function marksGeometry() {
  const g = new T.BufferGeometry(),
    vertices = MAX_MARKS * 4;
  const normal = new Int8Array(vertices * 3),
    index = new Uint16Array(MAX_MARKS * 6);
  for (let i = 0; i < vertices; i++) normal[i * 3 + 1] = 127;
  for (let i = 0; i < MAX_MARKS; i++)
    index.set([0, 1, 2, 0, 2, 3].map((n) => i * 4 + n), i * 6);
  g.setAttribute("position", dynamic(new Float32Array(vertices * 3), 3));
  g.setAttribute("color", dynamic(new Uint8Array(vertices * 3), 3, true));
  g.setAttribute("normal", new T.BufferAttribute(normal, 3, true));
  g.setIndex(new T.BufferAttribute(index, 1));
  g.setDrawRange(0, 0);
  return g;
}

// Loaded with the regional map already. Without the list nothing is left out.
const loadCrossings = () => import("#town/streets.json").then((m) => m.default.crossings);

/**
 * Paving for walks on the regional map, in `group` only while it is shown.
 * `crossings` lists painted crossings, or a function that loads them; the lane
 * markings wait for it, and `onReady()` tells when they have changed the picture.
 * `map.night`, if there is one, holds the texture with the light on the ground of the
 * map, the `box` [x, z, width, depth] that it covers and a uniform that is 1 after dark.
 * The texture belongs to the map and outlives every walk.
 */
export function createWalkPaving({
  map,
  ground,
  group,
  crossings = loadCrossings,
  onReady = () => {},
}) {
  const near = indexStreets(map, ground),
    fill = createField();
  const pixels = new Uint8Array(COUNT * 4);
  const field = new T.DataTexture(pixels, FIELD, FIELD, T.RGBAFormat);
  field.magFilter = field.minFilter = T.LinearFilter;
  field.generateMipmaps = false;
  const shift = new T.Vector2();
  const { night = null } = map,
    frame = new T.Vector4();
  const materials = createMaterials(field, shift, night, frame);
  const patch = new T.Mesh(patchGeometry(), materials.paving),
    marks = new T.Mesh(marksGeometry(), materials.marks);
  const root = new T.Group();
  root.name = "walk-paving";
  root.add(patch, marks);
  [patch, marks].forEach((mesh, i) => {
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // always around the walker
    mesh.renderOrder = i - 2; // before anything else that is transparent
  });

  let centre = null, // metres
    base = null, // where the pattern of this walk starts
    painted = Array.isArray(crossings) ? crossings : null;
  const inMetres = (list) => list.map(([x, z]) => [x * METRES, z * METRES]);
  if (painted) painted = inMetres(painted);
  else
    crossings()
      .catch(() => [])
      .then((list) => {
        painted = inMetres(list);
        if (!centre) return;
        drawMarks(near(centre.x, centre.z, MARK_REACH + 35));
        onReady();
      });

  function drawPatch() {
    const { position, normal } = patch.geometry.attributes;
    const i0 = Math.floor((root.position.x - ORIGIN[0]) / GRID),
      j0 = Math.floor((root.position.z - ORIGIN[1]) / GRID);
    const n = new T.Vector3();
    for (let j = 0; j <= CELLS; j++)
      for (let i = 0; i <= CELLS; i++) {
        const x = ORIGIN[0] + (i0 + i) * GRID,
          z = ORIGIN[1] + (j0 + j) * GRID,
          k = j * (CELLS + 1) + i;
        position.setXYZ(k, x - root.position.x, ground(x, z) + PAVING_LIFT, z - root.position.z);
        n.set(
          ground(x - GRID, z) - ground(x + GRID, z),
          2 * GRID,
          ground(x, z - GRID) - ground(x, z + GRID),
        ).normalize();
        normal.setXYZ(k, n.x, n.y, n.z);
      }
    position.needsUpdate = normal.needsUpdate = true;
  }

  function drawMarks(segments) {
    const { position, color } = marks.geometry.attributes;
    const { x: ox, z: oz } = root.position;
    let count = 0;
    function mark({ ax, az, ux, uz }, s0, s1, side, [r, g, b]) {
      const at = (s, t) => [(ax + ux * s - uz * t) / METRES, (az + uz * s + ux * t) / METRES];
      // Cut where the ground bends, so that no part floats or sinks.
      const cuts = creases(at(s0, side), at(s1, side));
      for (let i = 1; i < cuts.length && count < MAX_MARKS; i++, count++) {
        const from = s0 + (s1 - s0) * cuts[i - 1],
          to = s0 + (s1 - s0) * cuts[i];
        [[from, 0.075], [to, 0.075], [to, -0.075], [from, -0.075]].forEach(([s, t], k) => {
          const [x, z] = at(s, side + t),
            n = count * 4 + k;
          position.setXYZ(n, x - ox, ground(x, z) + MARK_LIFT, z - oz);
          color.array.set([r, g, b], n * 3);
        });
      }
    }
    if (painted) layMarkings(segments, centre.x, centre.z, painted, mark);
    marks.geometry.setDrawRange(0, count * 6);
    marks.visible = count > 0;
    position.needsUpdate = color.needsUpdate = true;
  }

  /** Keep up with the walker. Returns whether the surroundings were built again. */
  function follow({ x, z }) {
    const mx = x * METRES,
      mz = z * METRES;
    if (centre && Math.hypot(mx - centre.x, mz - centre.z) < FOLLOW) return false;
    centre = { x: mx, z: mz };
    // Whole metres, so that every texel samples the same places as before.
    const x0 = Math.round(mx) - FIELD / 2,
      z0 = Math.round(mz) - FIELD / 2;
    base ??= [x0, z0];
    shift.set(x0 - base[0], z0 - base[1]);
    root.position.set(x0 / METRES, 0, z0 / METRES);
    if (night) {
      // The same coordinates as on the terrain, wherever the patch lies.
      const [x, z, w, d] = night.box;
      frame.set((root.position.x - x) / w, 1 - (root.position.z - z) / d, 1 / w, -1 / d);
    }
    const segments = near(mx, mz, FIELD / 2 + 35);
    fill(segments, x0, z0, pixels);
    field.needsUpdate = true;
    drawPatch();
    drawMarks(segments);
    if (root.parent !== group) group.add(root);
    return true;
  }

  return {
    follow,
    /** Light the street lamps when the sky, a Color, is dark. */
    light({ r, g, b }) {
      const sky = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const dusk = 1 - T.MathUtils.smoothstep(sky, 0.04, 0.22);
      // Between painted pools only the least light that keeps a street readable.
      const tone = night ? [0.045, 0.039, 0.031] : [0.42, 0.3108, 0.1764];
      for (const { emissive } of Object.values(materials))
        emissive.setRGB(...tone.map((n) => n * dusk));
    },
    /** Take everything out of the scene and off the graphics card. */
    hide() {
      centre = base = null;
      root.removeFromParent();
      patch.geometry.dispose();
      marks.geometry.dispose();
      field.dispose();
    },
  };
}
