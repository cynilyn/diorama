import { hongKong } from "./city-style.js";
import { hkWords, hongKongSigns, neonLighting } from "./hong-kong/shops.js";
import * as T from "three";
import * as western from "./european-words.js";
import * as korean from "./sign-words.js";
import { european } from "./theme.js";
import { boardFaces, lampsOver } from "./sign-board.js";
import { drawIcon, iconOf, icons } from "./sign-icons.js";

const { barbers, boards, glassInks, glassOf, glassWords, letters, pole, round, serif, specialty, street, underOf, upright, uprightWords, upstairs, usual, words } = european ? western : korean;

// The signs of shops: a board above every shop front, one beside some windows upstairs, and upright
// ones that stick out from the wall. Only walls that face a street have any. All words are on one
// small picture, which holds nothing but the shape of the letters, so that a mesh per chunk draws
// all signs in all colours. sign-words.js has the words and the colours, sign-icons.js the small
// pictures and sign-board.js what a flat board consists of.

const LIP = 0.16, // metres that a board stands before its wall
  RISE = 1.65, // how much higher the map draws things than they are
  STREET = 13, // metres before a wall within which a street must begin
  OUT = hongKong ? { from: 0.85, to: 2.93, half: 0.17 } : { from: 0.18, to: 1.25, half: 0.13 }, // an upright board: from the wall, to its edge, half as thick
  BAND = { share: 0.62, least: 3, most: 9 }, // around a corner: how many have one, and metres of it on each wall
  GLASS = { share: 0.7, wide: 3.5, y: 1.62, tall: 0.42 }, // the letters on it: how many shops have them, metres of a row, and how high they are
  LAMP = { r: 0.54, out: 0.78, half: 0.13 }; // a round one: its radius, how far out its middle is

const noise = (x, z) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
const pick = (list, n) => list[Math.min(list.length - 1, Math.floor(n * list.length))];

const POLE = "|"; // its place in the picture
const HEAD = 0.52; // metres of the picture on top of an upright board

// ------------------------------------------------------------------ Planning

/**
 * Which trades suit a place: "water" near the quays and beaches, "market" around a market hall,
 * "works" among the works, else "common".
 */
export function createTrades({ quays = [], buildings = [], areas = [] }, unit) {
  const markets = buildings.filter(({ known }) => known?.kind === "market").map(({ box }) => [(box[0] + box[1]) / 2, (box[2] + box[3]) / 2]),
    shore = [...quays.map(({ p }) => p ?? []), ...areas.filter(({ kind }) => kind === "sand").flatMap(({ rings }) => rings.map((r) => [...r, r[0]]))],
    works = areas.filter(({ kind }) => kind === "industrial").map(({ box }) => box);
  const near = (list, x, z, metres) => list.some(([u, v]) => Math.hypot(u - x, v - z) * unit < metres);
  // To the lines themselves, as the corners of a long quay may be far apart.
  const beside = (lines, x, z, metres) => lines.some((p) => p.slice(1).some(([u, v], i) => {
    const [a, b] = p[i],
      t = Math.max(0, Math.min(1, ((x - a) * (u - a) + (z - b) * (v - b)) / ((u - a) ** 2 + (v - b) ** 2 || 1)));
    return Math.hypot(x - a - t * (u - a), z - b - t * (v - b)) * unit < metres;
  }));
  return (x, z) =>
    near(markets, x, z, 85) ? "market"
      : beside(shore, x, z, 75) ? "water"
        : works.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]) ? "works" : "common";
}

/** Whether a street begins before the middle of a wall, and nothing stands in between, also at its ends. */
export function facesStreet(front, { unit, paved, blocked }) {
  const { a, ux, uz, nx, nz, length } = front,
    s = length / 2;
  for (let out = 1; out <= STREET; out++) {
    const x = a[0] + (s * ux + out * nx) / unit,
      z = a[1] + (s * uz + out * nz) / unit;
    if (paved(x, z, x, z)) return !blocked(front, 0.5, length - 0.5, Math.max(0.5, out - 1));
  }
  return false;
}

