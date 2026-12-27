// A canvas that really holds what is painted, for tests that ask what lies where. Paints whole pixels
// in plain tones: strokes and fills with paths, clips and transforms, as region.js uses them. Thin
// paint blends with what is below it. Dashes run together, and patterns and pictures leave no mark.

const BARE = -1;
/** A tone and how much of it covers, or null. */
function toneOf(style) {
  if (/^#[0-9a-f]{6}$/i.test(style)) return [parseInt(style.slice(1), 16), 1];
  if (style === "#000") return [0, 1];
  const [r, g, b, a = 1] = /^rgba?\(/.test(style) ? style.match(/[\d.]+/g).map(Number) : [];
  return r === undefined ? null : [(r << 16) | (g << 8) | b, a];
}
const mix = (from, to, share) => [16, 8, 0].reduce((sum, k) => sum | (Math.round(((from >> k) & 255) * (1 - share) + ((to >> k) & 255) * share) << k), 0);

export function inkContext(width, height) {
  const pixels = new Int32Array(width * height).fill(BARE);
  let paths = [],
    state = { m: [1, 0, 0, 1, 0, 0], clip: null, fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, lineCap: "butt", lineJoin: "miter", globalAlpha: 1 };
  const stack = [],
    at = (x, y) => [state.m[0] * x + state.m[2] * y + state.m[4], state.m[1] * x + state.m[3] * y + state.m[5]],
    put = (x, y) => paths.push([at(x, y)]);
  /** Visits every pixel whose middle lies within `rings`, by the nonzero or the even-odd rule. */
  function scan(rings, visit, even = false) {
    const lines = new Map();
    for (const p of rings)
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [a, b] = p[j], [c, d] = p[i];
        if (b === d) continue;
        for (let y = Math.max(0, Math.ceil(Math.min(b, d) - 0.5)); y < Math.min(height, Math.max(b, d) - 0.5); y++) {
          if (!lines.has(y)) lines.set(y, []);
          lines.get(y).push([a + ((c - a) * (y + 0.5 - b)) / (d - b), d > b ? 1 : -1]);
        }
      }
    for (const [y, cuts] of lines) {
      cuts.sort((p, q) => p[0] - q[0]);
      let sum = 0;
      for (let k = 0; k + 1 < cuts.length; k++) {
        sum += even ? 1 : cuts[k][1];
        if (even ? !(sum % 2) : !sum) continue;
        for (let x = Math.max(0, Math.ceil(cuts[k][0] - 0.5)); x < Math.min(width, cuts[k + 1][0] - 0.5); x++) visit(y * width + x);
      }
    }
  }
  function ink(rings, style, even) {
    const tone = toneOf(style);
    if (!tone) return;
    const { clip } = state, share = tone[1] * state.globalAlpha;
    scan(rings, (n) => (!clip || clip[n]) && (pixels[n] = share < 1 ? mix(Math.max(0, pixels[n]), tone[0], share) : tone[0]), even);
  }
  const disc = ([x, y], r) => Array.from({ length: 12 }, (_, k) => [x + r * Math.cos((k * Math.PI) / 6), y + r * Math.sin((k * Math.PI) / 6)]);
  const own = {
    canvas: { width, height }, pixels,
    save: () => stack.push({ ...state }),
    restore: () => stack.length && (state = stack.pop()),
    setTransform: (...m) => (state.m = m),
    beginPath: () => (paths = []),
    moveTo: put,
    lineTo: (x, y) => (paths.length ? paths.at(-1).push(at(x, y)) : put(x, y)),
    closePath() {
      const p = paths.at(-1);
      if (p?.length) (p.closed = true), p.push(p[0]);
    },
    quadraticCurveTo(a, b, c, d) {
      const p = paths.at(-1), [s, q, e] = [p.at(-1), at(a, b), at(c, d)];
      for (let i = 1; i < 5; i++) {
        const t = i / 4;
        p.push([0, 1].map((k) => (1 - t) ** 2 * s[k] + 2 * t * (1 - t) * q[k] + t * t * e[k]));
      }
    },
    arc: (x, y, r) => paths.push(Array.from({ length: 24 }, (_, k) => at(x + r * Math.cos((k * Math.PI) / 12), y + r * Math.sin((k * Math.PI) / 12)))),
    rect: (x, y, w, h) => paths.push([at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]),
    fill: (rule) => ink(paths, state.fillStyle, rule === "evenodd"),
    fillRect: (x, y, w, h) => ink([[at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]], state.fillStyle),
    stroke() {
      const r = (state.lineWidth * Math.hypot(state.m[0], state.m[1])) / 2;
      for (const p of paths) {
        if (state.lineCap === "round" || p.closed) for (const q of [p[0], p.at(-1)]) ink([disc(q, r)], state.strokeStyle);
        p.forEach((q, i) => {
          if (!i) return;
          const o = p[i - 1], l = Math.hypot(q[0] - o[0], q[1] - o[1]);
          if (!l) return;
          const [u, v] = [((q[1] - o[1]) / l) * r, ((o[0] - q[0]) / l) * r];
          ink([[[o[0] + u, o[1] + v], [q[0] + u, q[1] + v], [q[0] - u, q[1] - v], [o[0] - u, o[1] - v]]], state.strokeStyle);
          if (i < p.length - 1) ink([disc(q, r)], state.strokeStyle);
        });
      }
    },
    clip(rule) {
      const next = new Uint8Array(width * height), { clip } = state;
      scan(paths, (n) => (next[n] = clip ? clip[n] : 1), rule === "evenodd");
      state.clip = next;
    },
    createPattern: () => ({ setTransform() {} }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  };
  return new Proxy(own, {
    get: (o, key) => o[key] ?? (key in state ? state[key] : () => ({ width: 1, addColorStop() {} })),
    set: (o, key, value) => ((state[key] = value), true),
  });
}
