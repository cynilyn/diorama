// Rivers, ponds and their margins on the regional map, painted into the terrain
// textures of region.js. The mapped outlines stay exact: banks and plants go down
// before the water, and all shading of the water is clipped to it.
// Lengths are in metres unless a name says otherwise.

export const waterTones = {
  deep: "#1f7489",
  pool: "#17627c",
  mid: "#4f9d99",
  shallow: "#86b99f",
  silt: "#98bb9c",
};
const STEP = 8; // between samples along a shore
const SEAM = 0.011; // units, twice the rounding of the mapped points
// Units, 3 m. Both sides of a tile cut are simplified (0.006) and rounded (0.0035)
// after cutting, see build-region.mjs, so they come apart by 0.019 at most.
const REACH = 0.02;

// Half width of each strip, how far its edge wanders, tone and opacity. Thin coats
// that wander in opposite directions blend, where parallel edges look like contours.
export const bankLayers = [
  [18, 6, "#a0b872", 0.22],
  [12.5, -4.5, "#93ad67", 0.24],
  [8, 3.5, "#86a15f", 0.28],
  [4.6, -2.6, "#b3b183", 0.42],
  [2, 1.4, "#c6bd90", 0.5],
];
// A beach has no green margin. Its sand is darker where the waves wet it.
const beachLayers = [
  [13, 4, "#cdb885", 0.35],
  [7.5, -2.6, "#bda676", 0.4],
  [3.4, 1.2, "#a8946b", 0.42],
];
// From open water to the shore. All of them cover narrow rivers, which stay paler than
// lakes. The water turns from blue to green and then to wet silt, but has to stay blue
// enough for the shader, which finds it by its colour.
export const depthLayers = [
  [56, 14, 0.27, waterTones.mid],
  [29, 9, 0.3, waterTones.mid],
  [13.5, 5, 0.24, waterTones.shallow],
  [6, 2.6, 0.28, waterTones.shallow],
  [1.8, 0.7, 0.2, waterTones.silt],
];
const poolLayers = [
  [1, 0.26],
  [0.58, 0.3],
];
/** The edge of the shelf, one faint line along the larger shores: width, tone and opacity. */
export const littoral = [1.6, "#b5ddd0", 0.34];
/** Damp sand where the land ends, over the joint that closes the water: width, tone and opacity. */
export const rim = [1.8, "#cfc598", 0.9];
/**
 * Boulders at the water's edge, and the side of them that the sun lights. The shader of the
 * terrain lays flagstones on a warm grey, see region.js, so these are plain grey.
 */
export const rockTone = ["#a8aaa6", 1],
  rockTop = ["#c8cac7", 1];
/** The uneven outline of a boulder, or of its lit side, which is `small` times as wide. */
function boulder([x, z, r], small = 1) {
  const n = 5 + Math.floor(hash(x, z) * 3),
    lean = small < 1 ? 0.16 * r : 0;
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + 0.5 * hash(z + i, x)) / n) * 2 * Math.PI,
      reach = r * small * (0.78 + 0.32 * hash(x + i, z));
    return [x + SUN[0] * lean + Math.cos(a) * reach, z + SUN[1] * lean + Math.sin(a) * reach];
  });
}
const reeds = [
  ["#58763c", 0.5],
  ["#768f47", 0.4],
  ["#a5a363", 0.3],
];
const reedShade = ["#3f5539", 0.24];
// Long patches of grass on the flat ground between the water and the embankment.
const meadowTones = [
  ["#6f9150", 0.36],
  ["#c0c987", 0.38],
];
// The grass slope of an embankment faces the water. Its foot and crest are at these
// distances from the shore. Tones for slopes in the shade and in the sun.
const FOOT = 11,
  CREST = 16;
const slopeTones = [
  ["#66824f", 0.4],
  ["#bfca88", 0.46],
];
const crestTone = ["#d6d2a6", 0.3];
// Towards the light of shadeRelief in region.js, so that banks and hills agree.
const SUN = [-0.81, 0.59];
const LEAST_SHORE = 350; // smaller ponds and islets have no embankment
const CLEAR = 4; // between plants and the edge of a road
/** Metres of grass on each side of a stream, where no yard is paved. */
export const BANK = 7;
/** Metres from open water within which the ground is green, whatever the land is for. */
export const GREEN_SHORE = CREST + 1.5;
const DITCH = [5, 2.4]; // a stream that is narrower than this in metres lies between two low dikes, each as wide as that
const bankTones = ["#a3a878", "#8fa262", "#7f9a55"]; // from the edge to the foot
const SLIP = 1; // that a line beside a shore may cut a slight bend
const CELL = 0.25; // units, of the road index
const BLOCK = 8; // cells along the side of a block, which is indexed as a whole

/**
 * GLSL for the wet part of the ground: long swells, and wavelets of three unrelated
 * directions that gusts bend and calm. Wavelets fade out before they could alias.
 * Expects plan (metres), foot (metres per pixel), wet, clock and diffuseColor.
 */