/** The parts of a band around one corner of a `house`, as { side, from, to, turn } in metres, or none. */
function bandsOf({ x, z, metres, ground, storey, floors, sides }) {
  if (floors < 1 || ground + storey > metres + 0.1 || noise(x * 1.9, z * 2.7) > BAND.share) return [];
  for (const [n, a] of sides.entries()) {
    const next = (n + 1) % sides.length,
      b = sides[next];
    if (!a.faces || !b.faces || a.ux === undefined || Math.min(a.length, b.length) < BAND.least + 0.9) continue;
    const [across, along] = [a.nx * b.ux + a.nz * b.uz, a.ux * b.ux + a.uz * b.uz];
    if (across > -0.8) continue; // only an outer corner, and a square one
    const turn = LIP * Math.sqrt((1 - along) / (1 + along)),
      reach = (o) => Math.min(BAND.most, o.length - 0.9);
    return [{ side: n, from: a.length - reach(a), to: a.length, turn }, { side: next, from: 0, to: reach(b), turn: -turn }];
  }
  return [];
}

/**
 * Pure. The signs of one shop building as { s, y, wide, tall, word, board, side, upright? } in
 * metres: `s` along its wall and `y` above the pavement before it, both of the middle. Upright ones
 * stick out from the wall, and some of these are `round`. Where two walls of a corner face streets, a
 * band of boards may run around it: `turn` is how far such a board goes on beyond the end of its wall, below 0 at the start.
 * `house` has x, z, `metres` from the pavement to the roof, `ground` for the height of its shop
 * fronts, `storey` that of the others, `floors` above the ground floor and `sides`: { length,
 * faces, units, slots? }, where `slots` are the fronts of specialty shops as { type, mid, half }.
 * `front(unit)` is frontOf() for the shops of the house, as nobody writes on a shutter.
 * `used` counts the words nearby, so that no street has three bakers in a row.
 */
