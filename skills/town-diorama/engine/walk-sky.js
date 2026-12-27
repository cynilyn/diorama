// The sky of a walk: CSS gradients on the canvas element, seen through the parts of
// the picture that the renderer leaves transparent. It costs no draw call, and is
// written again only when the view turns or the air changes colour.

const RAD = Math.PI / 180;
const STEEP = 85 * RAD; // tangents grow without end beyond this

// Thin high cloud: heading, elevation, half width and half height in degrees, and
// strength. Pairs overlap so that no streak is a plain ellipse. Phones get the
// first ones only.
const WISPS = [
  [18, 27, 30, 2.6, 1], [34, 30, 22, 1.8, 0.8],
  [142, 25, 32, 2.4, 0.9], [160, 28.5, 20, 1.7, 0.7],
  [262, 29, 30, 2.8, 1], [280, 25.5, 24, 1.8, 0.8],
  [78, 38, 27, 3, 0.7], [208, 36, 30, 3.2, 0.7], [322, 40, 28, 3, 0.7],
];
const MOBILE_WISPS = 6;

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function smooth(v, from, to) {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
}
const rgba = (color, alpha) =>
  `rgba(${color.map((v) => Math.round(v)).join(",")},${+alpha.toFixed(3)})`;
const hexOf = (air) => "#" + air.toString(16).padStart(6, "0");

/**
 * Colours of the whole sky from the one of the air at the horizon (0xrrggbb), so
 * that hour and weather carry over: blue air is a clear day, grey air is overcast,
 * warm air is a low sun, and dark air is night.
 */
export function skyTones(air) {
  const horizon = [air >> 16, (air >> 8) & 255, air & 255];
  const [r, g, b] = horizon.map((v) => v / 255);
  const day = smooth(0.2126 * r + 0.7152 * g + 0.0722 * b, 0.25, 0.7),
    clear = smooth(b - r, 0.05, 0.14),
    warm = smooth(r - b, 0.04, 0.2);
  const grey = horizon.map((v, i) => v * [0.86, 0.89, 0.93][i]),
    dark = horizon.map((v, i) => v * [0.5, 0.58, 0.66][i]);
  const bright = mix(mix(grey, [112, 160, 203], clear), [126, 142, 176], warm * 0.85);
  return {
    horizon,
    zenith: mix(dark, bright, day),
    glow: mix([150, 176, 214], mix([255, 252, 240], [255, 205, 150], warm), day),
    glowAlpha: 0.08 + day * (0.06 + 0.16 * clear + 0.26 * warm),
    cloud: mix([112, 134, 164], mix([255, 255, 255], [255, 226, 204], warm), day),
    cloudAlpha: 0.07 + day * (0.09 + 0.2 * clear + 0.12 * warm),
  };
}

/** Height on the screen, in percent from the top, of an elevation in radians. */
export function skyline(elevation, pitch, fov) {
  const angle = Math.max(-STEEP, Math.min(STEEP, elevation - pitch));
  return 50 - (50 * Math.tan(angle)) / Math.tan((fov * RAD) / 2);
}

/**
 * The layers as a CSS background-image. `yaw` and headings turn left from north like
 * the camera, `fov` is vertical and in degrees, and `sun` is { heading, elevation }
 * or null. Up to `haze` degrees the sky has exactly the colour of the air, because
 * whatever stands at the end of the view has faded into that.
 */
export function paintSky({
  air, pitch, yaw, fov, width, height, sun = null, haze = 8, mobile = false,
}) {
  const tones = skyTones(air);
  const lens = height / 2 / Math.tan((fov * RAD) / 2); // pixels per unit of tangent
  const at = (degrees) => skyline(degrees * RAD, pitch, fov).toFixed(2) + "%";

  /** A soft ellipse at a direction, or nothing where it would be out of view. */
  function patch(heading, elevation, rx, ry, color, alpha) {
    const turn = heading - yaw,
      ahead = Math.cos(turn) * Math.cos(elevation),
      up = Math.sin(elevation);
    const depth = ahead * Math.cos(pitch) + up * Math.sin(pitch);
    if (depth < 0.2) return [];
    const x = width / 2 - (Math.sin(turn) * Math.cos(elevation) * lens) / depth,
      y = height / 2 - ((up * Math.cos(pitch) - ahead * Math.sin(pitch)) * lens) / depth;
    if (x + rx < 0 || x - rx > width || y + ry < 0 || y - ry > height) return [];
    return [
      `radial-gradient(ellipse ${rx.toFixed(1)}px ${ry.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px,` +
        `${rgba(color, alpha)},${rgba(color, alpha * 0.42)} 48%,${rgba(color, 0)})`,
    ];
  }

  const { horizon, zenith } = tones;
  const wisps = (mobile ? WISPS.slice(0, MOBILE_WISPS) : WISPS).flatMap(
    ([heading, elevation, rx, ry, strength]) =>
      patch(
        heading * RAD, elevation * RAD, rx * RAD * lens, ry * RAD * lens,
        tones.cloud, tones.cloudAlpha * strength,
      ),
  );
  const glow = sun
    ? patch(sun.heading, sun.elevation, lens * 1.25, lens * 0.95, tones.glow, tones.glowAlpha)
    : [];
  return [
    // Haze over everything else, solid from its upper edge down.
    `linear-gradient(${rgba(horizon, 0)} ${at(haze + 16)},${rgba(horizon, 0.55)} ${at(haze + 7)},${rgba(horizon, 1)} ${at(haze)})`,
    ...wisps,
    ...glow,
    "linear-gradient(" +
      [[90, 1], [52, 0.82], [32, 0.55], [18, 0.26], [haze, 0]]
        .map(([degrees, t]) => `${rgba(mix(horizon, zenith, t), 1)} ${at(degrees)}`)
        .join(",") +
      ")",
  ].join(",");
}

/**
 * Keeps the sky on `backdrop`, the element of the canvas. walk.css shows it during
 * walks only; a browser that refuses the image still gets the plain colour.
 */
export function createWalkSky(backdrop, { haze, mobile } = {}) {
  let last = [];
  return {
    /**
     * The plain colour, until the first frame knows the view. It is a picture as well: when
     * Chromium was photographed in the first frames of a walk that began with a colour alone, it went on showing that.
     */
    show(air) {
      const plain = hexOf(air);
      backdrop.style.setProperty("--walk-air", plain);
      backdrop.style.setProperty("--walk-sky", `linear-gradient(${plain},${plain})`);
    },
    /** Follow the view. Returns whether anything had to be written. */
    aim(air, camera, width, height, toSun = null) {
      const { x: pitch, y: yaw } = camera.rotation;
      let sun = null;
      if (toSun && (toSun.x || toSun.y || toSun.z))
        sun = {
          heading: Math.atan2(-toSun.x, -toSun.z),
          elevation: Math.atan2(toSun.y, Math.hypot(toSun.x, toSun.z)),
        };
      // The clock moves the sun a little every frame. Half a degree is enough.
      const step = (angle) => Math.round(angle / RAD / 0.5);
      const next = [
        air, pitch, yaw, camera.fov, width, height,
        sun && step(sun.heading), sun && step(sun.elevation),
      ];
      if (next.every((v, i) => v === last[i])) return false;
      if (air !== last[0]) this.show(air);
      last = next;
      backdrop.style.setProperty(
        "--walk-sky",
        paintSky({ air, pitch, yaw, fov: camera.fov, width, height, sun, haze, mobile }),
      );
      return true;
    },
    hide() {
      last = [];
      backdrop.style.removeProperty("--walk-air");
      backdrop.style.removeProperty("--walk-sky");
    },
  };
}
