import { describe, expect, it } from 'vitest';
import { PuzzleSystem } from '../src/game/PuzzleSystem';

describe('PuzzleSystem (200 ms win debounce)', () => {
  it('does not fire below the hold time', () => {
    const p = new PuzzleSystem(200);
    expect(p.update(100, true)).toBe(false);
    expect(p.update(99, true)).toBe(false);
    expect(p.receiverHeldMs).toBe(199);
  });

  it('fires exactly once when the hold time is reached', () => {
    const p = new PuzzleSystem(200);
    p.update(150, true);
    expect(p.update(50, true)).toBe(true); // 200 ms — fires
    expect(p.update(1000, true)).toBe(false); // never re-fires while held
  });

  it('a beam swept across the receiver resets the hold (no flicker-win)', () => {
    const p = new PuzzleSystem(200);
    p.update(150, true);
    p.update(16, false); // beam left the receiver mid-rotation
    expect(p.receiverHeldMs).toBe(0);
    expect(p.update(150, true)).toBe(false);
    expect(p.update(50, true)).toBe(true);
  });

  it('reset() re-arms for the next solve', () => {
    const p = new PuzzleSystem(200);
    p.update(250, true);
    p.reset();
    expect(p.receiverHeldMs).toBe(0);
    expect(p.update(250, true)).toBe(true); // fires again after reset
  });
});
