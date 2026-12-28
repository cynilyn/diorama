// The walls of an old European town, in place of those of building-types.js: plaster in warm tones, and
// frames of dark timber with plaster between them. Windows are tall and narrow, with a cross of white
// bars, a pale casing, and shutters or a box of flowers here and there. What is where was learnt from
// photographs in the public domain; no house is one of those.

import { southern } from "./theme.js";

/** The numbers are those of FAMILY in building-types.js, which the shader knows. */
const PLASTER = 1,
  TIMBER = 2,
  CHALET = 3,
  WORKS = 4,
  SOUTH = 5,
  BARN = 6,
  TERRACE = 7;

export const familyWalls = [
  null,
  ["#ecdcb8", "#e6c98f", "#dfae7c", "#efe6d2", "#d9b8a0", "#c9cfb4", "#e2c4b0", "#cfd3cf", "#d99b7a"],
  ["#efe8d8", "#f2ecdf", "#e9dcc0", "#ecd9ae", "#e4d8c8"],
  ["#8a5a38", "#744a2e", "#9a6a42", "#6a4630"], // the boards of chalets, whose ground floor is white
  ["#9a4f38", "#a65a40", "#8c4532", "#a8674a"], // the brick of works
  ["#e6b35c", "#de8f63", "#e3a597", "#eebf88", "#f0dfb6", "#eed07a", "#cf745a", "#ebc7b4", "#d9a066", "#f1e8d2", "#b9cbb9"], // plaster by a warm sea
  ["#8a6a4c", "#77604a", "#94785a"],
  ["#9c4f3a", "#a5573f", "#8f4634", "#a86046"], // the brick of workers' rows
];
export function familyFor({ type, n, chalet, works, brick }) {
  if (brick) return TERRACE;
  if (type === 1) return chalet ? CHALET : 0;
  if (type === 3 && !chalet) return works ? WORKS : BARN;
  if (southern && type !== 3) return SOUTH;
  if (chalet) return CHALET;
  return n < 0.46 ? TIMBER : PLASTER;
}

/**
 * As familyGrid of building-types.js. Walls are measured in steps of 10 cm, and the shader rounds their length by the
 * `size` of a bay. None of these may fit two and a half times or the like: a wall of 7 m with storeys of 2.8 m
 * would have two of them in one pixel and three in the next.
 */
export const familyGrid = `
          float form=floor(style/1024.+.0005);
          vec3 relief=vec3(1.,0.,0.);
          bool south=${southern}&&form>4.5&&form<5.5,masonry=form>.5&&form<2.5||south;
          if(form>6.5){size=vec2(2.803,2.903);low=vec2(.3,.3);high=vec2(.7,.8);glass=vec3(.05,.08,.1);if(wide>9.)size.x=wide/(2.*floor(wide/5.603+.5));}
          else if(form>5.5){size=vec2(5.003,7.003);low=vec2(.3,.6);high=vec2(.7,.78);}
          else if(south){size=vec2(2.403,3.103);low=vec2(.32,.27);high=vec2(.68,.8);glass=vec3(.05,.08,.1);}
          else if(form>3.5&&form<4.5){size=vec2(3.603,4.303);low=vec2(.24,.26);high=vec2(.76,.84);glass=vec3(.05,.08,.1);}
          else if(form>2.5){size=vec2(2.903,2.903);low=vec2(.31,.34);high=vec2(.69,.78);glass=vec3(.05,.08,.1);}
          else if(form>1.5){
            size=vec2(look<1.5?2.203:2.603,2.803);low=vec2(look<1.5?.27:.3,.34);high=vec2(look<1.5?.73:.7,.82);glass=vec3(.05,.08,.1);
          }else if(form>.5){
            size=vec2(look<1.5?2.603:3.103,3.003);low=vec2(look<1.5?.31:.34,.3);high=vec2(look<1.5?.69:.66,.8);glass=vec3(.05,.08,.1);
          }
`;

