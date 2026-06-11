import {
  BEAM_RADIUS,
  HOTSPOT_RADIUS,
  MAX_BEAM_CAPSULES,
  MIRROR_DETENT_DEG,
  MIRROR_LERP_RATE,
  MIRROR_SNAP_EPS_DEG,
} from '../../math/constants';
import type { Prim, QuadPrim } from '../../math/intersect';
import type { Vec3 } from '../../math/Vec3';
import { setQuadYaw } from './Geometry';
import type { LightRuntime } from './Light';
import type { MaterialDef } from './LevelTypes';

/** Gameplay roles (PLAN.md §6.7): mirrors reflect the beam, the receiver
 *  wins, 'beam' marks runtime-generated capsules. Unmarked objects absorb. */
export type GameplayRole = 'mirror' | 'receiver' | 'beam';

/** A primitive plus its material reference and gameplay role. */
export interface SceneObject {
  prim: Prim;
  materialIdx: number;
  role?: GameplayRole;
  /** Index into Scene.mirrors when role === 'mirror'. */
  mirrorIndex?: number;
}

/** Player mirror state (PLAN.md §10): logical yaw snaps in detents and is the
 *  gameplay truth; visual yaw lerps toward it for the rendered quad. */
export interface MirrorState {
  id: string;
  objectIndex: number;
  rotatable: boolean;
  /** Logical yaw (degrees, detent-snapped). BeamSimulator reads logicalQuad. */
  yawDeg: number;
  /** Rendered yaw — lerped toward yawDeg each frame. */
  visualYawDeg: number;
  /** Level-authored yaw; reset (`R`) restores this. */
  initialYawDeg: number;
  /** Gameplay-side quad at the logical yaw; never lerped. */
  logicalQuad: QuadPrim;
}

/**
 * Single source of truth for scene content (PLAN.md §8): typed registries,
 * no scene graph. ScenePacker, BeamSimulator, and Picking all read from
 * here; none owns copies.
 */
export class Scene {
  /** Bumped on every mutation; the renderer re-uploads when it changes. */
  version = 1;

  readonly objects: SceneObject[] = [];
  readonly materials: MaterialDef[] = [];
  readonly lights: LightRuntime[] = [];
  readonly mirrors: MirrorState[] = [];

  /** Material index used for generated beam capsules (resolved at load). */
  beamMaterialIdx = 0;
  /** Index into `mirrors` of the player-selected mirror, or null. */
  selectedMirror: number | null = null;

  addObject(prim: Prim, materialIdx = 0, role?: GameplayRole, mirrorIndex?: number): void {
    this.objects.push({ prim, materialIdx, role, mirrorIndex });
    this.markDirty();
  }

  /** Snap-rotate a mirror's logical yaw by `steps` detents (gameplay truth). */
  rotateMirror(mirrorIndex: number, steps: number): void {
    const m = this.mirrors[mirrorIndex];
    if (!m.rotatable) return;
    m.yawDeg += steps * MIRROR_DETENT_DEG;
    setQuadYaw(m.logicalQuad, m.yawDeg);
  }

  /** Restore all mirrors to their level-authored yaws (reset, PLAN.md §7). */
  resetMirrors(): void {
    for (const m of this.mirrors) {
      if (m.yawDeg === m.initialYawDeg && m.visualYawDeg === m.initialYawDeg) continue;
      m.yawDeg = m.initialYawDeg;
      m.visualYawDeg = m.initialYawDeg;
      setQuadYaw(m.logicalQuad, m.yawDeg);
      if (m.rotatable) {
        setQuadYaw(this.objects[m.objectIndex].prim as QuadPrim, m.visualYawDeg);
      }
      this.markDirty();
    }
  }

  /**
   * Advance visual mirror yaws toward their logical yaws (detent lerp).
   * Mutates the rendered quads in place — zero allocations (frame path).
   */
  updateMirrors(dtMs: number): void {
    const k = 1 - Math.exp(-(dtMs / 1000) * MIRROR_LERP_RATE);
    for (const m of this.mirrors) {
      const delta = m.yawDeg - m.visualYawDeg;
      if (delta === 0) continue;
      let next = m.visualYawDeg + delta * k;
      if (Math.abs(m.yawDeg - next) < MIRROR_SNAP_EPS_DEG) next = m.yawDeg;
      m.visualYawDeg = next;
      setQuadYaw(this.objects[m.objectIndex].prim as QuadPrim, next);
      this.markDirty();
    }
  }

  /**
   * Replace the beam capsules with fresh segments from the simulator.
   * Beam objects always live at the array tail, so non-beam object indices
   * (which MirrorState and picking rely on) are never disturbed.
   * `hotspot` adds a stubby fat capsule at an absorbed beam's death point
   * (PLAN.md §7 hit hot-spot) — capsule kind keeps it out of gameplay,
   * shadows, and picking automatically.
   */
  setBeam(
    segments: ReadonlyArray<{ a: Vec3; b: Vec3 }>,
    hotspot: { a: Vec3; b: Vec3 } | null = null,
  ): void {
    if (segments.length + (hotspot ? 1 : 0) > MAX_BEAM_CAPSULES) {
      throw new Error(`Scene: ${segments.length} beam segments exceeds cap ${MAX_BEAM_CAPSULES}`);
    }
    let i = this.objects.length;
    while (i > 0 && this.objects[i - 1].role === 'beam') i--;
    this.objects.length = i;
    for (const s of segments) {
      this.objects.push({
        prim: { kind: 'capsule', a: s.a.clone(), b: s.b.clone(), radius: BEAM_RADIUS },
        materialIdx: this.beamMaterialIdx,
        role: 'beam',
      });
    }
    if (hotspot) {
      this.objects.push({
        prim: { kind: 'capsule', a: hotspot.a.clone(), b: hotspot.b.clone(), radius: HOTSPOT_RADIUS },
        materialIdx: this.beamMaterialIdx,
        role: 'beam',
      });
    }
    this.markDirty();
  }

  markDirty(): void {
    this.version++;
  }
}