export const waterDetail = `
          vec2 bend=vec2(sin(plan.y*.041+clock*.12),sin(plan.x*.033-clock*.1));
          float reach=sin(dot(plan,vec2(.017,.008))+bend.x*1.3+clock*.16);
          float gust=sin(dot(plan,vec2(-.009,.023))+bend.y*1.5-clock*.11);
          float near=1.-smoothstep(1.,3.6,foot);
          float swell=reach*gust,broad=wet*(1.-smoothstep(20.,70.,foot));
          diffuseColor.rgb*=1.+.09*swell*broad;
          diffuseColor.rgb+=vec3(.03,.05,.05)*max(0.,swell)*max(0.,swell)*broad;
          if(near>0.){
            // Short crests lie across the wind, each at a place of its own in a cell of 15 x 5 m.
            // They come and go one by one, more of them where a gust passes.
            vec2 p=mat2(.88,.47,-.47,.88)*plan+bend.yx*3.;
            float lane=floor(p.y/5.);
            p.x+=15.*fract(lane*.618034);
            vec2 cell=vec2(floor(p.x/15.),lane),q=p-(cell+.5)*vec2(15.,5.);
            vec3 h=fract(cell.xyx*vec3(.1031,.1030,.0973));
            h+=dot(h,h.yzx+33.33);
            float n=fract((h.x+h.y)*h.z),m=fract((h.x+h.z)*h.y);
            // Nothing reaches the next lane, which knows nothing of it.
            float room=1.-smoothstep(1.7,2.4,abs(q.y));
            q-=vec2(5.*n-2.5,3.*m-1.5);
            q.y+=(m-.5)*.05*q.x*q.x;
            float reaching=1.2+2.6*n*m+1.2*m,soft=.1+.5*foot;
            float along=1.-smoothstep(reaching*.4,reaching,abs(q.x));
            // They run out to a point. At eye level a broad band of white would look like paint.
            float body=along*soft;
            float crest=along*(1.-smoothstep(body*.2,body+.03+.13*along,abs(q.y)))*min(1.,.5/foot);
            crest*=mix(.35,1.,smoothstep(.02,.12,foot));
            float trough=along*(1.-smoothstep(.2,.7+soft,abs(q.y-.75)));
            float breeze=smoothstep(-1.1,.9,reach+gust*.8);
            float shown=near*wet*room*smoothstep(.6,.95,n*.55+breeze*.4+.25*sin(clock*(.3+.4*m)+n*40.));
            diffuseColor.rgb*=1.-.1*trough*shown;
            diffuseColor.rgb+=vec3(.26,.42,.42)*crest*shown*.6;
          }`;

const signedArea = (ring) =>
  ring.reduce((sum, [x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length];
    return sum + (x * b - a * z) / 2;
  }, 0);
const hash = (x, z) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
// Both depend on the place alone, so chunks and the overview agree.
/** -1 to 1, along a shore in stretches of some 150 m with finer bays. */
const wander = (x, z) =>
  0.65 * Math.sin(x * 6.3 + z * 4.1 + 2 * Math.sin(z * 2.3)) +
  0.35 * Math.sin(z * 17.9 - x * 13.7 + 1.5 * Math.sin(x * 5.1));
/** -1 to 1, where plants gather and pools form. */
const patches = (x, z) =>
  0.6 * Math.sin(x * 8.9 - z * 5.3 + 1.8 * Math.sin(x * 3.1)) +
  0.4 * Math.sin(z * 14.3 + x * 9.7);

function inRing(ring, x, z) {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) odd = !odd;
  }
  return odd;
}

/** The axis along which an edge is constant, as cut by map tiles, or -1. */
const levelAxis = (p, q) =>
  Math.abs(p[0] - q[0]) <= SEAM ? 0 : Math.abs(p[1] - q[1]) <= SEAM ? 1 : -1;

/**
 * Map tiles split rivers along lines which are no shores. Simplifying the outlines
 * may tilt those lines, so their direction tells nothing. Returns cuts(owner, p, q):
 * the parts of an edge, from 0 to 1, that lie on the border of the model or have the
 * water of another area just outside. The water of `owner` is to the left.
 */
function seamFinder(shapes, [x0, x1, z0, z1]) {
  const limits = [
    [x0, x1],
    [z0, z1],
  ];
  return function cuts(owner, p, q) {
    const axis = levelAxis(p, q);
    if (axis >= 0 && limits[axis].some((n) => Math.abs(p[axis] - n) <= SEAM)) return [[0, 1]];
    const dx = q[0] - p[0],
      dz = q[1] - p[1],
      l = Math.hypot(dx, dz);
    if (!l) return [];
    // The edge, moved outwards.
    const x = p[0] + (dz / l) * REACH,
      z = p[1] - (dx / l) * REACH;
    const [left, right] = dx < 0 ? [x + dx, x] : [x, x + dx],
      [top, bottom] = dz < 0 ? [z + dz, z] : [z, z + dz];
    const out = [];
    for (const { owner: other, rings } of shapes) {
      const b = other.box;
      if (other === owner || right < b[0] || left > b[1] || bottom < b[2] || top > b[3]) continue;
      // Its line enters and leaves the other water by turns.
      const crossings = [];
      for (const ring of rings)
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const [cx, cz] = ring[j],
            [ex, ez] = ring[i];
          const c = dx * (cz - z) - dz * (cx - x),
            e = dx * (ez - z) - dz * (ex - x);
          if (c > 0 === e > 0) continue;
          const k = c / (c - e);
          crossings.push(((cx + k * (ex - cx) - x) * dx + (cz + k * (ez - cz) - z) * dz) / (l * l));
        }
      crossings.sort((m, n) => m - n);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const from = Math.max(0, crossings[i]),
          to = Math.min(1, crossings[i + 1]);
        if (to > from) out.push([from, to]);
      }
    }
    return out.sort((m, n) => m[0] - n[0]);
  };
}

/**
 * The real shores of a ring, as chains of edges [p, q]. The joints with other water go to `joints`,
 * as rings across the gap that rounding may leave there.
 */
