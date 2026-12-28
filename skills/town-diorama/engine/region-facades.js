import * as hk from "./hong-kong/facades.js";
import { addWalls, planWalls, WALL_CAP } from "./hong-kong/walls.js";
import { hongKong } from "./city-style.js";
import { nightFront } from "./hong-kong/night.js";
import * as T from "three";
import { EMBED, bareBelow, seatBuilding } from "./building-grade.js";
import {
  FAMILY,
  facadeRecess,
  facadeView,
  familyDetail as koreanDetail,
  familyFor as koreanFor,
  familyGrid as koreanGrid,
  familyOf,
  familyWalls as koreanWalls,
  footprint,
  storeyOf,
  withFamily,
} from "./building-types.js";
import * as western from "./european-walls.js";
import { alpine, european } from "./theme.js";
import { plausibleFloors, withFloors } from "./wall-floors.js";
import { addRoofDetails, farmTone, roofTone } from "./roof-detail.js";
import { roofGrid } from "./roof-finish.js";
import { onSteps } from "./house-terraces.js";
import { addShopPavement, createObstacleIndex } from "./shop-pavement.js";
import {
  AWNING_REACH,
  addSpecialtyShops,
  createRoadIndex,
  fabricOf,
  planSpecialtyShops,
} from "./specialty-shops.js";
import { SHOP_REACH, createStreetReach } from "./street-reach.js";
import { inside } from "./block-paving.js";
import { indexBoxes } from "./box-index.js";
import { frontNumber, frontOf, frontShut, frontTwin, shopsAlong, stepped } from "./shop-fronts.js";
import { facesStreet, planSigns } from "./shop-signs.js";
import { addDoor, DOORS, doorKind, planDoor } from "./wall-doors.js";
import { GEAR_CAP, addGear, clearOfSigns, planGear } from "./wall-gear.js";

// Facades of the ordinary buildings on the regional map: palettes, the wall
// shader used by buildingMaterial() in region.js, and the close-up relief.

const { familyDetail, familyFor, familyGrid, familyWalls } = european ? western : { familyDetail: koreanDetail, familyFor: koreanFor, familyGrid: koreanGrid, familyWalls: koreanWalls };

