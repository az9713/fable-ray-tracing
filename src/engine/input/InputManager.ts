/**
 * Pointer/wheel/keyboard input -> semantic game events (PLAN.md §8).
 * M2: left-drag orbit + wheel zoom. M5: click-pick (a press that moves less
 * than the drag threshold) and Q/E (or arrow) mirror rotation in detents.
 */
export interface InputHandlers {
  orbit(dxPixels: number, dyPixels: number): void;
  zoom(wheelDeltaY: number): void;
  /** Click at canvas-local CSS coords within a clientW × clientH viewport. */
  pick(x: number, y: number, clientW: number, clientH: number): void;
  /** Rotate the selected mirror by `steps` detents (sign = direction). */
  rotate(steps: number): void;
  /** Reset the level (R, PLAN.md §7). */
  reset(): void;
  /** Toggle the debug overlay (backtick, PLAN.md §8). */
  toggleOverlay(): void;
  /** Toggle performance mode (P, PLAN.md §6.8). */
  togglePerfMode(): void;
  /** Toggle bloom (B, decision log M8). */
  toggleBloom(): void;
  /** Toggle audio mute (M, decision log M8). */
  toggleMute(): void;
}

/** A press that travels less than this (px, Manhattan) is a click, not a drag. */
const CLICK_SLOP_PX = 5;

export class InputManager {
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private downX = 0;
  private downY = 0;

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.downX = e.clientX;
    this.downY = e.clientY;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // No active pointer to capture (synthetic events in DevTools-driven
      // verification, or a pointer released mid-gesture). Orbit still works
      // without capture — the drag just ends at the canvas edge.
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.handlers.orbit(dx, dy);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    const wasDragging = this.dragging;
    this.dragging = false;
    if (this.canvas.hasPointerCapture(e.pointerId)) {
      this.canvas.releasePointerCapture(e.pointerId);
    }
    if (!wasDragging) return;
    const moved = Math.abs(e.clientX - this.downX) + Math.abs(e.clientY - this.downY);
    if (moved < CLICK_SLOP_PX) {
      const rect = this.canvas.getBoundingClientRect();
      this.handlers.pick(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.handlers.zoom(e.deltaY);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    switch (e.code) {
      case 'KeyQ':
      case 'ArrowLeft':
        this.handlers.rotate(1);
        break;
      case 'KeyE':
      case 'ArrowRight':
        this.handlers.rotate(-1);
        break;
      case 'KeyR':
        this.handlers.reset();
        break;
      case 'Backquote':
        this.handlers.toggleOverlay();
        break;
      case 'KeyP':
        this.handlers.togglePerfMode();
        break;
      case 'KeyB':
        this.handlers.toggleBloom();
        break;
      case 'KeyM':
        this.handlers.toggleMute();
        break;
    }
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly handlers: InputHandlers,
  ) {
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('keydown', this.onKeyDown);
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