function shoresOf(ring, cuts, joints) {
  const chains = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!l) return;
    const at = (t) => (t === 0 ? p : t === 1 ? q : [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    const keep = (from, to) => {
      // Next to a cut, a slanting bank leaves a stub of about the reach.
      if ((to - from) * l <= 2 * REACH && (from > 0 || to < 1)) return;
      const edge = [at(from), at(to)],
        chain = chains.at(-1);
      if (chain?.at(-1)[1] === edge[0]) chain.push(edge);
      else chains.push([edge]);
    };
    let t = 0;
    for (const [from, to] of cuts(p, q)) {
      const [x, z] = [((q[1] - p[1]) / l) * REACH, ((p[0] - q[0]) / l) * REACH],
        [a, b] = [at(from), at(to)];
      joints.push([b, a, [a[0] + x, a[1] + z], [b[0] + x, b[1] + z]]);
      if (from > t) keep(t, from);
      t = Math.max(t, to);
    }
    if (t < 1) keep(t, 1);
  });
  // The ring may start in the middle of a shore.
  if (chains.length > 1 && chains.at(-1).at(-1)[1] === chains[0][0][0])
    chains[0].unshift(...chains.pop());
  return chains;
}

/**
 * Points along a chain every few metres: [x, z, nx, nz, wander]. The normal points
 * to the left of the way, which is the water side of a ring.
 */
function sample(edges, unit) {
  const closed = edges.length > 2 && edges.at(-1)[1] === edges[0][0];
  const normals = edges.map(([p, q]) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(p[1] - q[1]) / l, (q[0] - p[0]) / l, l];
  });
  const points = [];
  const add = (x, z, [ax, az], [bx, bz]) => {
    const l = Math.hypot(ax + bx, az + bz);
    points.push([x, z, ...(l > 0.1 ? [(ax + bx) / l, (az + bz) / l] : [bx, bz]), wander(x, z)]);
  };
  edges.forEach(([p, q], i) => {
    const n = normals[i],
      count = Math.ceil((n[2] * unit) / STEP);
    add(...p, normals[i - 1] ?? (closed ? normals.at(-1) : n), n);
    for (let k = 1; k < count; k++)
      add(p[0] + ((q[0] - p[0]) * k) / count, p[1] + ((q[1] - p[1]) * k) / count, n, n);
  });
  if (!closed) add(...edges.at(-1)[1], normals.at(-1), normals.at(-1));
  return { points, closed };
}

/**
 * A shore without the mouths of `streams`, as chains like those of sample(). A line of sand
 * across a mouth would bar the water that flows in.
 */
function openShore(shore, streams, unit) {
  const { points, closed } = shore,
    way = closed ? [...points, points[0]] : points,
    mouths = [];
  let all = 0; // metres
  for (let i = 1; i < way.length; i++) {
    const [[a, b], [c, d]] = [way[i - 1], way[i]],
      [x, z] = [c - a, d - b],
      l = Math.hypot(x, z) * unit;
    for (const { p, w, box } of l ? streams : []) {
      if (Math.max(a, c) < box[0] || Math.min(a, c) > box[1] || Math.max(b, d) < box[2] || Math.min(b, d) > box[3]) continue;
      for (let k = 1; k < p.length; k++) {
        const [u, v] = [p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]],
          cross = x * v - z * u;
        if (!cross) continue;
        const [e, f] = [p[k - 1][0] - a, p[k - 1][1] - b],
          t = (e * v - f * u) / cross,
          s = (e * z - f * x) / cross;
        if (t < 0 || t > 1 || s < 0 || s > 1) continue;
        // A stream that comes in at a slant has a wider mouth.
        const half = w / 2 / Math.max(0.3, Math.abs(cross) / Math.hypot(x, z) / Math.hypot(u, v));
        mouths.push([all + t * l - half, all + t * l + half]);
      }
    }
    all += l;
  }
  if (!mouths.length) return [shore];
  if (closed) mouths.push(...mouths.flatMap(([from, to]) => [[from - all, to - all], [from + all, to + all]]));
  mouths.sort((p, q) => p[0] - q[0]);
  const chains = [];
  /** The shore between two distances from its start. */
  function keep(from, to) {
    const chain = [];
    let start = 0;
    for (let i = 1; i < way.length; i++) {
      const [p, q] = [way[i - 1], way[i]],
        l = Math.hypot(q[0] - p[0], q[1] - p[1]) * unit,
        at = (d) => [0, 1].map((n) => p[n] + ((q[n] - p[n]) * (d - start)) / l).concat(p.slice(2));
      if (l && start < to && start + l > from) {
        if (!chain.length) chain.push(at(Math.max(from, start)));
        chain.push(at(Math.min(to, start + l)));
      }
      start += l;
    }
    if (chain.length) chains.push({ points: chain, closed: false });
  }
  let done = 0;
  for (const [from, to] of mouths) {
    if (from > done) keep(done, Math.min(from, all));
    done = Math.max(done, to);
    if (done >= all) break;
  }
  if (done < all) keep(done, all);
  return chains;
}

/**
 * Whether a place is on a road or within `extra` metres (up to CLEAR) of its edge.
 * All roads are sorted into blocks once, by their extent. The cells of a block, with
 * the single segments, follow when a place in it is first asked for.
 */
