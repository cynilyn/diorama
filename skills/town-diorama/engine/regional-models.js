import * as T from "three";
import { PETAL } from "./petals.js";
import { indexBoxes } from "./box-index.js";
import { settle, together } from "./model-life.js";
import { pavementTone, ROAD } from "./road-paint.js";
import { FINISH } from "./roof-finish.js";
import { PAVED } from "./sidewalk-finish.js";
import { sites as regionalSites, standsFor } from "./town-sites.js";

/**
 * The places of a region are modelled for the regional map only. x, z, size, lift and box are in map
 * units, az and el in radians, and draw(b) works in metres around x, z.
 * b.at(x, z) returns a builder around another point of the map, whose parts stand
 * on the ground there. `preserve` keeps the buildings and trees inside the box, and
 * focusX and focusZ aim the shortcut at another point than x, z. A site with a `lot`,
 * a convex outline on the map, replaces just the buildings that reach into it; the
 * others replace those centred in their box. `scale` says how much smaller than life
 * draw(b) makes its parts, and `clearance` how far it stands above the highest ground. `lamps` are points [x, z] in metres
 * around x, z where a lamp lights the ground by night.
 *
 * b.roof(x, y, z, width, height, depth, color, { top: [width, depth], yaw, detail, lit, tiled }) is a box
 * whose top has a size of its own: [width, 0] is a gable, [0, 0] a pyramid. `tiled` lays rows of tiles on its slopes,
 * and "giwa" the round ones of old houses, but neither on the upright
 * walls of a gable, nor on what is as steep as a spire, nor on what is `lit`.
 * b.cylinder(x, y, z, top, bottom, height, color, segments, detail, lit, tiled, turn) has two radii. Up to 8 segments give flat
 * faces: 8 of them, `tiled`, are the roof of a pavilion. More have no tiles, nor has what is `lit`. Its first corner looks
 * south, or `turn` radians from there towards the east.
 * b.ridge([[x, y, z], …], width, height, color, detail) is a bar that follows points up and down, as the ridge of a roof does.
 * b.beam(x, y, z, width, height, depth, color, yaw) is a box that spans an opening. A box that starts lower
 * than a metre goes on down to the ground, and would close it.
 *
 * b.paving(x, y, z, width, height, depth, yaw) is a box whose top has the pavers of the footways, to go on from one.
 *
 * b.tree(x, y, z, r), b.shrub(x, y, z, r, tall), b.person(x, y, z, turn, size),
 * b.seated(x, y, z, turn) and b.car(x, y, z, turn, size) put plants, people and cars on `y`. They are those of the
 * region's own streets, see model-life.js, and come back in `life`.
 */
export { regionalSites };
/** The points of the map below the lamps of `sites`. */
export const siteLamps = (sites, unit) => sites.flatMap(({ x, z, lamps = [] }) => lamps.map(([dx, dz]) => [x + dx / unit, z + dz / unit]));

const METRES = 150; // per unit
const VERTICAL = 1.65 / METRES;
// Visible width in units below which the full model shows, and above which the
// simple one returns. The gap keeps it from flickering while the view eases.
const NEAR = 26,
  FAR = 30;
const VISIBLE = 2.5; // metres; anything thinner is below a pixel from afar
const GROUNDED = 1; // metres; parts that start lower than this stand on the ground
const WALL = 3; // metres that a part is high and wide at least to shade the ground
const HEADROOM = 4; // metres; a shelter fits below parts that start higher
const CLEARING = 11; // metres around an entrance that trees stay out of
const STONE = 0xcfc6b2;
// Codes of the `facade` attribute, see buildingMaterial() in region.js.
const PLAIN = -1,
  LIT = -3;

const within = ([x0, x1, z0, z1], x, z, margin = 0) =>
  x > x0 - margin && x < x1 + margin && z > z0 - margin && z < z1 + margin;

const grown = ([x0, x1, z0, z1], by) => [x0 - by, x1 + by, z0 - by, z1 + by];

/** Centre of the area of an outline. */
function centroid(p) {
  const [ox, oz] = p[0];
  let area = 0,
    x = 0,
    z = 0;
  p.forEach(([a, b], i) => {
    const [c, d] = p[(i + 1) % p.length];
    const cross = (a - ox) * (d - oz) - (c - ox) * (b - oz);
    area += cross;
    x += (a + c - 2 * ox) * cross;
    z += (b + d - 2 * oz) * cross;
  });
  return area ? [ox + x / area / 3, oz + z / area / 3] : [ox, oz];
}

