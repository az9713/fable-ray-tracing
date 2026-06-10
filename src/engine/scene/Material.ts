import type { MaterialDef } from './LevelTypes';

/**
 * Material helpers (PLAN.md §10). Materials live in the level def; this
 * module owns the fallback used when a level defines none, or a primitive
 * omits its material reference.
 */
export const DEFAULT_MATERIAL: MaterialDef = {
  id: 'default',
  albedo: [0.5, 0.5, 0.5],
  roughness: 1,
  metallic: 0,
  emissive: [0, 0, 0],
  emissiveStrength: 0,
  reflectivity: 0.04,
};
