// Recovers the ground texture of the regional map when the device cannot hold it.
// An upload that runs out of memory fails silently and leaves the zoomed-out map black.
const SIZES = [1536, 512]; // pixels on the longer side of each retry, before plain LAND
const LAND = [205, 210, 178]; // #cdd2b2, the bare ground of region.js
const SPOTS = [1 / 6, 1 / 2, 5 / 6]; // sampled across and down
const DARK = 2; // of 255, the map paints nothing this dark

let guard = null; // The viewer's { renderer, invalidate, log }.
// The { plan, canvas, compact, step, uploaded, queued } under protection. `canvas` is the
// current image, null once plain ground replaced it and nothing is left to check.
let overview = null;

/** Whether every spot of one mipmap level is black, or the level has no storage. */
function blank(gl, texture, level, width, height) {
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, level);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status === gl.FRAMEBUFFER_INCOMPLETE_ATTACHMENT) return true;
  if (status !== gl.FRAMEBUFFER_COMPLETE) return false; // cannot tell
  const w = Math.max(1, width >> level),
    h = Math.max(1, height >> level);
  const pixel = new Uint8Array(4);
  return SPOTS.every((v) =>
    SPOTS.every((u) => {
      pixel.fill(255); // A failed read must not look black.
      gl.readPixels(Math.floor(u * w), Math.floor(v * h), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return pixel[0] <= DARK && pixel[1] <= DARK && pixel[2] <= DARK;
    }),
  );
}

/**
 * Why the texture is unusable, or undefined. Leaves the bindings as they were. A lack of
 * memory can only be blamed on the texture right after it was `uploaded`.
 */
function fault({ renderer }, plan, uploaded) {
  const gl = renderer.getContext();
  if (!renderer.capabilities.isWebGL2 || gl.isContextLost()) return;
  // three.js has no public way to reach a texture's handle.
  const texture = renderer.properties.get(plan).__webglTexture;
  if (!texture) return;
  for (let i = 0; uploaded && i < 8; i++) {
    const error = gl.getError();
    if (error === gl.OUT_OF_MEMORY) return "out of memory";
    if (error === gl.NO_ERROR) break;
  }
  const { width, height } = plan.image;
  const longest = Math.max(width, height);
  const fit = Math.min(1, renderer.capabilities.maxTextureSize / longest);
  const size = [Math.floor(width * fit), Math.floor(height * fit)];
  // From afar the ground shows its small mipmaps, which can fail on their own.
  const levels = [0];
  if (plan.generateMipmaps) levels.push(Math.max(0, Math.floor(Math.log2(longest * fit)) - 3));

  const [drawn, read] = [gl.DRAW_FRAMEBUFFER_BINDING, gl.READ_FRAMEBUFFER_BINDING].map((name) => gl.getParameter(name));
  const buffer = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
  const probe = gl.createFramebuffer();
  try {
    // For drawing as well. With the reading one alone, Chromium's software renderer now and
    // then loses the samples of the canvas, and draws nothing from then on.
    gl.bindFramebuffer(gl.FRAMEBUFFER, probe);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    if (levels.some((level) => blank(gl, texture, level, ...size))) return "black";
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn);
    if (read !== drawn) gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.deleteFramebuffer(probe);
  }
}

/** An opaque copy of the canvas, or null if the device cannot make one. */
function copy(canvas, size) {
  const longest = Math.max(canvas.width, canvas.height);
  if (!longest) return null;
  const scale = Math.min(1, size / longest);
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(canvas.width * scale));
  small.height = Math.max(1, Math.round(canvas.height * scale));
  try {
    const ctx = small.getContext("2d", { alpha: false });
    if (ctx) {
      ctx.fillStyle = `rgb(${LAND})`; // in case the source was lost too
      ctx.fillRect(0, 0, small.width, small.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(canvas, 0, 0, small.width, small.height);
      return small;
    }
  } catch (error) {
    guard.log(`overview copy failed: ${error.message}`);
  }
  small.width = small.height = 0;
  return null;
}

/** Replace the painting by the next smaller copy, at last by one pixel of plain ground. */
function shrink(reason) {
  const { plan, canvas } = overview;
  let small = null;
  while (!small && overview.step < SIZES.length) small = copy(canvas, SIZES[overview.step++]);
  overview.canvas = small;
  // Plain pixels need no canvas context, which may be what the device ran out of.
  const image = small ?? new ImageData(new Uint8ClampedArray([...LAND, 255]), 1, 1);
  plan.dispose(); // The storage of a texture cannot change its size.
  plan.image = image;
  plan.needsUpdate = true;
  canvas.width = canvas.height = 0; // Phones free the pixels late otherwise.
  const next = small ? `retrying at ${small.width} x ${small.height}` : "using plain ground";
  guard.log(`overview ${reason}, ${next}`);
  guard.invalidate();
}

function check(target) {
  target.queued = false;
  if (!guard || overview !== target || !target.canvas) return;
  const { uploaded } = target;
  target.uploaded = false;
  const reason = fault(guard, target.plan, uploaded);
  if (reason) shrink(reason);
  else if (uploaded) guard.log("overview uploaded");
}

/** Check once after the current frame, however often it is asked for until then. */
function queueCheck(target) {
  if (!target.canvas || target.queued) return;
  target.queued = true;
  queueMicrotask(() => check(target));
}

/** Call once, right after creating the renderer. The address option ?diagnostics logs. */
export function guardTerrain(renderer, canvas, invalidate) {
  const verbose = new URLSearchParams(globalThis.location?.search).has("diagnostics");
  guard = {
    renderer,
    invalidate,
    log: verbose ? (text) => console.info(`[terrain] ${text}`) : () => {},
  };
  canvas.addEventListener("webglcontextlost", () => {
    guard.log("context lost");
    // Phones mostly lose it for want of memory, so come back with less, but only once.
    if (overview?.compact && overview.step === 0) shrink("lost");
  });
  // three.js uploads every texture again with the next frame, which checks this one.
  canvas.addEventListener("webglcontextrestored", () => {
    guard.log("context restored");
    invalidate();
  });
}

/**
 * Check each upload of the overview once, and retry a failed one at smaller sizes.
 * `overviewCanvas` is the image of `plan`. A retry empties it, so do not use it later.
 */
export function protectOverview(plan, overviewCanvas, compact) {
  const target = { plan, canvas: overviewCanvas, compact, step: 0, uploaded: false, queued: false };
  overview = target;
  // The upload happens in the middle of a frame. A microtask runs right after it.
  plan.onUpdate = () => {
    target.uploaded = true;
    queueCheck(target);
  };
}

/**
 * Check the overview again, since a texture that was sound at first can turn black later.
 * This reads pixels back, so call it from the frame that ends a zoom out, not from each one.
 */
export function recheckOverview(plan) {
  if (guard && overview?.plan === plan) queueCheck(overview);
}