export const tones = (list) => list.map((c) => new T.Color(c));
export function noise(x, z) {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
/** What tells the walls of one building from those of another in facadeShader, from its outline. */
export function seedOf(p) {
  const mean = (k) => p.reduce((sum, point) => sum + point[k] / p.length, 0);
  return stepped(0.05 + 0.9 * noise(mean(1), mean(0)));
}

// One paint scheme per apartment estate: wall, accent, stone base and roof.
const schemes = [
  ["#f0e4cf", "#b9785f", "#a39a8c", "#aac8ba"], // cream and terracotta
  ["#eeebe0", "#5f8f92", "#8f979a", "#bcc1b8"], // chalk and dusty teal
  ["#efdfc1", "#c39a55", "#a08f78", "#c9bda5"], // sand and ochre
  ["#e1e8e8", "#6f8ba3", "#868f96", "#aebcc0"], // pearl and slate blue
  ["#ece4d4", "#86a084", "#989b86", "#adc9bb"], // oat and sage
  ["#efdacb", "#b4766c", "#a08a80", "#c4b3a3"], // blush and clay rose
  ["#f4eedf", "#a27b5c", "#8f8375", "#c3beae"], // ivory and caramel
  ["#dce6e1", "#5d8a7c", "#87918b", "#a3c6b8"], // mist and celadon
].map(tones);
const accents = schemes.map((s) => s[1]),
  bases = schemes.map((s) => s[2]);
// Teal, ochre, terracotta, cream, sage and grey blue. Two steps apart they pair well.
const awnings = tones(["#4f8583", "#c79a4e", "#b9694d", "#e3d3b0", "#7f9872", "#6d95a0"]);

// By building type: ordinary, apartment (see schemes), office, industrial.
const walls = [
  tones(["#ecdfca", "#ddc8ab", "#c49a7e", "#e2ddd0", "#b98470", "#d0cbbd"]),
  null,
  tones(["#dce5e4", "#c4d2d6", "#e4dac8", "#cfc9bc"]),
  tones(["#ecebe3", "#d8dfe0", "#e0d9ca"]),
];
const roofs = [
  tones(["#a9c9ba", "#c9c3b7", "#cdbda3", "#b3cfc2", "#d3c8b5", "#a7aca9", "#9dc2b2", "#b7afa3"]),
  null,
  tones(["#afcbbf", "#c9c3b7", "#c7b9a3", "#a9aeac"]),
  tones(["#ced3d1", "#86a4b4", "#b5b8b2", "#93b3a4", "#b19a88"]),
];
const metal = new T.Color("#c6cbc8"),
  coping = new T.Color("#e9e3d5"),
  plant = new T.Color("#eceee6");

const plaster = tones(hk.plaster), enamel = tones(hk.enamel), roofDecks = tones(hk.roofDecks);
const familyTones = familyWalls.map((list) => list && tones(list));

// `style` is a whole number below 8192 that a group of buildings shares.
// Bits 0-2 choose the scheme, 3-4 the look and 5 the rooms per home. Bits 10-12
// hold the family of other buildings, see building-types.js.
const lookOf = (style) => (style >> 3) & 3;
const baysOf = (style) => 3 + ((style >> 5) & 1);
const HOME = 1; // building type

/** Colours of a building, and of the plant room on its roof. */
export function paletteOf(type, style, x, z) {
  if (hongKong && type <= 2) {
    const wall = plaster[Math.floor(noise(x, z) * plaster.length)];
    return { wall, roof: roofDecks[Math.floor(noise(z,x) * roofDecks.length)], plant: wall.clone().lerp(plant, 0.4) };
  }
  if (type !== HOME) {
    const pick = (list, n) => list[Math.floor(n * list.length)];
    const own = pick(familyTones[familyOf(style)] ?? walls[type], noise(x, z));
    return {
      wall: own,
      roof: pick(roofs[type], noise(z, x)),
      plant: own.clone().lerp(plant, 0.22),
    };
  }
  const [wall, accent, , roof] = schemes[style & 7];
  return {
    // Blocks of an estate differ a little, as if painted in different years.
    wall: wall.clone().multiplyScalar(0.95 + 0.05 * noise(z, x)),
    roof,
    plant: plant.clone().lerp(accent, 0.3),
  };
}
/** Whether a building has a pitched roof in a close-up: most houses of one or two storeys, some of three, and small sheds. */
function mayPitch({ type, h, shop, stilts, farm }, cx, cz) {
  if (farm) return true;
  if (hongKong) return false;
  if (european) return !stilts && type !== HOME;
  const share = shop || stilts ? 0 : type === 3 ? (h < 12 ? 0.6 : 0) : type ? 0 : h < 8 ? 0.62 : h < 11 ? 0.3 : 0;
  return noise(cz * 1.7, cx * 1.3) < share;
}
/** Colours of a building without its close-up. A roof that is pitched there has the tone of its tiles here. */
export function farTones(b) {
  const [cx, cz] = [0, 1].map((k) => b.p.reduce((sum, q) => sum + q[k] / b.p.length, 0)),
    own = b.tones ?? paletteOf(b.type, b.style, cx, cz);
  return b.p.length === 4 && mayPitch(b, cx, cz) ? { ...own, roof: b.farm ? farmTone(cx, cz) : roofTone(cx, cz, b.type === 3, european && familyOf(b.style) === FAMILY.glazed, b.brick) } : own;
}
/** Length, width and height of the plant room relative to the plain one. */
export const plantShape = (type, style) =>
  type === HOME
    ? [[1, 1, 1], [0.7, 1.1, 1.7], [1.5, 0.9, 0.75], [1.15, 1.3, 1.3]][lookOf(style)]
    : [1, 1, 1];

const swatch = (name, list) => {
  const text = list.map(
    (c) => "vec3(" + [c.r, c.g, c.b].map((v) => v.toFixed(4)).join(",") + ")",
  );
  let body = "";
  for (let i = list.length - 1; i > 0; i--)
    body += "if(n>" + (i - 0.5).toFixed(1) + ")return " + text[i] + ";";
  return "vec3 " + name + "(float n){" + body + "return " + text[0] + ";}\n";
};
/** Light of rooms, linear: warm lamps, neutral LEDs and daylight tubes. None is a pure hue. */
export const roomTones = [[1, 0.6, 0.27], [1, 0.83, 0.58], [0.9, 0.95, 0.93]];
const [warmRoom, neutralRoom, coolRoom] = roomTones.map(
  (tone) => "vec3(" + tone.map((v) => v.toFixed(3)).join(",") + ")",
);
// facadeStrip is the share of a pixel of width w that the band a-b covers, so
// thin features fade instead of flickering. facadeLamp goes from warm (0) over
// neutral (.5) to daylight (1).
export const facadeHelpers =
  "\nfloat facadeStrip(float a,float b,float x,float w){" +
  "w=max(w,.0005);return clamp((min(b,x+.5*w)-max(a,x-.5*w))/w,0.,1.);}\n" +
  `vec3 facadeLamp(float t){return mix(mix(${warmRoom},${neutralRoom},clamp(t*2.,0.,1.)),` +
  `${coolRoom},clamp(t*2.-1.,0.,1.));}\n` +
  swatch("facadeAccent", accents) +
  swatch("facadeBase", bases) +
  swatch("facadeAwning", awnings) +
  `${frontNumber}\n`;

// The body of `if(vFacade.z>=0.)`. bayMetres runs along and up one wall.
// vSpan = wall length (dm), height of the storey grid (dm; the parent building's
// for balcony stacks and stair shafts), style, packed flags:
// role (0 balcony front, 1 stair side, 2 gable, 3 projecting balconies)
// + 4 * shop + 8 * rise (dm) + 4096 * bare (m, half metres for shops), see
// packWall() in building-grade.js.
//
// The lowest storey stands on the highest ground around the building, `crest` metres up
// the wall. What a slope lays bare below it is a base of stone, with no window that the
// ground could cut. Walls that stand clear further down have more storeys there.
// vFacade.z = kind + seed + 8 * storeys if the plan tells them, see wall-floors.js.
export const facadeShader = `
          float storeys=floor(vFacade.z*.125),tag=vFacade.z-8.*storeys;
          float kind=floor(tag),seed=floor(fract(tag)*511.+.5)/511.;
          float wide=max(vSpan.x*.1,.5),tall=max(vSpan.y*.1,1.);
          float style=floor(vSpan.z+.5),code=floor(vSpan.w+.5);
          float role=floor(mod(code+.25,4.)),shop=floor(mod(code*.25+.01,2.));
          float crest=floor(mod(code*.125+.01,512.))*.1,bare=floor(code/4096.+.0001)*(shop>.5?.5:1.);
          float look=floor(mod(style*.125+.01,4.));
          float bays=3.+floor(mod(style*.03125+.005,2.));
          bool core=kind>3.5,home=kind>.5&&kind<1.5,stack=role>2.5;
          bool gable=home&&role>1.5&&!stack,balcony=home&&(role<.5||stack);
          vec2 size=vec2(4.2,3.3),low=vec2(.13,.3),high=vec2(.87,.82);
          vec3 glass=vec3(.045,.092,.13);
          if(core){size=vec2(9.,2.95);low=vec2(.32,.3);high=vec2(.68,.72);}
          else if(kind>2.5){size=vec2(9.,7.);low=vec2(.04,.56);high=vec2(.96,.76);}
          else if(kind>1.5){
            // Offices have either long ribbons of glass or tall bays between fins.
            size=vec2(2.7,3.7);glass=vec3(.045,.115,.165);
            if(look<1.5){low=vec2(-1.,.3);high=vec2(2.,.88);}
            else{low=vec2(.12,.05);high=vec2(.88,.95);}
          }else if(home){size=vec2(3.6,2.95);low=vec2(.28,.4);high=vec2(.72,.8);}
          else if(shop>.5){size=vec2(3.6,3.4);low=vec2(.08,.3);high=vec2(.92,.84);}
${familyGrid}${hongKong ? hk.windowGrid : ""}
          // A shop of one storey has a plain wall above its front.
          bool lone=shop>.5&&storeys>.5&&storeys<1.5;
          if(lone)form=0.;
          // Whole bays and storeys fit every wall, so corners stay clean.
          float street=crest+(shop>.5?min(4.2,(tall-crest)*.6):0.);
          vec2 body=vec2(wide,max(tall-street,1.));
          vec2 count=max(vec2(1.),floor(body/size+.5));
          if(storeys>.5)count.y=max(1.,storeys-shop);
          bool homes=balcony&&!stack&&wide>7.;
          if(homes)count.x=max(1.,floor(wide/(bays*3.6)+.5))*bays;
          vec2 cell=body/count;
          vec2 at=vec2(bayMetres.x,bayMetres.y-street)/cell;
          if(core)at.y+=.5; // landings sit between the storeys
          // Where this wall begins: its storeys and, for a shop, the pavement before it.
          float lowest=street-floor(bare/cell.y+.02)*cell.y,rise=shop>.5?crest-bare:lowest;
          street=shop>.5?street-bare:lowest;
          vec2 id=floor(at),f=fract(at),px=bayWidth/cell;
          // A wall seen edge-on squeezes its bays but not its storeys: these stay as bands.
          vec2 clear=1.-smoothstep(.3,.85,px);
          float sharp=min(clear.x,clear.y);
          bool living=false;
          if(balcony){
            // Wide living rooms between ordinary windows give each home a rhythm.
            float room=floor(mod(id.x+.25,bays));
            living=!homes||(room>.5&&room<bays-1.5);
            low=living?vec2(-1.,.34):vec2(.18,.38);
            high=living?vec2(2.,.93):vec2(.82,.82);
          }
          vec2 opening=min(high,vec2(1.))-max(low,vec2(0.));
          float pane=balcony?.45:opening.x*opening.y,roll=.5;
          // Villas have a small bathroom or stair window in every third bay.
          if(form>2.5&&form<3.5&&mod(id.x+.25,3.)>=2.){low=vec2(.36,.5);high=vec2(.64,.8);}
          // Neighbouring bays share a lamp where one alone is narrower than a pixel.
          // Groups double in size one by one, so that zooming never changes all lamps at once.
          float level=max(0.,log2(px.x/.35)),crowd=exp2(floor(level));
          if(fract(sin(dot(vec2(floor(id.x/crowd/2.),id.y)+seed*53.,vec2(39.3468,11.135)))*43758.5453)<fract(level))crowd*=2.;
          if(clear.y>0.){
            roll=fract(sin(dot(vec2(floor(id.x/crowd),id.y)+seed*37.,vec2(12.9898,78.233)))*43758.5453);
            pane=mix(pane,mix(balcony?1.:opening.x,facadeStrip(low.x,high.x,f.x,px.x),clear.x)
              *facadeStrip(low.y,high.y,f.y,px.y),clear.y);
          }
          if(lone||gable||(core&&wide<2.)||bayMetres.y<lowest)pane=0.;
          vec3 paint=diffuseColor.rgb*mix(.84,1.04,smoothstep(0.,16.,bayMetres.y));
          float gate=0.;

${facadeView}
          if(home){
            vec3 accent=facadeAccent(floor(mod(style+.25,8.)));
            if(gable&&wide>5.&&tall>15.){
              // Opaque end walls carry one large composition per estate.
              float x=bayMetres.x/wide,w=bayWidth.x/wide;
              float field;
              if(look<.5)field=facadeStrip(.24,.76,x,w);
              else if(look<1.5)field=facadeStrip(-1.,.44,x,w)+facadeStrip(.52,.58,x,w);
              else{
                float split=smoothstep(-.5,.5,(bayMetres.y-tall*(look<2.5?.66:.5))/bayWidth.y);
                field=look<2.5?mix(facadeStrip(.4,.6,x,w),1.,split)
                  :mix(facadeStrip(.5,2.,x,w),facadeStrip(-1.,.5,x,w),split);
              }
              paint=mix(paint,accent,field*.86);
            }else if(role>.5&&role<1.5&&wide>10.){
              // One stair and lift shaft for each pair of homes.
              float run=wide/max(1.,floor(wide/24.+.5));
              float x=(fract(bayMetres.x/run)-.5)*run;
              float shaft=facadeStrip(-1.7,1.7,x,bayWidth.x);
              float landing=facadeStrip(-.6,.6,x,bayWidth.x)*facadeStrip(.3,.72,fract(at.y+.5),px.y)*sharp;
              paint=mix(paint,accent,shaft*.88);
              pane=max(pane*(1.-shaft),landing);solid=shaft;
            }else if(homes){
              // A painted pier marks where one home ends and the next begins.
              float period=bays*cell.x,x=(fract(at.x/bays+.5)-.5)*period;
              float pier=mix(1.1/period,facadeStrip(-.55,.55,x,bayWidth.x),1.-smoothstep(3.,7.,bayWidth.x));
              pane*=1.-pier;solid=pier;
              paint=mix(paint,accent,pier*(mod(look+.25,2.)<1.?.75:.3));
            }
            if(living&&sharp>0.){
              // Balcony: slab edge, tinted guard, a bright handrail and sashes.
              // Half of the estates have pale steel rails before a shaded balcony.
              float guard=facadeStrip(.08,.31,f.y,px.y)*sharp;
              vec3 screen=mix(paint,accent,.6);
              if(mod(look+.25,2.)>=1.){
                float rails=mix(.3,facadeStrip(0.,.048,fract(bayMetres.x/.16)*.16,bayWidth.x),
                  1.-smoothstep(.2,.5,bayWidth.x/.16));
                screen=mix(paint*vec3(.36,.4,.44),vec3(.66,.67,.64),rails);
              }
              paint=mix(paint,screen,guard*.85);
              paint=mix(paint,vec3(.8,.775,.71),facadeStrip(0.,.055,f.y,px.y)*sharp*.7);
              paint=mix(paint,vec3(.84,.83,.78),facadeStrip(.29,.345,f.y,px.y)*sharp*.7);
              paint*=1.-.22*facadeStrip(.055,.1,f.y,px.y)*sharp;
              pane*=1.-.55*facadeStrip(.485,.515,f.x,px.x)*sharp;
            }
            if(tall>24.){
              float base=crest+cell.y*(2.+floor(mod(look+.25,2.)));
              float above=smoothstep(-.5,.5,(bayMetres.y-base)/bayWidth.y);
              paint=mix(facadeBase(floor(mod(style+.25,8.))),paint,.2+.8*above);
              paint*=1.-.2*facadeStrip(base-.15,base+.15,bayMetres.y,bayWidth.y);
              if(!stack&&!gable){
                float crown=smoothstep(-.5,.5,(bayMetres.y-tall+cell.y)/bayWidth.y);
                paint=mix(paint,accent,crown*(mod(look+.25,2.)<1.?.25:.75));
              }
            }
          }
${familyDetail}${facadeRecess}
          // Glass: sky toward the head, some drawn curtains, shade under the slab.
          vec3 tint=mix(glass,vec3(.17,.3,.4),.3);
          if(sharp>0.){
            if(!core&&!gable){
              paint*=1.-.1*facadeStrip(0.,.05,f.y,px.y)*sharp;
              paint*=1.+(roll-.5)*.02*sharp;
            }
            // Blue sky below, dim warm rooms above it, and here and there a pale blind.
            float up=clamp((f.y-low.y)/max(high.y-low.y,.01),0.,1.);
            vec3 near=mix(vec3(.105,.255,.37)*(.55+.7*roll),glass*(.6+.6*roll),smoothstep(.15,.95,up));
            near=mix(near,vec3(.2,.185,.15),smoothstep(.45,1.,up)*step(.45,fract(roll*5.))*.6);
            near=mix(near,vec3(.5,.47,.4),step(.84,fract(roll*11.))*.5*step(.4,up));
            near*=1.-.5*facadeStrip(high.y-.1,high.y,f.y,px.y);
            if(closeup>0.){
              // Deep glass mirrors roofs across the street and the sky above them. Each
              // pane hangs a little differently, so neighbours catch another part of it.
              float tilt=fract(roll*7.3)-.5,gaze=f.y+slip.x*.12+tilt*.5;
              float skyline=smoothstep(.42,.62,gaze+.12*step(.5,fract(f.x*1.5+roll*3.)));
              vec3 mirrored=mix(vec3(.03,.06,.085),vec3(.17,.36,.49),skyline);
              float glance=1.-eye.z;
              vec3 mirror=mix(near*.9,mirrored,.16+.5*glance*glance+.14*step(.3,tilt));
              near=mix(near,mirror*(1.-.5*sunk),closeup);
            }
            tint=mix(tint,near,sharp);
          }
${hongKong ? hk.windowFinish : ""}
          vec3 plain=paint;
          paint=mix(paint,tint,pane*.94);

          // Some windows are lit, one by one.
          if(darkness>0.){
            float share=kind>2.5?.5:kind>1.5?.42:.36;
            float lit=mix(share*.6,step(roll,share)*(.55+roll),max(sharp,.6*clear.y));
            // facadeLamp from lamps.x, the warmest, to lamps.x+lamps.y, the coolest.
            // Stairs are alike, offices neutral, homes mixed, small houses warm.
            vec2 lamps=core?vec2(.6,0.):kind>1.5?vec2(.45,.45):home?vec2(0.,.9):vec2(0.,.7);
            float choice=.5;
            if(sharp>0.){
              // The rooms of one home share their lamps, and so does an office floor.
              float tenant=stack||kind>1.5?0.:homes?floor((id.x+.25)/bays):id.x;
              float own=fract(sin(dot(vec2(tenant,id.y)+seed*53.,vec2(39.3468,11.135)))*24634.63);
              choice=mix(.5,own,sharp);
              // Brighter toward the ceiling, softer behind drawn curtains.
              lit*=mix(1.,(.42+.62*f.y)*(1.-.35*step(.76,fract(roll*11.))),sharp);
            }
            windowLight=facadeLamp(lamps.x+lamps.y*choice+(seed-.5)*.15)*lit*pane*darkness;
          }

          // Street level: shopfronts of about 5 m under a plain fascia, y metres up.
          if(shop>.5&&role<1.5&&bayMetres.y<street+bayWidth.y){
            float y=bayMetres.y-rise,h=street-rise,head=h-1.15; // awnings hang from h-1.8 to h-.75
            float units=max(1.,floor(wide/5.+.5)),run=wide/units,x=bayMetres.x/run,w=bayWidth.x/run;
            float unit=clamp(floor(x),0.,units-1.),clear=1.-smoothstep(.25,.8,w);
            float n=frontNumber(unit,seed);
            x-=unit;
            float shut=mix(.18,${frontShut},clear),trading=1.-shut;
            float front=mix(.88,facadeStrip(.06,.94,x,w),clear)*facadeStrip(.06,head,y,bayWidth.y);
            float band=facadeStrip(h-1.,h-.2,y,bayWidth.y)*mix(.94,facadeStrip(.03,.97,x,w),clear);
            vec3 first=facadeAwning(floor(mod(style+.25,6.)));
            vec3 other=facadeAwning(floor(mod(style+2.25,6.)));
            vec3 tone=mix(mix(first,other,.5),mod(unit+.25,2.)<1.?first:other,clear);
            float climb=clamp(y/head,0.,1.);
            vec3 inside=mix(vec3(.14,.15,.145),vec3(.29,.33,.33),climb);
            vec3 shutter=mix(vec3(.45,.47,.46),tone,.18);
            // Each shop has its own lamps, from warm to neutral white.
            vec3 bulb=facadeLamp(mix(.25,fract(n*19.)*.5,clear)),shine=bulb*.56;
            // Fascias differ from shop to shop: painted, charcoal metal or pale panel.
            float make=fract(n*31.);
            vec3 sheet=make<.34?vec3(.11,.12,.125):make<.6?vec3(.68,.67,.63):tone;
            vec3 board=mix(tone,sheet,clear*.8)*mix(.88,1.04,smoothstep(h-1.,h-.2,y));
            // Joinery only where pixels are small enough for it.
            float fine=clear*(1.-smoothstep(.07,.2,max(bayWidth.x,bayWidth.y)));
            if(fine>0.){
              vec3 metal=fract(n*5.)<.55?vec3(.085,.095,.095):vec3(.5,.52,.5);
              float m=(x-.5)*run,reach=run*.44,wx=bayWidth.x,wy=bayWidth.y;
              if(shut>.5){
                // Roller shutter: slats, guide rails and a bottom bar.
                float slats=1.-smoothstep(.25,.7,wy/.13);
                shutter*=1.-.3*slats*facadeStrip(0.,.3,fract(y/.13),wy/.13);
                shutter*=1.-.4*fine*max(facadeStrip(reach-.09,reach+.1,abs(m),wx),facadeStrip(0.,.17,y,wy));
              }else{
                // The door stands at either end or, with two leaves, in the middle.
                // q runs along the front: door below 0, windows from 0 to span.
                float leaf=min(.95,reach*.6),plan=fract(n*13.);
                bool twin=${frontTwin};
                float q=twin?abs(m)-leaf:(plan<.65?m:-m)+reach-leaf;
                float span=(twin?1.:2.)*reach-leaf,pitch=span/max(1.,floor(span/1.4+.5));
                bool door=q<0.;
                float edge=door?min(-q,q+leaf):abs(fract(q/pitch+.5)-.5)*pitch;
                float sill=door?.26:.3+.3*fract(n*23.);
                float frame=facadeStrip(-.05,door?.09:.05,edge,wx);
                frame=max(frame,max(facadeStrip(2.16,2.25,y,wy),facadeStrip(head-.08,head,y,wy)));
                frame=max(frame,facadeStrip(sill-.03,sill+.05,y,wy));
                float kick=facadeStrip(-1.,sill,y,wy);
                vec3 room=inside*.86;
                // Goods stand behind the glass and move against the frame.
                float inward=twin?sign(m):plan<.65?1.:-1.;
                vec2 back=vec2(q+slip.x*inward*.55,y+slip.y*.55);
                if(!door&&fract(n*17.)<.62){
                  // Shelves with muted goods, as plain blocks.
                  // From books to boxes, as large as the trade has them.
                  vec2 pack=mix(vec2(.2,.36),vec2(.5,.56),fract(n*37.)*fract(n*37.));
                  vec2 slot=vec2(back.x,back.y-sill)/pack,grid=vec2(wx,wy)/pack;
                  vec2 part=fract(slot);
                  float g=fract(sin(dot(floor(slot)+floor(n*37.),vec2(12.9898,78.233)))*43758.5453);
                  float near=1.-smoothstep(.03,.09,max(wx,wy)),shelves=facadeStrip(-3.,mix(1.2,2.06,step(.4,fract(n*61.))),back.y,wy);
                  float stock=facadeStrip(.1,.9,part.x,grid.x)*facadeStrip(.12,.45+.4*g,part.y,grid.y);
                  vec3 goods=mix(mix(vec3(.5,.27,.15),vec3(.25,.38,.34),step(.4,fract(g*7.))),vec3(.55,.47,.3),step(.75,fract(g*7.)));
                  room=mix(room,goods,shelves*mix(.3,stock*.7,near));
                  room*=1.-.4*facadeStrip(0.,.12,part.y,grid.y)*near*shelves;
                }else if(!door){
                  // A pale roller shade, drawn part of the way.
                  float hem=1.45+.55*fract(n*29.);
                  room=mix(room,vec3(.52,.48,.4),facadeStrip(hem,9.,y,wy)*.75);
                  room*=1.-.3*facadeStrip(hem,hem+.06,y,wy);
                }
                // Lamps hang on wires over the counter of every other shop, a little inside.
                float bright=0.;
                if(!door&&fract(n*43.)<.6){
                  vec2 hung=vec2((fract(back.x/pitch)-.5)*pitch,back.y-1.98);
                  float shade2=length(hung*vec2(1.,1.25));
                  bright=1.-smoothstep(.13-wx,.13+wx,shade2);
                  room=mix(room,vec3(.05),facadeStrip(-.012,.012,hung.x,wx)*step(0.,hung.y)*.7);
                  room=mix(room,mix(vec3(1.,.86,.6),bulb,.3),bright);
                }
                // The street mirrored in the glass: sky above and a soft slanting sheen.
                float slant=fract((bayMetres.x+y*.6)/3.7);
                float sheen=smoothstep(.1,.35,slant)*(1.-smoothstep(.35,.6,slant));
                vec3 view=mix(room,vec3(.42,.53,.57),.06+.2*climb+.16*sheen+.2*(1.-eye.z)*(1.-eye.z));
                view=mix(view,door?metal*.8+.06:mix(metal,tone,.35)*.75,kick);
                view=mix(view,metal,frame);
                float handle=door?facadeStrip(.14,.19,twin?q+leaf:-q,wx)*facadeStrip(.85,1.45,y,wy):0.;
                view=mix(view,vec3(.68,.68,.63),handle);
                // By night the rooms glow, with a strip light under the ceiling.
                float lamp=facadeStrip(2.62,2.7,y,wy);
                // What stands inside keeps dark against it.
                float body=clamp(dot(room,vec3(1.2)),.3,1.);
                vec3 warm=bulb*vec3(1.,.9,.74)*(.1+.2*climb)*body+room*vec3(1.,.86,.66)*.34+vec3(1.,.82,.56)*(lamp*.3+bright*.7);
                shine=mix(shine,warm*(1.-max(max(frame,kick),handle)),fine);
                inside=mix(inside,view,fine);
              }
              // Every front stands back between piers: jambs, a dark head, a bright step
              // and the shade that the wall throws onto glass and shutters.
              float inset=shut>.5?.16:.34,gx=m+slip.x*inset,gy=y+slip.y*inset;
              float seen=facadeStrip(-reach,reach,gx,wx)*facadeStrip(.06,head,gy,wy);
              float sunny=facadeStrip(-reach,reach,gx+shade.x*inset,wx)*facadeStrip(-9.,head,gy+shade.y*inset,wy);
              float jamb=(1.-seen)*fine,dusk=1.-.38*(1.-sunny)*fine;
              vec3 cheek=plain*(gy<.06?.95:gy>head?.35:.55);
              inside=mix(inside*dusk,cheek,jamb);
              shutter=mix(shutter*dusk,cheek,jamb);
              shine*=1.-jamb;
              // The arris of each pier catches a thin line of light.
              plain=mix(plain,vec3(.82,.81,.77),facadeStrip(reach,reach+.07,abs(m),wx)*facadeStrip(0.,head,y,wy)*fine*.5);
              float trim=max(facadeStrip(h-1.,h-.94,y,wy),facadeStrip(h-.26,h-.2,y,wy));
              board=mix(board,metal,trim*fine*.75);
              board*=1.+.3*facadeStrip(h-.31,h-.26,y,wy)*fine;
            }
            // Cool shade under the fascia and beside the pier sets every front back.
            float cove=max(facadeStrip(h-1.8,head,y,bayWidth.y),facadeStrip(.06,.12,x,w)*clear);
            vec3 cover=mix(inside,shutter,shut)*mix(vec3(1.),vec3(.5,.56,.64),cove);
            vec3 face=mix(mix(plain*.92,cover,front*.94),board,band);
            float area=1.-smoothstep(-.5,.5,(bayMetres.y-street)/bayWidth.y);
            paint=mix(paint,face,area);
            vec3 glow=(shine*front+board*vec3(1.,.8,.55)*band*.4)*trading*darkness;
            windowLight=mix(windowLight,glow,area);
          }

          // The base: blocks of stone below a ledge, darker toward the soil.
          float under=(1.-smoothstep(-.5,.5,(bayMetres.y-rise)/bayWidth.y))*(1.-gate);
          if(under>0.){
            float y=bayMetres.y-rise,wx=bayWidth.x,wy=bayWidth.y;
            vec3 stone=home||core?facadeBase(floor(mod(style+.25,8.)))*.72
              :mix(diffuseColor.rgb*.5,vec3(.3,.295,.28),.6);
            float lay=fract(bayMetres.x/1.2+.5*step(.5,fract(y)))*1.2;
            float joint=max(facadeStrip(0.,.05,fract(y*2.)*.5,wy),facadeStrip(0.,.05,lay,wx));
            stone*=1.-.3*joint*(1.-smoothstep(.12,.35,max(wx,wy)));
            stone*=mix(.78,1.,smoothstep(-6.,0.,y))*(1.-.35*facadeStrip(-.6,-.24,y,wy));
            stone=mix(stone,mix(stone*1.5,vec3(.62,.6,.56),.4),facadeStrip(-.24,0.,y,wy));
            paint=mix(paint,stone,under);
          }
${hongKong ? nightFront : ""}
          diffuseColor.rgb=paint;
`;
/** Value of `facade` for awnings, which glow softly in their own colour at night. */
const AWNING = -4;
const STRIPED = 0.35; // share of the awnings with stripes
/** Stripes of an awning whose `vFacade.y` is 1, along `vFacade.x`. From far away they blend. */
export const awningShader = `
          if(vFacade.y>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.8,.7),mix(facadeStrip(0.,.32,mod(bayMetres.x,.64),bayWidth.x),.5,smoothstep(.2,.6,bayWidth.x)));`;

function within(p, x, z) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (
      p[i][1] > z !== p[j][1] > z &&
      x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]
    )
      inside = !inside;
  return inside;
}