export function planSigns(house, trade, used = new Map(), compact = false) {
  const { x, z, metres, ground, storey, floors, sides, front = () => ({}) } = house,
    signs = [];
  /** A word that is rare so far, from three that chance picks. */
  function wordOf(list, seed) {
    const three = [0, 1, 2].map((k) => pick(list, noise(seed + k * 7.3, z * 3 + k)));
    const word = three.reduce((a, b) => ((used.get(b) ?? 0) < (used.get(a) ?? 0) ? b : a));
    used.set(word, (used.get(word) ?? 0) + 1);
    return word;
  }
  if (hongKong) return hongKongSigns(house, trade, compact, noise, wordOf);
  const boardOf = (word, seed) => {
    const own = usual[word],
      n = noise(seed * 1.7, x);
    return own && n < 0.8 ? pick(own, n / 0.8) : Math.floor(noise(x + seed, z) * boards.length);
  };
  function hang(side, s, y, wide, tall, word, seed, more) {
    signs.push({ side, s, y, wide, tall, word, board: boardOf(word, seed), ...more });
  }
  /** Letters stuck on the glass below a board, in a row that begins at the far end of the wall, which is on the left of who looks at it. A door in the middle takes the place of the middle one, and the pole of a barber some of the start. */
  function onGlass(word, seed, twin) {
    const list = glassOf[word];
    if (!list || noise(seed * 2.1, z + 5) > GLASS.share) return [];
    const ink = pick(glassInks, noise(seed * 3.3, x)),
      gap = GLASS.wide / list.length,
      aside = barbers.has(word) ? 0.2 : 0;
    return list.map((own, k) => ({ off: ((list.length - 1) / 2 - k) * gap + aside, y: GLASS.y, wide: gap * 0.86, tall: GLASS.tall, word: own, look: { board: ink, ink, shine: [0, 0.2] }, glass: true })).filter((_, k) => !twin || 2 * k + 1 !== list.length);
  }
  const bands = compact || !upstairs.length ? [] : bandsOf(house);
  sides.forEach((side, n) => {
    if (!side.faces) return;
    const { length, units, slots = [] } = side,
      run = length / units;
    for (const [k, { type, mid, half }] of slots.entries())
      hang(n, mid, ground - 0.58, Math.min(half * 1.2, 5.2), 0.62, specialty[type], x + n * 3 + k, { lip: 0.5 });
    if (!slots.length)
      for (let i = 0; i < units; i++) {
        const seed = x * 5 + n * 11 + i;
        // A board fills its share of the wall, or is only as long as its word.
        const wide = noise(seed, z) < 0.8 ? run - 0.35 : Math.min(run - 0.35, 3.1);
        const word = wordOf(street[trade], seed),
          { shut, twin } = front(i);
        hang(n, (i + 0.5) * run, ground - 0.29, Math.min(wide, 6.4), 0.94, word, seed, shut && { shut });
        if (!compact && !shut) signs.push(...onGlass(word, seed, twin).map((o) => ({ ...o, side: n, s: (i + 0.5) * run + o.off })));
        if (barbers.has(word) && !compact) signs.push({ side: n, s: (i + 0.06) * run, y: 1.9, wide: 0.3, tall: 1.5, word: POLE, look: pole, upright: true, pole: true });
      }
    // Offices keep to the lowest floors, and the word upstairs hangs above its windows.
    if (compact || !upstairs.length) return;
    const most = Math.min(floors, metres > 24 ? 2 : 4);
    for (let i = 1; i <= most; i++) {
      const seed = x * 3 + n * 17 + i * 29;
      if (i === 1 && bands.some((o) => o.side === n)) continue;
      if (noise(seed, z + i) > (i === 1 ? 0.7 : 0.48) || i * storey + ground > metres + 0.1) continue;
      const wide = Math.min(run * 1.5, length - 1, 2.6 + 2.4 * noise(z, seed)),
        room = Math.max(0, length - wide - 1.4),
        // The top floor ends below the coping, the others above their windows.
        y = Math.min(ground + i * storey + 0.12, metres - 0.62);
      hang(n, 0.7 + wide / 2 + room * noise(seed + 2, x), y, wide, 0.8, wordOf(upstairs, seed), seed);
    }
  });
  // One building has one kind of board all around its corner, with a word for each part of it.
  if (bands.length) {
    const board = Math.floor(noise(z * 2.3, x) * boards.length);
    for (const [k, { side, from, to, turn }] of bands.entries()) {
      const parts = to - from > 6.4 ? 2 : 1,
        wide = (to - from) / parts;
      for (let i = 0; i < parts; i++) {
        const last = turn > 0 ? i === parts - 1 : i === 0;
        signs.push({ side, s: from + (i + 0.5) * wide, y: Math.min(ground + storey + 0.12, metres - 0.62), wide, tall: 0.94, word: wordOf(upstairs, x * 7 + k * 5 + i * 3), board, band: true, turn: last ? turn : 0 });
      }
    }
  }
  // One wall of a building has upright boards, at one of its ends.
  const main = sides.reduce((best, side, i) => (side.faces && (best < 0 || side.length > sides[best].length) ? i : best), -1);
  if (upright.length && main >= 0 && metres > ground + 3.4 && noise(z * 1.3, x * 2.1) < 0.72) {
    const { length } = sides[main],
      free = [0.45, length - 0.45].filter((s) => !bands.some((o) => o.side === main && s > o.from - 0.3 && s < o.to + 0.3)),
      s = noise(x, z * 3) < 0.5 ? free[0] : free.at(-1);
    let y = s === undefined ? Infinity : ground + 0.55;
    for (let i = 0; i < (compact ? 1 : 3) && noise(x + i * 3, z) < (i ? 0.55 : 1); i++) {
      const word = wordOf(upright, x * 9 + i * 13),
        tall = 0.7 * [...word].length + 0.3 + (iconOf[word] ? HEAD : 0);
      if (y + tall > metres - 0.3) break;
      hang(main, s, y + tall / 2, OUT.to - OUT.from, tall, word, x + i * 5, { upright: true });
      y += tall + 0.25;
    }
  }
  // Round lamps hang above the boards, between two shops, where nothing else sticks out.
  if (metres > ground + 1.2)
    for (const sign of signs.filter((o) => !o.upright && Math.abs(o.y - ground) < 0.7 && [...o.word].length <= round.most)) {
      const { side, word, s: mid } = sign,
        { length, units, slots = [] } = sides[side],
        half = slots.find((o) => o.mid === mid)?.half ?? length / units / 2,
        s = Math.min(mid + half - 0.3, length - LAMP.r - 0.1);
      if (noise(mid + side * 3.1, x + z) > round.share[trade] || signs.some((o) => o.side === side && o.upright && Math.abs(o.s - s) < 1.6)) continue;
      signs.push({ side, s, y: ground + 0.66, wide: 2 * LAMP.r, tall: (2 * LAMP.r) / RISE, word, look: pick(round.looks, noise(s, z + side)), upright: true, round: true });
    }
  return signs;
}