function roadFinder(roads, unit) {
  const name = (i, j) => i * 65536 + j;
  const cellOf = (n) => Math.floor(n / CELL),
    blockOf = (n) => Math.floor(cellOf(n) / BLOCK);
  const put = (map, key, item) => {
    const list = map.get(key);
    if (list) list.push(item);
    else map.set(key, [item]);
  };
  const nearby = new Map(),
    blocks = new Map();
  for (const { p, w, kind } of roads) {
    const path = kind === "path",
      half = (path ? 2.4 : w) / 2,
      grow = (half + CLEAR) / unit;
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const [x, z] of p) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, z);
      bottom = Math.max(bottom, z);
    }
    const road = { p, half, path, grow };
    for (let i = blockOf(left - grow); i <= blockOf(right + grow); i++)
      for (let j = blockOf(top - grow); j <= blockOf(bottom + grow); j++)
        put(nearby, name(i, j), road);
  }
  function cellsOf(column, row) {
    const cells = new Map(),
      west = column * BLOCK,
      north = row * BLOCK;
    for (const { p, half, path, grow } of nearby.get(name(column, row)) ?? [])
      for (let k = 1; k < p.length; k++) {
        const [a, b] = p[k - 1],
          [c, d] = p[k];
        const left = Math.max(west, cellOf(Math.min(a, c) - grow)),
          right = Math.min(west + BLOCK - 1, cellOf(Math.max(a, c) + grow)),
          top = Math.max(north, cellOf(Math.min(b, d) - grow)),
          bottom = Math.min(north + BLOCK - 1, cellOf(Math.max(b, d) + grow));
        if (left > right || top > bottom) continue;
        const segment = [a, b, c - a, d - b, half, path];
        for (let i = left; i <= right; i++)
          for (let j = top; j <= bottom; j++) put(cells, name(i, j), segment);
      }
    return cells;
  }
  return function onRoad(x, z, extra, paths) {
    const column = blockOf(x),
      row = blockOf(z),
      key = name(column, row);
    let cells = blocks.get(key);
    if (!cells) blocks.set(key, (cells = cellsOf(column, row)));
    const list = cells.get(name(cellOf(x), cellOf(z))) ?? [];
    return list.some(([a, b, dx, dz, half, path]) => {
      if (path && !paths) return false;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - a - t * dx, z - b - t * dz) < (half + extra) / unit;
    });
  };
}

/**
 * Finds whether anything of `lines`, made by sample(), lies less than `reach` metres (up to 20)
 * from a place.
 */
function closeTo(lines, unit) {
  const size = 20 / unit,
    cells = new Map(),
    name = (i, j) => i * 65536 + j;
  for (const { points, closed } of lines)
    for (let i = closed ? 0 : 1; i < points.length; i++) {
      const [a, b] = points.at(i - 1),
        [c, d] = points[i];
      for (let u = Math.floor(Math.min(a, c) / size); u <= Math.floor(Math.max(a, c) / size); u++)
        for (let v = Math.floor(Math.min(b, d) / size); v <= Math.floor(Math.max(b, d) / size); v++) {
          const list = cells.get(name(u, v));
          if (list) list.push(a, b, c - a, d - b);
          else cells.set(name(u, v), [a, b, c - a, d - b]);
        }
    }
  return (x, z, reach) => {
    const r = reach / unit;
    for (let u = Math.floor((x - r) / size); u <= Math.floor((x + r) / size); u++)
      for (let v = Math.floor((z - r) / size); v <= Math.floor((z + r) / size); v++) {
        const list = cells.get(name(u, v)) ?? [];
        for (let i = 0; i < list.length; i += 4) {
          const dx = x - list[i],
            dz = z - list[i + 1],
            [ex, ez] = [list[i + 2], list[i + 3]],
            t = Math.max(0, Math.min(1, (dx * ex + dz * ez) / (ex * ex + ez * ez || 1)));
          if ((dx - t * ex) ** 2 + (dz - t * ez) ** 2 < r * r) return true;
        }
      }
    return false;
  };
}

/**
 * A line beside another one, `off(wander)` metres to its left, in pieces [x, z, x, z]. By `isNear`
 * of closeTo() it comes no nearer to any line than to its own. So the lines beside two shores end
 * where they meet, also if those are of different waters. It is interrupted where it is not
 * `open(x, z, u, v)`, at (u, v) beside (x, z).
 */
function beside({ points, closed }, off, unit, isNear, open = () => true) {
  const out = [];
  const places = points.map(([x, z, nx, nz, n]) => {
    const far = off(n) / unit,
      [u, v] = [x + nx * far, z + nz * far];
    return { x, z, u, v, far, free: !isNear(u, v, Math.abs(far) * unit - SLIP), open: open(x, z, u, v) };
  });
  places.forEach((q, i) => {
    const p = i || closed ? places.at(i - 1) : q;
    if (!p.open || !q.open || !(p.free || q.free)) return;
    if (p.free && q.free) return out.push([p.u, p.v, q.u, q.v]);
    // From the free end along this edge, as far as it goes.
    const [dx, dz] = [q.x - p.x, q.z - p.z],
      l = Math.hypot(dx, dz) || 1;
    let [free, near] = p.free ? [0, 1] : [1, 0],
      end = p.free ? [p.u, p.v] : [q.u, q.v];
    for (let k = 0; k < 6; k++) {
      const t = (free + near) / 2,
        far = p.far + t * (q.far - p.far),
        at = [p.x + t * dx - (far * dz) / l, p.z + t * dz + (far * dx) / l];
      if (isNear(...at, Math.abs(far) * unit - 0.1)) near = t;
      else [free, end] = [t, at];
    }
    out.push(p.free ? [p.u, p.v, ...end] : [...end, q.u, q.v]);
  });
  return out;
}

