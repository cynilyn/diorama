// Architectural families of the ordinary buildings of a town. A family follows from
// their size, their use and a stable seed, and travels in bits 10-12 of `style`,
// so it needs no attribute, geometry or draw call of its own. Family 0 is the plain
// look, which apartments, campuses and the regional models keep.
export const FAMILY = {
  plain: 0,
  stone: 1, // shops and large blocks with tall windows between stone piers
  brick: 2, // small shops with punched windows and pale lintels
  villa: 3, // low homes above a granite ground floor
  glazed: 4, // offices behind a curtain wall
  finned: 5, // offices with deep stone fins
  panel: 6, // sheds of ribbed metal
  picture: 7, // concrete frames with wide, dark-framed windows
};
const SHIFT = 10;
export const withFamily = (style, family) => (style & 1023) | (family << SHIFT);
export const familyOf = (style) => style >> SHIFT;

/** Wall colours by family. All muted: stone, brick, render and coated metal. */
export const familyWalls = [
  null,
  ["#e2dcd1", "#c3b7a5", "#8e8d8b", "#dcdad4", "#a89d90", "#66686c"],
  ["#96503e", "#b8713f", "#7d4438", "#c08a62"],
  ["#dccab0", "#e9e4d9", "#a4604a", "#b98560", "#c9c6be", "#8e5040"],
  ["#a3b5bc", "#6f8089", "#d2d8d8", "#7f949a"],
  ["#dcd5c8", "#bdbab4", "#a2988a", "#7c7f82"],
  ["#e2e5e1", "#a9bac1", "#c9cbc3", "#7f95a0", "#8fa08f"],
  ["#ebe9e4", "#6c6d6f", "#c9bfb0", "#a39b91", "#b3b4b4"],
];

/** Ground area in square metres of a ring in map units. */
export function footprint(p, unit) {
  let twice = 0;
  p.forEach(([x, z], i) => {
    const [u, v] = p[(i + 1) % p.length];
    twice += x * v - u * z;
  });
  return (Math.abs(twice) / 2) * unit * unit;
}

/** `type` as in the plan, height `h` in metres, `area` in m2 and `n` from 0 to 1. */
export function familyFor({ type, h, area, shop, campus, n }) {
  // A tower is no shed, whatever its type.
  const tower = type === 3 && h > 55;
  if (type === 3 && !tower) return FAMILY.panel;
  if (type === 1 || (campus && !tower)) return FAMILY.plain;
  if (type === 2 || tower) return n < (h >= 24 ? 0.6 : 0.4) ? FAMILY.glazed : FAMILY.finned;
  if (shop) {
    const small = area < 450 && h <= 18;
    if (n < (small ? 0.24 : 0.06)) return FAMILY.brick;
    return n < 0.68 ? FAMILY.stone : FAMILY.picture;
  }
  if (h <= 20 && area < 700) return FAMILY.villa;
  return n < 0.5 ? FAMILY.stone : FAMILY.picture;
}

/** Metres of a storey of a shop building, as in familyGrid and, for plain ones, in facadeShader. */
const storeys = { [FAMILY.stone]: 3.5, [FAMILY.brick]: 3.2, [FAMILY.villa]: 2.9, [FAMILY.glazed]: 3.7, [FAMILY.finned]: 3.8, [FAMILY.panel]: 7, [FAMILY.picture]: 3.4 };
export const storeyOf = ({ type, style }) => storeys[familyOf(style)] ?? (type === 2 ? 3.7 : 3.4);

/**
 * Bay size, opening and glass of a family. Goes before the grid is fitted to a wall.
 * `relief` holds the bays from pier to pier, half the width of a pier in metres and the
 * strength of the floor bands.
 */