/** Metres: a face of a house longer than this is no gable, though its walls may be shorter. */
const BROAD = 17,
  PIECE = 3, // walls of a face that are at least this long have windows
  JOG = 9.5; // the longest step between two walls of one face
/**
 * `ground(x, z)` in units, `unit` in metres, `vertical` in units per metre. `land` is the
 * grid of the terrain as in seatBuilding(). Without it only corners meet the ground.
 */
export function createFacades({ ground, unit, vertical, land }) {
  /** Outward walls of a footprint. Long walls facing south hold the balconies. */
  function sidesOf(p) {
    const pts = p.map(([x, z]) => new T.Vector2(x, z));
    if (T.ShapeUtils.area(pts) < 0) pts.reverse();
    const sides = [];
    let longest = 0;
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length],
        dx = b.x - a.x,
        dz = b.y - a.y,
        l = Math.hypot(dx, dz);
      if (!l) return;
      longest = Math.max(longest, l);
      sides.push({ a, b, l, ux: dx / l, uz: dz / l, nx: dz / l, nz: -dx / l });
    });
    sides.forEach((s, i) => {
      // The narrow end of an old European house is its front, but not that of a long block of flats.
      const narrow = !(european && longest * unit < 20) && s.l < longest * 0.55 && s.l * unit < 14 && !(sides.length > 5 && s.l * unit > PIECE && faceOf(sides, i) * unit > BROAD);
      s.role = narrow ? 2 : s.nz + s.nx * 0.35 >= 0 ? 0 : 1;
    });
    return { pts, sides };
  }
  /**
   * The length of all walls beside the one at `i` that face about the same way, with steps
   * between them. A bent or stepped house has long fronts, though every wall in them is short.
   */
  function faceOf(sides, i) {
    const own = sides[i],
      n = sides.length;
    let sum = own.l;
    // Both ways round. A small tower with steps on all sides may count twice, and has no gable.
    for (const step of [1, n - 1])
      for (let k = (i + step) % n; k !== i; k = (k + step) % n) {
        const { l, nx, nz } = sides[k];
        if (nx * own.nx + nz * own.nz > 0.8) sum += l * unit > PIECE ? l : 0;
        else if (l * unit > JOG) break;
      }
    return sum;
  }
  /**
   * How a building stands on its slope: `foot`, `top` and `crest` in units, `rise` in
   * metres from its foot to its lowest storey, and `bare(a, b)`, see bareBelow().
   */
  function seat({ p, h, shop = false }) {
    let low = Infinity,
      high = -Infinity;
    for (const [x, z] of p) {
      const y = ground(x, z);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
    const seated = land
        ? seatBuilding(p, low, high, h * vertical, land)
        : { foot: low - EMBED, top: high + h * vertical, crest: high },
      { foot } = seated,
      // On a terrace its lowest storey is as high as the yard.
      level = terraces?.of(p)?.level,
      [top, crest] = level === undefined ? [seated.top, seated.crest] : [level + h * vertical, level];
    return {
      foot,
      top,
      rise: (crest - foot) / vertical,
      // No storey and no doorstep fits below the crest on nearly level ground.
      bare: (a, b) => (crest - low < 0.25 * vertical ? 0 : bareBelow(a, b, crest, { ground, land, vertical, shop })),
    };
  }
  /** As seat(), but `rise` leads to the pavement before the shops of the wall `front`. */
  function shopSeat(building, front) {
    const { foot, top, rise, bare } = seat(building);
    return { foot, top, rise: rise - bare(front.a, front.b) };
  }

  let terraces = null; // see house-terraces.js
  /** Tells of the yards that were raised, before anything asks how a house stands. */
  const raise = (index) => (terraces = index);
  let paved = () => false, // see createRoadIndex()
    open = paved, // the streets and the quays, on both of which people come by
    blocked = () => false; // see createObstacleIndex()

  /**
   * Give every building its `style` and `shop`. Apartments in one residential
   * area share a style. Shops fill commercial land and some streets, no campus, and
   * never a building that stands away from every street.
   * The map is indexed for addRelief(), where shops and forecourts stay clear of it.
   */
  function classify({ areas, buildings, roads = [], streams = [], quays = [], bounds = null }) {
    const street = createRoadIndex(roads, unit);
    // The edge of the map blocks what stands before a wall, but nobody comes by there.
    paved = bounds ? createRoadIndex(roads, unit, bounds) : street;
    open = (x, z, u, v) => street(x, z, u, v) ||
      quays.some(({ apron, box: b }) => x > b[0] && x < b[1] && z > b[2] && z < b[3] && inside([apron], [x, z]));
    blocked = createObstacleIndex({ areas, buildings, roads, streams }, unit);
    const served = createStreetReach(roads, unit, SHOP_REACH);
    const alps = areas.filter(({ kind }) => alpine && kind === "grass"),
      onAlp = alps.length ? (x, z) => alps.some(({ rings, box: [x0, x1, z0, z1] }) => x > x0 && x < x1 && z > z0 && z < z1 && inside(rings, [x, z])) : null;
    const grounds = european ? areas.filter(({ kind }) => kind === "industrial") : [],
      onWorks = (x, z) => grounds.some(({ rings, box: [x0, x1, z0, z1] }) => x > x0 && x < x1 && z > z0 && z < z1 && inside(rings, [x, z]));
    const civic = new Set(["school", "hospital", "military", "cemetery", "industrial"]);
    const CELL = 4,
      cells = new Map();
    const cell = (x, z) => Math.floor(x / CELL) + ":" + Math.floor(z / CELL);
    for (const area of areas) {
      const { kind, box } = area;
      const estate = kind === "residential";
      if (!estate && kind !== "commercial" && !civic.has(kind)) continue;
      const size = Math.abs(
        T.ShapeUtils.area(area.rings[0].map(([x, y]) => ({ x, y }))),
      );
      if (estate && size > 9) continue; // a whole quarter, not one estate
      const zone = { kind, box, size, estate, ring: area.rings[0] };
      for (let x = Math.floor(box[0] / CELL); x * CELL <= box[1]; x++)
        for (let z = Math.floor(box[2] / CELL); z * CELL <= box[3]; z++) {
          const key = x + ":" + z;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(zone);
        }
    }
    for (const b of buildings) {
      const x = (b.box[0] + b.box[1]) / 2,
        z = (b.box[2] + b.box[3]) / 2;
      let estate = null,
        trade = false,
        campus = false;
      for (const zone of cells.get(cell(x, z)) ?? []) {
        const { box } = zone;
        if (x < box[0] || x > box[1] || z < box[2] || z > box[3]) continue;
        if (!within(zone.ring, x, z)) continue;
        if (zone.estate) {
          if (!estate || zone.size < estate.size) estate = zone;
        } else if (zone.kind === "commercial") trade = true;
        else campus = true;
      }
      const n =
        b.type !== HOME
          ? noise(x, z)
          : estate
            ? noise(estate.box[0], estate.box[2])
            : noise(Math.floor(x / 1.6), Math.floor(z / 1.6));
      b.shop =
        (b.type === 0 || b.type === 2) &&
        b.h >= 7 &&
        !campus &&
        !b.stilts &&
        (european ? b.type === 2 : trade || b.type === 2 || (b.h >= 9 && noise(z, x) < 0.35)) &&
        served(b.p);
      // Without a wall at a street it would have neither a front nor a door.
      if (european && b.shop) b.shop = sidesOf(b.p).sides.some((side) => side.l * unit >= 4 && side.role < 2 && shopWall(b, side));
      const family = familyFor({
        type: b.type, h: b.h, area: footprint(b.p, unit), shop: b.shop, campus,
        chalet: onAlp && b.type === 0 && onAlp(x, z),
        works: b.type === 3 && onWorks(x, z), brick: b.brick,
        n: noise(x + 3.7, z - 1.9),
      });
      // Their lowest storey is no longer the one of granite.
      b.style = withFamily(Math.floor(n * 1024), b.stilts ? (noise(z + 5.1, x) < 0.5 ? FAMILY.brick : FAMILY.picture) : family);
    }
  }

  const fronts = new WeakMap();
  /** Whether a wall of a shop looks at a street. In a European town the others are those of a home, with windows down to the ground. */
  function shopWall(b, { a, l, ux, uz, nx, nz }) {
    if (!fronts.has(b)) fronts.set(b, new Map());
    const known = fronts.get(b),
      key = `${a.x} ${a.y}`;
    if (!known.has(key)) known.set(key, facesStreet({ a: [a.x, a.y], ux, uz, nx, nz, length: l * unit }, { unit, paved: open, blocked }));
    return known.get(key);
  }

  /**
   * Close-up relief: balcony stacks and stair shafts on apartments; awnings,
   * parapets and roof furniture on shops; details for the other flat roofs, see
   * roof-detail.js. It joins the chunk's own mesh, so it costs no draw call, and
   * `compact` devices get a smaller share. `taken(x, z, metres)` tells about stops,
   * plots and models near a point. The shrubs of roof gardens join `shrubs`. Returns the forecourts, see addShopPavement().
   */
  function addRelief(batch, buildings, compact, taken, shrubs = [], hang = () => {}) {
    // Specialty shops come first and have a cap of their own. Phones take it out
    // of the common budget, so their chunks do not grow.
    const before = batch.position.length / 3;
    const shops = addSpecialtyShops(
      batch,
      planSpecialtyShops(european ? [] : buildings, { compact, unit, paved }),
      shopSeat,
      { unit, vertical, compact, paved },
    );
    const special = new Map(shops.map((site) => [site.building, site]));
    hang(shops);
    // Awnings left out for a road still count, so other buildings keep their relief.
    let spared = 0;
    const start = batch.position.length / 3,
      cap = compact ? 9000 - (start - before) : 36000;
    const full = (share) => batch.position.length / 3 - start + spared > cap * share;
    /** Map position of a point s metres along a wall and `out` metres before it. */
    const beside = ({ a, ux, uz, nx, nz }, s, out) => [
      a.x + (s * ux + out * nx) / unit,
      a.y + (s * uz + out * nz) / unit,
    ];
    // A box beside a wall, `half` metres to both sides of s.
    function block(side, s, half, inner, outer, y0, y1, wall, roof, look = {}) {
      const { kind = -1, style = 0, rise = 0, bare = 0, front = 0, gridHeight } = look;
      batch.add(
        [
          beside(side, s - half, inner),
          beside(side, s + half, inner),
          beside(side, s + half, outer),
          beside(side, s - half, outer),
        ],
        y0,
        y1,
        (y1 - y0) / vertical,
        wall,
        roof,
        kind,
        { style, rise, bare: () => bare, front, gridHeight },
      );
    }
    // A sloping canopy with a valance, striped or plain. The underside is there for its shadow.
    function awning(side, s, half, y, color, striped) {
      const REACH = AWNING_REACH,
        high = y + 0.75 * vertical,
        drop = y - 0.3 * vertical;
      const [ax, az] = beside(side, s - half, 0.02),
        [bx, bz] = beside(side, s + half, 0.02),
        [cx, cz] = beside(side, s - half, REACH),
        [dx, dz] = beside(side, s + half, REACH);
      const { nx, nz } = side;
      const run = REACH / unit,
        climb = high - y,
        l = Math.hypot(run, climb);
      const up = [(nx * climb) / l, run / l, (nz * climb) / l];
      const quad = (n, corners, along = [0, 0, 1, 1]) => {
        const [first] = corners.map((p, i) => batch.push(...p, ...n, color, along[i] * 2 * half, striped ? 1 : 0, AWNING));
        batch.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      };
      quad(up, [[cx, y, cz], [ax, high, az], [bx, high, bz], [dx, y, dz]]);
      quad([nx, 0, nz], [[cx, drop, cz], [cx, y, cz], [dx, y, dz], [dx, drop, dz]]);
      quad(up.map((v) => -v), [[dx, y, dz], [bx, high, bz], [ax, high, az], [cx, y, cz]], [1, 1, 0, 0]);
    }
    function survey(b) {
      const { p } = b;
      let cx = 0,
        cz = 0,
        area = 0,
        around = 0;
      p.forEach(([x, z], i) => {
        const [u, v] = p[(i + 1) % p.length];
        cx += x / p.length;
        cz += z / p.length;
        area += (x * v - u * z) / 2;
        around += Math.hypot(u - x, v - z);
      });
      const { foot, top, rise, bare } = seat(b);
      return {
        cx,
        cz,
        foot,
        top,
        rise,
        bare: ({ a, b: end }) => bare([a.x, a.y], [end.x, end.y]),
        metres: (top - foot) / vertical,
        depth: ((2 * Math.abs(area)) / around) * unit,
        sides: sidesOf(p).sides,
      };
    }

    function dressHome(b) {
      const { cx, cz, foot, top, rise, bare, metres, depth, sides } = survey(b);
      const { style } = b,
        accent = accents[style & 7],
        base = bases[style & 7],
        { wall } = paletteOf(HOME, style, cx, cz);
      // The same storeys, homes and shafts as in the shader.
      const floors = plausibleFloors(b),
        storeys = Math.max(1, Math.floor((metres - rise) / 2.95 + 0.5)),
        storey = ((metres - rise) * vertical) / (floors || storeys),
        bays = baysOf(style);
      for (const side of sides) {
        const length = side.l * unit,
          slope = { rise, bare: bare(side), gridHeight: metres };
        if (hongKong && side.role === 0 && length > 7) {
          tenement(side, length, foot + rise * vertical + storey, top, (floors || storeys) - 1, wall, style, false, metres > hk.towerHeight);
        } else if (side.role === 1 && length > 10) {
          const count = Math.max(1, Math.floor(length / 24 + 0.5));
          for (let i = 0; i < count; i++) {
            const s = ((i + 0.5) / count) * length;
            const kind = withFloors(4.05 + 0.9 * noise(cz + i, cx), floors);
            block(side, s, 1.7, -Math.min(3.2, depth * 0.5), 1.1, foot, top + 4.2 * vertical,
              accent, metal, { kind, style, ...slope });
            if (compact) continue;
            // A canopy over the entrance, which lies on the ground before the shaft.
            const y = ground(...beside(side, s, 2)) + 3 * vertical;
            block(side, s, 2.3, 1, 3, y, y + 0.4 * vertical, base, coping);
          }
        } else if (side.role === 0 && length > 7 && storeys > 4 && !compact) {
          // Living rooms and their balconies stand proud, one storey below the roof.
          const count = Math.max(1, Math.floor(length / (bays * 3.6) + 0.5));
          for (let i = 0; i < count; i++) {
            const kind = withFloors(1.05 + 0.9 * noise(cx + i, cz), floors);
            block(side, ((i + 0.5) / count) * length, (length / count / bays) * (bays / 2 - 1) - 0.12,
              -0.2, 1.3, foot, top - storey, wall, coping,
              { kind, style, front: 3, ...slope });
          }
        }
        // Half of the estates finish their long walls with a painted parapet.
        if (!compact && side.role < 2 && length > 7 && lookOf(style) & 1)
          block(side, length / 2, length / 2, -0.5, 0, top, top + 1.3 * vertical, accent, coping);
      }
    }

    // Slab balconies with painted parapets and a continuous shop canopy.
    function tenement(side, length, floor, top, count, wall, style, shop, tower) {
      hk.addFront({ block, full, compact, vertical, shopsAlong, coping, metal, trim: enamel[style & 3] },
        side, length, floor, top, count, wall, shop, tower);
    }

    function dressShop(b) {
      const { cx, cz, foot, top, rise, bare, metres, sides } = survey(b);
      const { style } = b,
        { wall } = paletteOf(b.type, style, cx, cz);
      const parapet = 0.8 + 0.7 * noise(cz + 4, cx); // neighbours end at different heights
      const head = foot + (rise + Math.min(4.2, (metres - rise) * 0.6) - 1.5) * vertical;
      const site = special.get(b),
        fabric = site && fabricOf(site);
      // The wall that already has the front of a specialty shop.
      const fronted = ({ a, b: end }) =>
        site &&
        Math.hypot(
          a.x + end.x - site.front.a[0] - site.front.b[0],
          a.y + end.y - site.front.a[1] - site.front.b[1],
        ) < 1e-6;
      let main = sides[0];
      for (const side of sides) {
        const length = side.l * unit;
        if (side.l > main.l) main = side;
        if (length < (european ? 4 : 5) || (european && !shopWall(b, side))) continue;
        if (side.role < 2 && !fronted(side)) {
          if (hongKong) {
            const floor = head + (1.5 - bare(side)) * vertical;
            const count = Math.max(0, (plausibleFloors(b) || Math.round((top - floor) / vertical / storeyOf(b)) + 1) - 1);
            tenement(side, length, floor, top, count, wall, style, true, metres > hk.towerHeight);
            continue;
          }
          // As many shops as the shader paints. Phones get one awning per wall.
          const units = compact ? 1 : shopsAlong(length),
            half = length / units / 2,
            y = head - bare(side) * vertical;
          for (let i = 0; i < units; i++) {
            if (units > 2 && noise(cx + i, cz) < 0.22) continue;
            const s = (2 * i + 1) * half,
              ends = [s - half + 0.25, s + half - 0.25];
            if (site && paved(...ends.flatMap((u) => beside(side, u, AWNING_REACH / 2)))) {
              spared += 12; // the vertices of one awning
              continue;
            }
            awning(side, s, half - 0.25, y,
              fabric ?? awnings[(style + 2 * (i % 2)) % 6], !fabric && noise(cz + i, cx) < STRIPED);
          }
        }
        if (!compact && !european)
          block(side, length / 2, length / 2, -0.5, 0, top, top + parapet * vertical, wall, coping);
      }
    }

    // The tallest first, so that a full budget only leaves low buildings plain.
    const list = [...buildings].sort((a, b) => b.h - a.h);
    const dressed = new Set();
    for (const b of list) {
      if (full(0.65)) break;
      if (b.type !== HOME) continue;
      dressHome(b);
      dressed.add(b);
    }
    for (const b of list) {
      if (full(1)) break;
      if (!b.shop) continue;
      dressShop(b);
      dressed.add(b);
    }
    // Last and with a cap of their own, so the relief above stays as it is. Roofs that
    // have a parapet by now keep it and only get the machines.
    function describe(b) {
      const home = b.type === HOME,
        done = dressed.has(b),
        rim = !done || compact || (home && !(lookOf(b.style) & 1));
      const { cx, cz, top, sides } = survey(b),
        { wall, roof, plant } = b.tones ?? paletteOf(b.type, b.style, cx, cz),
        family = familyOf(b.style),
        cap = family === FAMILY.glazed || family === FAMILY.panel ? metal : coping,
        pitched = (european ? !b.known : !done) && mayPitch(b, cx, cz);
      return {
        top, wall, plant, cap, shape: plantShape(b.type, b.style), rim: rim && !european, gear: !european && !b.farm, pitched, farm: b.farm, brick: b.brick, shafts: done && home,
        timber: european && family === FAMILY.brick, chalet: alpine && family === FAMILY.villa, works: european && b.type === 3 && !b.known && family === FAMILY.glazed,
        // The parapets of dressHome() and dressShop() reach half a metre in.
        roof, edge: 0.5, grid: b.clad === undefined ? roofGrid(sides, b.type, unit, b.h) : null,
      };
    }
    addRoofDetails(batch, buildings, describe, { unit, vertical, compact, shrubs });
    return addShopPavement(batch, shops, shopSeat, {
      ground, unit, vertical, compact, paved, blocked, taken,
    });
  }
  /**
   * The signs of the shops of a chunk, see signsMesh(). `shops` are the sites that addSpecialtyShops()
   * returned, and `tradeAt(x, z)` is that of createTrades(). They have the shop fronts and storeys of facadeShader.
   */
  function signsOf(buildings, shops, tradeAt, compact) {
    const special = new Map(shops.map((site) => [site.building, site])),
      used = new Map(),
      signs = [];
    for (const b of buildings) {
      if (!b.shop) continue;
      const { foot, top, rise, bare } = seat(b),
        [x, z] = [(b.box[0] + b.box[1]) / 2, (b.box[2] + b.box[3]) / 2],
        metres = (top - foot) / vertical - rise,
        ground = Math.min(4.2, metres * 0.6),
        site = special.get(b),
        planned = plausibleFloors(b),
        floors = planned ? planned - 1 : Math.max(1, Math.floor((metres - ground) / storeyOf(b) + 0.5));
      if (ground < 3) continue; // no room above the door
      const sides = sidesOf(b.p).sides.map((side) => {
        const length = side.l * unit,
          front = { a: [side.a.x, side.a.y], ux: side.ux, uz: side.uz, nx: side.nx, nz: side.nz, length },
          slots = site?.open && Math.hypot(front.a[0] - site.front.a[0], front.a[1] - site.front.a[1]) < 1e-6
            ? [{ type: site.type, mid: site.front.mid, half: site.front.half }, ...site.more] : [];
        return {
          ...front, slots,
          units: shopsAlong(length),
          faces: length >= (european ? 4 : 5) && side.role < 2 && (slots.length ? !blocked(front, 0.5, length - 0.5, 4) : facesStreet(front, { unit, paved: open, blocked })),
          foot: foot + (rise - bare([side.a.x, side.a.y], [side.b.x, side.b.y])) * vertical,
        };
      });
      const seed = seedOf(b.p),
        house = { x, z, metres, ground, floors, storey: (metres - ground) / Math.max(1, floors), sides, front: (unit) => frontOf(unit, seed) };
      const own = planSigns(house, tradeAt(x, z), used, compact),
        // On a slope the pavement before one wall lies higher. A band around the corner goes by that.
        level = Math.max(...own.filter(({ band }) => band).map(({ side }) => sides[side].foot));
      for (const { side, ...sign } of own) {
        if (sign.band) sign.y += (level - sides[side].foot) / vertical;
        signs.push({ ...sides[side], ...sign });
      }
    }
    return signs;
  }
  /**
   * The doors of all buildings that have no other way in, see wall-doors.js, as a Map from the building
   * to { kind, wall, s }. `roads` are those of the map, and `taken(x, z, metres)` tells where nobody can stand.
   */
  function doorsOf(buildings, roads, taken = () => false) {
    const pieces = indexBoxes(roads.filter(({ kind, bridge }) => kind !== "rail" && !bridge).flatMap(({ p, w }) => p.slice(1).map(([bx, bz], i) => {
        const [ax, az] = p[i],
          r = w / 2 / unit;
        return { ax, az, bx, bz, w, box: [Math.min(ax, bx) - r, Math.max(ax, bx) + r, Math.min(az, bz) - r, Math.max(az, bz) + r] };
      }))),
      doors = new Map(),
      far = 60 / unit;
    const street = ([x, z]) => {
      let best = null;
      for (const { ax, az, bx, bz, w } of pieces([x - far, x + far, z - far, z + far])) {
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1))),
            q = { x: ax + (bx - ax) * t, z: az + (bz - az) * t },
            metres = Math.hypot(q.x - x, q.z - z) * unit - w / 2;
          if (!best || metres < best.metres) best = { ...q, metres };
      }
      return best;
    };
    for (const b of buildings) {
      const { sides } = sidesOf(b.p),
        kind = doorKind(b, sides, unit);
      if (!kind) continue;
      const { top } = seat(b),
        walls = sides.map(({ a, l, ux, uz, nx, nz }) => ({
          a: [a.x, a.y], ux, uz, nx, nz, length: l * unit,
          at: (s, out) => [a.x + (s * ux + out * nx) / unit, a.y + (s * uz + out * nz) / unit],
        })),
        raised = terraces?.of(b.p),
        yard = raised?.way ? raised : null, // else the door opens to the lane
        ahead = yard && yard.edges[yard.way.edge].at(yard.way.s, 0),
        levelAt = (wall, s) => Math.max(raised && terraces.at(...wall.at(s, 1)) === raised ? raised.level : -Infinity, ...[-1, 0, 1].flatMap((k) => [0.2, 1].map((o) => ground(...wall.at(s + k * DOORS[kind].half, o)))));
      const found = planDoor({ x: (b.box[0] + b.box[1]) / 2, z: (b.box[2] + b.box[3]) / 2, sides: walls }, kind, {
        // From a raised yard one leaves by its gate.
        street: yard ? (q) => ({ x: ahead[0], z: ahead[1], metres: Math.hypot(ahead[0] - q[0], ahead[1] - q[1]) * unit }) : street,
        blocked: (wall, s0, s1, out) => (raised && (terraces.at(...wall.at(s0, 1.1)) === raised) !== (terraces.at(...wall.at(s1, 1.1)) === raised)) || (yard && [s0, s1].some((s) => terraces.at(...wall.at(s, 1.1)) !== yard || onSteps(yard, ...wall.at(s, 0.6), unit, 0.1))) || blocked(wall, s0, s1, out) || paved(...wall.at(s0, 0.4), ...wall.at(s1, 0.4)) || taken(...wall.at((s0 + s1) / 2, 0.8), 0.6) ||
          (top - levelAt(wall, (s0 + s1) / 2)) / vertical < DOORS[kind].high + 0.9,
      });
      if (!found) continue;
      const wall = walls[found.side];
      doors.set(b, { kind, s: found.s, wall: { ...wall, foot: levelAt(wall, found.s) } });
    }
    /** Whether a point within `metres` is on the step before a door, or right before that. */
    const cells = new Map(),
      size = 10 / unit,
      cell = (x, z) => `${Math.floor(x / size)} ${Math.floor(z / size)}`;
    for (const o of doors.values()) {
      const [x, z] = o.wall.at(o.s, 1.4);
      for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
        const key = cell(x + i * size, z + j * size);
        cells.set(key, [...(cells.get(key) ?? []), o]);
      }
    }
    const covers = (x, z, metres = 0) => (cells.get(cell(x, z)) ?? []).some(({ kind, s, wall }) => {
      const [dx, dz] = [(x - wall.a[0]) * unit, (z - wall.a[1]) * unit],
        out = dx * wall.nx + dz * wall.nz;
      return Math.abs(dx * wall.ux + dz * wall.uz - s) < DOORS[kind].half + 0.3 + metres && out > -metres && out < DOORS[kind].step + 1.2 + metres;
    });
    return { doors, covers };
  }
  /** Draws those of the `buildings` of a chunk. Returns what they take up of the walls, as the `signs` of addWallGear(). */
  function addDoors(batch, buildings, { doors }, compact) {
    return buildings.filter((b) => doors.has(b)).map((b) => {
      const { kind, s, wall } = doors.get(b);
      addDoor(batch, wall, s, kind, b.p[0][0] + b.p[0][1], { unit, vertical, compact });
      return { ...wall, s, y: 1.7, wide: 2 * DOORS[kind].half + 1.4, tall: 3.8 };
    });
  }
  /** Outdoor units and pipes on the walls of a chunk, clear of its `signs`, see wall-gear.js. Returns how many. Homes on columns have them from the ceiling of their cars on. */
  function addWallGear(batch, buildings, signs = []) {
    let left = hongKong ? WALL_CAP : GEAR_CAP,
      count = 0;
    // The lowest first, as they are seen from closest by and a tower takes the most.
    for (const b of hongKong ? [...buildings].sort((a, b) => a.h - b.h) : buildings) {
      if (b.known || b.type === HOME || b.type === 3) continue;
      const { foot, top, rise, bare } = seat(b),
        base = b.stilts ? b.stilts.under : foot + rise * vertical,
        metres = (top - base) / vertical,
        front = b.shop ? Math.min(4.2, metres * 0.6) : 0,
        planned = b.stilts ? 0 : plausibleFloors(b),
        floors = Math.max(1, planned ? planned - (b.shop ? 1 : 0) : Math.floor((metres - front) / storeyOf(b) + 0.5));
      if (planned === 1 && b.shop) continue;
      const sides = sidesOf(b.p).sides.map(({ a, b: end, l, ux, uz, nx, nz, role }) => {
        const wall = { a: [a.x, a.y], ux, uz, nx, nz, length: l * unit },
          own = signs.filter((o) => o.a[0] === a.x && o.a[1] === a.y && o.ux === ux && o.uz === uz);
        return {
          ...wall,
          street: facesStreet(wall, { unit, paved: open, blocked }),
          free: (s, half, out, y0, y1) => (hongKong || bare([a.x, a.y], [end.x, end.y]) < 0.5) && !blocked(wall, s - half, s + half, out) &&
            (!own.length || clearOfSigns(own, s, half, y0, y1, (base - own[0].foot) / vertical)),
          foot: base,
          shops: b.shop && role < 2, // as in facadeShader
          low: bare([a.x, a.y], [end.x, end.y]),
        };
      });
      const house = { x: (b.box[0] + b.box[1]) / 2, z: (b.box[2] + b.box[3]) / 2, style: b.style, metres, front, floors, sides };
      if (hongKong) {
        const things = planWalls({ ...house, glass: metres > hk.towerHeight && seedOf(b.p) > hk.glassSeed });
        left -= addWalls(batch, sides, things, { unit, vertical, most: left });
        count += things.length;
        continue;
      }
      const gear = planGear(house);
      if (gear.length * 72 > left) continue;
      left -= addGear(batch, house, gear, { unit, vertical });
      count += gear.length;
    }
    return count;
  }
  /** The walls of the `buildings` that face no street, or all of them, for shop-backs.js and wall-borders.js. `signs` are what the doors and boards take up. */
  function backsOf(buildings, signs, wanted = () => true, all = false) {
    const key = (x, z, ux, uz) => [x, z, ux, uz].map((n) => Math.round(n * 1e4)).join(),
      held = new Map();
    for (const o of signs) {
      const k = key(...o.a, o.ux, o.uz);
      if (!held.has(k)) held.set(k, []);
      held.get(k).push(o);
    }
    return buildings.filter((b) => !b.known && !b.stilts && b.type !== HOME && b.type !== 3).flatMap((b) => {
      const { foot, bare } = seat(b);
      return sidesOf(b.p).sides.flatMap(({ a, b: end, l, ux, uz, nx, nz, role }) => {
        const wall = { a: [a.x, a.y], ux, uz, nx, nz, length: l * unit, use: !b.shop ? "house" : role < 2 ? "window" : "shop" };
        if (wall.length < 4 || !wanted(wall)) return [];
        const own = held.get(key(a.x, a.y, ux, uz)) ?? [];
        if (bare([a.x, a.y], [end.x, end.y]) >= 0.5 || (!all && own.some(({ upright, tall }) => !upright && !tall)) || (!all && facesStreet(wall, { unit, paved: open, blocked }))) return [];
        return [{ ...wall, foot, clear: (s, half, out) => !blocked(wall, s - half, s + half, out) && own.every((o) => Math.abs(o.s - s) > half + o.wide / 2) }];
      });
    });
  }
  return { raise, shopWall, sidesOf, backsOf, seat, shopSeat, classify, addRelief, signsOf, addWallGear, doorsOf, addDoors };
}
