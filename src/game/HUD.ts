/**
 * DOM HUD (PLAN.md §7/§8): title card → controls hint → win banner with
 * elapsed time, bounce count, and a Restart button. Pure DOM, no canvas
 * involvement; the #hud root ignores pointer events except where a card
 * explicitly opts in.
 */
export interface HUDCallbacks {
  begin(): void;
  restart(): void;
}

export class HUD {
  private readonly title: HTMLDivElement;
  private readonly controls: HTMLDivElement;
  private readonly win: HTMLDivElement;
  private readonly winStats: HTMLParagraphElement;

  constructor(
    private readonly root: HTMLElement,
    callbacks: HUDCallbacks,
  ) {
    this.title = document.createElement('div');
    this.title.className = 'hud-card hud-title';
    const h1 = document.createElement('h1');
    h1.textContent = 'MirrorForge';
    const tag = document.createElement('p');
    tag.textContent = 'Rotate the mirrors. Feed the light to the core.';
    const begin = document.createElement('button');
    begin.textContent = 'Begin';
    begin.addEventListener('click', callbacks.begin);
    this.title.append(h1, tag, begin);

    this.controls = document.createElement('div');
    this.controls.className = 'hud-controls';
    this.controls.textContent =
      'Drag orbit · Wheel zoom · Click a mirror · Q/E rotate · R reset';

    this.win = document.createElement('div');
    this.win.className = 'hud-card hud-win';
    const h2 = document.createElement('h2');
    h2.textContent = 'CHAMBER UNLOCKED';
    this.winStats = document.createElement('p');
    const restart = document.createElement('button');
    restart.textContent = 'Restart';
    restart.addEventListener('click', callbacks.restart);
    this.win.append(h2, this.winStats, restart);
  }

  showTitle(): void {
    this.root.append(this.title);
  }

  showPlaying(): void {
    this.title.remove();
    this.win.remove();
    this.root.append(this.controls);
  }

  showWin(elapsedMs: number, bounces: number): void {
    const secs = (elapsedMs / 1000).toFixed(1);
    this.winStats.textContent = `Solved in ${secs}s · ${bounces} bounce${bounces === 1 ? '' : 's'}`;
    this.root.append(this.win);
  }

  private mutedBadge: HTMLDivElement | null = null;

  /** Corner muted indicator (decision log: audio with M mute). */
  setMuted(muted: boolean): void {
    if (muted && !this.mutedBadge) {
      this.mutedBadge = document.createElement('div');
      this.mutedBadge.className = 'hud-muted';
      this.mutedBadge.textContent = '🔇 muted (M)';
      this.root.append(this.mutedBadge);
    } else if (!muted && this.mutedBadge) {
      this.mutedBadge.remove();
      this.mutedBadge = null;
    }
  }

  /** Transient toast (FPS watchdog suggestion, PLAN.md §6.8). */
  toast(message: string, durationMs = 6000): void {
    const el = document.createElement('div');
    el.className = 'hud-toast';
    el.textContent = message;
    this.root.append(el);
    setTimeout(() => el.remove(), durationMs);
  }
}
