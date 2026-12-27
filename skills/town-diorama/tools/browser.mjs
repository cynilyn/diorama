// The browser that takes the pictures and tries out the page: Chrome or Edge, whichever is there.
import { chromium } from "playwright-core";

export async function openBrowser() {
  // Without these a browser that nobody sees may draw with the processor, which takes minutes.
  const args = ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])],
    failed = [];
  for (const channel of ["msedge", "chrome", undefined])
    try {
      return await chromium.launch({ channel, args });
    } catch (error) {
      failed.push(error.message.split("\n")[0]);
    }
  throw new Error(`No browser. Install Chrome or Edge, or run npx playwright-core install chromium.\n${failed.join("\n")}`);
}

/** One reads Korean and the other English, so that the pictures and the check see the page in both. */
export const DEVICES = {
  pc: { viewport: { width: 1600, height: 850 }, locale: "ko-KR" },
  phone: { viewport: { width: 390, height: 844 }, locale: "en-US", deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

/** Opens the page of a town and waits until it has begun to draw. If it cannot, throws at once and tells why. */
export async function start(page, url) {
  let fail;
  const failed = new Promise((_, reject) => {
    fail = (text) => reject(new Error(`The page does not start: ${text.slice(0, 600)}`));
  });
  const thrown = (error) => fail(error.message),
    told = (message) => message.type() === "error" && fail(message.text());
  page.on("pageerror", thrown).on("console", told);
  try {
    await page.goto(url);
    await Promise.race([failed, page.waitForSelector("body.region", { timeout: 90_000 })]);
  } finally {
    page.off("pageerror", thrown).off("console", told);
  }
}

/** Runs in a page. The share of pixels that differ clearly between two pictures. */
export async function difference(pair) {
  const [a, b] = await Promise.all(pair.map(async (source) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = new OffscreenCanvas(image.width, image.height),
      context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height);
  }));
  if (a.width !== b.width || a.height !== b.height) return 1;
  let count = 0;
  for (let i = 0; i < a.data.length; i += 4)
    if (Math.max(...[0, 1, 2].map((k) => Math.abs(a.data[i + k] - b.data[i + k]))) > 12) count++;
  return count / (a.width * a.height);
}

/** Runs in the page. Resolves to whether the town is complete, once it has been still for some frames. */
export async function complete() {
  const map = document.querySelector("canvas[data-still]"),
    end = performance.now() + 60_000;
  for (let still = 0; still < 4; ) {
    if (performance.now() > end) return false;
    await new Promise((done) => requestAnimationFrame(done));
    still = map.dataset.still === "true" ? still + 1 : 0;
  }
  return true;
}
