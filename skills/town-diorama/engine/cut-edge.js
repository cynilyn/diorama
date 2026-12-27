import * as T from "three";

// A town is a piece cut out of the ground: its four sides show what lies below, and it stands on
// nothing.

const DEPTH = 0.2, // units from the level of the sea down to the foot of the piece, for each 4 units of width
  STEP = 0.02; // units between the places where the layers bend
// How deep each layer reaches, as a share of the way from the ground to the foot, with its colour.
const LAND = [[0.035, "#5d5a3e"], [0.2, "#9b7650"], [0.42, "#84624a"], [0.68, "#6b574c"], [0.9, "#514a4a"], [1, "#2c3036"]],
  SEA = [[0.02, "#8ed0cf"], [0.3, "#4ea2ad"], [0.46, "#39808f"], [0.54, "#c2ab7d"], [0.76, "#7d6a58"], [0.92, "#514a4a"], [1, "#2c3036"]];
const tones = (list) => list.map(([share, hex]) => [share, new T.Color(hex)]);

/** A slow wave along the edge, so that no layer is a ruled line. Always the same at the same place. */
const bend = (t, salt) =>
  0.5 * Math.sin(t * 2.1 + salt * 1.7) + 0.3 * Math.sin(t * 5.3 + salt * 2.9) + 0.2 * Math.sin(t * 11.7 + salt * 0.6);

/**
 * The four sides of the piece and its shade on the table. `wet(x, z)` tells whether the sea reaches
 * a place on the edge. Takes the `core` of createNaturalEdge() and answers with a group like it.
 */
export function createCutEdge({ core, wet = () => false }) {
  const { X0, X1, Z0, Z1, ground } = core,
    foot = -DEPTH * Math.max(X1 - X0, Z1 - Z0) / 4,
    dry = tones(LAND),
    deep = tones(SEA);
  const position = [],
    normal = [],
    color = [],
    index = [];
  const middle = [(X0 + X1) / 2, (Z0 + Z1) / 2];
  for (const [side, [x0, z0, x1, z1]] of [
    [X0, Z0, X1, Z0], [X1, Z0, X1, Z1], [X1, Z1, X0, Z1], [X0, Z1, X0, Z0],
  ].entries()) {
    const l = Math.hypot(x1 - x0, z1 - z0),
      [ux, uz] = [(x1 - x0) / l, (z1 - z0) / l],
      n = Math.round(l / STEP);
    const places = Array.from({ length: n + 1 }, (_, i) => {
      const t = (l * i) / n,
        [x, z] = [x0 + ux * t, z0 + uz * t];
      // Just inside, as nothing is told of the edge itself.
      const sea = wet(x + (middle[0] - x) * 0.003, z + (middle[1] - z) * 0.003);
      return { t: t + side * 7, x, z, top: ground(x, z), sea };
    });
    const levels = ({ t, top, sea }) => {
      const list = sea ? deep : dry;
      return [top, ...list.map(([share, tone], k) => {
        // What the water does stays level, and the foot is flat.
        const free = k === list.length - 1 || (sea && k < 3) || (!sea && !k) ? 0 : 0.028;
        return top + (foot - top) * share + free * bend(t, k);
      })];
    };
    for (let i = 1; i <= n; i++) {
      const [a, b] = [places[i - 1], places[i]],
        list = a.sea ? deep : dry,
        ya = levels(a),
        yb = levels({ ...b, sea: a.sea });
      for (let k = 0; k < list.length; k++) {
        const at = position.length / 3,
          { r, g, b: blue } = list[k][1];
        for (const [o, y] of [[a, ya[k]], [b, yb[k]], [b, yb[k + 1]], [a, ya[k + 1]]]) {
          position.push(o.x, y, o.z);
          normal.push(uz, 0, -ux);
          color.push(r, g, blue);
        }
        index.push(at, at + 1, at + 2, at, at + 2, at + 3);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  const sides = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  sides.name = "cut-edge";

  // A soft shade below the piece. It has no picture: how dark it is follows from the distance.
  const spread = 0.5 * (X1 - X0),
    half = [(X1 - X0) / 2, (Z1 - Z0) / 2],
    shade = new T.Mesh(
      new T.PlaneGeometry(X1 - X0 + 2 * spread, Z1 - Z0 + 2 * spread).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { extent: { value: new T.Vector2(...half) }, spread: { value: spread } },
        vertexShader: "varying vec2 at;void main(){at=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: `
varying vec2 at;uniform vec2 extent;uniform float spread;
void main(){
  float away=length(max(abs(at-vec2(.02,.03)*spread)-extent,0.))/spread;
  float dark=exp(-9.*away)*.42*(1.-smoothstep(.6,1.,away));
  gl_FragColor=vec4(.05,.08,.11,dark);
}`,
      }),
    );
  shade.position.set(middle[0], foot - 0.004, middle[1]);
  shade.renderOrder = -2;
  const group = new T.Group();
  group.name = "cut-edge";
  group.add(sides, shade);
  return group;
}