// ------------------------------------------------------------------- Letters

/**
 * All words on one canvas, white on black, and where each is: { canvas, places: Map of the word
 * (upright ones with a leading "|", small pictures with "#") to [u0, v0, u1, v1, aspect] }. `size` is the height of a letter.
 * `lines` are small ones, as a word and what stands below it, which has a leading "~".
 */
export function drawWords(size, more = [], makeCanvas = () => document.createElement("canvas"), lines = {}) {
  const WIDE = size * 16,
    GAP = Math.ceil(size / 6), // so that small versions of the picture do not mix neighbours
    cell = Math.round(size * 1.12);
  const list = [...new Set([...(hongKong ? hkWords : words), ...more])].map((word) => ({ word, key: word, w: Math.min([...word].length * size, WIDE - 2 * GAP), h: cell })).concat(
    (hongKong ? [...new Set(hkWords)] : uprightWords).map((word) => ({ word, key: `|${word}`, w: cell, h: [...word].length * size })),
    [{ word: "", key: POLE, w: cell, h: 3 * cell }],
    Object.keys(icons).map((word) => ({ word, key: `#${word}`, w: cell, h: cell })),
    Object.entries(lines).map(([word, own]) => {
      const text = own.join(" · "),
        letter = size * 0.46;
      return { word: text, key: `~${word}`, letter, w: Math.round(letter * ([...text].length - 1.7 * (own.length - 1)) + GAP), h: Math.round(letter * 1.16) };
    }),
  ).sort((a, b) => b.h - a.h);
  let x = GAP,
    y = GAP,
    row = 0;
  for (const o of list) {
    if (x + o.w + GAP > WIDE) [x, y, row] = [GAP, y + row + GAP, 0];
    Object.assign(o, { x, y });
    x += o.w + GAP;
    row = Math.max(row, o.h);
  }
  const canvas = makeCanvas(),
    TALL = y + row + GAP;
  canvas.width = WIDE;
  canvas.height = TALL;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, WIDE, TALL);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const places = new Map();
  for (const { word, key, x, y, w, h, letter } of list) {
    ctx.font = hongKong ? `900 ${Math.round(size * 0.95)}px "Microsoft JhengHei", "PingFang HK", "Noto Sans CJK TC", sans-serif` : letters[serif.has(word) ? 1 : 0].replace("PX", Math.round((letter ?? size) * 0.94));
    if (key.startsWith("#")) drawIcon(ctx, word, x, y, w);
    else if (letter) ctx.fillText(word, x + w / 2, y + h * 0.54, w);
    else if (key === POLE) {
      // Slanting bands, for the pole beside the door of a barber.
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      for (let i = -1; i < 5; i++) {
        ctx.beginPath();
        for (const [u, v] of [[0, i + 0.55], [1, i], [1, i + 0.4], [0, i + 0.95]]) ctx.lineTo(x + u * w, y + v * w * 0.8);
        ctx.fill();
      }
      ctx.restore();
    } else if (key === word) ctx.fillText(word, x + w / 2, y + h / 2 + size * 0.04, w);
    else [...word].forEach((letter, i) => ctx.fillText(letter, x + w / 2, y + (i + 0.54) * size, w));
    places.set(key, [x / WIDE, 1 - (y + h) / TALL, (x + w) / WIDE, 1 - y / TALL, w / h]);
  }
  return { canvas, places };
}

