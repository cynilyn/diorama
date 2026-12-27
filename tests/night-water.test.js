// The light of the lamps on walls and trees, what shows in the water, and the glow of a night.
import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { inside, toLine } from "#maker/geometry.mjs";
import { createGlow } from "#engine/glow.js";
import { layLamps, lightByLamps } from "#engine/lamp-light.js";
import { createMirror, hasWater, mirrorFragment } from "#engine/water-mirror.js";

const lambert = () => ({ uniforms: {}, vertexShader: T.ShaderLib.lambert.vertexShader, fragmentShader: T.ShaderLib.lambert.fragmentShader });
const near = (a, b, by, told) => assert.ok(Math.abs(a - b) <= by, `${told}: ${a} instead of ${b}`);

/** As much of a canvas as createMirror() draws on, a pixel being filled if its middle is. */
function context(wide, deep) {
  const pixels = new Float64Array(wide * deep * 4);
  let [a, , , d, e, f] = [1, 0, 0, 1, 0, 0],
    rings = [];
  const colour = (style) => style.startsWith("#")
    ? (style.length < 7 ? [...style.slice(1)].map((n) => parseInt(n + n, 16)) : [1, 3, 5].map((i) => parseInt(style.slice(i, i + 2), 16)))
    : style.match(/[\d.]+/g).map(Number);
  const lay = (i, tone) => {
    if (ctx.globalCompositeOperation === "destination-out") {
      pixels[i + 3] = 0;
      return;
    }
    for (let k = 0; k < 3; k++) pixels[i + k] = ctx.globalCompositeOperation === "lighten" ? Math.max(pixels[i + k], tone[k]) : tone[k];
    pixels[i + 3] = 255;
  };
  const each = (visit, [x0, x1, y0, y1] = [0, wide, 0, deep]) => {
    for (let y = Math.max(0, y0); y < Math.min(deep, y1); y++) for (let x = Math.max(0, x0); x < Math.min(wide, x1); x++) visit(x, y, (y * wide + x) * 4);
  };
  /** The pixels that an outline may reach. */
  const around = () => [[0, a, e], [1, d, f]].flatMap(([k, by, more]) => {
    const all = rings.flat().map((q) => q[k] * by + more);
    return [Math.floor(Math.min(...all)), Math.ceil(Math.max(...all)) + 1];
  });
  const ctx = {
    canvas: { width: wide, height: deep, pixels },
    lineWidth: 0,
    globalCompositeOperation: "source-over",
    setTransform: (...m) => ([a, , , d, e, f] = m),
    beginPath: () => (rings = []),
    moveTo: (...q) => rings.push([q]),
    lineTo: (...q) => rings.at(-1).push(q),
    arc: (x, z, r) => rings.push(Array.from({ length: 16 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 8), z + r * Math.sin((i * Math.PI) / 8)])),
    closePath() {},
    fill: () => each((x, y, i) => rings.filter((p) => inside(p, [(x + 0.5 - e) / a, (y + 0.5 - f) / d])).length % 2 && lay(i, colour(ctx.fillStyle)), around()),
    // As far as the middles of the line, which is enough here.
    stroke: () => each((x, y, i) => toLine(rings[0], [(x + 0.5 - e) / a, (y + 0.5 - f) / d]).d < ctx.lineWidth / 2 && lay(i, [0, 0, 0])),
    fillRect: () => each((x, y, i) => lay(i, colour(ctx.fillStyle))),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: ({ data }) => pixels.set(data),
    getImageData: () => ({ data: Uint8ClampedArray.from(pixels) }),
    drawImage(from, ...o) {
      const [u, v, w, h] = o.length > 4 ? o : [0, 0, from.width, from.height];
      each((x, y, i) => {
        const [p, q] = [Math.floor(u + ((x + 0.5) / wide) * w), Math.floor(v + ((y + 0.5) / deep) * h)],
          n = (Math.min(from.height - 1, q) * from.width + Math.min(from.width - 1, p)) * 4;
        lay(i, from.pixels.slice(n, n + 3));
      });
    },
  };
  return ctx;
}

