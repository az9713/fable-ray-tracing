import type { Scene } from '../engine/scene/Scene';
import { EPS, MAX_BEAM_BOUNCES, T_MAX } from '../math/constants';
import { hitPrimitive, type Hit } from '../math/intersect';
import { Ray } from '../math/Ray';
import { reflect } from '../math/reflect';
import type { Vec3 } from '../math/Vec3';

/**
 * Gameplay beam simulator (PLAN.md §6.7) — the puzzle's source of truth.
 *
 * Pure function of scene state: no side effects, no time, no randomness
 * (CLAUDE.md rule). Same mirror angles ⇒ same beam, every frame, every
 * machine. Runs only on invalidation (mirror rotated, level loaded/reset),
 * never per frame.
 *
 * Uses the same intersection functions, EPS, and reflection formula as the
 * GPU tracer (§6.3–6.4, R6) — but reads each mirror's LOGICAL quad, so the
 * beam snaps to detents instantly while the rendered mirror lerps behind it.
 */

export interface BeamSegment {
  a: Vec3;
  b: Vec3;
}

export type BeamTermination = 'absorbed' | 'receiver' | 'maxBounces' | 'escaped';

export interface BeamResult {
  segments: BeamSegment[];
  hitReceiver: boolean;
  bounces: number;
  terminationReason: BeamTermination;
  /** Surface normal at the terminal hit (hot-spot placement); null if escaped. */
  endNormal: Vec3 | null;
}

export interface Emitter {
  position: Vec3;
  /** Normalized at load (LevelLoader). */
  direction: Vec3;
}

interface GameplayHit {
  hit: Hit;
  objectIndex: number;
}

/**
 * Nearest gameplay hit: capsules are never gameplay-intersectable
 * (PLAN.md §6.3), and mirrors are intersected at their logical yaw.
 */
function nearestGameplayHit(scene: Scene, ray: Ray): GameplayHit | null {
  let best: GameplayHit | null = null;
  let limit = T_MAX;
  for (let i = 0; i < scene.objects.length; i++) {
    const obj = scene.objects[i];
    if (obj.prim.kind === 'capsule') continue;
    const prim =
      obj.role === 'mirror' && obj.mirrorIndex !== undefined
        ? scene.mirrors[obj.mirrorIndex].logicalQuad
        : obj.prim;
    const h = hitPrimitive(ray, prim, EPS, limit);
    if (h) {
      h.primIndex = i;
      best = { hit: h, objectIndex: i };
      limit = h.t;
    }
  }
  return best;
}

export function traceBeam(
  scene: Scene,
  emitter: Emitter,
  maxBounces = MAX_BEAM_BOUNCES,
): BeamResult {
  const segments: BeamSegment[] = [];
  let origin = emitter.position.clone();
  let dir = emitter.direction.normalize();
  let hitReceiver = false;
  let bounces = 0;
  let reason: BeamTermination = 'maxBounces';
  let endNormal: Vec3 | null = null;

  // Each iteration traces one segment; ≤ maxBounces reflections ⇒ ≤ maxBounces+1 segments.
  for (let seg = 0; seg <= maxBounces; seg++) {
    const found = nearestGameplayHit(scene, new Ray(origin, dir));
    if (!found) {
      segments.push({ a: origin, b: origin.addScaled(dir, T_MAX) });
      reason = 'escaped';
      break;
    }
    segments.push({ a: origin, b: found.hit.point });

    const role = scene.objects[found.objectIndex].role;
    if (role === 'receiver') {
      hitReceiver = true;
      reason = 'receiver';
      endNormal = found.hit.normal;
      break;
    }
    if (role !== 'mirror') {
      reason = 'absorbed';
      endNormal = found.hit.normal;
      break;
    }
    if (seg === maxBounces) {
      reason = 'maxBounces';
      endNormal = found.hit.normal;
      break;
    }
    // Mirror: R = D − 2·dot(D,N)·N, origin nudged off the surface (§6.3/§6.4).
    bounces++;
    dir = reflect(dir, found.hit.normal);
    origin = found.hit.point.addScaled(found.hit.normal, EPS);
  }

  return { segments, hitReceiver, bounces, terminationReason: reason, endNormal };
}
