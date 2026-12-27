import * as T from "three";
import { dGranite, dPaint, dPavers } from "./d-street.js";
import { pavementTone, ROAD } from "./road-paint.js";

// Pavers and kerbstones on the raised pavements that road-paint.js lays: drawn by the
// shader of the buildings, without a texture, an attribute or a draw call of their own.
//
// These pieces arrive in a batch with u, v and the flags of `span` at 0. markPavement()
// recognises them by the tone they fade to and fills in all three.

/** Flags of a piece in `span.w`; 0 is any other paint on the road. */
export const PAVED = 1,
  CURB = 2,
  FACE = 3; // upright
const PAVER = new T.Color(pavementTone);
const inSpan = (n) => Math.round(n * 65535);
const RED = inSpan(PAVER.r),
  GREEN = inSpan(PAVER.g),
  BLUE = inSpan(PAVER.b);

/** What a vertex of a batch belongs to: 0 for all but pavements and their kerbs. */
export function pavementPart(kind, ny, tone, red, green, blue) {
  if (kind !== ROAD || red !== RED || green !== GREEN || blue !== BLUE) return 0;
  if (Math.abs(ny) < 0.5) return FACE;
  return inSpan(tone.r) === RED && inSpan(tone.g) === GREEN && inSpan(tone.b) === BLUE
    ? PAVED
    : CURB;
}

/**
 * Lay the pattern on the piece that the last vertex of `batch` belongs to. A piece only
 * knows its corners, so its longest edge gives the direction of the street. Metres are
 * counted from the middle of the map: neighbouring pieces of a street go on seamlessly.
 *
 * u, v are metres on pavers. On a kerb u runs along it, and v from -1 to 1 across its
 * top or from 0 to 1 up its face.
 */
export function markPavement(batch, part, unit) {
  const { position, normal, facade, span } = batch,
    last = position.length / 3 - 1;
  span[last * 4 + 3] = part;
  // The triangles of a piece follow its corners, so they tell one piece from the next.
  let piece = batch.slab;
  if (!piece || piece.part !== part || piece.indexed !== batch.index.length || piece.last !== last - 1)
    piece = batch.slab = { part, indexed: batch.index.length, first: last, last };
  piece.last = last;
  const { first } = piece,
    x = (i) => position[i * 3] * unit,
    z = (i) => position[i * 3 + 2] * unit;

  if (part === FACE) {
    const nx = normal[last * 3],
      nz = normal[last * 3 + 2],
      l = Math.hypot(nx, nz) || 1,
      way = turned(nz / l, -nx / l) ? -1 : 1;
    facade[last * 3] = (way * (x(last) * nz - z(last) * nx)) / l;
    for (let i = first; i < last; i++) {
      if (x(i) !== x(last) || z(i) !== z(last)) continue;
      const rise = position[last * 3 + 1] - position[i * 3 + 1];
      if (rise) facade[(rise > 0 ? last : i) * 3 + 1] = 1;
    }
    return;
  }

  let longest = 0,
    dx = 1,
    dz = 0;
  for (let i = first; i <= last; i++) {
    const j = i < last ? i + 1 : first,
      ex = x(j) - x(i),
      ez = z(j) - z(i),
      l = Math.hypot(ex, ez);
    if (l <= longest) continue;
    longest = l;
    dx = ex / l;
    dz = ez / l;
  }
  if (turned(dx, dz)) [dx, dz] = [-dx, -dz];
  // A short piece may be wider than long. The pattern of the pavers looks the same after
  // a quarter turn, and this keeps the shades of single stones as well.
  if (part === PAVED) {
    if (dz < -1e-6) [dx, dz] = [-dz, dx];
    else if (dx < 1e-6) [dx, dz] = [dz, -dx];
  }
  let least = Infinity,
    most = -Infinity;
  for (let i = first; i <= last; i++) {
    const v = z(i) * dx - x(i) * dz;
    least = Math.min(least, v);
    most = Math.max(most, v);
    facade[i * 3] = x(i) * dx + z(i) * dz;
    facade[i * 3 + 1] = v;
  }
  if (part === CURB)
    for (let i = first; i <= last; i++)
      facade[i * 3 + 1] =
        most > least ? ((facade[i * 3 + 1] - least) / (most - least)) * 2 - 1 : 0;
}
/** One of the two directions of a line, so that a kerb and its face agree on it. */
const turned = (dx, dz) => dx < -1e-6 || (dx < 1e-6 && dz < 0);

export const pavementHelpers = `
float slabHash(vec2 p){
  vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
// Share of a pixel on a line, w metres to each side. Thin lines get fainter, not wider.
float slabLine(float d,float w,float px){return clamp(.5-(d-w)/px,0.,1.)*min(1.,2.*w/px);}`;

// Runs inside the branch for roads. `bayMetres` is u, v; `bayWidth` its change per pixel
// and `grain` the metres per pixel, all known before. Everything here ends at 0.3 m per
// pixel, so the map from further away pays for one comparison.
export const pavementShader = `
if(vSpan.w>.5&&grain<.3){
  float close=1.-smoothstep(.06,.3,grain);
  // Sawn or cast grit of 2 cm, and stains some metres wide.
  vec2 ground=vPlan*150.;
  float grit=0.;
  if(grain<.024)grit=(slabHash(floor(ground*50.))-.5)*(1.-smoothstep(.006,.024,grain));
  float stain=sin(ground.x*.83+1.7*sin(ground.y*.47))*sin(ground.y*.71+1.3*sin(ground.x*.39));
  float shade=1.+.025*stain*close;
  if(vSpan.w<1.5){
    // Pavers of 40 by 20 cm in pairs, every other pair turned: a basket weave.
    vec2 pair=floor(bayMetres/.4),spot=bayMetres-pair*.4,width=bayWidth;
    if(mod(pair.x+pair.y,2.)>.5){spot=spot.yx;width=width.yx;}
    float second=step(.2,spot.y);
    spot.y-=.2*second;
    vec2 gap=min(spot,vec2(.4,.2)-spot);
    float joint=max(slabLine(gap.x,.004,width.x),slabLine(gap.y,.004,width.y));
    float fired=slabHash(pair+vec2(.37,.61)*second);
    shade*=1.+grit*.13;${dPavers}
  }else{${dGranite}
    // Granite in lengths of one metre, with the joints of the top going on down the face.
    float along=fract(bayMetres.x);
    float joint=slabLine(min(along,1.-along),.005,bayWidth.x);
    shade*=1.+((slabHash(vec2(floor(bayMetres.x),7.))-.5)*.07-joint*.42)*close+grit*.2;
    float soft=bayWidth.y;
    if(vSpan.w<2.5) // both edges of the top are rounded and polished by feet and tyres
      shade*=1.+.07*close*smoothstep(.8-soft,.95+soft,abs(bayMetres.y));
    else // the face is worn bright above and holds dirt at its foot
      shade*=1.+close*(.06*smoothstep(.75-soft,.95+soft,bayMetres.y)
        -.4*(1.-smoothstep(-soft,.4+soft,bayMetres.y)));
  }
  diffuseColor.rgb*=shade;
}${dPaint}`;
