import {
  PERF_WINDOW_FRAMES,
  WATCHDOG_FPS_THRESHOLD,
  WATCHDOG_WINDOW_MS,
} from '../../math/constants';

/**
 * Rolling frame statistics + the §6.8 FPS watchdog. Preallocated ring buffer
 * with a running sum — zero allocations in the frame path (CLAUDE.md rule).
 *
 * The watchdog SUGGESTS performance mode (sample() returns true exactly once
 * when the rolling average has been below threshold for the whole window);
 * it never switches anything itself — predictability beats magic.
 */
export class PerformanceMonitor {
  private readonly dts = new Float64Array(PERF_WINDOW_FRAMES);
  private idx = 0;
  private filled = 0;
  private sum = 0;
  private belowSinceMs: number | null = null;
  private suggested = false;

  constructor(
    private readonly thresholdFps = WATCHDOG_FPS_THRESHOLD,
    private readonly windowMs = WATCHDOG_WINDOW_MS,
  ) {}

  /** Record a frame delta. Returns true exactly once when the watchdog fires. */
  sample(dtMs: number, nowMs: number): boolean {
    this.sum -= this.dts[this.idx];
    this.dts[this.idx] = dtMs;
    this.sum += dtMs;
    this.idx = (this.idx + 1) % this.dts.length;
    if (this.filled < this.dts.length) this.filled++;

    if (this.filled < this.dts.length) return false; // warm-up: no verdicts yet
    if (this.fps >= this.thresholdFps) {
      this.belowSinceMs = null;
      return false;
    }
    this.belowSinceMs ??= nowMs;
    if (!this.suggested && nowMs - this.belowSinceMs >= this.windowMs) {
      this.suggested = true; // once per page load — a suggestion, not a nag
      return true;
    }
    return false;
  }

  /** Rolling average frame-to-frame time (CPU-side, ms). */
  get frameMs(): number {
    return this.filled > 0 ? this.sum / this.filled : 0;
  }

  get fps(): number {
    const ms = this.frameMs;
    return ms > 0 ? 1000 / ms : 0;
  }
}
