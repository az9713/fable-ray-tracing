import type { Renderer } from '../gpu/Renderer';
import type { Scene } from '../scene/Scene';
import type { PerformanceMonitor } from './PerformanceMonitor';

/**
 * DOM debug overlay (PLAN.md §8/§13 M7), toggled with backtick. Surfaces the
 * GPU adapter name (the dual-GPU tripwire — R1), FPS, frame ms (CPU-timed),
 * samples, internal resolution, bounce cap, prim count, beam termination
 * reason, and the perf-mode state.
 *
 * Refreshes its DOM at 4 Hz, not per frame — overlay strings are the one
 * place garbage is tolerated, and only while the overlay is visible.
 */

const REFRESH_MS = 250;

export interface OverlayBeamInfo {
  terminationReason: string;
  bounces: number;
}

export class DebugOverlay {
  private readonly panel: HTMLDivElement;
  private readonly rows = new Map<string, HTMLSpanElement>();
  private visible = false;
  private sinceRefresh = 0;

  constructor(
    root: HTMLElement,
    adapterName: string,
    private readonly renderer: Renderer,
    private readonly scene: Scene,
    private readonly monitor: PerformanceMonitor,
    private readonly beam: () => OverlayBeamInfo | null,
  ) {
    this.panel = document.createElement('div');
    this.panel.className = 'debug-overlay';
    for (const key of [
      'adapter',
      'fps',
      'frame ms',
      'samples',
      'internal',
      'bounces',
      'prims',
      'beam',
      'perf mode',
      'bloom',
    ]) {
      const row = document.createElement('div');
      const label = document.createElement('span');
      label.className = 'debug-label';
      label.textContent = key;
      const value = document.createElement('span');
      row.append(label, value);
      this.panel.append(row);
      this.rows.set(key, value);
    }
    this.rows.get('adapter')!.textContent = adapterName;
    if (/intel/i.test(adapterName)) {
      // The R1 tripwire: the demo machine should record on the RTX 3050.
      this.rows.get('adapter')!.classList.add('debug-warn');
    }
    root.append(this.panel);
  }

  toggle(): void {
    this.visible = !this.visible;
    this.panel.classList.toggle('debug-visible', this.visible);
    if (this.visible) this.refresh();
  }

  get isVisible(): boolean {
    return this.visible;
  }

  /** Called per frame; refreshes the DOM at 4 Hz while visible. */
  update(dtMs: number): void {
    if (!this.visible) return;
    this.sinceRefresh += dtMs;
    if (this.sinceRefresh < REFRESH_MS) return;
    this.sinceRefresh = 0;
    this.refresh();
  }

  private refresh(): void {
    const set = (key: string, value: string): void => {
      const el = this.rows.get(key)!;
      if (el.textContent !== value) el.textContent = value;
    };
    const res = this.renderer.internalResolution;
    const paused = this.renderer.accumulationPaused;
    const b = this.beam();
    set('fps', paused ? 'paused' : this.monitor.fps.toFixed(0));
    set('frame ms', this.monitor.frameMs.toFixed(1) + ' (cpu)');
    set('samples', `${this.renderer.sampleCount}${paused ? ' (converged)' : ''}`);
    set('internal', `${res.width}×${res.height} @ ${this.renderer.renderScale}`);
    set('bounces', String(this.renderer.maxBounces));
    set('prims', String(this.scene.objects.length));
    set('beam', b ? `${b.terminationReason} · ${b.bounces} bounce${b.bounces === 1 ? '' : 's'}` : '—');
    set('perf mode', this.renderer.performanceMode ? 'ON (P)' : 'off (P)');
    set(
      'bloom',
      this.renderer.performanceMode
        ? 'off (perf mode)'
        : this.renderer.bloomEnabled
          ? 'on (B)'
          : 'off (B)',
    );
  }
}
