// Ponds freeze over in winter, while brooks, rivers and the sea stay open. The ground is one painted picture in which all
// water is the same, so the shader is told where the ponds lie.
import { Object3D, Vector4 } from "three";
import { bringClose, crowdMesh } from "./street-people.js";
import { heightOf } from "./people-figures.js";

const EDGE = 2; // metres that a pond stays away from the edge of the town at least
const MOST = 6; // ponds that can freeze, the largest first
const NONE = [1e3, 1e3, 1e-3, 1e-3];
/** Where they are: the middle on the map, and half of the width and the depth of a rounded box around them, |x|⁴ + |z|⁴ = 1, as a brook beside a pond does not freeze. */
export const ponds = { value: Array.from({ length: MOST }, () => new Vector4(...NONE)) };

/** The ponds among `areas`, as { ring, box: [x0, x1, z0, z1], size }: water that is no strip, as that of a river, nor as wide as a lake, and does not come to the edge of the town as the sea does. */
export function pondsAmong(areas, unit, [west, east, north, south]) {
  return areas.filter(({ kind, rings }) => kind === "water" && rings.length === 1).flatMap(({ rings: [ring] }) => {
    const [xs, zs] = [0, 1].map((k) => ring.map((q) => q[k])),
      box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
      long = Math.max(...ring.map((p) => Math.max(...ring.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))))),
      size = Math.abs(ring.reduce((sum, [x, z], i) => sum + x * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * z, 0)) / 2;
    const whole = box[0] > west + EDGE / unit && box[1] < east - EDGE / unit && box[2] > north + EDGE / unit && box[3] < south - EDGE / unit;
    return whole && long * unit < 160 && size > 0.28 * long * long ? [{ ring, box, size }] : [];
  }).sort((a, b) => b.size - a.size).slice(0, MOST);
}
export function layIce(areas, unit, bounds) {
  const all = pondsAmong(areas, unit, bounds);
  ponds.value.forEach((to, i) => {
    if (!all[i]) return to.set(...NONE);
    const { ring, box: [x0, x1, z0, z1] } = all[i],
      [x, z, a, b] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2],
      out = Math.max(...ring.map((q) => ((q[0] - x) / a) ** 4 + ((q[1] - z) / b) ** 4)) ** 0.25;
    to.set(x, z, a * out, b * out);
  });
}

