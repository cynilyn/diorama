// Façade catalogue. The wall geometry and the window shader use the same tower threshold.
export const towerHeight = 40;
/** Towers whose seed lies above this stand behind a curtain wall of glass. */
export const glassSeed = 0.68;
export const plaster = ["#f1c891", "#83bcb4", "#e9cfb8", "#dc9785", "#9dbc9d", "#eae0c8", "#afc6d2", "#dbacb8"];
export const enamel = ["#31706b", "#b34438", "#2e6682", "#477772"];
export const roofDecks = ["#b0a496", "#9ca79f", "#a5a9a7", "#c1b299", "#a9715f", "#7f9c8e"];

// A short edge can be a facet of the curved corner. Continue the same floor
// bands around it instead of trying to fit a separate shop or full-width pier.
export const windowGrid = `
          bool hkWall = kind < .5 || (kind > 1.5 && kind < 2.5);
          bool hkTower = tall > ${towerHeight}.;
          bool hkGlass = hkTower && seed > ${glassSeed};
          // Ribbons from corner to corner, windows between piers, or pairs of them beside painted panels.
          float hkMake = hkTower ? 0. : floor(fract(seed*23.)*3.);
          if(hkWall){
            form=0.;
            masonry=false;
            size.x=hkGlass?1.45:hkTower?2.85:3.15;
            low=hkGlass?vec2(.025,.04):hkTower?vec2(.13,.25):vec2(-.1,.24);
            high=hkGlass?vec2(.975,.96):hkTower?vec2(.87,.87):vec2(1.1,.9);
            glass=hkGlass?vec3(.026,.148,.17):vec3(.056,.096,.102);
            if(hkMake>.5){low=vec2(hkMake>1.5?.3:.1,.3);high=vec2(hkMake>1.5?.96:.9,.84);}
            relief=vec3(hkGlass?1.:3.,.18,.35);
          }
`;

export const windowFinish = `
          if(hkWall && !lone && bayMetres.y>=lowest){
            // Projecting white sill, then a recessed row of windows and a deep shadow under the slab.
            vec3 trim=mix(vec3(.82,.81,.73),paint,.32);
            if(hkTower){
              vec3 spine=seed<.34?vec3(.09,.32,.28):vec3(.34,.19,.16);
              float pier=facadeStrip(.0,.26,f.x,px.x)*clear.x;
              paint=hkGlass?vec3(.08,.15,.19):mix(trim,spine,pier*.84);
              if(!hkGlass)paint*=1.-.32*facadeStrip(.87,1.,f.y,px.y)*clear.y;
            }else{
              // Rain has left its marks below the sills of old walls, and tiles in another colour some panels.
              float worn=.35+.65*fract(seed*71.);
              float run=fract(sin(floor(bayMetres.x/.37)*12.9898+floor(bayMetres.y/cell.y)*3.1+seed*78.233)*43758.5453);
              float streak=mix(.4,step(.6,run),1.-smoothstep(.12,.4,bayWidth.x));
              paint=mix(paint,vec3(.36,.35,.31),worn*.34*streak*facadeStrip(-.02,.3,f.y,px.y)*clear.y);
              paint=mix(paint,vec3(.4,.39,.36),worn*.2*(1.-smoothstep(0.,5.,tall-bayMetres.y)));
              if(hkMake>1.5){
                vec3 tile=fract(seed*47.)<.35?vec3(.12,.36,.38):fract(seed*47.)<.7?vec3(.55,.25,.17):vec3(.5,.47,.33);
                paint=mix(paint,tile,.78*facadeStrip(.03,.27,f.x,px.x)*facadeStrip(.3,.84,f.y,px.y)*sharp);
              }
              paint=mix(paint,trim,facadeStrip(.02,.09,f.y,px.y)*clear.y);
              paint*=1.-.48*facadeStrip(.87,.995,f.y,px.y)*clear.y;
              float sash=fract(roll*17.);
              // Aluminium panels close off some bays of converted balconies.
              float panel=facadeStrip(.24,.89,f.y,px.y)*facadeStrip(.05,.34,f.x,px.x)
                *step(.68,sash)*sharp*step(1.5,wide)*step(hkMake,.5);
              pane*=1.-panel;
              paint=mix(paint,vec3(.26,.36,.32),panel);
              float rail=facadeStrip(.69,.714,f.y,px.y)*sharp;
              float frame=facadeStrip(.01,.042,f.x,px.x)*sharp;
              pane*=1.-max(rail,frame)*.92;
              paint=mix(paint,trim,max(rail,frame));
              // Differences between tenants follow the window grid rather than the floor.
              tint=mix(tint,vec3(.08,.21,.19),.38*step(.52,sash)*sharp);
              tint*=1.-.56*step(.84,roll)*sharp;
            }
          }
`;

export function addFront({ block, full, compact, vertical, shopsAlong, coping, metal, trim }, side, length, floor, top, count, wall, shop, tower) {
  const mid = length / 2;
  if (shop) {
    const y = floor - 1.25 * vertical;
    block(side, mid, mid, 0, 1.58, y, y + 0.2 * vertical, trim, metal);
    const bays = shopsAlong(length);
    for (let i = 0; i <= bays; i++) {
      const s = 0.16 + (length - 0.32) * i / bays;
      block(side, s, 0.15, 0, 0.47, y - 3 * vertical, y, wall, coping);
    }
  }
  if (tower) {
    // A pair of long vertical fins, rather than an extra mesh on every storey.
    for (const s of [0.24, length - 0.24]) block(side, s, 0.21, 0, 0.42, floor, top, coping, metal);
    return;
  }
  for (let i = 0; i < count && !full(1); i++) {
    const y = floor + (top - floor) * i / count;
    block(side, mid, mid, 0, 0.58, y, y + 0.14 * vertical, coping, coping);
    if (!compact) block(side, mid, mid, 0.43, 0.57, y + 0.14 * vertical, y + 0.57 * vertical, wall, coping);
  }
}
