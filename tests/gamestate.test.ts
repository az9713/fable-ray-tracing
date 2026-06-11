import { describe, expect, it, vi } from 'vitest';
import { GameState } from '../src/engine/GameState';

describe('GameState FSM', () => {
  it('walks the legal path boot → title → playing → solved → playing', () => {
    const s = new GameState();
    expect(s.phase).toBe('boot');
    expect(s.transition('title')).toBe(true);
    expect(s.transition('playing')).toBe(true);
    expect(s.transition('solved')).toBe(true);
    expect(s.transition('playing')).toBe(true);
    expect(s.phase).toBe('playing');
  });

  it('rejects illegal transitions, logs, and keeps state unchanged', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const s = new GameState();
    expect(s.transition('solved')).toBe(false);
    expect(s.phase).toBe('boot');
    s.transition('title');
    expect(s.transition('boot' as never)).toBe(false);
    expect(s.transition('solved')).toBe(false);
    expect(s.phase).toBe('title');
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