/** Area of an outline; the sign tells which way round it runs. */
function areaOf(p) {
  const [ox, oz] = p[0];
  return p.reduce((sum, [a, b], i) => {
    const [c, d] = p[(i + 1) % p.length];
    return sum + ((a - ox) * (d - oz) - (c - ox) * (b - oz)) / 2;
  }, 0);
}

const TOUCH = 1e-6; // square units, 0.02 m²; neighbours may share an edge
/** Whether an outline and a convex lot share any area, wherever their corners are. */
function overlaps(p, lot) {
  const turn = Math.sign(areaOf(lot));
  let rest = p;
  // Cut off what lies beyond each side of the lot in turn.
  for (let i = 0; i < lot.length; i++) {
    const [ax, az] = lot[i],
      [bx, bz] = lot[(i + 1) % lot.length];
    const depth = ([x, z]) => turn * ((bx - ax) * (z - az) - (bz - az) * (x - ax));
    const kept = [];
    rest.forEach((q, k) => {
      const r = rest[(k + 1) % rest.length];
      const d = depth(q),
        e = depth(r);
      if (d >= 0) kept.push(q);
      if (d >= 0 !== e >= 0) {
        const t = d / (d - e);
        kept.push([q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]);
      }
    });
    if (!kept.length) return false;
    rest = kept;
  }
  return Math.abs(areaOf(rest)) > TOUCH;
}

/**
 * Run draw(b) and keep what it asks for, still in local metres. Every part and sign
 * knows its place: the map point it is measured from, with a ground of its own.
 */
function record(site) {
  const parts = [],
    signs = [],
    life = [],
    builders = new Map();
  function at(x, z) {
    const key = x + ":" + z;
    if (!builders.has(key)) builders.set(key, builder({ x, z, base: 0 }));
    return builders.get(key);
  }
  const builder = (place) => ({
    at,
    box(x, y, z, width, height, depth, color, yaw = 0, detail = false, lit = false) {
      const [low, high] = [y - height / 2, y + height / 2];
      parts.push({ place, x, z, width, depth, low, high, color, yaw, detail, lit });
    },
    beam(x, y, z, width, height, depth, color, yaw = 0) {
      parts.push({ place, x, z, width, depth, low: y - height / 2, high: y + height / 2, color, yaw, detail: false, lit: false, spans: true });
    },
    paving(x, y, z, width, height, depth, yaw = 0) {
      parts.push({ place, x, z, width, depth, low: y - height / 2, high: y + height / 2, color: pavementTone, yaw, detail: false, lit: false, paved: true });
    },
    roof(x, y, z, width, height, depth, color, { top = [width, 0], yaw = 0, detail = false, lit = false, tiled = false } = {}) {
      parts.push({ place, x, z, width, depth, low: y - height / 2, high: y + height / 2, color, yaw, detail, lit, taper: top, tiled });
    },
    cylinder(x, y, z, top, bottom, height, color, segments = 16, detail = false, lit = false, tiled = false, turn = 0) {
      const [low, high] = [y - height / 2, y + height / 2];
      const width = 2 * Math.max(top, bottom);
      parts.push({
        place, x, z, width, depth: width, low, high, color, yaw: 0, detail, lit, tiled: lit ? false : tiled,
        round: { top, bottom, segments: Math.max(3, Math.round(segments)), turn },
      });
    },
    ridge(points, width, height, color, detail = false) {
      points.slice(1).forEach((b, i) => {
        const a = points[i],
          [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        parts.push({
          place, x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, width: Math.hypot(dx, dz), depth: width,
          low: Math.min(a[1], b[1]), high: Math.max(a[1], b[1]) + height, color, yaw: Math.atan2(-dz, dx), detail, lit: false,
          bar: [a[1], b[1], height], spans: true,
        });
      });
    },
    sign(x, y, z, width, height, text, yaw = 0) {
      signs.push({ place, x, y, z, width, height, text: String(text), yaw });
    },
    ...Object.fromEntries(
      ["tree", "shrub", "person", "seated", "car"].map((kind) => [
        kind,
        (x, y, z, ...look) => life.push({ kind, place, x, y, z, look }),
      ]),
    ),
  });
  site.draw(at(site.x, site.z));
  return { parts, signs, life };
}

/** Whether a part's footprint, grown by `margin`, holds a local point. */
function covers({ x, z, width, depth, yaw, round }, px, pz, margin = 0) {
  const dx = px - x,
    dz = pz - z;
  if (round) return Math.hypot(dx, dz) < width / 2 + margin;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return (
    Math.abs(dx * c - dz * s) <= width / 2 + margin &&
    Math.abs(dx * s + dz * c) <= depth / 2 + margin
  );
}
/** Each place of a model: its extent in map units and its solid parts near the ground. */
function placesOf(parts) {
  const places = new Map();
  for (const part of parts) {
    const { place, x, z, width, depth, yaw } = part;
    if (!places.has(place))
      places.set(place, { place, box: [Infinity, -Infinity, Infinity, -Infinity], solid: [] });
    const { box, solid } = places.get(place);
    const c = Math.abs(Math.cos(yaw)),
      s = Math.abs(Math.sin(yaw));
    const hx = (width * c + depth * s) / 2,
      hz = (width * s + depth * c) / 2;
    box[0] = Math.min(box[0], place.x + (x - hx) / METRES);
    box[1] = Math.max(box[1], place.x + (x + hx) / METRES);
    box[2] = Math.min(box[2], place.z + (z - hz) / METRES);
    box[3] = Math.max(box[3], place.z + (z + hz) / METRES);
    if (!part.detail && part.low < HEADROOM) solid.push(part);
  }
  return [...places.values()];
}
/** The outline of a part on the map, in units. */
function outlineOf({ place, x, z, width, depth, yaw, round }) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    n = 10;
  const corners = round
    ? Array.from({ length: n }, (_, i) => [Math.cos((i * 2 * Math.PI) / n), Math.sin((i * 2 * Math.PI) / n)])
    : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  return corners.map(([a, b]) => {
    const [u, v] = [(a * width) / 2, (b * depth) / 2];
    return [place.x + (x + u * c + v * s) / METRES, place.z + (z - u * s + v * c) / METRES];
  });
}
/** Lowest and highest ground below a part, in units. */
function groundBelow({ place, x, z, width, depth, yaw }, ground) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const nu = Math.min(48, Math.max(1, Math.ceil(width / 12))),
    nv = Math.min(48, Math.max(1, Math.ceil(depth / 12)));
  let low = Infinity,
    high = -Infinity;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const u = (i / nu - 0.5) * width,
        v = (j / nv - 0.5) * depth;
      const y = ground(
        place.x + (x + u * c + v * s) / METRES,
        place.z + (z - u * s + v * c) / METRES,
      );
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  return [low, high];
}

