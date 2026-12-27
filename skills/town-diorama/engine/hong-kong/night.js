// Each building keeps the same light around corners, on both the pavement
// texture (sRGB) and the walls (linear). Keep residential towers untrimmed.
export const neonShare = 0.2;
const tubes = [
  [1, 0.012, 0.14], [0.008, 0.79, 1], [1, 0.23, 0.025],
  [0.48, 0.045, 1], [0.015, 1, 0.57], [1, 0.018, 0.42],
];
export function reflectedNeon(seed, base) {
  const color = tubes[Math.floor(seed * 17) % tubes.length];
  return color.map((value, i) => base[i] + neonShare * (29 + 119 * Math.sqrt(value) - base[i]));
}

// Filter a narrow strip over a pixel's width so skyline details don't
// disappear at town scale. The second falloff lights the surrounding wall.
export const nightFront = `
          if(darkness>0. && kind>1.5 && kind<2.5){
            vec3 baseLight=windowLight;
            float hue=mod(floor(seed*17.),${tubes.length}.);
            vec3 tube=${tubes.map((c,i) => (i < tubes.length-1 ? "hue<"+i+".5?" : "") +
              "vec3("+c.map(v=>v.toFixed(3)).join(",")+")").join(":")};
            float pickLight=fract(seed*31.);
            float yTop=tall-bayMetres.y;
            float yBase=bayMetres.y-street;
            float edgeDist=min(bayMetres.x,wide-bayMetres.x);
            float dist=1000.;
            float pixel=bayWidth.y;
            if(hkTower && pickLight>.8){
              // Set back the crown from the parapet. Only some towers
              // carry a second line or a vertical strip down a corner.
              dist=abs(yTop-1.1);
              if(pickLight>.94)dist=min(dist,abs(yTop-2.05));
              float fin=abs(edgeDist-.75);
              if(pickLight>.9 && wide>3. && yTop>1.1 && yBase>3. && fin<dist){
                dist=fin;
                pixel=bayWidth.x;
              }
              windowLight*=mix(vec3(1.),vec3(.43)+tube*.92,.58);
            }else if(shop>.5){
              // Vary the height of the illuminated shop and restaurant bands.
              dist=abs(yBase-.86);
              if(pickLight>.85)dist=min(dist,abs(yBase-cell.y*2.-.84));
              windowLight+=tube*(.082*exp(-abs(yBase)*.42))*darkness;
            }
            float width=hkTower?.24:.15;
            float line=facadeStrip(-width,width,dist,pixel);
            float halo=exp(-dist*1.6);
            windowLight+=darkness*(tube*(line*2.2+halo*.25)+vec3(.12)*line*line);
            windowLight=mix(baseLight,windowLight,${neonShare});
          }
`;
