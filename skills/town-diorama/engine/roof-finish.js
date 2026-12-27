// What lies on flat roofs, drawn by the shader of the buildings: the fan of an air
// conditioner, the cells of a solar panel and the grain of the roof itself. A fan or a row
// of panels is one plain rectangle, so the detail costs no vertex, texture or draw call.

/** `span.w` of a face with kind -1. 0 is any other surface. */
export const FINISH = { plain: 0, fan: 1, solar: 2, hall: 3, deck: 4, tiles: 5, sheet: 6, giwa: 7, straw: 8, clad: 9 };
/** Metres from one gutter of a hall to the next. Its ridges lie halfway, see roof-detail.js. */
export const HALL_SPAN = 24;
const SHED = 3; // building type
/** Shorter roofs, in metres along the longest wall, have no finish of their own. */
const LEAST = 14;
/** Metres up to which a building with the use of a hall has the roof of one. */
const HALL = 60;

/**
 * The finish of a flat roof `height` metres up, over the `sides` of facades.sidesOf(): its
 * mark for a building `type` and the u and v of a point, in metres along the longest wall and
 * away from it. Null for a small roof.
 */
export function roofGrid(sides, type, unit, height = 0) {
  let side = sides[0];
  for (const o of sides) if (o.l > side.l) side = o;
  if (!side || side.l * unit < LEAST) return null;
  const { a, nx, nz } = side;
  return {
    span: [0, 0, 0, type === SHED && height < HALL ? FINISH.hall : FINISH.deck],
    at: ({ x, y }) => [
      ((x - a.x) * -nz + (y - a.y) * nx) * unit,
      -((x - a.x) * nx + (y - a.y) * nz) * unit,
    ],
  };
}

/**
 * Runs for kind -1. `bayMetres` holds the u and v of roof-detail.js: from the middle of a
 * fan in its radii, or in panels along and up a row. A flat roof has those of roofGrid(), a
 * pitched one runs in metres along its eaves and down from its ridge (or up from its eaves, for `giwa` and `straw`).
 * `bayWidth` is their change per pixel and `grain` the metres per pixel. Every line covers its
 * share of a pixel, so all of it fades to an even tone from afar.
 */