test("the map for the water holds the height and the colour of what stands at a place", () => {
  const painted = context(8, 8),
    metre = 1.65 / 150,
    square = (x, z, r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
  painted.fillStyle = "#879d5d";
  painted.fillRect();
  const [cols, rows, spacing] = [5, 5, 1],
    land = 6 * metre;
  const { mirrorMap: { value: map }, mirrorWalls: { value: walls }, mirrorSize: { value: size }, mirrorFrame: { value: frame } } = createMirror({
    box: [-2, -2, 4, 4], overview: painted.canvas, cols, rows, spacing, vertical: metre, unit: 150, compact: true,
    context,
    heights: new Float32Array(cols * rows).fill(land),
    // A tower on a wider base, told in the wrong order.
    things: [{ p: square(-1, -1, 0.2), top: 60 * metre, tone: "#c08040" }, { p: square(-1, -1, 0.6), top: 20 * metre, tone: "#4060c0" }],
    cover: (x, z) => [z < 0 && x < 1 ? 0 : 1],
    woods: [[square(1, -1, 0.5)], [square(-1, 1, 0.5)]], trees: [[1.7, 1.7]],
    water: { areas: [[square(-1.3, 1, 0.3)]], streams: [{ p: [[-2, 1.4], [0, 1.4]], w: 0.2 * 150 }] },
  });
  const { data } = map.image,
    side = Math.sqrt(data.length / 4),
    at = (x, z) => {
      const [u, v] = [x * frame.z + frame.x, z * frame.w + frame.y].map((n) => Math.floor(n * side));
      return data.slice((v * side + u) * 4, (v * side + u) * 4 + 4);
    },
    metres = (x, z) => ((at(x, z)[3] / 255) * size.x) / size.y;
  near(metres(-1, -1), 60, 0.3, "the tower");
  assert.deepEqual([...at(-1, -1).slice(0, 3)], [0xc0, 0x80, 0x40]);
  near(metres(-1.4, -1), 20, 0.3, "its base");
  assert.deepEqual([...at(-1.4, -1).slice(0, 3)], [0x40, 0x60, 0xc0]);
  // Bushes and crowns of all heights, where the planting mask lets trees grow, and bushes alone elsewhere.
  const heights = (x, z, r) => Array.from({ length: 400 }, (_, i) => metres(x + r * ((i % 20) / 9.5 - 1), z + r * (Math.floor(i / 20) / 9.5 - 1)) - 6),
    crowns = heights(1.24, -1, 0.22);
  assert.ok(Math.min(...crowns) > 1 && Math.min(...crowns) < 4 && Math.max(...crowns) > 9 && Math.max(...crowns) < 11.3, `${Math.min(...crowns)} to ${Math.max(...crowns)} m`);
  assert.ok(Math.max(...heights(0.75, -1, 0.2)) < 2.2, "a bay in the wood");
  near(metres(1, 1), 6, 0.3, "the open ground");
  assert.deepEqual([...at(1, 1).slice(0, 3)], [0x87, 0x9d, 0x5d]);
  assert.equal(map.colorSpace, T.SRGBColorSpace);
  // A wood drawn across a lake and a stream grows beside them.
  assert.ok(Math.max(...heights(-0.75, 1, 0.2)) > 7, "the wood at the lake");
  near(metres(-1.3, 1), 6, 0.3, "the lake");
  near(metres(-0.7, 1.4), 6, 0.3, "the stream");
  near(metres(1.7, 1.7), 12, 0.3, "a tree");
  // Only buildings have windows, whatever colour they or the ground have.
  const built = (x, z) => walls.image.data[Math.floor((z * frame.w + frame.y) * side) * side + Math.floor((x * frame.z + frame.x) * side)];
  assert.deepEqual([[-1, -1], [-1.4, -1], [1, -1], [1, 1], [-1.3, 1]].map(([x, z]) => built(x, z)), [255, 255, 0, 0, 0]);
});

test("the image of a thing fades away from the shore, further out for a flat view and at night", () => {
  const [, reach] = mirrorFragment(false).match(/float reach=(.+?);/),
    metres = (climb, darkness = 0) => 150 * new Function("climb", "darkness", "clamp", `return ${reach}`)(climb, darkness, (n, a, b) => Math.min(b, Math.max(a, n)));
  assert.ok(metres(0.84) > 25 && metres(0.84) < 45, `${metres(0.84)} m at 40 degrees`);
  assert.ok(metres(0.36) > 2 * metres(0.84) && metres(0.84, 1) > 1.8 * metres(0.84));
});

test("only a town with water looks into it, and phones with fewer steps", () => {
  assert.ok(!hasWater({ areas: [{ kind: "wood" }], streams: [] }));
  assert.ok(hasWater({ areas: [{ kind: "water" }], streams: [] }));
  assert.ok(hasWater({ areas: [], streams: [{}] }));
  const steps = (compact) => Number(mirrorFragment(compact).match(/i<=(\d+)/)[1]);
  assert.ok(steps(true) * 2 < steps(false));
});

test("the lamps light the foot of a wall, and neither roofs, high storeys nor what lies below the ground", () => {
  const shader = lambert(),
    on = { value: 1 };
  layLamps({ map: new T.Texture(), on, box: [-2, -1, 4, 2], heights: new Float32Array(15).fill(0.5), cols: 5, rows: 3, spacing: 1, vertical: 0.011 });
  lightByLamps(shader);
  assert.equal(shader.uniforms.lampsLit, on, "it goes on and off with the windows");
  for (const text of [shader.vertexShader, shader.fragmentShader]) assert.match(text, /vLampPlace/);
  assert.match(shader.fragmentShader, /if\(lampsLit>0\.\)/, "and costs next to nothing by day");
  // Where a place is on both textures.
  const frame = ({ x, y, z, w }, [u, v]) => [u * z + x, v * w + y];
  assert.deepEqual(frame(shader.uniforms.lampsFrame.value, [-2, -1]), [0, 1]);
  assert.deepEqual(frame(shader.uniforms.lampsFrame.value, [2, 1]), [1, 0]);
  frame(shader.uniforms.lampsGroundFrame.value, [-2, 1]).forEach((n, i) => near(n, [0.1, 2.5 / 3][i], 1e-9, "a corner of the terrain"));
  near(T.DataUtils.fromHalfFloat(shader.uniforms.lampsGround.value.image.data[7]), 0.5, 1e-3, "its height");
  const reach = new Function("lampUp", "above", "up", `const {exp}=Math,smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
    return ${shader.fragmentShader.match(/float lampReach=(.+?);/)[1].replace("(vLampPlace.y-lampLand)/lampsMetre", "above").replaceAll("lampSide.y", "up")}`);
  const lit = (metres, up = 0) => reach(Math.max(0, metres), metres, up);
  assert.ok(lit(1) > 0.9 && lit(6) > 0.4 && lit(6) < 0.7 && lit(20) < 0.01, "a wall");
  assert.ok(lit(0.2, 1) > 0.9 && lit(5, 1) < 0.1, "a kerb, and a roof");
  assert.equal(lit(-5), 0, "the cut through the ground");
});

test("the glow leaves the renderer as it was, and fits the size of the picture", () => {
  const targets = [],
    size = [640, 360];
  let target = null,
    copies = 0;
  const renderer = {
    autoClear: true,
    getDrawingBufferSize: (v) => v.set(...size),
    copyFramebufferToTexture: (_, texture) => {
      copies++;
      assert.deepEqual([texture.image.width, texture.image.height], size);
    },
    setRenderTarget: (o) => (target = o),
    render({ material }) {
      assert.equal(this.autoClear, false);
      // Nothing may be read from where it is drawn.
      if (target) assert.ok(Object.values(material.uniforms).every(({ value }) => value !== target.texture));
      targets.push(target);
    },
  };
  const glow = createGlow(renderer);
  glow.draw();
  const first = [...targets];
  assert.equal(first.at(-1), null, "the last one is laid over the canvas");
  assert.ok(first.slice(0, -1).every(Boolean));
  assert.equal(target, null);
  assert.equal(renderer.autoClear, true);
  assert.deepEqual([first[0].width, first[0].height], [320, 180]);
  glow.draw();
  assert.equal(targets[first.length], first[0], "the same pictures are used again");
  let freed = 0;
  first[0].addEventListener("dispose", () => freed++);
  size[0] = 800;
  glow.draw();
  assert.equal(freed, 1);
  assert.equal(targets[2 * first.length].width, 400);
  assert.equal(copies, 3);
});