/**
 * Embankments `edge` metres off the line, in pieces [x, z, x, z] by tone, with the
 * crest on its own. They stop where the ground is blocked and where the line itself is `hidden`.
 */
function slopesAlong(line, sides, edge, unit, isNear, blocked, hidden = () => false) {
  const tones = slopeTones.map(() => []),
    crest = [],
    open = (x, z, u, v) => !hidden(x, z) && !blocked(u, v);
  for (const side of sides) {
    const at = (metres) => beside(line, (n) => side * (edge + metres + 1.5 * n), unit, isNear, open);
    for (const piece of at((FOOT + CREST) / 2)) {
      const [a, b, c, d] = piece;
      tones[side * ((b - d) * SUN[0] + (c - a) * SUN[1]) > 0 ? 0 : 1].push(piece);
    }
    crest.push(...at(CREST));
  }
  return { tones, crest };
}

/** Patches of grass between the shore and the embankment: [x, z, long, wide, angle, tone]. */
function meadowAlong({ points }, sides, edge, unit, blocked) {
  const out = [];
  for (const [x, z, nx, nz] of points)
    for (const side of sides) {
      const a = hash(x + side * 3.1, z),
        b = hash(z, x - side * 1.3);
      if (a > 0.5) continue;
      const off = (side * (edge + 4 + 6 * b)) / unit;
      const u = x + nx * off,
        v = z + nz * off;
      if (blocked(u, v)) continue;
      const tone = Math.floor(a * 40) % 5 < 3 ? 0 : 1;
      out.push([u, v, (2.5 + 7 * a) / unit, (0.9 + 0.9 * b) / unit, Math.atan2(-nx, nz), tone]);
    }
  return out;
}

/** The edge of the shelf a few metres into the water: [x, z, x, z]. In a narrow river two of them would look like lanes. */
const littoralAlong = (line, unit, isNear) =>
  beside(line, (n) => 6 + 2 * n, unit, isNear, (x, z, u, v) => {
    const far = 30 / unit / Math.hypot(u - x, v - z);
    return [14, 22, 30].every((m) => !isNear(x + (far * m * (u - x)) / 30, z + (far * m * (v - z)) / 30, 5));
  });

/** Boulders on the land side, where no reeds gather: [x, z, radius]. */
function rocksAlong({ points }, unit, blocked) {
  const out = [];
  for (const [x, z, nx, nz] of points) {
    const a = hash(x * 1.9, z + 7.3),
      b = hash(z, x + 2.1);
    if (a < 0.72 || patches(x - 0.7, z) > 0.3) continue;
    const r = 0.7 + 1.1 * b,
      off = (r + 2 * hash(x + 5.7, z)) / unit;
    const u = x - nx * off,
      v = z - nz * off;
    if (!blocked(u, v)) out.push([u, v, r / unit]);
  }
  return out;
}

/** Shores whose bank stands between the sun and the water: [x, z, x, z]. */
function castAlong({ points, closed }) {
  const out = [];
  for (let i = closed ? 0 : 1; i < points.length; i++) {
    const p = points.at(i - 1),
      q = points[i];
    if (q[2] * SUN[0] + q[3] * SUN[1] < -0.3) out.push([p[0], p[1], q[0], q[1]]);
  }
  return out;
}

// Share of the bank without plants, the metres from the water where they begin and over which they
// thin out, and their radius. Along a small stream only reeds stand, at the water itself.
const MARGIN = { bare: 0.3, from: 1, wide: 6.5, size: 1 },
  BROOK = { bare: -0.25, from: 0.5, wide: 2.8, size: 0.62, only: true };
/** Clumps of reeds and shrubs from `edge` metres off the line: [x, z, radius, tone]. */
function plantsAlong({ points }, sides, edge, unit, blocked, { bare, from, wide, size, only } = MARGIN) {
  const out = [];
  for (const [x, z, nx, nz] of points)
    for (const side of sides) {
      const thick = patches(x + side * 0.7, z) - bare;
      if (thick <= 0) continue;
      const count = 1 + Math.floor(thick * 4 + hash(x, z + side));
      for (let i = 0; i < count; i++) {
        const a = hash(x + i * 1.7, z + side),
          b = hash(z - i * 2.3, x + side),
          c = hash(x - z, i + side);
        const off = (side * (edge + from + wide * a * a)) / unit,
          along = ((b - 0.5) * 11) / unit;
        const u = x + nx * off + nz * along,
          v = z + nz * off - nx * along;
        if (blocked(u, v)) continue;
        const radius = (size * (1 + 1.9 * c * (1.2 - a))) / unit;
        const own = Math.floor(b * 97 + i);
        out.push([u, v, radius, only ? 1 + (own % (reeds.length - 1)) : own % reeds.length]);
      }
    }
  return out;
}

/** Deeper hollows some way off the shore: [x, z, long, wide, angle]. */
function poolsAlong({ points }, unit) {
  const out = [];
  for (let i = 1; i < points.length; i += 3) {
    const [x, z, nx, nz] = points[i];
    if (patches(z, x) < 0.3) continue;
    const off = (18 + 16 * hash(x, z)) / unit,
      size = (11 + 11 * hash(z, x)) / unit;
    out.push([x + nx * off, z + nz * off, size * 1.7, size * 0.62, Math.atan2(-nx, nz)]);
  }
  return out;
}

