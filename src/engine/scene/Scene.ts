import type { Prim } from '../../math/intersect';
import type { LightRuntime } from './Light';
import type { MaterialDef } from './LevelTypes';

/** A primitive plus its material reference (and, from M5, gameplay flags). */
export interface SceneObject {
  prim: Prim;
  materialIdx: number;
}

/**
 * Single source of truth for scene content (PLAN.md §8): typed registries,
 * no scene graph. ScenePacker and (from M5) BeamSimulator both read from
 * here; neither owns copies.
 */
export class Scene {
  /** Bumped on every mutation; the renderer re-uploads when it changes. */
  version = 1;

  readonly objects: SceneObject[] = [];
  readonly materials: MaterialDef[] = [];
  readonly lights: LightRuntime[] = [];

  addObject(prim: Prim, materialIdx = 0): void {
    this.objects.push({ prim, materialIdx });
    this.markDirty();
  }

  markDirty(): void {
    this.version++;
  }
}