/** As familyDetail there. Every line covers its share of a pixel, so all of it fades to an even tone. */
export const familyDetail = `
          if(masonry){
            vec2 m=f*cell,a=low*cell,b=high*cell,w=bayWidth;
            float above=step(lowest,bayMetres.y)*sharp,y=bayMetres.y-rise;
            float across=facadeStrip(a.x,b.x,m.x,w.x),up=facadeStrip(a.y,b.y,m.y,w.y);
            float own=fract(seed*17.3),kindOf=fract(seed*41.7);
            // The frame of a timbered house begins above a ground floor of plaster, or right on its base.
            bool framed=form>1.5&&!south&&(shop>.5||id.y>.5||own>.6);
            if(framed){
              vec3 beam=own<.45?vec3(.045,.028,.02):own<.75?vec3(.12,.04,.028):vec3(.1,.062,.035);
              float t=.1,wood=0.;
              // Posts between the bays and beside the windows, sills below them, and a beam at every floor.
              wood=max(facadeStrip(0.,t,m.x,w.x),facadeStrip(cell.x-t,cell.x,m.x,w.x));
              wood=max(wood,max(facadeStrip(a.x-t*1.7,a.x,m.x,w.x),facadeStrip(b.x,b.x+t*1.7,m.x,w.x)));
              wood=max(wood,max(facadeStrip(0.,t*2.,m.y,w.y),facadeStrip(cell.y-t,cell.y,m.y,w.y)));
              wood=max(wood,facadeStrip(a.y-t*1.7,a.y,m.y,w.y));
              // Braces: a slanting post in the bays at both ends, and crosses below some windows.
              float lean=cell.x,foot=a.y-t;
              bool end=id.x<.5||id.x>count.x-1.5;
              float thick=max(t*.9,.5*max(w.x,w.y));
              if(end){
                float slant=id.x<.5?m.x:cell.x-m.x;
                float reach=a.x-t,d=abs(slant-reach*clamp(m.y/cell.y,0.,1.));
                wood=max(wood,(1.-smoothstep(thick*.6,thick*1.1,d))*step(slant,reach+t));
              }
              if(m.y<foot&&fract(roll*9.7+own)<.5){
                float k=m.y/foot*lean,d=min(abs(m.x-k),abs(m.x-(lean-k)))*foot/length(vec2(foot,lean));
                wood=max(wood,1.-smoothstep(thick*.6,thick*1.1,d));
              }
              wood*=above*(1.-across*up);
              paint=mix(paint,beam,mix(.32,1.,smoothstep(1.2,.3,max(w.x,w.y)))*wood*.94);
            }else{
              // A pale casing sets every window off from the plaster, and a band every floor.
              float casing=facadeStrip(a.x-.17,b.x+.17,m.x,w.x)*facadeStrip(a.y-.1,b.y+.2,m.y,w.y);
              vec3 trim=kindOf<.3?vec3(.36,.2,.14):min(diffuseColor.rgb*1.18+.08,vec3(.9));
              paint=mix(paint,trim,max(casing-across*up,0.)*above*.85);
              if(id.y>.5||shop>.5)paint=mix(paint,min(diffuseColor.rgb*1.15+.05,vec3(.88)),facadeStrip(0.,.16,m.y,w.y)*above*.8);
              float edge=min(bayMetres.x,wide-bayMetres.x);
              if(kindOf>.62)paint=mix(paint,min(diffuseColor.rgb*1.15+.05,vec3(.88)),facadeStrip(-9.,mix(.32,.5,step(.5,fract(y/.9))),edge,w.x)*above*.75);
            }
            // White bars: one upright and one across, above the middle.
            float bars=max(facadeStrip(-.035,.035,m.x-mix(a.x,b.x,.5),w.x)*up,facadeStrip(-.035,.035,m.y-mix(a.y,b.y,.64),w.y)*across);
            float rim=across*up-facadeStrip(a.x+.07,b.x-.07,m.x,w.x)*facadeStrip(a.y+.06,b.y-.06,m.y,w.y);
            bars=max(bars,max(rim,0.));
            pane*=1.-.85*bars*above;
            paint=mix(paint,vec3(.8,.78,.72),bars*above*.9);
            // Shutters stand open on both sides.
            float leaf=min(.46,a.x-.2);
            if((south||fract(seed*7.3)<.5)&&leaf>.2){
              vec3 coat=kindOf<.3?vec3(.045,.13,.075):kindOf<.55?vec3(.2,.045,.03):kindOf<.8?vec3(.075,.13,.18):vec3(.14,.085,.045);
              if(south)coat=kindOf<.7?vec3(.045,.15,.085):kindOf<.85?vec3(.16,.09,.05):vec3(.1,.2,.22);
              float open=(facadeStrip(a.x-.04-leaf,a.x-.04,m.x,w.x)+facadeStrip(b.x+.04,b.x+.04+leaf,m.x,w.x))*up*above;
              coat*=1.-.35*facadeStrip(0.,.05,fract(m.y/.14)*.14,w.y)*(1.-smoothstep(.04,.12,w.y));
              paint=mix(paint,coat,open*.95);
              // By a warm sea some are closed against the sun, and washing hangs below others.
              if(south&&fract(roll*5.3+seed)<.24){float shut=across*up*above;paint=mix(paint,coat*(1.-.5*facadeStrip(-.03,.03,m.x-mix(a.x,b.x,.5),w.x)),shut);pane*=1.-shut;}
              else if(south&&id.y>.5&&fract(roll*9.1+seed*5.)<.13){
                float at=floor((m.x-a.x)/.32),dye=fract(sin(at*12.9898+roll*78.233)*43758.5453);
                float cloth=facadeStrip(a.x-.2,b.x+.2,m.x,w.x)*facadeStrip(a.y-.3-.35*fract(dye*7.),a.y-.12,m.y,w.y)*facadeStrip(.03,.29,m.x-a.x-at*.32,w.x)*above;
                paint=mix(paint,dye<.5?vec3(.85,.84,.8):dye<.7?vec3(.2,.32,.5):dye<.85?vec3(.6,.14,.1):vec3(.8,.6,.2),cloth*.95);
              }
            }
            // Flowers in a box on some of the sills.
            if(fract(roll*13.1+seed*3.)<.34&&(id.y>.5||shop>.5)){
              float box=facadeStrip(a.x-.06,b.x+.06,m.x,w.x)*above;
              float bloom=fract(sin(dot(floor(bayMetres/.13),vec2(12.9898,78.233)))*43758.5453);
              vec3 plant=bloom<.45?vec3(.09,.2,.045):kindOf<.5?vec3(.62,.06,.05):vec3(.66,.2,.3);
              #ifdef CLIMATE
              if(climate.w>.5)plant=bloom<.93?vec3(.05,.12,.05):vec3(.5,.04,.04); // twigs of fir with berries
              #endif
              float leaves=facadeStrip(a.y-.2,a.y+.16,m.y,w.y)*box;
              paint=mix(paint,vec3(.16,.075,.04),facadeStrip(a.y-.34,a.y-.16,m.y,w.y)*box);
              paint=mix(paint,plant,leaves*.92);pane*=1.-leaves;
            }
            // A base of field stones, and damp above it.
            float stone=1.-smoothstep(-.5,.5,(y-.6)/w.y);
            if(shop<.5)paint=mix(paint,vec3(.33,.3,.26)*(.8+.4*fract(sin(dot(floor(vec2(bayMetres.x/.5+.5*step(.5,fract(y/.5)),y/.25)),vec2(39.3468,11.135)))*24634.63)),stone*.85);
            paint*=mix(vec3(.8,.82,.86),vec3(1.),smoothstep(0.,2.,y));
            // The eaves throw their shade on the top of the wall.
            paint*=1.-.32*facadeStrip(tall-.75,tall+9.,bayMetres.y,w.y);
          }else if(form>2.5&&form<3.5){
            // Chalets: a ground floor of white plaster on stone, boards that lie on each other above it, and shutters.
            vec2 m=f*cell,a=low*cell,b=high*cell,w=bayWidth;
            float above=step(lowest,bayMetres.y)*sharp,y=bayMetres.y-rise,across=facadeStrip(a.x,b.x,m.x,w.x),up=facadeStrip(a.y,b.y,m.y,w.y);
            float kindOf=fract(seed*41.7),floorAt=cell.y;
            float plaster=1.-smoothstep(-.5,.5,(y-floorAt)/max(w.y,.02));
            float joint=facadeStrip(0.,.045,fract(y/.24)*.24,w.y)*(1.-smoothstep(.1,.24,w.y));
            float board=fract(sin(floor(y/.24)*12.9898+seed*78.233)*43758.5453);
            paint*=1.+(.16*(board-.5))*(1.-smoothstep(.1,.24,w.y));
            paint*=1.-.45*joint;
            float edge=min(bayMetres.x,wide-bayMetres.x);
            paint=mix(paint,paint*.62,facadeStrip(-9.,.24,edge,w.x));
            paint=mix(paint,vec3(.83,.79,.69),plaster);
            paint=mix(paint,vec3(.1,.055,.03),facadeStrip(floorAt-.12,floorAt+.14,y,w.y));
            float casing=facadeStrip(a.x-.12,b.x+.12,m.x,w.x)*facadeStrip(a.y-.1,b.y+.12,m.y,w.y);
            paint=mix(paint,vec3(.8,.76,.66),max(casing-across*up,0.)*above*.9);
            float bars=max(facadeStrip(-.035,.035,m.x-mix(a.x,b.x,.5),w.x)*up,facadeStrip(-.035,.035,m.y-mix(a.y,b.y,.6),w.y)*across);
            pane*=1.-.85*bars*above;
            paint=mix(paint,vec3(.82,.79,.72),bars*above*.9);
            vec3 coat=kindOf<.45?vec3(.05,.15,.075):kindOf<.75?vec3(.26,.045,.03):vec3(.17,.1,.05);
            float open=(facadeStrip(a.x-.62,a.x-.14,m.x,w.x)+facadeStrip(b.x+.14,b.x+.62,m.x,w.x))*up*above;
            paint=mix(paint,coat*(1.-.3*facadeStrip(0.,.05,fract(m.y/.16)*.16,w.y)*(1.-smoothstep(.04,.14,w.y))),open*.95);
            paint=mix(paint,vec3(.33,.31,.28)*(.8+.4*fract(sin(dot(floor(vec2(bayMetres.x/.55+.5*step(.5,fract(y/.6)),y/.3)),vec2(39.3468,11.135)))*24634.63)),(1.-smoothstep(-.5,.5,(y-.7)/w.y))*.9);
            paint*=1.-.42*facadeStrip(tall-1.1,tall+9.,bayMetres.y,w.y);
          }else if(form>3.5&&form<4.5){
            // Works: piers of brick between tall windows with a flat arch and iron bars, a base of stone and a cornice in steps.
            vec2 m=f*cell,a=low*cell,b=high*cell,w=bayWidth;
            float above=step(lowest,bayMetres.y)*sharp,y=bayMetres.y-rise,across=facadeStrip(a.x,b.x,m.x,w.x),up=facadeStrip(a.y,b.y,m.y,w.y);
            float middle=mix(a.x,b.x,.5),half0=(b.x-a.x)*.5,off=clamp(abs(m.x-middle)/half0,0.,1.);
            float arch=b.y-.42*off*off,below=1.-smoothstep(-.5,.5,(m.y-arch)/max(w.y,.02));
            // Courses of brick, some of them burnt darker.
            float row=floor(y/.1),brick=fract(sin(dot(vec2(floor(bayMetres.x/.26+.5*mod(row,2.)),row),vec2(12.9898,78.233)))*43758.5453);
            paint*=1.+.26*(brick-.5)*(1.-smoothstep(.05,.14,max(w.x*.4,w.y)));
            paint*=1.-.16*facadeStrip(0.,.02,fract(y/.1)*.1,w.y)*(1.-smoothstep(.03,.07,w.y));
            float pier=max(facadeStrip(-1.,.34,m.x,w.x),facadeStrip(cell.x-.34,cell.x+1.,m.x,w.x));
            paint*=mix(.86,1.08,pier);
            float bow=facadeStrip(a.x-.14,b.x+.14,m.x,w.x)*(1.-smoothstep(-.5,.5,(m.y-arch-.3)/max(w.y,.02)))*smoothstep(-.5,.5,(m.y-arch)/max(w.y,.02))*above;
            paint=mix(paint,vec3(.5,.42,.3),bow*.85);
            paint=mix(paint,vec3(.5,.45,.36),facadeStrip(a.x-.14,b.x+.14,m.x,w.x)*facadeStrip(a.y-.22,a.y,m.y,w.y)*above*.85);
            float slat=fract((m.x-a.x)/(b.x-a.x)*4.)*(b.x-a.x)*.25,rung=fract((m.y-a.y)/.62)*.62;
            float bars=max(facadeStrip(0.,.06,slat,w.x),facadeStrip(0.,.06,rung,w.y))*across*up;
            pane*=below;
            pane*=1.-.8*bars*above;
            paint=mix(paint,vec3(.05,.06,.06),bars*below*above*.9);
            paint=mix(paint,vec3(.33,.3,.26),(1.-smoothstep(-.5,.5,(y-.8)/w.y))*.9);
            paint=mix(paint,vec3(.52,.44,.32),facadeStrip(tall-.4,tall+9.,bayMetres.y,w.y)*.85);
            paint*=mix(vec3(.78,.78,.8),vec3(1.),smoothstep(0.,2.6,y));
          }else if(form>6.5){
            // Workers' rows: plain brick, pale lintels and sills, and a door in every second bay of the ground floor.
            vec2 m=f*cell,a=low*cell,b=high*cell,w=bayWidth;
            float above=step(lowest,bayMetres.y)*sharp,y=bayMetres.y-rise,across=facadeStrip(a.x,b.x,m.x,w.x),up=facadeStrip(a.y,b.y,m.y,w.y);
            float row=floor(y/.1),brick=fract(sin(dot(vec2(floor(bayMetres.x/.26+.5*mod(row,2.)),row),vec2(12.9898,78.233)))*43758.5453);
            paint*=1.+.24*(brick-.5)*(1.-smoothstep(.05,.14,max(w.x*.4,w.y)));
            paint*=1.-.14*facadeStrip(0.,.02,fract(y/.1)*.1,w.y)*(1.-smoothstep(.03,.07,w.y));
            float middle=mix(a.x,b.x,.5),home=floor(id.x*.5),dye=fract(sin(home*12.9898+seed*78.233)*43758.5453);
            float bars=max(facadeStrip(-.03,.03,m.x-middle,w.x)*up,facadeStrip(-.035,.035,m.y-mix(a.y,b.y,.52),w.y)*across);
            vec3 pale=vec3(.6,.53,.41);
            float head=facadeStrip(a.x-.16,b.x+.16,m.x,w.x);
            bool entry=wide>9.&&y<cell.y&&mod(id.x+.25,2.)>1.; // where the wall goes on below, only at its foot
            if(entry){
              float leaf=facadeStrip(middle-.46,middle+.46,m.x,w.x),tread=facadeStrip(middle-.62,middle+.62,m.x,w.x);
              vec3 coat=dye<.28?vec3(.05,.13,.08):dye<.5?vec3(.17,.045,.03):dye<.75?vec3(.045,.085,.15):vec3(.14,.08,.04);
              float light=leaf*facadeStrip(2.02,2.3,y,w.y)*above;
              pane=mix(pane,light,sharp);solid=1.; // no sill of a window across it
              paint=mix(paint,coat,leaf*facadeStrip(-1.,1.98,y,w.y)*above);
              paint=mix(paint,coat*.5,(facadeStrip(-.03,.03,m.x-middle+.2,w.x)+facadeStrip(-.03,.03,m.x-middle-.2,w.x))*leaf*facadeStrip(.25,1.75,y,w.y)*above*.6);
              paint=mix(paint,pale,tread*(facadeStrip(-1.,.16,y,w.y)+facadeStrip(2.34,2.56,y,w.y))*above);
            }else{
              pane*=1.-.85*bars*above;
              paint=mix(paint,vec3(.8,.77,.7),bars*above*.9);
              paint=mix(paint,pale,head*(facadeStrip(b.y,b.y+.22,m.y,w.y)+facadeStrip(a.y-.14,a.y,m.y,w.y))*above*.9);
            }
            // A pipe from the gutter between two homes, a course of pale brick below the upper windows, soot under the eaves.
            float pipe=wide>9.&&mod(id.x+.25,2.)<1.?facadeStrip(0.,.09,m.x,w.x):0.;
            paint=mix(paint,vec3(.05,.055,.055),pipe*above*.8);
            paint*=mix(vec3(.74,.74,.78),vec3(1.),smoothstep(0.,1.6,y));
            paint*=1.-.3*facadeStrip(tall-.6,tall+9.,bayMetres.y,w.y);
          }else if(form>5.5){
            // Barns: upright boards, and a wide gate in every other bay.
            float board=fract(bayMetres.x/.28);
            paint*=1.-.35*facadeStrip(0.,.12,board,bayWidth.x/.28)*(1.-smoothstep(.12,.3,bayWidth.x));
            paint=mix(paint,vec3(.33,.3,.26),(1.-smoothstep(-.5,.5,(bayMetres.y-rise-.8)/bayWidth.y))*.85);
          }
`;