const paints = new Map();
function paint(color) {
  if (!paints.has(color)) {
    const { r, g, b } = new T.Color(color);
    paints.set(color, [r, g, b].map((v) => Math.round(v * 65535)));
  }
  return paints.get(color);
}

/** Merges parts into one geometry in map coordinates. */
class Batch {
  position = [];
  normal = [];
  color = [];
  facade = [];
  paved = []; // the vertices with pavers
  tiled = []; // and those with tiles, as [vertex, finish]
  index = [];
  place = null; // of the part being added
  constructor(grounded) {
    this.grounded = grounded; // metres; higher parts get an underside
  }
  /** One vertex; the point is in local metres and the normal in map space. */
  push(x, y, z, nx, ny, nz, color, code) {
    const { place } = this;
    this.position.push(place.x + x / METRES, place.base + y * VERTICAL, place.z + z / METRES);
    this.normal.push(nx, ny, nz);
    this.color.push(...color);
    this.facade.push(0, 0, code);
    return this.position.length / 3 - 1;
  }
  quad(n) {
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  add(part, most = Infinity) {
    this.place = part.place;
    if (part.round) this.cylinder(part, most);
    else if (part.bar) this.bar(part);
    else this.box(part);
  }
  box({ x, z, width, depth, low, high, yaw, color, lit, paved, tiled, taper = [width, depth] }) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      a = width / 2,
      b = depth / 2,
      [ta, tb] = [taper[0] / 2, taper[1] / 2];
    // The slope of its sides as drawn, where heights are exaggerated.
    const rise = (high - low) * VERTICAL,
      lean = (run) => {
        const l = Math.hypot(rise, run / METRES) || 1;
        return [rise / l, run / METRES / l];
      },
      [ox, ux] = lean(a - ta),
      [oz, uz] = lean(b - tb);
    const ink = paint(color),
      code = lit === PETAL ? PETAL : lit ? LIT : PLAIN;
    // Corners run counterclockwise as seen from outside.
    const face = (nx, ny, nz, corners) => {
      const [first] = corners.map(([u, y, v]) =>
        this.push(
          x + u * c + v * s, y, z - u * s + v * c,
          nx * c + nz * s, ny, nz * c - nx * s,
          ink, code,
        ),
      );
      this.quad(first);
      // Metres along the eaves and down from the ridge, as roof-finish.js counts them.
      if (tiled && ny > 0.05 && ny < 0.999)
        corners.forEach(([u, y, v], i) => {
          this.facade.splice((first + i) * 3, 2, nz ? u : v, Math.hypot(nz ? b - tb : a - ta, high - low) * (y === high ? 0 : 1));
          this.tiled.push([first + i, FINISH[tiled] ?? FINISH.tiles]);
        });
    };
    face(0, uz, oz, [[-a, low, b], [a, low, b], [ta, high, tb], [-ta, high, tb]]);
    face(0, uz, -oz, [[a, low, -b], [-a, low, -b], [-ta, high, -tb], [ta, high, -tb]]);
    face(ox, ux, 0, [[a, low, b], [a, low, -b], [ta, high, -tb], [ta, high, tb]]);
    face(-ox, ux, 0, [[-a, low, -b], [-a, low, b], [-ta, high, tb], [-ta, high, -tb]]);
    if (ta * tb) face(0, 1, 0, [[-ta, high, tb], [ta, high, tb], [ta, high, -tb], [-ta, high, -tb]]);
    // Metres along the box and across it, as markPavement() counts them.
    if (paved && ta * tb)
      for (let n = this.position.length / 3 - 4; n < this.position.length / 3; n++) {
        const [u, v] = [this.position[n * 3] * METRES, this.position[n * 3 + 2] * METRES];
        this.facade.splice(n * 3, 3, u * c - v * s, v * c + u * s, ROAD);
        this.paved.push(n);
      }
    // Undersides are never seen, but raised parts need them to cast a shadow.
    if (low > this.grounded)
      face(0, -1, 0, [[-a, low, -b], [a, low, -b], [a, low, b], [-a, low, b]]);
  }
  /** A bar between two heights. */
  bar({ x, z, width, depth, yaw, color, bar: [from, to, tall] }) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      [a, b] = [width / 2, depth / 2],
      ink = paint(color),
      rise = (to - from) * VERTICAL * METRES,
      l = Math.hypot(rise, width) || 1;
    const face = (nx, ny, nz, corners) => {
      const [first] = corners.map(([u, y, v]) => this.push(x + u * c + v * s, y, z - u * s + v * c, nx * c + nz * s, ny, nz * c - nx * s, ink, PLAIN));
      this.quad(first);
    };
    face(0, 0, 1, [[-a, from, b], [a, to, b], [a, to + tall, b], [-a, from + tall, b]]);
    face(0, 0, -1, [[a, to, -b], [-a, from, -b], [-a, from + tall, -b], [a, to + tall, -b]]);
    face(1, 0, 0, [[a, to, b], [a, to, -b], [a, to + tall, -b], [a, to + tall, b]]);
    face(-1, 0, 0, [[-a, from, -b], [-a, from, b], [-a, from + tall, b], [-a, from + tall, -b]]);
    face(-rise / l, width / l, 0, [[-a, from + tall, b], [a, to + tall, b], [a, to + tall, -b], [-a, from + tall, -b]]);
    face(rise / l, -width / l, 0, [[-a, from, -b], [a, to, -b], [a, to, b], [-a, from, b]]);
  }
  cylinder({ x, z, low, high, color, lit, round, tiled }, most) {
    const { top, bottom, segments, turn } = round;
    const n = Math.min(segments, most),
      smooth = segments > 8;
    const ink = paint(color),
      code = lit === PETAL ? PETAL : lit ? LIT : PLAIN;
    const at = (i) => turn + (i / n) * Math.PI * 2;
    // The slope of the wall as drawn, where heights are exaggerated.
    const rise = (high - low) * VERTICAL,
      run = ((bottom - top) / METRES) * (smooth ? 1 : Math.cos(Math.PI / n));
    const length = Math.hypot(rise, run) || 1;
    const side = (angle, radius, y, facing) =>
      this.push(
        x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius,
        (Math.sin(facing) * rise) / length, run / length, (Math.cos(facing) * rise) / length,
        ink, code,
      );
    for (let i = 0; i < n; i++) {
      const from = at(i),
        to = at(i + 1),
        middle = at(i + 0.5);
      const first = side(from, bottom, low, smooth ? from : middle);
      side(to, bottom, low, smooth ? to : middle);
      side(to, top, high, smooth ? to : middle);
      side(from, top, high, smooth ? from : middle);
      this.quad(first);
      // Straight up from the middle of each eave, so that the ridges cut the rows of tiles.
      if (tiled && !smooth) {
        const half = Math.sin(Math.PI / n),
          down = Math.hypot((bottom - top) * Math.cos(Math.PI / n), high - low);
        [[-bottom, down], [bottom, down], [top, 0], [-top, 0]].forEach(([r, v], k) => {
          this.facade.splice((first + k) * 3, 2, r * half, v);
          this.tiled.push([first + k, FINISH[tiled] ?? FINISH.tiles]);
        });
      }
    }
    const cap = (radius, y, up) => {
      const centre = this.push(x, y, z, 0, up, 0, ink, code);
      for (let i = 0; i < n; i++)
        this.push(
          x + Math.sin(at(i)) * radius, y, z + Math.cos(at(i)) * radius,
          0, up, 0, ink, code,
        );
      for (let i = 0; i < n; i++) {
        const a = centre + 1 + i,
          b = centre + 1 + ((i + 1) % n);
        this.index.push(centre, up > 0 ? a : b, up > 0 ? b : a);
      }
    };
    if (top > 0) cap(top, high, 1);
    if (bottom > 0 && low > this.grounded) cap(bottom, low, -1);
  }
  mesh(material, castShadow) {
    if (!this.index.length) return null;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("color", new T.Uint16BufferAttribute(this.color, 3, true));
    g.setAttribute("facade", new T.Float32BufferAttribute(this.facade, 3));
    // The shared shader also reads `span`. Here it only means something on tiles and on pavers, which
    // dissolve into the tone in it far away: without one they would turn black.
    const spans = new Uint16Array((this.position.length / 3) * 4);
    for (const n of this.paved) spans.set([...this.color.slice(n * 3, n * 3 + 3), PAVED], n * 4);
    for (const [n, finish] of this.tiled) spans[n * 4 + 3] = finish;
    g.setAttribute("span", new T.BufferAttribute(spans, 4));
    g.setIndex(this.index);
    const mesh = new T.Mesh(g, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  }
}

