// One crisp crop of the painted ground around the middle of a very near view. A close-up
// tile of region.js spreads its pixels over 1.8 km, too few for the paths of a courtyard.
// The terrain shader itself swaps the colour, so the crop follows every triangle and chunk
// edge without geometry that could z-fight, and keeps the light, shadows and night.
import { Vector3, Vector4, Matrix4 } from "three";

export const FINE = 0.1; // metres per pixel of the crop, at best
export const COARSE = 0.6; // and at worst, half of what a tile has
const SETTLE = 180; // ms that the camera has to stand still
const SPARE = 1.25; // how much more than the view a crop covers, for short pans
const DRIFT = 0.06; // of its side, that a crop may always be off centre
const [ENTER, LEAVE] = [1.3, 1.5]; // widest view, in sides of the largest crop

/** Shared by all terrain materials. A rect (x, z, width, depth) of no depth is off. */
export const focusUniforms = () => ({
  focusMap: { value: null },
  focusRect: { value: new Vector4(0, 0, 0, 0) }, // nothing yet: the last one would be 1
});
export const focusHead = "\nuniform sampler2D focusMap;uniform vec4 focusRect;";
/** Belongs right after the map, before anything that reads or tints its colour. */
export const focusFragment = `
  if(focusRect.w>0.){
    vec2 focusAt=(vPlan-focusRect.xy)/focusRect.zw;
    vec2 focusEdge=min(focusAt,1.-focusAt);
    vec3 focusTone=texture2D(focusMap,vec2(focusAt.x,1.-focusAt.y)).rgb*diffuse;
    diffuseColor.rgb=mix(diffuseColor.rgb,focusTone,smoothstep(0.,.04,min(focusEdge.x,focusEdge.y)));
  }`;

const near = new Vector3(),
  far = new Vector3();
/** Where a point of the screen meets the level `y`, or null at the horizon. */
function meet(camera, u, v, y) {
  near.set(u, v, -1).unproject(camera);
  far.set(u, v, 1).unproject(camera).sub(near);
  if (far.y > -0.01 * far.length()) return null;
  const t = (y - near.y) / far.y;
  return [near.x + far.x * t, near.z + far.z * t];
}
/** The middle of the view on the ground, and the width and depth of all it shows. */
export function footprint(camera, ground) {
  let y = 0,
    at = null;
  for (let i = 0; i < 4; i++) {
    at = meet(camera, 0, 0, y);
    if (!at) return null;
    y = ground(...at);
  }
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => meet(camera, u, v, y));
  const extent = (k) => {
    const list = corners.map((p) => p[k]);
    return Math.max(...list) - Math.min(...list);
  };
  return { x: at[0], z: at[1], w: extent(0), d: extent(1) };
}

/**
 * `context(w, h)` returns that of a new canvas, `texture(canvas)` its texture and
 * `draw(ctx, [x, z, w, d])` paints the ground. `invalidate()` asks for one frame, whose
 * update() paints the crop. There is one timer while a crop is due, and none otherwise.
 */
export function createFocusGround({
  uniforms, unit, compact, ground, context, texture, draw, invalidate,
}) {
  const pixels = compact ? 1024 : 2048,
    least = (FINE * pixels) / unit,
    most = (COARSE * pixels) / unit;
  const rect = uniforms.focusRect.value,
    matrix = new Matrix4(),
    last = new Matrix4();
  let ctx = null,
    timer = 0,
    seen = false,
    ready = false,
    broken = false;

  function cancel() {
    clearTimeout(timer);
    timer = 0;
    ready = false;
  }
  /** Free the pixels here and on the graphics card. */
  function release() {
    cancel();
    seen = false;
    if (!ctx) return;
    uniforms.focusMap.value.dispose();
    uniforms.focusMap.value = null;
    rect.set(0, 0, 0, 0);
    ctx.canvas.width = ctx.canvas.height = 0; // phones free the pixels late otherwise
    ctx = null;
  }
  const sideOf = ({ w, d }) => Math.min(most, Math.max(least, Math.max(w, d) * SPARE));
  function stale(view) {
    if (!ctx) return true;
    const side = rect.z;
    if (sideOf(view) < side * 0.75) return true;
    const off = (middle, start, extent) =>
      Math.abs(middle - start - side / 2) > Math.max(DRIFT * side, (side - extent) / 2);
    return off(view.x, rect.x, view.w) || off(view.z, rect.y, view.d);
  }
  function repaint(view) {
    if (ctx) ctx.canvas.width = pixels; // same storage, but a fresh drawing state
    else {
      ctx = context(pixels, pixels);
      if (!ctx) {
        broken = true; // the tiles alone will do
        return;
      }
      uniforms.focusMap.value = texture(ctx.canvas);
    }
    const side = sideOf(view);
    rect.set(view.x - side / 2, view.z - side / 2, side, side);
    draw(ctx, rect.toArray());
    uniforms.focusMap.value.needsUpdate = true;
  }

  /** Call before each frame, with the matrices of the camera up to date. */
  function update(camera) {
    if (broken) return;
    if (!camera.isOrthographicCamera) return release();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const still = seen && matrix.equals(last);
    if (still && !ready) return;
    const view = footprint(camera, ground);
    if (!view || Math.max(view.w, view.d) > most * (ctx ? LEAVE : ENTER)) {
      release();
    } else if (still) {
      ready = false;
      repaint(view);
    } else {
      cancel();
      if (stale(view))
        timer = setTimeout(() => {
          timer = 0;
          ready = true;
          invalidate();
        }, SETTLE);
    }
    last.copy(matrix);
    seen = true;
  }
  return {
    update, release,
    /** Whether the ground is about to be painted sharply, though nothing moves any more. */
    waiting: () => Boolean(timer) || ready,
  };
}