/** The material of all signs, with the picture of the words and of `more` of them. `darkness` is 1 at night. */
export function signMaterial(darkness, compact, more) {
  const { canvas, places } = drawWords(compact ? 36 : 60, compact || hongKong ? more : [...glassWords, ...(more ?? [])], undefined, compact || hongKong ? {} : { ...glassOf, ...underOf }),
    map = new T.CanvasTexture(canvas);
  map.format = T.RedFormat;
  map.anisotropy = compact ? 2 : 8;
  const material = new T.MeshLambertMaterial({ map, vertexColors: true });
  material.userData.foliage = true; // the climate leaves its colours alone
  material.userData.places = places;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.darkness = darkness;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 ink;attribute vec2 shine;varying vec3 vInk;varying vec2 vShine;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvInk=ink;vShine=shine;");
    if (hongKong) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec4 panel;varying vec4 vPanel;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPanel=panel;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vPanel;");
    }
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vInk;varying vec2 vShine;uniform float darkness;")
      .replace("#include <map_fragment>", `float letter=smoothstep(.12,.88,texture2D(map,vMapUv).r);
        if(vShine.x<0.){if(letter<.5)discard;} // only the letters, on glass`)
      .replace("#include <color_fragment>", "diffuseColor.rgb=mix(vColor.rgb,vInk,letter);")
      .replace(
        "#include <emissivemap_fragment>",
        hongKong ? "#include <emissivemap_fragment>\n" + neonLighting :
          "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.93,.82)*mix(max(vShine.x,0.),vShine.y,letter)*darkness;",
      );
  };
  material.customProgramCacheKey = () => "shop-signs";
  return material;
}

// ------------------------------------------------------------------- Drawing

const toned = ({ board, ink, shine, make }) => ({ board: new T.Color(board), ink: new T.Color(ink), shine, make });
const tones = boards.map(([board, ink, box, letter, make]) => toned({ board, ink, shine: [box, letter], make }));
const METAL = { box: new T.Color("#b9bdba"), arm: new T.Color("#3c4143"), glow: new T.Color("#fff1cf") }; // the frame of a board, and of a lamp over it
const FRAME = 0.72; // how dark the edges of a board are

/**
 * One mesh with the signs of a chunk, or null. Each of `signs` has what planSigns() returned and
 * its wall: `a` in map units, the directions ux, uz along it and nx, nz out of it, and `foot`, the
 * height of the pavement before it in units. A `lip` is how far one stands out that needs no frame, as
 * a plate is there already, and a `look` replaces its `board`.
 */