const SKATES = { each: 90, least: 4, most: 16, speed: [1.8, 3.4], shore: 1.2, thick: 0.02 }; // m² of ice for each, how many, metres a second, from the shore, and above the ice
/** Rounds that people skate on a pond, each a list of places in metres that comes back to its beginning. None comes near the shore. */
export function roundsOn({ ring, size }, unit, part) {
  const p = ring.map((q) => q.map((n) => n * unit)),
    [mx, mz] = [0, 1].map((k) => p.reduce((sum, q) => sum + q[k], 0) / p.length),
    apart = ([x, z]) => Math.min(...p.map(([ax, az], i) => {
      const [bx, bz] = p[(i + 1) % p.length],
        t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
      return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az));
    })),
    within = ([x, z]) => p.reduce((odd, [ax, az], i) => {
      const [bx, bz] = p[(i + 1) % p.length];
      return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !odd : odd;
    }, false),
    // Ovals of their own rather than the shore on a smaller scale, which has corners.
    reach = Math.min(...Array.from({ length: 24 }, (_, k) => {
      const [s, t] = [Math.sin((k * Math.PI) / 12), Math.cos((k * Math.PI) / 12)];
      let d = 0;
      while (d < 80 && within([mx + s * d, mz + t * d])) d += 0.5;
      return d;
    })),
    count = Math.max(SKATES.least, Math.min(SKATES.most, Math.round((size * unit * unit) / SKATES.each)));
  return Array.from({ length: count }, (_, i) => {
    const [a, b, c] = [part(mx + i, mz), part(mz, mx + i), part(i, mx + mz)],
      far = 0.3 + 0.52 * ((i + a) / count),
      [wide, deep] = [reach * far * (1 + 0.15 * b), reach * far * (0.85 + 0.15 * c)],
      turn = part(b, c) * Math.PI,
      line = Array.from({ length: 33 }, (_, k) => {
        const [u, v] = [wide * Math.cos((k * Math.PI) / 16), deep * Math.sin((k * Math.PI) / 16)];
        return [mx + u * Math.cos(turn) - v * Math.sin(turn), mz + u * Math.sin(turn) + v * Math.cos(turn)];
      });
    // Most go the same way around. One or two come towards them.
    return { line: i % 7 === 5 ? line.reverse() : line, speed: SKATES.speed[0] + (SKATES.speed[1] - SKATES.speed[0]) * b, from: a, look: part(a * 9 + i, c) };
  }).filter(({ line }) => line.every((q) => within(q) && apart(q) > SKATES.shore));
}
/** Those who skate on the ponds of a town. They are there in winter alone. */
export function createSkaters(areas, { unit, bounds, vertical, ground, part, figure, fine, material }) {
  const all = pondsAmong(areas, unit, bounds).flatMap((pond) => roundsOn(pond, unit, part)).map((round) => {
    const steps = round.line.slice(1).map((q, i) => Math.hypot(q[0] - round.line[i][0], q[1] - round.line[i][1]));
    return { ...round, steps, long: steps.reduce((sum, l) => sum + l, 0) };
  });
  const put = ({ line, steps, long, speed, from }, time) => {
    let left = (from * long + time * speed) % long,
      i = 0;
    while (i < steps.length - 1 && left > steps[i]) left -= steps[i++];
    const [a, b] = [line[i], line[i + 1]],
      t = Math.min(1, left / steps[i]),
      [x, z] = [0, 1].map((k) => (a[k] + (b[k] - a[k]) * t) / unit);
    return { x, z, y: ground(x, z) + SKATES.thick * vertical, ux: (b[0] - a[0]) / steps[i], uz: (b[1] - a[1]) / steps[i] };
  };
  const people = all.map((o) => ({ ...put(o, 0), look: o.look })),
    mesh = crowdMesh(people, figure, material, fine);
  if (!mesh) return null;
  const dummy = new Object3D();
  let winter = false;
  mesh.visible = false;
  mesh.frustumCulled = false; // they move
  // The environment finds this hook while it goes through the scene.
  mesh.userData.setSeason = (season) => (winter = season === "winter");
  return {
    mesh,
    /** `width` of the view in units. */
    update(elapsed, width, seen) {
      mesh.visible = winter && width < seen.people;
      if (!mesh.visible) return;
      bringClose(mesh, width < seen.fine);
      all.forEach((o, i) => {
        const { x, y, z, ux, uz } = put(o, elapsed),
          tall = heightOf(people[i]);
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, Math.atan2(-uz, ux), 0);
        dummy.scale.set(tall / unit, tall * vertical, tall / unit);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export const iceHead = `uniform vec4 ponds[${MOST}];`;
/** Belongs where `wet` tells water by its colour. `climate`, whose w is 1 in winter, comes from environment.js. */
export const iceShader = `
        #ifdef CLIMATE
        if(wet>.001&&climate.w>.001){
          float ice=0.;
          for(int i=0;i<${MOST};i++){
            vec2 share=(vPlan-ponds[i].xy)/ponds[i].zw;
            share*=share;
            float beyond=(sqrt(sqrt(dot(share,share)))-1.)*min(ponds[i].z,ponds[i].w)*150.;
            ice=max(ice,1.-smoothstep(.5,3.,beyond));
          }
          ice*=climate.w;
          // Grey ice with a few long cracks and the scratches of skates.
          vec2 bent=plan+1.7*vec2(sin(plan.y*.21),sin(plan.x*.17+1.));
          float crack=min(abs(sin(dot(bent,vec2(.11,.19)))),abs(sin(dot(bent,vec2(-.23,.09))+2.)));
          float skate=abs(sin(dot(plan,vec2(.9,.5))+2.*sin(dot(plan,vec2(.2,-.31)))));
          float near=1.-smoothstep(.1,.5,foot);
          vec3 pane=mix(vec3(.50,.64,.71),vec3(.62,.74,.81),.5+.5*sin(dot(bent,vec2(.07,-.05))));
          pane+=.13*(1.-smoothstep(.0,.025+foot*.12,crack))+.05*near*(1.-smoothstep(.0,.05+foot*.5,skate));
          diffuseColor.rgb=mix(diffuseColor.rgb,pane,wet*ice);
          wet*=1.-ice;
        }
        #endif`;
