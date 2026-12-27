// Hand-painted botanical miniatures. A crown is a set of overlapping cushions; their exposed
// surface is shingled with small sprigs of real leaves, and light, height and crowding are
// painted into each sprig. Three draw calls: wood, shaded crown interior, leaves. No textures.
import * as T from "three";

const TAU = Math.PI * 2,
  GOLDEN = Math.PI * (3 - Math.sqrt(5)),
  HEIGHT = 5.8,
  RADIUS = 2.25,
  UP = new T.Vector3(0, 1, 0),
  SUN = new T.Vector3(0.48, 0.8, 0.36).normalize();
const v = (x, y, z) => new T.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = T.MathUtils;

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Paint from the shaded interior to the sunlit tips.
const paints = {
  zelkova: {
    spring: ["#1f6248", "#56a045", "#9ccc4b", "#e2ee86"],
    summer: ["#0e4638", "#2c7c43", "#7cb63e", "#d3e268"],
    autumn: ["#6e2b20", "#b9511f", "#e58d2c", "#fad565"],
  },
  pine: {
    spring: ["#12473d", "#2d7449", "#6ba44d", "#c3da72"],
    summer: ["#0d3d38", "#226548", "#54934a", "#adca62"],
    autumn: ["#173f36", "#356446", "#718f48", "#bdc167"],
  },
  cherry: {
    spring: ["#b85582", "#e78fb1", "#f9c4d6", "#fff3f4"],
    summer: ["#144b3d", "#378447", "#85ba4a", "#d5e47c"],
    autumn: ["#6f1f2c", "#bd3b2d", "#ea763b", "#fbbd5c"],
  },
};
// [furrow, ridge, ridge high in the crown]
const barks = {
  zelkova: ["#46362e", "#8b705a", "#a5866a"],
  pine: ["#47322b", "#866051", "#c9713f"],
  cherry: ["#402a2a", "#80574c", "#a06f5b"],
};

// --- Habits: limbs `{ points, from, to, level }` and cushions `{ at, size }` ---------------

const limb = (points, from, to, level = 1) => ({ points, from, to, level });

/** Broadleaf crown: main limbs fan out of the fork, every cushion hangs on its own twig. */
function broadleaf(rand, form) {
  const { trunk, girth, forks, reach, rise, middle, spread, count, puff, waist } = form;
  const jitter = (n) => (rand() - 0.5) * n;
  const limbs = [limb(trunk, girth, girth * 0.62, 0)],
    puffs = [{ at: middle.clone(), size: v(spread.x * 0.76, spread.y * 0.74, spread.x * 0.76) }];
  const fork = trunk.at(-1),
    turn = rand() * TAU;
  for (let i = 0; i <= forks; i++) {
    const leader = i === forks,
      a = turn + (i / forks) * TAU + jitter(0.5),
      out = leader ? 0.22 : reach * (0.88 + rand() * 0.24),
      top = rise * (leader ? 1.12 : 0.9 + rand() * 0.18),
      go = (r, h) =>
        v(fork.x + Math.cos(a) * out * r + jitter(0.16), lerp(fork.y, top, h), fork.z + Math.sin(a) * out * r + jitter(0.16));
    const start = trunk.at(-2).clone().lerp(fork, 0.55 + rand() * 0.35);
    limbs.push(limb([start, go(0.24, 0.2), go(0.52, 0.48), go(0.78, 0.74), go(1, 1)], girth * 0.52, 0.045));
  }
  const nodes = limbs.slice(1).flatMap((l) => new T.CatmullRomCurve3(l.points).getPoints(12).slice(3));
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 1.72,
      ring = Math.sqrt(1 - y * y) * (y < 0 ? 1 + waist * y : 1),
      a = turn + i * GOLDEN + jitter(0.35),
      far = 0.9 + rand() * 0.18,
      r = puff * (0.8 + rand() * 0.42);
    const at = v(Math.cos(a) * ring * spread.x * far, y * spread.y * far, Math.sin(a) * ring * spread.x * far).add(middle);
    puffs.push({ at, size: v(r, r * (0.7 + rand() * 0.14), r) });
    const cost = (n) => n.distanceTo(at) + Math.max(0, n.y - at.y) * 1.5,
      node = nodes.reduce((best, n) => (cost(n) < cost(best) ? n : best)),
      bend = node.clone().lerp(at, 0.5).add(v(jitter(0.2), -0.08, jitter(0.2)));
    limbs.push(limb([node, bend, at], 0.05, 0.014, 2));
  }
  return { limbs, puffs };
}