export function signsMesh(signs, material, { unit, vertical, compact }) {
  if (!signs.length) return null;
  const position = [], normal = [], color = [], ink = [], shine = [], uv = [], index = [], panel = [],
    { places } = material.userData;
  for (const sign of signs) {
    const { a, ux, uz, nx, nz, foot, s, y, wide, tall, word, board } = sign,
      look = sign.look ? toned(sign.look) : tones[board];
    // Whoever looks at a wall has its direction u to the left. All below goes from left to right.
    const [rx, rz] = [-ux, -uz],
      at = (right, out, up) => [a[0] + (s * ux + right * rx + out * nx) / unit, foot + up * vertical, a[1] + (s * uz + right * rz + out * nz) / unit];
    /** Corners from the lower left, anticlockwise. `place` is where the word is in the picture. */
    function quad(corners, n, shade, place, { swap = false, cut = false, tone = null, glow = 0 } = {}) {
      const first = position.length / 3,
        [back, front] = swap ? [look.ink, look.board] : [tone ?? look.board, look.ink],
        [box, letter] = swap ? [look.shine[1] * 0.8, look.shine[0]] : look.shine,
        dim = cut ? shade : 1;
      corners.forEach((q, i) => {
        position.push(...q);
        normal.push(...n);
        color.push(back.r * shade, back.g * shade, back.b * shade);
        ink.push(front.r * dim, front.g * dim, front.b * dim);
        shine.push(cut ? -1 : tone ? glow : box * (shade < 1 ? 0.4 : 1), letter * dim); // below 0 only the letters are drawn, see signMaterial()
        uv.push(place ? place[i === 1 || i === 2 ? 2 : 0] : 0, place ? place[i > 1 ? 3 : 1] : 0);
        if (hongKong) {
          // Both faces and their lettering use one board-local coordinate system,
          // so the inset tubing continues uninterrupted behind the text.
          if (!sign.look || tone || shade < 1) panel.push(0, 0, 0, 0);
          else {
            const x = (q[0] - a[0]) * unit, z = (q[2] - a[1]) * unit;
            const along = sign.upright ? x * nx + z * nz - OUT.from - wide / 2 : x * ux + z * uz - s;
            panel.push(along, (q[1] - foot) / vertical - y, wide / 2, tall / 2);
          }
        }
      });
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const [y0, y1] = [y - tall / 2, y + tall / 2];
    if (sign.glass) {
      const place = places.get(word),
        high = Math.min(tall, wide / RISE / place[4]),
        side = (high * RISE * place[4]) / 2;
      quad([at(-side, 0.03, y - high / 2), at(side, 0.03, y - high / 2), at(side, 0.03, y + high / 2), at(-side, 0.03, y + high / 2)], [nx, 0, nz], 1, place);
      for (let i = shine.length - 8; i < shine.length; i += 2) shine[i] = -1; // see signMaterial()
      continue;
    }
    if (sign.round) {
      // A lamp with a disc on each side. Heights are drawn larger, so it is flatter in these metres.
      const { r, out, half } = LAMP,
        n = compact ? 8 : 16,
        place = places.get(word),
        write = Math.min((1.66 * r) / place[4], 0.86 * r), // the height of a letter as drawn
        on = (i, off) => {
          const turn = (i / n) * 2 * Math.PI;
          return at(off, out + r * Math.cos(turn), y + (r * Math.sin(turn)) / RISE);
        };
      for (const way of [-1, 1]) {
        const off = way * half,
          face = [rx * way, 0, rz * way],
          text = [[1, -1], [-1, -1], [-1, 1], [1, 1]].map(([o, l]) => at(off + way * 0.02, out + (way * o * write * place[4]) / 2, y + (l * write) / 2 / RISE));
        // Four corners at a time, all of them on the rim.
        for (let i = 1; i < n - 1; i += 2) quad(way < 0 ? [on(0, off), on(i, off), on(i + 1, off), on(i + 2, off)] : [on(0, off), on(i + 2, off), on(i + 1, off), on(i, off)], face, 1);
        quad(text, face, 1, place);
      }
      for (let i = 0; i < n; i++) {
        const turn = ((i + 0.5) / n) * 2 * Math.PI;
        quad([on(i, half), on(i + 1, half), on(i + 1, -half), on(i, -half)], [nx * Math.cos(turn), Math.sin(turn), nz * Math.cos(turn)], FRAME);
      }
      if (!compact) quad([at(-0.04, out - r, y), at(0.04, out - r, y), at(0.04, 0, y), at(-0.04, 0, y)], [0, 1, 0], 0.4);
      continue;
    }
    if (sign.upright) {
      // Both faces look along the wall, seen from either side.
      const { from, to, half } = sign.pole ? { from: 0.4, to: 0.7, half: 0.15 } : sign.horizontal ? { from: OUT.from, to: OUT.from + wide, half: OUT.half } : OUT,
        place = places.get(sign.pole ? POLE : sign.horizontal ? word : `|${word}`),
        icon = sign.pole ? undefined : places.get(`#${iconOf[word]}`),
        head = icon ? HEAD : 0,
        high = sign.pole ? tall : Math.min(tall - head - 0.14, (wide - 0.12) / RISE / place[4]),
        side = sign.pole ? wide / 2 : (high * RISE * place[4]) / 2,
        low = sign.pole ? y0 : (y0 + y1 - head) / 2 - high / 2,
        mid = (from + to) / 2;
      for (const way of [-1, 1]) {
        const on = way * half,
          face = (o0, o1, l0, l1, off) => (way < 0 ? [[o0, l0], [o1, l0], [o1, l1], [o0, l1]] : [[o1, l0], [o0, l0], [o0, l1], [o1, l1]]).map(([o, l]) => at(on + way * off, o, l));
        quad(face(from, to, y0, y1, 0), [rx * way, 0, rz * way], 1);
        quad(face(mid - side, mid + side, low, low + high, 0.03), [rx * way, 0, rz * way], 1, place);
        if (icon) {
          // On a field of its own at the top, in the two colours the other way round.
          const half = ((HEAD - 0.1) * RISE) / 2;
          quad(face(from + 0.05, to - 0.05, y1 - HEAD + 0.02, y1 - 0.03, 0.015), [rx * way, 0, rz * way], 1, undefined, { swap: true });
          quad(face(mid - half, mid + half, y1 - HEAD + 0.05, y1 - 0.05, 0.03), [rx * way, 0, rz * way], 1, icon, { swap: true });
        }
      }
      quad([at(-half, to, y0), at(half, to, y0), at(half, to, y1), at(-half, to, y1)], [nx, 0, nz], FRAME);
      quad([at(-half, to, y1), at(half, to, y1), at(half, from, y1), at(-half, from, y1)], [0, 1, 0], FRAME);
      if (hongKong) {
        for (const h of [y0 + 0.2, y1 - 0.2]) {
          quad([at(-0.06, from, h), at(0.06, from, h), at(0.06, 0, h), at(-0.06, 0, h)], [0, 1, 0], 1, undefined, { tone: METAL.arm });
          for (const way of [-1, 1]) {
            const arm = [[from, h - 0.1], [0, h - 0.1], [0, h], [from, h]].map(([o, up]) => at(way * 0.06, o, up));
            quad(way > 0 ? arm : arm.reverse(), [rx * way, 0, rz * way], 1, undefined, { tone: METAL.arm });
          }
        }
      } else if (!compact) quad([at(-0.04, from, y1 - 0.25), at(0.04, from, y1 - 0.25), at(0.04, 0, y1 - 0.25), at(-0.04, 0, y1 - 0.25)], [0, 1, 0], 0.4);
      continue;
    }
    const lip = sign.lip ?? LIP,
      half = wide / 2;
    // A band goes on to meet its other half before the corner. The end of the wall is to the left.
    const [l, r] = sign.turn > 0 ? [-half - sign.turn, half] : [-half, half - (sign.turn ?? 0)];
    for (const f of boardFaces({ s, y, wide, tall, word, lip, ends: [l, r], make: look.make, plate: Boolean(sign.lip) }, places, { rise: RISE, compact }))
      quad([at(f.l, f.out, f.y0), at(f.r, f.out, f.y0), at(f.r, f.out, f.y1), at(f.l, f.out, f.y1)], [nx, 0, nz], f.shade ?? 1, f.place, { ...f, tone: f.tone ? METAL.box : null });
    if (sign.lip) continue; // its frame is part of the shop front
    if (look.make === "lamps" && !compact)
      for (const u of lampsOver(wide)) {
        // An arm that reaches out over the board, and the lamp at its end, which looks back at it.
        const [w, top] = [0.025, y1 + 0.16];
        quad([at(u - w, 0.55, top), at(u + w, 0.55, top), at(u + w, 0, top), at(u - w, 0, top)], [0, 1, 0], 1, undefined, { tone: METAL.arm });
        quad([at(u - 0.1, 0.62, top - 0.09), at(u + 0.1, 0.62, top - 0.09), at(u + 0.1, 0.46, top + 0.03), at(u - 0.1, 0.46, top + 0.03)], [nx * 0.6, 0.8, nz * 0.6], 1, undefined, { tone: METAL.arm });
        quad([at(u - 0.09, 0.62, top - 0.12), at(u + 0.09, 0.62, top - 0.12), at(u + 0.09, 0.62, top - 0.09), at(u - 0.09, 0.62, top - 0.09)], [nx, 0, nz], 1, undefined, { tone: METAL.glow, glow: 1 });
      }
    quad([at(l, lip, y1), at(r, lip, y1), at(half, 0, y1), at(-half, 0, y1)], [0, 1, 0], FRAME);
    if (compact) continue;
    quad([at(-half, 0, y0), at(-half, lip, y0), at(-half, lip, y1), at(-half, 0, y1)], [-rx, 0, -rz], FRAME);
    quad([at(half, lip, y0), at(half, 0, y0), at(half, 0, y1), at(half, lip, y1)], [rx, 0, rz], FRAME);
  }
  const g = new T.BufferGeometry();
  if (hongKong) g.setAttribute("panel", new T.Float32BufferAttribute(panel, 4));
  for (const [name, list, size] of [["position", position, 3], ["normal", normal, 3], ["color", color, 3], ["ink", ink, 3], ["shine", shine, 2], ["uv", uv, 2]])
    g.setAttribute(name, new T.Float32BufferAttribute(list, size));
  g.setIndex(index);
  const mesh = new T.Mesh(g, material);
  mesh.name = "shop-signs";
  mesh.receiveShadow = true;
  return mesh;
}
