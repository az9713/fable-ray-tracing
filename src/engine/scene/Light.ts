import { Vec3 } from '../../math/Vec3';
import type { LightDef } from './LevelTypes';

/**
 * Runtime light representation (PLAN.md §6.5). `vec` is the position for
 * point lights and the (normalized) direction for directional lights —
 * matching the GPU Light struct's overloaded position field.
 */
export interface LightRuntime {
  kind: 'directional' | 'point';
  vec: Vec3;
  color: Vec3;
  intensity: number;
  falloffK: number;
  radius: number;
  enabled: boolean;
}

export function lightFromDef(def: LightDef): LightRuntime {
  if (def.kind === 'directional') {
    return {
      kind: 'directional',
      vec: Vec3.fromTuple(def.direction).normalize(),
      color: Vec3.fromTuple(def.color),
      intensity: def.intensity,
      falloffK: 0,
      radius: 0,
      enabled: true,
    };
  }
  return {
    kind: 'point',
    vec: Vec3.fromTuple(def.position),
    color: Vec3.fromTuple(def.color),
    intensity: def.intensity,
    falloffK: def.falloffK,
    radius: def.radius ?? 0,
    enabled: true,
  };
}