/** All signs of a site on one texture. */
function signMesh(signs) {
  const WIDE = 1024,
    TALL = 96,
    GAP = 4;
  // Pack the signs in rows.
  let x = 0,
    y = 0,
    row = 0;
  const places = signs.map(({ width, height }) => {
    const aspect = width / (height * 1.65);
    const h = Math.max(8, Math.round(aspect < 1 ? Math.min(384, TALL / aspect) : Math.min(TALL, WIDE / aspect)));
    const w = Math.max(8, Math.min(WIDE, Math.round(h * aspect)));
    if (x + w > WIDE) {
      x = 0;
      y += row + GAP;
      row = 0;
    }
    const place = { x, y, w, h };
    x += w + GAP;
    row = Math.max(row, h);
    return place;
  });
  const canvas = document.createElement("canvas");
  canvas.width = WIDE;
  canvas.height = Math.max(1, y + row);
  const ctx = canvas.getContext("2d");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const position = [],
    normal = [],
    uv = [],
    index = [];
  signs.forEach((sign, i) => {
    const { x, y, w, h } = places[i];
    ctx.fillStyle = "#1d4f5c";
    ctx.fillRect(x, y, w, h);
    // Upright signs are written from top to bottom.
    const letters = [...sign.text];
    const lines = h > w * 1.5 ? letters : [sign.text];
    const step = (h * 0.92) / lines.length;
    const size = Math.min(step * 0.72, lines.length > 1 ? w * 0.8 : Infinity);
    const font = (px) =>
      `700 ${px}px "Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
    ctx.fillStyle = "#fffaf0";
    ctx.font = font(size);
    // Long names get smaller letters, not narrower ones. Test canvases may not measure.
    const widest = Math.max(...lines.map((line) => ctx.measureText?.(line)?.width ?? 0));
    if (widest > w * 0.92) ctx.font = font((size * w * 0.92) / widest);
    lines.forEach((line, k) =>
      ctx.fillText(line, x + w / 2, y + h * 0.04 + step * (k + 0.5), w * 0.92),
    );
    const c = Math.cos(sign.yaw),
      s = Math.sin(sign.yaw);
    const first = position.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const across = (u - 0.5) * sign.width;
      position.push(
        sign.place.x + (sign.x + across * c) / METRES,
        sign.place.base + (sign.y + (v - 0.5) * sign.height) * VERTICAL,
        sign.place.z + (sign.z - across * s) / METRES,
      );
      normal.push(s, 0, c);
      uv.push((x + u * w) / WIDE, 1 - (y + (1 - v) * h) / canvas.height);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new T.MeshLambertMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return new T.Mesh(g, material);
}

/** The trees of one place are of one species, like those along a street. */
const standOf = ({ x, z }) => Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;

function createModel(site, ground, material) {
  const { parts, signs, life } = record(site);
  const solid = parts.filter((p) => !p.detail);
  // The crowns of small trees must not count as standing on the ground.
  const grounded = GROUNDED * (site.scale ?? 1);
  const footings = solid.filter((p) => p.low <= grounded);
  // The parts of a place move as one. Its highest footing decides, so nothing is
  // buried.
  for (const place of new Set([...parts, ...signs, ...life].map((p) => p.place))) {
    const own = footings.filter((p) => p.place === place);
    const highest = own.length
      ? Math.max(...own.map((p) => groundBelow(p, ground)[1]))
      : ground(place.x, place.z);
    place.base = highest + (site.clearance ?? 0.004);
  }
  /** Carry a part that stands on the ground down to where the ground is. */
  function seated(part) {
    if (part.low > grounded || part.spans) return [part];
    // Furniture on paving already has something below it.
    const { place } = part;
    const paved = (f) => f.place === place && covers(f, part.x, part.z);
    if (part.detail && footings.some(paved)) return [part];
    const low = (groundBelow(part, ground)[0] - place.base) / VERTICAL - 0.4;
    if (low >= part.low) return [part];
    if (part.low - low <= 3) return [{ ...part, low }];
    const { round } = part;
    return [
      part,
      {
        ...part,
        low,
        high: part.low,
        color: STONE,
        lit: false,
        round: round && { ...round, top: round.bottom },
      },
    ];
  }
  // On paving, on decks and on chairs things are at the level of the model, elsewhere on the ground.
  const settled = settle();
  for (const { kind, place, x, y, z, look } of life) {
    const [u, v] = [place.x + x / METRES, place.z + z / METRES];
    const level = kind === "seated" || y > 3 || footings.some((f) => f.place === place && covers(f, x, z));
    settled[kind](u, level ? place.base + y * VERTICAL : ground(u, v), v, ...look, ...(kind === "tree" ? [standOf(place)] : []));
  }
  function merge(list, castShadow, most) {
    const batch = new Batch(grounded);
    for (const part of list) batch.add(part, most);
    return batch.mesh(material, castShadow);
  }
  // From afar only parts at least a pixel wide in two directions matter.
  const bulky = ({ width, depth, low, high }) =>
    [width, depth, (high - low) * 1.65].sort((a, b) => b - a)[1] >= VISIBLE;

  const body = solid.flatMap(seated);
  const far = merge(body.filter(bulky), true, 10);
  const [x0, x1, z0, z1] = site.box;
  let lowest = Infinity,
    top = -Infinity;
  for (const { place, low, high } of [...body, ...parts]) {
    lowest = Math.min(lowest, place.base + Math.min(0, low) * VERTICAL);
    top = Math.max(top, place.base + Math.max(1, high) * VERTICAL);
  }
  return {
    far,
    places: placesOf(parts),
    life: settled.list,
    near: null,
    on: false,
    bounds: new T.Box3(
      new T.Vector3(x0, lowest, z0),
      new T.Vector3(x1, top, z1),
    ),
    /** The full model, made when the view first comes close. */
    build() {
      const near = new T.Group();
      const small = parts.filter((p) => p.detail).flatMap(seated);
      const writing = signs.length ? signMesh(signs) : null;
      for (const mesh of [merge(body, true), merge(small, false), writing])
        if (mesh) near.add(mesh);
      this.near = near;
      return writing?.material;
    },
  };
}

/**
 * The regional models. `material` is the region's masonry, which lights LIT parts
 * at night.
 */
export function createRegionalModels(ground, material) {
  const group = new T.Group();
  group.name = "regional-models";
  const boards = [];
  let night = false;
  const light = (board) => (board.emissiveIntensity = night ? 0.85 : 0.12);
  const models = regionalSites.map((site) => {
    const model = createModel(site, ground, material);
    if (model.far) group.add(model.far);
    return model;
  });
  // Subway entrances leave the buildings and trees around them as they are.
  const clearings = regionalSites.filter((s) => !s.preserve).map(({ box }) => box);
  const cleared = (x, z) => clearings.some((box) => within(box, x, z));
  const lots = regionalSites.filter((s) => s.lot).map((s) => s.lot);
  const blocks = regionalSites.filter((s) => !s.preserve && !s.lot).map(({ box }) => box);
  const places = models.flatMap((model) => model.places);
  const LARGE = 0.1; // the largest margin, in units, that the index of the places allows for
  const placesNear = indexBoxes(places.map((o) => ({ o, box: grown(o.box, LARGE) })), 0.5);
  // Only trees keep away from those entrances. The stairs run back from the point
  // given to b.at(), so each circle lies around the middle of what is drawn there.
  const glades = models
    .filter((_, i) => regionalSites[i].preserve)
    .flatMap((model) => model.places)
    .map(({ box: [x0, x1, z0, z1] }) => ({
      x: (x0 + x1) / 2,
      z: (z0 + z1) / 2,
      r: Math.max(CLEARING / METRES, Math.hypot(x1 - x0, z1 - z0) / 2),
    }));
  return {
    group,
    /** What the models plant and who is there, see settle() in model-life.js. */
    life: together(models.map((model) => model.life)),
    /** What stands on the ground and shades it at its foot, as { p, h } like a building. */
    footprints: places.flatMap(({ solid }) => solid
      .filter((o) => o.high >= WALL && Math.min(o.width, o.depth) >= WALL)
      .map((o) => ({ p: outlineOf(o), h: o.high }))),
    /** Rectangles that must stay free of the region's own trees. */
    clearings,
    cleared,
    /** Whether a tree with a crown of radius `r` would reach into an entrance. */
    shaded: (x, z, r = 0) => glades.some((g) => Math.hypot(x - g.x, z - g.z) < g.r + r),
    /** Whether a model has something on the ground within `margin` metres of a point. */
    occupied: (x, z, margin = 0) =>
      (margin / METRES > LARGE ? places : placesNear([x, x, z, z]).map(({ o }) => o)).some(
        ({ place, box, solid }) =>
          within(box, x, z, margin / METRES) &&
          solid.some((part) =>
            covers(part, (x - place.x) * METRES, (z - place.z) * METRES, margin),
          ),
      ),
    /** Whether a model stands in the place of an ordinary building. */
    replaces({ p }) {
      const [x, z] = centroid(p);
      return blocks.some((box) => within(box, x, z)) || lots.some((lot) => overlaps(p, lot));
    },
    /** Whether a modelled station already stands for the one at this place. */
    hasStation: (x, z) => regionalSites.some((site) => standsFor(site, x, z)),
    setNight(on) {
      night = on;
      boards.forEach(light);
    },
    /**
     * `span(model)` is the visible width in units at a model. Each one has a level
     * of its own. `spend()` is asked before a full model is made; when it declines,
     * the simple one stays until a later update. True when any of them changed.
     */
    update(span, frustum, spend = () => true) {
      let changed = false;
      for (const model of models) {
        const close = span(model) < (model.on ? FAR : NEAR);
        const on =
          close && (Boolean(model.met) || frustum.intersectsBox(model.bounds));
        if (on === model.on) continue;
        if (!model.near) {
          if (!spend()) continue;
          const board = model.build();
          if (board) {
            boards.push(board);
            light(board);
          }
          group.add(model.near);
        }
        model.met ||= on;
        model.on = on;
        model.near.visible = on;
        if (model.far) model.far.visible = !on;
        changed = true;
      }
      return changed;
    },
    /** Decide anew which models to show in full, whatever was in view before. */
    forget() {
      for (const model of models) {
        model.on = model.met = false;
        if (model.near) model.near.visible = false;
        if (model.far) model.far.visible = true;
      }
    },
  };
}
