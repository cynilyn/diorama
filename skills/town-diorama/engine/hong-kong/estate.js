import { Color } from "three";
import { withFloors } from "../wall-floors.js";

// Geometry is batched with the permanent skyline. All offsets start at the
// podium's actual roof on the sloping site, not at the nominal ground level.
export function addEstate(batch, { p }, top, unit, vertical) {
  const [cx, cz] = [0, 1].map(i => p.reduce((sum, q) => sum + q[i] / 4, 0));
  const point = (x, z) => [cx + x / unit, cz + z / unit];
  const plaster = new Color("#f5eddb"), shade = new Color("#879898"), deck = new Color("#e7d3bc"),
    mint = new Color("#609e94"), trim = new Color("#536a71"), grass = new Color("#89ad61"),
    trees = ["#598357", "#487459", "#699c5a"].map(c => new Color(c));
  function solid(ring, low, high, wall, roof = wall, kind = -1) {
    batch.add(ring, top + low * vertical, top + high * vertical, high - low, wall, roof, kind);
  }
  function slab(x, z, w, d, low, high, ...paint) {
    const a = w / 2, b = d / 2;
    solid([point(x-a, z-b), point(x+a, z-b), point(x+a, z+b), point(x-a, z+b)], low, high, ...paint);
  }
  // Four recessed light wells split every residential floor into wings.
  const quarter = [[-5, -13], [5, -13], [5, -8], [8, -8], [8, -5]];
  const outline = [];
  for (let i = 0; i < 4; i++) {
    for (let [x, z] of quarter) {
      for (let j = 0; j < i; j++) [x, z] = [-z, x];
      outline.push([x, z]);
    }
  }
  slab(0, 0, 103, 45, 0, 0.24, plaster, deck);
  for (const [x, z, floors, seed] of [[-36, -6, 23, 0.19], [0, -8, 29, 0.78], [36, -5, 25, 0.46]]) {
    const high = floors * 2.95 + 0.24;
    const plan = scale => outline.map(([u,v]) => point(x + u * scale, z + v * scale));
    solid(plan(1), 0.24, high, plaster, shade, withFloors(1 + seed, floors));
    // Vertical fins stand proud of the windows at both ends of every wing.
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      slab(x + side * 4.7, z + end * 13, 0.72, 0.48, 0.24, high + 0.6, mint);
      slab(x + end * 13, z + side * 4.7, 0.48, 0.72, 0.24, high + 0.6, mint);
    }
    solid(plan(1.018), high, high + 0.45, plaster, shade);
    slab(x, z, 10, 11, high + 0.45, high + 3.7, plaster, shade);
    slab(x, z - 1, 7, 5, high + 3.7, high + 5, mint, plaster);
    for (const dx of [-9, 9]) slab(x + dx, z, 4.5, 6, high + 0.45, high + 1.5, trim);
  }
  // Painted court on a resilient apron. Net crosses the shorter dimension.
  const red = new Color("#c65f45"), green = new Color("#368d76");
  slab(0, 14, 19, 10, 0.24, 0.31, red);
  slab(0, 14, 14, 6.5, 0.31, 0.36, plaster);
  for (const x of [-3.5, 3.5]) for (const z of [12.4, 15.6])
    slab(x, z, 6.84, 3, 0.36, 0.4, green);
  for (const z of [10.6, 17.4]) slab(0, z, 0.14, 0.14, 0.31, 1.9, trim);
  slab(0, 14, 0.09, 6.8, 1.63, 1.87, plaster);
  for (const side of [-1, 1]) {
    slab(0, 22 * side, 102, 0.5, 0.24, 1.3, plaster);
    slab(side * 51, 0, 0.5, 44, 0.24, 1.3, plaster);
    for (const [x,z,w,d] of [[31,15,36,8],[18,-6,5,26]]) {
      slab(x*side, z, w, d, 0.24, 0.71, plaster, grass);
      for (let i = -2; i <= 2; i++) {
        const u = x*side + (w > d ? i*7 : 0), v = z + (w > d ? 0 : i*5);
        const height = 3.8 + 0.5 * (i % 2);
        slab(u,v,0.36,0.36,0.71,2.2,trim);
        slab(u,v,3,3,2.2,height,trees[(i+2)%3]);
        slab(u,v,2,2,height,height+0.65,trees[(i+3)%3]);
      }
    }
  }
}