/** An object whose values are each worked out when first read, and then kept. */
function lazily(makers) {
  const out = {};
  for (const [key, make] of Object.entries(makers))
    Object.defineProperty(out, key, {
      configurable: true,
      enumerable: true,
      get() {
        const value = make();
        Object.defineProperty(out, key, { value, enumerable: true });
        return value;
      },
    });
  return out;
}

/** The pieces of a shore that have a bank: along a quay the ground is paved up to its wall. */
function banked(shore, quays, unit) {
  const lines = quays.flatMap(({ p }) => p.slice(1).map((q, i) => [p[i], q]));
  if (!lines.length) return [shore];
  const walled = ([x, z]) => lines.some(([[a, b], [c, d]]) => {
    const [u, v] = [c - a, d - b],
      t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)));
    return Math.hypot(x - a - t * u, z - b - t * v) * unit < 1.5;
  });
  const { points, closed } = shore,
    first = points.findIndex(walled);
  if (first < 0) return [shore];
  const way = closed ? [...points.slice(first), ...points.slice(0, first)] : points,
    pieces = [[]];
  for (const q of way) walled(q) ? pieces.at(-1).length && pieces.push([]) : pieces.at(-1).push(q);
  return pieces.filter((own) => own.length > 1).map((own) => ({ points: own, closed: false }));
}

function survey(map, unit, bounds) {
  // Outer rings one way and islands the other: the water is always to the left.
  const turned = ({ rings }) => rings.map((r, i) => (signedArea(r) > 0 === !i ? r : [...r].reverse())),
    shapes = map.areas.filter((a) => a.kind === "water").map((owner) => ({ owner, rings: turned(owner) }));
  const beaches = map.areas.filter((a) => a.kind === "sand").map((a) => ({ box: a.box, rings: turned(a) })),
    bare = [...map.areas.filter((a) => a.kind === "pitch" || a.kind === "playground"), ...beaches];
  const within = (list, x, z) =>
    list.some(
      ({ box, rings }) =>
        x > box[0] && x < box[1] && z > box[2] && z < box[3] && inRing(rings[0], x, z),
    );
  const blocked = (x, z) => within(bare, x, z);
  // A field is tilled down to the bank, and a wood grows there. An embankment would run across them.
  const fields = map.areas.filter((a) => a.kind === "farmland" || a.kind === "wood");
  // The overview has no plants or slopes and does without the index of the roads.
  let finder;
  const onRoad = (...place) => (finder ??= roadFinder(map.roads ?? [], unit))(...place);
  const noPlants = (x, z) => blocked(x, z) || onRoad(x, z, CLEAR, true);
  // Paths often follow a crest, so only streets interrupt it.
  const noSlope = (x, z) => blocked(x, z) || within(fields, x, z) || onRoad(x, z, 1.5, false),
    noMeadow = (x, z) => noPlants(x, z) || within(fields, x, z);
  const wet = (x, z) =>
    shapes.some(
      ({ owner: { box }, rings }) =>
        x > box[0] && x < box[1] && z > box[2] && z < box[3] &&
        rings.reduce((odd, ring) => odd !== inRing(ring, x, z), false),
    );
  const isLong = ({ points, closed }) =>
    !closed ||
    points.reduce((sum, [x, z], i) => {
      const [a, b] = points.at(i - 1);
      return sum + Math.hypot(x - a, z - b);
    }, 0) * unit >= LEAST_SHORE;
  const cuts = seamFinder(shapes, bounds);
  let shoreFinder, courseFinder;
  const nearShore = (...place) => (shoreFinder ??= closeTo([...areas.values()].flatMap((a) => a.shores), unit))(...place),
    nearCourse = (...place) => (courseFinder ??= closeTo([...streams.values()].map((s) => s.course), unit))(...place);
  const areas = new Map(),
    streams = new Map(),
    flowing = map.streams.filter((s) => s.w > 3 && s.p.length > 1);
  for (const { owner, rings } of shapes) {
    const joints = [];
    const water = lazily({
      rings: () => rings,
      shores: () => rings.flatMap((ring) =>
        shoresOf(ring, (p, q) => cuts(owner, p, q), joints).map((edges) => sample(edges, unit)),
      ),
      joints: () => water.shores && joints,
      banked: () => water.shores.flatMap((s) => banked(s, map.quays ?? [], unit)),
      open: () => water.shores.flatMap((s) => openShore(s, flowing, unit)),
      long: () => water.shores.filter(isLong),
      plants: () => water.shores.flatMap((s) => plantsAlong(s, [-1], 0, unit, noPlants)),
      meadow: () => water.shores.flatMap((s) => meadowAlong(s, [-1], 0, unit, noMeadow)),
      slopes: () => water.long.map((s) => slopesAlong(s, [-1], 0, unit, nearShore, noSlope)),
      littoral: () => water.long.flatMap((s) => littoralAlong(s, unit, nearShore)),
      // The bank of a river is a slope, on which painted boulders would be drawn out into smears.
      rocks: () => (flowing.some(({ w, p }) => w > 6 && inRing(rings[0], ...p[p.length >> 1])) ? [] : water.long.flatMap((s) => rocksAlong(s, unit, noPlants))),
      cast: () => water.shores.flatMap(castAlong),
      pools: () => water.shores.flatMap((s) => poolsAlong(s, unit)),
    });
    areas.set(owner, water);
  }
  for (const s of flowing) {
    // Small streams keep a low grassy margin. A line inside mapped water has no banks.
    const river = s.w > 6,
      sides = [-1, 1],
      edge = s.w / 2;
    const stream = lazily({
      course: () => sample(s.p.slice(1).map((q, i) => [s.p[i], q]), unit),
      plants: () => plantsAlong(stream.course, sides, edge, unit, noPlants, river ? MARGIN : BROOK),
      meadow: () => (river ? meadowAlong(stream.course, sides, edge, unit, noMeadow) : []),
      slopes: () => (river ? [slopesAlong(stream.course, sides, edge, unit, nearCourse, noSlope, wet)] : []),
    });
    streams.set(s, stream);
  }
  return { areas, streams, beaches };
}
const surveys = new WeakMap();
/**
 * Shores, plants and pools of a map. `bounds` is that of the model. Each water works out
 * each of its parts once, when first read, so the overview never pays for the details.
 */