export const roofShader = `
if(vSpan.w>8.5){
  // A wall without windows, clad in sheets of one size that fit it, see CLAD in known-places.js.
  vec2 at=bayMetres,w=bayWidth,whole=max(vSpan.xy*.1,vec2(1.));
  float lie=mod(vSpan.z+.25,6.);
  vec2 sheet=lie<1.?vec2(2.4,1.2):lie<2.?vec2(7.2,1.):lie<3.?vec2(1.2,7.):lie<4.?vec2(3.,3.6):lie<5.?vec2(.45,.27):vec2(.42,.15);
  sheet=whole/max(vec2(1.),floor(whole/sheet+.5));
  // Tiles and bricks have finer joints, and those of bricks are staggered.
  float seam=lie>4.?.025:.07,own=lie>4.?.2:.1;
  if(lie>5.)at.x+=.5*sheet.x*step(.5,fract(floor(at.y/sheet.y)*.5));
  vec2 id=floor(at/sheet),part=at-id*sheet;
  float roll=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
  diffuseColor.rgb*=mix(.84,1.04,smoothstep(0.,16.,at.y));
  diffuseColor.rgb*=1.+own*(roll-.5)*(1.-smoothstep(.3,.9,max(w.x/sheet.x,w.y/sheet.y)));
  diffuseColor.rgb*=1.-.3*max(facadeStrip(0.,seam,part.x,w.x),facadeStrip(0.,seam,part.y,w.y));
  if(lie>=3.&&lie<4.){
    // Slits of glass from floor to floor, in every third sheet above the shop windows.
    float slit=facadeStrip(sheet.x*.5-.32,sheet.x*.5+.32,part.x,w.x)*step(mod(id.x+.25,3.),1.);
    slit=mix(slit,.071,smoothstep(1.5,4.,w.x))*facadeStrip(8.4,whole.y-3.2,at.y,w.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.095,.12),slit*.92);
    windowLight=vec3(1.,.78,.5)*slit*.75*darkness;
  }
  diffuseColor.rgb*=1.-.3*facadeStrip(-9.,.9,at.y,w.y);
  diffuseColor.rgb*=1.-.28*facadeStrip(whole.y-1.1,whole.y-.7,at.y,w.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.16+.03,facadeStrip(whole.y-.7,whole.y+9.,at.y,w.y));
}else if(vSpan.w>7.5){
  // Thatch: layers of straw that run down the slope, held by a net of ropes.
  vec2 at=bayMetres,w=bayWidth;
  float stalk=fract(sin(dot(floor(at/vec2(.09,.7)),vec2(12.9898,78.233)))*43758.5453);
  float tuft=fract(sin(dot(floor(at/vec2(.45,.7)),vec2(39.3468,11.135)))*24634.63);
  diffuseColor.rgb*=1.+.3*(stalk-.5)*(1.-smoothstep(.03,.08,w.x))+.13*(tuft-.5)*(1.-smoothstep(.15,.35,w.x));
  diffuseColor.rgb*=1.-.16*facadeStrip(0.,.1,fract(at.y/.7)*.7,w.y)*(1.-smoothstep(.15,.35,w.y));
  vec2 net=fract(at/vec2(1.3,1.1))*vec2(1.3,1.1);
  float rope=max(facadeStrip(0.,.09,net.x,w.x)*(1.-smoothstep(.2,.5,w.x)),facadeStrip(0.,.09,net.y,w.y)*(1.-smoothstep(.2,.5,w.y)));
  diffuseColor.rgb*=1.-.34*rope;
}else if(vSpan.w>6.5){
  // The dark tiles of old houses: round rolls down the slope with gutters between them. They are wider
  // than real ones, to show from as far as the streets do, and fade to their even tone beyond.
  vec2 at=bayMetres,w=bayWidth;
  float roll=cos(at.x*13.09);
  diffuseColor.rgb*=1.+(.34*roll+.1*roll*roll-.05)*(1.-smoothstep(.13,.34,w.x));
  float old=fract(sin(dot(floor(at/vec2(.48,.5)),vec2(12.9898,78.233)))*43758.5453);
  diffuseColor.rgb*=1.+.14*(old-.5)*(1.-smoothstep(.14,.32,max(w.x,w.y)));
  diffuseColor.rgb*=1.-.2*facadeStrip(0.,.08,fract(at.y/.5)*.5,w.y)*(1.-smoothstep(.1,.25,w.y));
}else if(vSpan.w>4.5){
  vec2 at=bayMetres,w=bayWidth;
  if(vSpan.w<5.5){
    // Rows of tiles, whose rolls run down the slope. Some were replaced.
    float old=fract(sin(dot(floor(at/vec2(.6,.36)),vec2(12.9898,78.233)))*43758.5453);
    diffuseColor.rgb*=1.+.16*(old-.5)*(1.-smoothstep(.12,.3,max(w.x,w.y)));
    diffuseColor.rgb*=1.-.4*facadeStrip(0.,.1,fract(at.y/.36)*.36,w.y)*(1.-smoothstep(.15,.34,w.y));
    diffuseColor.rgb*=1.-.3*facadeStrip(0.,.1,fract(at.x/.3)*.3,w.x)*(1.-smoothstep(.12,.28,w.x));
  }else diffuseColor.rgb*=1.-.26*facadeStrip(0.,.09,fract(at.x/.55)*.55,w.x)*(1.-smoothstep(.2,.5,w.x));
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.3+.03,facadeStrip(-9.,.28,at.y,w.y));
}else if(vSpan.w>2.5){
  vec2 at=bayMetres,w=bayWidth;
  if(vSpan.w<3.5){
    // Sheets of steel fall from the ridges to the gutters, with strips of daylight in them.
    float across=fract(at.y/${HALL_SPAN}.)*${HALL_SPAN}.,run=fract(at.x/9.)*9.;
    float bay=fract(sin(dot(floor(at/vec2(9.,${HALL_SPAN / 2}.)),vec2(12.9898,78.233)))*43758.5453);
    diffuseColor.rgb*=mix(.9,1.06,facadeStrip(0.,${HALL_SPAN / 2}.,across,w.y));
    diffuseColor.rgb*=1.+.09*(bay-.5)*(1.-smoothstep(3.,8.,max(w.x,w.y)));
    diffuseColor.rgb*=1.-.2*facadeStrip(0.,.07,fract(at.x/.75)*.75,w.x)*(1.-smoothstep(.25,.6,w.x));
    float day=facadeStrip(.4,1.7,run,w.x)*(facadeStrip(2.5,9.5,across,w.y)+facadeStrip(14.5,21.5,across,w.y));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.72,.74),day*.62);
    diffuseColor.rgb*=1.-.42*facadeStrip(0.,1.,across,w.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.76,.74),facadeStrip(11.6,12.4,across,w.y)*.7);
  }else{
    // Fields of coating with a joint between them, some of them renewed.
    vec2 field=fract(at/6.)*6.;
    float worn=fract(sin(dot(floor(at/vec2(12.,6.)),vec2(39.3468,11.135)))*24634.63);
    diffuseColor.rgb*=1.+.1*(worn-.5)*(1.-smoothstep(1.5,4.,max(w.x,w.y)));
    diffuseColor.rgb*=1.-.16*max(facadeStrip(0.,.16,field.x,w.x),facadeStrip(0.,.16,field.y,w.y));
  }
}else if(vSpan.w>1.5){
  vec2 cell=fract(bayMetres),id=floor(bayMetres);
  float glint=fract(sin(dot(id,vec2(12.9898,78.233)))*43758.5453);
  float frame=max(facadeStrip(0.,.045,min(cell.x,1.-cell.x),bayWidth.x),
    facadeStrip(0.,.045,min(cell.y,1.-cell.y),bayWidth.y));
  diffuseColor.rgb*=mix(.86+.3*glint+.16*cell.y,1.09,smoothstep(.4,1.2,max(bayWidth.x,bayWidth.y)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.72,.75),frame*.9);
}else if(vSpan.w>.5){
  float far=length(bayMetres),soft=max(bayWidth.x,bayWidth.y);
  float inside=clamp((1.-far)/max(soft,.001)+.5,0.,1.)*min(1.,1./max(soft,.001));
  // Dark blades behind a guard of two bars and a ring, around a pale hub.
  float turn=atan(bayMetres.y,bayMetres.x);
  vec3 blades=vec3(.022,.034,.038)*(1.+1.6*smoothstep(.1,.7,sin(turn*5.+far*2.4)));
  float bars=max(facadeStrip(-.05,.05,bayMetres.x,bayWidth.x),facadeStrip(-.05,.05,bayMetres.y,bayWidth.y));
  bars=max(bars,facadeStrip(.52,.6,far,soft));
  bars=max(bars,facadeStrip(-1.,.17,far,soft));
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(blades,diffuseColor.rgb*.8,bars),inside);
}
if((vSpan.w<.5||(vSpan.w>2.5&&vSpan.w<4.5))&&grain<1.2){
  // Weathered sheets: broad stains, and grit close by.
  float level=dot(normalize(vNormal),normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));
  if(level>.9){
    vec2 at=vPlan*150.;
    float stain=sin(at.x*.13+2.1*sin(at.y*.11))*sin(at.y*.17+1.7*sin(at.x*.09));
    vec3 h=fract(floor(at*5.).xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);
    diffuseColor.rgb*=1.+(.03*stain+.09*(fract((h.x+h.y)*h.z)-.5)*(1.-smoothstep(.08,.25,grain)))
      *(1.-smoothstep(.5,1.2,grain));
  }
}`;
