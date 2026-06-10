/**
 * Level definition types (PLAN.md §11, minimal M2 subset).
 * Levels are TypeScript modules exporting a LevelDef; tuples keep defs
 * JSON-compatible (the shared test vectors reuse PrimitiveDef shapes).
 */

export type Vec3Tuple = [number, number, number];

/** Optional `material` references a MaterialDef id; defaults to material 0. */
interface WithMaterial {
  material?: string;
}

export type PrimitiveDef =
  | ({ kind: 'plane'; normal: Vec3Tuple; d: number } & WithMaterial)
  | ({
      kind: 'quad';
      center: Vec3Tuple;
      normal: Vec3Tuple;
      up: Vec3Tuple;
      halfW: number;
      halfH: number;
    } & WithMaterial)
  | ({ kind: 'sphere'; center: Vec3Tuple; radius: number } & WithMaterial)
  | ({ kind: 'box'; center: Vec3Tuple; halfExtents: Vec3Tuple; yawDeg: number } & WithMaterial);

/** PLAN.md §10 material model: Lambert + emissive now, mirror params used from M4. */
export interface MaterialDef {
  id: string;
  albedo: Vec3Tuple;
  roughness: number;
  metallic: number;
  emissive: Vec3Tuple;
  emissiveStrength: number;
  /** F0-style reflectance scale for the M4 bounce loop. */
  reflectivity: number;
}

export type LightDef =
  | { kind: 'directional'; direction: Vec3Tuple; color: Vec3Tuple; intensity: number }
  | {
      kind: 'point';
      position: Vec3Tuple;
      color: Vec3Tuple;
      intensity: number;
      /** Physically inspired falloff 1 / (1 + k·d²) (PLAN.md §6.5). */
      falloffK: number;
      /** Emitter disc radius for M4 soft shadows; 0 = hard point light. */
      radius?: number;
    };

export interface CameraDef {
  target: Vec3Tuple;
  distance: number;
  yawDeg: number;
  pitchDeg: number;
  fovYDeg: number;
}

export interface LevelDef {
  name: string;
  camera: CameraDef;
  materials?: MaterialDef[];
  lights?: LightDef[];
  primitives: PrimitiveDef[];
}
