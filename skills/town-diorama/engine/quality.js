const desktop = {
  mobile: false,
  interval: 0, // Follow the display.
  ratio: 1.65,
  pixels: Infinity,
  shadows: 3072,
  antialias: true,
  samples: 2, // for the lens
  power: "high-performance",
};
const mobile = {
  mobile: true,
  interval: 1000 / 20,
  ratio: 1.35,
  pixels: 1_300_000, // Large tablets drop below the ratio above.
  shadows: 1536,
  antialias: false,
  samples: 0,
  power: "low-power",
};

/**
 * Phones and tablets, judged by the device rather than the window. A laptop
 * with a touchscreen still has a fine primary pointer and counts as a desktop.
 */
export function isMobile({ navigator, matchMedia } = window) {
  return (
    matchMedia("(pointer: coarse)").matches ||
    Boolean(navigator.userAgentData?.mobile) ||
    /Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // An iPad with a trackpad introduces itself as a Mac.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}
export const createQuality = (onMobile = isMobile()) =>
  onMobile ? mobile : desktop;

/** Device pixels per CSS pixel within the limits of the ratio and the budget. */
export function pixelRatio({ ratio, pixels }, width, height, device) {
  return Math.min(
    ratio,
    device || 1,
    Math.sqrt(pixels / Math.max(1, width * height)),
  );
}

/** A coarser shadow map needs a larger offset to stay free of stripes. */
export const shadowOffset = ({ shadows }) => desktop.shadows / shadows;
