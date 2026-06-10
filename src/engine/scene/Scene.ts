import type { Prim } from '../../math/intersect';

/**
 * Single source of truth for scene geometry (PLAN.md §8): typed registries,
 * no scene graph. The renderer's ScenePacker and (from M5) the BeamSimulator
 * both read from here; neither owns copies. M2 scope: one primitive list.
 */
export class Scene {
  /** Bumped on every mutation; the renderer re-uploads when it changes. */
  version = 1;

  readonly primitives: Prim[] = [];

  addPrimitive(prim: Prim): void {
    this.primitives.push(prim);
    this.markDirty();
  }

  markDirty(): void {
    this.version++;
  }
}