const habits = {
  zelkova: (rand) =>
    broadleaf(rand, {
      trunk: [v(0, 0, 0), v(0.07, 0.45, 0.02), v(-0.05, 0.95, 0.05), v(0.03, 1.45, 0)],
      girth: 0.33, forks: 6, reach: 1.15, rise: 4.1, middle: v(0, 3.85, 0),
      spread: v(1.62, 1.5), count: 40, puff: 0.58, waist: 0.42,
    }),
  cherry: (rand) =>
    broadleaf(rand, {
      trunk: [v(0, 0, 0), v(-0.12, 0.4, 0.05), v(0.1, 0.85, -0.05), v(0.2, 1.2, 0.03)],
      girth: 0.34, forks: 5, reach: 1.5, rise: 3.7, middle: v(0.06, 3.4, 0),
      spread: v(1.85, 1.3), count: 48, puff: 0.49, waist: 0.05,
    }),
  /** Red pine: a sinuous trunk carrying separate, flat, scalloped shelves. */
  pine(rand) {
    const bend = 0.8 + rand() * 0.4,
      turn = rand() * TAU,
      trunk = [[0, 0], [0.2, 0.75], [-0.2, 1.65], [0.27, 2.65], [-0.1, 3.6], [0.14, 4.5], [0.05, 5.15]].map(([x, y], i) =>
        v(x * bend, y, i ? Math.sin(i * 1.9 + turn) * 0.13 : 0),
      );
    const path = new T.CatmullRomCurve3(trunk),
      limbs = [limb(trunk, 0.29, 0.05, 0)],
      puffs = [];
    const shelf = (at, w) => {
      puffs.push({ at: at.clone().add(v(0, w * 0.1, 0)), size: v(w * 0.72, w * 0.4, w * 0.72) });
      const lobes = 7,
        a0 = rand() * TAU;
      for (let i = 0; i < lobes; i++) {
        const a = a0 + (i / lobes) * TAU + (rand() - 0.5) * 0.4,
          r = w * (0.36 + rand() * 0.14),
          d = w * (0.6 + rand() * 0.14);
        const lobe = at.clone().add(v(Math.cos(a) * d, (rand() - 0.6) * w * 0.12, Math.sin(a) * d));
        puffs.push({ at: lobe, size: v(r, r * 0.6, r) });
        limbs.push(limb([at.clone().add(v(0, -w * 0.12, 0)), lobe], 0.03, 0.01, 2));
      }
    };
    const tiers = 9;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1),
        a = turn + i * 2.5 + (rand() - 0.5) * 0.4,
        out = lerp(1.42, 0.5, t) * (0.9 + rand() * 0.2),
        from = path.getPoint(lerp(0.44, 0.9, t)),
        go = (r, y) => v(from.x + Math.cos(a) * out * r, from.y + y, from.z + Math.sin(a) * out * r);
      const end = go(1, 0.16);
      limbs.push(limb([from, go(0.35, 0.12), go(0.7, -0.03), end], lerp(0.12, 0.06, t), 0.03));
      shelf(end, lerp(0.86, 0.6, t));
    }
    shelf(trunk.at(-1).clone().add(v(0, 0.08, 0)), 0.72);
    return { limbs, puffs };
  },
};

/** Brings any seed to the shared height and spread, leaving room for the leaves themselves. */
function fit({ limbs, puffs }) {
  const top = Math.max(...puffs.map((p) => p.at.y + p.size.y)),
    wide = Math.max(...puffs.map((p) => Math.hypot(p.at.x, p.at.z) + p.size.x)),
    scale = v((RADIUS - 0.18) / wide, (HEIGHT - 0.18) / top, (RADIUS - 0.18) / wide);
  // Points are shared between limbs and cushions, so each is scaled once.
  for (const p of new Set([...limbs.flatMap((l) => l.points), ...puffs.flatMap((p) => [p.at, p.size])])) p.multiply(scale);
}

// --- Wood ----------------------------------------------------------------------------------