export const familyGrid = `
          float form=floor(style/1024.+.0005);
          vec3 relief=vec3(1.,0.,0.);
          bool masonry=form>.5&&form<3.5||form>4.5&&form<5.5||form>6.5;
          if(form>6.5){
            size=vec2(look<1.5?5.2:3.9,3.4);low=vec2(.07,.2);high=vec2(.93,.86);
            glass=vec3(.05,.095,.12);relief=vec3(1.,.25,1.);
          }
          else if(form>5.5){
            size=vec2(look<1.5?9.:5.,7.);
            low=look<1.5?vec2(.05,.64):vec2(.2,.6);high=look<1.5?vec2(.95,.78):vec2(.8,.8);
          }else if(form>4.5){
            size=vec2(look<1.5?2.4:3.6,3.8);low=vec2(.2,.1);high=vec2(.8,.92);relief=vec3(1.,.3,0.);
          }else if(form>3.5){
            size=vec2(look<1.5?1.8:2.7,3.7);low=vec2(.03,.22);high=vec2(.97,.97);
            glass=look<1.5?vec3(.04,.12,.18):vec3(.05,.13,.15);relief=vec3(look<1.5?3.:2.,.12,.35);
          }else if(form>2.5){size=vec2(3.9,2.9);low=vec2(.14,.31);high=vec2(.86,.81);relief.z=.8;}
          else if(form>1.5){
            size=vec2(look<1.5?3.2:4.1,3.2);low=vec2(.18,.31);high=vec2(.82,.81);
            relief=vec3(look<1.5?3.:2.,.3,.55);
          }else if(form>.5){
            // Tall and narrow between close piers, or as wide as a room.
            if(look<.5){size=vec2(2.5,3.5);low=vec2(.18,.15);high=vec2(.82,.89);}
            else{size=vec2(look<1.5?3.6:4.4,3.5);low=vec2(.12,.28);high=vec2(.88,.84);}
            glass=vec3(.055,.09,.11);relief=vec3(look<.5?2.:1.,.26,.3);
          }
`;

/**
 * How the eye and the sun meet a wall. A plane `d` metres behind the wall appears
 * moved by `slip*d`, and what stands before it throws its shade by `shade*d`. Both
 * stay 0 without the lights and camera of a Lambert material, as in a flat preview.
 */
export const facadeView = `
          float closeup=1.-smoothstep(.14,.42,max(bayWidth.x,bayWidth.y)),solid=0.;
          vec2 slip=vec2(0.),shade=vec2(0.);
          vec3 eye=vec3(0.,0.,1.);
#ifdef LAMBERT
          if(closeup>0.){
            vec3 outward=normalize(vNormal),upward=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
            vec3 along=cross(outward,upward);
            vec3 ray=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
            eye=vec3(dot(ray,along),dot(ray,upward),max(dot(ray,outward),.05));
            // Heights on the map are drawn 1.65 times as large as lengths.
            slip=clamp(-eye.xy/eye.z*vec2(1.,.606),-2.5,2.5);
#if NUM_DIR_LIGHTS > 0
            vec3 beam=directionalLights[0].direction;
            float facing=dot(beam,outward);
            if(facing>.04)shade=clamp(vec2(dot(beam,along),dot(beam,upward)*.606)/facing,-2.5,2.5);
#endif
          }
#endif
`;

/** Panes set back into the wall: the eye sees jambs, head or sill, and shade on the glass. */
export const facadeRecess = `
          float sunk=0.;
          if(closeup>0.&&!core&&!gable&&!lone&&bayMetres.y>=lowest){
            float deep=form>4.5&&form<5.5?.48:form>3.5&&form<4.5?.1:form>5.5&&form<6.5?.16:living?.2:.3;
            vec2 m=f*cell,a=low*cell,b=high*cell,w=bayWidth,g=m+slip*deep,s=g+shade*deep;
            float hole=facadeStrip(a.x,b.x,m.x,w.x)*facadeStrip(a.y,b.y,m.y,w.y);
            float seen=facadeStrip(a.x,b.x,g.x,w.x)*facadeStrip(a.y,b.y,g.y,w.y);
            float sunny=facadeStrip(a.x,b.x,s.x,w.x)*facadeStrip(a.y,b.y,s.y,w.y);
            float open=closeup*(1.-solid)*min(pane*3.,1.);
            float side=max(hole-hole*seen,0.)*open;
            // Seen from above the sill is bright. Jambs are dim and the head is dark.
            float ledge=step(g.y,a.y),lintel=step(b.y,g.y);
            vec3 stone=diffuseColor.rgb*(ledge>.5?1.08:lintel>.5?.42:.62);
            paint=mix(paint,stone,side);
            pane*=1.-side;
            sunk=(1.-sunny)*open;
            // A thin lit edge under the opening and its shadow on the wall below.
            float across=facadeStrip(a.x-.08,b.x+.08,m.x,w.x)*closeup*(1.-solid);
            // Punched windows have a thick sill of pale stone and a dark frame round the glass.
            bool punched=!home&&(masonry||form<.5&&kind<.5);
            if(low.y>.02&&!living){
              float thick=punched?.22:.09;
              paint=mix(paint,punched?vec3(1.08,1.07,1.05):vec3(.86,.85,.81),facadeStrip(a.y-thick,a.y,m.y,w.y)*across*(punched?.8:.6));
              paint*=1.-(punched?.42:.3)*facadeStrip(a.y-2.*thick-.09,a.y-thick,m.y,w.y)*across;
            }
            if(punched){
              float rim=seen*open*(1.-side)-seen*open*facadeStrip(a.x+.12,b.x-.12,g.x,w.x)*facadeStrip(a.y+.1,b.y-.1,g.y,w.y);
              rim=max(rim,0.)*.85;
              paint=mix(paint,vec3(.055,.066,.078),rim);
              pane*=1.-rim;
              // Half of the buildings have a steel rail before their wide windows.
              if(mod(look+.25,2.)>=1.&&b.x-a.x>1.6){
                float rail=facadeStrip(a.y+.55,a.y+.64,m.y,w.y);
                rail=max(rail,facadeStrip(0.,.05,fract(m.x/.55)*.55,w.x)*facadeStrip(a.y,a.y+.6,m.y,w.y));
                rail*=across*.8;
                paint=mix(paint,vec3(.05,.066,.07),rail);
                pane*=1.-rail;
              }
            }
          }
`;

