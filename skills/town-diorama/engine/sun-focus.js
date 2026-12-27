import { Vector3 } from "three";

const WIDEST = 64 / Math.SQRT2; // Half size from which the overview framing serves.
const SLACK = 1.2; // Room to pan before the shadows have to follow.
const DRIFT = 0.1; // Radians the light may turn before the depth range is refitted.
const FINEST = 0.04; // Least share of the overview's depth bias, as on walks.
const FINEST_NORMAL = 0.08;
const up = new Vector3(0, 1, 0);

/**
 * Fits the one shadow map of the regional map to the ground in view, for shadows as
 * fine as the zoom. Everything between the heights `low` and `high` is covered. The
 * map is drawn again only once the view leaves the fitted square, or needs less than
 * half of it. The light keeps its direction, and wide views keep the usual framing.
 */
export function createSunFocus({ sun, shadowMap, low, high }) {
  const { shadow, target } = sun;
  const lens = shadow.camera;
  const x = new Vector3(),
    y = new Vector3(),
    toSun = new Vector3(),
    offset = new Vector3(),
    fittedSun = new Vector3(),
    forward = new Vector3(),
    middle = new Vector3();
  const points = Array.from({ length: 8 }, () => new Vector3());
  let usual = null, // The overview framing, held while a closer one is in use.
    half = 0,
    depth = 0;

  function frame(range, bias, normalBias) {
    Object.assign(lens, range);
    lens.updateProjectionMatrix();
    Object.assign(shadow, { bias, normalBias });
    shadowMap.needsUpdate = true;
  }
  /** Move the light along with its target. */
  function aim(point) {
    offset.subVectors(sun.position, target.position); // `toSun` must stay a unit vector.
    target.position.copy(point);
    sun.position.copy(point).add(offset);
    target.updateMatrixWorld();
  }
  /** Return to the overview framing, also before anyone else adjusts the shadows. */
  function release() {
    if (!usual) return false;
    aim(usual.middle);
    frame(usual.range, usual.bias, usual.normalBias);
    usual = null;
    return true;
  }
  /** Where the canvas corners meet the lowest and highest ground. */
  function look(camera) {
    camera.getWorldDirection(forward);
    if (forward.y > -0.1) return false;
    points.forEach((p, i) => {
      p.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0).unproject(camera);
      p.addScaledVector(forward, ((i & 4 ? high : low) - p.y) / forward.y);
    });
    return true;
  }
  function extent(axis) {
    const at = points.map((p) => p.dot(axis));
    return [Math.min(...at), Math.max(...at)];
  }
  /** Half the depth of all between both heights in the square, so no caster is cut off. */
  function slab() {
    return ((high - low) / 2 + half * y.y) / toSun.y;
  }

  /** Call before drawing, once the camera and the light are in place. */
  function update(camera) {
    toSun.subVectors(sun.position, target.position).normalize();
    if (toSun.y < 0.1 || !look(camera)) return release();
    // The axes that lookAt() gives the camera of the shadow.
    x.crossVectors(up, toSun).normalize();
    y.crossVectors(toSun, x);
    const [left, right] = extent(x),
      [bottom, top] = extent(y);
    const need = (Math.max(right - left, top - bottom) / 2) * SLACK;
    // Few sizes, so that zooming does not draw the shadows for every frame.
    const size = 2 ** (Math.ceil(2 * Math.log2(need)) / 2);
    if (usual) {
      const u = target.position.dot(x),
        v = target.position.dot(y);
      const inside =
        left >= u - half && right <= u + half && bottom >= v - half && top <= v + half;
      const steady = toSun.angleTo(fittedSun) < DRIFT && slab() <= depth;
      if (inside && size > half * 0.51 && steady) return false;
    }
    if (!(size <= WIDEST * 1.001)) return release();

    if (!usual) {
      const { left, right, top, bottom, near, far } = lens;
      usual = {
        range: { left, right, top, bottom, near, far },
        middle: target.position.clone(),
        bias: shadow.bias,
        normalBias: shadow.normalBias,
      };
    }
    half = size;
    fittedSun.copy(toSun);
    // Whole texels keep the edges of shadows still when the square moves.
    const texel = (2 * half) / shadow.mapSize.x;
    const u = Math.round((left + right) / 2 / texel) * texel,
      v = Math.round((bottom + top) / 2 / texel) * texel;
    const height = (low + high) / 2;
    middle
      .copy(x)
      .multiplyScalar(u)
      .addScaledVector(y, v)
      .addScaledVector(toSun, (height - v * y.y) / toSun.y);
    const reach = sun.position.distanceTo(target.position);
    aim(middle);
    depth = slab() * 1.15 + 1;
    const { range, bias, normalBias } = usual;
    const finer = (2 * half) / (range.right - range.left);
    frame(
      {
        left: -half,
        right: half,
        top: half,
        bottom: -half,
        near: reach - depth,
        far: reach + depth,
      },
      // The bias counts in shares of the depth range, the other one in units.
      (bias * Math.max(finer, FINEST) * (range.far - range.near)) / (2 * depth),
      normalBias * Math.max(finer, FINEST_NORMAL),
    );
    return true;
  }
  return { update, release };
}