function woodGeometry(limbs, species, compact, detail) {
  const position = [], color = [], index = [],
    [furrow, ridge, high] = barks[species].map((c) => new T.Color(c)),
    tint = new T.Color(), top = new T.Color();
  const sides = detail?.sides ?? (compact ? [10, 6, 4] : [20, 9, 5]),
    steps = detail?.steps ?? (compact ? [16, 8, 3] : [34, 14, 5]);
  limbs.forEach(({ points, from, to, level }, which) => {
    if (level >= sides.length) return; // a map budget may leave out the twigs
    const curve = new T.CatmullRomCurve3(points),
      n = steps[level], m = sides[level], first = position.length / 3,
      side = v(1, 0, 0), other = v(0, 0, 0);
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t), along = curve.getTangent(t);
      // Carry the ring's axis along the curve so that the bark never twists.
      side.addScaledVector(along, -side.dot(along));
      if (side.lengthSq() < 1e-4) side.set(0, 0, 1).addScaledVector(along, -along.z);
      side.normalize();
      other.crossVectors(along, side);
      const flare = level ? 0 : Math.exp(-p.y * 4.2),
        r = lerp(from, to, t ** 0.8);
      for (let j = 0; j < m; j++) {
        const a = (j / m) * TAU,
          groove = Math.sin(a * (level ? 3 : 6) + Math.sin(p.y * 3.1 + which) * 1.6),
          fine = Math.sin(p.y * 23 + a * 4 + which) * 0.5 + 0.5,
          root = 1 + flare * (0.55 + 0.42 * Math.cos(a * 5 + 0.7)),
          size = r * root * (1 + groove * (level > 1 ? 0 : 0.07)),
          c = Math.cos(a) * size, s = Math.sin(a) * size;
        position.push(p.x + side.x * c + other.x * s, i || level ? p.y + side.y * c + other.y * s : 0, p.z + side.z * c + other.z * s);
        top.copy(ridge).lerp(high, smoothstep(p.y, 0.9, 3.2));
        tint.copy(furrow).lerp(top, clamp(0.5 + groove * 0.32 + (fine - 0.5) * 0.3, 0, 1));
        tint.multiplyScalar(1 - flare * 0.25);
        color.push(tint.r, tint.g, tint.b);
        if (i < n) {
          const k = first + i * m + j, l = first + i * m + ((j + 1) % m);
          index.push(k, l, k + m, l, l + m, k + m);
        }
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// --- Leaves --------------------------------------------------------------------------------

// Half outlines as [along, half width]; mirrored to a closed blade.
const outlines = {
  leaf: [[0.2, 0.25], [0.54, 0.36], [0.87, 0.23]],
  small: [[0.3, 0.33], [0.78, 0.31]],
  petal: [[0.76, 0.43]],
  needle: [[0.4, 0.055]],
};

/** One sprig, growing along +Y with unit reach. Normals lean to +Y so a cushion shades softly. */
function sprigGeometry(kind, compact) {
  const position = [], normal = [], color = [], index = [];
  const blade = (root, dir, face, length, outline, cup, inner, tip) => {
    const across = face.clone().cross(dir).normalize(),
      flat = dir.clone().cross(across),
      soft = flat.clone().lerp(UP, 0.55).normalize(),
      rim = [[0, 0], ...outline, [1, 0], ...outline.map(([a, w]) => [a, -w]).reverse()],
      first = position.length / 3;
    rim.forEach(([a, w], i) => {
      const p = root.clone().addScaledVector(dir, a * length).addScaledVector(across, w * length);
      p.addScaledVector(flat, (Math.abs(w) * cup - a * a * 0.16) * length);
      position.push(...p);
      normal.push(...soft);
      color.push(...inner.map((c, k) => lerp(c, tip[k], a)));
      if (i > 1) index.push(first, first + i - 1, first + i);
    });
  };
  const toward = (a, lift) => v(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift));
  if (kind === "flower") {
    const flowers = compact ? 2 : 3;
    for (let i = 0; i < flowers; i++) {
      const axis = toward((i / flowers) * TAU, 0.95),
        side = axis.clone().cross(v(0.3, 0.1, 1)).normalize(),
        heart = axis.clone().multiplyScalar(0.44 + i * 0.05),
        white = 0.94 + i * 0.05;
      for (let k = 0; k < 5; k++) {
        const dir = side.clone().applyAxisAngle(axis, (k / 5) * TAU).addScaledVector(axis, 0.28).normalize();
        blade(heart, dir, axis, compact ? 0.62 : 0.54, outlines.petal, 0.1, [0.86, 0.42, 0.56], [white, white, white]);
      }
    }
  } else {
    const needle = kind === "needle",
      n = needle ? (compact ? 9 : 15) : 5,
      outline = needle ? outlines.needle.map(([a, w]) => [a, compact ? w * 1.5 : w]) : outlines[compact ? "small" : "leaf"];
    for (let i = 0; i < n; i++) {
      const lift = needle ? lerp(0.12, 1.4, (i + 0.5) / n) : 0.2 + i * 0.21,
        light = 0.92 + ((i * 7) % 5) * 0.05;
      blade(
        toward(i * GOLDEN, 0.4).multiplyScalar(needle ? 0 : 0.1),
        toward(i * GOLDEN, lift), UP, 1 - (i % 3) * 0.1, outline, needle ? 0 : 0.28,
        [0.62 * light, 0.7 * light, 0.72 * light], [1.1 * light, 1.08 * light, 0.98 * light],
      );
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

/** A map tree's sprig: a few broad blades that stand for a whole cluster of leaves. */
function tuftGeometry(kind, blades) {
  const position = [], normal = [], color = [], index = [],
    needle = kind === "needle",
    width = needle ? 0.3 : kind === "flower" ? 0.46 : 0.4,
    root = kind === "flower" ? [0.92, 0.7, 0.79] : [0.68, 0.76, 0.78];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * TAU,
      lift = needle ? 0.4 + (i % 2) * 0.45 : 0.3 + (i % 2) * 0.3,
      dir = v(Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift)),
      across = UP.clone().cross(dir).normalize(),
      soft = dir.clone().cross(across).lerp(UP, 0.55).normalize(),
      first = position.length / 3;
    for (const [along, w] of [[0, 0], [0.56, width], [1, 0], [0.56, -width]]) {
      const p = dir.clone().multiplyScalar(along).addScaledVector(across, w);
      position.push(p.x, p.y - along * along * 0.14, p.z);
      normal.push(...soft);
      color.push(...root.map((c) => lerp(c, 1.08, along)));
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

/** A map tree's cushion: a low dome of 4 triangles a side, painted from sunlit to shaded. */
function cushionGeometry(sides) {
  const position = [0, 1, 0], index = [], color = [];
  for (const [y, r, turn] of [[0.5, 0.87, 0], [-0.4, 0.92, 0.5]])
    for (let i = 0; i < sides; i++) {
      const a = ((i + turn) / sides) * TAU;
      position.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  position.push(0, -0.85, 0);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, a = 1 + i, b = 1 + j, c = a + sides, d = b + sides;
    index.push(0, b, a, a, b, c, b, d, c, c, d, 1 + sides * 2);
  }
  const n = v(0, 0, 0);
  for (let i = 0; i < position.length; i += 3) {
    const light = 0.86 + 0.34 * n.fromArray(position, i).normalize().dot(SUN);
    color.push(light, light, light);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Even points over the cushions, without those buried in a neighbour. */
function shingle(puffs, budget, rand) {
  const cover = (p, own) => {
    let near = 9;
    for (const q of puffs)
      if (q !== own)
        near = Math.min(near, Math.hypot((p.x - q.at.x) / q.size.x, (p.y - q.at.y) / q.size.y, (p.z - q.at.z) / q.size.z));
    return near;
  };
  const points = (puff, count, phase, visit) => {
    for (let i = 0; i < count; i++) {
      const y = 1 - ((i + 0.5) / count) * 2,
        ring = Math.sqrt(1 - y * y),
        a = phase + i * GOLDEN,
        d = v(Math.cos(a) * ring, y < 0 ? y * 0.85 : y, Math.sin(a) * ring);
      // Shallow scallops, so that no cushion reads as a ball.
      const lump = 0.97 + 0.045 * Math.sin(d.x * 7 + phase) * Math.sin(d.z * 7 - phase) + 0.02 * Math.sin(d.y * 9 + phase);
      const at = d.clone().multiply(puff.size).multiplyScalar(lump).add(puff.at),
        near = cover(at, puff);
      if (near > 0.88) visit(at, d.divide(puff.size).normalize(), near);
    }
  };
  const area = ({ size }) => size.x * (size.x + 2 * size.y);
  let open = 0;
  for (const puff of puffs) {
    let seen = 0;
    points(puff, 64, 0, () => seen++);
    open += (area(puff) * seen) / 64;
  }
  const list = [];
  puffs.forEach((puff, id) =>
    points(puff, Math.ceil((budget * area(puff)) / open), rand() * TAU, (at, out, near) => list.push({ at, out, near, id, puff })),
  );
  return list;
}

function leafMaterial() {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: T.DoubleSide });
  material.onBeforeCompile = (shader) => {
    // Both faces of a leaf take the cushion's light, and a little of it glows through.
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <normal_fragment_begin>",
        T.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"),
      )
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * 0.07;");
  };
  return material;
}

/**
 * A static tree, rooted at the origin. The season changes only leaves and paint, never the shape.
 * `detail` sets the budget of a map tree without changing its habit: `sprigs` and `spread` are
 * the number of sprigs and their size, `sides` and `steps` the wood by limb level. `blades` and
 * `cushion` swap in simple tufts and painted domes with so many blades and sides.
 */
export function makeTree({ species = "zelkova", seed = 1, season = "summer", compact = false, detail } = {}) {
  if (!Object.hasOwn(habits, species)) species = "zelkova";
  if (!Object.hasOwn(paints[species], season)) season = "summer";
  const rand = random(seed * 7919 + species.length * 104729),
    tone = random(seed * 31 + 17), // paint has its own dice, so it cannot disturb the shape
    plan = habits[species](rand);
  fit(plan);
  const { limbs, puffs } = plan,
    paint = paints[species][season].map((c) => new T.Color(c)),
    blossom = species === "cherry" && season === "spring",
    group = new T.Group();
  group.name = `miniature-${species}`;

  const wood = new T.Mesh(
    woodGeometry(limbs, species, compact, detail),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
  );
  const heart = new T.InstancedMesh(
    detail?.cushion ? cushionGeometry(detail.cushion) : new T.IcosahedronGeometry(1, 1),
    new T.MeshStandardMaterial({ roughness: 1, vertexColors: Boolean(detail?.cushion) }),
    puffs.length,
  );
  const matrix = new T.Matrix4(), turn = new T.Quaternion(), spin = new T.Quaternion(),
    size = v(1, 1, 1), color = new T.Color(), up = v(0, 1, 0);
  puffs.forEach((p, i) => {
    // Cushions show between the few tufts of a map tree, so there they are fuller and lighter.
    const shown = Boolean(detail?.cushion);
    heart.setMatrixAt(i, matrix.compose(p.at, turn.identity(), size.copy(p.size).multiplyScalar(shown ? 0.92 : 0.75)));
    color.copy(paint[0]).lerp(paint[1], shown ? 0.3 + 0.6 * smoothstep(p.at.y / HEIGHT, 0.4, 0.95) : 0.12);
    heart.setColorAt(i, shown ? color : color.multiplyScalar(0.8));
  });

  const sprigs = shingle(puffs, detail?.sprigs ?? (compact ? 1300 : 2700), rand),
    kind = blossom ? "flower" : species === "pine" ? "needle" : "leaf",
    sprig = detail?.blades ? tuftGeometry(kind, detail.blades) : sprigGeometry(kind, compact),
    leaves = new T.InstancedMesh(sprig, leafMaterial(), sprigs.length),
    reach = (species === "pine" ? 0.17 : 0.15) * (detail?.spread ?? (compact ? 1.36 : 1)),
    low = Math.min(...puffs.map((p) => p.at.y - p.size.y)),
    middle = v(0, lerp(low, HEIGHT, 0.4), 0),
    hue = puffs.map(() => tone() - 0.5);
  sprigs.forEach(({ at, out, near, id, puff }, i) => {
    const crown = at.clone().sub(middle).normalize();
    up.copy(out).lerp(crown, 0.28);
    up.x += (rand() - 0.5) * 0.5;
    up.y += (rand() - 0.5) * 0.4 + 0.08;
    up.z += (rand() - 0.5) * 0.5;
    up.normalize();
    turn.setFromUnitVectors(UP, up).multiply(spin.setFromAxisAngle(UP, rand() * TAU));
    const s = reach * (0.78 + rand() * 0.4);
    // Every fourth sprig sits deeper and stays darker: the layer beneath the tips.
    const deep = i % 4 === 0;
    if (deep) at.lerp(puff.at, 0.09);
    leaves.setMatrixAt(i, matrix.compose(at, turn, size.setScalar(s)));

    const height = (at.y - low) / (HEIGHT - low),
      sun = out.dot(SUN) * 0.5 + 0.5,
      crowd = smoothstep(near, 0.88, 1.45),
      dab = tone() - 0.5;
    const shade = clamp(
      sun * 0.62 + height * 0.3 + crown.dot(SUN) * 0.12 + (crowd - 0.6) * 0.3 + hue[id] * 0.2 + dab * 0.26 - (deep ? 0.2 : 0) - 0.06,
      0, 0.999,
    ) * 3;
    const step = Math.floor(shade);
    color.copy(paint[step]).lerp(paint[step + 1], shade - step);
    color.offsetHSL(blossom ? 0 : hue[id] * 0.025 + dab * 0.018, 0, 0);
    leaves.setColorAt(i, color.multiplyScalar(0.7 + crowd * 0.3));
  });

  wood.name = "wood";
  heart.name = "crown-shade";
  leaves.name = "leaves";
  for (const mesh of [wood, heart, leaves]) {
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
