import { EPS, T_MAX } from '../../math/constants';
import { hitPrimitive } from '../../math/intersect';
import type { Camera } from '../scene/Camera';
import type { Scene } from '../scene/Scene';

/**
 * Mouse picking (PLAN.md §8): reuses Camera.rayThrough — the CPU mirror of
 * the GPU camera ray — so what the player clicks is what the tracer drew
 * (R6). Beam capsules are not pickable; mirrors are picked at their VISUAL
 * pose (the player clicks what they see).
 *
 * Returns the nearest object index, or null on a background click.
 */
export function pickObject(
  camera: Camera,
  scene: Scene,
  px: number,
  py: number,
  viewportW: number,
  viewportH: number,
): number | null {
  const ray = camera.rayThrough(px, py, viewportW, viewportH);
  let bestIndex: number | null = null;
  let limit = T_MAX;
  for (let i = 0; i < scene.objects.length; i++) {
    const obj = scene.objects[i];
    if (obj.prim.kind === 'capsule') continue;
    const h = hitPrimitive(ray, obj.prim, EPS, limit);
    if (h) {
      bestIndex = i;
      limit = h.t;
    }
  }
  return bestIndex;
}
