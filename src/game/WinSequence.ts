import type { GameplayMeta } from '../engine/scene/LevelLoader';
import type { Scene } from '../engine/scene/Scene';
import type { Camera } from '../engine/scene/Camera';
import type { QuadPrim } from '../math/intersect';
import {
  AUTO_ORBIT_DEG_PER_S,
  DOOR_SLIDE_EXTRA,
  DOOR_SLIDE_MS,
  RECEIVER_RAMP_MS,
} from '../math/constants';

/**
 * The win-state presentation (PLAN.md §7): receiver core emissive ramps
 * 0.6 s, the warm win light floods the chamber, the door slides open over
 * 1.2 s, and the camera auto-orbits slowly. Scene mutations happen in place
 * and stop once the animations settle (so accumulation could converge if the
 * camera ever stops). reset() restores every touched value.
 */
export class WinSequence {
  private elapsedMs = 0;
  active = false;

  private readonly doorQuad: QuadPrim | null;
  private readonly doorRestX: number;
  private readonly doorRestY: number;
  private readonly doorSlideDist: number;
  private readonly receiverMatIdx: number | null;
  private readonly receiverDarkEmissive: number;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
    private readonly meta: GameplayMeta,
  ) {
    this.doorQuad =
      meta.doorIndex !== undefined ? (scene.objects[meta.doorIndex].prim as QuadPrim) : null;
    this.doorRestX = this.doorQuad?.center.x ?? 0;
    this.doorRestY = this.doorQuad?.center.y ?? 0;
    this.doorSlideDist = this.doorQuad ? this.doorQuad.halfW * 2 + DOOR_SLIDE_EXTRA : 0;
    this.receiverMatIdx =
      meta.receiverIndex !== undefined ? scene.objects[meta.receiverIndex].materialIdx : null;
    this.receiverDarkEmissive =
      this.receiverMatIdx !== null ? scene.materials[this.receiverMatIdx].emissiveStrength : 0;
  }

  start(): void {
    this.active = true;
    this.elapsedMs = 0;
    if (this.meta.winLightIndex !== undefined) {
      this.scene.lights[this.meta.winLightIndex].enabled = true;
      this.scene.markDirty();
    }
  }

  update(dtMs: number): void {
    if (!this.active) return;
    const before = this.elapsedMs;
    this.elapsedMs += dtMs;

    // Receiver emissive ramp (0 → RECEIVER_RAMP_MS).
    if (this.receiverMatIdx !== null && this.meta.receiverLitEmissive !== undefined) {
      if (before < RECEIVER_RAMP_MS) {
        const k = Math.min(1, this.elapsedMs / RECEIVER_RAMP_MS);
        this.scene.materials[this.receiverMatIdx].emissiveStrength =
          this.receiverDarkEmissive + (this.meta.receiverLitEmissive - this.receiverDarkEmissive) * k;
        this.scene.markDirty();
      }
    }

    // Door slide (0 → DOOR_SLIDE_MS), smoothstep eased.
    if (this.doorQuad && before < DOOR_SLIDE_MS) {
      const k = Math.min(1, this.elapsedMs / DOOR_SLIDE_MS);
      const eased = k * k * (3 - 2 * k);
      const offset = this.doorSlideDist * eased;
      if (this.meta.doorSlideAxis === 'y') {
        this.doorQuad.center.y = this.doorRestY + offset;
      } else {
        this.doorQuad.center.x = this.doorRestX + offset;
      }
      this.scene.markDirty();
    }

    // Cinematic auto-orbit for the whole solved state (PLAN.md §7).
    this.camera.orbit((AUTO_ORBIT_DEG_PER_S * dtMs) / 1000, 0);
  }

  reset(): void {
    this.active = false;
    this.elapsedMs = 0;
    if (this.receiverMatIdx !== null) {
      this.scene.materials[this.receiverMatIdx].emissiveStrength = this.receiverDarkEmissive;
    }
    if (this.doorQuad) {
      this.doorQuad.center.x = this.doorRestX;
      this.doorQuad.center.y = this.doorRestY;
    }
    if (this.meta.winLightIndex !== undefined) {
      this.scene.lights[this.meta.winLightIndex].enabled = false;
    }
    this.scene.markDirty();
  }
}
