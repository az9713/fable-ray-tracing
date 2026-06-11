/**
 * Procedural WebAudio cues (decision log: exactly three, zero asset files):
 *   1. beam hum   — low sawtooth through a lowpass; gain follows beam length
 *   2. detent click — short filtered square blip per mirror rotation
 *   3. win chime  — three rising sines layered over a low door rumble
 *
 * The AudioContext is lazily created on the first user gesture (browser
 * autoplay policy — no warnings). `M` toggles the master gain; the HUD shows
 * a muted indicator. No per-frame work: the hum gain updates only on
 * beam re-trace (event-driven, like the simulator itself).
 */

const HUM_MAX_GAIN = 0.05;
const HUM_LENGTH_SCALE = 0.0025; // gain per world-unit of beam length

export class AudioCues {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private humGain: GainNode | null = null;
  private mutedState = false;

  /** Call from any user-gesture handler; safe to call repeatedly. */
  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.mutedState ? 0 : 1;
    this.master.connect(ctx.destination);

    // Beam hum: sawtooth → lowpass → hum gain (starts silent).
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    osc.connect(lp).connect(this.humGain).connect(this.master);
    osc.start();
  }

  get muted(): boolean {
    return this.mutedState;
  }

  toggleMute(): boolean {
    this.mutedState = !this.mutedState;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.mutedState ? 0 : 1, this.ctx.currentTime, 0.02);
    }
    return this.mutedState;
  }

  /** Hum follows the beam (PLAN.md §7): called on re-trace, not per frame. */
  setBeamLength(worldUnits: number): void {
    if (!this.ctx || !this.humGain) return;
    const target = Math.min(HUM_MAX_GAIN, worldUnits * HUM_LENGTH_SCALE);
    this.humGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  /** Mechanical click per mirror detent (PLAN.md §7). */
  detentClick(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.04);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  /** Rising win chime layered under a door rumble (PLAN.md §7). */
  winChime(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 987.77]; // C5, E5, B5 — rising
    notes.forEach((freq, i) => {
      const osc = (this.ctx as AudioContext).createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = (this.ctx as AudioContext).createGain();
      const start = t + i * 0.14;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);
      osc.connect(g).connect(this.master as GainNode);
      osc.start(start);
      osc.stop(start + 1.2);
    });
    // Door rumble: low triangle swelling under the chime.
    const rumble = this.ctx.createOscillator();
    rumble.type = 'triangle';
    rumble.frequency.value = 42;
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.0001, t);
    rg.gain.exponentialRampToValueAtTime(0.18, t + 0.25);
    rg.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    rumble.connect(rg).connect(this.master);
    rumble.start(t);
    rumble.stop(t + 1.6);
  }
}
