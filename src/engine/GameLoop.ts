/**
 * requestAnimationFrame-driven frame loop.
 * M1: drives the renderer directly. Fixed-step logic updates arrive with
 * gameplay systems (PLAN.md §8 data flow).
 */
export class GameLoop {
  private running = false;
  private handle = 0;
  private last = 0;

  constructor(private readonly tick: (dtMs: number) => void) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now: number): void => {
      if (!this.running) return;
      const dt = now - this.last;
      this.last = now;
      this.tick(dt);
      this.handle = requestAnimationFrame(frame);
    };
    this.handle = requestAnimationFrame(frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.handle);
  }
}
