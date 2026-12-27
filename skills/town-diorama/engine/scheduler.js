const LEAD = 14; // Hand over from the timer to the display about a frame early.
const CARRY = 8; // Lateness in ms the next frame may make up, to hold the rate.
const LONGEST = 0.1; // seconds one frame may advance the scene

/**
 * Draws on demand. `draw(now, dt)` returns the milliseconds until it wants its
 * next frame, or undefined to sleep: then no timer or animation frame is left. Less than 0 tells that it has
 * drawn nothing and has more to do: it goes on with the next frame of the display, unless somebody asked for one meanwhile.
 * `interval` caps the rate of every other frame, whoever asks for it. `asked()` is called as soon as somebody
 * asks for one, as it may be drawn a while later.
 */
export function createScheduler(
  draw,
  { interval = 0, host = globalThis, asked = () => {} } = {},
) {
  const nominal = interval ? interval / 1000 : 1 / 60;
  const blocks = new Set();
  let request = 0,
    timer = 0,
    base = -Infinity, // the slot of the last frame
    due = Infinity,
    last = 0,
    fresh = true, // The time since the last frame was spent asleep.
    drawing = false,
    again = false;

  function disarm() {
    if (request) host.cancelAnimationFrame(request);
    if (timer) host.clearTimeout(timer);
    request = timer = 0;
  }
  function arm() {
    if (timer) host.clearTimeout(timer);
    timer = 0;
    if (request || blocks.size || due === Infinity) return;
    const wait = due - host.performance.now();
    if (wait > LEAD + 4)
      timer = host.setTimeout(() => {
        timer = 0;
        arm();
      }, wait - LEAD);
    else request = host.requestAnimationFrame(tick);
  }
  function tick(now) {
    request = 0;
    if (now < due - 1) arm();
    else run(now);
  }
  function run(now) {
    const dt = fresh
      ? nominal
      : Math.min(LONGEST, Math.max(0, now - last) / 1000);
    base = fresh ? now : Math.max(due, now - CARRY);
    last = now;
    due = Infinity;
    fresh = true;
    again = false;
    drawing = true;
    let gap;
    try {
      gap = draw(now, dt);
    } finally {
      drawing = false;
    }
    if (again) {
      gap = 0;
      asked();
    }
    if (gap === undefined) return;
    fresh = gap > LONGEST * 1000;
    due = gap < 0 ? now : base + Math.max(interval, gap);
    arm();
  }
  /** Ask for a frame as soon as the cap allows. Cheap to call on every event. */
  function wake() {
    if (drawing) {
      again = true;
      return;
    }
    asked();
    const soon = base + interval;
    if (soon >= due && (request || timer)) return;
    due = Math.min(due, soon);
    arm();
  }
  return {
    wake,
    /** Draw the first frame right away, unless the page is out of sight. */
    start() {
      if (blocks.size) wake();
      else {
        disarm();
        run(host.performance.now());
      }
    },
    /**
     * Stop every frame while any reason holds. The time in between is dropped,
     * so the scene continues where it stopped. Returns true if frames resume.
     */
    block(reason, on) {
      if (on) {
        blocks.add(reason);
        disarm();
        return false;
      }
      if (!blocks.delete(reason) || blocks.size) return false;
      fresh = true;
      wake();
      return true;
    },
  };
}

/**
 * What a frame of the town answers to createScheduler(). `rest` is its wait once the town is complete and the
 * view stands still. As long as more is `building`, only a frame that `drew` leaves the display and the graphics card their time.
 */
export function waitAfter({ moving, building, drew, rest }) {
  if (moving) return 0;
  if (building) return drew ? 0 : -1;
  return rest;
}

/** Block the scheduler while nobody can see the canvas or its context is lost. */
export function pauseUnseen(canvas, scheduler, onReturn) {
  const block = (reason, on) => {
    if (scheduler.block(reason, on)) onReturn();
  };
  const hidden = () => block("hidden", document.hidden);
  document.addEventListener("visibilitychange", hidden);
  if (document.hidden) hidden();
  canvas.addEventListener("webglcontextlost", () => block("context", true));
  canvas.addEventListener("webglcontextrestored", () =>
    block("context", false),
  );
  if (window.IntersectionObserver)
    new IntersectionObserver((entries) =>
      block("offscreen", !entries.at(-1).isIntersecting),
    ).observe(canvas);
}
