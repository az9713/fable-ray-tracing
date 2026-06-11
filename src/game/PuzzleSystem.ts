import { WIN_HOLD_MS_DEFAULT } from '../math/constants';

/**
 * Win detection with debounce (PLAN.md §6.7/§10): the beam must report
 * hitReceiver continuously for `winHoldMs` before the win fires — a beam
 * swept across the receiver mid-rotation must not flicker-win. Fires exactly
 * once per solve; reset() re-arms it.
 */
export class PuzzleSystem {
  receiverHeldMs = 0;
  private fired = false;

  constructor(private readonly winHoldMs = WIN_HOLD_MS_DEFAULT) {}

  /** Advance by dtMs with the current beam state. True exactly when the win fires. */
  update(dtMs: number, hitReceiver: boolean): boolean {
    if (!hitReceiver) {
      this.receiverHeldMs = 0;
      return false;
    }
    this.receiverHeldMs += dtMs;
    if (!this.fired && this.receiverHeldMs >= this.winHoldMs) {
      this.fired = true;
      return true;
    }
    return false;
  }

  reset(): void {
    this.receiverHeldMs = 0;
    this.fired = false;
  }
}
