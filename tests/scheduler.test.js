import test from "node:test";
import assert from "node:assert/strict";
import { createScheduler, waitAfter } from "#engine/scheduler.js";
import { createQuality, isMobile, pixelRatio } from "#engine/quality.js";

// A 60 Hz display and timers on a clock that only moves when told to.
function fakeHost() {
  let time = 0,
    id = 0;
  const frames = new Map(),
    timers = new Map();
  return {
    performance: { now: () => time },
    requestAnimationFrame: (f) => (frames.set(++id, f), id),
    cancelAnimationFrame: (i) => frames.delete(i),
    setTimeout: (f, ms) => (timers.set(++id, [time + ms, f]), id),
    clearTimeout: (i) => timers.delete(i),
    get idle() {
      return !frames.size && !timers.size;
    },
    run(ms) {
      for (const end = time + ms; time < end; ) {
        time++;
        for (const [i, [at, f]] of [...timers])
          if (at <= time && timers.delete(i)) f();
        if (Math.floor((time * 60) / 1000) === Math.floor(((time - 1) * 60) / 1000))
          continue;
        const batch = [...frames.values()];
        frames.clear();
        for (const f of batch) f(time);
      }
    },
  };
}
function setup(options) {
  const host = fakeHost();
  const calls = [];
  const state = { gap: undefined, onDraw: null };
  const scheduler = createScheduler(
    (now, dt) => {
      calls.push({ now, dt });
      state.onDraw?.();
      return state.gap;
    },
    { host, ...options },
  );
  return { host, calls, state, scheduler };
}

test("sleeps without a pending timer or frame and wakes once", () => {
  const { host, calls, scheduler } = setup();
  scheduler.start();
  assert.equal(calls.length, 1);
  assert(host.idle);
  host.run(5000);
  assert.equal(calls.length, 1);
  for (let i = 0; i < 5; i++) scheduler.wake();
  host.run(1000);
  assert.equal(calls.length, 2);
  assert(calls[1].dt <= 0.05, "Sleep time leaked into the clock");
  assert(host.idle);
});

test("a request made while drawing gets one more frame", () => {
  const { host, calls, state, scheduler } = setup();
  state.onDraw = () => calls.length === 1 && scheduler.wake();
  scheduler.start();
  host.run(500);
  assert.equal(calls.length, 2);
  assert(host.idle);
});

test("holds 20 fps on a capped device even under constant input", () => {
  const { host, calls, state, scheduler } = setup({ interval: 50 });
  state.gap = 0;
  scheduler.start();
  for (let i = 0; i < 1000; i++) {
    scheduler.wake();
    host.run(5);
  }
  assert(calls.length <= 102, `${calls.length} frames in five seconds`);
  assert(calls.length >= 90, `${calls.length} frames in five seconds`);
});

test("a step that has drawn nothing goes on with the next frame of the display, and only such a one", () => {
  const { host, calls, state, scheduler } = setup({ interval: 50 });
  state.gap = -1;
  scheduler.start();
  host.run(1000);
  assert(calls.length >= 58, `${calls.length} steps in a second`);
  state.gap = 0;
  host.run(100);
  calls.length = 0;
  host.run(1000);
  assert(calls.length <= 21, `${calls.length} frames in a second`);
});

test("a town that is being built rests only after a picture, and a complete one as long as it wants", () => {
  const still = { moving: false, building: false, drew: false, rest: undefined };
  for (const [state, wait] of [
    [{}, undefined],
    [{ rest: 33 }, 33],
    [{ building: true, rest: 33 }, -1],
    [{ building: true, drew: true, rest: 33 }, 0],
    [{ moving: true, building: true }, 0],
  ]) assert.equal(waitAfter({ ...still, ...state }), wait, JSON.stringify(state));
});

test("input interrupts a long wait", () => {
  const { host, calls, state, scheduler } = setup({ interval: 50 });
  state.gap = 1000;
  scheduler.start();
  host.run(300);
  assert.equal(calls.length, 1);
  scheduler.wake();
  host.run(20);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].dt, 0.05);
});

test("draws nothing while blocked and drops the time in between", () => {
  const { host, calls, state, scheduler } = setup();
  state.gap = 0;
  scheduler.start();
  host.run(200);
  scheduler.block("hidden", true);
  scheduler.block("offscreen", true);
  const count = calls.length;
  assert(host.idle);
  scheduler.wake();
  host.run(60_000);
  scheduler.block("hidden", false);
  host.run(100);
  assert.equal(calls.length, count);
  scheduler.block("offscreen", false);
  host.run(20);
  assert(calls.length > count);
  assert(calls[count].dt <= 1 / 60);
});

test("a blocked start waits for the page to be seen", () => {
  const { host, calls, scheduler } = setup();
  scheduler.block("hidden", true);
  scheduler.start();
  host.run(100);
  assert.equal(calls.length, 0);
  scheduler.block("hidden", false);
  host.run(20);
  assert.equal(calls.length, 1);
});

test("quality follows the device and the pixel budget", () => {
  const device = (coarse, navigator) =>
    isMobile({ matchMedia: () => ({ matches: coarse }), navigator });
  assert(device(true, { userAgent: "" }));
  assert(device(false, { userAgent: "", platform: "MacIntel", maxTouchPoints: 5 }));
  assert(!device(false, { userAgent: "Windows NT", platform: "Win32", maxTouchPoints: 10 }));

  const phone = createQuality(true);
  assert.equal(pixelRatio(phone, 390, 844, 3), 1.35);
  const tablet = pixelRatio(phone, 1024, 1366, 2);
  assert(1024 * 1366 * tablet ** 2 <= phone.pixels + 1);
  assert.equal(pixelRatio(createQuality(false), 3840, 2160, 2), 1.65);
});

test("whoever asks for a frame is heard at once, not when it is drawn", () => {
  const host = fakeHost();
  let still = false,
    again = false;
  const scheduler = createScheduler(() => {
    still = true;
    if (again) scheduler.wake();
    again = false;
  }, { host, interval: 33, asked: () => (still = false) });
  scheduler.start();
  host.run(200);
  assert.ok(still);
  scheduler.wake();
  assert.ok(!still, "before the next frame");
  host.run(200);
  assert.ok(still);
  again = true;
  scheduler.wake();
  while (again) host.run(1);
  assert.ok(!still, "a frame that asks for another one is not the last");
  host.run(200);
  assert.ok(still && host.idle);
});
