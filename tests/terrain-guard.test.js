import test from "node:test";
import assert from "node:assert/strict";
import { CanvasTexture } from "three";
import { guardTerrain, protectOverview, recheckOverview } from "#engine/terrain-guard.js";

const settle = () => new Promise((done) => setImmediate(done));

/** A viewer whose uploads hold `color(level)`; `upload()` stands for the frame doing one. */
function viewer(t, options = {}) {
  const { compact = false, color = () => 120, status = "COMPLETE", webgl2 = true } = options;
  let { contexts = Infinity } = options; // how many canvases get one
  const calls = { reads: 0, repaints: 0, disposed: 0, drawn: [], fills: [] };
  const state = { framebuffer: "scene", drawing: "scene", split: 0, buffer: "pack", errors: [], lost: false, color, status };
  let level = 0;
  const gl = {
    NO_ERROR: 0,
    OUT_OF_MEMORY: 1285,
    FRAMEBUFFER: "both",
    READ_FRAMEBUFFER: "read",
    READ_FRAMEBUFFER_BINDING: "framebuffer",
    DRAW_FRAMEBUFFER_BINDING: "drawing",
    PIXEL_PACK_BUFFER_BINDING: "buffer",
    FRAMEBUFFER_COMPLETE: "COMPLETE",
    FRAMEBUFFER_INCOMPLETE_ATTACHMENT: "INCOMPLETE",
    isContextLost: () => state.lost,
    getError: () => state.errors.shift() ?? 0,
    getParameter: (name) => state[name],
    createFramebuffer: () => (state.probe = "probe"),
    deleteFramebuffer: () => (state.probe = null),
    bindFramebuffer(target, value) {
      assert.ok(target === "both" || target === "read", target);
      state.framebuffer = value;
      if (target === "both") state.drawing = value;
      // Only the probe or only the canvas, or a software renderer may stop drawing.
      if (state.framebuffer !== state.drawing) state.split++;
    },
    bindBuffer: (target, value) => (state.buffer = value),
    framebufferTexture2D: (...args) => (level = args[4]),
    checkFramebufferStatus: () => state.status,
    readPixels(x, y, w, h, format, type, out) {
      assert.equal(state.framebuffer, "probe");
      assert.equal(state.buffer, null);
      calls.reads++;
      const value = state.color(level, calls.reads);
      if (value !== null) out.set([value, value, value, 255]);
    },
  };
  const renderer = {
    capabilities: { isWebGL2: webgl2, maxTextureSize: 4096 },
    properties: { get: () => ({ __webglTexture: "texture" }) },
    getContext: () => gl,
  };
  const { document, ImageData } = globalThis;
  t.after(() => Object.assign(globalThis, { document, ImageData }));
  globalThis.ImageData = class {
    constructor(data, width, height) {
      Object.assign(this, { data, width, height });
    }
  };
  globalThis.document = {
    createElement: () => ({
      getContext(kind, options) {
        assert.equal(options.alpha, false);
        if (contexts-- <= 0) return null;
        return {
          fillRect: (...box) => calls.fills.push(box),
          drawImage: (image, x, y, w, h) => calls.drawn.push([image.width, image.height, w, h]),
        };
      },
    }),
  };
  const canvas = new EventTarget();
  const source = { width: 3000, height: 4096 };
  const plan = new CanvasTexture(source);
  plan.addEventListener("dispose", () => calls.disposed++);
  guardTerrain(renderer, canvas, () => calls.repaints++);
  protectOverview(plan, source, compact);
  const upload = () => (plan.onUpdate(plan), settle());
  const recheck = () => (recheckOverview(plan), settle());
  return { calls, state, canvas, source, plan, upload, recheck };
}
function plain({ plan, source }) {
  assert.deepEqual([plan.image.width, plan.image.height], [1, 1]);
  assert.deepEqual([...plan.image.data], [205, 210, 178, 255]);
  assert.deepEqual([source.width, source.height], [0, 0]);
}
function shrunk({ calls, plan, source }) {
  assert.deepEqual([plan.image.width, plan.image.height], [1125, 1536]);
  assert.deepEqual(calls.drawn, [[3000, 4096, 1125, 1536]]);
  assert.deepEqual(calls.fills, [[0, 0, 1125, 1536]]); // opaque below the copy
  assert.deepEqual([source.width, source.height], [0, 0]);
  assert.equal(calls.disposed, 1);
  assert.equal(calls.repaints, 1);
}
const kept = ({ calls, plan, source }) => {
  assert.equal(plan.image, source);
  assert.equal(source.height, 4096);
  assert.equal(calls.repaints, 0);
};

test("a sound upload is checked once, after the frame, and stays", async (t) => {
  const view = viewer(t);
  const done = view.upload();
  assert.equal(view.calls.reads, 0); // The frame is still being drawn.
  await done;
  assert.equal(view.calls.reads, 2);
  kept(view);
});