export function surveyWater(map, unit, bounds) {
  if (!surveys.has(map)) surveys.set(map, survey(map, unit, bounds));
  return surveys.get(map);
}

/** The clumps on the banks within `rect`, as [x, z, radius, tone]: 0 is a shrub, the others are reeds. */
export function bankPlants(map, { unit, bounds, rect: [x0, z0, w, d] }) {
  const { areas, streams } = surveyWater(map, unit, bounds),
    out = [];
  const add = (item, own) => {
    const [a, b, c, e] = item.box;
    if (a > x0 + w || b < x0 || c > z0 + d || e < z0) return;
    for (const plant of own.plants)
      if (plant[0] >= x0 && plant[0] < x0 + w && plant[1] >= z0 && plant[1] < z0 + d) out.push(plant);
  };
  areas.forEach((own, area) => add(area, own));
  streams.forEach((own, stream) => add(stream, own));
  return out;
}

/** Paint the grass on both sides of the `streams`, over the yards beside them. */
export function paintBanks(ctx, streams, [x, z, w, d], unit) {
  const near = streams.filter(({ box: b }) => !b || (b[0] < x + w && b[1] > x && b[2] < z + d && b[3] > z));
  if (!near.length) return;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "butt";
  bankTones.forEach((tone, i) => {
    ctx.strokeStyle = tone;
    for (const { p, w: wide } of near) {
      ctx.beginPath();
      p.forEach((q, k) => (k ? ctx.lineTo(...q) : ctx.moveTo(...q)));
      const ditch = wide < DITCH[0];
      ctx.lineWidth = (wide + 2 * (ditch ? DITCH[1] - i * 0.7 : BANK - i * 0.35 - (i > 1 ? 1.4 : 0))) / unit;
      ctx.stroke();
    }
  });
  ctx.restore();
}

/**
 * Paint the visible water `areas` and `streams` of `map` with their banks. `ctx` is
 * scaled to map units, `scale` is its pixels per unit and `rect` the painted
 * [x, z, w, d]. Roads, paths and bridges belong on top.
 */
