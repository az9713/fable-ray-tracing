/**
 * Game state FSM (PLAN.md §10): explicit transitions that log and reject
 * illegal moves. boot → title → playing ⇄ solved.
 */
export type GamePhase = 'boot' | 'title' | 'playing' | 'solved';

const LEGAL: Record<GamePhase, readonly GamePhase[]> = {
  boot: ['title'],
  title: ['playing'],
  playing: ['solved'],
  solved: ['playing'],
};

export class GameState {
  private current: GamePhase = 'boot';

  get phase(): GamePhase {
    return this.current;
  }

  /** Returns false (and logs) on an illegal transition; state is unchanged. */
  transition(to: GamePhase): boolean {
    if (!LEGAL[this.current].includes(to)) {
      console.warn(`[GameState] illegal transition ${this.current} -> ${to} (rejected)`);
      return false;
    }
    this.current = to;
    return true;
  }
}