/** Joints, reveals and frames. Every line fades with the size of a pixel. */
export const familyDetail = `
          if(form>.5){
            vec2 m=f*cell,a=low*cell,b=high*cell,w=bayWidth;
            float above=step(lowest,bayMetres.y)*sharp,y=bayMetres.y-rise;
            // Red walls are laid in brick, whichever family they belong to.
            bool fired=form<3.5&&diffuseColor.b<diffuseColor.r*.42;
            vec3 trim=fired?vec3(.64,.58,.48):diffuseColor.rgb*1.14;
            float across=facadeStrip(a.x,b.x,m.x,w.x),up=facadeStrip(a.y,b.y,m.y,w.y);
            if(masonry){
              // Recessed spandrels join the windows of stone fronts into tall reveals.
              if(form<1.5||form>4.5&&form<5.5)
                paint*=1.-(form<1.5?.2:.3)*mix(opening.x,across,sharp);
              // The upper and one side reveal lie in shade, the sill catches light.
              float reveal=max(facadeStrip(a.x,a.x+.17,m.x,w.x)*up,facadeStrip(b.y-.2,b.y,m.y,w.y)*across)*above*(1.-.7*closeup);
              paint*=1.-.42*reveal;
              pane*=1.-.75*reveal;
              float ledge=facadeStrip(a.x-.14,b.x+.14,m.x,w.x)*above;
              // Sills face the sky, so they are brighter than any wall.
              paint=mix(paint,vec3(1.08,1.07,1.05),facadeStrip(a.y-.22,a.y,m.y,w.y)*ledge*.8);
              if(fired)
                paint=mix(paint,vec3(.7,.65,.57),facadeStrip(b.y,b.y+.24,m.y,w.y)*ledge*.7);
              // Sashes: a mullion, and a transom in the tall windows.
              float bars=facadeStrip(-.04,.04,m.x-mix(a.x,b.x,form>6.5?.32:.5),w.x)*up;
              if(form<1.5||form>4.5)bars=max(bars,facadeStrip(-.04,.04,m.y-mix(a.y,b.y,.74),w.y)*across);
              pane*=1.-.8*bars*above;
              paint=mix(paint,form>2.5&&form<3.5?vec3(.78,.77,.73):vec3(.1,.11,.11),bars*above*.8);
              if(form>6.5){
                // Four sashes in dark frames fill the wide openings.
                float sash=(b.x-a.x)*.25,bar=abs(fract((m.x-a.x)/sash+.5)-.5)*sash;
                float upright=facadeStrip(-.035,.035,bar,w.x)*up;
                pane*=1.-.8*upright*above;
                paint=mix(paint,vec3(.05,.06,.065),upright*above*.8);
              }
              // A pale casing sets every window off from its wall.
              float casing=facadeStrip(a.x-.16,b.x+.16,m.x,w.x)*facadeStrip(a.y-.1,b.y+.16,m.y,w.y);
              paint=mix(paint,min(trim*1.08+.05,vec3(.86)),max(casing-across*up,0.)*above*.7);
              // Courses of stone slabs or bricks.
              float course=fired?.16:.8,block=fired?.32:1.2;
              if(fired||form<2.5||form>4.5&&form<5.5){
                paint*=1.-.2*facadeStrip(0.,course*.14,fract(y/course)*course,w.y)*(1.-smoothstep(.25,.6,w.y/course));
                // Upright joints, staggered from course to course.
                float lay=fract(bayMetres.x/block+.5*step(.5,fract(y/course*.5)))*block;
                paint*=1.-.16*facadeStrip(0.,block*.06,lay,w.x)*(1.-smoothstep(.2,.5,max(w.x/block,w.y/course)));
              }
              // Cast panels never match quite.
              if(form>6.5)paint*=1.+(roll-.5)*.12*above;
              if(form>2.5&&form<3.5){
                float ground=1.-smoothstep(-.5,.5,(y-cell.y)/w.y);
                paint=mix(paint,vec3(.4,.38,.35),ground*.5);
              }
            }else if(form<4.5){
              // Curtain wall: tinted spandrels and slim, light mullions.
              float spandrel=mix(low.y,facadeStrip(0.,a.y,m.y,w.y),sharp);
              paint=mix(paint,glass*1.7,spandrel*.6);
              paint=mix(paint,diffuseColor.rgb,(1.-across)*above*.7);
            }else{
              // Ribbed sheets on a concrete plinth, with loading doors on the long walls.
              float ribs=1.-smoothstep(.2,.5,w.x/.6);
              paint*=1.-.17*facadeStrip(0.,.17,fract(bayMetres.x/.6)*.6,w.x)*ribs;
              paint*=1.-.18*facadeStrip(0.,.09,fract(y/3.5)*3.5,w.y)*sharp;
              // Half of the sheds are clad in two tones that meet at a pale flashing.
              if(look>1.5){
                float seam=crest+(tall-crest)*.45;
                paint*=mix(vec3(1.),vec3(.6,.66,.7),facadeStrip(-99.,seam,bayMetres.y,w.y));
                paint=mix(paint,vec3(.74,.75,.72),facadeStrip(seam,seam+.3,bayMetres.y,w.y)*.8);
              }
              if(role<1.5&&wide>14.&&tall-rise>6.){
                // They stand on the ground before their own wall.
                float bay=mod(id.x+.25,2.)<1.?1.:0.,mid=m.x-.5*cell.x;
                gate=facadeStrip(-1.8,1.8,mid,w.x)*facadeStrip(-1.,4.,bayMetres.y-crest+bare,w.y)*bay*sharp;
                float slat=facadeStrip(0.,.08,fract(y/.4)*.4,w.y)*(1.-smoothstep(.2,.5,w.y/.4));
                pane*=1.-gate;
                paint=mix(paint,vec3(.42,.47,.48)*(1.-.25*slat),gate*.85);
              }
              paint=mix(paint,vec3(.36,.36,.34),facadeStrip(-9.,.9,y,w.y)*(1.-gate)*.55);
            }
            // Piers and floor bands stand proud: the lit arris is warm, the shade beside
            // and below them is cool. Strips cover their share of a pixel, so the rhythm
            // still reads across a neighbourhood.
            if(relief.y+relief.z>0.){
              float x=(fract(at.x/relief.x+.5)-.5)*relief.x*cell.x,r=relief.y,upright=step(.01,r);
              float corner=facadeStrip(-9.,r+.05,min(bayMetres.x,wide-bayMetres.x),w.x);
              float pier=max(facadeStrip(-r,r,x,w.x),corner)*upright*above;
              float band=facadeStrip(0.,.34,m.y,w.y)*relief.z*above;
              float cool=facadeStrip(r,r+.36,x,w.x)*upright*(1.-corner)*above;
              cool=max(cool,facadeStrip(cell.y-.3,cell.y,m.y,w.y)*relief.z*above*(1.-pier));
              paint=mix(paint,trim,band*.8);
              paint=mix(paint,diffuseColor.rgb*1.1,pier*.8);
              paint*=mix(vec3(1.),vec3(.6,.66,.76),cool*.85);
              paint*=1.+vec3(.2,.14,.04)*facadeStrip(-r,.14-r,x,w.x)*upright*above;
              pane*=1.-pier;solid=max(solid,pier);
            }
            // A coping of the same trim, and cool contact shade where the wall meets the ground.
            float crown=facadeStrip(tall-.5,tall+9.,bayMetres.y,w.y)*step(5.,tall);
            paint=mix(paint,trim,crown*.8);pane*=1.-crown;
            paint*=mix(vec3(.74,.79,.87),vec3(1.),smoothstep(0.,1.8,y));
            // The shadow below the coping closes every front.
            paint*=1.-.25*facadeStrip(tall-.8,tall-.5,bayMetres.y,w.y);
          }
`;