test("repeated failures end at plain ground without further checks", async (t) => {
  const view = viewer(t, { color: () => 0 });
  const { calls, plan, upload, recheck } = view;
  const { version } = plan;
  await upload();
  shrunk(view);
  assert.ok(plan.version > version);
  const middle = plan.image;
  await upload();
  assert.deepEqual([plan.image.width, plan.image.height], [375, 512]);
  assert.deepEqual(calls.drawn[1], [1125, 1536, 375, 512]);
  assert.deepEqual([middle.width, middle.height], [0, 0]);
  const last = plan.image;
  await upload();
  plain(view);
  assert.deepEqual([last.width, last.height], [0, 0]);
  const { image } = plan;
  const { reads } = calls;
  for (let i = 0; i < 3; i++) {
    await upload();
    await recheck();
  }
  assert.equal(plan.image, image);
  assert.equal(calls.reads, reads);
  assert.equal(calls.disposed, 3);
  assert.equal(calls.repaints, 3);
});

test("a texture that turns black after a clean upload is found by a recheck", async (t) => {
  const view = viewer(t);
  await view.upload();
  await view.recheck();
  kept(view);
  view.state.color = () => 0;
  await settle();
  kept(view); // Nothing looks by itself.
  const done = view.recheck();
  kept(view); // The frame is still being drawn.
  await done;
  shrunk(view);
  view.state.color = () => 120;
  await view.upload();
  await view.recheck();
  shrunk(view); // The smaller copy is sound and stays.
});

test("an upload and rechecks in one frame share a check", async (t) => {
  const view = viewer(t);
  recheckOverview(view.plan);
  recheckOverview(view.plan);
  await view.upload();
  assert.equal(view.calls.reads, 2);
  recheckOverview(new CanvasTexture({ width: 1, height: 1 })); // not the overview
  await settle();
  assert.equal(view.calls.reads, 2);
});

test("a recheck does not blame the overview for memory that others lacked", async (t) => {
  const view = viewer(t);
  await view.upload();
  view.state.errors.push(1285);
  await view.recheck();
  kept(view);
});

test("without canvas contexts the ground turns plain at once", async (t) => {
  const view = viewer(t, { color: () => 0, contexts: 0 });
  await view.upload();
  plain(view);
  assert.equal(view.calls.disposed, 1);
  assert.equal(view.calls.repaints, 1);
});

test("black mipmaps alone count, a few black spots do not", async (t) => {
  const mips = viewer(t, { color: (level) => (level ? 0 : 120) });
  await mips.upload();
  shrunk(mips);
  const spots = viewer(t, { color: (level, read) => (read % 9 ? 0 : 120) });
  await spots.upload();
  kept(spots);
});

test("missing storage and lack of memory count as failures", async (t) => {
  const missing = viewer(t, { status: "INCOMPLETE" });
  await missing.upload();
  shrunk(missing);
  const memory = viewer(t);
  memory.state.errors.push(1282, 1285);
  await memory.upload();
  shrunk(memory);
});

test("an inconclusive check changes nothing", async (t) => {
  const cases = [{ status: "UNSUPPORTED" }, { color: () => null }, { webgl2: false, color: () => 0 }];
  for (const options of cases) {
    const view = viewer(t, options);
    await view.upload();
    kept(view);
  }
  const lost = viewer(t, { color: () => 0 });
  lost.state.lost = true;
  await lost.upload();
  kept(lost);
});

test("the bindings survive a check", async (t) => {
  for (const color of [() => 120, () => 0]) {
    const { state, upload } = viewer(t, { color });
    await upload();
    assert.deepEqual([state.framebuffer, state.drawing, state.split], ["scene", "scene", 0]);
    assert.equal(state.buffer, "pack");
    assert.equal(state.probe, null);
  }
  // Two that differed before still do.
  const { state, upload } = viewer(t);
  state.framebuffer = "source";
  await upload();
  assert.deepEqual([state.framebuffer, state.drawing], ["source", "scene"]);
});

test("a lost context shrinks the overview on phones only", (t) => {
  const phone = viewer(t, { compact: true });
  phone.canvas.dispatchEvent(new Event("webglcontextlost"));
  phone.canvas.dispatchEvent(new Event("webglcontextlost"));
  shrunk(phone);
  const desktop = viewer(t);
  desktop.canvas.dispatchEvent(new Event("webglcontextlost"));
  kept(desktop);
});

test("a restored context repaints and checks the new upload", async (t) => {
  const view = viewer(t);
  await view.upload();
  view.canvas.dispatchEvent(new Event("webglcontextrestored"));
  assert.equal(view.calls.repaints, 1);
  view.calls.repaints = 0;
  view.state.color = () => 0;
  await view.upload();
  shrunk(view);
});
