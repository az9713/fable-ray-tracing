import { describe, expect, it } from 'vitest';
import { PerformanceMonitor } from '../src/engine/debug/PerformanceMonitor';
import { PERF_WINDOW_FRAMES } from '../src/math/constants';

const fill = (m: PerformanceMonitor, dtMs: number, frames: number, startMs = 0): number => {
  let now = startMs;
  let fired = false;
  for (let i = 0; i < frames; i++) {
    now += dtMs;
    if (m.sample(dtMs, now)) fired = true;
  }
  return fired ? -now : now; // negative ⇒ watchdog fired during the fill
};

describe('PerformanceMonitor', () => {
  it('reports rolling fps and frame ms', () => {
    const m = new PerformanceMonitor();
    fill(m, 16, PERF_WINDOW_FRAMES);
    expect(m.frameMs).toBeCloseTo(16, 6);
    expect(m.fps).toBeCloseTo(62.5, 3);
  });

  it('stays silent during warm-up even at terrible fps', () => {
    const m = new PerformanceMonitor(50, 3000);
    let fired = false;
    let now = 0;
    for (let i = 0; i < PERF_WINDOW_FRAMES - 1; i++) {
      now += 100;
      fired = m.sample(100, now) || fired;
    }
    expect(fired).toBe(false);
  });

  it('fires exactly once after sustained low fps for the window', () => {
    const m = new PerformanceMonitor(50, 3000);
    let now = 0;
    let fires = 0;
    // 100 ms frames = 10 fps, well below 50. Needs 3000 ms below threshold
    // AFTER the ring is full.
    for (let i = 0; i < 200; i++) {
      now += 100;
      if (m.sample(100, now)) fires++;
    }
    expect(fires).toBe(1);
  });

  it('recovering above threshold re-arms the timer (but not the once-latch)', () => {
    const m = new PerformanceMonitor(50, 3000);
    let now = 0;
    // Low for 2 s (under the window) ...
    for (let i = 0; i < PERF_WINDOW_FRAMES + 20; i++) {
      now += 100;
      expect(m.sample(100, now)).toBe(false);
    }
    // ... recover (fast frames flush the ring above threshold) ...
    for (let i = 0; i < PERF_WINDOW_FRAMES; i++) {
      now += 10;
      expect(m.sample(10, now)).toBe(false);
    }
    // ... dip again: the 3 s clock restarts from the new dip, then fires once.
    let fires = 0;
    for (let i = 0; i < 100; i++) {
      now += 100;
      if (m.sample(100, now)) fires++;
    }
    expect(fires).toBe(1);
  });
});