export function paintWater(ctx, map, { areas, streams, rect, scale, unit, bounds, detailed }) {
  if (!areas.length && !streams.length) return;
  const known = surveyWater(map, unit, bounds);
  const waters = areas.map((a) => known.areas.get(a));
  const shores = waters.flatMap((a) => a.shores);
  const wide = [15, 6]
    .map((w) => [w, streams.filter((s) => s.w === w && known.streams.has(s))])
    .filter(([, list]) => list.length);
  const pixels = (metres) => (metres / unit) * scale;

  ctx.save();
  // One path for each tone, so that neighbours do not add up where they overlap.
  function stroke(lines, push, metres, color, alpha, least = 0) {
    ctx.beginPath();
    for (const { points, closed } of lines) {
      points.forEach(([x, z, nx, nz, n], i) => {
        const o = (push * n) / unit;
        if (i) ctx.lineTo(x + nx * o, z + nz * o);
        else ctx.moveTo(x + nx * o, z + nz * o);
      });
      if (closed) ctx.closePath();
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(metres / unit, least / scale);
    ctx.stroke();
  }
  const [x0, z0, w, d] = rect;
  const near = (x, z, margin) =>
    x > x0 - margin && x < x0 + w + margin && z > z0 - margin && z < z0 + d + margin;
  // Pieces of lines that reach the painted rectangle, as one path.
  function dashes(list, metres, color, alpha) {
    const margin = (30 + metres) / unit; // more than half of any piece
    const seen = list.filter(([a, b, c, e]) => near((a + c) / 2, (b + e) / 2, margin));
    if (!seen.length) return;
    ctx.beginPath();
    for (const [a, b, c, e] of seen) {
      ctx.moveTo(a, b);
      ctx.lineTo(c, e);
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = metres / unit;
    ctx.stroke();
  }
  function traceWater() {
    ctx.beginPath();
    // With the joints, which are as wide as a gap between two tiles may be.
    for (const { rings, joints } of waters)
      for (const ring of [...rings, ...joints]) {
        ring.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
        ctx.closePath();
      }
  }

  const sands = shores.length ? known.beaches.filter(({ box: b }) => b[0] < x0 + w && b[1] > x0 && b[2] < z0 + d && b[3] > z0) : [];
  const trace = (rings) => {
    for (const ring of rings) {
      ring.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
      ctx.closePath();
    }
  };
  if (sands.length) {
    // On all of the sand, whose areas may overlap and run the same way round.
    ctx.save();
    ctx.beginPath();
    trace(sands.flatMap(({ rings }) => rings));
    ctx.clip();
    for (const [half, push, color, alpha] of beachLayers) if (pixels(half) >= 0.6) stroke(shores, push, half * 2, color, alpha);
    ctx.restore();
    // The rest keeps off each of them.
    ctx.save();
    for (const { rings } of sands) {
      ctx.beginPath();
      ctx.rect(x0 - 1, z0 - 1, w + 2, d + 2);
      trace(rings);
      ctx.clip("evenodd");
    }
  }
  for (const [half, push, color, alpha] of bankLayers) {
    if (pixels(half) < 0.6) continue;
    if (shores.length) stroke(waters.flatMap((a) => a.banked), push, half * 2, color, alpha);
    // Streams have narrower margins than rivers, so the wide coats are left out.
    for (const [w, list] of wide)
      if (half < w) stroke(
        list.map((s) => known.streams.get(s).course),
        push * 0.6, w + half * 1.2, color, alpha,
      );
  }
  if (sands.length) ctx.restore();
  if (detailed) {
    const lands = [...waters, ...wide.flatMap(([, list]) => list.map((s) => known.streams.get(s)))];
    const slopes = lands.flatMap((l) => l.slopes);
    slopeTones.forEach(([color, alpha], i) =>
      dashes(slopes.flatMap((s) => s.tones[i]), CREST - FOOT, color, alpha));
    dashes(slopes.flatMap((s) => s.crest), 1.8, ...crestTone);
    meadowTones.forEach(([color, alpha], tone) => {
      const list = lands.flatMap((l) => l.meadow.filter((m) => m[5] === tone && near(m[0], m[1], m[2])));
      if (!list.length) return;
      ctx.beginPath();
      for (const [x, z, long, across, angle] of list) {
        ctx.moveTo(x + Math.cos(angle) * long, z + Math.sin(angle) * long);
        ctx.ellipse(x, z, long, across, angle, 0, 7);
      }
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.fill();
    });
    const tufts = reeds.map(() => []);
    for (const { plants } of lands)
      for (const plant of plants)
        // Twice the radius leaves room for the shade.
        if (near(plant[0], plant[1], plant[2] * 2 + 2 / unit)) tufts[plant[3]].push(plant);
    const rocks = waters.flatMap((a) => a.rocks.filter(([x, z, r]) => near(x, z, r * 2 + 2 / unit)));
    const clumps = [...tufts.flat(), ...rocks]; // one path shades both
    if (clumps.length) {
      ctx.beginPath();
      for (const [x, z, r] of clumps) {
        const u = x - SUN[0] * r * 0.7,
          v = z - SUN[1] * r * 0.7;
        ctx.moveTo(u + r, v);
        ctx.arc(u, v, r, 0, 7);
      }
      [ctx.fillStyle, ctx.globalAlpha] = reedShade;
      ctx.fill();
    }
    tufts.forEach((list, tone) => {
      if (!list.length) return;
      ctx.beginPath();
      for (const [x, z, r] of list) {
        ctx.moveTo(x + r, z);
        ctx.arc(x, z, r, 0, 7);
      }
      [ctx.fillStyle, ctx.globalAlpha] = reeds[tone];
      ctx.fill();
    });
    for (const [tone, small] of rocks.length ? [[rockTone, 1], [rockTop, 0.62]] : []) {
      ctx.beginPath();
      for (const rock of rocks) {
        boulder(rock, small).forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
        ctx.closePath();
      }
      [ctx.fillStyle, ctx.globalAlpha] = tone;
      ctx.fill();
    }
  }

  // Streams keep their mapped line. Only the darker middle meanders.
  const drains = detailed ? streams.filter((s) => s.w <= 3) : [];
  for (const [w, list] of [...wide, [3, drains]]) {
    if (!list.length) continue;
    ctx.beginPath();
    for (const { p } of list)
      p.forEach(([x, z], i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#5aa5a0";
    ctx.lineWidth = Math.max(w / unit, (w > 6 ? 2 : 1) / scale);
    ctx.stroke();
    if (w > 3 && pixels(w * 0.5) >= 1) {
      const courses = list.map((s) => known.streams.get(s).course);
      if (w > 6) stroke(courses, w * 0.1, w * 0.72, waterTones.mid, 0.5);
      stroke(courses, w * 0.14, w * 0.42, waterTones.deep, 0.6);
    }
  }

  if (waters.length) {
    traceWater();
    ctx.globalAlpha = 1;
    ctx.fillStyle = waterTones.deep;
    ctx.fill("nonzero");
    ctx.clip("nonzero");
    const pools = waters.flatMap((a) => a.pools);
    depthLayers.forEach(([half, push, alpha, tone], i) => {
      // Pools lie below the shallows, which cover them near a shore.
      if (i === depthLayers.findIndex((l) => l[3] === waterTones.shallow) && pools.length)
        for (const [size, strength] of poolLayers) {
          ctx.beginPath();
          for (const [x, z, long, across, angle] of pools) {
            ctx.moveTo(x + Math.cos(angle) * long * size, z + Math.sin(angle) * long * size);
            ctx.ellipse(x, z, long * size, across * size, angle, 0, 7);
          }
          ctx.fillStyle = waterTones.pool;
          ctx.globalAlpha = strength;
          ctx.fill();
        }
      if (shores.length && pixels(half) >= 0.6)
        stroke(shores, push, half * 2, tone, alpha);
    });
    // On the overview too, so that the shelf stays when a close-up is swapped in.
    dashes(waters.flatMap((a) => a.littoral), ...littoral);
    if (detailed) dashes(waters.flatMap((a) => a.cast), 4.4, "#1f5f68", 0.2);
  }
  ctx.restore();
  if (!shores.length || pixels(rim[0]) < 0.6) return;
  ctx.save();
  stroke(waters.flatMap((a) => a.open), 0, ...rim);
  ctx.restore();
}
